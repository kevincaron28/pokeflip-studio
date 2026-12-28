/* Graded copies of a card: what PSA, BGS and CGC copies are listed for on ebay.ca, next to the ungraded price.
 * - Source: ebay-live.js (the exact card and the exact grade, at least 3 listings, the median without the extremes).
 *   Asking prices, never sales: no free source of graded sale prices exists, and nothing is estimated from the raw price.
 * - One eBay lookup per grade, only when it is tapped; a price already read in the last 6 hours shows at once.
 * - "3.2× the ungraded price" compares that asking price with the card's own price, to help decide about grading. */
(function(root){'use strict';
const isNum=v=>typeof v==='number'&&Number.isFinite(v);
const GRADES=['PSA 10','PSA 9','PSA 8','BGS 9.5','CGC 10'];
/** The same card, graded: what ebay-live.js looks up. A search text written for the ungraded card is not reused. Pure. */
function copyOf(card,grade){return {name:card.name,number:card.number||'',set:card.set||'',printing:card.printing||'',lang:card.lang||'en',grade}}
/** How many times the ungraded price, rounded to 0.1 (whole from 10 up); null without both prices. Pure. */
function times(ask,raw){if(!isNum(ask)||!isNum(raw)||raw<=0||ask<=0)return null;const x=ask/raw;return x>=10?Math.round(x):Math.round(x*10)/10}
const core={GRADES,copyOf,times};
root.CardsteadGraded=core;
if(typeof module!=='undefined'&&module.exports)module.exports=core;
if(!root.document)return;

const I=()=>root.CardsteadI18n,t=(k,...a)=>I()?I().t(k,...a):k;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Draw the block in `host`. raw: the ungraded price in CA$, or null. */
core.render=(host,card,raw=null)=>{
 const E=root.CardsteadEbayLive;if(!host||!E||!card?.name)return;
 host.innerHTML=`<h3${host.closest('[role=dialog]')?'':' aria-level="2"'}>${esc(t('gr.title'))}</h3><ul class="gr-list">${GRADES.map(g=>`<li data-gr="${g}"><strong>${g}</strong><span class="gr-price"></span></li>`).join('')}</ul><p class="note">${esc(t('gr.note'))}</p>`;
 const draw=(li,r)=>{const x=times(r?.live?.cad,raw);li.querySelector('.gr-price').innerHTML=E.html(r,{compact:true})+(x?` <span class="note">${esc(t('gr.times',x.toLocaleString(I()?.lang?.()==='fr'?'fr-CA':'en-CA')))}</span>`:'')};
 host.querySelectorAll('[data-gr]').forEach(li=>{
  const c=copyOf(card,li.dataset.gr),have=E.cached(c),slot=li.querySelector('.gr-price');
  if(have){draw(li,{state:'ok',live:have});return}
  slot.innerHTML=`<button type="button" class="btn smallbtn" aria-label="${esc(li.dataset.gr+' · '+t('el.check'))}">${esc(t('el.check'))}</button>`;
  slot.firstElementChild.onclick=async()=>{slot.innerHTML=`<span class="note" role="status">${esc(t('el.loading'))}</span>`;const r=await E.get(c);if(li.isConnected)draw(li,r)};
 });
};
})(typeof window!=='undefined'?window:globalThis);
