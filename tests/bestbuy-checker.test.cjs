// Best Buy Canada stock check (owner decision 11 Dec 2026): only Best Buy's own stock (seller bbyca), politely.
const {test}=require('node:test');const assert=require('node:assert/strict');
const load=()=>import('../supabase/functions/_shared/bestbuy-checker.mjs');
const catalogue={asOf:'2026-12-10',fx:{usdToCad:1.43},extraSets:[],sets:[{name:'Pitch Black',slug:'pitch-black',asOf:'2026-12-10',products:[{kind:'etb',id:1,marketCad:120,image:'https://tcgplayer-cdn.tcgplayer.com/product/1_200w.jpg'}]}]};
function fakeStore(){const s={states:new Map(),stock:new Map(),events:[]};return {s,
 shopStates:async()=>[...s.states.values()],saveShopState:async r=>{s.states.set(r.host,{...(s.states.get(r.host)||{}),...r})},
 shopStock:async h=>[...s.stock.values()].filter(r=>r.store_key===h),saveShopStock:async rows=>{for(const r of rows)s.stock.set(r.store_key+'|'+r.product_key+'|'+r.handle,r)},
 insertEvent:async e=>{if(!s.events.some(x=>x.event_key===e.event_key))s.events.push(e)}}}
const listed=[{sku:'19975149',name:'Pokémon TCG: Mega Evolution—Pitch Black Elite Trainer Box',regularPrice:149.99,salePrice:114.99,isMarketplace:true},
 {sku:'20152148',name:'Pokemon 50 Card Lot Rares Holos',regularPrice:40},{sku:'bad',name:'Pitch Black Elite Trainer Box'}];
function fake({seller=()=>'bbyca',ship=()=>'SoldOutOnline',status=200}={}){const calls=[];return {calls,fetch:async(url,opts)=>{calls.push([url,opts.headers]);
 if(status!==200)return {ok:false,status,json:async()=>({})};
 if(url.includes('query='))return {ok:true,status:200,json:async()=>({products:[{sku:'19975149',isMarketplace:false,salePrice:69.99,regularPrice:69.99}]})};
 if(url.includes('/api/v2/json/search'))return {ok:true,status:200,json:async()=>({totalPages:1,products:listed})};
 const skus=decodeURIComponent(url.split('skus=')[1]).split('|');
 return {ok:true,status:200,json:async()=>({availabilities:skus.map(sku=>({sku,sellerId:seller(),shipping:{status:ship(),quantityRemaining:5},pickup:{status:'OnlineOnly',purchasable:false}}))})}}}}
