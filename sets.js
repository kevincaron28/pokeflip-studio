/* Cardstead Prices > All sets (redesign brief, standout feature 4): every series, every set, every card, with prices.
 * Data: data/sets/index.json and data/sets/<id>.json, built daily by tools/build-sets.mjs from TCGplayer's market prices
 * (recent sold averages, USD), shown in CA$ at the Bank of Canada rate stored with the price snapshot (pack-ev-data.js).
 * Set value = one copy of every numbered card at its cheapest printing.
 * Each set page is a checklist (set-completion.js): tap a card for its details and prices (printings, price history);
 * ⋯ (or a long press) adds it to your set or Watchlist, or sets quantities per printing. Progress in Set or Master mode,
 * owned and missing value, cost to complete, filters, and "watch the missing cards". */
(function(root){'use strict';
const isNum=v=>typeof v==='number'&&Number.isFinite(v);
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
/** "Mega Rayquaza ex - 138/103" -> "mega rayquaza ex"; number "138/103" -> "138". Pure. */
const cardKey=(name,number)=>norm(String(name).replace(/\s+-\s+[A-Z]*\d+[a-z]?\/?.*$/i,''))+'|'+String(number||'').split('/')[0].replace(/^0+(?=\d)/,'').toLowerCase();
/** Ownership index from the collection: name|number of every unsold card. Pure. */
function owned(ledger){const sold=new Map();for(const s of ledger?.sales||[])sold.set(s.itemId,(sold.get(s.itemId)||0)+s.qty);const out=new Set();
 for(const i of ledger?.items||[]){if((i.qty||0)-(sold.get(i.id)||0)<=0)continue;const num=String(i.idCode||'').split('-').pop();if(num)out.add(cardKey(i.name,num))}return out}
/** Series in order of their newest set, each with its sets. Pure. */
function bySeries(index){const m=new Map();for(const s of index?.sets||[]){if(!m.has(s.series))m.set(s.series,{id:s.series,name:s.seriesName,sets:[]});m.get(s.series).sets.push(s)}
 const list=[...m.values()];for(const g of list)g.sets.sort((a,b)=>b.released.localeCompare(a.released));
 return list.sort((a,b)=>(a.id==='other')-(b.id==='other')||b.sets[0].released.localeCompare(a.sets[0].released))}
/* Set pages for search engines and shared links (tools/build-set-pages.mjs writes them): their names and addresses. */
/** A set's name as shown there: no "MEE:" prefix, and Pokémon with its accent. Pure. */
const displayName=n=>String(n||'').replace(/^(MEE|SVE):\s*/,'').replace(/\bPokemon\b/g,'Pokémon').trim();
const slugify=n=>displayName(n).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' and ').replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
/** One address per set id: the set's name, or name-id when an older set (lower id) already has it. A set keeps the same
 *  address from its presale page to its card list. Pure. */
function slugMap(sets){const used=new Set(),out=new Map();
 for(const s of [...sets].sort((a,b)=>a.id-b.id)){if(out.has(s.id))continue;let slug=slugify(s.name)||'set';if(used.has(slug))slug+='-'+s.id;used.add(slug);out.set(s.id,slug)}
 return out}
const pagePath=(lang,slug='')=>(lang==='fr'?'/fr':'')+'/sets/'+(slug?slug+'/':'');
/** The page of one sealed product (its slug comes from slugMap too). Pure. */
const productPath=(lang,slug)=>(lang==='fr'?'/fr':'')+'/products/'+slug+'/';
const core={productPath,cardKey,owned,bySeries,norm,displayName,slugify,slugMap,pagePath};
root.CardsteadSets=core;
if(typeof module!=='undefined'&&module.exports)module.exports=core;
const doc=root.document;if(!doc)return;

const $=id=>doc.getElementById(id);
const I=()=>root.CardsteadI18n,t=(k,...a)=>I()?I().t(k,...a):k,M=v=>I()?I().money(v):'$'+Number(v).toFixed(2);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let index=null,fx=null,series=null,open=null,sort='number',query='';
// The Android app has no data/ folder in its bundle: read the published files from the website.
const BASE=()=>root.PokeFlipNative&&root.PokeFlipNative.isNative?'https://cardstead.kcaron.top':'.';
const cad=usd=>isNum(usd)&&isNum(fx)?usd*fx:null;
const day=d=>{const x=Date.parse(d||'');return Number.isFinite(x)?new Date(x).toLocaleDateString(I()?.lang?.()==='fr'?'fr-CA':'en-CA',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}):''};
/** A series in the language of the screen: ui-i18n.js has the French names, the data file the English one. */
const seriesName=(id,name)=>{const k='sets.series.'+id,v=t(k);return v===k?name:v};
const img=id=>root.CardsteadPics?root.CardsteadPics.imgOr(root.CardsteadPics.tcgSrc(id),{cls:'pic'}):'';
/** The trend of a whole set's value: "7 days +1.2% · 30 days −3%", '' when the daily file has none yet. */
function trendHtml(s,keys=['d7','d30']){return keys.map(k=>{const v=s.trend?.[k];return isNum(v)?`<span class="${v>0.02?'g-up':v<-0.02?'g-down':'g-flat'}">${esc(t('tr.'+k,I()?I().pct(v):Math.round(v*100)+'%'))}</span>`:''}).filter(Boolean).join(' · ')}
async function load(){
 if(!index){const r=await fetch(BASE()+'/data/sets/index.json',{cache:'no-cache'});if(!r.ok)throw Error('sets '+r.status);index=await r.json()}
 if(!isNum(fx)){const d=root.CardsteadPackEv?.loadData?await root.CardsteadPackEv.loadData():root.CardsteadPackData;fx=d?.fx?.usdToCad??null}
}
function source(){return `<p class="note">${esc(t('sets.source',day(index.asOf),fx?fx.toFixed(4):'—'))}</p>`}
function list(){
 hideSheet();const host=$('setsView');const groups=bySeries(index);series=series||groups[0]?.id;
 const counts=root.CardsteadSetCompletion?root.CardsteadSetCompletion.ownedCounts(root.CardsteadSetCompletion.get()):{};
 const mine=index.sets.filter(s=>counts[s.id]>0);if(series==='mine'&&!mine.length)series=groups[0]?.id;
 const q=norm(query),sets=q?index.sets.filter(s=>norm(s.name+' '+s.code+' '+s.seriesName+' '+seriesName(s.series,s.seriesName)).includes(q)):series==='mine'?mine:(groups.find(g=>g.id===series)?.sets||[]);
 host.innerHTML=`<div class="sets-tools"><input id="setsSearch" type="search" placeholder="${esc(t('sets.search'))}" value="${esc(query)}" aria-label="${esc(t('sets.search'))}"></div>
 <div class="sets-series" role="group">${mine.length?`<button type="button" class="chip${!q&&series==='mine'?' on':''}" data-series="mine">★ ${esc(t('sc.mySets'))} <span class="note">${mine.length}</span></button>`:''}${groups.map(g=>`<button type="button" class="chip${!q&&g.id===series?' on':''}" data-series="${esc(g.id)}">${esc(seriesName(g.id,g.name))} <span class="note">${g.sets.length}</span></button>`).join('')}</div>
 ${source()}
 <ul class="sets-list">${sets.map(s=>{const c=s.chase[0],pk=s.sealed?.pack,etb=s.sealed?.etb,bx=s.sealed?.box;
  const P=root.CardsteadPics,pic=P?(s.logo?P.img(s.logo,{cls:'pic sets-logo'}):P.imgOr(P.tcgSrc(pk&&pk[0]),{cls:'pic sets-logo sets-pack'})):'';
  return `<li><button type="button" class="sets-row has-pic" data-set="${s.id}">${pic}<span class="sets-main"><strong>${esc(s.name)}</strong>${counts[s.id]?`<span class="sc-row-progress"><i style="width:${Math.min(100,Math.round(counts[s.id]/Math.max(1,s.cards)*100))}%"></i></span><span class="note">${esc(t('sc.rowOwned',counts[s.id],s.cards))}</span>`:''}<span class="note">${esc(day(s.released))} · ${esc(t('sets.cards',s.cards))}${c?` · ${esc(t('sets.chase'))}: ${esc(c[1])} ${esc(M(cad(c[4])))}`:''}</span>
  ${pk||etb||bx?`<span class="note">${[pk&&t('sets.pack')+' '+M(cad(pk[1])),etb&&t('sets.etb')+' '+M(cad(etb[1])),bx&&t('sets.box')+' '+M(cad(bx[1]))].filter(Boolean).map(esc).join(' · ')}</span>`:''}</span>
  <span class="sets-val"><span class="note">${esc(t('sets.value'))}</span><strong>${esc(M(cad(s.setValueUsd)))}</strong>${s.trend?`<span class="note">${trendHtml(s,['d30'])}</span>`:''}</span></button></li>`}).join('')||`<li class="empty">${esc(t('sets.none'))}</li>`}</ul>`;
 const sInput=$('setsSearch');sInput.oninput=()=>{query=sInput.value;const pos=sInput.selectionStart;list();const n=$('setsSearch');n.focus();n.setSelectionRange(pos,pos)};
 host.querySelectorAll('[data-series]').forEach(b=>b.onclick=()=>{series=b.dataset.series;query='';list()});
 host.querySelectorAll('[data-set]').forEach(b=>b.onclick=()=>detail(Number(b.dataset.set)));
}
async function detail(id){
 const host=$('setsView'),s=index.sets.find(x=>x.id===id);if(!s)return;
 if(open!==id){open=id;filter='all';rarity='';shown=BATCH}
 root.dispatchEvent(new CustomEvent('cardstead:set'));
 if(!setData||setData.id!==id){
  host.innerHTML=`<p class="note">${esc(t('sets.loading'))}</p>`;
  try{const r=await fetch(`${BASE()}/data/sets/${id}.json`,{cache:'no-cache'});setData=await r.json();setData.id=id}catch{host.innerHTML=`<p class="empty">${esc(t('sets.fail'))}</p>`;return}
 }
 render();root.scrollTo?.(0,0);
}
/** The checklist page of the open set: progress, money, filters and the card grid (drawn in batches as you scroll). */
function render(){
 hideSheet();const host=$('setsView'),s=index.sets.find(x=>x.id===open),SC=root.CardsteadSetCompletion;if(!s||!setData||!SC)return;
 const st=SC.get(),sum=SC.summary(setData.cards,st,s.id,mode,fx);
 const rarities=[...new Set(setData.cards.map(c=>c[3]).filter(Boolean))].sort();
 let cards=SC.sortCards(setData.cards,sort,st,s.id);
 if(filter==='missing')cards=cards.filter(c=>!SC.has(SC.ownedOf(st,s.id,c[0])));else if(filter==='owned')cards=cards.filter(c=>SC.has(SC.ownedOf(st,s.id,c[0])));
 if(rarity)cards=cards.filter(c=>c[3]===rarity);
 visible=cards;
 const chip=(attr,val,cur,label)=>`<button type="button" class="chip${cur===val?' on':''}" ${attr}="${esc(val)}">${esc(label)}</button>`;
 host.innerHTML=`<div class="page-bar"><button type="button" class="btn smallbtn" data-sets-back>← ${esc(t('sets.back'))}</button><button type="button" class="btn smallbtn" data-share>${esc(t('share.label'))}</button></div>
 <div class="sets-head">${s.logo&&root.CardsteadPics?root.CardsteadPics.img(s.logo,{cls:'pic sets-head-logo'}):''}<div><p class="ac-kind">${esc(seriesName(s.series,s.seriesName))} · ${esc(day(s.released))}${s.code?' · '+esc(s.code):''}</p><h2>${esc(s.name)}</h2>${isNum(cad(s.setValueUsd))&&s.setValueUsd>0?`<p class="note sets-worth">${esc(t('sets.value'))} <strong>${esc(M(cad(s.setValueUsd)))}</strong>${s.trend?' · '+trendHtml(s):''}</p>`:''}</div></div>
 <div class="panel sc-progress" id="scProgress">${progressHtml(sum)}</div>
 <div class="sc-tools">
  <div class="sets-sort" role="group">${chip('data-sc-filter','all',filter,t('sc.all'))}${chip('data-sc-filter','missing',filter,t('sc.missing'))}${chip('data-sc-filter','owned',filter,t('sc.owned'))}</div>
  <div class="sets-sort" role="group">${chip('data-sort','number',sort,t('sets.byNumber'))}${chip('data-sort','price',sort,t('sets.byPrice'))}${chip('data-sort','missing-price',sort,t('sc.missingPriciest'))}</div>
  <select data-sc-rarity aria-label="${esc(t('sc.rarity'))}"><option value="">${esc(t('sc.allRarities'))}</option>${rarities.map(r=>`<option${r===rarity?' selected':''}>${esc(r)}</option>`).join('')}</select>
 </div>
 <p class="note sc-hint">${esc(t('sc.hint'))}</p>
 <ul class="sets-grid sc-grid" id="scGrid"></ul><div id="scMore" class="sc-more"></div>`;
 host.querySelector('[data-sets-back]').onclick=()=>{if(root.CardsteadRoutes?.backTo('sets'))return;open=null;setData=null;list();root.dispatchEvent(new CustomEvent('cardstead:set'))};
 host.querySelectorAll('[data-sc-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.scFilter;shown=BATCH;render()});
 host.querySelectorAll('[data-sort]').forEach(b=>b.onclick=()=>{sort=b.dataset.sort;shown=BATCH;render()});
 host.querySelector('[data-sc-rarity]').onchange=e=>{rarity=e.target.value;shown=BATCH;render()};
 wireProgress();
 drawMore(true);
}
function progressHtml(sum){const SC=root.CardsteadSetCompletion;const chip=(attr,val,cur,label)=>`<button type="button" class="chip${cur===val?' on':''}" ${attr}="${esc(val)}">${esc(label)}</button>`;
 return `<div class="sc-modes" role="group" aria-label="${esc(t('sc.mode'))}">${chip('data-sc-mode','set',mode,t('sc.modeSet'))}${chip('data-sc-mode','master',mode,t('sc.modeMaster'))}</div>
  <p class="sc-count"><strong>${esc(t('sc.count',sum.owned,sum.total))}</strong> · ${esc(I()?I().pct(sum.pct/100).replace(/^\+/,''):sum.pct+'%')}${mode==='set'&&sum.secretTotal?` <span class="note">${esc(t('sc.secret',sum.secretOwned,sum.secretTotal))}</span>`:''}</p>
  <div class="sc-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${sum.pct}"><i style="width:${Math.min(100,sum.pct)}%"></i></div>
  <dl class="sc-money"><div><dt>${esc(t('sc.ownedValue'))}</dt><dd>${esc(M(sum.ownedValue))}</dd></div><div><dt>${esc(t('sc.missingValue'))}</dt><dd>${esc(M(sum.missingValue))}</dd></div><div><dt>${esc(t('sc.toComplete'))}</dt><dd><strong>${esc(M(sum.costToComplete))}</strong></dd></div></dl>
  <p class="note">${esc(t('sc.moneyRule',day(index.asOf)))}${sum.missingUnpriced?' '+esc(t('sc.unpriced',sum.missingUnpriced)):''}</p>
  <div class="row"><button type="button" class="btn smallbtn primary" data-sc-watch${sum.missing.length?'':' disabled'}>☆ ${esc(t('sc.watchMissing',Math.min(sum.missing.length,WATCH_MAX)))}</button><button type="button" class="btn smallbtn" data-sc-undo${SC.canUndo()?'':' disabled'}>↶ ${esc(t('sc.undo'))}</button></div>`}
function wireProgress(){const host=$('scProgress'),SC=root.CardsteadSetCompletion,s=index.sets.find(x=>x.id===open);if(!host||!s)return;
 host.querySelectorAll('[data-sc-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.scMode;try{root.localStorage.setItem('cardstead-set-mode-v1',mode)}catch{}render()});
 host.querySelector('[data-sc-undo]').onclick=()=>{if(SC.undo()){const y=root.scrollY;render();root.scrollTo?.(0,y)}};
 host.querySelector('[data-sc-watch]').onclick=()=>watchMissing(s,SC.summary(setData.cards,SC.get(),s.id,mode,fx));}
const BATCH=60,WATCH_MAX=150,EBAY_PER_VIEW=10;
let mode=(()=>{try{return root.localStorage.getItem('cardstead-set-mode-v1')==='master'?'master':'set'}catch{return 'set'}})();
let filter='all',rarity='',shown=BATCH,visible=[],setData=null,observer=null,ebayLeft=EBAY_PER_VIEW;
/** Draw the next batch of cards (and keep a sentinel to draw more on scroll): fast with 300+ cards. */
function drawMore(reset){
 const grid=$('scGrid'),more=$('scMore');if(!grid)return;
 if(reset){grid.innerHTML='';ebayLeft=EBAY_PER_VIEW}
 const from=grid.children.length,to=Math.min(visible.length,reset?shown:from+BATCH);
 grid.insertAdjacentHTML('beforeend',visible.slice(from,to).map(tile).join(''));
 shown=Math.max(shown,to);
 for(const li of [...grid.children].slice(from))wireTile(li);
 more.innerHTML=to<visible.length?`<p class="note">${esc(t('sc.showing',to,visible.length))}</p>`:'';
 observer?.disconnect();
 if(to<visible.length&&'IntersectionObserver' in root){observer=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting))drawMore(false)},{rootMargin:'600px'});observer.observe(more)}
 else if(to<visible.length){more.innerHTML+=`<button type="button" class="btn smallbtn" data-sc-more>${esc(t('sc.more'))}</button>`;more.querySelector('[data-sc-more]').onclick=()=>drawMore(false)}
}
function cardName(c){return String(c[1]).replace(/\s+-\s+[A-Z]*\d+[a-z]?\/?.*$/i,'')}
/** One card tile: picture, name, number, price with confidence, what you own. */
function tile(c){
 const SC=root.CardsteadSetCompletion,st=SC.get(),own=SC.ownedOf(st,open,c[0]),n=Object.values(own).reduce((a,q)=>a+q,0);
 const v=SC.cheapest(c),price=v?`<span class="pl-compact"><strong>${esc(M(cad(v.usd)))}</strong> <span class="pill ${v.confidence==='medium'?'gold':'red'} pl-conf" title="${esc(t(v.kind==='sold'?'sc.soldWhy':'sc.listingWhy'))}">${esc(t('pl.'+v.confidence))}</span></span>`:`<span class="sc-ebay" data-sc-ebay="${esc(c[0])}"><span class="note">${esc(t('sc.noPrice'))}</span></span>`;
 const secret=SC.isSecret(c[2]);
 return `<li class="sc-tile${n?' own':''}" data-sc-card="${esc(c[0])}"><button type="button" class="sc-tap" aria-haspopup="dialog" aria-label="${esc(cardName(c)+' '+c[2]+' · '+t('sc.details'))}">${img(c[0])}${n?`<span class="sc-check" aria-hidden="true">✓${n>1?' ×'+n:''}</span>`:''}</button>
  <span class="sets-card"><strong>${esc(cardName(c))}</strong><span class="note">${esc(c[2])} · ${esc(c[3])}${secret?' · '+esc(t('sc.secretTag')):''}</span>${price}
  ${n?`<span class="note sc-own">${esc(Object.entries(own).map(([p,q])=>q+'× '+p).join(' · '))}</span>`:''}</span>
  <button type="button" class="btn smallbtn sc-more-btn" data-sc-menu="${esc(c[0])}" aria-haspopup="dialog" aria-label="${esc(t('sc.menu'))}">⋯</button></li>`;
}
function wireTile(li){
 const id=Number(li.dataset.scCard),c=setData.cards.find(x=>x[0]===id),SC=root.CardsteadSetCompletion;if(!c)return;
 const btn=li.querySelector('.sc-tap');let timer=null,long=false;
 // Tap opens the card's details and prices; a long press (like ⋯) opens the menu: my set, Watchlist, quantities.
 btn.addEventListener('pointerdown',()=>{long=false;timer=setTimeout(()=>{long=true;menu(c)},500)});
 for(const ev of ['pointerup','pointerleave','pointercancel'])btn.addEventListener(ev,()=>clearTimeout(timer));
 btn.addEventListener('contextmenu',e=>e.preventDefault());
 btn.addEventListener('click',()=>{if(long){long=false;return}openCard(c)});
 li.querySelector('[data-sc-menu]').onclick=()=>menu(c);
 const eb=li.querySelector('[data-sc-ebay]');if(eb&&ebayLeft>0&&root.CardsteadEbayLive){ebayLeft--;const s=index.sets.find(x=>x.id===open);
  root.CardsteadEbayLive.render(eb,{name:cardName(c),number:c[2],set:s?.name||'',printing:'',grade:'raw',lang:'en'},{compact:true})}
}
/** Redraw one tile and the progress after a change (keeps the scroll position). */
function refreshTile(li,c){const tmp=doc.createElement('ul');tmp.innerHTML=tile(c);const nl=tmp.firstElementChild;li.replaceWith(nl);wireTile(nl);updateProgress()}
function updateProgress(){const box=$('scProgress'),SC=root.CardsteadSetCompletion;if(!box)return;box.innerHTML=progressHtml(SC.summary(setData.cards,SC.get(),open,mode,fx));wireProgress()}
/* ---------- The sheet at the bottom: card details, the ⋯ menu, quantities per printing (one at a time). ---------- */
// The sheet lives in <body>: the tab's own box is animated (a transform), which would pin a fixed sheet to the page's
// bottom instead of the screen's.
function sheetBox(){let b=$('scSheet');if(!b){b=doc.createElement('div');b.id='scSheet';b.className='sc-sheet';b.hidden=true;doc.body.appendChild(b)}return b}
function hideSheet(){const b=$('scSheet');if(b&&!b.hidden){b.hidden=true;b.innerHTML='';delete b.dataset.card}}
function showSheet(html,c){
 const box=sheetBox();box.innerHTML=html;box.hidden=false;box.dataset.card=c[0];
 box.querySelectorAll('[data-sc-close]').forEach(b=>b.onclick=()=>closeSheet(c));
 box.querySelector('[data-sc-close]')?.focus({preventScroll:true});
 return box;
}
/** Close the sheet and redraw the card's tile and the progress (what you own may have changed). */
function closeSheet(c){const box=$('scSheet');if(!box||box.hidden)return;hideSheet();
 const li=doc.querySelector(`[data-sc-card="${c[0]}"]`);if(li)refreshTile(li,c);else updateProgress();
 // Back to the card it was opened from, so the keyboard and screen readers keep their place.
 doc.querySelector(`[data-sc-card="${c[0]}"] button`)?.focus({preventScroll:true})}
