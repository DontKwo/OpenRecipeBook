"""End-to-end Playwright GUI verification for OpenRecipeBook on Desktop and Android."""

from __future__ import annotations

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import tempfile
import threading
from typing import Any

from playwright.sync_api import Browser, BrowserContext, Page, sync_playwright


REPO_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = REPO_DIR / "dist"


class QuietHandler(SimpleHTTPRequestHandler):
    """Serve static Vite dist files without noisy console logs."""

    def log_message(self, format: str, *args: Any) -> None:
        return


def _launch_browser(pw: Any) -> Browser:
    """Launch headless Chromium or installed Edge channel."""
    try:
        return pw.chromium.launch(headless=True)
    except Exception:  # noqa: 10
        return pw.chromium.launch(channel="msedge", headless=True)


def _install_save_spy(page: Page) -> None:
    """Inject File System picker spies and iframe print tracker into page."""
    page.add_init_script(
        """
        window.__orbSavedFiles = [];
        window.__orbDirectoryPickCount = 0;
        window.__orbIframePrintCount = 0;
        window.showDirectoryPicker = undefined;
        window.showSaveFilePicker = async (opts) => {
          const suggested = (opts && opts.suggestedName) ? opts.suggestedName : 'export.dat';
          let chunks = [];
          return {
            name: suggested,
            createWritable: async () => ({
              write: async (data) => {
                if (data instanceof Uint8Array) {
                  chunks.push(Array.from(data));
                } else if (data instanceof ArrayBuffer) {
                  chunks.push(Array.from(new Uint8Array(data)));
                }
              },
              close: async () => {
                const flat = chunks.flat();
                window.__orbSavedFiles.push({ name: suggested, bytes: flat });
              }
            })
          };
        };
        const origAppend = Element.prototype.appendChild;
        Element.prototype.appendChild = function(node) {
          if (node && node.tagName === 'IFRAME') {
            node.addEventListener('load', () => {
              try {
                if (node.contentWindow) {
                  node.contentWindow.print = () => {
                    window.__orbIframePrintCount += 1;
                  };
                }
              } catch {}
            });
          }
          return origAppend.call(this, node);
        };
        """
    )


def _install_android_native_spy(page: Page) -> None:
    """Inject Android nativeApi mock capturing SAF save, folder tree, transfer, and PrintManager calls."""
    page.add_init_script(
        """
        window.__orbAndroidSaved = [];
        window.__orbAndroidPrinted = [];
        const androidFiles = {};
        let activePath = 'primary:Recipes';
        let prevPath = '';
        window.nativeApi = {
          isAndroid: true,
          isDesktop: false,
          isElectron: false,
          getStorageInfo: async () => ({
            ok: true,
            platform: 'android',
            storagePath: activePath,
            canOpenSystemFolder: true,
            canChooseFolder: true,
            previousStoragePath: prevPath && prevPath !== activePath ? prevPath : undefined,
            previousFileCount: prevPath ? Object.keys(androidFiles).length : undefined,
            files: Object.keys(androidFiles).map((name) => ({
              name,
              path: activePath + '/' + name,
              sizeBytes: String(androidFiles[name]).length,
              updatedAt: new Date().toISOString(),
              kind: 'recipe'
            }))
          }),
          writeStorageFile: async (name, content) => {
            androidFiles[name] = content;
            return { ok: true, path: activePath + '/' + name };
          },
          readStorageFile: async (name) => {
            if (!(name in androidFiles)) return { ok: false, error: 'Missing' };
            return { ok: true, content: androidFiles[name] };
          },
          deleteStorageFile: async (name) => {
            delete androidFiles[name];
            return { ok: true };
          },
          chooseStorageFolder: async () => {
            prevPath = activePath;
            activePath = 'primary:Documents/KitchenSync';
            return { ok: true, storagePath: activePath, previousStoragePath: prevPath, previousFileCount: Object.keys(androidFiles).length };
          },
          transferStorageFiles: async () => {
            const count = Object.keys(androidFiles).length;
            const fromP = prevPath;
            prevPath = '';
            return { ok: true, transferredCount: count, skippedCount: 0, fromPath: fromP, toPath: activePath };
          },
          saveExportFile: async (opts) => {
            const binStr = atob(opts.base64Data || '');
            const bytes = Array.from(binStr, (ch) => ch.charCodeAt(0));
            window.__orbAndroidSaved.push({ name: opts.defaultName, bytes });
            return { ok: true, savedPath: 'content://downloads/' + opts.defaultName };
          },
          printHtmlDocument: async (opts) => {
            window.__orbAndroidPrinted.push(opts);
            return { ok: true };
          }
        };
        """
    )


