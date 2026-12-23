"""Watch presales on the Drops page: a watch for a product that is not out yet shows its release date, then the first
preorder and the first stock seen by Cardstead's shop checks (the restock feed) each alert once, at any price, and the
watch row says what was seen. English and French, phone width, no live network. Run: python tests/watch-presales-browser.py"""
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
now = datetime.now(timezone.utc)
iso = lambda **k: (now + timedelta(**k)).isoformat()
release = (now + timedelta(days=20)).date().isoformat()
CAL = {"asOf": iso(), "items": [{"date": release, "set": "Flowing Fists", "code": "FLO", "productId": 735050, "name": "Flowing Fists Elite Trainer Box", "kind": "etb", "marketUsd": 75.13}]}
OFFICIAL = {"releases": [{"set": "Flowing Fists", "date": release, "status": "announced"}]}
def row(name, in_stock, hours, price):
    return {"product": "flowing-fists|etb|EN", "name": name, "lang": "EN", "store": "shopverse.com", "store_name": "Shopverse", "city": "Sherwood Park",
            "url": "https://shopverse.com/products/ff-etb", "price_cad": price, "in_stock": in_stock, "seen_at": iso(hours=-hours), "market_cad": None, "market_as_of": None, "image": None}
feed = {"checked_at": iso(minutes=-2), "shops_checked": 40, "shops_total": 45, "items": []}
try:
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        for locale, waiting, pre, stock, over in (("en-CA", "Not out yet", "Preorders open", "First stock", "Above your max"),
                                                ("fr-CA", "Pas encore sorti", "Précommandes ouvertes", "Premier stock", "Au-dessus de ton max")):
            feed["items"] = []
            ctx = b.new_context(viewport={"width": 360, "height": 800}, service_workers="block", locale=locale)
            for pat in ("**/products.json*", "https://tcgplayer-cdn.tcgplayer.com/**", "**/api/**", "https://api.tcgdex.net/**", "**/rpc/shop_prices"):
                ctx.route(pat, lambda r: r.fulfill(status=404, body=""))
            ctx.route("**/data/release-calendar.json", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(CAL)))
            ctx.route("**/data/official-releases.json", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(OFFICIAL)))
            ctx.route("**/rest/v1/rpc/restock_feed", lambda r: r.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(feed)))
            page = ctx.new_page(); errors = []; logs = []; page.on("pageerror", lambda e: errors.append(str(e))); page.on("console", lambda m: logs.append(m.text))
            page.goto(URL + "#/drops", wait_until="domcontentloaded")
            page.wait_for_function("window.PokeFlipRestock && window.PokeFlipRestock.addWatch && window.CardsteadRestockFeed")
            page.evaluate("PokeFlipRestock.addWatch({product:'Flowing Fists Elite Trainer Box',format:'etb',language:'en',ceiling:70})")
            page.wait_for_function(f"document.querySelector('#restockWatches .pw-line')?.innerText.includes({waiting!r})", timeout=15000)
            # The first listing is a preorder above the max price: it alerts once, saying it is over the max.
            feed["items"] = [row("PRE-ORDER Flowing Fists Elite Trainer Box", True, 3, 89.99)]
            page.evaluate("window.dispatchEvent(new CustomEvent('cardstead:feed',{detail:CardsteadRestockFeed.clean(%s)}))" % json.dumps(feed))
            try:
                page.wait_for_function(f"document.getElementById('restockMessage').innerText.includes({pre!r})", timeout=10000)
            except Exception:
                print("DEBUG", page.evaluate("""()=>{const W=PokeFlipRestock,R=PokeFlipRetailers,w=W.watches()[0];return JSON.stringify({w,keys:W.feedKeys(w,R),sets:R.setsIn(w.product),msg:document.getElementById('restockMessage').innerText,first:localStorage.getItem('pokeflip-restock-first-v1'),hostOn:CardsteadStorePrefs.hostOn('shopverse.com'),line:document.querySelector('#restockWatches .pw-line')?.innerText})}"""), logs)
                raise
            msg = page.locator("#restockMessage").inner_text()
            assert "Shopverse" in msg and over in msg, msg
            assert pre in page.locator("#restockWatches .pw-line").inner_text()
            # The same preorder again: no new alert. Then real stock: one alert, and the row says so.
            page.evaluate("document.getElementById('restockMessage').textContent=''")
            page.evaluate("window.dispatchEvent(new CustomEvent('cardstead:feed',{detail:CardsteadRestockFeed.clean(%s)}))" % json.dumps(feed))
            page.wait_for_timeout(500)
            assert page.locator("#restockMessage").inner_text() == "", page.locator("#restockMessage").inner_text()
            feed["items"].append(row("Flowing Fists Elite Trainer Box", True, 1, 64.99))
            page.evaluate("window.dispatchEvent(new CustomEvent('cardstead:feed',{detail:CardsteadRestockFeed.clean(%s)}))" % json.dumps(feed))
            page.wait_for_function(f"document.getElementById('restockMessage').innerText.includes({stock!r})", timeout=10000)
            assert over not in page.locator("#restockMessage").inner_text(), "64.99 is under the max"
            assert stock in page.locator("#restockWatches .pw-line").inner_text()
            # Afterwards it is an ordinary watch: nothing more from the presale part.
            page.evaluate("document.getElementById('restockMessage').textContent=''")
            feed["items"].append(row("Flowing Fists Elite Trainer Box", True, 0, 60.00))
            page.evaluate("window.dispatchEvent(new CustomEvent('cardstead:feed',{detail:CardsteadRestockFeed.clean(%s)}))" % json.dumps(feed))
            page.wait_for_timeout(500)
            assert "First stock" not in page.locator("#restockMessage").inner_text() and "Premier stock" not in page.locator("#restockMessage").inner_text()
            assert not errors, errors
            ctx.close()
        b.close()
    print("watch presales browser test passed")
finally:
    server.shutdown()