// Tab stays inside the open sheet: what is behind it can't be used until it closes.
doc.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const box=$('scSheet');if(!box||box.hidden)return;
 const all=[...box.querySelectorAll('button:not(:disabled),a[href],input,select,[tabindex="0"]')].filter(x=>x.getClientRects().length),at=doc.activeElement;if(!all.length)return;
 if(!box.contains(at)||at===(e.shiftKey?all[0]:all.at(-1))){e.preventDefault();(e.shiftKey?all.at(-1):all[0]).focus()}});
doc.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const box=$('scSheet');if(!box||box.hidden||!setData)return;const c=setData.cards.find(x=>x[0]===Number(box.dataset.card));if(c)closeSheet(c)});
const ownsCard=c=>{const SC=root.CardsteadSetCompletion;return SC.has(SC.ownedOf(SC.get(),open,c[0]))};
/** TCGplayer ids of the cards already in the Watchlist (any printing). */
function watchedIds(){return new Set((root.pokeflipLedger?.getData?.()?.items||[]).filter(i=>!i.archived&&i.tcgplayerId).map(i=>i.tcgplayerId))}
/** "Add to my set" / "Remove from my set": ticks the usual printing, or clears every printing of the card (undo restores). */
function toggleSet(c){const SC=root.CardsteadSetCompletion,was=ownsCard(c);SC.apply(SC.toggle(SC.get(),open,c));
 if(!was){const sum=SC.summary(setData.cards,SC.get(),open,mode,fx);root.pokeflipToast?.(t('sc.addedSet',sum.owned,sum.total))}}
