"""Temporary emulator check of the 4.8.0 banner ad (CI only, not for main). Screenshots and results.json go to ./emu-results."""
import json, os, re, subprocess, sys, time, traceback, urllib.request
import xml.etree.ElementTree as ET
import websocket

PKG = 'top.kcaron.cardstudio'
ACT = PKG + '/.MainActivity'
OUT = 'emu-results'
os.makedirs(OUT, exist_ok=True)
results, info, js_errors = [], {}, []


def adb(*args, check=False, binary=False):
    p = subprocess.run(['adb', *args], capture_output=True, timeout=90)
    if check and p.returncode:
        raise RuntimeError(f'adb {args}: {p.stderr.decode(errors="replace")[:300]}')
    return p.stdout if binary else p.stdout.decode(errors='replace')


def sh(cmd):
    return adb('shell', cmd)


def top():
    out = sh('dumpsys activity activities')
    for pat in (r'topResumedActivity[=:]\s*ActivityRecord\{\S+ \S+ (\S+)', r'mResumedActivity[=:]\s*ActivityRecord\{\S+ \S+ (\S+)',
                r'ResumedActivity[=:]\s*ActivityRecord\{\S+ \S+ (\S+)'):
        m = re.search(pat, out)
        if m:
            return m.group(1)
    return ''


def ours(t=None):
    return (t if t is not None else top()).startswith(PKG + '/')


def ime():
    return 'mInputShown=true' in sh('dumpsys input_method')


def wait(fn, seconds=15, every=0.5):
    end = time.time() + seconds
    while True:
        try:
            v = fn()
        except Exception:
            v = None
        if v or time.time() > end:
            return v
        time.sleep(every)


def shot(name):
    png = adb('exec-out', 'screencap', '-p', binary=True)
    with open(f'{OUT}/{name}.png', 'wb') as f:
        f.write(png)


def ui_nodes():
    sh('rm -f /sdcard/ui.xml')
    sh('uiautomator dump /sdcard/ui.xml')
    xml = sh('cat /sdcard/ui.xml')
    try:
        return list(ET.fromstring(xml).iter('node'))
    except ET.ParseError:
        return []


def center(node):
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', node.get('bounds')))
    return (x1 + x2) // 2, (y1 + y2) // 2


def tap_text(pattern):
    for n in ui_nodes():
        if re.search(pattern, n.get('text', ''), re.I):
            x, y = center(n)
            sh(f'input tap {x} {y}')
            return True
    return False


def dismiss_anr():
    for n in ui_nodes():
        if 'responding' in n.get('text', ''):
            tap_text(r'^wait$')
            info.setdefault('system_dialogs', []).append(n.get('text'))
            time.sleep(2)
            return