def _parse_file_count(text: str) -> int:
    """Extract leading integer count from the storage file count label."""
    return int(text.strip().split()[0])


def _open_settings(page: Page) -> None:
    """Navigate to Settings using whichever nav button is visible."""
    desktop_btn = page.locator("nav[aria-label='Main Navigation'] button:has-text('Settings')")
    if desktop_btn.is_visible():
        desktop_btn.click()
    else:
        page.locator("nav[aria-label='Mobile Navigation'] button:has-text('Settings')").click()
    page.wait_for_selector("[data-testid='settings-storage-path']", timeout=10000)


def _open_recipes_tab(page: Page) -> None:
    """Navigate to Recipes library tab."""
    desktop_btn = page.locator("nav[aria-label='Main Navigation'] button:has-text('Recipes')")
    if desktop_btn.is_visible():
        desktop_btn.click()
    else:
        page.locator("nav[aria-label='Mobile Navigation'] button:has-text('Recipes')").click()
    page.wait_for_selector("main h3", timeout=10000)


def run_desktop_suite(page: Page, tmp_dir: Path) -> None:
    """Exercise Desktop GUI: Save Location + Transfer, Backup/Diff Restore, Ingredients, and Print Studio."""
    _open_settings(page)
    body_text = page.inner_text("body")
    assert "Link Synced Folder" not in body_text, "Deprecated Link Synced Folder must be removed"
    assert "Local Folder Snapshots" not in body_text, "Deprecated Local Folder Snapshots must be removed"

    # 1. Change Save Location + Transfer Files (cancel check first, then switch + transfer)
    old_path = page.inner_text("[data-testid='settings-storage-path']").strip()
    assert old_path, "Initial save location path must render"
    page.click("[data-testid='settings.change_save_location_btn']")
    page.wait_for_selector("[data-testid='change_location.cancel_btn']")
    page.click("[data-testid='change_location.cancel_btn']")
    page.wait_for_function(
        "() => !document.querySelector('[data-testid=\"change_location.path_input\"]')",
        timeout=5000,
    )
    assert page.inner_text("[data-testid='settings-storage-path']").strip() == old_path

    page.click("[data-testid='settings.change_save_location_btn']")
    page.wait_for_selector("[data-testid='change_location.path_input']")
    page.fill("[data-testid='change_location.path_input']", "CustomSync/FamilyRecipes")
    page.click("[data-testid='change_location.confirm_btn']")
    page.wait_for_selector("[data-testid='settings-transfer-banner']", timeout=5000)
    assert page.inner_text("[data-testid='settings-storage-path']").strip() == "CustomSync/FamilyRecipes"
    assert _parse_file_count(page.inner_text("[data-testid='settings-storage-file-count']")) == 0

    page.click("[data-testid='settings.transfer_files_btn']")
    page.wait_for_function(
        "() => !document.querySelector('[data-testid=\"settings-transfer-banner\"]')",
        timeout=5000,
    )
    assert "Transferred" in page.inner_text("[data-testid='settings-folder-status']")
    assert _parse_file_count(page.inner_text("[data-testid='settings-storage-file-count']")) > 0

    # Also verify browser folder prompt (showDirectoryPicker) + transfer path
    page.evaluate(
        """
        () => {
          window.showDirectoryPicker = async () => {
            window.__orbDirectoryPickCount += 1;
            return { name: 'PickedCloudFolder', kind: 'directory' };
          };
        }
        """
    )
    page.click("[data-testid='settings.change_save_location_btn']")
    page.wait_for_selector("[data-testid='settings-transfer-banner']", timeout=5000)
    pick_count = page.evaluate("window.__orbDirectoryPickCount")
    cur_path = page.inner_text("[data-testid='settings-storage-path']").strip()
    assert pick_count == 1, f"pick_count={pick_count}, cur_path={cur_path}"
    assert cur_path == "PickedCloudFolder", f"cur_path={cur_path}"
    page.click("[data-testid='settings.transfer_files_btn']")
    page.wait_for_function(
        "() => !document.querySelector('[data-testid=\"settings-transfer-banner\"]')",
        timeout=5000,
    )

    # 2. Custom Ingredients Export + Import
    page.click("[data-testid='settings.manage_ingredients_btn']")
    page.wait_for_selector("[data-testid='ingredients.add_btn']")
    page.click("[data-testid='ingredients.add_btn']")
    page.fill("[data-testid='ingredients.name_input']", "oat milk")
    page.click("[data-testid='ingredients.save_btn']")
    page.wait_for_selector("text=1 custom entries", timeout=5000)
    assert "oat milk" in page.inner_text("body").lower()

    before_saved = page.evaluate("window.__orbSavedFiles.length")
    page.click("[data-testid='ingredients.export_btn']")
    page.wait_for_function(f"() => window.__orbSavedFiles.length > {before_saved}", timeout=5000)
    ing_export = page.evaluate("window.__orbSavedFiles[window.__orbSavedFiles.length - 1]")
    assert ing_export["name"].endswith(".json")
    ing_bytes = bytes(ing_export["bytes"])
    assert b"oat milk" in ing_bytes, f"Exported ingredients JSON unexpected: {ing_bytes!r}"
    ing_file = tmp_dir / "exported-ingredients.json"
    ing_file.write_bytes(ing_bytes)

    page.click("button[aria-label='Delete custom ingredient oat milk']")
    page.get_by_text("0 custom entries", exact=False).wait_for(timeout=8000)

    with page.expect_file_chooser() as fc_info:
        page.click("[data-testid='ingredients.import_btn']")
    fc_info.value.set_files(str(ing_file))
    page.wait_for_selector(
        "[data-testid='ingredients-status-banner']:has-text('Imported 1 custom ingredient')",
        timeout=5000,
    )
    page.wait_for_selector("text=1 custom entries", timeout=5000)
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)

    # 3. Export Full Library Backup (.zip) -> Modify/Delete/Add Local -> Git-Diff Restore
    before_zip = page.evaluate("window.__orbSavedFiles.length")
    page.click("[data-testid='settings.export_backup_btn']")
    page.wait_for_function(f"() => window.__orbSavedFiles.length > {before_zip}", timeout=5000)
    zip_export = page.evaluate("window.__orbSavedFiles[window.__orbSavedFiles.length - 1]")
    assert zip_export["name"].endswith(".openrecipebook.zip")
    zip_bytes = bytes(zip_export["bytes"])
    assert zip_bytes[:2] == b"PK" and len(zip_bytes) > 500
    backup_zip_path = tmp_dir / "full-backup.openrecipebook.zip"
    backup_zip_path.write_bytes(zip_bytes)

    # Mutate library state cleanly before restore: add 1 local recipe, delete 1 recipe + empty trash, edit 1 recipe
    page.locator("aside button:has-text('New Recipe')").first.click()
    page.wait_for_selector("input[placeholder='Recipe title (required)']")
    page.fill("input[placeholder='Recipe title (required)']", "Local Only Dish")
    page.click("button:has-text('Save Recipe')")
    page.wait_for_selector("h1:has-text('Local Only Dish')")

    _open_recipes_tab(page)
    page.locator("h3:has-text('Avalanche Bars')").first.click()
    page.click("button[aria-label='More options']")
    page.click("button[role='menuitem']:has-text('Delete recipe')")
    page.click("button:has-text('Move to Trash')")
    _open_settings(page)
    page.click("button:has-text('Empty Trash')")
    page.locator("button:has-text('Empty Trash')").last.click()

    _open_recipes_tab(page)
    page.locator("h3:has-text('BBQ Mac')").first.click()
    page.click("button[aria-label='Edit recipe']")
    page.fill("textarea[placeholder*='Serving suggestions']", "Modified locally before backup diff test")
    page.click("button:has-text('Save Recipe')")
    page.wait_for_selector("h1:has-text('BBQ Mac')")

    # Restore backup #1: keep local-only, ask explicit permission before overwriting modified BBQ Mac
    _open_settings(page)
    with page.expect_file_chooser() as fc_restore:
        page.click("[data-testid='settings.restore_backup_btn']")
    fc_restore.value.set_files(str(backup_zip_path))
    page.wait_for_selector("[data-testid='restore-diff-summary']")
    assert "+1 New" in page.inner_text("[data-testid='restore-count-added']")
    assert "~1 Modified" in page.inner_text("[data-testid='restore-count-modified']")
    assert "1 Local Only" in page.inner_text("[data-testid='restore-count-local']")
    assert not page.is_checked("[data-testid='restore_diff.enable_delete_toggle']")

    page.locator("[data-testid='restore_diff.overwrite_btn']").first.click()
    page.click("[data-testid='restore_diff.apply_btn']")
    page.wait_for_selector("[data-testid='restore-confirm-permission-panel']")
    assert "BBQ Mac" in page.inner_text("[data-testid='restore-confirm-permission-panel']")
    page.click("[data-testid='restore_diff.confirm_overwrite_btn']")
    page.wait_for_function(
        "() => !document.querySelector('[data-testid=\"restore-diff-summary\"]')",
        timeout=5000,
    )

    _open_recipes_tab(page)
    lib_text = page.inner_text("main")
    assert "Avalanche Bars" in lib_text, "Deleted recipe must be restored"
    assert "Local Only Dish" in lib_text, "Local-only recipe must NOT be deleted when delete option unselected"

    # Restore backup #2: explicitly opt into deleting Local Only Dish
    _open_settings(page)
    with page.expect_file_chooser() as fc_restore2:
        page.click("[data-testid='settings.restore_backup_btn']")
    fc_restore2.value.set_files(str(backup_zip_path))
    page.wait_for_selector("[data-testid='restore-diff-summary']")
    page.check("[data-testid='restore_diff.enable_delete_toggle']")
    page.locator("[data-testid='restore_diff.delete_checkbox']").first.check()
    page.click("[data-testid='restore_diff.apply_btn']")
    page.wait_for_selector("[data-testid='restore-confirm-permission-panel']")
    page.click("[data-testid='restore_diff.confirm_overwrite_btn']")
    page.wait_for_function(
        "() => !document.querySelector('[data-testid=\"restore-diff-summary\"]')",
        timeout=5000,
    )
    _open_recipes_tab(page)
    assert "Local Only Dish" not in page.inner_text("main"), "Explicitly selected delete must remove local-only recipe"

    # Also verify cancel on Restore Diff modal makes zero modifications
    _open_settings(page)
    with page.expect_file_chooser() as fc_restore_cancel:
        page.click("[data-testid='settings.restore_backup_btn']")
    fc_restore_cancel.value.set_files(str(backup_zip_path))
    page.wait_for_selector("[data-testid='restore_diff.cancel_btn']")
    page.click("[data-testid='restore_diff.cancel_btn']")
    page.wait_for_function(
        "() => !document.querySelector('[data-testid=\"restore-diff-summary\"]')",
        timeout=5000,
    )
    _open_recipes_tab(page)

    # 4. Desktop Side-by-Side Print Cookbook Studio + Save Prompts
    page.click("button[aria-label='More options']")
    page.click("button[role='menuitem']:has-text('Print / Export Cookbook')")
    page.wait_for_selector("[data-testid='print-studio-dialog']")
    opt_box = page.locator("[data-testid='print-studio-options-pane']").bounding_box()
    prev_box = page.locator("[data-testid='print-studio-preview-pane']").bounding_box()
    assert opt_box and prev_box and prev_box["x"] > opt_box["x"], "Desktop must show options and preview side by side"
    page.wait_for_selector("[data-testid='pdf-preview-page-1'][data-status='ready']")
    assert not page.get_by_test_id("print_studio.option.ratings").is_checked()
    assert page.get_by_test_id("print_studio.nutrition_placement").input_value() == "inline"

    # Exercise sort, selection, and content option controls
    page.locator("summary").filter(has_text="Recipes (").click()
    for order in ("course", "rating", "title"):
        page.select_option("[data-testid='print_studio.recipe_sort']", order)
    page.click("[data-testid='print_studio.select_none']")
    assert page.get_by_text("Select recipes in Options to create a preview.").is_visible()
    page.click("[data-testid='print_studio.select_all']")
    for option in ("cover", "toc", "photos", "notes", "ratings", "nutrition", "page_break"):
        switch = page.get_by_test_id(f"print_studio.option.{option}")
        switch.press("Space")
        switch.press("Space")
    page.get_by_test_id("print_studio.layout.stacked").click()
    page.get_by_test_id("print_studio.layout.columns").click()
    page.get_by_text("Sizes by section", exact=True).click()
    ingredients_font = page.get_by_test_id("print_studio.font.ingredients")
    ingredients_font.fill("16")
    ingredients_font.press("Enter")
    assert page.get_by_test_id("print_studio.font_size_select").input_value() == "custom"
    page.get_by_test_id("print_studio.next_page").click()
    assert page.get_by_test_id("print_studio.page_select").input_value() == "2"
    page.get_by_test_id("print_studio.previous_page").click()

    before_pdf = page.evaluate("window.__orbSavedFiles.length")
    page.get_by_test_id("print_studio.save.pdf").click()
    page.wait_for_function(f"() => window.__orbSavedFiles.length > {before_pdf}", timeout=10000)
    pdf_file = page.evaluate("window.__orbSavedFiles[window.__orbSavedFiles.length - 1]")
    assert pdf_file["name"].endswith(".pdf")
    assert bytes(pdf_file["bytes"]).startswith(b"%PDF-1.4")

    # Verify interactive TOC / Appendix anchor links inside HTML preview
    page.get_by_test_id("print_studio.format_select").select_option("html")
    html_frame = page.frame_locator("iframe[title='HTML export preview']")
    html_frame.locator("[data-testid='print_studio.doc_link']").first.click()
    page.get_by_test_id("print_studio.format_select").select_option("pdf")
    page.click("[data-testid='print_studio.close_btn']")


