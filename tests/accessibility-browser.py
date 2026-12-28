"""Accessibility on every page, English and French, phone and computer: names, picture texts, contrast, headings,
button size, and the keyboard (every control reached with Tab, the focus visible, dialogs that open, close with Escape
and give the focus back). The rules are in tests/accessibility-rules.js. No live network.
Run: python tests/accessibility-browser.py   (it lists everything it finds, then fails if there is anything)"""
import base64, json, subprocess, sys
from collections import OrderedDict
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
RULES = (ROOT / "tests/accessibility-rules.js").read_text(encoding="utf-8")
subprocess.run(["node", "tools/build-pages.mjs"], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT / "dist")))
Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{server.server_port}"
SET = next(s for s in json.loads((ROOT / "data/sets/index.json").read_text(encoding="utf-8"))["sets"] if s["name"] == "Prismatic Evolutions")
LISTINGS = {"total": 4, "fetchedAt": "2026-12-26T09:00:00Z", "items": [
    {"title": "Umbreon ex 161/131 Prismatic Evolutions PSA 10", "price": p, "currency": "CAD", "shipping": 0, "shippingCad": 0, "url": "https://www.ebay.ca/itm/1", "feedback": 50, "seller": "a"} for p in (1000, 1010, 1020, 1030)]}
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
def outside(r):   # pictures load (a dot), everything else on the network is off
    r.fulfill(status=200, content_type="image/png", body=PNG) if r.request.resource_type == "image" else r.fulfill(status=404, body="")
found = OrderedDict()   # (rule, where) -> [detail, screens]
screens = 0
def note(screen, rule, where, detail):
    f = found.setdefault((rule, where), [detail, []])
    if screen not in f[1]: f[1].append(screen)
def check(page, screen):
    global screens; screens += 1
    page.wait_for_timeout(350)
    page.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)")
    page.evaluate(RULES)
    for f in page.evaluate("cardsteadA11y()"): note(screen, f["rule"], f["where"], f["detail"])
BAD = """<main><h1>A</h1><h1>B</h1><h3 id=x>C</h3><input placeholder=only><button></button><img src=x.png><label for=none>L</label><i id=x>d</i>
<p id=pale style="background:#fff;color:#999">pale</p><p id=grad style="background:linear-gradient(#fff,#000);color:#fff">fade</p><p id=fine style="background:#fff;color:#111">fine</p>
<div id=click style="cursor:pointer">click</div><a href=# tabindex=3>t</a><button id=tiny style="width:12px;height:12px;padding:0">x</button><button aria-label=ok id=flat style="outline:none">y</button></main>"""
def proves_itself(b):
    """A page with one of each fault: every rule has to find its own, and leave the good text alone."""
    page = b.new_page(); page.set_content(BAD); page.evaluate(RULES); got = page.evaluate("cardsteadA11y()")
    for rule, part in (("name", "input"), ("name", "button"), ("alt", "img"), ("ref", "label"), ("ref", "#x"), ("page", "h1"), ("page", "h3"), ("page", "html"),
                       ("contrast", "pale"), ("contrast", "grad"), ("mouse", "click"), ("mouse", "a"), ("size", "tiny")):
        assert any(f["rule"] == rule and part in f["where"] for f in got), ("the check misses", rule, part, got)
    assert not any("fine" in f["where"] for f in got), got
    page.locator("#flat").focus(); assert page.evaluate("cardsteadFocus()")["seen"] is False
    page.close()
def tabs(page, screen, limit=260):
    """Tab through the page: every control is reached once, in view, with a visible focus."""
    page.evaluate(RULES); page.evaluate("document.activeElement?.blur();scrollTo(0,0)")
    want, seen, last = page.evaluate("cardsteadTabbable()"), set(), None
    for _ in range(min(want, limit) + 20):
        page.keyboard.press("Tab"); f = page.evaluate("cardsteadFocus()")
        if not f: continue
        if f["id"] == last: continue   # a date field takes several Tabs
        if f["id"] in seen: break
        seen.add(f["id"]); last = f["id"]
        if not f["visible"]: note(screen, "keyboard", f["where"], "focused while out of sight: " + f["name"])
        elif not f["seen"]: note(screen, "keyboard", f["where"], "no visible focus: " + f["name"])
    want = min(want, page.evaluate("cardsteadTabbable()"))   # the "eBay price" buttons turn into prices meanwhile
    if len(seen) < min(want, limit) * 0.9: note(screen, "keyboard", "body", f"Tab reached {len(seen)} of {want} controls")
def dialog(page, screen, opener, box, close=None):
    """A dialog takes the focus, keeps it, closes with Escape and gives the focus back."""
    opener.scroll_into_view_if_needed(); opener.focus(); page.keyboard.press("Enter"); page.locator(box).first.wait_for(timeout=10000)
    check(page, screen)
    inside = f"!!document.activeElement.closest({json.dumps(box)})"
    if not page.evaluate(inside): note(screen, "keyboard", box, "the focus stays behind the dialog when it opens")
    for _ in range(40): page.keyboard.press("Tab")
    if not page.evaluate(inside + "||document.activeElement===document.body"): note(screen, "keyboard", box, "Tab leaves the dialog while it is open")
    page.keyboard.press("Escape"); page.wait_for_timeout(400)
    if page.locator(box).first.is_visible():
        note(screen, "keyboard", box, "Escape does not close it"); page.locator(close or f"{box} button").first.click()
    elif page.evaluate("document.activeElement===document.body"): note(screen, "keyboard", box, "the focus is lost when it closes")
