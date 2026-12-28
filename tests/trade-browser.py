"""Trade check: add cards and a sealed product by search, condition, a graded copy (eBay asking price, one lookup), your own
price, cash, swap, the answer in words, kept after a reload, French, no sideways scroll on a phone. No live network.
Set PACK_SHOTS=<folder> for screenshots. Run: python tests/trade-browser.py"""
import json, os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SHOTS = os.environ.get("PACK_SHOTS")
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT)))
Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{server.server_port}/"
cards = json.loads((ROOT / "data/sets/cards.json").read_text(encoding="utf-8"))["cards"]
sets = {s["id"]: s for s in json.loads((ROOT / "data/sets/index.json").read_text(encoding="utf-8"))["sets"]}
SURGING = next(i for i, s in sets.items() if s["name"] == "Surging Sparks")
# A dear card of a recent set with a price: Pikachu ex 238/191.
CARD = next(c for c in cards if c[2] == SURGING and c[3].startswith("238/"))
LISTINGS = {"total": 4, "fetchedAt": "2026-12-26T09:00:00Z", "items": [
    {"title": f"{CARD[1]} {CARD[3]} Surging Sparks PSA 10 Gem Mint", "price": p, "currency": "CAD", "shipping": 0, "shippingCad": 0, "url": "https://www.ebay.ca/itm/1", "feedback": 50, "seller": "a"} for p in (1000, 1010, 1020, 1030)]}
try:
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        for width, height in ((390, 844), (1280, 900)):
            ctx = b.new_context(viewport={"width": width, "height": height}, service_workers="block", locale="en-CA")
            asked = []
            ctx.route("**/rpc/{restock_feed,shop_prices}", lambda r: r.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body='{"items":null}'))
            for pat in ("**/products.json*", "https://tcgplayer-cdn.tcgplayer.com/**", "https://api.tcgdex.net/**"):
                ctx.route(pat, lambda r: r.fulfill(status=404, body=""))
            def ebay(r):
                # The app first asks once whether eBay is set up (?status=1); only a search is a lookup.
                if "mode=value" not in r.request.url: return r.fulfill(status=200, content_type="application/json", body='{"configured":true}')
                asked.append(r.request.url); r.fulfill(status=200, content_type="application/json", body=json.dumps(LISTINGS))
            ctx.route("**/api/ebay-search**", ebay)
            page = ctx.new_page(); errors = []; page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(URL + "#/trade", wait_until="domcontentloaded"); page.locator("#tdFind-give").wait_for(timeout=20000)
            asked.clear()
            verdict = lambda: page.locator("#tdResult .td-verdict").inner_text()
            assert "both sides" in verdict()
            def add(side, text, name):
                page.fill(f"#tdFind-{side}", text)
                hit = page.locator(f"#tdFound-{side} [data-td-add]", has_text=name).first; hit.wait_for(timeout=20000); hit.click()
            add("give", "surging sparks booster box", "Surging Sparks Booster Box")
            add("get", f"{CARD[1]} {CARD[3]}", CARD[1])
            assert "ahead" in verdict() or "more than you get" in verdict() or "Fair" in verdict(), verdict()
            assert not asked, "no eBay lookup for an ungraded card"
            raw = page.locator("#tdSum-get").inner_text()
            page.locator("#tdList-get [data-td-state]").select_option("LP"); assert page.locator("#tdSum-get").inner_text() != raw
            assert "estimate" in page.locator("#tdList-get").inner_text()
            page.locator("#tdList-get [data-td-state]").select_option("PSA 10")
            page.wait_for_function("document.querySelector('#tdSum-get').textContent.includes('1,015')", timeout=10000)
            assert len(asked) == 1, asked
            assert "asking price" in page.locator("#tdList-get").inner_text()
            assert "ahead" in verdict() and "cash on your side" in page.locator("#tdResult").inner_text()
            # Your own prices and cash: 500 against 480 + 20.
            page.locator("#tdList-give [data-td-manual]").fill("500"); page.locator("#tdList-give [data-td-manual]").press("Tab")
            page.locator("#tdList-get [data-td-manual]").fill("480"); page.locator("#tdList-get [data-td-manual]").press("Tab")
            page.fill("#tdCash-get", "20"); assert "Fair trade" in verdict(), verdict()
            page.locator("#tdList-give [data-td-qty]").fill("2"); page.locator("#tdList-give [data-td-qty]").press("Tab")
            assert "You give $500.00 more" in verdict(), verdict()
            page.locator("#tdSwap").click(); assert "You come out $500.00 ahead (50%)" in verdict(), verdict()
            over = page.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth"); assert over <= 1, (width, over)
            small = page.evaluate("[...document.querySelectorAll('#trade button,#trade select,#trade input')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().height<36).length"); assert small == 0, small
            if SHOTS: page.screenshot(path=f"{SHOTS}/trade-{width}.png", full_page=True)
            page.reload(wait_until="domcontentloaded"); page.locator("#tdResult .td-verdict").wait_for(timeout=20000)
            assert "You come out $500.00 ahead" in verdict(), "kept on this device"
            page.evaluate("CardsteadI18n.set('fr')"); assert "Tu y gagnes" in verdict() and "50\u00a0%" in verdict(), verdict()   # a hard space: the % stays with its number
            assert page.locator("#trade h1").inner_text() == "Vérifier un échange"
            page.locator("#tdClear").click(); assert page.locator(".td-line").count() == 0
            assert not errors, errors
            ctx.close()
        print("PASS trade check: search, condition, graded asking price, own price, cash, quantity, swap, saved, French, phone and computer")
        b.close()
finally:
    server.shutdown()
