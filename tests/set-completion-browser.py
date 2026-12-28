"""Set completion at phone width on a 250-card set: first 60 tiles drawn fast, more on scroll; tap opens the card's
details (set, number, rarity, price per printing, history); ⋯ menu adds to my set and to the Watchlist; long-press opens
the menu, whose quantities sheet sets quantities per printing; Set vs Master; owned/missing value; filters and sort; undo; watch the missing
cards (priciest first, exact printing, TCGplayer price); My sets chip; French; no runtime errors.
Run: python tests/set-completion-browser.py"""
import json, time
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
idx = json.loads((ROOT / "data/sets/index.json").read_text(encoding="utf8"))
SET = next(s for s in idx["sets"] if s["name"] == "Surging Sparks")
try:
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        for lang in ("en", "fr"):
            ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="fr-CA" if lang == "fr" else "en-CA", service_workers="block")
            ctx.route("**/api/**", lambda r: r.fulfill(status=503, body='{"configured":false}', content_type="application/json"))
            ctx.route("https://tcgplayer-cdn.tcgplayer.com/**", lambda r: r.fulfill(status=404, body=""))
            ctx.route("https://api.tcgdex.net/**", lambda r: r.fulfill(status=404, body=""))
            ctx.add_init_script(f"localStorage.setItem('cardstead-lang-v1','\"{lang}\"')")
            page = ctx.new_page(); errors = []; asked = []
            page.on("request", lambda q: asked.append(q.url) if "/api/ebay-search" in q.url else None)
            page.on("pageerror", lambda e: errors.append(str(e))); page.on("dialog", lambda d: d.accept())
            page.goto(f"http://127.0.0.1:{server.server_port}/index.html", wait_until="domcontentloaded")
            page.wait_for_function("typeof CardsteadNav!=='undefined'&&typeof CardsteadSetCompletion!=='undefined'")
            page.evaluate("CardsteadNav.show('sets')"); page.wait_for_selector("#setsSearch")
            page.fill("#setsSearch", SET["name"])
            t0 = time.time(); page.locator(f'[data-set="{SET["id"]}"]').click(); page.wait_for_selector("#scGrid li"); ms = (time.time() - t0) * 1000
            assert page.locator("#scGrid li").count() == 60, "first batch only"
            count = page.locator("#scProgress .sc-count").inner_text()
            assert ("0 of 191" if lang == "en" else "0 sur 191") in count and ("61 secret" if lang == "en" else "61 secrètes") in count, count
            tiles = page.locator("#scGrid li")
            # Tap opens the details (no tick); the details show the set, the number and a price per printing.
            tiles.nth(0).locator(".sc-tap").click()
            assert page.locator("#scSheet .sc-detail").is_visible(), "tap opens card details"
            r = page.evaluate("(()=>{const r=document.getElementById('scSheet').getBoundingClientRect();return [r.top,r.bottom,innerHeight]})()")
            assert 0 <= r[0] < r[2] and abs(r[1] - r[2]) < 2, f"sheet is pinned to the bottom of the screen, not the page: {r}"
            assert SET["name"] in page.locator("#scSheet .sc-facts").inner_text()
            assert page.locator("#scSheet .sc-variants li").count() >= 1
            page.wait_for_selector("#scSheet [data-cd-chart] .note, #scSheet [data-cd-chart] .g-wrap")
            assert page.locator("#scGrid li.own").count() == 0, "a tap no longer ticks the card"
            # Graded copies: five grades, no lookup until one is tapped; eBay off says so.
            gr = page.locator("#scSheet [data-cd-graded] li"); assert gr.count() == 5
            assert not any("PSA" in u or "BGS" in u for u in asked), asked
            gr.nth(0).locator("button").click(); page.wait_for_function("document.querySelector('#scSheet [data-gr=\"PSA 10\"] .note')?.textContent.includes('eBay') && !document.querySelector('#scSheet [data-gr=\"PSA 10\"] [role=status]')")
            assert sum("PSA%2010" in u for u in asked) == 1, asked
            page.locator('#scSheet [data-sc-act="set"]').click()  # Add to my set from the details
            assert page.locator("#scSheet .sc-detail").is_visible(), "details stay open"
            page.keyboard.press("Escape"); assert page.locator("#scSheet").is_hidden()
            assert page.locator("#scGrid li.own").count() == 1
            # The ⋯ menu: Add to my set, Add to Watchlist.
            for i in (1, 2):
                tiles.nth(i).locator("[data-sc-menu]").click(); page.locator('#scSheet [data-sc-act="set"]').click()
            assert page.locator("#scGrid li.own").count() == 3
            tiles.nth(1).locator("[data-sc-menu]").click(); page.locator('#scSheet [data-sc-act="watch"]').click()
            assert len(page.evaluate("pokeflipLedger.getData().items")) == 1
            tiles.nth(1).locator("[data-sc-menu]").click()
            assert page.locator('#scSheet [data-sc-act="watch"]').is_disabled(), "already in the Watchlist"
            page.locator("#scSheet [data-sc-close]").click()
            page.evaluate("pokeflipLedger.removeCard(pokeflipLedger.getData().items[0].id)")
            assert ("3 of 191" if lang == "en" else "3 sur 191") in page.locator("#scProgress .sc-count").inner_text()
            tiles.nth(3).scroll_into_view_if_needed(); page.wait_for_timeout(400); box = tiles.nth(3).locator(".sc-tap").bounding_box()
            page.mouse.move(box["x"] + 20, box["y"] + 20); page.mouse.down(); page.wait_for_timeout(700); page.mouse.up()
            assert page.locator('#scSheet [data-sc-act="qty"]').is_visible(), "long press opens the menu"
            page.locator('#scSheet [data-sc-act="qty"]').click()
            page.locator("#scSheet [data-sc-inc]").first.click(); page.locator("#scSheet [data-sc-inc]").first.click(); page.locator("#scSheet [data-sc-close]").click()
            st = page.evaluate("CardsteadSetCompletion.get()")["sets"][str(SET["id"])]
            assert len(st) == 4 and max(max(v.values()) for v in st.values()) == 2, st
            page.locator('[data-sc-mode="master"]').click()
            assert ("of 417" if lang == "en" else "sur 417") in page.locator("#scProgress .sc-count").inner_text()
            page.locator('[data-sc-mode="set"]').click()
            page.locator('[data-sc-filter="owned"]').click(); assert page.locator("#scGrid li").count() == 4
            page.locator('[data-sc-filter="missing"]').click(); page.locator('[data-sort="missing-price"]').click()
            page.locator("#scMore").scroll_into_view_if_needed(); page.mouse.wheel(0, 40000)
            page.wait_for_function("document.querySelectorAll('#scGrid li').length>60", timeout=8000)  # more cards drawn on scroll (CI runners are slow)
            page.locator("[data-sc-undo]").click()
            assert max(max(v.values()) for v in page.evaluate("CardsteadSetCompletion.get()")["sets"][str(SET["id"])].values()) == 1, "undo"
            page.locator("[data-sc-watch]").click(); page.wait_for_timeout(300)
            items = page.evaluate("pokeflipLedger.getData().items")
            assert len(items) == 150 and items[0]["tcgplayerId"] and items[0]["tcgPrint"] and items[0]["market"]["confidence"] in ("medium", "low"), items[0]
            prices = [i["market"]["cad"] for i in items if i.get("market")]
            assert prices[0] >= prices[-1], "the most valuable missing cards first"
            kind = "Écarlate et Violet" if lang == "fr" else "Scarlet & Violet"
            assert kind.lower() in page.locator(".sets-head .ac-kind").inner_text().lower(), "the series in the language of the screen"
            page.locator("[data-sets-back]").click(); page.wait_for_selector('[data-series="mine"]')
            assert kind in page.locator('[data-series="scarlet-violet"]').inner_text()
            assert page.locator(".sc-row-progress").count() >= 1
            assert not errors, errors
            print(f"PASS set completion ({lang}, 390 px): {SET['cards']} cards, first 60 drawn in {ms:.0f} ms, details/menu/long-press/master/filters/undo/watch missing, My sets")
            ctx.close()
        b.close()
finally:
    server.shutdown()