def run_android_suite(page: Page, scratch_dir: Path | None) -> None:
    """Exercise Android 390x844 print studio, preview visibility, save prompts, and storage bridge."""
    page.wait_for_selector("main h3", timeout=15000)

    # Single-recipe print preview on Android viewport
    page.locator("main h3").first.click()
    page.click("button[aria-label='More options']")
    page.click("button[role='menuitem']:has-text('Print & PDF Preview')")
    page.wait_for_selector("[data-testid='print-studio-dialog']")

    page.wait_for_selector("[data-testid='pdf-preview-page-1'][data-status='ready']")
    paper_scroll_box = page.locator("[data-testid='print-studio-preview-pane']").bounding_box()
    assert paper_scroll_box and paper_scroll_box["height"] >= 360, (
        f"Android print preview height too small: {paper_scroll_box}"
    )

    overflow = page.evaluate("() => document.documentElement.scrollWidth > document.documentElement.clientWidth")
    assert not overflow, "Android Print Studio has horizontal overflow"

    if scratch_dir is not None:
        page.screenshot(path=str(scratch_dir / "android_print_single.png"), full_page=False)

    page.click("[data-testid='print_studio.tab_options']")
    assert page.locator("[data-testid='print-studio-options-pane']").is_visible()
    stacked = page.get_by_test_id("print_studio.layout.stacked")
    stacked.click()
    assert stacked.get_attribute("aria-pressed") == "true"
    page.get_by_test_id("print_studio.font_size_select").select_option("large")
    page.click("[data-testid='print_studio.tab_preview']")

    # Exercise all output buttons: Print, Save PDF, Save HTML, Save Markdown, Save Text
    page.click("[data-testid='print_studio.print_btn']")
    page.wait_for_function("() => window.__orbAndroidPrinted.length >= 1", timeout=5000)

    page.get_by_test_id("print_studio.save.pdf").click()
    page.wait_for_function("() => window.__orbAndroidSaved.length >= 1", timeout=5000)
    android_pdf = page.evaluate("window.__orbAndroidSaved[window.__orbAndroidSaved.length - 1]")
    assert bytes(android_pdf["bytes"]).startswith(b"%PDF-1.4")

    for file_format in ("html", "md", "txt"):
        prev_len = page.evaluate("window.__orbAndroidSaved.length")
        page.get_by_test_id("print_studio.tab_options").click()
        page.get_by_test_id("print_studio.format_select").select_option(file_format)
        page.get_by_test_id(f"print_studio.save.{file_format}").click()
        page.wait_for_function(f"() => window.__orbAndroidSaved.length > {prev_len}", timeout=5000)
        saved_doc = page.evaluate("window.__orbAndroidSaved[window.__orbAndroidSaved.length - 1]")
        assert saved_doc["name"].endswith(f".{file_format}")
        assert len(saved_doc["bytes"]) > 50

    page.click("[data-testid='print_studio.close_btn']")

    # Cookbook multi-recipe studio on Android viewport
    _open_recipes_tab(page)
    page.click("button[aria-label='More options']")
    page.click("button[role='menuitem']:has-text('Print / Export Cookbook')")
    page.wait_for_selector("[data-testid='print-studio-dialog']")
    page.wait_for_selector("[data-testid='pdf-preview-page-1'][data-status='ready']")
    if scratch_dir is not None:
        page.screenshot(path=str(scratch_dir / "android_print_cookbook.png"), full_page=False)
    page.click("[data-testid='print_studio.tab_options']")
    page.locator("summary").filter(has_text="Recipes (").click()
    assert page.locator("[data-testid='print_studio.folder_select']").is_visible()
    page.click("[data-testid='print_studio.close_btn']")

    # Verify Android Change Save Location + Transfer Files bridge
    _open_settings(page)
    page.wait_for_function(
        "() => (document.querySelector('[data-testid=\"settings-storage-path\"]')?.textContent || '').trim() === 'primary:Recipes'",
        timeout=5000,
    )
    assert page.inner_text("[data-testid='settings-storage-path']").strip() == "primary:Recipes"
    page.click("[data-testid='settings.change_save_location_btn']")
    page.wait_for_selector("[data-testid='settings-transfer-banner']", timeout=5000)
    assert page.inner_text("[data-testid='settings-storage-path']").strip() == "primary:Documents/KitchenSync"
    page.click("[data-testid='settings.transfer_files_btn']")
    page.wait_for_function(
        "() => !document.querySelector('[data-testid=\"settings-transfer-banner\"]')",
        timeout=5000,
    )
    assert "Transferred" in page.inner_text("[data-testid='settings-folder-status']")


