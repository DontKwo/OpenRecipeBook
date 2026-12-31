"""End-to-end Playwright check for planning Chicken Tortilla Soup into the shopping list."""

from __future__ import annotations

from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
import re
import sys
import threading

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from e2e_gui_verify import QuietHandler, _launch_browser  # noqa: 4


REPO_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = REPO_DIR / "dist"


def main() -> int:
    """Verify planning Chicken Tortilla Soup sends all ingredients cleanly to Shopping."""
    if not (DIST_DIR / "index.html").is_file():
        raise FileNotFoundError(f"Missing dist bundle at {DIST_DIR}; run npm run build first.")

    handler_cls = partial(QuietHandler, directory=str(DIST_DIR))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler_cls)
    port = int(server.server_address[1])
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base_url = f"http://127.0.0.1:{port}/"

    try:
        with sync_playwright() as pw:
            browser = _launch_browser(pw)
            context = browser.new_context(viewport={"width": 1280, "height": 840})
            page = context.new_page()
            page.goto(base_url, wait_until="networkidle")
            page.wait_for_selector("main h3", timeout=10000)

            page.click("nav[aria-label='Main Navigation'] button:has-text('Meal Plan')")
            page.locator("button:has-text('Add')").nth(2).click()
            dialog = page.locator("[role='dialog']").last
            dialog.locator("text=Chicken Tortilla Soup").first.click()
            dialog.locator("button:has-text('Add')").last.click()
            page.wait_for_timeout(300)

            page.click("button:has-text('Add to Shopping')")
            page.click("nav[aria-label='Main Navigation'] button:has-text('Shopping')")
            page.wait_for_timeout(500)

            body_text = page.inner_text("body")
            assert " s s " not in body_text, f"Found merged garbled text in shopping list: {body_text}"
            match = re.search(r"of\s+(\d+)\s+completed", body_text)
            assert match is not None, f"Could not find 'of N completed' in shopping view: {body_text}"
            total_items = int(match.group(1))
            assert total_items == 18, f"Expected 18 items for Chicken Tortilla Soup, got {total_items}\n{body_text}"
            print(f"E2E_PLAN_TO_SHOPPING_OK total={total_items}")
            browser.close()
    finally:
        server.shutdown()
        server.server_close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
