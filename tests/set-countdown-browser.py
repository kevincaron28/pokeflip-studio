"""New set countdown on the Drops page: the next set with its release date and days left, its sealed products, one tap
to watch a product at its presale price, and a typed max for a product with no presale price yet. English and French,
phone width, no live network. Run: python tests/set-countdown-browser.py"""
import json
from datetime import datetime, timedelta, timezone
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
URL = f"http://127.0.0.1:{server.server_port}/"
today = datetime.now(timezone.utc).date()
release = (today + timedelta(days=30)).isoformat()
CAL = {"asOf": today.isoformat(), "items": [
    {"date": (today + timedelta(days=10)).isoformat(), "set": "Miscellaneous Cards & Products", "productId": 736404, "name": "Pokemon Day 2027 Collection", "kind": "collection", "marketUsd": 41.2},
    {"date": release, "set": "Flowing Fists", "productId": 735050, "name": "Flowing Fists Elite Trainer Box", "kind": "etb", "marketUsd": 75.13},
    {"date": release, "set": "Flowing Fists", "productId": 735053, "name": "Flowing Fists Half Booster Box", "kind": "box", "marketUsd": None}]}
OFFICIAL = {"releases": [{"set": "Flowing Fists", "date": release, "prerelease": (today + timedelta(days=16)).isoformat(), "status": "announced"}]}
try:
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        for locale, days, watching, need in (("en-CA", "30 days to go", "Watching", "type the most"), ("fr-CA", "Encore 30 jours", "Suivi", "écris le maximum")):
            ctx = b.new_context(viewport={"width": 360, "height": 800}, service_workers="block", locale=locale)
            for pat in ("**/products.json*", "https://tcgplayer-cdn.tcgplayer.com/**", "**/api/**", "https://api.tcgdex.net/**", "**/rest/v1/rpc/**"):
                ctx.route(pat, lambda r: r.fulfill(status=404, body=""))
            ctx.route("**/data/release-calendar.json", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(CAL)))
            ctx.route("**/data/official-releases.json", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(OFFICIAL)))
            page = ctx.new_page(); errors = []; page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(URL + "#/drops", wait_until="domcontentloaded")
            page.wait_for_function("document.querySelector('#setCountdown h2')?.innerText==='Flowing Fists'", timeout=20000)
            box = page.locator("#setCountdown")
            text = box.inner_text()
            assert days in text and "Pokemon Day" not in text, text
            # The countdown sits above the other Drops panels.
            assert page.evaluate("document.querySelector('#restock > .panel')?.id") == "setCountdown"
            # One tap: the ETB is watched at its presale price, rounded up.
            box.locator("[data-cd2-watch='735050']").click()
            page.wait_for_function(f"document.querySelector('#setCountdown').innerText.includes({watching!r})", timeout=10000)
            w = page.evaluate("PokeFlipRestock.watches().find(w=>w.product==='Flowing Fists Elite Trainer Box')")
            assert w and w["format"] == "etb" and w["ceiling"] >= 75 and w["region"], w
            # No presale price: Watch asks for a max first, then uses it.
            box.locator("[data-cd2-watch='735053']").click()
            assert need in box.locator(".cd2-msg").inner_text(), box.locator(".cd2-msg").inner_text()
            box.locator("[data-cd2-max='735053']").fill("60")
            box.locator("[data-cd2-watch='735053']").click()
            page.wait_for_function("PokeFlipRestock.watches().some(w=>w.product==='Flowing Fists Half Booster Box'&&w.ceiling===60)", timeout=10000)
            # The full calendar is one tap away.
            box.locator("[data-cd2-all]").click()
            page.wait_for_function("!document.getElementById('calendar').classList.contains('hidden')", timeout=10000)
            assert not errors, errors
            ctx.close()
        b.close()
    print("set countdown browser test passed")
finally:
    server.shutdown()
