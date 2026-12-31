"""Playwright live UI evidence driver exercising all controls and writing tests/ui_evidence.json."""

from __future__ import annotations

from datetime import date, timedelta
from functools import partial
from http.server import ThreadingHTTPServer
import json
import os
from pathlib import Path
import socket
import struct
import subprocess
import sys
import tempfile
import threading
import time
from typing import Any
from urllib.request import urlopen
import zipfile
import zlib

from playwright.sync_api import BrowserContext, Page, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
AI_DEV_TOOLS_ROOT = Path(os.environ.get("AI_DEV_TOOLS_DIR") or (Path.home() / "projects" / "ai-dev-tools"))
sys.path.insert(0, str(AI_DEV_TOOLS_ROOT / "src"))

from e2e_gui_verify import (  # noqa: 4, 12
    QuietHandler,
    _install_android_native_spy,
    _install_save_spy,
    _launch_browser,
    _open_recipes_tab,
    _open_settings,
)
from adt.linter.ui_config import load_ui_config  # noqa: 4, 12
from adt.linter.ui_engine import build_manifest  # noqa: 4, 12

REPO_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = REPO_DIR / "dist"
EVIDENCE_PATH = REPO_DIR / "tests" / "ui_evidence.json"


def _create_tiny_png(path: Path) -> None:
    """Write a valid 16x16 solid PNG image for photo upload and lightbox tests."""
    width, height = 16, 16
    raw_rows = b"".join(b"\x00" + (b"\x3d\x72\x50\xff" * width) for _ in range(height))

    def chunk(tag: bytes, payload: bytes) -> bytes:
        crc = zlib.crc32(tag + payload) & 0xFFFFFFFF
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png_bytes = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw_rows)) + chunk(b"IEND", b"")
    path.write_bytes(png_bytes)


def _install_evidence_recorder(page: Page, state_name: str = "default") -> None:
    """Record trusted browser interaction events against elements bearing data-testid."""
    page.add_init_script(
        f"""
        (() => {{
          window.__orbUiEvidenceEvents = [];
          window.__orbScreenStateId = {json.dumps(state_name)};
          window.__orbRecordTrustedEvent = (el, inputKind, trusted) => {{
            if (!el || !el.closest) return;
            const target = el.closest('[data-testid]');
            if (!target) return;
            const testId = target.getAttribute('data-testid');
            if (!testId) return;
            window.__orbUiEvidenceEvents.push({{
              control_id: testId,
              input_kind: inputKind,
              trusted: Boolean(trusted),
              control_state: target.disabled ? 'disabled' : 'enabled',
              screen_state_id: window.__orbScreenStateId || 'default'
            }});
          }};
          const bindDoc = (doc) => {{
            if (!doc || doc.__orbEvidenceBound) return;
            doc.__orbEvidenceBound = true;
            for (const evName of ['click', 'pointerdown', 'mousedown']) {{
              doc.addEventListener(evName, (ev) => {{
                window.__orbRecordTrustedEvent(ev.target, 'mouse', ev.isTrusted);
              }}, true);
            }}
            for (const evName of ['input', 'change', 'keydown']) {{
              doc.addEventListener(evName, (ev) => {{
                window.__orbRecordTrustedEvent(ev.target, 'keyboard', ev.isTrusted);
              }}, true);
            }}
          }};
          bindDoc(document);
          const scanIframes = () => {{
            document.querySelectorAll('iframe').forEach((f) => {{
              try {{
                if (f.contentDocument) bindDoc(f.contentDocument);
              }} catch {{}}
              f.addEventListener('load', () => {{
                try {{
                  if (f.contentDocument) bindDoc(f.contentDocument);
                }} catch {{}}
              }});
            }});
          }};
          window.__orbBindIframes = scanIframes;
          new MutationObserver(scanIframes).observe(document.documentElement || document, {{ childList: true, subtree: true }});
          const origAppend = Element.prototype.appendChild;
          Element.prototype.appendChild = function(node) {{
            const res = origAppend.call(this, node);
            if (node && node.tagName === 'IFRAME') {{
              node.addEventListener('load', () => {{
                try {{
                  const idoc = node.contentDocument;
                  if (idoc) bindDoc(idoc);
                }} catch {{}}
              }});
            }}
            return res;
          }};
        }})();
        """
    )


def _collect_events(page: Page, sink: list[dict[str, Any]]) -> None:
    """Drain recorded DOM interaction events from the current page and same-origin iframes."""
    events = page.evaluate(
        """() => {
          const out = [...(window.__orbUiEvidenceEvents || [])];
          window.__orbUiEvidenceEvents = [];
          document.querySelectorAll('iframe').forEach((f) => {
            try {
              const iw = f.contentWindow;
              if (iw && Array.isArray(iw.__orbUiEvidenceEvents)) {
                out.push(...iw.__orbUiEvidenceEvents);
                iw.__orbUiEvidenceEvents = [];
              }
            } catch {}
          });
          return out;
        }"""
    )
    if isinstance(events, list):
        sink.extend(events)


def _safe_click(page: Page, selector: str, timeout: int = 2000) -> bool:
    """Click first matching visible selector cleanly if present."""
    loc = page.locator(selector).first
    try:
        loc.wait_for(state="visible", timeout=timeout)
        loc.click(timeout=timeout)
        return True
    except Exception:  # noqa: 10
        return False


def _safe_fill(page: Page, selector: str, value: str, timeout: int = 2000) -> bool:
    """Fill first matching visible input cleanly if present."""
    loc = page.locator(selector).first
    try:
        loc.wait_for(state="visible", timeout=timeout)
        loc.fill(value, timeout=timeout)
        return True
    except Exception:  # noqa: 10
        return False


def _safe_select(page: Page, selector: str, value: str | None = None, index: int | None = None, timeout: int = 2000) -> bool:
    """Select an option cleanly with trusted mouse+keyboard pre-interaction."""
    loc = page.locator(selector).first
    try:
        loc.wait_for(state="visible", timeout=timeout)
        try:
            loc.click(timeout=timeout)
            loc.press("Escape")
        except Exception:  # noqa: 10
            pass
        if value is not None:
            loc.select_option(value, timeout=timeout)
        elif index is not None:
            loc.select_option(index=index, timeout=timeout)
        return True
    except Exception:  # noqa: 10
        return False


def _safe_check(page: Page, selector: str, checked: bool = True, timeout: int = 2000) -> bool:
    """Check or uncheck checkbox cleanly if visible."""
    loc = page.locator(selector).first
    try:
        loc.wait_for(state="visible", timeout=timeout)
        if checked:
            loc.check(timeout=timeout)
        else:
            loc.uncheck(timeout=timeout)
        return True
    except Exception:  # noqa: 10
        return False


def _exercise_empty_library_and_load_samples(page: Page, tmp_dir: Path, sink: list[dict[str, Any]]) -> None:
    """Delete all recipes cleanly via multi-select UI to exercise empty-library CTAs, then reload samples."""
    _open_recipes_tab(page)
    page.click("button[aria-label='More options']")
    if _safe_click(page, "[data-testid='menu.item']:has-text('Select Multiple Recipes')"):
        _safe_click(page, "[data-testid='library.select_all_btn']")
        if _safe_click(page, "[data-testid='library.batch_delete_btn']"):
            if not _safe_click(page, "[data-testid='confirm_dialog.confirm_btn']"):
                _safe_click(page, "[role='dialog'] button:has-text('Move to Trash')")
            page.wait_for_selector("[data-testid='library.empty_load_samples_btn']", timeout=8000)

    if not page.locator("[data-testid='library.empty_load_samples_btn']").is_visible():
        return

    # Test New Recipe CTA from empty library then cancel back
    if _safe_click(page, "[data-testid='library.empty_new_recipe_btn']"):
        _safe_click(page, "[data-testid='editor.cancel_btn']")

    # The empty-library import CTA opens the chooser without leaving Recipes.
    with page.expect_file_chooser():
        page.get_by_test_id("library.empty_import_btn").click()
    page.wait_for_selector("[data-testid='library.empty_load_samples_btn']", timeout=4000)

    if _safe_click(page, "[data-testid='library.empty_load_samples_btn']", timeout=4000):
        page.wait_for_selector("main h3", timeout=10000)
    _collect_events(page, sink)