try:
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        proves_itself(b)
        for lang, width, height in (("en", 1280, 900), ("fr", 390, 844)):
            ctx = b.new_context(viewport={"width": width, "height": height}, service_workers="block", reduced_motion="reduce", locale="fr-CA" if lang == "fr" else "en-CA")
            ctx.route(lambda u: not u.startswith(URL), outside)
            ctx.route("**/rpc/{restock_feed,shop_prices}", lambda r: r.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body='{"items":null}'))
            ctx.route("**/api/ebay-search**", lambda r: r.fulfill(status=200, content_type="application/json", body='{"configured":true}' if "mode=" not in r.request.url else json.dumps(LISTINGS)))
            page = ctx.new_page(); page.on("dialog", lambda d: d.accept())
            at = lambda name: f"{name} ({lang}, {width})"
            page.goto(URL + "/#/prices", wait_until="domcontentloaded")
            page.wait_for_function("typeof CardsteadNav!=='undefined'&&typeof go==='function'&&!!document.body.dataset.group")
            page.locator("#pricesResults .prod-list").first.wait_for(timeout=20000)
            # A watchlist with cards in it: the dearest missing ones of a set.
            show = lambda t: page.evaluate(f"CardsteadNav.show('{t}')")
            check(page, at("Prices")); tabs(page, at("Prices"))
            page.locator("#pricesResults .prod-row").first.click(); page.locator("#productGraded li, #product h1").first.wait_for(timeout=15000); check(page, at("A product")); tabs(page, at("A product"))
            show("prices"); show("sets"); page.locator("#setsView .sets-row").first.wait_for(timeout=20000); check(page, at("All sets")); tabs(page, at("All sets"))
            page.fill("#setsSearch", SET["name"]); page.locator(f'[data-set="{SET["id"]}"]').click(); page.locator("#scGrid li").first.wait_for(timeout=20000)
            page.locator("[data-sc-watch]").click(); check(page, at("One set")); tabs(page, at("One set"), 120)
            dialog(page, at("Card details"), page.locator("#scGrid li button").first, "#scSheet .sc-sheet-card", "#scSheet [data-sc-close]")
            show("trade"); page.locator("#tdFind-give").wait_for()
            page.fill("#tdFind-give", "Umbreon ex 161/131"); page.locator("#tdFound-give [data-td-add]").first.wait_for(timeout=20000); check(page, at("Trade check, search")); page.locator("#tdFound-give [data-td-add]").first.click()
            page.locator("#tdList-give [data-td-state]").select_option("PSA 10"); check(page, at("Trade check")); tabs(page, at("Trade check"))
            for tab, name in (("packs", "Booster packs"), ("restock", "Drops"), ("calendar", "Calendar"), ("deals", "eBay deals"), ("mycards", "Watchlist"), ("settings", "Settings"), ("help", "Help"), ("deal", "Deal calculator"), ("ebay", "eBay sold"), ("sealed", "Sealed guide")):
                show(tab); check(page, at(name)); tabs(page, at(name))
            show("mycards"); page.locator("#mcAddBtn").click(); page.locator("#mcAdd").wait_for(); check(page, at("Add a card"))
            page.locator("#mcAdd [data-mc-close]").click(); page.locator("[data-mc-edit]").first.click(); page.locator(".mc-edit").wait_for(); check(page, at("Edit a card"))
            show("help"); dialog(page, at("Walkthrough"), page.locator("#help [data-tour]").first, "dialog[open]")
            for sel, name in (("#help [data-report]", "Report a problem"), ("#help [data-privacy]", "Privacy policy")): dialog(page, at(name), page.locator(sel).first, "dialog[open]")
            page.evaluate("document.querySelector('#compareDialog').showModal();CardsteadCompare.render(document.querySelector('#compareBody'),{product:'Surging Sparks Booster Box',format:'box'})")
            page.locator("#compareBody .cmp-values").wait_for(timeout=10000); check(page, at("Compare stores"))
            ctx.close()
            # The web pages: search engines and people without the app land here.
            ctx = b.new_context(viewport={"width": width, "height": height}, service_workers="block")
            ctx.route(lambda u: not u.startswith(URL), outside)
            page = ctx.new_page(); pre = "/fr" if lang == "fr" else ""
            for path in (f"{pre}/sets/", f"{pre}/sets/delta-reign/", f"{pre}/products/delta-reign-booster-box/", "/privacy.html", "/404.html"):
                page.goto(URL + path); check(page, at(path)); tabs(page, at(path), 60)
            ctx.close()
        b.close()
finally:
    server.shutdown()
for (rule, where), (detail, on) in sorted(found.items()):
    print(f"FAIL [{rule}] {where} · {detail} · on {len(on)}: {'; '.join(on[:4])}")
print(f"{'PASS' if not found else 'FAIL'} accessibility: {screens} screens, English on a computer and French on a phone, {len(found)} problems")
sys.exit(1 if found else 0)
