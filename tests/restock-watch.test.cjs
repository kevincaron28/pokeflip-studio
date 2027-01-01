const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const dir=path.join(__dirname,'..'),html=fs.readFileSync(path.join(dir,'index.html'),'utf8'),app=fs.readFileSync(path.join(dir,'app.js'),'utf8'),sw=fs.readFileSync(path.join(dir,'sw.js'),'utf8'),ctx={URL,Date,Number,Intl,Math};
vm.runInNewContext(fs.readFileSync(path.join(dir,'restock-watch.js'),'utf8'),ctx);const R=ctx.PokeFlipRestock;
const w={id:'w1',product:'Exact ETB edition',format:'etb',language:'fr',region:'Montérégie',ceiling:65,enabled:true};
const o={id:'o1',watchId:'w1',status:'in',price:50,store:'Example',source:'manual',checkedAt:new Date(Date.now()-5000).toISOString(),url:'https://www.walmart.ca'};
test('restock tab is packaged and service worker caches module',()=>{assert.ok(html.includes('data-tab="restock"'));assert.ok(html.includes('id="restockWatchForm"'));assert.ok(html.includes('restock-watch.js'));assert.ok(sw.includes('restock-watch.js'))});
test('watchlist and observations are included in backup and validation before restore',()=>{assert.ok(app.includes('restockWatch:window.PokeFlipRestock'));assert.ok(app.includes('validateBackup(data.restockWatch)'));assert.ok(app.includes('setData(data.restockWatch||'))});
test('only reported in-stock at or below ceiling qualifies',()=>{assert.equal(R.qualifying(o,w),true);assert.equal(R.qualifying({...o,price:66},w),false);assert.equal(R.qualifying({...o,status:'unknown'},w),false);assert.equal(R.qualifying(o,{...w,enabled:false}),false)});
test('only a new qualifying observation triggers an in-app alert',()=>{assert.equal(R.transition({...o,status:'out'},o,w),true);assert.equal(R.transition(o,o,w),false);assert.equal(R.transition(null,o,w),true)});
test('invalid or untrusted values are rejected',()=>{assert.throws(()=>R.validateWatch({...w,ceiling:-1}));assert.throws(()=>R.validateObservation({...o,url:'javascript:alert(1)'}));assert.throws(()=>R.validateBackup({watches:[w],observations:[{...o,watchId:'missing'}]}))});
test('local directories and independent alert providers are distinguished',()=>{assert.ok(R.SOURCES.some(s=>s.region.includes('Saint-Jean')&&s.kind==='local'));assert.ok(R.SOURCES.some(s=>s.kind==='alerts'));assert.ok(R.SOURCES.every(s=>s.url.startsWith('https://')))});
test('a watched product already on the shelf alerts when its price drops, once per real drop',()=>{
 const w60={ceiling:60},see=(before,price,available=true)=>R.listingAlert(before,{available,price},w60);
 assert.equal(see(undefined,55).alert,'stock');assert.equal(see({in:false},55).alert,'stock');
 const high=see(undefined,70);assert.equal(high.alert,null,'above the max price: nothing yet');
 const drop=see(high.save,58);assert.equal(drop.alert,'drop');assert.equal(drop.was,70);
 assert.equal(see(drop.save,58).alert,null,'same price: told once');
 assert.equal(see(drop.save,57).alert,null,'a small step says nothing');
 assert.equal(see(see(drop.save,57).save,55).alert,'drop','small steps add up to 5%');
 assert.equal(see(drop.save,65).alert,null);assert.equal(see(see(drop.save,65).save,59).alert,'drop','back under the max price');
 assert.equal(see(drop.save,58,false).save.in,false);
});
test('listings saved by an older version stay quiet until the price moves, and bad prices never alert',()=>{
 const w60={ceiling:60},first=R.listingAlert(true,{available:true,price:50},w60);
 assert.equal(first.alert,null);assert.equal(R.listingAlert(first.save,{available:true,price:45},w60).alert,'drop');
 assert.equal(R.listingAlert({in:true,price:70},{available:true,price:0},w60).alert,null);assert.equal(R.listingAlert({in:true,price:70},{available:true},w60).save.price,70);
});