/** The buttons shared by the ⋯ menu and the details: my set, Watchlist, quantities (and details in the menu). */
function actions(c,{details=false}={}){const own=ownsCard(c),w=watchedIds().has(c[0]);
 return `<div class="sc-actions">
 <button type="button" class="btn${own?'':' primary'}" data-sc-act="set">${own?'✓ '+esc(t('sc.removeSet')):'＋ '+esc(t('sc.addSet'))}</button>
 <button type="button" class="btn" data-sc-act="watch"${w?' disabled':''}>${w?'★ '+esc(t('sc.inWatch')):'☆ '+esc(t('sc.addWatch'))}</button>
 <button type="button" class="btn" data-sc-act="qty">${esc(t('sc.variants'))}</button>
 ${details?`<button type="button" class="btn" data-sc-act="details">${esc(t('sc.details'))}</button>`:''}</div>`}
function wireActions(box,c,redraw){
 box.querySelector('[data-sc-act="set"]').onclick=()=>{toggleSet(c);redraw()};
 box.querySelector('[data-sc-act="watch"]').onclick=()=>{watchOne(c);redraw()};
 box.querySelector('[data-sc-act="qty"]').onclick=()=>sheet(c);
 const d=box.querySelector('[data-sc-act="details"]');if(d)d.onclick=()=>openCard(c);
}
const head=c=>`<div class="row spread"><strong>${esc(cardName(c))} · ${esc(c[2])}</strong><button type="button" class="btn smallbtn" data-sc-close>${esc(t('sc.done'))}</button></div>`;
/** The ⋯ menu (also a long press on the picture): add to my set, add to the Watchlist, quantities, details. */
function menu(c){
 const box=showSheet(`<div class="sc-sheet-card" role="dialog" aria-modal="true" aria-label="${esc(cardName(c))}">${head(c)}${actions(c,{details:true})}</div>`,c);if(!box)return;
 wireActions(box,c,()=>closeSheet(c));
}
/** Card details: bigger picture, set, number, rarity, price of every printing (with its confidence), what you own,
 *  the price history when Cardstead keeps one for this card, and the same actions as the ⋯ menu. */
