// The service worker asks the server for the app's files instead of taking the browser's hours-old copy.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'..','sw.js'),'utf8');
const SITE='https://cardstead.kcaron.top/';

function worker({offline=false}={}){
 const on={},asked=[],added=[],saved=new Map();
 class Req{constructor(from,init={}){this.url=new URL(from.url||from,SITE).href;this.method='GET';this.mode=from.mode||'cors';this.cache=init.cache||from.cache||'default'}}
 const cache={addAll:async l=>{added.push(...l)},put:async(r,res)=>{saved.set(r.url,res)},match:async r=>saved.get(r.url)};
 const res=()=>({ok:true,type:'basic',clone(){return this}});
 vm.runInNewContext(src,{URL,Request:Req,Set,Promise,console,
  self:{location:new URL(SITE),registration:{scope:SITE},addEventListener:(k,f)=>{on[k]=f},skipWaiting(){},clients:{claim(){}}},
  caches:{open:async()=>cache,keys:async()=>[],match:async r=>saved.get(r.url)},
  fetch:async r=>{asked.push(r);if(offline)throw new Error('offline');return res()}});
 const run=async(k,e)=>{const waits=[];let out;on[k]({...e,waitUntil:p=>waits.push(p),respondWith:p=>{out=p}});const r=await out;await Promise.all(waits);return r};
 return {run,asked,added,saved,Req};
}
const get=(w,p,mode='no-cors')=>{const r=new w.Req(p);r.mode=mode;return r};

test('scripts and styles are checked with the server on every visit',async()=>{
 const w=worker();
 for(const p of ['nav.js','studio-theme.css'])await w.run('fetch',{request:get(w,p)});
 assert.deepEqual(w.asked.map(r=>r.cache),['no-cache','no-cache']);
});
test('a page request goes through as it came',async()=>{
 const w=worker(),r=get(w,'./','navigate');await w.run('fetch',{request:r});
 assert.equal(w.asked[0],r);
});
test('the offline copy is made from fresh files',async()=>{
 const w=worker();await w.run('install',{});
 assert.ok(w.added.length>40);assert.ok(w.added.every(r=>r.cache==='no-cache'));
});
test('offline, the saved copy is still used',async()=>{
 const w=worker({offline:true}),kept={kept:true};w.saved.set(SITE+'nav.js',kept);
 assert.equal(await w.run('fetch',{request:get(w,'nav.js')}),kept);
});
test('other files and other sites are left to the browser',async()=>{
 const w=worker();
 await w.run('fetch',{request:get(w,'sets/delta-reign/')});await w.run('fetch',{request:get(w,'https://api.tcgdex.net/v2/en/cards')});
 assert.equal(w.asked.length,0);
});
