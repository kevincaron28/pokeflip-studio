/* Cardstead import from other apps (4.11.0): Collectr, TCGplayer and Cardstead/other CSV files, on My cards.
 * - Reads the export file on the device (nothing is uploaded) and works out its kind from the column names.
 * - Each row is matched to one exact card in Cardstead's daily set data (TCGplayer sets): the set by name, then the
 *   TCGplayer product id when the file has one, else the card number, and the card name must agree.
 * - A row is added as a confirmed card only when the set, the card and the printing are all certain. Anything
 *   unclear (unknown set, number that fits no card or several, name that disagrees, printing not stated when the card
 *   has several, language other than English or French) is added as Not confirmed (Review): kept, never priced or
 *   alerted until the person checks it. Rows with no name or a bad quantity are skipped and counted.
 * - Prices paid are imported only when the column says CAD: other apps keep amounts in the currency of the account,
 *   and a US amount read as CA$ would show a wrong gain.
 * - Column names come from the apps' public exports as of December 2026; they vary between versions, so several
 *   spellings are accepted for each field.
 */
(function(root){'use strict';
const isNum=v=>typeof v==='number'&&Number.isFinite(v);
const MAX_ROWS=5000;

/** CSV text to rows. Quoted fields, doubled quotes, commas and line breaks inside quotes, a BOM. Pure. */
function parseCsv(text){
 text=String(text||'').replace(/^\ufeff/,'');const rows=[];let row=[],field='',quote=false;
 for(let j=0;j<text.length;j++){const ch=text[j];
  if(ch==='"'){if(quote&&text[j+1]==='"'){field+='"';j++}else quote=!quote}
  else if(ch===','&&!quote){row.push(field);field=''}
  else if((ch==='\n'||ch==='\r')&&!quote){if(ch==='\r'&&text[j+1]==='\n')j++;row.push(field);if(row.some(x=>x.trim()))rows.push(row);row=[];field=''}
  else field+=ch}
 row.push(field);if(row.some(x=>x.trim()))rows.push(row);return rows;
}
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();
const head=s=>norm(s).replace(/ /g,'');
/** Accepted column names for each field (compared without spaces, case or accents). */
const COLUMNS={
 name:['productname','name','cardname','simplename','card','title'],
 set:['set','setname','expansion','edition','group'],
 number:['cardnumber','number','collectornumber','no','num'],
 qty:['quantity','qty','count','totalquantity','amount'],
 printing:['printing','variance','variant','finish','foil','printingtype'],
 condition:['condition','cardcondition'],
 language:['language','lang'],
 grade:['grade','grading','gradedcondition'],
 productId:['productid','tcgplayerid','tcgplayerproductid','tcgproductid'],
 paidCad:['paidcadeach','paidcad','costcad','averagecostpaidcad','purchasepricecad'],
 category:['category','productline','game']
};
/** Which app the file comes from, from its column names. Pure. */
function detect(headers){
 const h=headers.map(head);
 if(h.includes('portfolioname')||(h.includes('productname')&&h.includes('variance')))return 'collectr';
 if(h.includes('productid')||h.includes('tcgplayerid')||h.includes('simplename'))return 'tcgplayer';
 if(h.includes('cardid')&&h.includes('qty'))return 'cardstead';
 return 'csv';
}
function columnIndex(headers){const h=headers.map(head),out={};for(const [k,names] of Object.entries(COLUMNS)){const n=names.map(x=>h.indexOf(x)).find(i=>i>=0);out[k]=n===undefined?-1:n}return out}
const LANG=v=>{const s=norm(v);if(!s||/^(en|eng|english|anglais)$/.test(s))return 'en';if(/^(fr|fra|fre|french|francais)$/.test(s))return 'fr';return 'other'};
const COND=v=>{const s=norm(v);if(!s||/near mint|^nm|mint/.test(s))return 'Near Mint';if(/light|^lp|excellent/.test(s))return 'Lightly Played';if(/moder|^mp|good/.test(s))return 'Moderately Played';if(/heav|^hp|played/.test(s))return 'Heavily Played';if(/damag|poor|^dmg/.test(s))return 'Damaged';return 'Near Mint'};
/** A grade as Cardstead keeps it ("PSA 10"), or 'raw'. Pure. */
function grade(v){const m=String(v||'').toUpperCase().match(/\b(PSA|BGS|CGC|SGC|TAG|ACE)\s*-?\s*(\d{1,2}(?:\.5)?)\b/);return m&&Number(m[2])<=10?m[1]+' '+m[2]:'raw'}
/** The file's rows as plain records, with the rows that cannot be read counted. Pure. */
function rows(text){
 const all=parseCsv(text);if(all.length<2)return {kind:null,records:[],skipped:0,error:'empty'};
 const headers=all[0],c=columnIndex(headers),kind=detect(headers);
 if(c.name<0)return {kind,records:[],skipped:all.length-1,error:'columns'};
 const get=(r,k)=>c[k]>=0?String(r[c[k]]??'').trim():'';const records=[];let skipped=0;
 for(const r of all.slice(1,MAX_ROWS+1)){
  const cat=norm(get(r,'category'));if(cat&&!/pokemon/.test(cat)){skipped++;continue}
  const name=get(r,'name'),qRaw=get(r,'qty'),qty=qRaw===''?1:Number(qRaw);
  if(!name||!Number.isInteger(qty)||qty<1||qty>100000){skipped++;continue}
  const paid=get(r,'paidCad'),pid=Number(get(r,'productId'));
  records.push({name,set:get(r,'set'),number:get(r,'number'),qty,printing:get(r,'printing'),condition:COND(get(r,'condition')),
   lang:LANG(get(r,'language')),grade:grade(get(r,'grade')),productId:Number.isInteger(pid)&&pid>0?pid:null,
   paid:paid!==''&&Number.isFinite(Number(paid.replace(/[$\s]/g,'')))&&Number(paid.replace(/[$\s]/g,''))>=0?Number(paid.replace(/[$\s]/g,'')):null})}
 return {kind,records,skipped,over:Math.max(0,all.length-1-MAX_ROWS)};
}
/** Set names compared loosely: no code prefix ("SV: ", "SWSH12: "), no "Pokemon", accents or punctuation. Pure. */
function setKey(s){return norm(String(s||'').replace(/^[A-Za-z]{1,5}\d{0,3}[a-z]?\s*:\s*/,'')).replace(/\bpokemon\b/g,'').replace(/\s+/g,' ').trim()}
/** The set of the daily data that the row names, or null (unknown or two sets with that name). Pure. */
function findSet(index,name){
 const k=setKey(name);if(!k)return null;const hits=(index?.sets||[]).filter(s=>setKey(s.name)===k);
 return hits.length===1?hits[0]:null;
}
/** Card number as written on the card, without leading zeros: "004/102" -> "4/102", "TG05" stays. Pure. */
function numKey(n){return String(n||'').trim().toUpperCase().replace(/\s+/g,'').split('/').map(p=>p.replace(/^0+(?=\d)/,'')).join('/')}
const firstWord=s=>norm(String(s||'').replace(/\s+-\s+.*$/,'').replace(/\(.*?\)/g,'')).split(' ')[0]||'';
/** Card name agrees: same first word (Pikachu, Charizard...), accents and punctuation ignored. Pure. */
function sameName(a,b){const x=firstWord(a),y=firstWord(b);return !!x&&x===y}
/** The printing the row asks for, among the card's printings (keys of its prices); null when unclear. Pure. */
function printingFor(card,raw){
 const own=Object.keys(card?.[4]||{}).concat(Object.keys(card?.[5]||{})).filter((v,i,a)=>a.indexOf(v)===i);
 const want=norm(raw);
 if(!want)return own.length===1?own[0]:null;
 const label=/reverse/.test(want)?'reverse holofoil':/1st|first/.test(want)?(/holo|foil/.test(want)?'1st edition holofoil':'1st edition'):/holo|foil/.test(want)?'holofoil':/normal|non ?foil|regular|unlimited/.test(want)?'normal':want;
 const hit=own.find(p=>norm(p)===label)||own.find(p=>norm(p)===want);
 return hit||null;
}
/** The set's cards by product id and by number, built once per set (a file can have thousands of rows). */
const LOOKUP=new WeakMap();
function lookup(data){
 let l=LOOKUP.get(data);if(l)return l;l={id:new Map(),full:new Map(),front:new Map()};
 const put=(m,k,c)=>{const a=m.get(k);if(a)a.push(c);else m.set(k,[c])};
 for(const c of data.cards){if(!l.id.has(c[0]))l.id.set(c[0],c);const n=numKey(c[2]);put(l.full,n,c);put(l.front,n.split('/')[0],c)}
 LOOKUP.set(data,l);return l;
}
/** The name a card gets in the Watchlist: no number, but its mention stays, or two versions would read the same. Pure. */
function shownName(s){const m=String(s).match(/^(.*?)\s+-\s+[A-Z]*\d+[a-z]?\/?.*?(\s*\(.*)?$/i);return m?m[1]+(m[2]||''):String(s)}
/** Whole card name without its number: "Pikachu - 025/165 (Poke Ball Pattern)" -> "pikachu poke ball pattern". Pure. */
function fullName(s){return norm(String(s||'').replace(/\s+-\s+[A-Z]*\d+[a-z]?(\/[A-Z]*\d+)?(?=\s|$)/i,''))}
/** One card among several with the same number and first name (Poke Ball Pattern, Prerelease...): the one whose whole
 *  name is the row's. A row with no such mention is the plain card only when it states a printing that none of the
 *  others come in: an app may leave the mention out. Pure. */
function exactName(cards,rec){
 const want=fullName(rec.name),hit=cards.filter(c=>fullName(c[1])===want);if(hit.length!==1)return null;
 if(/[([]/.test(rec.name))return hit[0];
 return norm(rec.printing)&&!cards.some(c=>c!==hit[0]&&printingFor(c,rec.printing))?hit[0]:null;
}
/** Matches one record to a card of its set. {status:'ok'|'review', card, printing, why}. Pure. */
function match(rec,set,data){
 if(rec.lang==='other')return {status:'review',why:'language'};
 if(!set||!data?.cards)return {status:'review',why:'set'};
 let card=null;const at=lookup(data);
 if(rec.productId)card=at.id.get(rec.productId)||null;
 if(!card){const n=numKey(rec.number);if(!n)return {status:'review',why:'number'};
  const byNum=(n.includes('/')?at.full:at.front).get(n)||[];
  const named=byNum.filter(c=>sameName(c[1],rec.name));
  card=named.length===1?named[0]:exactName(named,rec);if(!card)return {status:'review',why:named.length?'version':byNum.length?'name':'number'}}
 else if(!sameName(card[1],rec.name))return {status:'review',why:'name'};
 const printing=printingFor(card,rec.printing);if(!printing)return {status:'review',card,why:'printing'};
 return {status:'ok',card,printing};
}
/** A My cards entry for a record (sets.js watchEntry fields), confirmed or for Review. Pure. */
function entry(rec,set,m,usdToCad,now=Date.now()){
 const card=m.card,name=card?shownName(card[1]):rec.name;
 const p=m.printing||rec.printing||'',finish=/reverse/i.test(p)?'Reverse Holo':/holo|foil/i.test(p)?'Holo':'Normal',edition=/1st|first/i.test(p)?'1st':'';
 const e={name,setName:set?set.name:rec.set,number:card?String(card[2]):rec.number,lang:rec.lang==='fr'?'fr':'en',finish,edition,grade:rec.grade,
  condition:rec.condition,qty:rec.qty,paid:isNum(rec.paid)?rec.paid:'',review:m.status!=='ok'};
 if(m.status==='ok'){e.tcgplayerId=card[0];e.tcgGroup=set.id;e.tcgPrint=m.printing;e.image=root.CardsteadPics?.tcgSrc?.(card[0])||'';
  const sold=card[4]?.[m.printing],mid=card[5]?.[m.printing],usd=isNum(sold)?sold:isNum(mid)?mid:null;
  if(usd!==null&&usdToCad>0&&rec.grade==='raw')e.market={cad:Math.round(usd*usdToCad*100)/100,confidence:isNum(sold)?'medium':'low',sources:[{name:'TCGplayer',kind:isNum(sold)?'sold':'asking'}],at:new Date(now).toISOString(),from:'TCGplayer'}}
 return e;
}
/** Plans the whole import: loads each named set once (loadSet(id) -> set data). Returns {kind, ok, review, skipped, entries, reasons}. */
async function plan(text,{index,loadSet,usdToCad,now=Date.now()}){
 const r=rows(text);if(r.error)return {kind:r.kind,error:r.error,ok:0,review:0,skipped:r.skipped,entries:[],reasons:{}};
 const cache=new Map(),entries=[],reasons={};let ok=0,review=0;
 for(const rec of r.records){
  const set=findSet(index,rec.set);let data=null;
  if(set){if(!cache.has(set.id))cache.set(set.id,await Promise.resolve(loadSet(set.id)).catch(()=>null));data=cache.get(set.id)}
  const m=match(rec,set,data);if(m.status==='ok')ok++;else{review++;reasons[m.why]=(reasons[m.why]||0)+1}
  entries.push(entry(rec,set,m,usdToCad,now))}
 return {kind:r.kind,ok,review,skipped:r.skipped,over:r.over,entries,reasons,paidSkipped:r.records.length>0&&r.records.every(x=>x.paid===null)};
}
const core={parseCsv,detect,rows,grade,setKey,findSet,numKey,sameName,printingFor,shownName,match,entry,plan,COLUMNS,MAX_ROWS};
root.CardsteadImport=core;
if(typeof module!=='undefined'&&module.exports)module.exports=core;
const doc=root.document;if(!doc)return;

const I=()=>root.CardsteadI18n,t=(k,...a)=>I()?I().t(k,...a):k;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BASE=()=>root.PokeFlipNative&&root.PokeFlipNative.isNative?'https://cardstead.kcaron.top':'.';
async function getJson(path){const r=await fetch(BASE()+path);if(!r.ok)throw Error(String(r.status));return r.json()}
let pending=null,busy=false;
/** The import panel inside My cards. */
function html(){
 if(busy)return `<div class="panel mc-import" id="mcImport"><p class="note">${esc(t('im.reading'))}</p></div>`;
 if(!pending)return '';
 if(pending.error)return `<div class="panel mc-import" id="mcImport"><p class="alert">${esc(t('im.err.'+pending.error))}</p><div class="row"><button type="button" class="btn smallbtn" data-im-cancel="1">${esc(t('mc.cancel'))}</button></div></div>`;
 const why=Object.entries(pending.reasons).map(([k,n])=>t('im.why.'+k,n)).join(' · ');
 return `<div class="panel mc-import" id="mcImport"><h2>${esc(t('im.title.'+pending.kind))}</h2>
  <ul class="note"><li>${esc(t('im.ok',pending.ok))}</li>${pending.review?`<li>${esc(t('im.review',pending.review))}${why?' ('+esc(why)+')':''}</li>`:''}${pending.skipped?`<li>${esc(t('im.skipped',pending.skipped))}</li>`:''}${pending.over?`<li>${esc(t('im.over',MAX_ROWS,pending.over))}</li>`:''}${pending.paidSkipped&&pending.kind!=='cardstead'?`<li>${esc(t('im.noPaid'))}</li>`:''}</ul>
  <div class="row">${pending.entries.length?`<button type="button" class="btn primary" data-im-add="1">${esc(t('im.add',pending.entries.length))}</button>`:''}<button type="button" class="btn" data-im-cancel="1">${esc(t('mc.cancel'))}</button></div></div>`;
}
async function read(file,render){
 busy=true;pending=null;render();
 try{const text=await file.text(),index=await getJson('/data/sets/index.json');
  const data=root.CardsteadPackEv?.loadData?await root.CardsteadPackEv.loadData().catch(()=>null):root.CardsteadPackData;
  pending=await plan(text,{index,loadSet:id=>getJson('/data/sets/'+id+'.json'),usdToCad:data?.fx?.usdToCad})}
 catch{pending={error:'read',reasons:{}}}
 busy=false;render();
}
/** Adds the planned cards with one save. Returns the number added (merged duplicates count as added); when the device has
 *  no room for them, nothing is added and the panel says so. */
function add(){
 const L=root.pokeflipLedger;if(!pending||!L?.addCards)return 0;
 const r=L.addCards(pending.entries);if(!r.saved){pending={error:'full',reasons:{}};return 0}
 const n=r.added+r.merged,ok=pending.ok;pending=null;
 root.pokeflipToast?.(t('im.done',n));
 // A good moment: cards came over and most were matched (app-actions.js asks for a rating once).
 if(ok>=5)root.dispatchEvent(new Event('cardstead:good-moment'));
 setTimeout(()=>root.CardsteadCollection?.refresh?.(),800);
 return n;
}
function cancel(){pending=null;busy=false}
core.html=html;core.read=read;core.add=add;core.cancel=cancel;core.active=()=>busy||!!pending;
})(typeof window!=='undefined'?window:globalThis);
