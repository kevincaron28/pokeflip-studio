// The Android app reads today's price snapshots from the website and keeps the packaged copy as the fallback (4.10.1).
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
const root=path.join(__dirname,'..');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const PACK=read('pack-ev-data.js'),HIST=read('price-history.js');
const L=require('../live-snapshot.js');

test('parses the generated snapshot files as data, exactly as the packaged copies load',()=>{
 assert.deepEqual(L.parse(PACK,'CardsteadPackData'),JSON.parse(JSON.stringify(require('../pack-ev-data.js'))));
 assert.deepEqual(L.parse(HIST,'CardsteadPriceHistory'),JSON.parse(JSON.stringify(require('../price-history.js'))));
 assert.ok(L.validPack(L.parse(PACK,'CardsteadPackData')));assert.ok(L.validHistory(L.parse(HIST,'CardsteadPriceHistory')));
});
test('anything but a plain generated snapshot is refused, so no website code ever runs in the app',()=>{
 const inject=PACK.replace(';if(typeof module',';fetch("https://evil.example");if(typeof module');
 assert.equal(L.parse(inject,'CardsteadPackData'),null,'code after the object');
 assert.equal(L.parse('alert(1);'+PACK,'CardsteadPackData'),null,'code before the wrapper');
 assert.equal(L.parse(PACK+'alert(1)','CardsteadPackData'),null,'code after the wrapper');
 assert.equal(L.parse(PACK,'CardsteadPriceHistory'),null,'wrong file');
 assert.equal(L.parse('<!doctype html><html>Not found</html>','CardsteadPackData'),null,'an error page');
 assert.equal(L.parse(PACK.replace('{"generated"','[{"generated"'),'CardsteadPackData'),null,'not JSON');
 assert.equal(L.validPack({prices:{asOf:'x'},fx:{usdToCad:0},sets:[{}]}),false,'no usable CA$ rate');
 assert.equal(L.validHistory({dates:[],series:{}}),false,'empty history');
});

function app({native=true,fetchImpl}={}){
 const scripts=[];const calls=[];const logs=[];
 const doc={createElement:()=>({}),head:{appendChild:s=>{scripts.push(s.src);setTimeout(()=>{vm.runInContext(read(s.src.replace('./','')),ctx);s.onload()},0)}},getElementById:()=>null,readyState:'loading',addEventListener(){},documentElement:{lang:'en'}};
 const ctx=vm.createContext({Date,URL,Number,Math,Intl,JSON,Promise,setTimeout,clearTimeout,AbortController,document:doc,
  console:{info:m=>logs.push(m),log(){},warn(){},error(){}},
  PokeFlipNative:native?{isNative:true}:undefined,
  fetch:async(u,o)=>{calls.push([u,o]);return fetchImpl(u,o)}});
 ctx.window=ctx;ctx.addEventListener=()=>{};ctx.dispatchEvent=()=>{};
 for(const f of ['live-snapshot.js','price-chart.js','pack-ev-rates.js','pack-ev.js'])vm.runInContext(read(f),ctx);
 return {ctx,scripts,calls,logs};
}
const ok=text=>({ok:true,text:async()=>text});
const fresh=PACK.replace(/"asOf":"[^"]+"/,'"asOf":"2027-01-05T20:00:00+0000"');
const freshHist=HIST.replace('"dates":["','"dates":["2027-01-04","');

test('in the app, pack values and the CA$ rate come from the website copy when it answers',async()=>{
 const a=app({fetchImpl:async()=>ok(fresh)});
 const d=await a.ctx.CardsteadPackEv.loadData();
 assert.equal(d.prices.asOf,'2027-01-05T20:00:00+0000');
 assert.equal(a.calls[0][0],'https://cardstead.kcaron.top/pack-ev-data.js');
 assert.equal(a.calls[0][1].cache,'no-cache');
 assert.deepEqual(a.scripts,[],'packaged copy not loaded');
 assert.match(a.logs.join('\n'),/pack prices: website copy 2027-01-05/);
 assert.equal(await a.ctx.CardsteadPackEv.loadData(),d,'loaded once');assert.equal(a.calls.length,1);
});
test('in the app, the price graphs come from the website copy when it answers',async()=>{
 const a=app({fetchImpl:async u=>ok(u.endsWith('price-history.js')?freshHist:fresh)});
 const h=await a.ctx.CardsteadChart.load();
 assert.equal(h.dates[0],'2027-01-04');assert.deepEqual(a.scripts,[]);
});
for(const [why,impl] of [['offline',async()=>{throw TypeError('Failed to fetch')}],['HTTP 503',async()=>({ok:false,status:503,text:async()=>''})],['a page that is not a snapshot',async()=>ok('<html>maintenance</html>')]]){
 test('in the app, '+why+' falls back to the packaged copy',async()=>{
  const a=app({fetchImpl:impl});
  const d=await a.ctx.CardsteadPackEv.loadData();
  assert.equal(d.prices.asOf,require('../pack-ev-data.js').prices.asOf);
  assert.deepEqual(a.scripts,['./pack-ev-data.js']);
  const h=await a.ctx.CardsteadChart.load();
  assert.ok(h&&h.dates.length);assert.deepEqual(a.scripts,['./pack-ev-data.js','./price-history.js']);
  assert.match(a.logs.join('\n'),/pack prices: packaged copy/);
 });
}
test('a website that never answers gives up after the timeout and uses the packaged copy',async()=>{
 const a=app({fetchImpl:(u,o)=>new Promise((_,rej)=>o.signal.addEventListener('abort',()=>rej(Error('aborted'))))});
 assert.ok(L.TIMEOUT_MS<=8000,'short enough for a phone on a bad connection');
 const t=Date.now();const d=await a.ctx.CardsteadPackEv.loadData();
 assert.ok(Date.now()-t>=L.TIMEOUT_MS-50);assert.deepEqual(a.scripts,['./pack-ev-data.js']);assert.ok(d.fx.usdToCad>0);
});
test('on the website nothing changes: no network read, the same-origin files load as before',async()=>{
 const a=app({native:false,fetchImpl:async()=>{throw Error('should not fetch')}});
 await a.ctx.CardsteadPackEv.loadData();await a.ctx.CardsteadChart.load();
 assert.equal(a.calls.length,0);assert.deepEqual(a.scripts,['./pack-ev-data.js','./price-history.js']);
});
test('the app bundle and the page load live-snapshot.js before the loaders that use it',()=>{
 const html=read('index.html');
 assert.ok(html.indexOf('./live-snapshot.js')>0&&html.indexOf('./live-snapshot.js')<html.indexOf('./price-chart.js'));
 assert.match(read('sw.js'),/'\.\/live-snapshot\.js'/,'in the shell list the Android build copies');
});
