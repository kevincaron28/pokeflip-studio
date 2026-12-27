"""A big Watchlist at phone width: a 5,000 row file is imported in one go, the list shows 100 cards at a time, typing in
the filter keeps the focus and redraws fast; when the device has no room left, nothing is added and the page says so.
The time limits are wide (a slow CI machine passes): adding 5,000 cards one save at a time took over 30 seconds.
Run: python tests/large-list-browser.py"""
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

def big_file(rows):
    """Real cards of the daily set data, one row per printing, with their TCGplayer product id."""
    out = ["Quantity,Name,Set,Card Number,Printing,Condition,Language,Product ID"]
    sets = json.loads((ROOT / "data/sets/index.json").read_text(encoding="utf8"))["sets"]
    names = [s["name"] for s in sets]
    for s in sets:
        if names.count(s["name"]) > 1: continue
        for c in json.loads((ROOT / f"data/sets/{s['id']}.json").read_text(encoding="utf8"))["cards"]:
            for p in (c[4] if len(c) > 4 and c[4] else {}):
                q = lambda v: '"' + str(v).replace('"', '""') + '"'
                out.append(",".join(["1", q(c[1]), q(s["name"]), q(c[2]), q(p), "Near Mint", "English", str(c[0])]))
                if len(out) > rows: return "\n".join(out)
    raise SystemExit("not enough cards in data/sets")

CSV = big_file(5002).encode("utf8")
def load(page):
    page.set_input_files("#mcImportFile", files=[{"name": "big.csv", "mimeType": "text/csv", "buffer": CSV}])
    page.wait_for_selector("#mcImport [data-im-add]", timeout=60000)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="en-CA", service_workers="block")
        ctx.route("**/api/**", lambda r: r.fulfill(status=503, body='{"configured":false}', content_type="application/json"))
        for host in ("https://tcgplayer-cdn.tcgplayer.com/**", "https://api.tcgdex.net/**", "https://api.ebay.com/**"):
            ctx.route(host, lambda r: r.fulfill(status=404, body=""))
        page = ctx.new_page(); errors = []; dialogs = []
        page.on("pageerror", lambda e: errors.append(str(e))); page.on("dialog", lambda d: (dialogs.append(d.message), d.accept()))
        page.goto(f"http://127.0.0.1:{server.server_port}/index.html", wait_until="domcontentloaded")
        page.wait_for_function("typeof CardsteadNav!=='undefined'&&typeof CardsteadImport!=='undefined'&&typeof CardsteadMyCards!=='undefined'")
        page.evaluate("CardsteadNav.show('mycards')"); page.wait_for_selector("#mcImportBtn")

        # No room: another 4.9 MB is already kept on this device.
        page.evaluate("localStorage.setItem('test-filler','x'.repeat(4900000))")
        load(page); page.locator("#mcImport [data-im-add]").click()
        page.wait_for_selector("#mcImport .alert")
        assert "Nothing was added" in page.locator("#mcImport").inner_text(), page.locator("#mcImport").inner_text()
        assert page.evaluate("pokeflipLedger.getData().items.length") == 0 and not dialogs, dialogs
        page.locator("#mcImport [data-im-cancel]").click(); page.evaluate("localStorage.removeItem('test-filler')")

        load(page)
        text = page.locator("#mcImport").inner_text()
        assert "2 more rows are left" in text, text
        ms = page.evaluate("(()=>{const t=performance.now();document.querySelector('#mcImport [data-im-add]').click();return performance.now()-t})()")
        items = page.evaluate("pokeflipLedger.getData().items.length")
        assert items == 5000, items
        assert ms < 8000, f"adding 5,000 cards took {ms:.0f} ms"
        assert page.evaluate("JSON.parse(localStorage.getItem('pokeflip-v1')).items.length") == 5000
        assert page.locator(".mc-card").count() == 100, "100 cards at a time"

        # Typing: only the list is redrawn, so the box keeps its focus and the page keeps up.
        page.evaluate("window.box=document.getElementById('mcFilter')")
        page.locator("#mcFilter").click(); page.keyboard.type("pikachu")
        assert page.evaluate("document.activeElement===window.box&&window.box.isConnected&&window.box.value==='pikachu'")
        names = page.locator(".mc-card .mc-main").all_inner_texts()
        assert names and all("pikachu" in n.lower() for n in names), names[:5]
        key = page.evaluate("""(()=>{const f=document.getElementById('mcFilter');const run=v=>{const t=performance.now();f.value=v;f.dispatchEvent(new Event('input'));return performance.now()-t};
          return ['c','ch','cha','char','c'].map(run).sort((a,b)=>a-b)[2]})()""")
        assert key < 400, f"one letter in the filter took {key:.0f} ms"
        page.locator("#mcFilter").fill(""); page.locator("[data-mc-more]").click()
        page.wait_for_function("document.querySelectorAll('.mc-card').length===200")
        # Editing still works from the redrawn list.
        page.locator("#mcFilter").fill("pikachu"); page.locator("[data-mc-edit]").first.click()
        page.locator("#mcETarget").fill("3"); page.locator("[data-mc-form] button[type=submit]").click()
        page.wait_for_function("pokeflipLedger.getData().items.filter(i=>i.target===3).length===1")
        page.wait_for_function("document.querySelectorAll('.mc-card').length>0&&!document.querySelector('[data-mc-form]')")
        assert not dialogs and not errors, (dialogs, errors)
        print(f"large list browser checks passed (add {ms:.0f} ms, one letter {key:.0f} ms)")
        b.close()
finally:
    server.shutdown()
