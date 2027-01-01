/* PokéFlip Restock Watch: user-managed watchlist, sourced observations, on-page alerts.
   Automatic checks exist only for allow-listed Shopify shops (canada-retailers.js), only while the app is open,
   at most once per 15 min per product. Big chains are manual: no scraping, no bot-protection bypass, no invented stock. */
(function(root){'use strict';
 const LOC=()=>globalThis.CardsteadI18n?.lang?.()==='fr'?'fr-CA':'en-CA';
 const KEY='pokeflip-restock-v1';
 const SOURCES=[
  {name:'Pokémon Center Canada',region:'Canada online',url:'https://www.pokemoncenter.com/en-ca',kind:'retailer'},
  {name:'Walmart Canada',region:'Canada online',url:'https://www.walmart.ca',kind:'retailer'},
  {name:'EB Games Canada',region:'Canada online',url:'https://www.ebgames.ca',kind:'retailer'},
  {name:'Costco Canada',region:'Canada online',url:'https://www.costco.ca',kind:'retailer'},
  {name:'Best Buy Canada',region:'Canada online',url:'https://www.bestbuy.ca',kind:'retailer'},
  {name:'La carte cachée',region:'Saint-Jean-sur-Richelieu',url:'https://www.google.com/maps/search/?api=1&query=La+carte+cach%C3%A9e+Saint-Jean-sur-Richelieu',kind:'local'},
  {name:'Zone Collection St-Jean',region:'Saint-Jean-sur-Richelieu',url:'https://www.google.com/maps/search/?api=1&query=Zone+Collection+St-Jean',kind:'local'},
  {name:'All-In Hobby Sports',region:'Brossard',url:'https://www.google.com/maps/search/?api=1&query=All-In+Hobby+Sports+Brossard',kind:'local'},
  {name:'Jeux A-Z Games',region:'Châteauguay',url:'https://www.google.com/maps/search/?api=1&query=Jeux+A-Z+Games+Chateauguay',kind:'local'},
  {name:'Sousa Collects',region:'Châteauguay',url:'https://www.google.com/maps/search/?api=1&query=Sousa+Collects+Chateauguay',kind:'local'},
  {name:'Pokénnoisseur alerts',region:'Canada alert provider',url:'https://www.pokennoisseur.ca/',kind:'alerts'},
  {name:'The Drop Watch',region:'Canada stock tracker',url:'https://thedropwatch.com/p/pokemon-restock-canada',kind:'alerts'},
  {name:'Card Restock Tracker',region:'Canada stock tracker',url:'https://cardrestocktracker.com/ca',kind:'alerts'},
  {name:'DropScouts',region:'Canada stock tracker',url:'https://restocks.dropscouts.com/',kind:'alerts'}
 ];
 const validUrl=u=>{try{let x=new URL(u);return x.protocol==='https:'}catch{return false}};
 const money=v=>new Intl.NumberFormat(LOC(),{style:'currency',currency:'CAD'}).format(v);
 function validateWatch(w){if(!w||typeof w.id!=='string'||w.id.length>100||typeof w.product!=='string'||!w.product.trim()||w.product.length>160||typeof w.region!=='string'||w.region.length>90||typeof w.format!=='string'||!['pack','box','etb','bundle','collection','tin','any'].includes(w.format)||!Number.isFinite(w.ceiling)||w.ceiling<=0||w.ceiling>100000||!['any','fr','en'].includes(w.language)||typeof w.enabled!=='boolean'||(w.quantity!==undefined&&!(Number.isInteger(w.quantity)&&w.quantity>=1&&w.quantity<=99))||(w.limit!==undefined&&!(Number.isInteger(w.limit)&&w.limit>=1&&w.limit<=99))||(w.upc!==undefined&&!/^\d{11,14}$/.test(w.upc))||(w.autoUrl!==undefined&&w.autoUrl!==''&&!(root.PokeFlipRetailers&&root.PokeFlipRetailers.shopifyJsUrl(w.autoUrl))))throw Error('Invalid watch rule');return true}
 function validateObservation(o){if(!o||typeof o.id!=='string'||typeof o.watchId!=='string'||!['in','out','unknown'].includes(o.status)||!Number.isFinite(o.price)||o.price<0||o.price>1e6||!Number.isFinite(Date.parse(o.checkedAt))||o.checkedAt>new Date(Date.now()+300000).toISOString()||typeof o.store!=='string'||!o.store.trim()||o.store.length>160||(o.url&&!validUrl(o.url))||(o.variantId!==undefined&&!(Number.isSafeInteger(o.variantId)&&o.variantId>0))||typeof o.source!=='string'||!['manual','external','auto'].includes(o.source))throw Error('Invalid stock observation');return true}
 function validateBackup(value){if(!value||!Array.isArray(value.watches)||!Array.isArray(value.observations)||value.watches.length>500||value.observations.length>20000)throw Error('Invalid restock backup');value.watches.forEach(validateWatch);value.observations.forEach(validateObservation);const ids=new Set(value.watches.map(w=>w.id));if(ids.size!==value.watches.length||value.observations.some(o=>!ids.has(o.watchId)))throw Error('Restock observation references unknown watch');return true}
 function qualifying(o,w){return !!(o&&w&&w.enabled&&o.status==='in'&&o.price>0&&o.price<=w.ceiling)}
 function transition(before,after,w){return qualifying(after,w)&&!qualifying(before,w)}
 /** What a shop listing seen again means for a watch. before: what was saved at the last check, {in, price}; true or false in
  *  data saved by older versions (price not known, so nothing is said until it moves again). alert: 'stock' (back, or new,
  *  at or under the max price), 'drop' (still there, and now under the max price, or at least 5% cheaper than when you were
  *  told) or null. save: what to keep; a price that creeps down in small steps is compared with the first one. Pure. */
 function listingAlert(before,m,w){
  const price=Number.isFinite(m?.price)&&m.price>0?m.price:null;if(!m?.available)return {alert:null,save:{in:false}};
  const wasIn=before===true||!!before?.in,old=typeof before==='object'&&Number.isFinite(before?.price)?before.price:null,ok=price!==null&&price<=w.ceiling;
  if(!wasIn)return {alert:ok?'stock':null,save:{in:true,price}};
  const drop=ok&&old!==null&&price<old&&(old>w.ceiling||price<=old*0.95);
  return {alert:drop?'drop':null,was:drop?old:undefined,save:{in:true,price:drop||old===null||price>old?price:old}};
 }
 const API={listingAlert,SOURCES,validateWatch,validateObservation,validateBackup,qualifying,transition,isPreorder,releaseOf,presaleOf,feedKeys,firstKind};root.PokeFlipRestock=API;
 // ---- Presales: a watch for a product that is not out yet (computed from the release calendar, nothing extra saved in
 // the watch). Until its first sighting, the first shop listing (a preorder, then real stock) alerts once, even above
 // the max price, so you hear about it the moment it shows up anywhere Cardstead looks.
 const PREORDER_RX=/(^|[^a-z])(pre-?orders?|pre-?sales?|pr[ée]-?commandes?|pr[ée]vente)([^a-z]|$)/i;
 /** A shop title that says it is a preorder ("PRE-ORDER", "Précommande"…). Pure. */
 function isPreorder(title){return PREORDER_RX.test(String(title||''))}
 const normName=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 /** Release date of the set or product a watch names, from data/release-calendar.json and data/official-releases.json
  *  (the official date wins). {set, date} or null. A product listed by name (a Pokémon Day collection) matches by name;
  *  otherwise the watch must name exactly one set. R: canada-retailers.js (setsIn). Pure. */
 function releaseOf(watch,cal,official,R){
  if(!watch||!watch.product)return null;const name=normName(watch.product),ok=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'');
  const items=(Array.isArray(cal?.items)?cal.items:[]).filter(i=>ok(i.date)),offs=(Array.isArray(official?.releases)?official.releases:[]).filter(o=>ok(o.date));
  const setKey=n=>R&&R.setsIn?(R.setsIn(n).length===1?R.setsIn(n)[0]:null):normName(n);
  const offFor=k=>k?offs.find(o=>setKey(o.set)===k||normName(o.set)===k):null;
  const byName=items.find(i=>normName(i.name)===name);
  if(byName){const o=offFor(setKey(byName.set))||offs.find(o=>normName(o.set)===normName(byName.set));return {set:byName.set,date:o?o.date:byName.date}}
  const k=setKey(watch.product);if(!k)return null;
  const o=offFor(k);if(o)return {set:o.set,date:o.date};
  const its=items.filter(i=>setKey(i.set)===k).sort((a,b)=>a.date.localeCompare(b.date));
  return its.length?{set:its[0].set,date:its[0].date}:null;
 }
 /** A watch is a presale watch while its release date is ahead, or up to 14 days after it, until its first stock
  *  sighting. Returns {set, date, daysLeft} or null. today: 'YYYY-MM-DD'. Pure. */
 function presaleOf(watch,cal,official,R,today=new Date().toISOString().slice(0,10)){
  const r=releaseOf(watch,cal,official,R);if(!r)return null;
  const days=Math.round((Date.parse(r.date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
  return Number.isFinite(days)&&days>=-14?{...r,daysLeft:days}:null;
 }
 /** The server checker's product keys for a watch ("flowing-fists|etb|EN"), for matching the restock feed.
  *  Collections, tins and blisters have one key per product (the checker adds which one), so they are not matched. Pure. */
 function feedKeys(watch,R){
  if(!watch||!R||!R.setsIn)return [];const sets=R.setsIn(watch.product);if(sets.length!==1)return [];
  const kind={pack:'pack',box:'box',etb:'etb',bundle:'bundle'}[watch.format]||({pack:'pack',box:'box',etb:'etb','etb-pc':'etb-pc',bundle:'bundle',bnb:'bnb'}[R.kindOf?R.kindOf(watch.product):'']);
  if(!kind)return [];const slug=sets[0].replace(/\s+/g,'-');const langs=watch.language==='fr'?['FR']:watch.language==='en'?['EN']:['EN','FR'];
  return langs.map(l=>slug+'|'+kind+'|'+l);
 }
 /** What a sighting means for a presale watch: 'preorder' (first preorder seen), 'stock' (first real stock seen) or
  *  null (already seen, or not a presale watch). first: what was saved for this watch so far. Pure. */
 function firstKind(presale,first,{title,available}){
  if(!presale||!available||first?.stock)return null;
  if(isPreorder(title))return first?.preorder?null:'preorder';
  return 'stock';
 }
 if(typeof document==='undefined')return;
 const $=id=>document.getElementById(id); const el=(t,cls,s)=>{const n=document.createElement(t);if(cls)n.className=cls;if(s!==undefined)n.textContent=s;return n};
 let state={watches:[],observations:[]};
 // ---- Presales (pure parts above): release dates, first sightings, the alert.
 const T=(k,...a)=>root.CardsteadI18n?root.CardsteadI18n.t(k,...a):k;
 const FIRST_KEY='pokeflip-restock-first-v1';let rel={cal:null,official:null},relAsk=null;
 function loadReleases(){if(rel.cal||rel.official)return Promise.resolve(rel);const base=root.PokeFlipNative&&root.PokeFlipNative.isNative?'https://cardstead.kcaron.top':'.';
  const get=async f=>{try{const r=await fetch(base+'/data/'+f,{cache:'no-cache'});return r.ok?await r.json():null}catch{return null}};
  return relAsk||=Promise.all([get('release-calendar.json'),get('official-releases.json')]).then(([cal,official])=>{rel={cal,official};relAsk=null;return rel})}
 function presale(w){return presaleOf(w,rel.cal,rel.official,root.PokeFlipRetailers)}
 function firsts(){try{const v=JSON.parse(localStorage.getItem(FIRST_KEY)||'{}');return v&&typeof v==='object'?v:{}}catch{return {}}}
 function waiting(w){return w.enabled&&!!presale(w)&&!firsts()[w.id]?.stock}
 /** A shop listing for a presale watch. The first preorder and the first real stock each alert once, at any price.
  *  Returns true when it alerted (the usual alert for the same listing is then left out). */
 function sighting(w,{title,available,shop,price,url,at}){const p=presale(w);if(!p||!w.enabled)return false;const all=firsts(),f=all[w.id]||{};
  const kind=firstKind(p,f,{title,available});if(!kind)return false;
  f[kind]={shop:String(shop||'').slice(0,100),price:Number.isFinite(price)&&price>0?price:null,url:validUrl(url)?url:'',at:at||new Date().toISOString()};all[w.id]=f;
  try{localStorage.setItem(FIRST_KEY,JSON.stringify(all))}catch{}
  const m=f[kind].price?money(f[kind].price):'';
  deliver(T(kind==='preorder'?'pw.alertPre':'pw.alertStock',w.product,f[kind].shop,m)+(f[kind].price&&f[kind].price>w.ceiling?T('pw.overMax',money(w.ceiling)):''));
  try{render()}catch{}return true}
 /** Cardstead's own shop checks (the restock feed): an in-stock row with the checker's key for a waiting watch. */
 function feedSightings(feed){const R=root.PokeFlipRetailers,P=root.CardsteadStorePrefs;if(!feed||!Array.isArray(feed.items)||!R)return;
  const rows=feed.items.filter(x=>x.inStock&&(!P||P.hostOn(x.store))).sort((a,b)=>a.seen-b.seen);
  for(const w of state.watches.filter(waiting)){const keys=feedKeys(w,R);if(!keys.length)continue;
   for(const x of rows.filter(x=>keys.includes(x.product)))sighting(w,{title:x.name,available:true,shop:x.storeName+(x.city?' ('+x.city+')':''),price:x.price,url:x.url,at:new Date(x.seen).toISOString()})}}
 root.addEventListener?.('cardstead:feed',e=>{loadReleases().then(()=>feedSightings(e.detail))});
 // While a presale watch waits, the restock feed is read every 5 minutes with the app open (one small public request).
 function presaleTick(){if(document.hidden)return;loadReleases().then(()=>{if(state.watches.some(waiting))root.CardsteadRestockFeed?.refresh?.()})}
 /** The line under a presale watch: release date and what has been seen so far. */
 function presaleLine(w){const p=presale(w);if(!p)return null;const f=firsts()[w.id]||{},D=d=>root.CardsteadI18n?root.CardsteadI18n.date(d,{weekday:'short',year:'numeric',month:'short',day:'numeric'}):d,when=a=>root.CardsteadI18n?root.CardsteadI18n.date(a):String(a).slice(0,10);
  const text=f.stock?T('pw.stock',f.stock.shop,when(f.stock.at)):f.preorder?T('pw.preorder',f.preorder.shop,when(f.preorder.at)):T(p.daysLeft>0?'pw.waiting':p.daysLeft===0?'pw.today':'pw.released',D(p.date),p.daysLeft);
  const n=el('div','note pw-line',text);n.dataset.noTranslate='';return n}
 function load(){try{const v=JSON.parse(localStorage.getItem(KEY)||'null');if(v){validateBackup(v);state=v}}catch(e){$('restockMessage').textContent='Saved restock data failed validation; import a known-good backup.'}}
 function persist(){localStorage.setItem(KEY,JSON.stringify(state));window.dispatchEvent(new Event('pokeflip:saved'))}
 function id(){return globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)}
 function link(url,label){const R=root.PokeFlipRetailers;if(R&&R.affiliate)url=R.affiliate(url);const a=el('a','btn smallbtn',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.addEventListener('click',e=>{const N=window.PokeFlipNative;if(N&&N.isNative&&N.openExternal){e.preventDefault();N.openExternal(url)}});return a}
 function sourceRows(){const host=$('restockSources');host.replaceChildren();const local=$('restockRegion').value==='local';for(const s of SOURCES.filter(s=>local?s.kind==='local':s.kind!=='local')){const d=el('div','source-row');const l=el('div');l.append(el('strong','',s.name),el('div','note',s.region));d.append(l,link(s.url,'Visit source'));host.append(d)}}
 function latest(wid){return state.observations.filter(o=>o.watchId===wid).sort((a,b)=>b.checkedAt.localeCompare(a.checkedAt))[0]||null}
 // A watch was saved: app-actions.js may ask for a rating, once.
 function alertSaved(){try{root.dispatchEvent(new Event('cardstead:alert-saved'))}catch{}}
 // "Any" format: detected from the product name (Elite Trainer Box, booster box, bundle…), else stays Any.
 function detectFormat(chosen,product){if(chosen!=='any'||!root.CardsteadAlertValue)return chosen;const k=root.CardsteadAlertValue.kindOf(product);return {pack:'pack',sleeved:'pack',blister1:'pack',box:'box',etb:'etb','etb-pc':'etb',bundle:'bundle',tin:'tin',collection:'collection'}[k]||'any'}
 API.detectFormat=detectFormat;
 function previousPrice(o){const p=state.observations.filter(x=>x.watchId===o.watchId&&x.store===o.store&&x.id!==o.id&&x.price>0&&x.checkedAt<o.checkedAt).sort((a,b)=>b.checkedAt.localeCompare(a.checkedAt))[0];return p?p.price:null}
 // Alert card (alert-value.js) with MSRP, market value, contents EV and verdict; plain note while the price snapshot loads or if it cannot.
 function valueCard(slot,input,opts,fallback,fallbackExtra){const V=root.CardsteadAlertValue;const plain=()=>{slot.replaceChildren();if(fallback)slot.append(el('div','note',fallback));if(fallbackExtra)slot.append(fallbackExtra())};
  if(!V)return plain();const draw=c=>{slot.innerHTML=V.cardHtml(V.assess(input,c),opts);V.wire(slot)};const c=V.current();if(c)return draw(c);plain();V.context().then(x=>{if(x&&slot.isConnected)draw(x)})}
 function render(){const h=$('restockWatches');h.replaceChildren();$('restockCount').textContent=state.watches.length+' watch rule(s) · '+state.observations.length+' recorded checks';for(const w of state.watches){const d=el('div','watch-row');{const P=root.CardsteadPics,id=P&&P.sealedId(w.product,root.CardsteadProduct?.items?.());if(id){const im=document.createElement('img');im.className='pic watch-pic';im.loading='lazy';im.decoding='async';im.alt='';im.src=P.tcgSrc(id);d.append(im)}}const title=el('div');title.append(el('strong','',w.product),el('div','note',`${w.format.toUpperCase()} · ${w.language.toUpperCase()} · ${w.region||'Canada'} · target ≤ ${money(w.ceiling)}`));{const pl=presaleLine(w);if(pl)title.append(pl)}const o=latest(w.id);if(o){const slot=el('div','alert-slot');title.append(slot);valueCard(slot,{product:w.product,format:w.format,price:o.price,prevPrice:previousPrice(o)},{store:o.store,status:o.status,url:o.url,at:o.checkedAt,buyLabel:'Open at '+o.store},`${o.status==='in'?'Reported in stock':o.status==='out'?'Reported sold out':'Unverified'} at ${o.store} · ${money(o.price)} · ${new Date(o.checkedAt).toLocaleString(LOC())}`)}else title.append(el('div','note','No stock check recorded; availability unknown'));
 root.addEventListener?.('cardstead:lang',()=>render());
 // Watch pictures come from the Prices catalogue: load it once when Drops opens, then show them.
 root.addEventListener?.('cardstead:show',e=>{if(e.detail==='restock'&&!(root.CardsteadProduct?.items?.()||[]).length)root.CardsteadProduct?.ensure?.().then(()=>render()).catch(()=>{})});
 const actions=el('div','row');const toggle=el('button','btn smallbtn',w.enabled?'Pause':'Resume');toggle.onclick=()=>{w.enabled=!w.enabled;persist();render()};const record=el('button','btn smallbtn','Record check');record.onclick=()=>{ $('restockWatchSelect').value=w.id;$('restockRecord').scrollIntoView({behavior:'smooth',block:'center'})};const remove=el('button','btn smallbtn','Delete');remove.onclick=()=>{if(!confirm('Delete this rule and its recorded checks?'))return;state.watches=state.watches.filter(x=>x.id!==w.id);state.observations=state.observations.filter(x=>x.watchId!==w.id);persist();render()};const stores=el('button','btn smallbtn','Stores');stores.dataset.compare=w.product;stores.dataset.format=w.format;actions.append(stores,toggle,record,remove);const ri=readyItems().find(i=>i.w.id===w.id);if(ri){const b=link(ri.url,'Buy now ×'+ri.qty);b.classList.add('primary');actions.prepend(b)}d.append(title,actions);h.append(d)}
 $('restockEmpty').classList.toggle('hidden',!!state.watches.length);const sel=$('restockWatchSelect'),old=sel.value;sel.replaceChildren(new Option('Choose a watched product…',''));state.watches.forEach(w=>sel.add(new Option(w.product+' ('+w.region+')',w.id)));sel.value=old;
 const list=$('restockLog');list.replaceChildren();for(const o of state.observations.slice().sort((a,b)=>b.checkedAt.localeCompare(a.checkedAt)).slice(0,30)){const w=state.watches.find(w=>w.id===o.watchId);const d=el('tr');for(const text of [new Date(o.checkedAt).toLocaleString(LOC()),w?.product||'?',o.store,o.status==='in'?'Reported in stock':o.status==='out'?'Sold out':'Unknown',money(o.price)])d.append(el('td','',text));const cell=el('td');if(o.url)cell.append(link(o.url,'Source'));d.append(cell);list.append(d)}
 }
 async function notify(w,o){$('restockMessage').textContent='Potential restock: '+w.product+': '+money(o.price)+' at '+o.store+' (reported in stock). Checking its value…';const V=root.CardsteadAlertValue,c=V&&await V.context();const text=c?V.text(V.assess({product:w.product,price:o.price,prevPrice:previousPrice(o),format:w.format},c),{store:o.store,status:'in'})+'. Open Cardstead for Buy now.':`${w.product}: ${money(o.price)} at ${o.store} (reported in stock). Open Cardstead for Buy now.`;$('restockMessage').textContent='Potential restock: '+text+' — verify with store before traveling.';if(window.PokeFlipNative&&window.PokeFlipNative.isNative){window.PokeFlipNative.notify('Cardstead watched product',text);return}
 if('Notification'in window&&Notification.permission==='granted')showNotice(text)}
 // Android Chrome (the Pixel) throws "Illegal constructor" on new Notification(); it needs the service worker.
 async function showNotice(text){try{const reg=await navigator.serviceWorker?.getRegistration?.();if(reg?.showNotification)await reg.showNotification('Cardstead watched product',{body:text,icon:'icon-192.png'});else new Notification('Cardstead watched product',{body:text})}catch(e){/* on-page message above is the fallback */}}

 const AUTO_KEY='pokeflip-restock-auto-v1';let autoBusy=false;
 function autoTimes(){try{return JSON.parse(localStorage.getItem(AUTO_KEY)||'{}')||{}}catch{return {}}}
 function retailerRows(){const host=$('restockRetailers');if(!host||!root.PokeFlipRetailers)return;host.replaceChildren();const sel=$('restockWatchSelect'),w=state.watches.find(x=>x.id===sel?.value);const q=w?w.product:'pokemon tcg';
  host.append(el('p','note',w?`One-tap searches for “${w.product}”. Open the page, check stock yourself (pick your store for pickup), then record the check below.`:'Choose a watched product below to search for it; otherwise these search for “pokemon tcg”.'));
  const P=root.CardsteadStorePrefs,prefs=P&&P.get(),cat=P&&P.catalogue();for(const r of root.PokeFlipRetailers.RETAILERS){if(P){const st=cat.find(x=>x.key==='retailer:'+r.id)||cat.find(x=>x.host===r.host);if(st&&!P.isOn(st,prefs))continue}const d=el('div','source-row');const l=el('div');const seen=w&&P?state.observations.filter(o=>o.watchId===w.id&&(P.storeFor(o.store,cat)?.key==='retailer:'+r.id)).sort((a,b)=>b.checkedAt.localeCompare(a.checkedAt))[0]:null;l.append(el('strong','',r.name),el('div','store-status '+(seen?'st-'+seen.status:'st-none'),seen?`${seen.status==='in'?'In stock':seen.status==='out'?'Sold out':'Unconfirmed'} · ${money(seen.price)} · ${new Date(seen.checkedAt).toLocaleString(LOC())}`:(w?'No check recorded for this product yet':'Choose a watched product to see its recorded stock')),el('div','note',(r.auto==='shopify'?'Automatic checks while the app is open · ':'Manual check · ')+r.note));d.append(l,link(root.PokeFlipRetailers.searchUrl(r,q),'Check now'));host.append(d)}}
 async function pollAuto(){if(autoBusy||document.hidden||!root.PokeFlipRetailers)return;autoBusy=true;const R=root.PokeFlipRetailers,times=autoTimes(),msg=$('restockAutoStatus');
  try{for(const w of state.watches.filter(x=>x.enabled&&x.autoUrl)){if(Date.now()-(times[w.id]||0)<R.MIN_POLL_MS)continue;times[w.id]=Date.now();localStorage.setItem(AUTO_KEY,JSON.stringify(times));
   const u=R.shopifyJsUrl(w.autoUrl);if(!u)continue;
   try{const res=await fetch(u,{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});if(!res.ok)throw Error('HTTP '+res.status);const p=R.parseShopifyProduct(await res.json());if(!p)throw Error('unexpected format');
    const o={id:id(),watchId:w.id,status:p.status,price:p.price,store:new URL(u).hostname,url:w.autoUrl,source:'auto',checkedAt:new Date().toISOString()};if(p.variantId)o.variantId=p.variantId;validateObservation(o);const before=latest(w.id);state.observations.push(o);if(state.observations.length>20000)state.observations.splice(0,state.observations.length-20000);persist();render();const fired=p.status==='in'&&sighting(w,{title:p.title||w.product,available:true,shop:o.store,price:o.price,url:w.autoUrl});if(!fired&&transition(before,o,w))notify(w,o);
    if(msg)msg.textContent='Last automatic check '+new Date().toLocaleTimeString(LOC())+': '+w.product+' — '+(p.status==='in'?'available':'sold out')+' at '+money(p.price)+'.'}
   catch(e){if(msg)msg.textContent='Automatic check failed for “'+w.product+'” ('+(e.message||'network')+'); the shop may block browser requests. Use Check now and record it yourself.'}
   await new Promise(r=>setTimeout(r,2000))}}finally{autoBusy=false}}
 const REG_KEY='pokeflip-restock-regions-v1',REGT_KEY='pokeflip-restock-regiontimes-v1',SEEN_KEY='pokeflip-restock-seen-v1',MATCH_KEY='pokeflip-restock-matches-v1',REGION_MIN_MS=30*60*1000,REGION_MAX_SHOPS=30;let regionBusy=false;
 const jget=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k)||'null');return v===null||v===undefined?d:v}catch{return d}};
 const jset=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
 function followedRegions(){const P=root.CardsteadStorePrefs;const v=jget(REG_KEY,P?P.defaultRegions():[]);return Array.isArray(v)?v.filter(x=>typeof x==='string'&&x.length<40).slice(0,20):[]}
 function deliver(text){$('restockMessage').textContent=text;if(window.PokeFlipNative&&window.PokeFlipNative.isNative){window.PokeFlipNative.notify('Cardstead watched product',text);return}if('Notification'in window&&Notification.permission==='granted')showNotice(text)}
 function areaPanel(){const P=root.CardsteadStorePrefs,host=$('areaStores');if(!P||!host)return;const p=P.get(),cat=P.catalogue();
  const prov=$('areaProvince'),reg=$('areaRegion'),city=$('areaCity');prov.replaceChildren(...P.PROVINCES.map(([id,n])=>new Option(n,id)));prov.value=p.province;
  const regs=p.province==='QC'?P.QC_REGIONS:(root.PokeFlipShops?.REGIONS||[]).filter(r=>r.province===p.province).map(r=>[r.id,r.name]);reg.replaceChildren(new Option('Not set',''),...regs.map(([id,n])=>new Option(n,id)));reg.value=regs.some(([id])=>id===p.region)?p.region:'';city.value=p.city;
  const label=id=>(P.QC_REGIONS.find(r=>r[0]===id)||(root.PokeFlipShops?.REGIONS||[]).map(r=>[r.id,r.name]).find(r=>r[0]===id)||[0,id==='qc-all'?'Several Québec cities':id||''])[1];
  const groups=[['Local card shops near you',s=>s.kind==='local'&&s.province===p.province],['Online shops (ship across Canada)',s=>s.kind==='online'],['Chains and big retailers',s=>s.kind==='chain'],['Local shops in other provinces',s=>s.kind==='local'&&s.province!==p.province]];
  host.replaceChildren();let on=0;const counts={};
  for(const [title,test] of groups){const list=cat.filter(test).sort((a,b)=>(b.region===p.region)-(a.region===p.region)||String(label(a.region)).localeCompare(label(b.region))||a.name.localeCompare(b.name));if(!list.length)continue;
   const box=el('fieldset','area-group');const lg=el('legend','',title+' ('+list.length+')');const all=el('button','btn smallbtn','All'),none=el('button','btn smallbtn','None');all.type=none.type='button';
   all.onclick=()=>{let q=P.get();for(const s of list)q=P.toggle(s,true,q);areaPanel();retailerRows()};none.onclick=()=>{let q=P.get();for(const s of list)q=P.toggle(s,false,q);areaPanel();retailerRows()};
   const bar=el('div','row');bar.append(all,none);box.append(lg,bar);
   for(const s of list){const row=el('label','area-store');const cb=document.createElement('input');cb.type='checkbox';cb.checked=P.isOn(s,p);if(cb.checked){on++;counts[s.kind]=(counts[s.kind]||0)+1}
    cb.onchange=()=>{P.toggle(s,cb.checked);areaSummary();retailerRows();buyPanel()};const t=el('span');t.append(el('strong','',s.name),el('span','note',' · '+[s.city,s.kind==='local'?label(s.region):''].filter(Boolean).join(' · ')+(s.auto?' · automatic checks':'')));row.append(cb,t);box.append(row)}
   host.append(box)}
  areaSummary()}
 function areaSummary(){const P=root.CardsteadStorePrefs,m=$('areaSummary');if(!P||!m)return;const p=P.get(),cat=P.catalogue(),on=cat.filter(s=>P.isOn(s,p)),c=k=>on.filter(s=>s.kind===k).length;
  const where=[p.city,(P.QC_REGIONS.find(r=>r[0]===p.region)||[])[1],(P.PROVINCES.find(r=>r[0]===p.province)||[])[1]].filter(Boolean).join(', ');
  m.textContent=`${where||'Area not set'}: following ${on.length} of ${cat.length} stores (${c('local')} local shops, ${c('online')} online shops, ${c('chain')} chains).`}
 function regionPanel(){const host=$('restockRegions'),S=root.PokeFlipShops;if(!host||!S)return;host.replaceChildren();const on=new Set(followedRegions());
  for(const r of S.REGIONS){const n=S.inRegions([r.id]).length;const lab=el('label','source-row');const cb=document.createElement('input');cb.type='checkbox';cb.checked=on.has(r.id);cb.onchange=()=>{const cur=new Set(followedRegions());cb.checked?cur.add(r.id):cur.delete(r.id);jset(REG_KEY,[...cur]);regionStatus();setTimeout(pollRegions,500)};const t=el('div');t.append(el('strong','',r.name+' ('+r.province+')'),el('div','note',n+' shop'+(n>1?'s':'')+' checked automatically'));lab.append(cb,t);host.append(lab)}
  regionStatus()}
 function regionStatus(){const S=root.PokeFlipShops,n=S?S.inRegions(followedRegions()).length:0,m=$('restockRegionStatus');if(m&&!m.dataset.busy)m.textContent=followedRegions().length?`Following ${followedRegions().length} region(s): ${n} shop(s), checked while the app is open (each shop at most every 30 min). Needs a watch with at least two distinctive words (set + product).`:'No region followed.'}
 function matchRows(){const host=$('restockRegionMatches');if(!host)return;host.replaceChildren();const rows=jget(MATCH_KEY,[]).filter(m=>state.watches.some(w=>w.id===m.watchId)).sort((a,b)=>Number(b.available)-Number(a.available)||a.price-b.price).slice(0,40);
  if(!rows.length){host.append(el('p','note','No possible matches yet. They appear here after the first regional check.'));return}
  for(const m of rows){const w=state.watches.find(x=>x.id===m.watchId),d=el('div','source-row'),l=el('div');l.append(el('strong','',m.title),el('div','note',`${m.shop} · ${m.available?'Available':'Sold out'} · ${m.price>0?money(m.price):'no price'} · for “${w.product}” · ${m.matchedBy==='barcode'?'same barcode':'possible match: verify exact product, set and language'}`));d.append(l,link(m.url,'Open shop page'));host.append(d)}}
 async function pollRegions(){if(regionBusy||document.hidden||!root.PokeFlipShops||!root.PokeFlipRetailers||(navigator.connection&&navigator.connection.saveData))return;const ids=followedRegions();if(!ids.length)return;
  const watches=state.watches.filter(w=>w.enabled&&root.PokeFlipRetailers.tokens(w.product).length>=2);if(!watches.length)return;regionBusy=true;const msg=$('restockRegionStatus');if(msg)msg.dataset.busy='1';
  const times=jget(REGT_KEY,{}),seen=jget(SEEN_KEY,{});let matches=jget(MATCH_KEY,[]),ok=0,failed=0;
  try{const P=root.CardsteadStorePrefs,prefs=P&&P.get(),cat=P&&P.catalogue();for(const shop of root.PokeFlipShops.inRegions(ids).filter(s=>!P||P.hostOn(s.host,prefs,cat)).sort((a,b)=>(times[a.host]||0)-(times[b.host]||0)).slice(0,REGION_MAX_SHOPS)){if(Date.now()-(times[shop.host]||0)<REGION_MIN_MS)continue;times[shop.host]=Date.now();jset(REGT_KEY,times);
   try{const res=await fetch('https://'+shop.host+'/products.json?limit=250',{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});if(!res.ok)throw Error('HTTP '+res.status);const data=await res.json();ok++;
    matches=matches.filter(m=>m.host!==shop.host);
    for(const w of watches)for(const m of root.PokeFlipRetailers.matchCatalog(w,data,shop.host)){const key=w.id+'|'+shop.host+'|'+m.handle;matches.push({watchId:w.id,host:shop.host,shop:shop.name,title:m.title,url:m.url,variantId:m.variantId,matchedBy:m.matchedBy||'title',available:m.available,price:m.price,checkedAt:new Date().toISOString()});
     const wasIn=seen[key]===true||!!seen[key]?.in,news=listingAlert(seen[key],m,w);
     const fired=m.available&&!wasIn&&sighting(w,{title:m.title,available:true,shop:shop.name,price:m.price,url:m.url});
     if(!fired&&news.alert==='stock')deliver(`Possible match for “${w.product}”: ${m.title} at ${shop.name}, ${money(m.price)}. Verify the exact product, set and language before buying.`);
     if(!fired&&news.alert==='drop')deliver(`Price drop for “${w.product}”: ${m.title} at ${shop.name}, ${money(m.price)} instead of ${money(news.was)}. Verify the exact product, set and language before buying.`);
     seen[key]=news.save}
    jset(MATCH_KEY,matches.slice(-300));jset(SEEN_KEY,seen);matchRows();buyPanel();render()}
   catch(e){failed++}
   await new Promise(r=>setTimeout(r,2000))}
   if(msg){delete msg.dataset.busy;msg.textContent=`Last regional check ${new Date().toLocaleTimeString(LOC())}: ${ok} shop(s) read, ${failed} unavailable.`}}
  finally{regionBusy=false;if(msg)delete msg.dataset.busy}}

 // ---- Ready to buy: one-tap path into the shop's own checkout. Cardstead never stores payment data or submits an order.
 const STALE_MS=2*3600*1000;
 function readyItems(){const R=root.PokeFlipRetailers;if(!R)return [];const out=[];
  for(const w of state.watches){if(!w.enabled)continue;const qty=R.qtyFor(w),o=latest(w.id);
   if(o&&qualifying(o,w)){const u=R.buyUrl({url:o.url,variantId:o.variantId,qty});if(u)out.push({w,qty,shop:o.store,price:o.price,at:o.checkedAt,url:u,title:w.product,how:o.source==='auto'?'automatic check':'recorded check'})}}
  const SP=root.CardsteadStorePrefs,sp=SP&&SP.get(),sc=SP&&SP.catalogue();for(const m of jget(MATCH_KEY,[])){const w=state.watches.find(x=>x.id===m.watchId);if(!w||!w.enabled||!m.available||(SP&&!SP.hostOn(m.host,sp,sc))||!(m.price>0&&m.price<=w.ceiling))continue;const qty=R.qtyFor(w),u=R.buyUrl({host:m.host,variantId:m.variantId,url:m.url,qty});if(u)out.push({w,qty,shop:m.shop,price:m.price,at:m.checkedAt,url:u,title:m.title,how:'possible match: verify product'})}
  return out.sort((a,b)=>b.at.localeCompare(a.at))}
 function buyPanel(){const host=$('restockBuy');if(!host)return;host.replaceChildren();const items=readyItems();
  if(!items.length){host.append(el('p','note','Nothing at or under your maximum price right now. When a check finds stock, a Buy now button appears here.'));return}
  host.append(el('p','note','Buy now opens the shop\'s own cart or product page. You review and confirm payment there; Cardstead never sees or stores payment details and never places an order. Stock can vanish in seconds, so confirm the product, price and quantity on the shop page.'));
  for(const i of items.slice(0,12)){const d=el('div','buy-card'),stale=Date.now()-Date.parse(i.at)>STALE_MS,slot=el('div','alert-slot');d.append(slot,el('div','note',`Max ${money(i.w.ceiling)} · quantity ${i.qty} · ${i.how}${stale?' · OLD: re-check first':''}`));
   valueCard(slot,{product:i.title||i.w.product,format:i.w.format,price:i.price},{store:i.shop,status:'in',buyUrl:i.url,buyLabel:'Buy now ×'+i.qty+' at '+i.shop,at:i.at},null,()=>{const b=link(i.url,'Buy now ×'+i.qty);b.classList.add('primary');return b});host.append(d)}}
 function init(){if(!$('restock'))return;load();if($('areaProvince')){const P=root.CardsteadStorePrefs;$('areaProvince').onchange=e=>{P.save({...P.get(),province:e.target.value,region:''});areaPanel();retailerRows();regionPanel()};$('areaRegion').onchange=e=>{P.save({...P.get(),region:e.target.value});areaPanel()};$('areaCity').onchange=e=>{P.save({...P.get(),city:e.target.value});areaSummary()};areaPanel()}$('restockRegion').onchange=sourceRows;sourceRows();$('restockWatchForm').onsubmit=e=>{e.preventDefault();try{const w={id:id(),product:$('restockProduct').value.trim(),format:detectFormat($('restockFormat').value,$('restockProduct').value),language:$('restockLanguage').value,region:$('restockArea').value.trim(),ceiling:Number($('restockCeiling').value),enabled:true};const qn=Number($('restockQuantity').value||1),lm=$('restockLimit').value.trim();w.quantity=qn;if(lm)w.limit=Number(lm);const au=$('restockAutoUrl').value.trim();if(au)w.autoUrl=au;const upc=($('restockUpc')?.value||'').replace(/\D/g,'');if(upc)w.upc=upc;validateWatch(w);state.watches.push(w);persist();render();alertSaved();$('restockWatchForm').reset();if(w.autoUrl)setTimeout(pollAuto,1000);$('restockMessage').textContent='Watch added. External alerts are separate; this app is not a live stock monitor.'}catch(err){$('restockMessage').textContent=err.message}};
 $('restockRecordForm').onsubmit=e=>{e.preventDefault();try{const watchId=$('restockWatchSelect').value,w=state.watches.find(x=>x.id===watchId);if(!w)throw Error('Choose a watched product');const o={id:id(),watchId,status:$('restockStatus').value,price:Number($('restockPrice').value||0),store:$('restockStore').value.trim(),url:$('restockUrl').value.trim(),source:'manual',checkedAt:new Date().toISOString()};validateObservation(o);const previous=latest(watchId);state.observations.push(o);persist();render();$('restockMessage').textContent='Stock observation saved. Only a store can confirm availability.';const fired=o.status==='in'&&sighting(w,{title:w.product,available:true,shop:o.store,price:o.price,url:o.url});if(!fired&&transition(previous,o,w))notify(w,o);$('restockRecordForm').reset()}catch(err){$('restockMessage').textContent=err.message}};
 $('restockNotifications').onclick=async()=>{if(window.PokeFlipNative&&window.PokeFlipNative.isNative){const ok=await window.PokeFlipNative.requestNotifications();$('restockMessage').textContent=ok?'Phone alerts enabled for qualifying checks you record in the app.':'Notifications not enabled. You can allow them in Android Settings > Apps.';return}if(!('Notification'in window)){$('restockMessage').textContent='Notifications are unsupported in this browser.';return}const status=await Notification.requestPermission();$('restockMessage').textContent=status==='granted'?'Browser alerts enabled for qualifying checks recorded while Cardstead is open.':'Notifications not enabled.'};
 API.getData=()=>JSON.parse(JSON.stringify(state));API.setData=data=>{validateBackup(data);state=JSON.parse(JSON.stringify(data));persist();render()};API.addWatch=w=>{const x={id:id(),enabled:true,language:'en',region:'',format:'any',...w};validateWatch(x);state.watches.push(x);persist();render();buyPanel();alertSaved();return x};API.watches=()=>JSON.parse(JSON.stringify(state.watches));render();retailerRows();regionPanel();matchRows();buyPanel();window.addEventListener('pokeflip:saved',()=>{retailerRows();matchRows();buyPanel()});setTimeout(pollRegions,6000);setInterval(pollRegions,300000);loadReleases().then(()=>{render();presaleTick()});setInterval(presaleTick,300000);$('restockWatchSelect').addEventListener('change',retailerRows);setTimeout(pollAuto,4000);setInterval(pollAuto,300000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(pollAuto,1000)})}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})(typeof window!=='undefined'?window:globalThis);
