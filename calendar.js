/* Drops > Coming drops: upcoming sets and sealed products with their release dates.
 * Sources: data/release-calendar.json (TCGplayer presale products and their estimated release dates, rebuilt daily by
 * tools/build-sets.mjs) and data/official-releases.json (hand-kept official announcements with links). When both give a
 * date and they differ, both are shown. Release dates are when stores may sell; Canadian shops can be a day or two off. */
(function(root){'use strict';
const isNum=v=>typeof v==='number'&&Number.isFinite(v);
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
/** Releases grouped by set: TCGplayer products + the official entry for that set, soonest first. Pure. */
function releases(cal,official,today=new Date().toISOString().slice(0,10)){
 const by=new Map();
 for(const i of cal?.items||[]){if(i.date<today)continue;const k=norm(i.set);if(!by.has(k))by.set(k,{set:i.set,code:i.code,tcgDate:i.date,products:[]});const r=by.get(k);if(i.date<r.tcgDate)r.tcgDate=i.date;r.products.push(i)}
 for(const o of official?.releases||[]){if(o.date<today)continue;const k=norm(o.set);if(!by.has(k))by.set(k,{set:o.set,code:'',tcgDate:null,products:[]});by.get(k).official=o}
 const out=[...by.values()].map(r=>({...r,date:r.official?.date||r.tcgDate,dateDiffers:!!(r.official&&r.tcgDate&&r.official.date!==r.tcgDate)}));
 return out.sort((a,b)=>a.date.localeCompare(b.date)||a.set.localeCompare(b.set));
}
const FORMAT={pack:'pack',box:'box',etb:'etb',bundle:'bundle',collection:'collection',tin:'tin'};
const ORDER=['etb','box','bundle','pack','etb-pc','bnb','blister','tin','collection'];
/** The next main set for the Drops countdown: the soonest upcoming set that is a real set (not TCGplayer's
 *  "Miscellaneous" group), shown until its release day. {set, date, daysLeft, official, products} or null. Pure. */
function nextSet(cal,official,today=new Date().toISOString().slice(0,10)){
 const r=releases(cal,official,today).find(x=>!/^miscellaneous/i.test(x.set)&&x.products.length);
 if(!r)return null;
 const daysLeft=Math.round((Date.parse(r.date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
 const rank=k=>{const i=ORDER.indexOf(k);return i<0?ORDER.length:i};
 const products=r.products.slice().sort((a,b)=>rank(a.kind)-rank(b.kind)||a.name.localeCompare(b.name));
 return {set:r.set,date:r.date,daysLeft,official:r.official||null,products};
}
/** The watch a one-tap Watch makes: the presale price in CA$ (rounded up) as the max, in your area. Pure. */
function watchFor(p,fx,area,max){
 const cad=isNum(p.marketUsd)&&isNum(fx)?Math.ceil(p.marketUsd*fx):null,ceiling=isNum(max)&&max>0?Math.round(max*100)/100:cad;
 if(!(ceiling>0))return null;
 return {product:p.name,format:FORMAT[p.kind]||'any',ceiling,language:'en',region:String(area||'Canada').slice(0,90)};
}
const core={releases,nextSet,watchFor,FORMAT};
root.CardsteadCalendar=core;
if(typeof module!=='undefined'&&module.exports)module.exports=core;
const doc=root.document;if(!doc)return;
const $=id=>doc.getElementById(id);
const I=()=>root.CardsteadI18n,t=(k,...a)=>I()?I().t(k,...a):k,M=v=>I()?I().money(v):'$'+Number(v).toFixed(2);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BASE=()=>root.PokeFlipNative&&root.PokeFlipNative.isNative?'https://cardstead.kcaron.top':'.';
const day=d=>{const x=Date.parse(d+'T12:00:00Z');return Number.isFinite(x)?new Date(x).toLocaleDateString(I()?.lang?.()==='fr'?'fr-CA':'en-CA',{weekday:'long',year:'numeric',month:'long',day:'numeric',timeZone:'UTC'}):d};
let cache=null;
async function load(){if(cache)return cache;const get=async p=>{try{const r=await fetch(BASE()+p,{cache:'no-cache'});return r.ok?await r.json():null}catch{return null}};
 const [cal,official]=await Promise.all([get('/data/release-calendar.json'),get('/data/official-releases.json')]);
 const d=root.CardsteadPackEv?.loadData?await root.CardsteadPackEv.loadData().catch(()=>null):root.CardsteadPackData;
 cache={cal,official,fx:d?.fx?.usdToCad??null};return cache}
async function render(){
 const host=$('calendarView');if(!host)return;const {cal,official,fx}=await load();
 if(!cal&&!official){host.innerHTML=`<p class="empty">${esc(t('cal.fail'))}</p>`;return}
 const list=releases(cal,official);
 host.innerHTML=`<p class="note">${esc(t('cal.source'))}</p>`+(list.length?list.map(r=>{const o=r.official;
  const status=o?`<span class="pill ${o.status==='confirmed'?'green':'gold'}">${esc(t(o.status==='confirmed'?'cal.confirmed':'cal.announced'))}</span>`:`<span class="pill">${esc(t('cal.estimate'))}</span>`;
  return `<article class="panel cal-item"><div class="cal-head"><div><p class="ac-kind">${esc(day(r.date))}</p><h2>${esc(r.set)}</h2></div>${status}</div>
  ${r.dateDiffers?`<p class="note">${esc(t('cal.differs',day(o.date),day(r.tcgDate)))}</p>`:''}
  ${o?.prerelease?`<p class="note">${esc(t('cal.prerelease',day(o.prerelease)))}</p>`:''}
  ${o?.note?`<p class="note">${esc(I()?.lang?.()==='fr'&&o.noteFr||o.note)}</p>`:''}
  ${o?.sources?.length?`<p class="note">${esc(t('cal.sources'))} ${o.sources.map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a>`).join(' · ')}</p>`:''}
  ${r.products.length?`<ul class="prod-list">${r.products.map(p=>{const cad=isNum(p.marketUsd)&&isNum(fx)?p.marketUsd*fx:null,fmt=FORMAT[p.kind];
   return `<li><div class="prod-row has-pic">${(root.CardsteadPics?root.CardsteadPics.imgOr(root.CardsteadPics.tcgSrc(p.productId),{cls:'pic prod-pic'}):'')}<span class="prod-main"><strong>${esc(p.name)}</strong><span class="note">${[p.date!==r.date?t('cal.tcgDate',day(p.date)):'',cad?t('cal.presale',M(cad)):''].filter(Boolean).map(esc).join(' · ')}</span></span>
   <span class="prod-val">${fmt&&cad?`<button type="button" class="btn smallbtn" data-cal-watch="${esc(p.productId)}">${esc(t('cal.watch'))}</button>`:''}<a class="btn smallbtn" href="https://www.tcgplayer.com/product/${encodeURIComponent(p.productId)}" target="_blank" rel="noopener noreferrer">TCGplayer</a></span></div></li>`}).join('')}</ul>`:`<p class="note">${esc(t('cal.noProducts'))}</p>`}</article>`}).join(''):`<p class="empty">${esc(t('cal.none'))}</p>`);
 host.querySelectorAll('[data-cal-watch]').forEach(b=>b.onclick=()=>{const p=cal.items.find(i=>String(i.productId)===b.dataset.calWatch);const W=root.PokeFlipRestock;if(!p||!W?.addWatch)return;
  try{W.addWatch({product:p.name,format:FORMAT[p.kind],ceiling:Math.ceil(p.marketUsd*fx),language:'en'});b.textContent=t('cal.watching');b.disabled=true}catch(e){b.textContent=e.message}});
}
root.addEventListener('cardstead:show',e=>{if(e.detail==='calendar')render()});
root.addEventListener('cardstead:lang',()=>{if(root.CardsteadNav?.current?.()==='calendar')render()});
core.render=render;
/* ---------- Drops: countdown to the next set ---------- */
const norm2=s=>norm(s);
function watchedNames(){return new Set((root.PokeFlipRestock?.watches?.()||[]).map(w=>norm2(w.product)))}
function area(){const P=root.CardsteadStorePrefs;if(!P)return 'Canada';const p=P.get(),reg=(P.QC_REGIONS||[]).find(r=>r[0]===p.region)||(root.PokeFlipShops?.REGIONS||[]).map(r=>[r.id,r.name]).find(r=>r[0]===p.region);
 return [p.city,reg&&reg[1],(P.PROVINCES||[]).find(r=>r[0]===p.province)?.[1]].filter(Boolean).join(', ')||'Canada'}
let cdMsg='';
async function countdown(){
 const sec=$('restock');if(!sec)return;const {cal,official,fx}=await load();const n=nextSet(cal,official);
 let el=$('setCountdown');
 if(!n){if(el)el.hidden=true;return}
 if(!el){el=doc.createElement('div');el.id='setCountdown';el.className='panel countdown';el.dataset.noTranslate='';const intro=sec.querySelector(':scope > p.muted');if(intro)intro.after(el);else sec.prepend(el)}
 const o=n.official,watched=watchedNames();
 const when=n.daysLeft>0?t('cd2.days',n.daysLeft):t('cd2.today');
 const status=o?t(o.status==='confirmed'?'cal.confirmed':'cal.announced'):t('cal.estimate');
 el.hidden=false;
 el.innerHTML=`<div class="cal-head"><div><p class="ac-kind">${esc(t('cd2.next'))}</p><h2>${esc(n.set)}</h2></div><span class="pill ${o?.status==='confirmed'?'green':'gold'}">${esc(status)}</span></div>
  <p class="cd2-count"><strong>${esc(when)}</strong> <span class="note">${esc(day(n.date))}</span></p>
  ${o?.prerelease?`<p class="note">${esc(t('cal.prerelease',day(o.prerelease)))}</p>`:''}
  <p class="note">${esc(t('cd2.how',area()))}</p>
  <ul class="prod-list">${n.products.map(p=>{const cad=isNum(p.marketUsd)&&isNum(fx)?p.marketUsd*fx:null,on=watched.has(norm2(p.name));
   return `<li><div class="prod-row has-pic">${(root.CardsteadPics?root.CardsteadPics.imgOr(root.CardsteadPics.tcgSrc(p.productId),{cls:'pic prod-pic'}):'')}<span class="prod-main"><strong>${esc(p.name)}</strong><span class="note">${esc(cad?t('cal.presale',M(cad)):t('cd2.noPrice'))}</span></span>
   <span class="prod-val">${on?`<span class="pill green">✓ ${esc(t('cal.watching'))}</span>`:cad?`<button type="button" class="btn smallbtn primary" data-cd2-watch="${esc(p.productId)}">${esc(t('cal.watch'))}</button>`:`<input type="number" min="1" step="1" inputmode="decimal" class="cd2-max" data-cd2-max="${esc(p.productId)}" placeholder="${esc(t('cd2.max'))}" aria-label="${esc(t('cd2.maxFor',p.name))}"><button type="button" class="btn smallbtn" data-cd2-watch="${esc(p.productId)}">${esc(t('cal.watch'))}</button>`}</span></div></li>`}).join('')}</ul>
  <p class="cd2-msg note" aria-live="polite">${esc(cdMsg)}</p>
  <p><button type="button" class="btn smallbtn" data-cd2-all>${esc(t('cd2.all'))}</button></p>`;
 el.querySelector('[data-cd2-all]').onclick=()=>root.CardsteadNav?.show('calendar');
 el.querySelectorAll('[data-cd2-watch]').forEach(b=>b.onclick=()=>{const p=n.products.find(i=>String(i.productId)===b.dataset.cd2Watch),W=root.PokeFlipRestock,msg=el.querySelector('.cd2-msg');if(!p||!W?.addWatch)return;
  const input=el.querySelector(`[data-cd2-max="${CSS.escape(b.dataset.cd2Watch)}"]`),w=watchFor(p,fx,area(),input?Number(input.value):null);
  if(!w){msg.textContent=cdMsg=t('cd2.needMax');input?.focus();return}
  try{cdMsg=t('cd2.added',p.name,M(w.ceiling));W.addWatch(w)}catch(e){cdMsg=e.message}msg.textContent=cdMsg;countdown()});
}
core.countdown=countdown;
root.addEventListener('cardstead:show',e=>{if(e.detail==='restock')countdown()});
root.addEventListener('cardstead:lang',()=>{if($('setCountdown'))countdown()});
// Saves happen often (every check): redraw only when the watched products change.
let cdWatched='';
root.addEventListener('pokeflip:saved',()=>{const sig=[...watchedNames()].sort().join('|');if(sig===cdWatched)return;cdWatched=sig;if($('setCountdown')&&!$('restock')?.classList.contains('hidden'))countdown()});
if($('restock')&&!$('restock').classList.contains('hidden'))countdown();
})(typeof window!=='undefined'?window:globalThis);
