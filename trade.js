/* Trade check (Prices > Trade check): is this trade fair? What you give on one side, what you get on the other, in CA$.
 * - Any card or sealed product of the Prices search. Ungraded cards: the market value (recent sales, Near Mint English
 *   copy), lowered for a played card with the same shares as eBay deals (an estimate). Graded cards: the eBay.ca asking
 *   price of that exact grade (one lookup when the grade is picked). Sealed products: the market value.
 * - A price you type replaces Cardstead's. Something without a price is never counted as zero: the check then says it
 *   can't tell. "Even" is within 5% of the bigger side.
 * - The trade stays on this device (localStorage) until it is cleared; market values are read again on each visit. */
(function(root){'use strict';
const isNum=v=>typeof v==='number'&&Number.isFinite(v);
const EVEN=0.05,MAX=40,KEY='cardstead-trade-v1';
const SHARE={NM:1,LP:.8,MP:.65,HP:.45,DMG:.3};
const CONDITION={NM:'Near Mint',LP:'Lightly Played',MP:'Moderately Played',HP:'Heavily Played',DMG:'Damaged'};
const SIDES=['give','get'];
const round=v=>Math.round((v+Number.EPSILON)*100)/100;
/** Price of one copy: {cad, how: 'yours'|'asking'|'estimate'|'sold'}, or null when it is not known. Pure. */
function unit(line){
 if(isNum(line.manual))return {cad:line.manual,how:'yours'};
 if(line.kind==='card'&&line.state in SHARE)return isNum(line.market)?{cad:round(line.market*SHARE[line.state]),how:line.state==='NM'?'sold':'estimate'}:null;
 if(line.kind==='card')return isNum(line.ask)?{cad:line.ask,how:'asking'}:null;
 return isNum(line.market)?{cad:line.market,how:'sold'}:null;
}
/** One side: {cad, unpriced, soft}. soft: some of it is an asking price, an estimate or your own price. Pure. */
function side(lines,cash){
 let cad=isNum(cash)?cash:0,unpriced=0,soft=false;
 for(const l of lines||[]){const u=unit(l);if(!u){unpriced++;continue}cad+=u.cad*l.qty;if(u.how!=='sold')soft=true}
 return {cad:round(cad),unpriced,soft,empty:!(lines||[]).length&&!(cash>0)};
}
/** The answer: {give, get, diff, share, code: 'empty'|'unknown'|'even'|'ahead'|'behind'}. diff > 0: you get more. Pure. */
function check(trade){
 const give=side(trade.give,trade.giveCash),get=side(trade.get,trade.getCash),diff=round(get.cad-give.cad),big=Math.max(get.cad,give.cad),share=big>0?Math.abs(diff)/big:0;
 const code=give.empty||get.empty?'empty':give.unpriced||get.unpriced?'unknown':share<=EVEN?'even':diff>0?'ahead':'behind';
 return {give,get,diff,share,code};
}
/** Saved data made safe: known fields only, bad lines dropped. Pure. */
function clean(x){
 const num=v=>isNum(v)&&v>=0&&v<1e7?v:null,cash=v=>num(v)||0;
 const line=l=>l&&typeof l==='object'&&/^(card|sealed):\d+/.test(l.ref)&&l.name?{ref:String(l.ref).slice(0,80),kind:l.ref.startsWith('card')?'card':'sealed',pid:Number(/:(\d+)/.exec(l.ref)[1]),name:String(l.name).slice(0,160),sub:String(l.sub||'').slice(0,160),
  market:num(l.market),state:l.state in SHARE||/^(PSA|BGS|CGC) \d{1,2}(\.5)?$/.test(l.state)?l.state:'NM',ask:num(l.ask),manual:num(l.manual),qty:Number.isInteger(l.qty)&&l.qty>0&&l.qty<1000?l.qty:1,
  query:l.query&&typeof l.query==='object'?{name:String(l.query.name||''),number:String(l.query.number||''),set:String(l.query.set||''),printing:String(l.query.printing||'')}:null}:null;
 const lines=a=>(Array.isArray(a)?a:[]).map(line).filter(Boolean).slice(0,MAX);
 return {give:lines(x?.give),get:lines(x?.get),giveCash:cash(x?.giveCash),getCash:cash(x?.getCash)};
}
const swap=t=>({give:t.get,get:t.give,giveCash:t.getCash,getCash:t.giveCash});
const core={SHARE,EVEN,unit,side,check,clean,swap};
root.CardsteadTrade=core;
if(typeof module!=='undefined'&&module.exports)module.exports=core;
const doc=root.document;if(!doc)return;

const $=id=>doc.getElementById(id);
const I=()=>root.CardsteadI18n,t=(k,...a)=>I()?I().t(k,...a):k,M=v=>I()?I().money(v):'CA$'+Number(v).toFixed(2);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const P=()=>root.CardsteadProduct;
let trade=clean((()=>{try{return JSON.parse(root.localStorage.getItem(KEY)||'null')}catch{return null}})()),drawn=false,timer=null;
const save=()=>{try{root.localStorage.setItem(KEY,JSON.stringify(trade))}catch{}};
const grades=()=>root.CardsteadGraded?.GRADES||[];

function lineHtml(l,s,i){
 const u=unit(l),at=`data-td-side="${s}" data-td-i="${i}"`;
 const why=u?t('td.how.'+u.how):l.waiting?t('el.loading'):t('td.noPrice');
 return `<li class="td-line"><div class="td-top">${root.CardsteadPics?root.CardsteadPics.imgOr(root.CardsteadPics.tcgSrc(l.pid),{cls:'pic prod-pic'}):''}<span class="prod-main"><strong>${esc(l.name)}</strong><span class="note">${esc(l.sub)}</span></span>
  <button type="button" class="btn smallbtn" ${at} data-td-remove aria-label="${esc(t('td.remove',l.name))}">✕</button></div>
  <div class="td-fields">${l.kind==='card'?`<label>${esc(t('td.state'))}<select ${at} data-td-state>${Object.keys(SHARE).map(k=>`<option value="${k}"${l.state===k?' selected':''}>${esc(t('mc.cond.'+CONDITION[k]))}</option>`).join('')}${grades().map(g=>`<option${l.state===g?' selected':''}>${g}</option>`).join('')}</select></label>`:''}
  <label>${esc(t('mc.qty'))}<input type="number" min="1" max="999" step="1" inputmode="numeric" value="${l.qty}" ${at} data-td-qty></label>
  <label>${esc(t('td.yours'))}<input type="number" min="0" step="0.01" inputmode="decimal" value="${isNum(l.manual)?l.manual:''}" placeholder="${esc(t('mc.optional'))}" ${at} data-td-manual></label></div>
  <p class="td-price">${u?`<strong>${esc(M(u.cad*l.qty))}</strong> `:''}<span class="note">${esc(why)}${u&&l.qty>1?' · '+esc(t('td.each',M(u.cad))):''}</span></p></li>`;
}
function drawSide(s){
 $('tdList-'+s).innerHTML=trade[s].map((l,i)=>lineHtml(l,s,i)).join('')||`<li class="note">${esc(t('td.none'))}</li>`;
}
function drawResult(){
 const r=check(trade),box=$('tdResult');
 for(const s of SIDES)$('tdSum-'+s).textContent=M(r[s].cad);
 const pct=Math.round(r.share*100),n=r.give.unpriced+r.get.unpriced;
 const text=r.code==='empty'?t('td.empty'):r.code==='unknown'?t('td.unknown',n):r.code==='even'?t('td.even',M(Math.abs(r.diff))):t('td.'+r.code,M(Math.abs(r.diff)),pct);
 box.className='panel td-result td-'+r.code;
 box.innerHTML=`<p class="td-verdict" role="status"><strong>${esc(text)}</strong></p>${r.code==='ahead'||r.code==='behind'?`<p class="note">${esc(t(r.code==='ahead'?'td.evenGive':'td.evenAsk',M(Math.abs(r.diff))))}</p>`:''}${(r.give.soft||r.get.soft)&&r.code!=='empty'?`<p class="note">${esc(t('td.soft'))}</p>`:''}`;
}
function changed(s){save();if(s)drawSide(s);drawResult()}
/** The asking price of a graded line, read once when the grade is picked. */
async function readAsk(s,l){
 const E=root.CardsteadEbayLive,G=root.CardsteadGraded;if(!E||!G||!l.query)return;
 l.waiting=true;changed(s);const state=l.state,r=await E.get(G.copyOf(l.query,state));
 if(l.state!==state)return;delete l.waiting;l.ask=r?.live&&isNum(r.live.cad)?r.live.cad:null;changed(trade[s].includes(l)?s:null);
}
function add(s,it){
 if(trade[s].length>=MAX)return;const g=P().graded(it),c=it.card||{},value=g?null:P().valueCad(it);
 const l=clean({give:[{ref:P().refOf({...it,grade:'raw'}),name:it.name,sub:[it.set,it.printing].filter(Boolean).join(' · '),market:isNum(value)?round(value):null,state:g?it.grade:'NM',qty:1,
  query:it.kind==='card'?{name:c.name||it.name,number:c.number,set:it.set,printing:it.printing}:null}]}).give[0];
 if(!l)return;const same=trade[s].find(x=>x.ref===l.ref&&x.state===l.state&&!isNum(x.manual));
 if(same)same.qty++;else trade[s].push(l);
 changed(s);if(!same&&!(l.state in SHARE))readAsk(s,l);
}
function results(s){
 const q=$('tdFind-'+s).value,box=$('tdFound-'+s);if(q.trim().length<2){box.innerHTML='';return}
 const found=P().search(P().items()||[],q,6);
 box.innerHTML=found.length?`<ul class="prod-list">${found.map(it=>{const v=P().valueCad(it);return `<li><button type="button" class="prod-row td-found" data-td-add="${esc(P().refOf(it))}" data-td-side="${s}"><span class="prod-main"><strong>${esc(it.name)}</strong><span class="note">${esc([it.set,it.printing,P().graded(it)?it.grade:''].filter(Boolean).join(' · '))}</span></span><span>${isNum(v)?esc(M(v)):'—'}</span></button></li>`}).join('')}</ul>`:`<p class="note">${esc(t('prices.none'))}</p>`;
}
function draw(){
 drawn=true;
 $('tradeView').innerHTML=`<div id="tdResult"></div><div class="td-sides">${SIDES.map(s=>`<div class="panel"><div class="row spread"><h2>${esc(t('td.'+s))}</h2><strong id="tdSum-${s}"></strong></div>
  <label class="field" for="tdFind-${s}">${esc(t('td.add'))}</label><input id="tdFind-${s}" type="search" autocomplete="off" placeholder="${esc(t('td.addHint'))}"><div id="tdFound-${s}"></div>
  <ul class="td-list" id="tdList-${s}"></ul>
  <label class="field" for="tdCash-${s}">${esc(t('td.cash'))}</label><input id="tdCash-${s}" type="number" min="0" step="1" inputmode="decimal" value="${trade[s+'Cash']||''}" placeholder="0"></div>`).join('')}</div>
  <div class="row"><button type="button" class="btn" id="tdSwap">⇄ ${esc(t('td.swap'))}</button><button type="button" class="btn" id="tdClear">${esc(t('td.clear'))}</button></div>
  <p class="note">${esc(t('td.note'))}</p>`;
 for(const s of SIDES){drawSide(s);
  $('tdFind-'+s).oninput=()=>{clearTimeout(timer);timer=setTimeout(async()=>{await P().ensure();results(s);await P().loadCards();results(s)},200)};
  $('tdCash-'+s).oninput=e=>{const v=Number(e.target.value);trade[s+'Cash']=v>0&&v<1e7?v:0;changed()}}
 $('tdSwap').onclick=()=>{trade=swap(trade);save();draw()};
 $('tdClear').onclick=()=>{trade=clean(null);save();draw()};
 drawResult();
}
/** Market values again from today's data (the saved ones can be days old). */
async function refresh(){
 const all=[...trade.give,...trade.get];if(!all.length)return;
 await P().ensure();if(all.some(l=>l.kind==='card'))await P().loadCards();
 for(const l of all){const it=P().find(P().items(),l.ref),v=it?P().valueCad(it):null;if(isNum(v))l.market=round(v)}
 save();for(const s of SIDES)if($('tdList-'+s))drawSide(s);if($('tdResult'))drawResult();
}
function init(){
 const host=$('tradeView');if(!host)return;
 host.addEventListener('click',e=>{
  const a=e.target.closest('[data-td-add]');if(a){const it=P().find(P().items(),a.dataset.tdAdd);if(it){add(a.dataset.tdSide,it);const f=$('tdFind-'+a.dataset.tdSide);f.value='';$('tdFound-'+a.dataset.tdSide).innerHTML='';f.focus({preventScroll:true})}return}
  const x=e.target.closest('[data-td-remove]');if(x){trade[x.dataset.tdSide].splice(Number(x.dataset.tdI),1);changed(x.dataset.tdSide)}
 });
 host.addEventListener('change',e=>{
  const el=e.target,s=el.dataset.tdSide,l=s&&trade[s][Number(el.dataset.tdI)];if(!l)return;
  if('tdState' in el.dataset){l.state=el.value;l.ask=null;delete l.waiting;changed(s);if(!(l.state in SHARE))readAsk(s,l)}
  else if('tdQty' in el.dataset){const n=Math.floor(Number(el.value));l.qty=n>0&&n<1000?n:1;changed(s)}
  else if('tdManual' in el.dataset){const v=el.value.trim()===''?null:Number(el.value);l.manual=v!==null&&v>=0&&v<1e7?v:null;changed(s)}
 });
 root.addEventListener('cardstead:show',e=>{if(e.detail!=='trade')return;if(!drawn)draw();refresh()});
 root.addEventListener('cardstead:lang',()=>{if(drawn)draw()});
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',init);else init();
})(typeof window!=='undefined'?window:globalThis);