const sleep=async()=>{};
test('only sealed products of a known set are followed; only Best Buy\'s own offer counts as in stock',async()=>{
 const B=await load();const {catalogueIndex}=await import('../supabase/functions/_shared/shop-checker.mjs');
 const f=B.followed(listed,catalogueIndex(catalogue));
 assert.deepEqual(f.map(p=>[p.sku,p.productKey,p.price,p.marketCad]),[['19975149','pitch-black|etb|EN',null,120]]);
 assert.equal(B.ownStock({sellerId:'bbyca',shipping:{status:'InStockOnlineOnly'}}),true);
 assert.equal(B.ownStock({sellerId:'52827888',shipping:{status:'InStockOnlineOnly'}}),false,'marketplace resellers never count');
 assert.equal(B.ownStock({sellerId:'bbyca',shipping:{status:'SoldOutOnline'},pickup:{status:'OnlineOnly',purchasable:false}}),false);
 assert.equal(B.followed([{...listed[0],isMarketplace:false}],catalogueIndex(catalogue))[0].price,114.99,'Best Buy\'s own price kept');
 assert.match(B.stockUrl(['1','2']),/skus=1%7C2$/);
});
test('first read is quiet; a confirmed Best Buy restock becomes one chain drop event; sold out is reported too',async()=>{
 const B=await load();const store=fakeStore();let inStock=false,t=Date.parse('2026-12-11T13:00:00Z');
 const f=fake({ship:()=>inStock?'InStockOnlineOnly':'SoldOutOnline'});
 let r=await B.runBestBuy({store,fetch:f.fetch,now:()=>t,catalogue,sleep});
 assert.equal(r.followed,1);assert.ok(!f.calls.some(c=>c[0].includes('availability')),'the listing pass reads no stock');
 t+=180000;r=await B.runBestBuy({store,fetch:f.fetch,now:()=>t,catalogue,sleep,list:r.list,listedAt:r.listedAt});
 assert.equal(store.s.events.length,0,'first stock read records stock, no alert');
 assert.match(f.calls[0][1]['user-agent'],/^Cardstead-stock-check\/1\.0/);
 inStock=true;t+=180000;r=await B.runBestBuy({store,fetch:f.fetch,now:()=>t,catalogue,sleep,list:r.list,listedAt:r.listedAt});
 assert.equal(f.calls.filter(c=>c[0].includes('categoryid=')).length,1,'category listing reused for 6 hours');
 assert.equal(store.s.events.length,1);const e=store.s.events[0];
 assert.equal(e.store_key,'bestbuy.ca');assert.equal(e.chain_key,'bestbuy-ebgames');assert.equal(e.region,null);assert.equal(e.seller,'store');
 assert.equal(e.product_key,'pitch-black|etb|EN');assert.equal(e.product_name,'Pitch Black Elite Trainer Box');assert.equal(e.price_cad,69.99,'Best Buy\'s own price, read at the alert');assert.equal(e.in_stock,true);
 assert.equal(e.url,'https://www.bestbuy.ca/en-ca/product/19975149');assert.equal(e.confidence,'medium');assert.equal(e.source,'shop_check');
 assert.ok(f.calls.filter(c=>c[0].includes('availability')).length>=3,'the in-stock change was read a second time');
 t+=180000;await B.runBestBuy({store,fetch:f.fetch,now:()=>t,catalogue,sleep,list:r.list,listedAt:r.listedAt});
 assert.equal(store.s.events.length,1,'no repeat while still in stock');
 inStock=false;t+=180000;await B.runBestBuy({store,fetch:f.fetch,now:()=>t,catalogue,sleep,list:r.list,listedAt:r.listedAt});
 assert.equal(store.s.events.length,2);assert.equal(store.s.events[1].in_stock,false);
});
test('a marketplace seller in stock is never an alert; an unconfirmed restock is looked at again',async()=>{
 const B=await load();const store=fakeStore();let t=Date.parse('2026-12-11T13:00:00Z');
 let f=fake({seller:()=>'52827888',ship:()=>'InStockOnlineOnly'});
 let r=await B.runBestBuy({store,fetch:f.fetch,now:()=>t,catalogue,sleep});t+=180000;
 await B.runBestBuy({store,fetch:f.fetch,now:()=>t,catalogue,sleep,list:r.list,listedAt:r.listedAt});t+=180000;
 await B.runBestBuy({store,fetch:f.fetch,now:()=>t,catalogue,sleep,list:r.list,listedAt:r.listedAt});
 assert.equal(store.s.events.length,0);
 let n=0;f=fake({ship:()=>(n++%2===0?'InStockOnlineOnly':'SoldOutOnline')});t+=180000;
 await B.runBestBuy({store,fetch:f.fetch,now:()=>t,catalogue,sleep,list:r.list,listedAt:r.listedAt});
 assert.equal(store.s.events.length,0,'second read said sold out: no alert');
 assert.equal([...store.s.stock.values()][0].in_stock,false,'kept as sold out, so the next pass looks again');
});
test('a refusal backs off and nothing is read until it ends',async()=>{
 const B=await load();const store=fakeStore();let t=Date.parse('2026-12-11T13:00:00Z');
 const f=fake({status:429});const r=await B.runBestBuy({store,fetch:f.fetch,now:()=>t,catalogue,sleep});
 assert.equal(r.refused,1);assert.equal(store.s.states.get('bestbuy.ca').backoff_until,new Date(t+30*60000).toISOString());
 t+=10*60000;const n=f.calls.length;await B.runBestBuy({store,fetch:f.fetch,now:()=>t,catalogue,sleep});assert.equal(f.calls.length,n);
});