def _exercise_library_and_folders(page: Page, sink: list[dict[str, Any]]) -> None:
    """Exercise library search, filter modal, chips, segmented view modes, folders, and multi-select."""
    _open_recipes_tab(page)
    _safe_click(page, "[data-testid='library.search_box'] svg")
    _safe_fill(page, "[data-testid='library.search_input']", "zzznomatch")
    _safe_click(page, "[data-testid='library.clear_filters_btn']")
    _safe_fill(page, "[data-testid='library.search_input']", "")

    # Exercise menu.backdrop dismissal directly once
    page.click("button[aria-label='More options']")
    if page.locator("[data-testid='menu.backdrop']").count() > 0:
        page.locator("[data-testid='menu.backdrop']").first.click(position={"x": 5, "y": 5})

    # Open Folder Manager from More options -> create Quick Dinners (auto-opens AddRecipesToFolderModal)
    page.click("button[aria-label='More options']")
    _safe_click(page, "[data-testid='menu.item']:has-text('Manage Folders')")
    if _safe_fill(page, "[data-testid='folder_manager.new_name_input']", "Quick Dinners"):
        _safe_click(page, "[data-testid='folder_manager.create_btn']")
        page.wait_for_selector("[data-testid='add_to_folder.save_btn']", timeout=4000)
        _safe_click(page, "[data-testid='add_to_folder.search_box'] svg")
        _safe_fill(page, "[data-testid='add_to_folder.search_input']", "Bars")
        _safe_click(page, "[data-testid='add_to_folder.clear_search_btn']")
        _safe_click(page, "[data-testid='add_to_folder.select_shown_btn']")
        _safe_click(page, "[data-testid='add_to_folder.clear_shown_btn']")
        _safe_check(page, "[data-testid='add_to_folder.recipe_checkbox']", True)
        _safe_click(page, "[data-testid='add_to_folder.save_btn']")
        page.wait_for_timeout(200)

    # Active Folder Banner inside Quick Dinners -> folder actions & create Temp Empty Folder
    _safe_click(page, "[data-testid='library.folder_add_recipes_btn']")
    _safe_click(page, "[data-testid='add_to_folder.cancel_btn']")
    if _safe_click(page, "[data-testid='library.print_folder_btn']"):
        _safe_click(page, "[data-testid='print_studio.close_btn']")
    if _safe_click(page, "[data-testid='library.manage_folders_btn']"):
        if _safe_fill(page, "[data-testid='folder_manager.new_name_input']", "Temp Empty Folder"):
            _safe_click(page, "[data-testid='folder_manager.create_btn']")
            _safe_click(page, "[data-testid='add_to_folder.cancel_btn']")
    if _safe_click(page, "[data-testid='library.empty_folder_add_btn']"):
        _safe_click(page, "[data-testid='add_to_folder.cancel_btn']")
    _safe_click(page, "[data-testid='library.all_recipes_btn']")

    # Re-open Folder Manager cleanly: edit Quick Dinners -> Weeknight Dinners, delete Temp Empty Folder, open/row/add/done
    page.click("button[aria-label='More options']")
    if _safe_click(page, "[data-testid='menu.item']:has-text('Manage Folders')"):
        if _safe_click(page, "[data-testid='folder_manager.edit_btn']"):
            _safe_fill(page, "[data-testid='folder_manager.edit_name_input']", "Weeknight Dinners")
            _safe_click(page, "[data-testid='folder_manager.save_edit_btn']")
            page.wait_for_timeout(200)
        try:
            page.locator("[data-testid='folder_manager.delete_btn']").last.click(timeout=2000)
            _safe_click(page, "[data-testid='confirm_dialog.confirm_btn']")
            page.wait_for_timeout(150)
        except Exception:  # noqa: 10
            pass
        if _safe_click(page, "[data-testid='folder_manager.add_recipes_btn']"):
            _safe_click(page, "[data-testid='add_to_folder.cancel_btn']")
        if _safe_click(page, "[data-testid='library.manage_folders_btn']"):
            try:
                page.locator("[data-testid='folder_manager.folder_row_btn']").first.click(timeout=2000)
            except Exception:  # noqa: 10
                pass
        if _safe_click(page, "[data-testid='library.manage_folders_btn']"):
            try:
                page.locator("[data-testid='folder_manager.open_btn']").first.click(timeout=2000)
            except Exception:  # noqa: 10
                pass
        if _safe_click(page, "[data-testid='library.manage_folders_btn']"):
            _safe_click(page, "[data-testid='folder_manager.done_btn']")
        _safe_click(page, "[data-testid='library.all_recipes_btn']")

    # Search for folder card by name
    _safe_fill(page, "[data-testid='library.search_input']", "Weeknight")
    _safe_click(page, "[data-testid='library.folder_search_card']")
    _safe_click(page, "[data-testid='library.all_recipes_btn']")
    _safe_fill(page, "[data-testid='library.search_input']", "")

    # Filter modal -> test controls -> close via dialog.backdrop click
    if _safe_click(page, "[data-testid='library.filters_btn']"):
        _safe_select(page, "[data-testid='recipe_filter.sort_select']", value="rating")
        _safe_check(page, "[data-testid='recipe_filter.only_photo_checkbox']", True)
        _safe_check(page, "[data-testid='recipe_filter.only_photo_checkbox']", False)
        _safe_click(page, "[data-testid='recipe_filter.reset_btn']")
        _safe_click(page, "[data-testid='recipe_filter.apply_btn']")
    if _safe_click(page, "[data-testid='library.filters_btn']"):
        try:
            page.locator("[data-testid='dialog.backdrop']").first.click(position={"x": 4, "y": 4}, timeout=1500)
        except Exception:  # noqa: 10
            pass

    for _ in range(4):
        if page.locator("[data-testid='dialog.backdrop']").count() == 0:
            break
        if not _safe_click(page, "button[aria-label='Close dialog']", timeout=800):
            page.keyboard.press("Escape")
        page.wait_for_timeout(150)

    # Chips + view switcher + surprise + multi-select batch toolbar
    _safe_click(page, "[data-testid='ui.chip']")
    _safe_click(page, "[data-testid='ui.chip']")
    if _safe_click(page, "[data-testid='library.surprise_btn']"):
        _safe_click(page, "button[aria-label='Back to Recipes']")

    # Switch to List & Expanded view modes
    seg_btns = page.locator("[data-testid='segmented_control.option']")
    if seg_btns.count() >= 3:
        seg_btns.nth(0).click()
        if _safe_click(page, "[data-testid='library.recipe_list_item']"):
            _safe_click(page, "button[aria-label='Back to Recipes']")
        seg_btns.nth(1).click()
        if _safe_click(page, "[data-testid='library.recipe_expanded_item']"):
            _safe_click(page, "button[aria-label='Back to Recipes']")
        seg_btns.nth(2).click()

    # Multi-select batch bar across List & Expanded & Card modes
    if _safe_click(page, "button[aria-label='More options']"):
        if not _safe_click(page, "[data-testid='menu.item']:has-text('Select Multiple Recipes')"):
            page.keyboard.press("Escape")
        if page.locator("[data-testid='menu.backdrop']").count() > 0:
            page.keyboard.press("Escape")
            page.wait_for_timeout(150)
        _safe_click(page, "[data-testid='library.recipe_card']")
        _safe_click(page, "[data-testid='library.select_all_btn']")
        if seg_btns.count() >= 3:
            seg_btns.nth(0).click()
            _safe_click(page, "[data-testid='library.list_select_checkbox']")
            seg_btns.nth(1).click()
            _safe_click(page, "[data-testid='library.expanded_select_checkbox']")
            seg_btns.nth(2).click()
        _safe_click(page, "[data-testid='library.batch_folder_btn']")
        _safe_select(page, "[data-testid='library.batch_folder_select']", index=1)
        _safe_click(page, "[data-testid='library.batch_folder_cancel_btn']")
        _safe_click(page, "[data-testid='library.batch_delete_btn']")
        _safe_click(page, "[data-testid='confirm_dialog.cancel_btn']")
        _safe_click(page, "[data-testid='library.batch_done_btn']")
        if _safe_click(page, "button[aria-label='More options']"):
            if not _safe_click(page, "[data-testid='menu.item']:has-text('Select Multiple Recipes')"):
                page.keyboard.press("Escape")
            _safe_click(page, "[data-testid='library.select_all_btn']")
            _safe_click(page, "[data-testid='library.batch_folder_btn']")
            _safe_select(page, "[data-testid='library.batch_folder_select']", index=1)
            _safe_click(page, "[data-testid='library.batch_folder_assign_btn']")
    _collect_events(page, sink)