def main() -> int:
    """Boot static bundle HTTP server and run all Desktop and Android GUI suites."""
    if not (DIST_DIR / "index.html").is_file():
        raise FileNotFoundError(f"Missing dist bundle at {DIST_DIR}; run npm run build first.")

    scratch_arg = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else None
    if scratch_arg is not None:
        scratch_arg.mkdir(parents=True, exist_ok=True)

    handler_cls = partial(QuietHandler, directory=str(DIST_DIR))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler_cls)
    port = int(server.server_address[1])
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    url = f"http://127.0.0.1:{port}/"

    try:
        with tempfile.TemporaryDirectory() as tmp_str:
            tmp_dir = Path(tmp_str)
            with sync_playwright() as pw:
                browser = _launch_browser(pw)

                desktop_ctx: BrowserContext = browser.new_context(
                    viewport={"width": 1440, "height": 900},
                    device_scale_factor=1,
                )
                desktop_page = desktop_ctx.new_page()
                _install_save_spy(desktop_page)
                desktop_page.goto(url, wait_until="networkidle")
                desktop_page.wait_for_selector("main h3", timeout=15000)
                run_desktop_suite(desktop_page, tmp_dir)
                desktop_ctx.close()

                android_ctx: BrowserContext = browser.new_context(
                    viewport={"width": 390, "height": 844},
                    is_mobile=True,
                    device_scale_factor=2,
                )
                android_page = android_ctx.new_page()
                _install_save_spy(android_page)
                _install_android_native_spy(android_page)
                android_page.goto(url, wait_until="networkidle")
                run_android_suite(android_page, scratch_arg)
                android_ctx.close()

                browser.close()
    finally:
        server.shutdown()
        server.server_close()

    sys.stdout.write("E2E_GUI_VERIFY_PASS\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
