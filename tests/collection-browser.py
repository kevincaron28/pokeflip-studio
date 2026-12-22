"""My cards 4.11.0 at phone width, English and French: import a TCGplayer export (one exact card, one row for Review,
one skipped row), the summary before anything is added, the cards added with the exact TCGplayer product and printing,
the Review row marked Not confirmed; the collection value graph waits for 2 days of totals, then draws a line with
range chips; no runtime errors.
Run: python tests/collection-browser.py"""
import json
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
DATA = json.loads((ROOT / f"data/sets/{SET['id']}.json").read_text(encoding="utf8"))
CARD = next(c for c in DATA["cards"] if len(c) > 4 and len(c[4]) == 1 and isinstance(list(c[4].values())[0], (int, float)))
PRINT = list(CARD[4].keys())[0]
NAME = CARD[1].split(" - ")[0]
CSV = ("Quantity,Name,Simple Name,Set,Card Number,Printing,Condition,Language,Product ID\n"
       f'2,"{CARD[1]}","{NAME}","{SET["name"]}",{CARD[2]},{PRINT},Near Mint,English,{CARD[0]}\n'
       f'1,Zzyzx Test Card,Zzyzx Test Card,"{SET["name"]}",999,Normal,Near Mint,English,\n'
       '1,,,"Base Set",1,Normal,Near Mint,English,\n0,Bad Quantity,Bad,"Base Set",1,Normal,Near Mint,English,\n')
try:
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        for lang in ("en", "fr"):
            ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="fr-CA" if lang == "fr" else "en-CA", service_workers="block")
            ctx.route("**/api/**", lambda r: r.fulfill(status=503, body='{"configured":false}', content_type="application/json"))
            ctx.route("https://tcgplayer-cdn.tcgplayer.com/**", lambda r: r.fulfill(status=404, body=""))
            ctx.route("https://api.tcgdex.net/**", lambda r: r.fulfill(status=404, body=""))
            ctx.route("https://api.ebay.com/**", lambda r: r.fulfill(status=404, body=""))
            ctx.add_init_script(f"localStorage.setItem('cardstead-lang-v1','\"{lang}\"')")
            page = ctx.new_page(); errors = []
            page.on("pageerror", lambda e: errors.append(str(e))); page.on("dialog", lambda d: d.accept())
            page.goto(f"http://127.0.0.1:{server.server_port}/index.html", wait_until="domcontentloaded")
            page.wait_for_function("typeof CardsteadNav!=='undefined'&&typeof CardsteadImport!=='undefined'&&typeof CardsteadValueGraph!=='undefined'")
            page.evaluate("CardsteadNav.show('mycards')"); page.wait_for_selector("#mcImportBtn")
            assert page.locator("#mcValue .vg-panel").count() == 0, "no graph with no cards"
            page.set_input_files("#mcImportFile", files=[{"name": "tcgplayer.csv", "mimeType": "text/csv", "buffer": CSV.encode("utf8")}])
            page.wait_for_selector("#mcImport [data-im-add]")
            text = page.locator("#mcImport").inner_text()
            assert ("Import from TCGplayer" if lang == "en" else "Importer de TCGplayer") in text, text
            assert ("1 card matched" if lang == "en" else "1 carte associée") in text, text
            assert ("1 to check" if lang == "en" else "1 à vérifier") in text, text
            assert ("2 rows skipped" if lang == "en" else "2 lignes ignorées") in text, text
            assert len(page.evaluate("pokeflipLedger.getData().items")) == 0, "nothing added before the person says so"
            page.locator("#mcImport [data-im-add]").click()
            page.wait_for_function("pokeflipLedger.getData().items.length===2")
            items = page.evaluate("pokeflipLedger.getData().items")
            ok = next(i for i in items if i.get("tcgplayerId"))
            assert ok["tcgplayerId"] == CARD[0] and ok["tcgPrint"] == PRINT and ok["qty"] == 2 and ok["category"] == "single", ok
            rv = next(i for i in items if not i.get("tcgplayerId"))
            assert rv["category"] == "review" and rv["name"] == "Zzyzx Test Card", rv
            assert page.locator("#mcImport").count() == 0, "the summary closes once the cards are added"
            pill = "Not confirmed" if lang == "en" else "Non confirmée"
            assert page.locator(f".mc-card .pill:has-text('{pill}')").count() == 1
            # The graph: one day so far, then a second day from the history drawn as a line.
            page.wait_for_selector("#mcValue .vg-panel .g-empty")
            hist = page.evaluate("CardsteadValueGraph.read()")
            assert len(hist) == 1 and hist[0]["src"] == "watchlist" and hist[0]["value"] > 0, hist
            page.evaluate("""(()=>{const h=CardsteadValueGraph.read();const y=new Date(Date.now()-864e5);
              const d=y.getFullYear()+'-'+String(y.getMonth()+1).padStart(2,'0')+'-'+String(y.getDate()).padStart(2,'0');
              h.unshift({date:d,value:Math.round(h[0].value*0.9*100)/100,src:'watchlist',cards:2});
              localStorage.setItem(CardsteadValueGraph.KEY,JSON.stringify(h));CardsteadMyCards.render()})()""")
            page.wait_for_selector("#mcValue .vg-panel svg.g-svg")
            assert page.locator("#mcValue [data-vg-range]").count() == 3
            page.locator('#mcValue [data-vg-range="y1"]').click(); page.wait_for_selector('#mcValue [data-vg-range="y1"].on')
            w = page.evaluate("document.documentElement.scrollWidth"); assert w <= 391, f"no sideways scroll: {w}"
            assert not errors, errors
            ctx.close()
        b.close()
    print("collection browser checks passed")
finally:
    server.shutdown()