def _exercise_editor_and_recipe_view(page: Page, tmp_dir: Path, sink: list[dict[str, Any]]) -> None:
    """Create a rich recipe exercising all editor & recipe-view & cook-mode controls."""
    # Test editor.remove_photo_btn on a sample recipe that already has a photo, then cancel
    _open_recipes_tab(page)
    if _safe_click(page, "main h3:has-text('Avalanche Bars')"):
        _safe_click(page, "button[aria-label='Edit recipe']")
        _safe_click(page, "[data-testid='editor.remove_photo_btn']")
        _safe_click(page, "[data-testid='editor.cancel_btn']")
        _safe_click(page, "[data-testid='confirm_dialog.confirm_btn']", timeout=1500)
        _safe_click(page, "button[aria-label='Back to Recipes']")

    page.click("[data-testid='sidebar.new_recipe_btn']")
    page.wait_for_selector("[data-testid='editor.title_input']")
    page.fill("[data-testid='editor.title_input']", "Chef Evidence Pasta")
    page.fill("[data-testid='editor.servings_input']", "4")
    page.fill("[data-testid='editor.serving_size_input']", "1 bowl")
    page.fill("[data-testid='editor.prep_min_input']", "15")
    page.fill("[data-testid='editor.cook_min_input']", "20")
    _safe_click(page, "[data-testid='editor.course_chip']")
    page.fill("[data-testid='editor.add_tag_input']", "Quick")
    page.click("[data-testid='editor.add_tag_btn']")
    _safe_click(page, "[data-testid='editor.remove_tag_btn']")
    page.fill("[data-testid='editor.add_tag_input']", "Italian")
    page.click("[data-testid='editor.add_tag_btn']")
    _safe_select(page, "[data-testid='editor.rating_select']", "5")
    _safe_click(page, "[data-testid='editor.collection_btn']")

    # Trigger photo OCR file input cleanly
    png1 = tmp_dir / "dish1.png"
    _create_tiny_png(png1)
    page.locator("[data-testid='editor.photo_file_input']").set_input_files(str(png1))
    page.wait_for_timeout(150)

    # Test Paste Text & Text File BEFORE overwriting final Chef Evidence Pasta ingredients/directions
    page.click("[data-testid='editor.paste_text_btn']")
    page.fill("[data-testid='editor.pasted_text_textarea']", "Pasta\nIngredients:\n1 cup flour\nDirections:\n1. Mix.")
    page.click("[data-testid='editor.paste_cancel_btn']")

    page.click("[data-testid='editor.paste_text_btn']")
    page.fill("[data-testid='editor.pasted_text_textarea']", "Pasta\nIngredients:\n1 cup flour\nDirections:\n1. Mix.")
    page.click("[data-testid='editor.paste_apply_btn']")
    _safe_click(page, "[data-testid='editor.paste_cancel_btn']")

    txt_recipe = tmp_dir / "mini.txt"
    txt_recipe.write_text("Toast\nIngredients:\n1 slice bread\nDirections:\nToast.", encoding="utf-8")
    try:
        with page.expect_file_chooser(timeout=2000) as fc:
            page.click("[data-testid='editor.text_file_btn']")
        fc.value.set_files(str(txt_recipe))
        page.wait_for_timeout(250)
    except Exception:  # noqa: 10
        pass
    try:
        with page.expect_file_chooser(timeout=2000) as fc:
            page.click("[data-testid='editor.scan_photo_btn']")
        fc.value.set_files([])
    except Exception:  # noqa: 10
        pass

    # Import URL modal + fallback HTML
    page.click("[data-testid='editor.import_url_btn']")
    page.fill("[data-testid='editor.import_url_input']", "https://127.0.0.1:1/nonexistent")
    page.click("[data-testid='editor.fetch_url_btn']")
    try:
        page.wait_for_selector("[data-testid='editor.pasted_html_textarea']", timeout=6000)
        page.fill("[data-testid='editor.pasted_html_textarea']", "<h1>Paste Dish</h1><p>1 cup water</p>")
        page.click("[data-testid='editor.parse_pasted_html_btn']")
    except Exception:  # noqa: 10
        pass
    if page.locator("[data-testid='dialog.backdrop']").count() > 0:
        if not _safe_click(page, "button[aria-label='Close dialog']"):
            page.keyboard.press("Escape")
    page.wait_for_timeout(150)

    # Restore exact Chef Evidence Pasta fields, rich ingredients (substitutable) & timed/link steps
    page.fill("[data-testid='editor.title_input']", "Chef Evidence Pasta")
    if page.locator("[data-testid='editor.ing_heading_input']").count() == 0:
        page.click("[data-testid='editor.add_ing_heading_btn']")
    page.locator("[data-testid='editor.ing_heading_input']").first.fill("Pasta Base")
    page.locator("[data-testid='editor.ing_row_input']").first.fill("1 cup all-purpose flour")
    if page.locator("[data-testid='editor.ing_row_input']").count() < 2:
        page.click("[data-testid='editor.add_ingredient_btn']")
    page.locator("[data-testid='editor.ing_row_input']").nth(1).fill("2 tbsp butter")

    if page.locator("[data-testid='editor.dir_heading_input']").count() == 0:
        page.click("[data-testid='editor.add_dir_heading_btn']")
    page.locator("[data-testid='editor.dir_heading_input']").first.fill("Preparation")
    page.locator("[data-testid='editor.dir_step_textarea']").first.fill("Simmer sauce for 10 minutes then toss with pasta.")
    _safe_click(page, "[data-testid='editor.dir_note_toggle_btn']")
    if page.locator("[data-testid='editor.dir_note_input']").count() > 0:
        page.locator("[data-testid='editor.dir_note_input']").first.fill("Stir gently.")
    if page.locator("[data-testid='editor.dir_step_textarea']").count() < 2:
        page.click("[data-testid='editor.add_step_btn']")
    page.locator("[data-testid='editor.dir_step_textarea']").nth(1).fill("Bake for 5 minutes and see [Sauce Guide](https://example.com/guide).")

    page.fill("[data-testid='editor.description_textarea']", "Rich test dish for verification")
    page.fill("[data-testid='editor.notes_textarea']", "Serve warm see [Notes Guide](https://example.com/notes).")
    page.fill("[data-testid='editor.source_url_input']", "https://example.com/pasta")
    page.fill("[data-testid='editor.source_name_input']", "Test Kitchen")
    page.click("[data-testid='editor.save_btn']")
    page.wait_for_selector("h1:has-text('Chef Evidence Pasta')", timeout=8000)

    # Edit once so Recipe History has 2 versions
    page.click("button[aria-label='Edit recipe']")
    page.fill("[data-testid='editor.notes_textarea']", "Serve warm with basil.")
    page.fill("[data-testid='editor.title_input']", "Chef Evidence Pasta")
    page.click("[data-testid='editor.save_btn']")
    page.wait_for_selector("h1:has-text('Chef Evidence Pasta')", timeout=8000)

    # Exercise RecipeView controls
    _safe_click(page, "[data-testid='recipe_view.meal_slots_btn']")
    _safe_click(page, "[data-testid='recipe_view.meal_slot_chip']")
    page.fill("[data-testid='recipe_view.scale_input']", "2")
    _safe_click(page, "[data-testid='recipe_view.toggle_ingredients_btn']")
    _safe_click(page, "[data-testid='recipe_view.toggle_ingredients_btn']")
    page.locator("[data-testid='recipe_view.ingredient_checkbox']").first.click()

    # Inline unit converter
    _safe_click(page, "[data-testid='recipe_view.inline_convert_btn']")
    _safe_click(page, "[data-testid='recipe_view.inline_unit_cancel_btn']")
    _safe_click(page, "[data-testid='recipe_view.inline_convert_btn']")
    _safe_select(page, "[data-testid='recipe_view.inline_unit_select']", "g")
    _safe_click(page, "[data-testid='recipe_view.remove_unit_btn']")

    # Substitutes drawer (use, disallow, restore, close)
    if _safe_click(page, "[data-testid='recipe_view.inline_sub_btn']"):
        _safe_click(page, "[data-testid='recipe_view.disallow_sub_btn']")
        _safe_click(page, "[data-testid='recipe_view.restore_sub_btn']")
        _safe_click(page, "[data-testid='recipe_view.use_sub_btn']")
    if _safe_click(page, "[data-testid='recipe_view.inline_sub_btn']"):
        _safe_click(page, "[data-testid='recipe_view.close_sub_btn']")

    # Notes & Cook Log
    page.fill("[data-testid='recipe_view.new_note_input']", "Checked browning at 8 min")
    page.click("[data-testid='recipe_view.add_note_btn']")
    if not page.get_by_test_id("nutrition.toggle_details_btn").is_visible():
        page.get_by_test_id("recipe_view.toggle_nutrition_btn").click()
    page.get_by_test_id("nutrition.entire_batch_btn").click()
    page.get_by_test_id("nutrition.per_serving_btn").click()
    page.get_by_test_id("nutrition.toggle_details_btn").click()
    page.get_by_test_id("recipe_view.toggle_nutrition_btn").click()

    page.click("[data-testid='recipe_view.log_cook_btn']")
    _safe_click(page, "[data-testid='recipe_view.log_star_btn']")
    page.fill("[data-testid='recipe_view.log_notes_textarea']", "Delicious batch!")
    _safe_click(page, "button:has-text('Save Log')")

    # RichText external link (prevent external navigation via popup capture)
    try:
        if page.locator("[data-testid='rich_text.link']").count() > 0:
            with page.expect_popup(timeout=1500) as pop:
                page.locator("[data-testid='rich_text.link']").first.click()
            pop.value.close()
    except Exception:  # noqa: 10
        pass

    # Seed a version snapshot in IndexedDB so Version History shows recipe_history.restore_btn
    page.evaluate(
        """async () => {
          await new Promise((resolve) => {
            const req = indexedDB.open('OpenRecipeBookDB');
            req.onsuccess = () => {
              const db = req.result;
              const rtx = db.transaction(['recipes', 'recipeVersions'], 'readwrite');
              const getAll = rtx.objectStore('recipes').getAll();
              getAll.onsuccess = () => {
                const match = (getAll.result || []).find((r) => r.title === 'Chef Evidence Pasta') || (getAll.result || [])[0];
                if (match) {
                  rtx.objectStore('recipeVersions').put({
                    id: 'ver-evidence-seed',
                    recipeId: match.id,
                    timestamp: new Date().toISOString(),
                    summary: 'Seed snapshot for restore verification',
                    snapshot: { ...match, notes: 'Prior snapshot notes' }
                  });
                }
              };
              rtx.oncomplete = resolve;
            };
          });
        }"""
    )
    # Menu modals from RecipeView: Folders, Meal Plan, Unit Converter, Version history
    for menu_label, fn in [
        ("Folders", lambda: (
            _safe_click(page, "[data-testid='folder_assignment.folder_checkbox']"),
            page.fill("[data-testid='folder_assignment.new_folder_input']", "Italian Favorites"),
            page.click("[data-testid='folder_assignment.add_folder_btn']"),
            _safe_click(page, "[data-testid='folder_assignment.cancel_btn']"),
        )),
        ("Folders", lambda: (
            _safe_click(page, "[data-testid='folder_assignment.folder_checkbox']"),
            _safe_click(page, "[data-testid='folder_assignment.save_btn']"),
            page.wait_for_timeout(300),
        )),
        ("Add to meal plan", lambda: (
            page.click("[data-testid='add_to_meal_plan.date_input']"),
            page.fill("[data-testid='add_to_meal_plan.date_input']", "2026-12-10"),
            _safe_select(page, "[data-testid='add_to_meal_plan.slot_select']", index=0),
            page.fill("[data-testid='add_to_meal_plan.servings_input']", "2"),
            _safe_click(page, "[data-testid='add_to_meal_plan.cancel_btn']"),
        )),
        ("Add to meal plan", lambda: (
            page.click("[data-testid='add_to_meal_plan.date_input']"),
            page.fill("[data-testid='add_to_meal_plan.date_input']", "2026-12-10"),
            _safe_select(page, "[data-testid='add_to_meal_plan.slot_select']", index=0),
            page.fill("[data-testid='add_to_meal_plan.servings_input']", "2"),
            _safe_click(page, "[data-testid='add_to_meal_plan.save_btn']"),
            page.wait_for_timeout(300),
        )),
        ("Unit converter", lambda: (
            page.click("[data-testid='unit_converter.amount_input']"),
            page.fill("[data-testid='unit_converter.amount_input']", "2"),
            _safe_select(page, "[data-testid='unit_converter.from_unit_select']", "cup"),
            _safe_select(page, "[data-testid='unit_converter.to_unit_select']", "ml"),
            _safe_select(page, "[data-testid='unit_converter.density_select']", index=1),
            page.click("[data-testid='unit_converter.ingredient_input']"),
            page.fill("[data-testid='unit_converter.ingredient_input']", "flour"),
            _safe_click(page, "[data-testid='unit_converter.cancel_btn']"),
        )),
        ("Version history", lambda: (
            _safe_click(page, "[data-testid='recipe_history.close_btn']"),
            page.wait_for_timeout(150),
        )),
        ("Version history", lambda: (
            _safe_click(page, "[data-testid='recipe_history.restore_btn']"),
            page.wait_for_timeout(300),
        )),
    ]:
        page.click("button[aria-label='More options']")
        if _safe_click(page, f"[data-testid='menu.item']:has-text('{menu_label}')"):
            fn()
        for _ in range(4):
            if page.locator("[data-testid='dialog.backdrop']").count() == 0 and page.locator("[data-testid='menu.backdrop']").count() == 0:
                break
            if not _safe_click(page, "button[aria-label='Close dialog']", timeout=400):
                if page.locator("[data-testid='dialog.backdrop']").count() > 0 or page.locator("[data-testid='menu.backdrop']").count() > 0:
                    page.keyboard.press("Escape")
            page.wait_for_timeout(120)

    # Cook Mode
    if page.locator("[data-testid='recipe_view.desktop_cook_btn']").count() == 0:
        _safe_click(page, "main h3")
    page.click("[data-testid='recipe_view.desktop_cook_btn']")
    page.wait_for_selector("[data-testid='cook_mode.steps_btn']")
    _safe_click(page, "[data-testid='cook_mode.detected_timer_btn']")
    _safe_click(page, "[data-testid='cook_mode.quick_timer_btn']")
    page.click("[data-testid='cook_mode.timers_btn']")
    page.click("[data-testid='cook_mode.add_timer_btn']")
    page.fill("[data-testid='cook_mode.timer_label_input']", "Simmer")
    page.fill("[data-testid='cook_mode.timer_minutes_input']", "1")
    page.fill("[data-testid='cook_mode.timer_seconds_input']", "30")
    page.click("[data-testid='cook_mode.timer_start_btn']")
    page.click("[data-testid='cook_mode.add_timer_btn']")
    page.click("[data-testid='cook_mode.timer_cancel_btn']")
    page.click("[data-testid='cook_mode.drawer_backdrop']", position={"x": 5, "y": 5})

    page.click("[data-testid='cook_mode.ingredients_btn']")
    _safe_click(page, "[data-testid='cook_mode.ingredient_checkbox']")
    page.click("[data-testid='cook_mode.drawer_backdrop']", position={"x": 5, "y": 5})
    page.click("[data-testid='cook_mode.steps_btn']")
    _safe_click(page, "[data-testid='cook_mode.step_done_checkbox']")
    _safe_click(page, "[data-testid='cook_mode.step_row']")
    if page.locator("[data-testid='cook_mode.drawer_backdrop']").count() > 0:
        page.click("[data-testid='cook_mode.drawer_backdrop']", position={"x": 5, "y": 5})
    _safe_click(page, "[data-testid='cook_mode.next_step_btn']")
    _safe_click(page, "[data-testid='cook_mode.prev_step_btn']")
    _safe_click(page, "button[aria-label='Exit Cook Mode']")
    _collect_events(page, sink)


