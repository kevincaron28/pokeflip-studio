// The phone check for 4.13.0 on an emulator: put cards in 4.12.0, update to 4.13.0 over it, then every row of
// docs/play/phone-check-4.13.0.md in English and French. Reads the page through the WebView's debugging port (open on
// this emulator image only), presses the page's own buttons, and the phone's Back button through adb. Ads: emulators
// only get Google's test ads, and nothing here presses at a place on the screen where an ad could be.
import { execFileSync } from 'node:child_process';
const [OLD, NEW] = process.argv.slice(2), PKG = 'top.kcaron.cardstudio';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const adb = (...a) => { try { return execFileSync('adb', a, { encoding: 'utf8', timeout: 180000, maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'pipe'] }) } catch (e) { return String(e.stdout || '') + String(e.stderr || '') } };
const results = [], row = (id, ok, text) => { results.push([id, ok, text]); console.log(`ROW ${ok === true ? 'PASS' : ok === false ? 'FAIL' : 'NOTE'} [${id}] ${text}`) };
function shot(name) {
  const png = execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64e6, timeout: 60000 });
  let data = png, ext = 'png';
  try { data = execFileSync('python3', ['-c', "import sys,io\nfrom PIL import Image\ni=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGB')\ni.thumbnail((620,1380))\nb=io.BytesIO();i.save(b,'JPEG',quality=78);sys.stdout.buffer.write(b.getvalue())"], { input: png, maxBuffer: 64e6, stdio: ['pipe', 'pipe', 'ignore'] }); ext = 'jpg' } catch {}
  const b = data.toString('base64'); console.log(`PIC-BEGIN ${name}.${ext}`); for (let i = 0; i < b.length; i += 6000) console.log('PIC ' + b.slice(i, i + 6000)); console.log('PIC-END');
}
let ws, seq = 0, waiting = new Map();
async function attach() {
  for (let n = 0; n < 40; n++) {
    const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0];
    if (/^\d+$/.test(pid)) {
      adb('forward', '--remove-all'); adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
      try {
        const list = await (await fetch('http://127.0.0.1:9333/json', { signal: AbortSignal.timeout(5000) })).json();
        const p = list.find(x => x.type === 'page' && /localhost/.test(x.url));
        if (p) {
          ws = new WebSocket(p.webSocketDebuggerUrl.replace(/ws:\/\/[^/]*/, 'ws://127.0.0.1:9333'));
          await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(Error('socket')) });
          ws.onmessage = m => { const d = JSON.parse(m.data); const w = waiting.get(d.id); if (w) { waiting.delete(d.id); w(d) } };
          if (await until("document.readyState==='complete'&&typeof CardsteadNav!=='undefined'&&typeof CardsteadI18n!=='undefined'&&typeof pokeflipLedger!=='undefined'", 60000)) return;
        }
      } catch (e) { if (n % 10 === 9) console.log('attach: ' + e.message) }
    }
    await sleep(3000);
  }
  throw Error('could not reach the app page');
}
const send = (method, params) => new Promise((r, j) => { const id = ++seq; const t = setTimeout(() => { waiting.delete(id); j(Error('no answer: ' + method)) }, 60000); waiting.set(id, d => { clearTimeout(t); r(d) }); ws.send(JSON.stringify({ id, method, params })) });
async function js(expression) { const d = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); const x = d.result?.exceptionDetails; if (x) throw Error('page: ' + (x.exception?.description || x.text)); return d.result?.result?.value }
async function until(cond, ms = 30000) { const end = Date.now() + ms; while (Date.now() < end) { try { if (await js(`!!(${cond})`)) return true } catch (e) { if (/no answer/.test(e.message)) throw e } await sleep(500) } return false }
const need = async (cond, what, ms) => { if (!await until(cond, ms)) throw Error('waited for ' + what) };
const S = v => JSON.stringify(v);
// A press on a visible page button, through the page itself.
const press = async sel => { await need(`document.querySelector(${S(sel)})`, sel); await js(`(()=>{const e=document.querySelector(${S(sel)});e.scrollIntoView({block:'center'});setTimeout(()=>e.click(),0)})()`); await sleep(700) };
const type = (sel, v) => js(`(()=>{const e=document.querySelector(${S(sel)});e.focus();e.value=${S(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
const text = sel => js(`(document.querySelector(${S(sel)})?.innerText||'').trim()`);
const top = () => js('window.scrollTo(0,0)');
const screenTexts = () => { adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml'); const x = adb('shell', 'cat', '/sdcard/ui.xml'); return [...x.matchAll(/<node [^>]*>/g)].map(m => { const g = k => (m[0].match(new RegExp(` ${k}="([^"]*)"`)) || [])[1] || ''; const b = g('bounds').match(/\d+/g)?.map(Number) || []; return { t: g('text') || g('content-desc'), pkg: g('package'), id: g('resource-id'), b } }) };
// The confirm box of the app is Android's own: press its OK button.
async function ok() { for (let i = 0; i < 12; i++) { const n = screenTexts().find(x => x.id === 'android:id/button1' || /^(OK)$/i.test(x.t)); if (n) { adb('shell', 'input', 'tap', String((n.b[0] + n.b[2]) / 2 | 0), String((n.b[1] + n.b[3]) / 2 | 0)); await sleep(1500); return true } await sleep(1500) } return false }
const front = () => (adb('shell', 'dumpsys', 'activity', 'activities').match(/(?:mResumedActivity|topResumedActivity)[^\n]*? ([\w.]+)\//) || [])[1] || '';
const pack = () => { const d = adb('shell', 'dumpsys', 'package', PKG); const g = r => (d.match(r) || [])[1]; return { name: g(/versionName=(\S+)/), code: g(/versionCode=(\d+)/), first: g(/firstInstallTime=([^\n]+)/), updated: g(/lastUpdateTime=([^\n]+)/) } };
async function launch() { adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1'); await sleep(12000); await attach(); await sleep(3000) }
const snap = () => js("(()=>{const o={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);o[k]=localStorage.getItem(k)}return o})()");
async function step(id, fn) { try { await fn() } catch (e) { row(id, false, 'stopped: ' + e.message); try { shot('problem-' + id.replace(/\W+/g, '-')) } catch {} } }
// Words cut off or running out of their box, and the page scrolling sideways.
const cut = root => js(`(()=>{const w=document.documentElement;const bad=[...document.querySelectorAll(${S(root + ' *')})].filter(e=>{if(!e.getClientRects().length||!e.innerText)return false;const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.right>w.clientWidth+1||r.left<-1||(['BUTTON','LABEL','H1','H2','P','STRONG'].includes(e.tagName)&&s.overflow!=='visible'&&e.scrollWidth>e.clientWidth+2)}).slice(0,5).map(e=>e.tagName+':'+e.innerText.slice(0,40));return {side:w.scrollWidth-w.clientWidth,bad}})()`);

const openSet = async () => { await type('#setsSearch', 'Prismatic Evolutions'); await sleep(1500); await press(`[data-set="${setId}"]`); await need("document.querySelector('.sets-head h2')", 'the set', 45000) };
let setId;
// ---- 4.12.0: the list a person would have
console.log('install 4.12.0: ' + adb('install', '-g', OLD).trim());
const p1 = pack(); console.log('installed ' + S(p1)); adb('logcat', '-c');
await launch();
if (await until("document.querySelector('#tourDialog[open]')", 8000)) await js("document.querySelector('[data-tour-skip]').click()");
await js("CardsteadNav.show('sets')"); await need("document.querySelector('#setsView .sets-row')", 'the set list', 60000);
setId = await js("fetch('https://cardstead.kcaron.top/data/sets/index.json').then(r=>r.json()).then(d=>d.sets.find(s=>s.name.includes('Prismatic Evolutions')&&s.cards>100).id)");
await openSet(); await press('[data-sc-watch]'); console.log('confirm box answered: ' + await ok());
await need('pokeflipLedger.getData().items.length>100', 'the set in the Watchlist', 60000);
for (const n of [0, 1, 2]) { await js(`document.querySelectorAll('[data-sc-menu]')[${n}].click()`); await sleep(500); await press('[data-sc-act="set"]'); await js("document.querySelector('[data-sc-close]')?.click()"); await sleep(400) }
const byHand = async (lang, q, grade, paid, target) => {
  await js("CardsteadNav.show('mycards')"); await press('#mcAddBtn'); await js(`(()=>{const e=document.querySelector('#mcLang');e.value=${S(lang)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  await type('#mcQuery', q); await press('#mcFind'); await need("document.querySelector('[data-mc-pick]')", 'search results for ' + q, 60000); await press('[data-mc-pick="0"]');
  await need("document.querySelector('#mcAddForm')&&!/\\u2026$/.test(document.querySelector('#mcAddPrice').innerText)", 'the card form', 40000); await sleep(1500);
  await type('#mcGrade', grade); await type('#mcPaid', paid); await type('#mcTarget', target); await sleep(800);
  await js("document.querySelector('#mcAddForm').requestSubmit()"); await sleep(1500);
};
await step('4.12.0 add an English graded card by hand', () => byHand('en', 'Charizard', 'PSA 10', '250', '900'));
await step('4.12.0 add a French card by hand', () => byHand('fr', 'Pikachu', 'raw', '1.25', '3'));
await js("CardsteadNav.show('mycards')"); await sleep(2500); await top(); await sleep(800); shot('01 Watchlist in 4.12.0, before the update');
await sleep(25000); // the daily price check settles
const before = await snap(), foot1 = (await js("document.body.innerText.match(/Cardstead 4\\.\\d+/)?.[0]")); console.log('4.12.0 page says ' + foot1);
const led1 = JSON.parse(before['pokeflip-v1']); console.log(`4.12.0 list: ${led1.items.length} cards, value history ${before['pokeflip-portfolio-v2']}`);
adb('shell', 'input', 'keyevent', 'KEYCODE_HOME'); await sleep(8000); ws.close();

// ---- the update
const up = adb('install', '-r', NEW).trim(), p2 = pack(); console.log('update: ' + up); console.log('installed ' + S(p2));
row('Update over 4.12.0', /Success/.test(up) && p1.code === '41200' && p2.code === '41300' && p1.first === p2.first && p1.updated !== p2.updated, `${p1.name} (${p1.code}) to ${p2.name} (${p2.code}), first installed ${p2.first}, updated ${p2.updated}`);
await launch(); await sleep(4000);

await step('Watchlist keeps every card', async () => {
  const after = await snap(), a = led1, b = JSON.parse(after['pokeflip-v1']);
  const bare = i => { const { market, image, ...o } = i; return S(o) }, m = new Map(b.items.map(i => [i.id, i]));
  const lost = a.items.filter(i => !m.has(i.id)), changed = a.items.filter(i => m.has(i.id) && bare(i) !== bare(m.get(i.id)));
  const other = Object.keys(before).filter(k => !(k in after)), diff = Object.keys(before).filter(k => k in after && before[k] !== after[k]);
  row('Watchlist keeps every card', !lost.length && !changed.length && b.items.length === a.items.length && a.items.length > 100, `${a.items.length} cards before, ${b.items.length} after, ${lost.length} lost, ${changed.length} changed (name, set, printing, grade, quantity, paid, target compared)`);
  row('Cards ticked in a set', before['cardstead-set-completion-v1'] === after['cardstead-set-completion-v1'], `my set ticks the same: ${after['cardstead-set-completion-v1']?.slice(0, 160)}`);
  row('Other saved settings', !other.length, `gone: ${other.join(', ') || 'none'}; different: ${diff.join(', ') || 'none'}`);
  const flat = (o, p = '') => o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => flat(v, p + '.' + k)) : [p + '=' + S(o)], c1 = flat(JSON.parse(before['cardstead-config-v1'] || '{}')), c2 = flat(JSON.parse(after['cardstead-config-v1'] || '{}')); console.log('config before only: ' + c1.filter(x => !c2.includes(x)).join(' ; ').slice(0, 500) + ' | after only: ' + c2.filter(x => !c1.includes(x)).join(' ; ').slice(0, 500));
  await js("CardsteadNav.show('mycards')"); await sleep(2500); const shown = await text('#myCards h2 , #myCards'); console.log('watchlist text: ' + shown.slice(0, 300).replace(/\n/g, ' | '));
  await top(); await sleep(800); shot('02 Watchlist after the update to 4.13.0');
  await js("document.querySelector('[data-mc-id]').scrollIntoView({block:'start'})"); await sleep(900); shot('03 Watchlist cards after the update');
});

for (const lang of ['en', 'fr']) {
  const L = lang === 'en' ? 'English' : 'French', N = lang === 'en' ? 10 : 30; let k = N; const pic = n => shot(`${k++} ${L} ${n}`);
  await step(`${L}: Settings footer`, async () => {
    await js("CardsteadNav.show('settings')"); await sleep(800); await type('#uiLanguage', lang); await sleep(1500);
    const f = await js("document.body.innerText.match(/Cardstead 4\\.\\d+[^\\n]*/)?.[0]"), now = await js('CardsteadI18n.lang()');
    await js('window.scrollTo(0,document.body.scrollHeight)'); await sleep(900); pic('Settings footer');
    row(`${L}: Settings footer`, /^Cardstead 4\.13\b/.test(f) && now === lang, f);
  });
  await step(`${L}: Trade check`, async () => {
    await js("CardsteadNav.show('prices')"); await sleep(1500); await press('[data-page="trade"]'); await need("document.querySelector('#tdFind-give')", 'Trade check');
    if (await js("!!document.querySelector('.td-line')")) { await press('#tdClear') }
    for (const [side, q, name] of [['give', 'Umbreon ex 161/131', 'Umbreon'], ['get', 'Pikachu ex 238/191', 'Pikachu']]) { await type('#tdFind-' + side, q); await need(`[...document.querySelectorAll('#tdFound-${side} [data-td-add]')].some(e=>e.innerText.includes('${name}'))`, q, 60000); await js(`[...document.querySelectorAll('#tdFound-${side} [data-td-add]')].find(e=>e.innerText.includes('${name}')).click()`); await sleep(900) }
    await js("document.querySelector('#tdList-get [data-td-state]').scrollIntoView({block:'center'})"); await type('#tdList-get [data-td-state]', 'PSA 10');
    await need("!/\\u2026/.test(document.querySelector('#tdList-get .td-price').innerText)&&/\\d/.test(document.querySelector('#tdSum-get').innerText)", 'the PSA 10 price', 45000); await sleep(1500);
    const v = await text('#tdResult .td-verdict'), g = await text('#tdSum-give'), r = await text('#tdSum-get'), pr = await text('#tdList-get .td-price'), h = await text('#trade h1'), c = await cut('#trade'), ad = await js("document.body.classList.contains('has-ad')");
    await top(); await sleep(900); pic('Trade check, top'); await js("document.querySelector('#tdList-get').scrollIntoView({block:'center'})"); await sleep(900); pic('Trade check, PSA 10 card');
    const money = x => /\d/.test(x) && !/^\D*0[.,]00\D*$/.test(x);
    row(`${L}: Trade check, PSA 10 and totals`, money(g) && money(r) && /\d/.test(v), `${h}: ${g} against ${r}; "${v}"; PSA 10 line: ${pr}`);
    row(`${L}: Trade check, nothing cut off`, c.side <= 1 && !c.bad.length, `sideways ${c.side}px, cut off: ${c.bad.join('; ') || 'none'}`);
    row(`${L}: Trade check has no ad`, !ad, ad ? 'an ad space is open' : 'no ad space');
    await sleep(6000); ws.close(); adb('shell', 'am', 'force-stop', PKG); await sleep(3000); await launch();
    await js("CardsteadNav.show('prices')"); await sleep(1200); await press('[data-page="trade"]'); await need("document.querySelector('.td-line')", 'the saved trade', 30000); await sleep(3000);
    const lines = await js("document.querySelectorAll('.td-line').length"), v2 = await text('#tdResult .td-verdict'); await top(); await sleep(700); pic('Trade check after closing the app fully');
    row(`${L}: Trade still there after closing the app`, lines === 2, `${lines} cards kept; "${v2}"`);
  });
  await step(`${L}: Back from Trade check`, async () => {
    const at = await js('location.hash'); adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(2500); const to = await js('location.hash+" "+document.querySelector("main > section:not(.hidden)").id'), f = front();
    row(`${L}: Back button from Trade check`, f === PKG && at === '#/trade' && / prices$/.test(to), `from ${at} to ${to}, app in front: ${f}`);
  });
  await step(`${L}: Graded copies`, async () => {
    await js("CardsteadNav.show('prices')"); await sleep(1200); await type('#pricesSearch', 'Umbreon ex 161/131');
    await need("[...document.querySelectorAll('#prices .prod-row')].some(e=>/Umbreon ex/.test(e.innerText)&&/161/.test(e.innerText))", 'Umbreon ex in Prices', 60000); await js("[...document.querySelectorAll('#prices .prod-row')].find(e=>/Umbreon ex/.test(e.innerText)&&/161/.test(e.innerText)).click()");
    await need("document.querySelector('#productGraded [data-gr]')", 'Graded copies', 45000); await sleep(800);
    // A price read in the last 6 hours shows at once, with no button: the French round then looks up PSA 9 as its fresh one.
    if (await js("!!document.querySelector('#productGraded [data-gr=\"PSA 10\"] button')")) await press('#productGraded [data-gr="PSA 10"] button');
    if (lang === 'fr') { await press('#productGraded [data-gr="PSA 9"] button'); await need("/\\d/.test(document.querySelector('#productGraded [data-gr=\"PSA 9\"] .gr-price').innerText)", 'the PSA 9 asking price', 45000); row('French: Graded copies, a fresh PSA 9 lookup', true, (await text('#productGraded [data-gr="PSA 9"]')).replace(/\n/g, ' ')) }
    await need("/\\d/.test(document.querySelector('#productGraded [data-gr=\"PSA 10\"] .gr-price').innerText)", 'the PSA 10 asking price', 45000); await sleep(800);
    const x = (await text('#productGraded [data-gr="PSA 10"]')).replace(/\n/g, ' '), title = await text('#productGraded h3'), c = await cut('#productGraded'); await js("document.querySelector('#productGraded').scrollIntoView({block:'center'})"); await sleep(900); pic('Graded copies');
    row(`${L}: Graded copies, PSA 10`, /\d/.test(x) && /(ask|listing|demand|annonce)/i.test(x + await text('#productGraded .note')) && c.side <= 1, `${title}: ${x}`);
  });
  await step(`${L}: All sets trends`, async () => {
    await js("CardsteadNav.show('prices')"); await sleep(800); await press('[data-page="sets"]'); if (await js("!!document.querySelector('[data-sets-back]')")) await press('[data-sets-back]'); if (await js("!!document.querySelector('#setsSearch')?.value")) await type('#setsSearch', ''); await need("document.querySelectorAll('#setsView .sets-val').length>3", 'All sets', 45000); await sleep(1200);
    const r = await js("(()=>{const a=[...document.querySelectorAll('#setsView .sets-val')].map(e=>e.innerText.replace(/\\n/g,' '));return {n:a.length,t:a.filter(x=>/30 (days|jours)/.test(x)).length,s:a[0]}})()"); await js("document.querySelector('#setsView .sets-list').scrollIntoView({block:'start'});window.scrollBy(0,-160)"); await sleep(900); pic('All sets with trends');
    row(`${L}: All sets, 30 day trend in the list`, r.t > 0 && r.t >= r.n - 2, `${r.t} of ${r.n} sets shown have it, first: ${r.s}`);
    await openSet(); await sleep(1500); const h = (await text('.sets-head')).replace(/\n/g, ' | '); await top(); await sleep(900); pic('Set page with 7 and 30 day trends');
    row(`${L}: Set page, 7 and 30 day trends`, /7 (days|jours)/.test(h) && /30 (days|jours)/.test(h), h);
  });
  await step(`${L}: Share`, async () => {
    await press('#setsView [data-share]'); await sleep(6000); const f = front(), n = screenTexts(), said = n.map(x => x.t).filter(Boolean); pic('Share sheet');
    const url = (said.join(' ').match(/https:\/\/cardstead\.kcaron\.top[^\s"<]*/) || [])[0] || '';
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(2500);
    const want = await js("CardsteadRoutes.shareUrl('#/sets',CardsteadSets.sharePath())"); let page = ''; try { const r = await fetch(want); page = r.status + ' ' + ((await r.text()).match(/<title>([^<]*)/) || [])[1] } catch (e) { page = e.message }
    row(`${L}: Share opens the phone's share sheet`, f !== PKG && /android|intentresolver/.test(f), `in front: ${f}; it shows: ${said.slice(0, 12).join(' | ')}`);
    row(`${L}: The shared link is that set's page`, /^200 /.test(page) && /Prismatic|prismatiques/i.test(page) && (lang === 'fr') === /\/fr\//.test(want) && (!url || want.startsWith(url) || url === want), `${want} (on the sheet: ${url || 'not readable'}) answers ${page}`);
  });
  await step(`${L}: Back from a set`, async () => {
    const at = await js('location.hash'); adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(2500); const to = await js('location.hash'), f = front();
    row(`${L}: Back button from a set`, f === PKG && /^#\/sets\/\d+/.test(at) && to === '#/sets', `from ${at} to ${to}, app in front: ${f}`);
  });
  await step(`${L}: Watchlist and ad`, async () => {
    await js("CardsteadNav.show('mycards')"); await sleep(9000); const n = await js('pokeflipLedger.getData().items.filter(i=>!i.archived).length'), h = await js("[...document.querySelectorAll('#myCards h2')].map(e=>e.innerText).join(' | ')"), ad = await js("document.body.classList.contains('has-ad')"), c = await cut('#mycards'); await top(); await sleep(800); pic('Watchlist');
    row(`${L}: Watchlist page`, n === led1.items.length && c.side <= 1, `${n} cards; ${h}; test ad shown: ${ad}`);
  });
}
const log = adb('logcat', '-d', '-v', 'threadtime'), lines = log.split('\n');
const crash = lines.filter(l => /FATAL EXCEPTION|ClassNotFoundException|NoClassDefFoundError|NoSuchMethodError|ANR in top\.kcaron/.test(l) && (l.includes(PKG) || /AndroidRuntime|Capacitor|ActivityManager/.test(l)));
row('No crash in the phone log', !crash.some(l => /FATAL|NotFound|NoSuch|NoClass/.test(l)), crash.slice(0, 8).join('\n') || 'none');
const errs = lines.filter(l => /Capacitor\/Console.* E |E Capacitor/.test(l)).slice(0, 12); console.log('page errors in the log: ' + (errs.join('\n') || 'none'));
console.log('SUMMARY ' + results.filter(r => r[1] === true).length + ' passed, ' + results.filter(r => r[1] === false).length + ' failed');
process.exit(results.some(r => r[1] === false) ? 1 : 0);
