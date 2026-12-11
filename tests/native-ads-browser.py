"""The Android app's banner ad in a real browser, with the phone's plugins stood in: which screens carry it, consent
before any ad request, the reserved space, and nothing left behind when no ad loads. The website gets no ad code.
No live network and no real ad. Run: python tests/native-ads-browser.py [--shots <folder>]"""
import json, sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SHOTS = Path(sys.argv[sys.argv.index("--shots") + 1]) if "--shots" in sys.argv else None
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT)))
Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{server.server_port}/"
TEST_UNIT = "ca-app-pub-3940256099942544/9214589741"
BANNER = 50  # the stand-in banner's height

# The app's plugins, recorded in window.__calls. The stand-in banner is a grey box placed where Android would put it.
PHONE = """
window.__calls = [];
const log = (name, data) => { window.__calls.push([name, data || null]); };
const heard = {}, emit = (n, d) => (heard[n] || []).forEach(f => f(d || {}));
const box = () => document.getElementById('fakeAd');
const consent = () => Object.assign({ status: 'NOT_REQUIRED', isConsentFormAvailable: false, canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED' }, window.__consent || {});
const AdMob = {
  addListener: async (n, f) => { (heard[n] = heard[n] || []).push(f); return { remove() {} }; },
  requestConsentInfo: async () => { log('requestConsentInfo'); return consent(); },
  showConsentForm: async () => { log('showConsentForm'); window.__consent = { status: 'OBTAINED', canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' }; return consent(); },
  showPrivacyOptionsForm: async () => { log('showPrivacyOptionsForm'); },
  initialize: async o => { log('initialize', o); },
  getAdaptiveBannerSize: async () => ({ width: innerWidth, height: %d }),
  showBanner: async o => { log('showBanner', o); setTimeout(() => {
    if (window.__noFill) return emit('bannerAdFailedToLoad', { code: 3 });
    const d = document.createElement('div'); d.id = 'fakeAd'; d.textContent = 'Test ad';
    d.style.cssText = 'position:fixed;left:0;right:0;height:%dpx;z-index:2000;background:#ddd;color:#000;text-align:center;line-height:%dpx;bottom:' + o.margin + 'px';
    if (window.__hidden) d.style.display = 'none';
    document.documentElement.append(d); emit('bannerAdSizeChanged', { width: innerWidth, height: %d }); emit('bannerAdLoaded'); }, 60); },
  hideBanner: async () => { log('hideBanner'); window.__hidden = true; if (box()) box().style.display = 'none'; },
  resumeBanner: async () => { log('resumeBanner'); window.__hidden = false; if (box()) box().style.display = ''; },
  removeBanner: async () => { log('removeBanner'); box()?.remove(); },
};
// Google Play: offers "Remove ads", and owns it after a purchase (or from the start with window.__owned).
const owned = () => window.__owned || window.__bought;
const NativePurchases = {
  isBillingSupported: async () => ({ isBillingSupported: true }),
  getPurchases: async () => ({ purchases: owned() ? [{ productIdentifier: 'remove_ads', purchaseState: '1' }] : [] }),
  getProducts: async () => ({ products: [{ identifier: 'remove_ads', priceString: 'CA$3.99' }] }),
  purchaseProduct: async o => { log('purchaseProduct', o); window.__bought = true; },
  restorePurchases: async () => {},
};
window.Capacitor = { isNativePlatform: () => true, Plugins: { AdMob, NativePurchases,
  AdConfig: { get: async () => ({ bannerAdUnitId: '%s' }) },
  App: { addListener: () => {}, getLaunchUrl: async () => null, exitApp: async () => {}, getInfo: async () => ({ version: '4.8.0', build: '40800' }) },
  Browser: { open: async () => {} }, StatusBar: {}, SplashScreen: {} } };
""" % (BANNER, BANNER, BANNER, BANNER, TEST_UNIT)

