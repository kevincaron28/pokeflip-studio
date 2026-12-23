"""Sealed price trend at phone width: the Prices list shows a 7 and 30 day trend under each sealed product that has
enough history, and the product page has a Trend box with both, from the packaged price history (no live network).
Run: python tests/sealed-trend-browser.py"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT)))
Thread(target=server.serve_forever, daemon=True).start()
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        for locale, d7, label in (("en-CA", "7 days", "Trend"), ("fr-CA", "7 jours", "Tendance")):
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, service_workers="block", locale=locale)
            ctx.route("**/rpc/**", lambda r: r.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body='{"items":null}'))
            for pat in ("https://tcgplayer-cdn.tcgplayer.com/**", "**/api/**", "https://api.tcgdex.net/**"):
                ctx.route(pat, lambda r: r.fulfill(status=404, body=""))
            page = ctx.new_page(); errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(f"http://127.0.0.1:{server.server_port}/", wait_until="domcontentloaded")
            page.locator("#pricesResults .prod-list").first.wait_for(timeout=20000)
            page.wait_for_function(f"document.querySelector('#pricesResults').innerText.includes({d7!r})", timeout=20000)
            trends = page.locator("#pricesResults .prod-trend")
            assert trends.count() >= 1, page.locator("#pricesResults").inner_text()[:600]
            first = trends.first.inner_text()
            assert d7 in first and ("%" in first), first
            # The product page of that row has the Trend box with the same 7 day figure.
            row = page.locator("#pricesResults .prod-row", has=page.locator(".prod-trend")).first
            row.click()
            page.wait_for_function("document.querySelector('#productView .metric-trend')", timeout=15000)
            box = page.locator("#productView .metric-trend").inner_text()
            assert label in box and d7 in box, box
            assert first.split(" · ")[0] in box, (first, box)
            assert not errors, errors
            ctx.close()
        browser.close()
    print("sealed trend browser test passed")
finally:
    server.shutdown()