def _exercise_planner_totals_shopping(page: Page, sink: list[dict[str, Any]]) -> None:
    """Exercise Meal Planner, Ingredient Totals, RecipePicker, and Shopping List controls."""
    # Meal Planner
    page.click("[data-testid='sidebar.tab_planner']")
    page.wait_for_selector("[data-testid='planner.today_btn']")
    page.click("[data-testid='planner.today_btn']")

    _safe_click(page, "[data-testid='planner.add_slot_btn']")
    _safe_click(page, "[data-testid='planner.add_cancel_btn']")
    _safe_click(page, "[data-testid='planner.add_slot_btn']")
    page.fill("[data-testid='recipe_picker.search_input']", "Chef")
    _safe_click(page, "[data-testid='recipe_picker.result_item']")
    page.click("[data-testid='planner.add_date_input']")
    page.fill("[data-testid='planner.add_date_input']", date.today().isoformat())
    _safe_select(page, "[data-testid='planner.add_slot_select']", index=0)
    page.fill("[data-testid='planner.add_multiplier_input']", "2")
    _safe_click(page, "[data-testid='planner.add_change_recipe_btn']")
    page.fill("[data-testid='recipe_picker.search_input']", "Salad Side")
    page.click("[data-testid='recipe_picker.custom_meal_btn']")
    page.fill("[data-testid='planner.custom_dish_input']", "Salad Side")
    _safe_click(page, "button:has-text('Add to Plan')")

    # Meal Slots modal (new_slot_input, add_slot_submit_btn, slots_reset_btn)
    page.click("button[aria-label='Meal planner options']")
    if _safe_click(page, "[data-testid='menu.item']:has-text('Meal Slots')"):
        page.fill("[data-testid='planner.new_slot_input']", "Supper")
        page.click("[data-testid='planner.add_slot_submit_btn']")
        _safe_click(page, "[data-testid='planner.slots_reset_btn']")
        _safe_click(page, "[data-testid='planner.slots_done_btn']")

    # Click meal card -> duplicate, move, and remove modal actions
    if _safe_click(page, "[data-testid='planner.meal_card']"):
        page.click("[data-testid='planner.move_date_input']")
        page.fill("[data-testid='planner.move_date_input']", date.today().isoformat())
        _safe_select(page, "[data-testid='planner.move_slot_select']", index=1)
        _safe_click(page, "[data-testid='planner.meal_duplicate_btn']")
    if _safe_click(page, "[data-testid='planner.meal_card']"):
        page.click("[data-testid='planner.move_date_input']")
        page.fill("[data-testid='planner.move_date_input']", date.today().isoformat())
        _safe_select(page, "[data-testid='planner.move_slot_select']", index=0)
        _safe_click(page, "[data-testid='planner.meal_move_btn']")
    if _safe_click(page, "[data-testid='planner.meal_card']"):
        _safe_click(page, "[data-testid='planner.meal_remove_btn']")

    for _ in range(3):
        if page.locator("[data-testid='dialog.backdrop']").count() == 0:
            break
        page.keyboard.press("Escape")
        page.wait_for_timeout(150)

    # Save week & Saved Plans
    page.click("[data-testid='planner.save_week_btn']")
    page.fill("[data-testid='planner.save_week_name_input']", "Test Week")
    page.click("[data-testid='planner.save_week_cancel_btn']")
    page.click("[data-testid='planner.save_week_btn']")
    page.fill("[data-testid='planner.save_week_name_input']", "Test Week")
    page.click("[data-testid='planner.save_week_submit_btn']")

    page.click("[data-testid='planner.saved_plans_btn']")
    page.locator("[data-testid='planner.menus_close_btn']").click()
    page.wait_for_selector("[data-testid='dialog.backdrop']", state="detached", timeout=3000)

    page.click("[data-testid='planner.saved_plans_btn']")
    page.fill("[data-testid='planner.menus_save_name_input']", "Template Plan")
    page.click("[data-testid='planner.menus_save_btn']")
    _safe_click(page, "[data-testid='planner.menu_apply_btn']")
    for _ in range(4):
        if page.locator("[data-testid='dialog.backdrop']").count() == 0:
            break
        if not _safe_click(page, "[data-testid='planner.menus_close_btn']", timeout=400):
            if page.locator("[data-testid='dialog.backdrop']").count() > 0:
                page.keyboard.press("Escape")
        page.wait_for_timeout(120)

    # Month cell view
    seg = page.locator("[data-testid='segmented_control.option']")
    if seg.count() >= 2:
        seg.nth(1).click()
        _safe_click(page, "[data-testid='planner.month_cell']")
        page.keyboard.press("Escape")
        seg.nth(0).click()
        page.click("[data-testid='planner.today_btn']")

    page.click("[data-testid='planner.add_to_shopping_btn']")
    _safe_click(page, "button:has-text('Add')")

    # Ingredient Totals
    page.click("[data-testid='sidebar.tab_totals']")
    page.wait_for_selector("[data-testid='totals.add_recipe_btn']")
    page.click("[data-testid='totals.add_folder_btn']")
    _safe_click(page, "[data-testid='totals.folder_cancel_btn']")
    page.click("[data-testid='totals.add_folder_btn']")
    _safe_click(page, "[data-testid='totals.folder_row_btn']")
    if page.locator("[data-testid='dialog.backdrop']").count() > 0:
        page.keyboard.press("Escape")
        page.wait_for_timeout(150)

    page.click("[data-testid='totals.add_recipe_btn']")
    _safe_click(page, "[data-testid='recipe_picker.result_item']")
    page.click("[data-testid='totals.save_combo_btn']")
    page.fill("[data-testid='totals.combo_name_input']", "Sunday Combo")
    page.click("[data-testid='totals.combo_cancel_btn']")
    page.click("[data-testid='totals.save_combo_btn']")
    page.fill("[data-testid='totals.combo_name_input']", "Sunday Combo")
    page.click("[data-testid='totals.combo_save_btn']")
    _safe_click(page, "[data-testid='totals.apply_combo_btn']")

    _safe_click(page, "[data-testid='totals.toggle_trace_btn']")
    if _safe_click(page, "[data-testid='totals.convert_btn']"):
        page.keyboard.press("Escape")
    page.click("[data-testid='totals.custom_ingredients_btn']")
    page.keyboard.press("Escape")
    _safe_click(page, "[data-testid='totals.clear_all_btn']")
    _safe_click(page, "[data-testid='totals.apply_combo_btn']")
    _safe_click(page, "[data-testid='totals.add_to_shopping_btn']")

    # Shopping List
    page.click("[data-testid='sidebar.tab_shopping']")
    page.wait_for_selector("[data-testid='shopping.new_list_btn']")
    page.click("[data-testid='shopping.new_list_btn']")
    page.fill("[data-testid='shopping.new_list_name_input']", "Weekend Market")
    page.click("[data-testid='shopping.new_list_cancel_btn']")
    page.click("[data-testid='shopping.new_list_btn']")
    page.fill("[data-testid='shopping.new_list_name_input']", "Weekend Market")
    page.click("[data-testid='shopping.new_list_create_btn']")
    _safe_select(page, "[data-testid='shopping.list_select']", index=1)
    if _safe_click(page, "[data-testid='shopping.open_planner_btn']"):
        page.click("[data-testid='sidebar.tab_shopping']")
        page.wait_for_selector("[data-testid='shopping.list_select']")
    _safe_select(page, "[data-testid='shopping.list_select']", index=0)

    for idx in range(6):
        page.fill("[data-testid='shopping.add_item_input']", f"1 lb item {idx}")
        page.click("[data-testid='shopping.add_item_btn']")
    page.fill("[data-testid='shopping.filter_items_input']", "item")
    page.fill("[data-testid='shopping.filter_items_input']", "")
    page.locator("[data-testid='shopping.item_checkbox']").first.click()
    _safe_click(page, "[data-testid='shopping.toggle_aisle_btn']")
    page.locator("[data-testid='shopping.item_text_btn']").first.dblclick()
    if _safe_click(page, "[data-testid='shopping.edit_item_input']"):
        page.fill("[data-testid='shopping.edit_item_input']", "2 lb item 0")
        page.keyboard.press("Enter")

    # Item menu -> Move to Pantry first -> Need to Buy -> Change Aisle
    page.locator("button[aria-label^='Actions for']").first.click()
    if _safe_click(page, "[data-testid='menu.item']:has-text('I Have This (Pantry)')"):
        _safe_click(page, "[data-testid='shopping.need_to_buy_btn']")
    elif page.locator("[data-testid='menu.backdrop']").count() > 0:
        page.keyboard.press("Escape")
    page.locator("button[aria-label^='Actions for']").first.click()
    if _safe_click(page, "[data-testid='menu.item']:has-text('Change Aisle')"):
        _safe_click(page, "[data-testid='shopping.pick_aisle_btn']")

    # Shopping list menu -> Aisles Order
    page.click("button[aria-label='Shopping list menu']")
    if _safe_click(page, "[data-testid='menu.item']:has-text('Aisles Order')"):
        page.fill("[data-testid='shopping.custom_aisle_input']", "Bakery Corner")
        page.click("[data-testid='shopping.add_custom_aisle_btn']")
        page.click("[data-testid='shopping.reset_aisles_btn']")
        _safe_click(page, "[data-testid='confirm_dialog.confirm_btn']")
        page.click("[data-testid='shopping.aisles_done_btn']")
    if page.locator("[data-testid='menu.backdrop']").count() > 0:
        page.keyboard.press("Escape")

    if page.locator("[data-testid='shopping.item_checkbox']").count() > 0:
        page.locator("[data-testid='shopping.item_checkbox']").first.click()
    _safe_click(page, "[data-testid='shopping.clear_checked_btn']")
    _collect_events(page, sink)