function openCard(c){
 const SC=root.CardsteadSetCompletion,s=index.sets.find(x=>x.id===open),P=root.CardsteadPics;if(!SC||!s)return;
 const own=SC.ownedOf(SC.get(),open,c[0]),prs=SC.printings(c),priced=prs.some(p=>SC.priceOf(c,p));
 const pic=P?P.imgOr(`https://tcgplayer-cdn.tcgplayer.com/product/${Number(c[0])}_in_1000x1000.jpg`,{cls:'pic sc-detail-pic',alt:cardName(c)}):'';
 const rows=prs.map(p=>{const v=SC.priceOf(c,p);return `<li><span>${esc(p)}${own[p]?` <span class="pill green">${esc(t('cd.youOwn',own[p]))}</span>`:''}</span><span>${v?`<strong>${esc(M(cad(v.usd)))}</strong> <span class="pill ${v.confidence==='medium'?'gold':'red'} pl-conf" title="${esc(t(v.kind==='sold'?'sc.soldWhy':'sc.listingWhy'))}">${esc(t('pl.'+v.confidence))}</span>`:`<span class="note">${esc(t('sc.noPrice'))}</span>`}</span></li>`}).join('');
 const box=showSheet(`<div class="sc-sheet-card sc-detail" role="dialog" aria-modal="true" aria-label="${esc(cardName(c))}">${head(c)}
  <div class="sc-detail-top">${pic}<dl class="sc-facts">
   <div><dt>${esc(t('cd.set'))}</dt><dd>${esc(s.name)}</dd></div>
   <div><dt>${esc(t('cd.number'))}</dt><dd>${esc(c[2])}${SC.isSecret(c[2])?' · '+esc(t('sc.secretTag')):''}</dd></div>
   <div><dt>${esc(t('cd.rarity'))}</dt><dd>${esc(c[3]||'—')}</dd></div>
   <div><dt>${esc(t('cd.released'))}</dt><dd>${esc(day(s.released))}</dd></div></dl></div>
  <h3>${esc(t('cd.prices'))}</h3><ul class="sc-variants">${rows}</ul>
  ${priced?'':`<p class="sc-ebay" data-cd-ebay></p>`}
  <p class="note">${esc(t('cd.source',day(index.asOf),fx?fx.toFixed(4):'—'))}</p>
  <div class="sc-detail-chart" data-cd-chart></div>
  <div class="gr-box" data-cd-graded></div>
  ${actions(c)}</div>`,c);if(!box)return;
 // A larger picture where TCGplayer has one; the usual 200 px one otherwise.
 const im=box.querySelector('img.sc-detail-pic');if(im&&P)im.addEventListener('error',()=>{im.src=P.tcgSrc(c[0])},{once:true});
 wireActions(box,c,()=>{if(box.dataset.card===String(c[0]))openCard(c)});
 const eb=box.querySelector('[data-cd-ebay]');if(eb&&root.CardsteadEbayLive)root.CardsteadEbayLive.render(eb,{name:cardName(c),number:c[2],set:s.name,printing:'',grade:'raw',lang:'en'},{compact:true});
 chart(box.querySelector('[data-cd-chart]'),c);
 const best=SC.cheapest(c);root.CardsteadGraded?.render(box.querySelector('[data-cd-graded]'),{name:cardName(c),number:c[2],set:s.name,printing:best?best.printing:SC.defaultPrinting(c)},best&&best.kind==='sold'?cad(best.usd):null);
}
/** Price history of the card, one printing at a time (only cards Cardstead keeps a history for). */
async function chart(host,c){
 const G=root.CardsteadChart;if(!host||!G)return;const h=await G.load();if(!host.isConnected)return;
 const SC=root.CardsteadSetCompletion,keys=SC.printings(c).filter(p=>h?.series?.[c[0]+'|'+p]);
 if(!keys.length){host.innerHTML=`<p class="note">${esc(t('cd.noHistory'))}</p>`;return}
 const draw=p=>{host.innerHTML=`${keys.length>1?`<div class="chips" role="group">${keys.map(k=>`<button type="button" class="chip${k===p?' on':''}" data-cd-print="${esc(k)}">${esc(k)}</button>`).join('')}</div>`:''}<div class="g-wrap"></div>`;
  G.render(host.querySelector('.g-wrap'),h,c[0]+'|'+p);host.querySelectorAll('[data-cd-print]').forEach(b=>b.onclick=()=>draw(b.dataset.cdPrint))};
 const best=SC.cheapest(c);draw(best&&keys.includes(best.printing)?best.printing:keys[0]);
}
/** Quantities per printing for one card (from the ⋯ menu or the details). */
function sheet(c){
 const SC=root.CardsteadSetCompletion;
 const draw=()=>{const own=SC.ownedOf(SC.get(),open,c[0]);
  const box=showSheet(`<div class="sc-sheet-card" role="dialog" aria-modal="true" aria-label="${esc(cardName(c))}">${head(c)}
  <ul class="sc-variants">${SC.printings(c).map(p=>{const v=SC.priceOf(c,p),q=own[p]||0;return `<li><span>${esc(p)}${v?` <span class="note">${esc(M(cad(v.usd)))}</span>`:''}</span><span class="sc-step"><button type="button" class="btn smallbtn" data-sc-dec="${esc(p)}" aria-label="−">−</button><b>${q}</b><button type="button" class="btn smallbtn" data-sc-inc="${esc(p)}" aria-label="+">+</button></span></li>`}).join('')}</ul></div>`,c);if(!box)return;
  box.querySelectorAll('[data-sc-inc],[data-sc-dec]').forEach(b=>b.onclick=()=>{const p=b.dataset.scInc||b.dataset.scDec,cur=SC.ownedOf(SC.get(),open,c[0])[p]||0;SC.apply(SC.setQty(SC.get(),open,c[0],p,cur+(b.dataset.scInc?1:-1)));draw()});};
 draw();
}
/** A Watchlist entry for one card of the open set: exact printing, today's TCGplayer price. */
function watchEntry(s,c,p,v){const finish=/reverse/i.test(p)?'Reverse Holo':/holo/i.test(p)?'Holo':'Normal',edition=/1st/i.test(p)?'1st':/unlimited/i.test(p)?'unlimited':'';
 const market=v&&isNum(cad(v.usd))?{cad:Math.round(cad(v.usd)*100)/100,confidence:v.confidence,sources:[{name:'TCGplayer',kind:v.kind==='sold'?'sold':'asking',date:index.asOf}],at:new Date().toISOString(),from:'TCGplayer'}:null;
 return {name:cardName(c),setName:s.name,number:String(c[2]),lang:'en',finish,edition,grade:'raw',qty:1,market,tcgplayerId:c[0],tcgGroup:s.id,tcgPrint:p,image:root.CardsteadPics?.tcgSrc(c[0])||''}}
