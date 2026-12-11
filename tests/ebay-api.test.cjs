const {test,beforeEach}=require('node:test');const assert=require('node:assert/strict');
const handler=require('../api/ebay-search.js');const T=handler._test;
function call(url,{origin,env={},method='GET',ip='1.1.1.1'}={}){
 const saved={id:process.env.EBAY_CLIENT_ID,secret:process.env.EBAY_CLIENT_SECRET};
 if('EBAY_CLIENT_ID' in env)process.env.EBAY_CLIENT_ID=env.EBAY_CLIENT_ID;else delete process.env.EBAY_CLIENT_ID;
 if('EBAY_CLIENT_SECRET' in env)process.env.EBAY_CLIENT_SECRET=env.EBAY_CLIENT_SECRET;else delete process.env.EBAY_CLIENT_SECRET;
 const res={headers:{},statusCode:200,body:'',setHeader(k,v){this.headers[k.toLowerCase()]=v},end(b=''){this.body=b}};
 return Promise.resolve(handler({method,url,headers:{origin,'x-forwarded-for':ip}},res)).then(()=>{
  if(saved.id===undefined)delete process.env.EBAY_CLIENT_ID;else process.env.EBAY_CLIENT_ID=saved.id;
  if(saved.secret===undefined)delete process.env.EBAY_CLIENT_SECRET;else process.env.EBAY_CLIENT_SECRET=saved.secret;
  return {...res,json:res.body?JSON.parse(res.body):null}});
}
beforeEach(()=>T.reset());

test('without keys it says so and never calls eBay',async()=>{
 const r=await call('/api/ebay-search?q=umbreon');assert.equal(r.statusCode,503);assert.equal(r.json.configured,false);assert.match(r.json.message,/EBAY_CLIENT_ID/);
});
test('CORS only for the app\'s own origins',async()=>{
 assert.equal((await call('/api/ebay-search?q=x',{origin:'https://localhost'})).headers['access-control-allow-origin'],'https://localhost');
 assert.equal((await call('/api/ebay-search?q=x',{origin:'https://evil.example'})).headers['access-control-allow-origin'],undefined);
});
test('query validation and status check',async()=>{
 const env={EBAY_CLIENT_ID:'id',EBAY_CLIENT_SECRET:'secret'};
 assert.equal((await call('/api/ebay-search?q=ab',{env})).statusCode,400);
 assert.equal((await call('/api/ebay-search?q='+'a'.repeat(121),{env})).statusCode,400);
 assert.deepEqual((await call('/api/ebay-search?status=1',{env})).json,{configured:true});
});
test('Browse API call: client-credentials token reused, ebay.ca marketplace, Canada delivery, results slimmed and cached',async()=>{
 const calls=[];const fetchImpl=async(url,opts)=>{calls.push({url,opts});
  if(url.includes('oauth2'))return {ok:true,status:200,json:async()=>({access_token:'tok',expires_in:7200})};
  return {ok:true,status:200,json:async()=>({total:2,itemSummaries:[
   {itemId:'v1|1|0',title:'Umbreon VMAX 215/203',price:{value:'1200.00',currency:'CAD'},shippingOptions:[{shippingCost:{value:'15.00',currency:'CAD'}}],itemWebUrl:'https://www.ebay.ca/itm/1',image:{imageUrl:'https://i.ebayimg.com/x.jpg'},seller:{username:'s',feedbackPercentage:'99.5'},itemLocation:{country:'CA'},condition:'Ungraded'},
   {itemId:'v1|2|0',title:'x',price:{value:'5',currency:'USD'},itemWebUrl:'javascript:alert(1)',image:{imageUrl:'http://evil/x.png'}}]})};
 };
 const env={EBAY_CLIENT_ID:'id',EBAY_CLIENT_SECRET:'secret'};
 const a=await T.search('umbreon vmax 215/203',{env,fetchImpl,now:1e12});
 await T.search('umbreon vmax 215/203',{env,fetchImpl,now:1e12+1000});
 await T.search('charizard 4/102',{env,fetchImpl,now:1e12+2000});
 assert.equal(calls.filter(c=>c.url.includes('oauth2')).length,1,'token reused');
 assert.equal(calls.filter(c=>c.url.includes('item_summary')).length,2,'same query served from cache');
 const s=calls.find(c=>c.url.includes('item_summary'));
 assert.equal(s.opts.headers['X-EBAY-C-MARKETPLACE-ID'],'EBAY_CA');assert.match(s.url,/deliveryCountry%3ACA/);assert.match(s.url,/category_ids=183454/);
 assert.equal(calls[0].opts.headers.Authorization,'Basic '+Buffer.from('id:secret').toString('base64'));
 assert.deepEqual([a.items[0].price,a.items[0].shipping,a.items[0].feedback],[1200,15,99.5]);
 assert.equal(a.items[1].url,null);assert.equal(a.items[1].image,null);
});
test('rate limit per IP',()=>{for(let i=0;i<60;i++)assert.equal(T.limited('9.9.9.9',1000+i),false);assert.equal(T.limited('9.9.9.9',1100),true)});
// Daily cap (audit 5 December 2026): eBay allows 5,000 Browse calls a day for the whole app.
const core=require('../api/_ebay-core.js');
function ebayFake(){const calls=[];return {calls,fetchImpl:async(url)=>{calls.push(url);
 if(url.includes('oauth2'))return {ok:true,status:200,json:async()=>({access_token:'tok',expires_in:7200})};
 return {ok:true,status:200,json:async()=>({total:0,itemSummaries:[]})}}}}