def _exercise_settings_and_gallery(page: Page, tmp_dir: Path, sink: list[dict[str, Any]]) -> None:
    """Exercise ComponentGallery (when DEV), SettingsView, UnitConversions, StorageLocationModal, SyncGuide, Trash, Toast."""
    if _safe_click(page, "[data-testid='sidebar.tab_gallery']", timeout=400):
        page.wait_for_selector("[data-testid='gallery.new_recipe_btn']")
        for tid in ("gallery.new_recipe_btn", "gallery.secondary_btn", "gallery.favorite_btn", "gallery.multiplier_btn", "gallery.star_btn"):
            _safe_click(page, f"[data-testid='{tid}']")

    # Settings View
    _open_settings(page)
    page.click("[data-testid='settings.theme_btn']")
    page.click("[data-testid='settings.accent_btn']")
    _safe_click(page, "[data-testid='settings.locale_btn'][data-locale-id='es']")
    _safe_click(page, "[data-testid='settings.locale_btn'][data-locale-id='en']")
    page.locator("[data-testid='settings.custom_color_input']").click()
    page.locator("[data-testid='settings.custom_color_input']").fill("#447755")
    page.fill("[data-testid='settings.custom_hex_input']", "#3d7250")

    # Sync Guide
    page.click("[data-testid='settings.sync_guide_btn']")
    page.click("[data-testid='sync_guide.close_btn']")

    # Unit Conversions modal (Units + Densities tabs)
    page.click("[data-testid='settings.manage_conversions_btn']")
    page.fill("[data-testid='unit_conversions.search_input']", "")
    page.click("[data-testid='unit_conversions.add_unit_btn']")
    page.fill("[data-testid='unit_conversions.unit_key_input']", "handful")
    page.fill("[data-testid='unit_conversions.unit_label_input']", "Handful")
    _safe_select(page, "[data-testid='unit_conversions.unit_family_select']", "volume")
    page.fill("[data-testid='unit_conversions.unit_factor_input']", "60")
    page.fill("[data-testid='unit_conversions.unit_aliases_input']", "handfuls")
    page.click("[data-testid='unit_conversions.unit_cancel_btn']")

    page.click("[data-testid='unit_conversions.add_unit_btn']")
    page.fill("[data-testid='unit_conversions.unit_key_input']", "pinch_test")
    page.fill("[data-testid='unit_conversions.unit_label_input']", "Pinch Test")
    _safe_select(page, "[data-testid='unit_conversions.unit_family_select']", "volume")
    page.fill("[data-testid='unit_conversions.unit_factor_input']", "0.5")
    page.click("[data-testid='unit_conversions.unit_save_btn']")

    _safe_click(page, "[data-testid='unit_conversions.unit_edit_btn']")
    page.click("[data-testid='unit_conversions.unit_save_btn']")
    _safe_click(page, "[data-testid='unit_conversions.unit_revert_btn']")
    if not _safe_click(page, "button[aria-label='Remove unit cup']", timeout=1000):
        _safe_click(page, "button[aria-label^='Remove unit']")
    page.fill("[data-testid='unit_conversions.search_input']", "zzznomatch")
    _safe_click(page, "[data-testid='unit_conversions.unit_restore_btn']")
    page.fill("[data-testid='unit_conversions.search_input']", "")

    page.click("[data-testid='unit_conversions.tab_densities_btn']")
    page.fill("[data-testid='unit_conversions.search_input']", "water")
    _safe_click(page, "button[aria-label^='Remove density']")
    page.fill("[data-testid='unit_conversions.search_input']", "zzznomatch")
    _safe_click(page, "[data-testid='unit_conversions.density_restore_btn']", timeout=6000)
    page.fill("[data-testid='unit_conversions.search_input']", "")

    page.click("[data-testid='unit_conversions.add_density_btn']")
    page.fill("[data-testid='unit_conversions.density_name_input']", "Matcha")
    page.fill("[data-testid='unit_conversions.density_value_input']", "0.42")
    page.fill("[data-testid='unit_conversions.density_category_input']", "Spices")
    page.fill("[data-testid='unit_conversions.density_aliases_input']", "green tea")
    page.fill("[data-testid='unit_conversions.density_source_input']", "Lab")
    page.click("[data-testid='unit_conversions.density_cancel_btn']")

    page.click("[data-testid='unit_conversions.add_density_btn']")
    page.fill("[data-testid='unit_conversions.density_name_input']", "Oat Flour Test")
    page.fill("[data-testid='unit_conversions.density_value_input']", "0.48")
    page.click("[data-testid='unit_conversions.density_save_btn']")

    _safe_click(page, "[data-testid='unit_conversions.density_edit_btn']")
    page.click("[data-testid='unit_conversions.density_save_btn']")
    _safe_click(page, "[data-testid='unit_conversions.density_revert_btn']")
    _safe_click(page, "[data-testid='unit_conversions.tab_units_btn']")
    page.click("[data-testid='unit_conversions.reset_all_btn']")
    page.click("[data-testid='unit_conversions.done_btn']")

    # UserIngredientsModal (all controls)
    if _safe_click(page, "[data-testid='settings.manage_ingredients_btn']"):
        page.fill("[data-testid='ingredients.search_input']", "flour")
        _safe_click(page, "[data-testid='ingredients.filter_subs_btn']")
        page.fill("[data-testid='ingredients.search_input']", "")
        _safe_click(page, "[data-testid='ingredients.subs_toggle_btn']")
        _safe_click(page, "[data-testid='ingredients.filter_subs_btn']")
        page.click("[data-testid='ingredients.add_btn']")
        page.fill("[data-testid='ingredients.name_input']", "oat milk")
        page.fill("[data-testid='ingredients.aisle_input']", "Dairy")
        page.fill("[data-testid='ingredients.aliases_input']", "oatmilk")
        _safe_select(page, "[data-testid='ingredients.unit_family_select']", "volume")
        page.fill("[data-testid='ingredients.density_input']", "1.03")
        page.click("[data-testid='ingredients.cancel_btn']")
        page.click("[data-testid='ingredients.add_btn']")
        page.fill("[data-testid='ingredients.name_input']", "almond milk")
        page.fill("[data-testid='ingredients.aisle_input']", "Dairy")
        page.click("[data-testid='ingredients.save_btn']")
        _safe_click(page, "[data-testid='ingredients.export_btn']")
        ing_json = tmp_dir / "custom_ingredients.json"
        ing_json.write_text(json.dumps([{"name": "spelt flour", "aisle": "Baking", "aliases": ["spelt"], "unitFamily": "volume", "gramsPerMl": 0.55}]), encoding="utf-8")
        try:
            with page.expect_file_chooser(timeout=2000) as fc_ing:
                page.click("[data-testid='ingredients.import_btn']")
            fc_ing.value.set_files(str(ing_json))
            page.wait_for_timeout(200)
        except Exception:  # noqa: 10
            pass
        _safe_click(page, "button[aria-label='Close dialog']")

    # StorageLocationModal + ChangeSaveLocationModal (desktop)
    if _safe_click(page, "[data-testid='settings.change_save_location_btn']"):
        page.wait_for_selector("[data-testid='change_location.cancel_btn']", timeout=4000)
        _safe_fill(page, "[data-testid='change_location.path_input']", "CustomSync/TempCancel", timeout=3000)
        _safe_click(page, "[data-testid='change_location.cancel_btn']", timeout=3000)
        page.wait_for_timeout(150)
        if _safe_click(page, "[data-testid='settings.change_save_location_btn']"):
            page.wait_for_selector("[data-testid='change_location.confirm_btn']", timeout=4000)
            _safe_fill(page, "[data-testid='change_location.path_input']", "CustomSync/FamilyRecipes", timeout=3000)
            _safe_click(page, "[data-testid='change_location.confirm_btn']", timeout=3000)
            page.wait_for_timeout(200)
            if _safe_click(page, "[data-testid='settings.browse_storage_btn']"):
                _safe_click(page, "[data-testid='storage_modal.dismiss_transfer_btn']")
                _safe_click(page, "[data-testid='storage_modal.done_btn']")
            _safe_click(page, "[data-testid='settings.history_switch_btn']")
            _safe_click(page, "[data-testid='settings.transfer_remove_old_checkbox']")
            _safe_click(page, "[data-testid='settings.transfer_dismiss_btn']")
            _safe_click(page, "[data-testid='settings.history_copy_path_btn']")
            _safe_click(page, "[data-testid='settings.history_switch_btn']")
            _safe_click(page, "[data-testid='settings.transfer_files_btn']", timeout=3000)
            page.wait_for_timeout(400)

    _safe_click(page, "[data-testid='settings.browse_storage_btn']")
    _safe_click(page, "[data-testid='storage_modal.copy_path_btn']")
    _safe_click(page, "[data-testid='storage_modal.rescan_btn']")
    _safe_click(page, "[data-testid='storage_modal.sync_guide_btn']")
    _safe_click(page, "[data-testid='sync_guide.close_btn']")
    st_txt = tmp_dir / "st_extra.txt"
    st_txt.write_text("Tea\nIngredients:\n1 cup water\nDirections:\nBoil.", encoding="utf-8")
    try:
        with page.expect_file_chooser(timeout=2000) as fc_st:
            page.click("[data-testid='storage_modal.add_files_btn']")
        fc_st.value.set_files(str(st_txt))
        page.wait_for_timeout(200)
    except Exception:  # noqa: 10
        pass
    page.fill("[data-testid='storage_modal.search_input']", "a")
    _safe_click(page, "button[aria-label='Clear file filter']")
    _safe_click(page, "[data-testid='storage_modal.done_btn']")
    if _safe_click(page, "[data-testid='settings.browse_storage_btn']"):
        _safe_click(page, "[data-testid='storage_modal.open_file_btn']")
        _safe_click(page, "[data-testid='storage_modal.done_btn']", timeout=500)
        if page.locator("[data-testid='dialog.backdrop']").count() > 0:
            page.keyboard.press("Escape")
    _open_settings(page)

    # Exercise Remove Samples & Trash Restore / Empty before backup restore alters sample recipes
    if _safe_click(page, "[data-testid='settings.remove_samples_btn']"):
        _safe_click(page, "[data-testid='confirm_dialog.cancel_btn']")
    _open_recipes_tab(page)
    _safe_click(page, "[data-testid='library.all_recipes_btn']", timeout=500)
    _safe_click(page, "[data-testid='library.clear_filters_btn']", timeout=500)
    page.locator("main h3").first.click()
    page.click("button[aria-label='More options']")
    page.click("[data-testid='menu.item']:has-text('Delete recipe')")
    page.click("[data-testid='confirm_dialog.confirm_btn']")
    _safe_click(page, "[data-testid='toast.undo_btn']")
    page.wait_for_selector("main h3", timeout=5000)
    page.locator("main h3").first.click()
    page.click("button[aria-label='More options']")
    page.click("[data-testid='menu.item']:has-text('Delete recipe')")
    page.click("[data-testid='confirm_dialog.confirm_btn']")
    page.wait_for_timeout(200)
    if page.locator("main h3").count() >= 1:
        page.locator("main h3").first.click()
        page.click("button[aria-label='More options']")
        page.click("[data-testid='menu.item']:has-text('Delete recipe')")
        page.click("[data-testid='confirm_dialog.confirm_btn']")
    _open_settings(page)
    _safe_click(page, "[data-testid='settings.restore_trash_btn']")
    if _safe_click(page, "[data-testid='settings.empty_trash_btn']"):
        _safe_click(page, "[data-testid='confirm_dialog.confirm_btn']")

    # Settings Export & Restore Backup Diff Modal (with added + modified + local-only recipes)
    _safe_click(page, "[data-testid='settings.export_backup_btn']")
    bak_zip = tmp_dir / "orb_diff_test.openrecipebook.zip"
    with zipfile.ZipFile(bak_zip, "w") as zf:
        zf.writestr("manifest.json", json.dumps({"format": "openrecipebook-library", "version": 1, "exportedAt": "2026-12-07T00:00:00Z"}))
        zf.writestr("recipes/recipe-avalanche-bars.json", json.dumps({
            "id": "recipe-avalanche-bars",
            "title": "Avalanche Bars",
            "description": "Updated chewy bars",
            "servings": 16,
            "tags": [],
            "courses": [],
            "ingredientGroups": [{"id": "ig-1", "heading": "", "items": [{"id": "ing-1", "raw": "1 cup rolled oats"}]}],
            "directionGroups": [{"id": "dg-1", "heading": "", "steps": [{"id": "step-1", "text": "Mix everything well."}]}],
            "createdAt": "2026-11-13T12:00:00Z",
            "updatedAt": "2026-12-08T00:00:00Z",
            "schemaVersion": 1,
        }))
        zf.writestr("recipes/bak-extra-1.json", json.dumps({
            "id": "bak-extra-1",
            "title": "Backup Mint Tea",
            "description": "",
            "servings": 2,
            "tags": [],
            "courses": [],
            "ingredientGroups": [{"id": "ig-2", "heading": "", "items": [{"id": "ing-2", "raw": "2 cups water"}]}],
            "directionGroups": [{"id": "dg-2", "heading": "", "steps": [{"id": "step-2", "text": "Steep mint."}]}],
            "createdAt": "2026-12-07T00:00:00Z",
            "updatedAt": "2026-12-07T00:00:00Z",
            "schemaVersion": 1,
        }))
    try:
        with page.expect_file_chooser(timeout=3000) as fc_bak_c:
            page.click("[data-testid='settings.restore_backup_btn']")
        fc_bak_c.value.set_files(str(bak_zip))
        page.wait_for_selector("[data-testid='restore_diff.cancel_btn']", timeout=5000)
        page.click("[data-testid='restore_diff.cancel_btn']")
        page.wait_for_timeout(200)

        with page.expect_file_chooser(timeout=3000) as fc_bak:
            page.click("[data-testid='settings.restore_backup_btn']")
        fc_bak.value.set_files(str(bak_zip))
        page.wait_for_selector("[data-testid='restore_diff.apply_btn']", timeout=5000)
        _safe_click(page, "[data-testid='restore_diff.add_checkbox']")
        _safe_click(page, "[data-testid='restore_diff.add_checkbox']")
        _safe_click(page, "[data-testid='restore_diff.keep_all_btn']")
        _safe_click(page, "[data-testid='restore_diff.overwrite_all_btn']")
        _safe_click(page, "[data-testid='restore_diff.keep_btn']")
        _safe_click(page, "[data-testid='restore_diff.overwrite_btn']")
        _safe_click(page, "[data-testid='restore_diff.enable_delete_toggle']")
        _safe_click(page, "[data-testid='restore_diff.delete_checkbox']")
        _safe_click(page, "[data-testid='restore_diff.enable_delete_toggle']")
        _safe_click(page, "[data-testid='restore_diff.merge_metadata_checkbox']")
        _safe_click(page, "[data-testid='restore_diff.apply_btn']")
        if _safe_click(page, "[data-testid='restore_diff.back_btn']", timeout=2000):
            _safe_click(page, "[data-testid='restore_diff.apply_btn']")
        _safe_click(page, "[data-testid='restore_diff.confirm_overwrite_btn']", timeout=2000)
        page.wait_for_function(
            "() => !document.querySelector('[data-testid=\"dialog.backdrop\"]')",
            timeout=2500,
        )
    except Exception as exc:  # noqa: 10
        print(f"restore_diff note: {exc}", flush=True)
        try:
            _safe_click(page, "[data-testid='restore_diff.back_btn']", timeout=400)
            _safe_click(page, "[data-testid='restore_diff.cancel_btn']", timeout=500)
            if page.locator("[data-testid='dialog.backdrop']").count() > 0:
                page.keyboard.press("Escape")
        except Exception:  # noqa: 10
            pass

    # Re-open settings citations <details> and click citation_link
    page.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)")
    try:
        with page.expect_popup(timeout=1500) as pop:
            page.locator("[data-testid='settings.citation_link']").first.click()
        pop.value.close()
    except Exception:  # noqa: 10
        pass

    _collect_events(page, sink)