/** "Add to Watchlist" for one card: its cheapest printing (the one a set needs), once. */
function watchOne(c){const L=root.pokeflipLedger,s=index.sets.find(x=>x.id===open);if(!L?.addCard||!s||watchedIds().has(c[0]))return;
 const SC=root.CardsteadSetCompletion,v=SC.cheapest(c),p=v?v.printing:SC.defaultPrinting(c);
 try{const r=L.addCard(watchEntry(s,c,p,v));if(r)root.pokeflipToast?.(t('sc.watchedOne'))}catch{}}
/** Send the missing cards to the Watchlist (one tap, confirmed): exact printing, today's TCGplayer price. */
function watchMissing(s,sum){
 const L=root.pokeflipLedger;if(!L?.addCards)return;
 // The most valuable missing cards first (an unpriced card last), at most WATCH_MAX.
 const list=[...sum.missing].sort((a,b)=>(b.price?.usd??-1)-(a.price?.usd??-1)).slice(0,WATCH_MAX);if(!list.length||!confirm(t('sc.watchConfirm',list.length,s.name)))return;
 const r=L.addCards(list.map(m=>watchEntry(s,m.card,m.printing,m.price)));
 root.pokeflipToast?.(t(r.saved?'sc.watched':'mc.full',r.added));
}
async function show(){const host=$('setsView');if(!host)return;try{await load()}catch{host.innerHTML=`<p class="empty">${esc(t('sets.fail'))}</p>`;return}open?detail(open):list()}
root.addEventListener('cardstead:show',e=>{hideSheet();if(e.detail==='sets')show()});
root.addEventListener('cardstead:lang',()=>{if(root.CardsteadNav?.current?.()==='sets')show()});
root.addEventListener('cardstead:sets-changed',()=>{if(root.CardsteadNav?.current?.()==='sets')show()});
core.show=show;
// Page addresses (routes.js): which set is open, and opening one from a link.
core.current=()=>open;
/** The web page of the open set, in the language shown ('' for the list, or before the sets are read). */
core.sharePath=()=>{const slug=open&&index?slugMap(index.sets).get(open):'';return slug?pagePath(I()?.lang?.()==='fr'?'fr':'en',slug):''};
core.title=()=>index?.sets.find(x=>x.id===open)?.name||'';core.select=id=>{if(open!==id){open=null;setData=null;if(id){open=id;filter='all';rarity='';shown=BATCH}}};
})(typeof window!=='undefined'?window:globalThis);
