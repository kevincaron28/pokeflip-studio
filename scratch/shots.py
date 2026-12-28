"""Pictures of two refs at phone width. python shots.py <folder> <label>"""
import base64, sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
folder, label = sys.argv[1:3]
class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Q, directory=folder)); Thread(target=srv.serve_forever, daemon=True).start()
U = f"http://127.0.0.1:{srv.server_port}/"
def out(page, name, **k):
    d = base64.b64encode(page.screenshot(**k)).decode(); print("PIC-BEGIN " + f"{name} {label}.png")
    for i in range(0, len(d), 4000): print("PIC " + d[i:i+4000])
    print("PIC-END", flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"]); c = b.new_context(viewport={"width": 390, "height": 700}, device_scale_factor=2, locale="fr-CA", service_workers="block")
    c.route("**/rpc/**", lambda r: r.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body='{"items":null}'))
    page = c.new_page(); page.goto(U + "#/trade", wait_until="domcontentloaded"); page.locator("#tdFind-give").wait_for(timeout=20000)
    for side, q in (("give", "Umbreon ex 161/131"), ("get", "Pikachu ex 238/191")):
        page.fill(f"#tdFind-{side}", q); page.locator(f"#tdFound-{side} [data-td-add]").first.click(timeout=20000)
    page.locator("#tdList-get [data-td-manual]").fill("1356.69"); page.locator("#tdList-get [data-td-manual]").press("Tab")
    LONE = """()=>{const n=document.querySelector('#tdResult strong').firstChild,s=n.nodeValue,i=s.indexOf('%'),r=document.createRange();r.setStart(n,i);r.setEnd(n,i+1);const y=r.getBoundingClientRect().top;r.setStart(n,i-2);r.setEnd(n,i-1);return r.getBoundingClientRect().top<y-4}"""
    import os
    w = int(open("/tmp/w").read()) if os.path.exists("/tmp/w") else 0
    if not w:
        for w in range(320, 520, 2):
            page.set_viewport_size({"width": w, "height": 700}); page.wait_for_timeout(30)
            if page.evaluate(LONE): break
        open("/tmp/w", "w").write(str(w))
    page.set_viewport_size({"width": w, "height": 700}); page.evaluate("scrollTo(0,0)"); page.wait_for_timeout(1000); print("width", w, label, "alone:", page.evaluate(LONE)); out(page, "Trade")
    c2 = b.new_context(viewport={"width": 1280, "height": 720}, locale="en-CA", service_workers="block"); c2.route("**/rpc/**", lambda r: r.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body='{"items":null}'))
    page = c2.new_page(); page.goto(U + "#/prices", wait_until="domcontentloaded"); page.locator("#pricesResults .prod-list").first.wait_for(timeout=20000); page.wait_for_timeout(1500); out(page, "Computer")