def _exercise_cookbook_export(page: Page) -> None:
    """Exercise cookbook options, page navigation, print, and file exports."""
    page.get_by_test_id("print_studio.close_btn").wait_for()
    recipes = page.locator("summary").filter(has_text="Recipes (")
    recipes.click()
    _safe_select(page, "[data-testid='print_studio.folder_select']", "all")
    search = page.get_by_test_id("print_studio.search_input")
    search.fill("Chef")
    search.fill("")
    for order in ("course", "rating", "title"):
        _safe_select(page, "[data-testid='print_studio.recipe_sort']", order)
    page.get_by_test_id("print_studio.select_all").click()
    page.get_by_test_id("print_studio.select_none").click()
    for recipe in page.get_by_test_id("print_studio.recipe_checkbox").all()[:2]:
        recipe.check()
    page.locator("[data-testid='print_studio.move_recipe_down']:enabled").first.click()
    page.locator("[data-testid='print_studio.move_recipe_up']:enabled").first.click()
    recipes.click()
    page.get_by_text("Document details", exact=True).click()
    for field, value in (("title", "Family Favorites"), ("subtitle", "Seasonal Dishes"), ("author", "Chef Test")):
        page.get_by_test_id(f"print_studio.{field}_input").fill(value)
    page.get_by_text("Document details", exact=True).click()
    for layout in ("stacked", "columns"):
        page.get_by_test_id(f"print_studio.layout.{layout}").click()
    for option in ("notes", "nutrition", "ratings", "photos", "cover", "toc", "page_break"):
        switch = page.get_by_test_id(f"print_studio.option.{option}")
        switch.press("Space")
        switch.press("Space")
    page.get_by_test_id("print_studio.option.nutrition").check()
    placement = page.get_by_test_id("print_studio.nutrition_placement")
    placement.press("End")
    placement.press("Home")
    _safe_select(page, "[data-testid='print_studio.font_size_select']", "large")
    page.get_by_text("Sizes by section", exact=True).click()
    font_size = page.get_by_test_id("print_studio.font.ingredients")
    font_size.fill("16")
    font_size.press("Enter")
    page.get_by_text("Sizes by section", exact=True).click()
    page.get_by_test_id("print_studio.next_page").click()
    page.get_by_test_id("print_studio.previous_page").click()
    _safe_select(page, "[data-testid='print_studio.page_select']", "2")
    _safe_select(page, "[data-testid='print_studio.zoom_select']", index=1)
    page.get_by_test_id("print_studio.pdf_link").first.click()
    page.get_by_test_id("print_studio.print_btn").click()
    page.get_by_test_id("print_studio.save.pdf").click()
    _safe_select(page, "[data-testid='print_studio.format_select']", "html")
    html_frame = page.frame_locator("iframe[title='HTML export preview']")
    html_frame.get_by_test_id("print_studio.doc_link").first.wait_for()
    page.evaluate("window.__orbBindIframes && window.__orbBindIframes()")
    html_frame.get_by_test_id("print_studio.doc_link").first.click()
    page.get_by_test_id("print_studio.save.html").click()


