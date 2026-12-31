"""Regression checks for reading recipes, display preferences, and editing drafts."""

from __future__ import annotations

from functools import partial
from http.server import ThreadingHTTPServer
import json
from pathlib import Path
import threading

from playwright.sync_api import Page, expect, sync_playwright

from e2e_gui_verify import QuietHandler, _launch_browser


def _open_avalanche_bars(page: Page) -> None:
    page.get_by_test_id("library.search_input").fill("Avalanche Bars")
    page.get_by_role("heading", name="Avalanche Bars", exact=True).click()
    expect(page.get_by_role("heading", name="Avalanche Bars", level=1)).to_be_visible()


def _check_display_preferences(page: Page) -> None:
    _open_avalanche_bars(page)
    expect(page.get_by_role("img", name="Avalanche Bars")).to_be_visible()
    expect(page.get_by_role("heading", name="Nutrition facts")).to_be_visible()
    expect(page.get_by_text("175 kcal", exact=True)).to_be_visible()
    page.get_by_test_id("recipe_view.open_photo_btn").click()
    expect(page.get_by_role("dialog")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog")).to_have_count(0)
    expect(page.get_by_test_id("recipe_view.open_photo_btn")).to_be_focused()
    page.get_by_role("button", name="Back to Recipes").click()
    expect(page.get_by_test_id("library.search_input")).to_have_value("Avalanche Bars")

    for show_photo, show_nutrition in ((False, True), (False, False), (True, False), (True, True)):
        page.get_by_test_id("mobile_nav.tab_settings").click()
        page.get_by_role("switch", name="Recipe photo").set_checked(show_photo)
        page.get_by_role("switch", name="Nutrition facts").set_checked(show_nutrition)
        page.reload()
        page.get_by_test_id("mobile_nav.tab_settings").click()
        expect(page.get_by_role("switch", name="Recipe photo")).to_have_js_property("checked", show_photo)
        expect(page.get_by_role("switch", name="Nutrition facts")).to_have_js_property("checked", show_nutrition)
        page.get_by_test_id("mobile_nav.tab_library").click()
        _open_avalanche_bars(page)
        expect(page.get_by_role("img", name="Avalanche Bars")).to_have_count(int(show_photo))
        expect(page.get_by_role("heading", name="Nutrition facts")).to_have_count(int(show_nutrition))


def _check_notes_only_draft(page: Page) -> None:
    page.get_by_role("button", name="Edit recipe").click()
    expect(page.get_by_text("Restored unsaved draft", exact=False)).to_have_count(0)
    page.get_by_test_id("editor.cancel_btn").click()
    expect(page.get_by_role("heading", name="Avalanche Bars", level=1)).to_be_visible()

    page.get_by_role("button", name="Edit recipe").click()
    notes = page.get_by_test_id("editor.notes_textarea")
    original_note = notes.input_value()
    notes.fill("Test note for the next batch")
    page.get_by_test_id("editor.cancel_btn").click()
    expect(page.get_by_role("dialog", name="Discard Changes?")).to_be_visible()
    page.keyboard.press("Escape")
    expect(notes).to_have_value("Test note for the next batch")

    page.get_by_test_id("mobile_nav.tab_library").click()
    _open_avalanche_bars(page)
    page.get_by_role("button", name="Edit recipe").click()
    expect(notes).to_have_value("Test note for the next batch")
    page.get_by_test_id("editor.cancel_btn").click()
    page.get_by_role("button", name="Discard", exact=True).click()
    page.get_by_role("button", name="Edit recipe").click()
    expect(notes).to_have_value(original_note)


def _check_import_and_month_shopping(page: Page) -> None:
    page.get_by_test_id("mobile_nav.tab_library").click()
    page.get_by_test_id("library.search_input").clear()
    page.get_by_role("button", name="More options").click()
    with page.expect_file_chooser() as dialog:
        page.get_by_role("menuitem", name="Import Recipes").click()
    source = {
        "@context": "https://schema.org",
        "@type": "Recipe",
        "name": "Lemon Tea for Two",
        "recipeYield": "2 cups",
        "recipeIngredient": ["2 cups water", "1 tbsp honey", "1-2 tsp sugar"],
        "recipeInstructions": [{"@type": "HowToStep", "text": "Stir the honey into hot water."}],
        "nutrition": {"@type": "NutritionInformation", "servingSize": "1 cup", "calories": "32 kcal"},
    }
    dialog.value.set_files({"name": "lemon-tea.jsonld", "mimeType": "application/ld+json", "buffer": json.dumps(source).encode()})
    page.get_by_test_id("import_review.confirm_btn").click()
    page.get_by_test_id("library.search_input").fill("Lemon Tea for Two")
    page.get_by_role("heading", name="Lemon Tea for Two", exact=True).click()
    expect(page.get_by_text("32 kcal", exact=True)).to_be_visible()
    expect(page.get_by_role("img", name="Lemon Tea for Two")).to_have_count(0)

    page.get_by_test_id("mobile_nav.tab_planner").click()
    page.get_by_role("radio", name="Month").click()
    page.get_by_role("button", name="Next month").click()
    day = page.get_by_test_id("planner.month_cell").nth(16)
    date_key = day.get_attribute("data-date")
    assert date_key
    day.click()
    page.get_by_test_id("planner.add_slot_btn").first.click()
    page.get_by_test_id("planner.add_date_input").fill(date_key)
    page.get_by_test_id("recipe_picker.search_input").fill("Lemon Tea for Two")
    page.get_by_role("option", name="Lemon Tea for Two", exact=False).click()
    page.get_by_test_id("planner.add_multiplier_input").fill("2")
    page.get_by_test_id("planner.add_confirm_btn").click()
    expect(page.get_by_test_id("planner.meal_card").get_by_text("Lemon Tea for Two")).to_be_visible()
    page.get_by_role("radio", name="Month").click()
    page.get_by_role("button", name="Add month to Shopping").click()
    page.get_by_test_id("mobile_nav.tab_shopping").click()
    expect(page.get_by_text("2 tbsp honey", exact=False)).to_be_visible()
    expect(page.get_by_text("2 to 4 tsp sugar", exact=False)).to_be_visible()
    page.get_by_test_id("shopping.new_list_btn").click()
    expect(page.get_by_test_id("shopping.new_list_name_input")).to_be_focused()
    page.keyboard.press("Escape")
    expect(page.get_by_test_id("shopping.new_list_btn")).to_be_focused()


def main() -> int:
    """Drive the built app in a phone viewport using its normal navigation."""
    dist = Path(__file__).resolve().parent.parent / "dist"
    if not (dist / "index.html").is_file():
        raise FileNotFoundError("Run npm run build before the browser tests.")
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(dist))) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as playwright:
                browser = _launch_browser(playwright)
                page = browser.new_page(viewport={"width": 360, "height": 780}, color_scheme="dark", has_touch=True)
                page.goto(f"http://127.0.0.1:{server.server_port}/")
                _check_display_preferences(page)
                _check_notes_only_draft(page)
                _check_import_and_month_shopping(page)
                browser.close()
        finally:
            server.shutdown()
    print("Recipe experience checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
