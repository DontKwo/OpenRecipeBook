"""Capture current desktop and mobile UI screenshots for OpenRecipeBook."""

from __future__ import annotations

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import threading
from typing import Any

from playwright.sync_api import Page, sync_playwright

REPO_DIR = Path(__file__).resolve().parent.parent


class QuietStaticHandler(SimpleHTTPRequestHandler):
    """Static file handler that suppresses per-request console logs."""

    def log_message(self, format: str, *args: Any) -> None:
        return


def _launch_browser(pw: Any) -> Any:
    try:
        return pw.chromium.launch(headless=True)
    except Exception:  # noqa: 10
        return pw.chromium.launch(channel="msedge", headless=True)


def _wait_for_images(page: Page) -> None:
    page.wait_for_selector("main h3", timeout=20000)
    page.wait_for_function(
        "() => Array.from(document.querySelectorAll('main img')).every(img => img.complete)",
        timeout=15000,
    )
    page.wait_for_timeout(800)


def _add_meal_to_slot(page: Page, add_button_index: int, recipe_title: str) -> None:
    page.locator("button:has-text('Add')").nth(add_button_index).click()
    dialog = page.locator("[role='dialog']").last
    dialog.locator(f"text={recipe_title}").first.click()
    dialog.locator("button:has-text('Add')").last.click()
    page.wait_for_timeout(300)


def _capture_desktop_flows(browser: Any, url: str, out_resolved: Path) -> None:
    desktop_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = desktop_ctx.new_page()
    page.goto(url, wait_until="networkidle")
    _wait_for_images(page)
    page.screenshot(path=str(out_resolved / "01_main.png"), full_page=False)

    page.locator("nav[aria-label='Main Navigation'] button", has_text="Meal Plan").click()
    page.wait_for_timeout(400)
    _add_meal_to_slot(page, 2, "Chicken Tortilla Soup")
    _add_meal_to_slot(page, 5, "BBQ Mac N Cheese")
    _add_meal_to_slot(page, 8, "Molasses Brown Bread")
    page.wait_for_timeout(4800)
    page.screenshot(path=str(out_resolved / "02_meal_planner.png"), full_page=False)

    page.locator("button:has-text('Add to Shopping')").click()
    page.locator("nav[aria-label='Main Navigation'] button", has_text="Shopping").click()
    page.wait_for_timeout(4800)
    page.screenshot(path=str(out_resolved / "05_shopping_list.png"), full_page=False)
    desktop_ctx.close()

    dark_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1, color_scheme="dark")
    dark_page = dark_ctx.new_page()
    dark_page.goto(url, wait_until="networkidle")
    _wait_for_images(dark_page)
    dark_page.locator("main h3", has_text="Chicken Tortilla Soup").first.click()
    scale_2x = dark_page.get_by_role("radio", name="2x", exact=True)
    scale_2x.wait_for(timeout=10000)
    scale_2x.click()
    dark_page.wait_for_timeout(500)
    dark_page.screenshot(path=str(out_resolved / "04_recipe_dark.png"), full_page=False)
    dark_ctx.close()


def _capture_mobile_flows(browser: Any, url: str, out_resolved: Path) -> None:
    mobile_ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, device_scale_factor=2)
    mobile_page = mobile_ctx.new_page()
    mobile_page.goto(url, wait_until="networkidle")
    _wait_for_images(mobile_page)
    mobile_page.screenshot(path=str(out_resolved / "03_mobile.png"), full_page=False)
    mobile_ctx.close()

    dark_mobile_ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, device_scale_factor=2, color_scheme="dark")
    dark_mobile_page = dark_mobile_ctx.new_page()
    dark_mobile_page.goto(url, wait_until="networkidle")
    _wait_for_images(dark_mobile_page)
    dark_mobile_page.locator("main h3").first.click()
    dark_mobile_page.wait_for_timeout(600)
    dark_mobile_page.screenshot(path=str(out_resolved / "06_mobile_recipe.png"), full_page=False)
    dark_mobile_ctx.close()


def capture_screenshots(out_dir: Path, dist_dir: Path) -> None:
    """Serve the built OpenRecipeBook bundle and capture desktop and mobile PNGs."""
    dist_resolved = dist_dir.expanduser().resolve()
    if not (dist_resolved / "index.html").is_file():
        raise FileNotFoundError(f"Built web bundle not found at {dist_resolved}; run npm run build first.")

    out_resolved = out_dir.expanduser().resolve()
    out_resolved.mkdir(parents=True, exist_ok=True)

    handler_cls = partial(QuietStaticHandler, directory=str(dist_resolved))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler_cls)
    port = int(server.server_address[1])
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    url = f"http://127.0.0.1:{port}/"

    try:
        with sync_playwright() as pw:
            browser = _launch_browser(pw)
            _capture_desktop_flows(browser, url, out_resolved)
            _capture_mobile_flows(browser, url, out_resolved)
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Capture OpenRecipeBook UI screenshots.")
    parser.add_argument("--out-dir", type=Path, default=REPO_DIR / "assets" / "screenshots")
    parser.add_argument("--dist-dir", type=Path, default=REPO_DIR / "dist")
    args = parser.parse_args()
    capture_screenshots(args.out_dir, args.dist_dir)
    sys.stdout.write(f"Saved screenshots into {args.out_dir}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
