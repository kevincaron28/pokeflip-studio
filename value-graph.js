/* Cardstead collection value graph, on My cards (4.11.0).
 * - Once a day (after the daily price check, and when My cards opens) Cardstead writes the total CA$ value of your
 *   cards on this device: quantity × today's price, for ungraded cards with a price (graded cards have no sold-price
 *   source, cards marked Not confirmed are left out). One point per day; a later check the same day replaces it.
 * - Points live in the existing value history ('pokeflip-portfolio-v2'), which the JSON backup and the cloud backup
 *   already carry. New points are marked src:'watchlist'; older points from the removed portfolio pages are not drawn.
 * - Before the first recorded day, the line is filled from Cardstead's daily TCGplayer price history only when every
 *   priced card has one (cards added from a set page that Cardstead follows). Otherwise it starts on the first day
 *   recorded here: no invented points, and a partial history is never passed off as the whole collection.
 * - The graph needs 2 points; until then it says how many days it has.
 */
(function(root){'use strict';
const isNum=v=>typeof v==='number'&&Number.isFinite(v);
const KEY='pokeflip-portfolio-v2',SRC='watchlist',MAX=366,DAY=86400000;
const RANGES={d30:30,d90:90,y1:365};

/** Cards that count toward the total: not removed, not waiting in Review, ungraded. Pure. */
function counted(items){return (items||[]).filter(i=>i&&!i.archived&&i.category!=='review'&&(!i.grade||i.grade==='raw'))}
/** Today's total: {cad, cards (copies with a price), unpriced (copies without)}. Pure. */
function total(items){
 let cad=0,cards=0,unpriced=0;
 for(const i of counted(items)){const q=Number.isInteger(i.qty)&&i.qty>0?i.qty:1;if(isNum(i.market?.cad)){cad+=i.market.cad*q;cards+=q}else unpriced+=q}
 return {cad:Math.round(cad*100)/100,cards,unpriced};
}
/** Local calendar date YYYY-MM-DD. */
function day(now=Date.now()){const d=new Date(now);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
/** Adds or replaces today's point in the history; keeps other entries (older kinds too), sorted, at most 366. Pure. */
function record(history,snap,date){
 const list=(Array.isArray(history)?history:[]).filter(h=>h&&typeof h.date==='string'&&isNum(h.value));
 if(!snap||!isNum(snap.cad)||snap.cad<0||!snap.cards)return list.slice(-MAX);
 const point={date,value:snap.cad,src:SRC,cards:snap.cards};
 const rest=list.filter(h=>!(h.date===date&&h.src===SRC));
 // Another kind of point on the same date (from the removed portfolio pages) gives way: one value per day.
 return rest.filter(h=>h.date!==date).concat(point).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0).slice(-MAX);
}
/** Price history key of a card added from a set page (TCGplayer product and printing); others have none. Pure. */
function historyKey(i){return i&&i.tcgplayerId&&i.tcgPrint&&(!i.grade||i.grade==='raw')?i.tcgplayerId+'|'+i.tcgPrint:null}
/** Earlier days from the daily TCGplayer history, only when every priced card has a history. Pure.
 *  Returns [{date, value}] (CA$ at each day's Bank of Canada rate), [] when any priced card has none. */
function backfill(items,ph){
 const list=counted(items).filter(i=>isNum(i.market?.cad));if(!list.length||!ph?.series||!Array.isArray(ph.dates))return [];
 const keys=list.map(historyKey);if(keys.some(k=>!k||!ph.series[k]))return [];
 const out=[];
 for(let d=0;d<ph.dates.length;d++){const fx=ph.fx?.[d];if(!isNum(fx))continue;let usd=0,ok=true;
  for(let n=0;n<list.length;n++){const v=ph.series[keys[n]][d];if(!isNum(v)){ok=false;break}usd+=v*(Number.isInteger(list[n].qty)&&list[n].qty>0?list[n].qty:1)}
  if(ok)out.push({date:ph.dates[d],value:Math.round(usd*fx*100)/100,est:true})}
 return out;
}
/** Points to draw for the last `days` days: recorded points, with estimated ones only before the first recorded day. Pure. */
function points(history,est,days,now=Date.now()){
 const mine=(history||[]).filter(h=>h&&h.src===SRC&&isNum(h.value));
 const first=mine.length?mine[0].date:'9999-12-31';
 const all=(est||[]).filter(e=>e.date<first).concat(mine);
 const from=now-days*DAY;
 return all.map(p=>({date:p.date,t:Date.parse(p.date+'T12:00:00Z'),cad:p.value,est:!!p.est})).filter(p=>isNum(p.t)&&p.t>=from);
}

const core={KEY,SRC,MAX,RANGES,counted,total,day,record,historyKey,backfill,points};
root.CardsteadValueGraph=core;
if(typeof module!=='undefined'&&module.exports)module.exports=core;
const doc=root.document;if(!doc)return;

const I=()=>root.CardsteadI18n,t=(k,...a)=>I()?I().t(k,...a):k,M=v=>I()?I().money(v):'CA$'+Number(v).toFixed(2);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function read(){try{const v=JSON.parse(root.localStorage.getItem(KEY)||'[]');return Array.isArray(v)?v:[]}catch{return []}}
function write(list){try{root.localStorage.setItem(KEY,JSON.stringify(list));return true}catch{return false}}
/** Writes today's point from the saved cards. Returns the history. */
function save(){const L=root.pokeflipLedger;if(!L)return read();const snap=total(L.getData().items),h=record(read(),snap,day());if(snap.cards)write(h);return h}
let range='d30',est=[],estFor='';
async function estimates(items){
 const sig=counted(items).map(i=>(historyKey(i)||i.id)+':'+i.qty).join();if(sig===estFor)return est;estFor=sig;
 const G=root.CardsteadChart;est=G?.load?backfill(items,await G.load().catch(()=>null)):[];return est;
}
/** The graph panel in My cards (host: an element mycards.js renders). */
async function render(host){
 if(!host)return;const L=root.pokeflipLedger;if(!L)return;
 const items=L.getData().items,now=total(items);if(!counted(items).length){host.innerHTML='';return}
 const history=save(),e=await estimates(items);if(!host.isConnected)return;
 const pts=points(history,e,RANGES[range]),G=root.CardsteadChart;
 const recorded=history.filter(h=>h.src===SRC).length,first=pts[0],last=pts[pts.length-1];
 const change=pts.length>=2&&first.cad>0?(last.cad-first.cad)/first.cad:null;
 const chips=Object.keys(RANGES).map(r=>`<button type="button" class="chip${r===range?' on':''}" data-vg-range="${r}" aria-pressed="${r===range}">${esc(t('vg.'+r))}</button>`).join('');
 host.innerHTML=`<div class="panel vg-panel"><div class="g-head"><h2>${esc(t('vg.title'))}</h2>${pts.length>=2?`<div class="chips" role="group" aria-label="${esc(t('vg.title'))}">${chips}</div>`:''}</div>
  <p class="g-change ${change!==null&&change<0?'g-down':'g-up'}"><strong>${esc(M(now.cad))}</strong> <span>${esc(t('vg.cards',now.cards))}${change!==null?' · '+esc(I()?I().pct(change):Math.round(change*100)+'%')+' · '+esc(t('vg.'+range)):''}</span></p>
  ${pts.length>=2&&G?G.svg(pts,{w:640,h:200}):`<p class="g-empty">${esc(t('vg.notEnough',recorded))}</p>`}
  <p class="note g-source">${esc(t('vg.how'))}${now.unpriced?' '+esc(t('vg.unpriced',now.unpriced)):''}${pts.some(p=>p.est)?' '+esc(t('vg.estimated')):''}</p></div>`;
 host.querySelectorAll('[data-vg-range]').forEach(b=>b.onclick=()=>{range=b.dataset.vgRange;render(host)});
}
// After the daily price check, today's point is written even if My cards is not open.
root.addEventListener('cardstead:prices',()=>{try{save()}catch{}});
core.render=render;core.save=save;core.read=read;
})(typeof window!=='undefined'?window:globalThis);