class Page:
    def __init__(self):
        self.ws, self.n, self.offset = None, 0, (0, 0)

    def connect(self):
        self.close()
        def find():
            pid = sh(f'pidof {PKG}').strip().split()
            if not pid:
                return None
            name = f'webview_devtools_remote_{pid[0]}'
            if name not in sh('cat /proc/net/unix'):
                return None
            adb('forward', 'tcp:9222', f'localabstract:{name}', check=True)
            pages = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json', timeout=10))
            pages = [p for p in pages if p.get('type') == 'page' and p.get('webSocketDebuggerUrl')]
            return pages[0] if pages else None
        page = wait(find, 90, 2)
        if not page:
            raise RuntimeError('no WebView to inspect')
        self.ws = websocket.create_connection(page['webSocketDebuggerUrl'], suppress_origin=True, timeout=60)
        self.send('Runtime.enable')
        self.send('Page.enable')
        wait(lambda: self.js("document.readyState==='complete' && !!window.CardsteadHelp && !!window.CardsteadActions"), 60, 1)
        dismiss_anr()
        for n in ui_nodes():
            if n.get('class') == 'android.webkit.WebView':
                x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
                self.offset = (x1, y1)
                info['webview_bounds'] = n.get('bounds')
                break

    def close(self):
        if self.ws:
            try:
                self.ws.close()
            except Exception:
                pass
        self.ws = None

    def send(self, method, params=None):
        self.n += 1
        me = self.n
        self.ws.send(json.dumps({'id': me, 'method': method, 'params': params or {}}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get('method') == 'Runtime.exceptionThrown':
                d = m['params']['exceptionDetails']
                js_errors.append((d.get('exception', {}).get('description') or d.get('text', ''))[:400])
            if m.get('method') == 'Runtime.consoleAPICalled' and m['params'].get('type') == 'error':
                js_errors.append('console.error: ' + ' '.join(str(a.get('value', a.get('description', ''))) for a in m['params']['args'])[:400])
            if m.get('method') == 'Page.javascriptDialogOpening':
                info.setdefault('js_dialogs', []).append(m['params'].get('type', '') + ': ' + m['params'].get('message', '')[:80])
                shot('js-dialog')
                self.n += 1
                self.ws.send(json.dumps({'id': self.n, 'method': 'Page.handleJavaScriptDialog', 'params': {'accept': False}}))
            if m.get('id') == me:
                return m

    def js(self, expr):
        r = self.send('Runtime.evaluate', {'expression': expr, 'awaitPromise': True, 'returnByValue': True})['result']
        if 'exceptionDetails' in r:
            raise RuntimeError('page script: ' + json.dumps(r['exceptionDetails'])[:500])
        return r['result'].get('value')

    def box(self, selector):
        return self.js(f"""(()=>{{const e=document.querySelector({json.dumps(selector)});if(!e)return null;
          const r=e.getBoundingClientRect(),v=visualViewport;
          return {{top:r.top,bottom:r.bottom,x:r.left+r.width/2-v.offsetLeft,y:r.top+r.height/2-v.offsetTop,w:r.width,h:r.height,
            vvTop:v.offsetTop,vvH:v.height,innerH:innerHeight,dpr:devicePixelRatio,scale:v.scale}}}})()""")

    def tap(self, selector, scroll=True):
        if not wait(lambda: self.js(f"!!document.querySelector({json.dumps(selector)})"), 15):
            raise RuntimeError('missing ' + selector)
        if scroll:
            self.js(f"""(()=>{{const e=document.querySelector({json.dumps(selector)});
              for(let d=e.parentElement;d;d=d.parentElement)if(d.tagName==='DETAILS'&&!e.closest('summary'))d.open=true;
              e.scrollIntoView({{block:'center',behavior:'instant'}})}})()""")
            time.sleep(1.0)
        b = self.box(selector)
        if not b or b['w'] == 0:
            raise RuntimeError('not visible: ' + selector)
        k = b['dpr'] * b['scale']
        x, y = int(self.offset[0] + b['x'] * k), int(self.offset[1] + b['y'] * k)
        sh(f'input tap {x} {y}')
        time.sleep(0.8)

    def is_open(self, ident):
        return self.js(f"!!document.getElementById({json.dumps(ident)})?.open")

    def go(self, h):
        self.js(f"document.querySelectorAll('dialog[open]').forEach(d=>d.close()); location.hash={json.dumps(h)}")
        time.sleep(1.5)


page = Page()


def launch(fresh=True):
    if fresh:
        sh(f'am force-stop {PKG}')
        time.sleep(1)
    sh(f'am start -W -n {ACT}')
    wait(ours, 60, 1)
    time.sleep(3)
    page.connect()
    time.sleep(1.5)


def back():
    sh('input keyevent KEYCODE_BACK')
    time.sleep(1.2)


def return_to_app():
    for _ in range(4):
        if ours():
            break
        sh('input keyevent KEYCODE_BACK')
        time.sleep(1.5)
    if not ours():
        sh(f'am start -W -n {ACT}')
        time.sleep(2)
    if not ours():
        raise RuntimeError('could not return to the app, on top: ' + top())


def check(name):
    def wrap(fn):
        entry = {'check': name, 'ok': False, 'detail': {}}
        print('== ' + name, flush=True)
        try:
            ok = fn(entry['detail'])
            entry['ok'] = bool(ok)
        except Exception as e:
            entry['detail']['error'] = str(e)[:500]
            traceback.print_exc()
            try:
                shot('error-' + re.sub(r'\W+', '-', name)[:50])
            except Exception:
                pass
        results.append(entry)
        print(json.dumps(entry), flush=True)
        save()
        return fn
    return wrap


def save():
    json.dump({'info': info, 'results': results, 'js_errors': js_errors}, open(f'{OUT}/results.json', 'w'), indent=1, ensure_ascii=False)



# ---------------------------------------------------------------------------
# The banner ad (debug build: Google's sample banner unit). VARIANT: 'ours' = Cardstead's AdMob app ID as on the
# branch; 'sample' = the app ID swapped for Google's sample one, to see a test ad whatever AdMob has configured.
VARIANT = os.environ.get('VARIANT', 'ours')


def nodes():
    out = []
    for n in ui_nodes():
        b = list(map(int, re.findall(r'\d+', n.get('bounds', '')) or []))
        if len(b) == 4:
            out.append({'class': n.get('class'), 'bounds': b, 'text': n.get('text', '')[:60], 'desc': n.get('content-desc', '')[:60]})
    return out


def state():
    return page.js("""(()=>{const s=getComputedStyle(document.body),d=document.querySelector('.mobile-dock'),r=d&&d.getBoundingClientRect();
      return {hasAd:document.body.classList.contains('has-ad'),block:s.getPropertyValue('--ad-block'),dockVar:s.getPropertyValue('--ad-dock'),
        dockTop:r&&r.top,dockHeight:r&&r.height,innerH:innerHeight,innerW:innerWidth,dpr:devicePixelRatio,
        page:document.querySelector('main > section:not(.hidden)')?.id,tour:!!document.getElementById('tourDialog')?.open,
        privacyButton:!!document.getElementById('adPrivacy'),plugins:Object.keys(Capacitor.Plugins).filter(k=>/Ad/.test(k))}})()""")


def webviews():
    """Web views on screen. The app's page is the big one; an ad draws its own, smaller, web view."""
    return [n for n in nodes() if n['class'] == 'android.webkit.WebView']


def ad_views():
    full = [n for n in nodes() if n['class'] == 'android.webkit.WebView']
    if not full:
        return []
    biggest = max((n['bounds'][2] - n['bounds'][0]) * (n['bounds'][3] - n['bounds'][1]) for n in full)
    return [n for n in nodes() if (n['class'] == 'android.webkit.WebView' and (n['bounds'][2] - n['bounds'][0]) * (n['bounds'][3] - n['bounds'][1]) < biggest / 2)
            or 'AdView' in (n['class'] or '') or 'test ad' in (n['text'] + n['desc']).lower()]


def logs():
    out = sh('logcat -d -v brief')
    return [l[:300] for l in out.splitlines() if re.search(r'\bAds\b|AdMob|UserMessaging|\bUMP\b|BannerExecutor|AdConsent|AndroidRuntime|FATAL|Capacitor/Console', l)]


adb('logcat', '-c')
try:
    launch()
    info['android'] = sh('getprop ro.build.version.release').strip()
    info['variant'] = VARIANT
    info['webview'] = page.js('navigator.userAgent')

    @check('no ad while the first-run walkthrough is open')
    def _(d):
        wait(lambda: state()['tour'], 20)
        time.sleep(4)
        d.update(state())
        shot('01-walkthrough')
        return d['tour'] and not d['hasAd']

    @check('consent check answers')
    def _(d):
        d['result'] = page.js("Capacitor.Plugins.AdMob.requestConsentInfo().then(c=>c,e=>({error:String(e&&e.message||e)}))")
        d['adUnit'] = page.js("Capacitor.Plugins.AdConfig.get()")
        return d['adUnit'].get('bannerAdUnitId') == 'ca-app-pub-3940256099942544/9214589741' and 'error' not in d['result']

    page.js("document.querySelector('[data-tour-skip]')?.click()")

    @check('banner appears on Prices')
    def _(d):
        got = wait(lambda: ad_views() and state()['hasAd'], 90, 3)
        time.sleep(4)
        d.update(state())
        d['webviews'] = webviews()
        d['adViews'] = ad_views()
        shot('02-prices')
        return bool(got)

    @check('banner is above the tab bar and does not cover it')
    def _(d):
        s, ads = state(), ad_views()
        dock_px = page.offset[1] + s['dockTop'] * s['dpr']
        d['dockTopPx'] = dock_px
        d['adViews'] = ads
        if not ads:
            return False
        bottom = max(a['bounds'][3] for a in ads)
        top = min(a['bounds'][1] for a in ads)
        d['gapCss'] = (dock_px - bottom) / s['dpr']
        d['topInsideShelfCss'] = (top - (dock_px - float(s['block'].replace('px', '') or 0) * s['dpr'])) / s['dpr']
        return 6 <= d['gapCss'] <= 20 and d['topInsideShelfCss'] >= -1

    @check('banner on Sets')
    def _(d):
        page.go('#/sets')
        time.sleep(3)
        d.update(state())
        d['adViews'] = ad_views()
        shot('03-sets')
        return d['hasAd'] and bool(d['adViews'])

    for n, name in enumerate(['settings', 'help', 'drops', 'watchlist', 'sets/packs'], 4):
        h = '#/packs' if name == 'sets/packs' else '#/' + name

        @check('no banner on ' + h)
        def _(d, h=h, n=n, name=name):
            page.go(h)
            time.sleep(2)
            d.update(state())
            d['adViews'] = ad_views()
            shot(f'{n:02d}-{name.replace("/", "-")}')
            return not d['hasAd'] and not d['adViews']

    @check('banner returns on Prices')
    def _(d):
        page.go('#/')
        time.sleep(3)
        d.update(state())
        d['adViews'] = ad_views()
        shot('10-prices-again')
        return d['hasAd'] and bool(d['adViews'])

    @check('no banner with the keyboard open, back after')
    def _(d):
        page.tap('#pricesSearch')
        wait(ime, 15)
        time.sleep(2)
        d['keyboard'] = ime()
        d['open'] = state()
        shot('11-keyboard')
        hidden = d['keyboard'] and not d['open']['hasAd'] and not ad_views()
        page.js("document.activeElement.blur()")
        if ime():
            back()
        time.sleep(3)
        d['closed'] = state()
        shot('12-keyboard-closed')
        return hidden and d['closed']['hasAd']

    @check('no banner sideways, back upright')
    def _(d):
        sh('settings put system accelerometer_rotation 0')
        sh('settings put system user_rotation 1')
        time.sleep(5)
        d['side'] = state()
        d['sideAds'] = ad_views()
        shot('13-sideways')
        sh('settings put system user_rotation 0')
        time.sleep(7)
        d['upright'] = state()
        d['uprightAds'] = ad_views()
        shot('14-upright')
        return not d['side']['hasAd'] and not d['sideAds'] and d['upright']['hasAd'] and bool(d['uprightAds'])

    @check('rotate three more times with the ad on screen')
    def _(d):
        d['runs'] = []
        for n in range(3):
            for rotation, pause in ((1, 6), (0, 8)):
                sh(f'settings put system user_rotation {rotation}')
                time.sleep(pause)
                d['runs'].append({'rotation': rotation, 'device': adb('get-state').strip(), 'pid': sh(f'pidof {PKG}').strip(), 'state': state(), 'ads': len(ad_views())})
        shot('14b-rotated')
        return all(r['pid'] and r['device'] == 'device' and r['state']['hasAd'] == (r['rotation'] == 0) for r in d['runs'])

    @check('home and back keeps the app running')
    def _(d):
        sh('input keyevent KEYCODE_HOME')
        time.sleep(4)
        sh(f'am start -W -n {ACT}')
        time.sleep(5)
        d.update(state())
        d['pid'] = sh(f'pidof {PKG}').strip()
        shot('15-resumed')
        return bool(d['pid']) and d['hasAd']

    @check('offline: no banner and no empty strip')
    def _(d):
        sh('svc wifi disable')
        sh('svc data disable')
        try:
            launch()
            time.sleep(25)
            d.update(state())
            d['adViews'] = ad_views()
            shot('16-offline')
            return not d['hasAd'] and not d['adViews']
        finally:
            sh('svc wifi enable')
            sh('svc data enable')

    @check('no crash')
    def _(d):
        d['fatal'] = [l for l in sh('logcat -d -b crash').splitlines() if PKG in l or 'FATAL' in l][:20]
        return not d['fatal']
except Exception as e:
    info['aborted'] = str(e)[:600]
    traceback.print_exc()
    shot('aborted')
finally:
    info['device_state'] = adb('get-state').strip() or 'gone'
    info['pid'] = sh(f'pidof {PKG}').strip()
    full = sh('logcat -d -v time')
    open(f'{OUT}/logcat.txt', 'w', encoding='utf-8').write(full[-900000:])
    info['logs'] = logs()[-250:]
    info['js_errors'] = js_errors[-40:]
    save()
    ok = sum(r['ok'] for r in results)
    print(f'{ok}/{len(results)} checks passed')
    for r in results:
        print(('PASS ' if r['ok'] else 'FAIL ') + r['check'])
