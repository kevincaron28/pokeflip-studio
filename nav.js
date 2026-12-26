/* Cardstead navigation: four tabs (Prices, Drops, My cards, Settings) with a row of chips for the pages
 * inside each tab.
 * - window.go (app.js) is wrapped so tab highlight, chips and page loaders follow every navigation.
 * - Hidden .tab-legacy buttons keep the old per-page loaders (Pack value, eBay deals, Sealed) working.
 * - Restock power tools fold into one "Advanced" section; My area & stores moves to Settings. */
(function(root){'use strict';
const GROUPS=[
 {id:'prices',tab:'prices',pages:['prices','product','sets','packs','trade'],chips:[['prices','chip.find'],['sets','chip.sets'],['trade','chip.trade'],['packs','chip.packs']]},
 {id:'watch',tab:'restock',pages:['restock','calendar','deals'],chips:[['restock','chip.watches'],['calendar','chip.calendar'],['deals','chip.ebay']]},
 // Cards you own or want, with prices and alerts (owner decision, 25 Nov 2026: replaces the portfolio, scanner, lots and sales).
 {id:'mycards',tab:'mycards',pages:['mycards'],chips:[]},
 {id:'settings',tab:'settings',pages:['settings','help','deal','ebay','sealed'],chips:[['settings','chip.settings'],['help','chip.help'],['|','chip.advanced'],['deal','chip.deal'],['ebay','chip.ebaySold'],['sealed','chip.sealed']]},
];
const groupOf=page=>GROUPS.find(g=>g.pages.includes(page))||GROUPS[0];
// Restock panels that are power tools: folded into one Advanced section (matched by their heading).
const ADVANCED=[/^Canadian restock sources/i,/^Follow a region/i,/^Check Canadian retailers now/i,/^Record a stock check/i,/^Recent stock observations/i];
// The manual alerts inbox folds away too, but stays in sight once it holds saved alerts.
const IDLE=[[/^Unified alerts inbox/i,'pokeflip-alert-hub-v1']];
const unused=key=>{try{return !JSON.parse(root.localStorage.getItem(key)||'[]').length}catch{return false}};
const core={GROUPS,groupOf,ADVANCED};
root.CardsteadNav=core;
if(typeof module!=='undefined'&&module.exports)module.exports=core;
const doc=root.document;if(!doc)return;
const $=id=>doc.getElementById(id);
const I=()=>root.CardsteadI18n;
let current='prices';

function chips(page){
 const host=$('subnav');if(!host)return;const g=groupOf(page),t=k=>I()?I().t(k):k;
 host.hidden=!g.chips.length;
 host.innerHTML=g.chips.map(([p,k])=>p==='|'?`<span class="chip-label">${t(k)}</span>`:`<button type="button" class="chip${p===page||(page==='product'&&p==='prices')?' on':''}" data-page="${p}"${p===page?' aria-current="page"':''}>${t(k)}</button>`).join('');
}
function highlight(page){
 const g=groupOf(page);
 doc.querySelectorAll('.tabs .tab').forEach(b=>{const on=b.dataset.tab===g.tab;b.classList.toggle('on',on);b.setAttribute('aria-current',on?'page':'false')});
 doc.body.dataset.group=g.id;doc.body.dataset.page=page;
}
function after(page){
 current=page;
 const legacy=doc.querySelector(`.tab-legacy[data-tab="${page}"]`);if(legacy)legacy.dispatchEvent(new MouseEvent('click',{bubbles:true}));
 highlight(page);chips(page);
 root.dispatchEvent(new CustomEvent('cardstead:show',{detail:page}));
}
function show(page){root.go(page)}
function foldRestock(){
 const sec=$('restock');if(!sec||$('restockAdvanced'))return;
 const det=doc.createElement('details');det.id='restockAdvanced';det.className='panel advanced';
 const sum=doc.createElement('summary');sum.dataset.i18n='w.advanced';sum.textContent='Advanced restock tools';det.append(sum);
 for(const panel of [...sec.querySelectorAll(':scope > .panel')]){const h=panel.querySelector('h2');const title=h?h.textContent.trim():'';if(ADVANCED.some(re=>re.test(title))||IDLE.some(([re,key])=>re.test(title)&&unused(key)))det.append(panel)}
 sec.append(det);
 // "Record check" on a watch opens the folded form first.
 sec.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&/Record check/.test(b.textContent))det.open=true},true);
 const area=$('areaPanel'),settings=$('settings');if(area&&settings)settings.insertBefore(area,settings.querySelector('.panel'));
}
// Settings: reading material (sorting guide, limitations, checkout tips) folds into one "Help & tips".
const HELP=[/^Beginner.s physical sorting system/i,/^Current limitations/i,/^Fast checkout tips/i];
function foldSettings(){
 const sec=$('settings');if(!sec||$('settingsHelp'))return;
 const det=doc.createElement('details');det.id='settingsHelp';det.className='panel advanced';
 const sum=doc.createElement('summary');sum.dataset.i18n='s.help';sum.textContent='Help & tips';det.append(sum);
 for(const panel of [...sec.querySelectorAll('.panel')]){const h=panel.querySelector('h2');if(h&&HELP.some(re=>re.test(h.textContent.trim())))det.append(panel)}
 if(det.children.length>1)sec.append(det);
}
// Watch form: product and max price first; format (detected from the name), language, area (from My area),
// quantity, shop limit and Shopify link under "More options". Product names come from the catalog as you type.
function simplifyWatchForm(){
 const form=$('restockWatchForm');if(!form||$('restockMore'))return;
 const grid=form.querySelector('.grid2');if(!grid)return;
 const det=doc.createElement('details');det.id='restockMore';det.className='form-more';
 const sum=doc.createElement('summary');sum.dataset.i18n='w.more';sum.textContent='More options';
 const inner=doc.createElement('div');inner.className='grid2';det.append(sum,inner);
 for(const id of ['restockFormat','restockLanguage','restockArea','restockQuantity','restockLimit','restockAutoUrl']){const f=$(id)?.closest('.grid2 > div');if(f)inner.append(f)}
 grid.after(det);
 const P=root.CardsteadStorePrefs,area=$('restockArea');
 if(P&&area&&(!area.value||/^Montérégie \/ Canada$/.test(area.value))){const p=P.get();const label=[p.city,(P.QC_REGIONS.find(r=>r[0]===p.region)||[])[1]].filter(Boolean).join(', ');area.value=label||(p.province==='QC'?'Québec':'Canada')}
 const input=$('restockProduct');
 if(input&&!$('restockCatalog')){const dl=doc.createElement('datalist');dl.id='restockCatalog';doc.body.append(dl);input.setAttribute('list','restockCatalog');
  root.addEventListener('cardstead:show',async e=>{if(e.detail!=='restock'||dl.options.length)return;try{await root.CardsteadProduct?.ensure?.()}catch{}
   const items=(root.CardsteadProduct?.items?.()||[]).filter(x=>x.kind==='sealed');dl.replaceChildren(...items.map(x=>{const o=doc.createElement('option');o.value=x.name;return o}))})}
}
/** On the old Vercel address only: ask people to carry their data to the new one (docs/CLOUDFLARE-MOVE.md, step 2).
 * Local data is kept per address, so the new site starts empty until a backup is imported or cloud sync is used. */
const OLD_HOST='pokeflip-studio.vercel.app';
function movedNotice(){
 const box=$('movedNotice');if(!box||root.location?.hostname!==OLD_HOST||root.PokeFlipNative?.isNative)return;
 box.hidden=false;$('movedExport')?.addEventListener('click',()=>$('backupTop')?.click());
}
core.OLD_HOST=OLD_HOST;
function init(){
 movedNotice();
 if(typeof root.go!=='function')return;
 foldSettings();simplifyWatchForm();
 const orig=root.go;
 root.go=function(page){orig(page);after(page)};
 doc.addEventListener('click',e=>{const c=e.target.closest('#subnav [data-page],[data-page-link]');if(c){e.preventDefault();show(c.dataset.page||c.dataset.pageLink)}});
 foldRestock();
 const sel=$('uiLanguage');if(sel&&I()){sel.value=I().lang();sel.onchange=()=>I().set(sel.value)}
 root.addEventListener('cardstead:lang',()=>{chips(current);I()?.apply()});
 I()?.apply();
 show('prices');
}
core.show=show;core.current=()=>current;
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',init);else init();
})(typeof window!=='undefined'?window:globalThis);