AGENT = "Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/141.0.0.0 Mobile Safari/537.36"

def context(browser, native=True, width=360, height=780, setup="", seen=True):
    ctx = browser.new_context(viewport={"width": width, "height": height}, service_workers="block", locale="en-CA", device_scale_factor=2 if SHOTS else 1,
                              **({"user_agent": AGENT} if native else {}))
    for pat in ("**/products.json*", "https://tcgplayer-cdn.tcgplayer.com/**", "**/rest/v1/**", "https://api.tcgdex.net/**", "https://cdn.jsdelivr.net/**"):
        ctx.route(pat, lambda r: r.fulfill(status=404, body=""))
    ctx.route("**/api/**", lambda r: r.fulfill(status=200, content_type="application/json", body="{}"))
    def site(route):
        path = route.request.url.split("kcaron.top/", 1)[1].split("?")[0]
        if path.startswith("data/") and ".." not in path and (ROOT / path).is_file():
            route.fulfill(status=200, content_type="application/json", body=(ROOT / path).read_bytes(), headers={"Access-Control-Allow-Origin": "*"})
        else:
            route.fulfill(status=200 if path.startswith("api/") else 404, content_type="application/json", body="{}", headers={"Access-Control-Allow-Origin": "*"})
    ctx.route("https://cardstead.kcaron.top/**", site)
    if native:
        scripts = [(ROOT / f"mobile/web-overlay/{f}").read_text(encoding="utf-8") for f in ("native-bridge.js", "native-billing.js", "native-ads.js")]
        if seen: setup += "\ntry{localStorage.setItem(%s,'1')}catch{}" % json.dumps("cardstead-tour-v1")
        ctx.add_init_script("\n;".join([setup, PHONE, *scripts]))
    return ctx

def calls(page, name): return page.evaluate("n => window.__calls.filter(c => c[0] === n).map(c => c[1])", name)
def has_ad(page): return page.evaluate("document.body.classList.contains('has-ad')")
def ad_visible(page): return page.evaluate("(() => { const d = document.getElementById('fakeAd'); return !!d && d.style.display !== 'none' })()")
def settle(page): page.wait_for_timeout(350)
def go(page, name):
    page.evaluate("n => window.go(n)", name); settle(page)
def shot(page, name):
    if SHOTS:
        SHOTS.mkdir(parents=True, exist_ok=True); page.wait_for_timeout(400); page.screenshot(path=str(SHOTS / f"{name}.png"))

