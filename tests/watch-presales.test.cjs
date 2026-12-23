const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const dir=path.join(__dirname,'..'),ctx={URL,Date,Number,Intl,Math,JSON};ctx.window=ctx;
vm.runInNewContext(fs.readFileSync(path.join(dir,'canada-retailers.js'),'utf8'),ctx);
vm.runInNewContext(fs.readFileSync(path.join(dir,'restock-watch.js'),'utf8'),ctx);
const W=ctx.PokeFlipRestock,R=ctx.PokeFlipRetailers;
const cal={items:[
 {date:'2027-02-05',set:'Flowing Fists',name:'Flowing Fists Elite Trainer Box',kind:'etb',productId:735050},
 {date:'2027-02-06',set:'Flowing Fists',name:'Flowing Fists Booster Pack',kind:'pack',productId:735046},
 {date:'2027-01-29',set:'Miscellaneous Cards & Products',name:'Pokemon Day 2027 Collection',kind:'collection',productId:736404}]};
const official={releases:[{set:'Flowing Fists',date:'2027-02-06',status:'announced'}]};
const w=(product,extra={})=>({id:'w',product,format:'any',language:'en',region:'',ceiling:80,enabled:true,...extra});

test('a watch for a product that is not out yet finds its release date (the official one first)',()=>{
 assert.deepEqual({...W.releaseOf(w('Flowing Fists Elite Trainer Box'),cal,official,R)},{set:'Flowing Fists',date:'2027-02-06'});
 assert.deepEqual({...W.releaseOf(w('Mega Evolution Flowing Fists ETB'),cal,official,R)},{set:'Flowing Fists',date:'2027-02-06'},'a typed name works, era name or not');
 assert.deepEqual({...W.releaseOf(w('Pokémon Day 2027 Collection'),cal,official,R)},{set:'Miscellaneous Cards & Products',date:'2027-01-29'},'a product without a set matches by its name');
 assert.equal(W.releaseOf(w('Flowing Fists ETB'),cal,null,R).date,'2027-02-05','without an official date, the earliest presale date');
 assert.equal(W.releaseOf(w('Delta Reign Elite Trainer Box'),cal,official,R),null,'a released set is not a presale');
 assert.equal(W.releaseOf(w('Elite Trainer Box'),cal,official,R),null,'no set named');
 assert.equal(W.releaseOf(w('Flowing Fists ETB'),null,null,R),null,'no calendar, no presale');
});
test('a presale lasts until 14 days after the release date',()=>{
 const x=w('Flowing Fists ETB');
 assert.equal(W.presaleOf(x,cal,official,R,'2026-12-23').daysLeft,45);
 assert.equal(W.presaleOf(x,cal,official,R,'2027-02-06').daysLeft,0);
 assert.equal(W.presaleOf(x,cal,official,R,'2027-02-20').daysLeft,-14);
 assert.equal(W.presaleOf(x,cal,official,R,'2027-02-21'),null);
});
test('preorder titles are told apart from stock, in English and French',()=>{
 for(const t of ['PRE-ORDER Flowing Fists ETB','Flowing Fists Booster Box (Preorder)','Précommande - Coffret Dresseur d’élite','Flowing Fists ETB - Pre-Sale Feb 6','Prévente Poings Fluides'])assert.equal(W.isPreorder(t),true,t);
 for(const t of ['Flowing Fists Elite Trainer Box','Preordained Deck Box','Ordered list of sets'])assert.equal(W.isPreorder(t),false,t);
});
test('the first preorder and the first stock each alert once, and nothing after the first stock',()=>{
 const p={date:'2027-02-06'};
 assert.equal(W.firstKind(p,{},{title:'PRE-ORDER Flowing Fists ETB',available:true}),'preorder');
 assert.equal(W.firstKind(p,{preorder:{}},{title:'Pre-order Flowing Fists ETB',available:true}),null,'a second preorder: no alert');
 assert.equal(W.firstKind(p,{preorder:{}},{title:'Flowing Fists ETB',available:true}),'stock','real stock after a preorder still alerts');
 assert.equal(W.firstKind(p,{},{title:'Flowing Fists ETB',available:true}),'stock');
 assert.equal(W.firstKind(p,{stock:{}},{title:'Flowing Fists ETB',available:true}),null);
 assert.equal(W.firstKind(p,{},{title:'Flowing Fists ETB',available:false}),null,'sold out is not a sighting');
 assert.equal(W.firstKind(null,{},{title:'Flowing Fists ETB',available:true}),null,'not a presale watch');
});
test('a watch gets the shop checker product keys so the restock feed can be matched',()=>{
 assert.deepEqual([...W.feedKeys(w('Flowing Fists Elite Trainer Box',{format:'etb'}),R)],['flowing-fists|etb|EN']);
 assert.deepEqual([...W.feedKeys(w('Flowing Fists Booster Box',{language:'any'}),R)],['flowing-fists|box|EN','flowing-fists|box|FR']);
 assert.deepEqual([...W.feedKeys(w('Flowing Fists Pokemon Center Elite Trainer Box'),R)],['flowing-fists|etb-pc|EN']);
 assert.deepEqual([...W.feedKeys(w('Pokemon Day 2027 Collection'),R)],[],'collections have one key per product');
 assert.deepEqual([...W.feedKeys(w('Flowing Fists Mini Tin',{format:'tin'}),R)],[]);
});
test('the feed keys are the ones the server checker writes',async()=>{
 const M=await import(path.join(dir,'supabase/functions/_shared/shop-checker.mjs'));
 const index=M.catalogueIndex({sets:[],extraSets:['Flowing Fists'],fx:{usdToCad:1.4}});
 const products=[{title:'Pokemon TCG: Mega Evolution - Flowing Fists Elite Trainer Box',handle:'ff-etb',variants:[{price:'79.99',available:true}]}];
 const {changes}=M.diffShop({shop:{host:'shop.example.ca'},products,before:new Map(),index,now:Date.parse('2027-02-06T12:00:00Z')});
 assert.equal(changes[0].productKey,W.feedKeys(w('Flowing Fists ETB',{format:'etb'}),R)[0]);
});