test('daily cap: default 4,000, configurable with EBAY_DAILY_CAP; bad values fall back to the default',()=>{
 assert.equal(core.DAILY_CAP,4000);assert.equal(core.dailyCap({}),4000);assert.equal(core.dailyCap({EBAY_DAILY_CAP:'250'}),250);
 assert.equal(core.dailyCap({EBAY_DAILY_CAP:'0'}),0);for(const v of ['-1','abc','1e3',''])assert.equal(core.dailyCap({EBAY_DAILY_CAP:v}),4000,v);
});
test('daily cap: stops calling eBay once reached, answers 503 capped, logs once, starts again the next UTC day',async()=>{
 const f=ebayFake();const logs=[];const env={EBAY_CLIENT_ID:'id',EBAY_CLIENT_SECRET:'secret',EBAY_DAILY_CAP:'2'};
 const t=Date.parse('2026-12-05T10:00:00Z');const log=m=>logs.push(m);
 await core.search('umbreon one',{env,fetchImpl:f.fetchImpl,now:t,log});
 await core.search('umbreon one',{env,fetchImpl:f.fetchImpl,now:t+1000,log});// cache hit: free
 await core.search('umbreon two',{env,fetchImpl:f.fetchImpl,now:t+2000,log});
 for(const q of ['umbreon three','umbreon four'])await assert.rejects(core.search(q,{env,fetchImpl:f.fetchImpl,now:t+3000,log}),e=>e.status===503&&e.capped===true);
 assert.equal(f.calls.filter(u=>u.includes('item_summary')).length,2,'no eBay search after the cap');
 assert.equal(logs.length,1,'logged once');assert.match(logs[0],/daily cap reached: 2 of 2 calls on 2026-12-05/);
 await core.search('umbreon three',{env,fetchImpl:f.fetchImpl,now:Date.parse('2026-12-06T00:00:01Z'),log});
 assert.equal(f.calls.filter(u=>u.includes('item_summary')).length,3,'new UTC day, new count');
 const r=await core.handle({url:'/api/ebay-search?q=umbreon+five',env:{...env,EBAY_DAILY_CAP:'0'},fetchImpl:f.fetchImpl,now:Date.parse('2026-12-06T01:00:00Z')});
 assert.equal(r.status,503);assert.deepEqual(JSON.parse(r.body),{error:'Daily eBay search limit reached; try again tomorrow.',capped:true});assert.equal(r.headers['Cache-Control'],'no-store');
});
test('daily cap: shared through a KV namespace bound as EBAY_USAGE',async()=>{
 const store=new Map();const kv={get:async k=>store.has(k)?store.get(k):null,put:async(k,v,o)=>{assert.equal(o.expirationTtl,172800);store.set(k,v)}};
 const f=ebayFake();const env={EBAY_CLIENT_ID:'id',EBAY_CLIENT_SECRET:'secret',EBAY_DAILY_CAP:'3',EBAY_USAGE:kv};const t=Date.parse('2026-12-05T10:00:00Z');
 await core.search('pikachu one',{env,fetchImpl:f.fetchImpl,now:t,log:()=>{}});assert.equal(store.get('ebay-calls:2026-12-05'),'1');
 store.set('ebay-calls:2026-12-05','3');// other instances used the rest
 await assert.rejects(core.search('pikachu two',{env,fetchImpl:f.fetchImpl,now:t,log:()=>{}}),e=>e.capped===true);
 assert.equal(f.calls.filter(u=>u.includes('item_summary')).length,1);
});
// eBay Partner Network (11 December 2026): with EBAY_CAMPAIGN_ID eBay is asked for affiliate links and its own
// itemAffiliateWebUrl is used; without it, the plain link and no affiliate context.
test('EPN: campaign id asks eBay for affiliate links and uses them; bad or missing id changes nothing',async()=>{
 assert.equal(core.campaign({EBAY_CAMPAIGN_ID:'5339012345'}),'5339012345');
 for(const v of [undefined,'','123','53390123456','abc1234567'])assert.equal(core.campaign({EBAY_CAMPAIGN_ID:v}),null,String(v));
 const seen=[];const fetchImpl=async(url,opts)=>{if(url.includes('oauth2'))return {ok:true,status:200,json:async()=>({access_token:'tok',expires_in:7200})};
  seen.push(opts.headers['X-EBAY-C-ENDUSERCTX']);
  return {ok:true,status:200,json:async()=>({itemSummaries:[{itemId:'1',title:'t',price:{value:'1',currency:'CAD'},itemWebUrl:'https://www.ebay.ca/itm/1',itemAffiliateWebUrl:'https://www.ebay.ca/itm/1?mkcid=1&campid=5339012345'},
   {itemId:'2',title:'t',price:{value:'1',currency:'CAD'},itemWebUrl:'https://www.ebay.ca/itm/2',itemAffiliateWebUrl:'https://evil.example/2'}]})}};
 const on=await core.search('umbreon epn on',{env:{EBAY_CLIENT_ID:'id',EBAY_CLIENT_SECRET:'s',EBAY_CAMPAIGN_ID:'5339012345'},fetchImpl,now:2e12});
 assert.match(seen[0],/affiliateCampaignId=5339012345,affiliateReferenceId=cardstead/);assert.match(seen[0],/^contextualLocation=country%3DCA/);
 assert.equal(on.items[0].url,'https://www.ebay.ca/itm/1?mkcid=1&campid=5339012345');assert.equal(on.items[1].url,'https://www.ebay.ca/itm/2','a non-eBay affiliate URL is never used');
 await core.search('umbreon epn off',{env:{EBAY_CLIENT_ID:'id',EBAY_CLIENT_SECRET:'s'},fetchImpl,now:2e12});
 assert.equal(seen[1],'contextualLocation=country%3DCA');
});