with sync_playwright() as p:
    browser = p.chromium.launch()
    errors = []
    def open_page(ctx):
        page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e))); page.goto(URL); return page

    # First start: nothing is requested for an ad while the walkthrough covers the page.
    ctx = context(browser, seen=False); page = open_page(ctx)
    page.wait_for_selector("#tourDialog[open]"); page.wait_for_timeout(1500)
    assert not calls(page, "showBanner") and not calls(page, "initialize"), "no ad under the walkthrough"
    page.click("[data-tour-skip]"); page.wait_for_selector("body.has-ad")
    order = [c[0] for c in page.evaluate("window.__calls") if c[0] in ("requestConsentInfo", "initialize", "showBanner")]
    assert order == ["requestConsentInfo", "initialize", "showBanner"], order
    assert calls(page, "initialize") == [{"maxAdContentRating": "Teen"}]
    options = calls(page, "showBanner")[0]
    assert options["adId"] == TEST_UNIT and options["npa"] is True and options["adSize"] == "BANNER" and options["position"] == "BOTTOM_CENTER", options
    # The ad sits above the tab bar, with room on both sides, and the page can scroll clear of it.
    settle(page)
    geo = page.evaluate("""(() => { const r = e => e.getBoundingClientRect(), s = getComputedStyle(document.body);
      return { ad: r(document.getElementById('fakeAd')).toJSON(), dock: r(document.querySelector('.mobile-dock')).toJSON(), h: innerHeight,
        block: s.getPropertyValue('--ad-block'), shelf: getComputedStyle(document.body, '::before').height, space: getComputedStyle(document.body, '::after').height } })()""")
    assert geo["dock"]["top"] - geo["ad"]["bottom"] >= 11.5, geo
    assert geo["block"] == f"{BANNER + 20}px" and geo["shelf"] == f"{BANNER + 20}px" and geo["space"] == f"{BANNER + 20}px", geo
    assert geo["ad"]["top"] - (geo["dock"]["top"] - BANNER - 20) >= 7.5, geo
    shot(page, "ad-prices")

    # The page is watched for changes: the watching must not feed itself.
    page.wait_for_timeout(1500)
    churn = page.evaluate("""() => new Promise(done => { let n = 0; const o = new MutationObserver(m => n += m.length);
      o.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'open', 'hidden'] });
      setTimeout(() => { o.disconnect(); done(n) }, 700) })""")
    assert churn < 5, churn

    go(page, "sets"); assert has_ad(page) and ad_visible(page); shot(page, "ad-sets")
    # Every browsing screen carries it (owner, 11 Dec 2026); Settings and the Advanced tools do not.
    for name in ("packs", "restock", "calendar", "deals", "mycards", "help"):
        go(page, name)
        assert has_ad(page) and ad_visible(page), f"ad on {name}"
    for name in ("settings", "deal", "sealed", "ebay"):
        go(page, name)
        assert not has_ad(page) and not ad_visible(page), f"no ad on {name}"
        if name == "settings": shot(page, "no-ad-settings")
        go(page, "prices"); assert has_ad(page) and ad_visible(page), f"ad back after {name}"
    # A product page (store and Amazon links).
    page.evaluate("document.querySelectorAll('main > section').forEach(s => s.classList.toggle('hidden', s.id !== 'product'))"); settle(page)
    assert not has_ad(page) and not ad_visible(page), "no ad on a product page"
    go(page, "prices")
    # Anything over the page, the keyboard and the card sheet take the banner away.
    page.evaluate("(() => { const d = document.createElement('dialog'); d.id = 't'; document.body.append(d); d.showModal() })()"); settle(page)
    assert not ad_visible(page), "no ad under a dialog"
    page.evaluate("document.getElementById('t').close()"); settle(page); assert ad_visible(page)
    page.evaluate("document.body.classList.add('kb-open')"); settle(page); assert not ad_visible(page), "no ad with the keyboard open"
    page.evaluate("document.body.classList.remove('kb-open')"); settle(page); assert ad_visible(page)
    page.evaluate("(() => { const d = document.createElement('div'); d.className = 'sc-sheet'; d.id = 's'; document.querySelector('main').append(d) })()"); settle(page)
    assert not ad_visible(page), "no ad under the card sheet"
    page.evaluate("document.getElementById('s').hidden = true"); settle(page); assert ad_visible(page)
    assert len(calls(page, "showBanner")) == 1 and len(calls(page, "initialize")) == 1, "one banner, hidden and resumed"
    go(page, "settings"); assert page.locator("#adPrivacy").count() == 0, "no choice to offer where none is required"
    ctx.close()

    # Opened straight on Settings: no ad requested at all.
    ctx = context(browser, setup="location.hash = '#/settings';"); page = open_page(ctx); page.wait_for_timeout(1800)
    assert calls(page, "requestConsentInfo") and not calls(page, "initialize") and not calls(page, "showBanner")
    ctx.close()

    # Nothing loads: no banner, no empty space.
    ctx = context(browser, setup="window.__noFill = true;"); page = open_page(ctx); page.wait_for_function("window.__calls.some(c => c[0] === 'showBanner')"); settle(page)
    assert not has_ad(page) and page.evaluate("getComputedStyle(document.body, '::before').content") == "none"
    go(page, "sets"); assert not has_ad(page) and len(calls(page, "showBanner")) == 1, "no retry straight away"
    shot(page, "no-fill")
    ctx.close()

    # Consent required: the form comes first; Settings offers the choice again.
    ctx = context(browser, setup="window.__consent = { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false, privacyOptionsRequirementStatus: 'REQUIRED' };")
    page = open_page(ctx); page.wait_for_selector("body.has-ad")
    order = [c[0] for c in page.evaluate("window.__calls") if c[0] in ("requestConsentInfo", "showConsentForm", "initialize", "showBanner")]
    assert order == ["requestConsentInfo", "showConsentForm", "initialize", "showBanner"], order
    assert calls(page, "showBanner")[0]["npa"] is False, "after consent Google's SDK applies the answer"
    go(page, "settings"); assert page.inner_text("#adPrivacy") == "Ad privacy choices"; shot(page, "ad-privacy-choice")
    page.click("#adPrivacy"); settle(page)
    assert calls(page, "showPrivacyOptionsForm") and calls(page, "removeBanner") and len(calls(page, "showBanner")) == 1
    go(page, "prices"); page.wait_for_function("window.__calls.filter(c => c[0] === 'showBanner').length === 2")
    ctx.close()

    # Consent refused to the point that no ad may be requested.
    ctx = context(browser, setup="window.__consent = { status: 'REQUIRED', isConsentFormAvailable: false, canRequestAds: false };")
    page = open_page(ctx); page.wait_for_timeout(1800)
    assert not calls(page, "initialize") and not calls(page, "showBanner") and not has_ad(page)
    ctx.close()

    # "Remove ads" is offered in Settings only; buying it takes the banner away for good.
    ctx = context(browser); page = open_page(ctx); page.wait_for_selector("body.has-ad")
    assert not page.locator("#removeAdsPanel").is_visible(), "not on a page that carries the ad"
    go(page, "settings"); assert page.inner_text("#removeAdsBuy") == "Remove ads · CA$3.99"; shot(page, "remove-ads")
    page.click("#removeAdsBuy"); page.wait_for_selector("#removeAdsBuy", state="hidden")
    assert calls(page, "purchaseProduct") and calls(page, "removeBanner")
    go(page, "prices"); assert not has_ad(page) and not ad_visible(page) and len(calls(page, "showBanner")) == 1
    ctx.close()

    # Already bought: no consent question, no ads SDK, no banner.
    ctx = context(browser, setup="window.__owned = true;"); page = open_page(ctx); page.wait_for_timeout(1800)
    assert not calls(page, "requestConsentInfo") and not calls(page, "initialize") and not calls(page, "showBanner") and not has_ad(page)
    ctx.close()

    # Wide screens have no tab bar.
    ctx = context(browser, width=1000); page = open_page(ctx); page.wait_for_selector("body.has-ad")
    assert calls(page, "showBanner")[0]["margin"] == 12; shot(page, "ad-wide")
    ctx.close()

    # A phone held sideways: too short for a banner.
    ctx = context(browser, width=800, height=360); page = open_page(ctx); page.wait_for_timeout(1800)
    assert not calls(page, "showBanner") and not has_ad(page)
    page.set_viewport_size({"width": 360, "height": 780}); page.wait_for_selector("body.has-ad")
    page.set_viewport_size({"width": 800, "height": 360}); settle(page); assert not has_ad(page) and not ad_visible(page)
    ctx.close()

    # The website: no ad code at all.
    ctx = context(browser, native=False); requests = []; ctx.on("request", lambda r: requests.append(r.url)); page = open_page(ctx); page.wait_for_timeout(1500)
    assert page.evaluate("typeof window.CardsteadAds") == "undefined" and not has_ad(page)
    assert not [u for u in requests if "native-ads" in u or "native-billing" in u or "googleads" in u or "doubleclick" in u or "googlesyndication" in u]
    ctx.close()
    assert not errors, errors
    browser.close()
server.shutdown()
print("native ads: ok")