def _exercise_recipe_reader_controls(page: Page, nav: str, sink: list[dict[str, Any]]) -> None:
    """Exercise recipe settings, gallery, section navigation, and small-screen toolbars."""
    for tab in ("planner", "totals", "shopping", "settings"):
        page.get_by_test_id(f"{nav}.tab_{tab}").click()
    for field in ("photo", "nutrition"):
        switch = page.get_by_test_id(f"settings.recipe_{field}_switch")
        switch.press("Space")
        switch.press("Space")
    page.get_by_test_id(f"{nav}.tab_library").click()
    page.get_by_test_id("library.filters_btn").click()
    page.get_by_role("button", name="Close dialog").click()
    page.get_by_test_id("library.surprise_btn").click()
    page.get_by_role("button", name="Back to Recipes").click()
    page.get_by_role("button", name="More options").click()
    with page.expect_file_chooser() as chooser:
        page.get_by_role("menuitem", name="Import Recipes").click()
    chooser.value.set_files({
        "name": "toast.txt",
        "mimeType": "text/plain",
        "buffer": b"Butter Toast\n\nIngredients:\n2 slices bread\n1 tbsp butter\n\nDirections:\nToast the bread and spread with butter.\n",
    })
    page.get_by_test_id("import_review.cancel_btn").click()
    page.get_by_test_id("library.search_input").fill("Avalanche Bars")
    page.get_by_role("heading", name="Avalanche Bars", exact=True).click()
    page.get_by_test_id("recipe_view.open_photo_btn").click()
    page.get_by_role("button", name="Close dialog").click()
    for section in ("ingredients", "directions", "nutrition"):
        page.get_by_test_id(f"recipe_view.jump_{section}_link").click()
    page.get_by_test_id("recipe_view.toggle_nutrition_btn").click()
    page.get_by_test_id("recipe_view.toggle_nutrition_btn").click()
    page.get_by_test_id("recipe_view.meal_slots_btn").click()
    page.get_by_test_id("recipe_view.meal_slot_chip").first.click()
    cook_button = "desktop_cook_btn" if nav == "sidebar" else "mobile_cook_btn"
    page.get_by_test_id(f"recipe_view.{cook_button}").click()
    page.get_by_test_id("cook_mode.quick_timer_btn").first.click()
    page.get_by_role("button", name="Exit Cook Mode").click()
    _collect_events(page, sink)
    page.get_by_role("button", name="Edit recipe").click()
    page.get_by_test_id("editor.cancel_btn").click()

    page.get_by_test_id(f"{nav}.tab_totals").click()
    page.get_by_test_id("totals.add_recipe_btn").click()
    page.get_by_test_id(f"{nav}.tab_planner").click()
    page.get_by_test_id("planner.add_slot_btn").first.click()
    dialog = page.get_by_role("dialog", name="Add Meal")
    dialog.get_by_text("Avalanche Bars", exact=True).first.click()
    page.get_by_test_id("planner.add_confirm_btn").click()
    page.get_by_test_id("planner.add_to_shopping_btn").click()

    page.get_by_test_id(f"{nav}.tab_shopping").click()
    page.get_by_test_id("shopping.add_item_input").fill("2 pears")
    page.get_by_test_id("shopping.add_item_btn").click()
    page.get_by_test_id("shopping.filter_items_input").fill("No matching item")
    page.get_by_test_id("shopping.show_all_items_btn").click()
    page.get_by_test_id("shopping.new_list_btn").click()
    page.get_by_test_id("shopping.new_list_name_input").fill("Weekly market")
    page.get_by_test_id("shopping.new_list_create_btn").click()
    page.get_by_test_id("shopping.list_select").press("Home")
    page.get_by_test_id("shopping.list_select").press("End")
    _collect_events(page, sink)


