"""The set pages for search engines, from a real build: readable with scripts off, no sideways scroll on a phone or a
computer, language and app links, and the app itself still opens from the same build. No live network.
Run: python tests/set-pages-browser.py"""
import subprocess
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
subprocess.run(["node", "tools/build-pages.mjs"], cwd=ROOT, check=True)
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT / "dist")))
Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{server.server_port}"
try:
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        # As a search engine without the app sees it: scripts off.
        for width, height in ((360, 800), (1280, 900)):
            ctx = b.new_context(viewport={"width": width, "height": height}, java_script_enabled=False)
            ctx.route(lambda u: not u.startswith(URL), lambda r: r.fulfill(status=404, body=""))
            page = ctx.new_page()
            for path in ("/sets/", "/fr/sets/", "/sets/delta-reign/", "/fr/sets/delta-reign/", "/sets/base-set/", "/fr/sets/world-championship-decks/",
                         "/fr/sets/scarlet-and-violet-151/", "/sets/southeast-asia-exclusives/", "/products/delta-reign-booster-box/", "/fr/products/delta-reign-booster-box/",
                         "/fr/products/flowing-fists-premium-checklane-blister-armarouge-line-target-exclusive/", "/products/151-booster-bundle/"):
                assert page.goto(URL + path).status == 200, path
                assert page.locator("h1").count() == 1 and page.locator("h1").is_visible(), path
                assert page.locator("html").get_attribute("lang") == ("fr" if path.startswith("/fr/") else "en")
                box = page.locator("main").bounding_box(); assert box["x"] >= 0 and box["width"] <= width, (path, box)
                for sel in ("table", ".stats", ".sets", ".chase", ".product", ".g-svg", ".chips", "h1"):
                    for i in range(page.locator(sel).count()):
                        r = page.locator(sel).nth(i).bounding_box()
                        assert r is None or r["x"] + r["width"] <= width + 1, f"{path} {sel} is wider than a {width} px screen: {r}"
            page.goto(URL + "/sets/delta-reign/")
            assert page.locator("table.cards tbody tr").count() > 100
            page.locator('header a[hreflang="fr"]').click(); page.wait_for_url("**/fr/sets/delta-reign/")
            assert page.locator('table.cards small[lang="en"]').count() > 40  # French card names, English under them
            page.locator('tbody a[href="/fr/products/delta-reign-booster-box/"]').click(); page.wait_for_url("**/fr/products/delta-reign-booster-box/")
            assert page.locator(".g-svg path.g-line").count() == 1
            page.locator('.crumbs a[href="/fr/sets/"]').click(); page.wait_for_url("**/fr/sets/")
            ctx.close()
        # The button opens the same set in the app, in the page's language, and the app loads from this build.
        ctx = b.new_context(viewport={"width": 390, "height": 844}, service_workers="block", locale="en-CA")
        ctx.route(lambda u: not u.startswith(URL), lambda r: r.fulfill(status=404, body=""))
        ctx.route("**/api/**", lambda r: r.fulfill(status=404, body=""))
        page = ctx.new_page(); errors = []; page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(URL + "/fr/sets/delta-reign/"); page.locator(".cta .primary").click()
        page.wait_for_function("location.hash.startsWith('#/sets/') && document.querySelector('#setsView')?.innerText.includes('Delta Reign')", timeout=20000)
        assert page.evaluate("CardsteadI18n.lang()") == "fr"
        assert page.locator('.footer a[href$="/fr/sets/"]').count() == 1
        page.goto(URL + "/products/delta-reign-booster-box/"); page.locator(".cta .primary").click()
        page.wait_for_function("document.querySelector('#productView h1')?.innerText.includes('Delta Reign Booster Box')", timeout=20000)
        assert not errors, errors
        b.close()
    print("set pages OK")
finally:
    server.shutdown()