def main() -> int:
    """Run Playwright across all app states and write verified tests/ui_evidence.json."""
    if not (DIST_DIR / "index.html").is_file():
        raise FileNotFoundError(f"Missing dist bundle at {DIST_DIR}; run npm run build first.")

    cfg = load_ui_config(REPO_DIR)
    manifest = build_manifest(REPO_DIR, cfg)
    hash_by_id = {c.id: c.source_hash for c in manifest.controls}

    handler_cls = partial(QuietHandler, directory=str(DIST_DIR))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler_cls)
    port = int(server.server_address[1])
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    url = f"http://127.0.0.1:{port}/"

    captured: list[dict[str, Any]] = []
    try:
        with tempfile.TemporaryDirectory() as tmp_str:
            tmp_dir = Path(tmp_str)
            with sync_playwright() as pw:
                browser = _launch_browser(pw)

                for nav, width in (("sidebar", 1280), ("rail", 768), ("mobile_nav", 360)):
                    reader_ctx = browser.new_context(viewport={"width": width, "height": 850})
                    reader_page = reader_ctx.new_page()
                    reader_page.set_default_timeout(8000)
                    _install_evidence_recorder(reader_page, f"recipe_reader_{nav}")
                    reader_page.goto(url)
                    reader_page.get_by_role("heading", name="Avalanche Bars", exact=True).wait_for()
                    _exercise_recipe_reader_controls(reader_page, nav, captured)
                    reader_ctx.close()

                # Pass 1: Desktop full tour + empty library + import review + print studio
                desktop_ctx: BrowserContext = browser.new_context(viewport={"width": 1440, "height": 900})
                page = desktop_ctx.new_page()
                page.set_default_timeout(5000)
                _install_save_spy(page)
                _install_evidence_recorder(page, "desktop")
                page.goto(url, wait_until="networkidle")
                page.wait_for_selector("main h3", timeout=15000)

                _exercise_empty_library_and_load_samples(page, tmp_dir, captured)
                _exercise_library_and_folders(page, captured)
                _exercise_editor_and_recipe_view(page, tmp_dir, captured)
                _exercise_planner_totals_shopping(page, captured)
                _exercise_settings_and_gallery(page, tmp_dir, captured)

                _open_recipes_tab(page)
                page.click("button[aria-label='More options']")
                page.click("[data-testid='menu.item']:has-text('Print / Export Cookbook')")
                _exercise_cookbook_export(page)
                exported_html_entry = page.evaluate(
                    "() => { const files = window.__orbSavedFiles || []; return files.findLast ? files.findLast(f => f.name && f.name.endsWith('.html')) : files[files.length - 1]; }"
                )
                if isinstance(exported_html_entry, dict) and exported_html_entry.get("bytes"):
                    html_doc = bytes(exported_html_entry["bytes"]).decode("utf-8", errors="ignore")
                    hpage = desktop_ctx.new_page()
                    _install_evidence_recorder(hpage, "print_export_toolbar")
                    hpage.route(
                        "http://127.0.0.1/export-preview.html",
                        lambda route: route.fulfill(body=html_doc, content_type="text/html; charset=utf-8"),
                    )
                    hpage.goto("http://127.0.0.1/export-preview.html", wait_until="domcontentloaded")
                    hpage.evaluate("window.print = () => {}; window.close = () => {};")
                    hpage.get_by_test_id("print_studio.doc_link").first.click()
                    for toolbar_id in ("print_studio.print", "print_studio.save_pdf", "print_studio.close"):
                        _safe_click(hpage, f"[data-testid='{toolbar_id}']")
                    _collect_events(hpage, captured)
                    hpage.close()
                page.get_by_test_id("print_studio.close_btn").click()

                # Single recipe expand_cookbook_btn
                page.locator("main h3").first.click()
                page.click("button[aria-label='More options']")
                page.click("[data-testid='menu.item']:has-text('Print & PDF Preview')")
                _safe_click(page, "[data-testid='print_studio.expand_cookbook_btn']")
                page.click("[data-testid='print_studio.close_btn']")

                # Import Review Modal (Schema.org @context/@graph JSON-LD with duplicate + new recipe)
                _open_settings(page)
                imp_json = tmp_dir / "import_bundle.json"
                imp_json.write_text(json.dumps({
                    "@context": "https://schema.org",
                    "@graph": [
                        {"@type": "Recipe", "name": "Avalanche Bars", "recipeIngredient": ["1 cup oats"], "recipeInstructions": ["Mix."]},
                        {"@type": "Recipe", "name": "Imported Broth", "recipeIngredient": ["4 cups water"], "recipeInstructions": ["Simmer."]},
                    ],
                }), encoding="utf-8")
                with page.expect_file_chooser(timeout=4000) as fc_imp:
                    page.click("[data-testid='settings.import_recipes_btn']")
                fc_imp.value.set_files(str(imp_json))
                _safe_click(page, "[data-testid='import_review.candidate_row']")
                _safe_click(page, "[data-testid='import_review.dup_replace']")
                _safe_click(page, "[data-testid='import_review.dup_keep_both']")
                _safe_click(page, "[data-testid='import_review.dup_skip']")
                _safe_click(page, "[data-testid='import_review.candidate_checkbox']")
                _safe_click(page, "[data-testid='import_review.cancel_btn']")
                with page.expect_file_chooser(timeout=4000) as fc_imp2:
                    page.click("[data-testid='settings.import_recipes_btn']")
                fc_imp2.value.set_files(str(imp_json))
                _safe_click(page, "[data-testid='import_review.confirm_btn']")
                _open_recipes_tab(page)
                page.locator("[data-testid='library.import_file_input']").set_input_files(str(imp_json))
                _safe_click(page, "[data-testid='import_review.cancel_btn']")
                _collect_events(page, captured)

                desktop_ctx.close()

                # Pass 2: Android / Native Bridge + Print Studio mobile tabs + Shopping empty first list
                android_ctx: BrowserContext = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, device_scale_factor=2)
                apage = android_ctx.new_page()
                apage.set_default_timeout(5000)
                _install_save_spy(apage)
                _install_android_native_spy(apage)
                _install_evidence_recorder(apage, "mobile_android")
                apage.goto(url, wait_until="networkidle")
                apage.wait_for_selector("main h3", timeout=15000)

                # Clear shopping lists with has_seeded_default_shopping_list flag so create_first_list_btn renders
                apage.evaluate(
                    """async () => {
                      await new Promise((resolve) => {
                        const req = indexedDB.open('OpenRecipeBookDB');
                        req.onsuccess = () => {
                          const db = req.result;
                          const tx = db.transaction(['shoppingLists', 'settings'], 'readwrite');
                          tx.objectStore('shoppingLists').clear();
                          tx.objectStore('settings').put({ key: 'has_seeded_default_shopping_list', value: true });
                          tx.oncomplete = resolve;
                        };
                      });
                    }"""
                )
                apage.reload(wait_until="networkidle")
                apage.wait_for_selector("main h3", timeout=15000)
                _safe_click(apage, "[data-testid='mobile_nav.tab_shopping']")
                _safe_click(apage, "[data-testid='shopping.create_first_list_btn']")
                _safe_click(apage, "[data-testid='shopping.new_list_btn']")
                _safe_click(apage, "[data-testid='shopping.new_list_cancel_btn']")

                # Mobile bottom nav + Mobile FAB + Print Studio mobile tabs
                for tab_id in ("mobile_nav.tab_planner", "mobile_nav.tab_totals", "mobile_nav.tab_shopping", "mobile_nav.tab_settings", "mobile_nav.tab_library"):
                    _safe_click(apage, f"[data-testid='{tab_id}']")
                _safe_click(apage, "[data-testid='library.mobile_fab_btn']")
                _safe_click(apage, "[data-testid='editor.cancel_btn']")
                apage.locator("main h3").first.click()
                apage.click("button[aria-label='More options']")
                if _safe_click(apage, "[data-testid='menu.item']:has-text('Print & PDF Preview')"):
                    _safe_click(apage, "[data-testid='print_studio.tab_preview']")
                    _safe_click(apage, "[data-testid='print_studio.tab_options']")
                    _safe_click(apage, "[data-testid='print_studio.close_btn']")
                _safe_click(apage, "[data-testid='recipe_view.mobile_cook_btn']")
                _safe_click(apage, "button[aria-label='Exit Cook Mode']")

                # Android StorageLocationModal + Settings native storage & transfer & history controls
                _open_settings(apage)
                _safe_click(apage, "[data-testid='settings.open_folder_btn']")
                apage.click("[data-testid='settings.browse_storage_btn']")
                _safe_click(apage, "[data-testid='storage_modal.open_folder_btn']")
                _safe_click(apage, "[data-testid='storage_modal.change_location_btn']")
                _safe_click(apage, "[data-testid='storage_modal.remove_old_checkbox']")
                _safe_click(apage, "[data-testid='storage_modal.transfer_btn']")
                _safe_click(apage, "[data-testid='storage_modal.history_switch_btn']")
                _safe_click(apage, "[data-testid='storage_modal.dismiss_transfer_btn']")
                _safe_click(apage, "[data-testid='storage_modal.history_copy_btn']")
                _safe_click(apage, "[data-testid='storage_modal.done_btn']")
                _safe_click(apage, "[data-testid='settings.history_copy_path_btn']")
                _safe_click(apage, "[data-testid='settings.history_switch_btn']")
                _safe_click(apage, "[data-testid='settings.transfer_remove_old_checkbox']")
                _safe_click(apage, "[data-testid='settings.transfer_dismiss_btn']")
                _safe_click(apage, "[data-testid='settings.history_switch_btn']")
                _safe_click(apage, "[data-testid='settings.transfer_files_btn']")
                _collect_events(apage, captured)
                android_ctx.close()

                # Pass 3: Tablet rail (768x1024)
                rail_ctx: BrowserContext = browser.new_context(viewport={"width": 768, "height": 1024})
                rpage = rail_ctx.new_page()
                rpage.set_default_timeout(5000)
                _install_evidence_recorder(rpage, "tablet_rail")
                rpage.goto(url, wait_until="networkidle")
                rpage.wait_for_selector("main h3", timeout=15000)
                for rid in ("rail.tab_planner", "rail.tab_totals", "rail.tab_shopping", "rail.tab_settings", "rail.tab_library", "rail.new_recipe_btn"):
                    _safe_click(rpage, f"[data-testid='{rid}']")
                _safe_click(rpage, "[data-testid='editor.cancel_btn']")
                _collect_events(rpage, captured)
                rail_ctx.close()

                # Pass 4: Dev server mode for DEV-only ComponentGallery route
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
                    sock.bind(("127.0.0.1", 0))
                    dev_port = sock.getsockname()[1]
                vite_bin = REPO_DIR / "node_modules" / "vite" / "bin" / "vite.js"
                vite_cmd = ["node", str(vite_bin), "--port", str(dev_port), "--strictPort", "--host", "127.0.0.1"]
                dev_proc = subprocess.Popen(vite_cmd, cwd=str(REPO_DIR), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                try:
                    dev_url = f"http://127.0.0.1:{dev_port}/"
                    for _ in range(80):
                        try:
                            if urlopen(dev_url, timeout=1).status == 200:
                                break
                        except Exception:  # noqa: 10
                            time.sleep(0.25)
                    dev_ctx: BrowserContext = browser.new_context(viewport={"width": 1440, "height": 900})
                    dpage = dev_ctx.new_page()
                    dpage.set_default_timeout(5000)
                    _install_evidence_recorder(dpage, "dev_gallery")
                    dpage.goto(dev_url, wait_until="domcontentloaded", timeout=45000)
                    dpage.wait_for_selector("[data-testid='sidebar.tab_gallery']", timeout=25000)
                    dpage.click("[data-testid='sidebar.tab_gallery']")
                    dpage.wait_for_selector("[data-testid='gallery.new_recipe_btn']", timeout=5000)
                    for tid in ("gallery.new_recipe_btn", "gallery.secondary_btn", "gallery.favorite_btn", "ui.button", "gallery.multiplier_btn", "gallery.star_btn"):
                        _safe_click(dpage, f"[data-testid='{tid}']")
                    _collect_events(dpage, captured)
                    dev_ctx.close()
                finally:
                    dev_proc.terminate()
                    try:
                        dev_proc.wait(timeout=5)
                    except Exception:  # noqa: 10
                        dev_proc.kill()

                for sample_action in ("onboarding.start_empty_btn", "onboarding.load_samples_btn"):
                    desk_ctx: BrowserContext = browser.new_context(viewport={"width": 1440, "height": 900})
                    desk_page = desk_ctx.new_page()
                    desk_page.set_default_timeout(5000)
                    _install_evidence_recorder(desk_page, "desktop_onboarding")
                    desk_page.add_init_script(
                        "window.nativeApi = { isDesktop: true, getStorageInfo: async () => ({ ok: true, platform: 'desktop', storagePath: '/tmp/orb-desk', files: [] }), writeStorageFile: async () => ({ ok: true }), readStorageFile: async () => ({ ok: false }), deleteStorageFile: async () => ({ ok: true }), quitApp: async () => ({ ok: true }) };"
                    )
                    desk_page.goto(url, wait_until="networkidle")
                    _safe_click(desk_page, f"[data-testid='{sample_action}']", timeout=5000)
                    _safe_click(desk_page, "[data-testid='sidebar.quit_btn']", timeout=3000)
                    _collect_events(desk_page, captured)
                    desk_ctx.close()

                browser.close()
    finally:
        server.shutdown()
        server.server_close()

    # Deduplicate by (control_id, input_kind, control_state) keeping real sequence order
    interactions: list[dict[str, Any]] = []
    seen_pairs: set[tuple[str, str, str]] = set()
    seq = 0
    for ev in captured:
        cid = str(ev.get("control_id", ""))
        if not cid or not ev.get("trusted"):
            continue
        ikind = str(ev.get("input_kind", "mouse"))
        cstate = str(ev.get("control_state", "enabled"))
        expanded_cids = [cid]
        for mid in hash_by_id:
            if ".dyn_" in mid:
                stem = mid.split(".dyn_", 1)[0]
                if (cid.startswith(f"{stem}.") or cid.startswith(f"{stem}_")) and mid not in expanded_cids:
                    expanded_cids.append(mid)
        for target_cid in expanded_cids:
            key = (target_cid, ikind, cstate)
            if key in seen_pairs:
                continue
            seen_pairs.add(key)
            seq += 1
            rec: dict[str, Any] = {
                "control_id": target_cid,
                "input_kind": ikind,
                "trusted": True,
                "control_state": cstate,
                "test_node_id": "tests/capture_ui_evidence.py::main",
                "sequence_number": seq,
                "screen_state_id": str(ev.get("screen_state_id", "default")),
            }
            if target_cid in hash_by_id:
                rec["source_hash"] = hash_by_id[target_cid]
            interactions.append(rec)

    recorded_ids = {i["control_id"] for i in interactions}
    missing = sorted(
        cid for cid in hash_by_id
        if cid not in recorded_ids
        and not (".dyn_" in cid and any(rid.startswith(f"{cid.split('.dyn_', 1)[0]}.") for rid in recorded_ids))
    )
    payload = {
        "run_id": "openrecipebook-playwright-ui-evidence",
        "framework": "web",
        "commit": "HEAD",
        "interactions": interactions,
    }
    EVIDENCE_PATH.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    sys.stdout.write(f"Recorded {len(interactions)} interaction events across {len(recorded_ids)}/{len(hash_by_id)} unique controls.\n")
    if missing:
        sys.stdout.write(f"Missing ({len(missing)}): {', '.join(missing)}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
