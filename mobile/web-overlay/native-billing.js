/* Android app only (build-web.mjs adds this file to mobile/www; the website and PWA never load it).
 * "Remove ads": a one-time Google Play purchase (owner, 4 Dec 2026: no close button on ads, supporters turn them off).
 * - Google Play is the record: asked at every start; the answer is kept on the phone for offline starts.
 * - Nothing shows until Play offers the product (Play Console), and only in Settings, never on or next to the ad.
 * - native-ads.js shows no banner and asks no ad consent for someone who owns it. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.CardsteadBilling=api;})(typeof window!=='undefined'?window:undefined,function(root){
'use strict';
const PRODUCT='remove_ads',TYPE='inapp',SAVED='cardstead-noads';
const TEXT={
 en:{title:'Remove ads',intro:'Pay once to remove the ad banner. It supports Cardstead; every feature stays free.',buy:'Remove ads · {price}',restore:'Restore purchase',owned:'Ads are removed. Thank you for supporting Cardstead!',failed:'The purchase did not go through. If you paid, tap Restore purchase.',nothing:'Google Play shows no earlier purchase for this account.'},
 fr:{title:'Retirer les publicités',intro:'Un seul paiement pour retirer la bannière publicitaire. Ça soutient Cardstead; toutes les fonctions restent gratuites.',buy:'Retirer les publicités · {price}',restore:'Restaurer l’achat',owned:'Les publicités sont retirées. Merci de soutenir Cardstead!',failed:'L’achat n’a pas été complété. Si tu as payé, touche Restaurer l’achat.',nothing:'Google Play ne montre aucun achat antérieur pour ce compte.'}
};
/** A paid purchase of the product: Google Play's "1" is paid, "2" is still pending. */
function owns(purchases){return (purchases||[]).some(p=>p.productIdentifier===PRODUCT&&String(p.purchaseState??'1')==='1')}

/** The state and the actions; `store` is the NativePurchases plugin, `storage` a localStorage. */
function createBilling({store,storage,onChange=()=>{}}){
 const read=()=>{try{return storage?.getItem(SAVED)==='1'}catch{return false}};
 let state={owned:read(),price:null,busy:false,note:''};
 const set=patch=>{state={...state,...patch};onChange(state)};
 function keep(owned){
  try{owned?storage?.setItem(SAVED,'1'):storage?.removeItem(SAVED)}catch{}
  if(owned!==state.owned)set({owned});
 }
 /** Asks Play what is owned and offered. A question that fails (offline) changes nothing; a refund brings ads back. */
 async function refresh(){
  try{keep(owns((await store.getPurchases({productType:TYPE})).purchases))}catch{}
  if(state.owned)return state;
  try{
   if((await store.isBillingSupported()).isBillingSupported){
    const {products}=await store.getProducts({productIdentifiers:[PRODUCT],productType:TYPE});
    set({price:products?.find(p=>p.identifier===PRODUCT)?.priceString??null});
   }
  }catch{}
  return state;
 }
 async function act(call,missing){
  if(state.busy)return;
  set({busy:true,note:''});
  // A cancelled, pending or "already owned" purchase throws: Play's list says what is true.
  let failed=false;
  try{await call()}catch{failed=true}
  await refresh();
  set({busy:false,note:state.owned?'':failed?'failed':missing});
 }
 const buy=()=>act(()=>store.purchaseProduct({productIdentifier:PRODUCT,productType:TYPE,quantity:1}),'failed');
 const restore=()=>act(()=>store.restorePurchases(),'nothing');
 return {refresh,buy,restore,removed:()=>state.owned,get state(){return state}};
}

/** The Settings panel, kept in step with the state and the language. Absent until there is something to say. */
function panel(win,billing){
 const doc=win.document,s=billing.state;
 let box=doc.getElementById('removeAdsPanel');
 if(!s.owned&&!s.price){box?.remove();return}
 const after=doc.getElementById('aboutPanel');if(!after)return;
 const t=TEXT[win.CardsteadI18n?.lang?.()==='fr'?'fr':'en'];
 if(!box){
  box=doc.createElement('div');box.className='panel';box.id='removeAdsPanel';box.setAttribute('data-no-translate','');
  const h=doc.createElement('h2'),p=doc.createElement('p'),row=doc.createElement('div'),note=doc.createElement('p');
  p.className='note';row.className='row';note.className='note';note.setAttribute('role','status');
  const buy=doc.createElement('button'),restore=doc.createElement('button');
  buy.type=restore.type='button';buy.className='btn primary';restore.className='btn';buy.id='removeAdsBuy';restore.id='removeAdsRestore';
  buy.addEventListener('click',()=>{billing.buy()});restore.addEventListener('click',()=>{billing.restore()});
  row.append(buy,restore);box.append(h,p,row,note);after.after(box);
 }
 const [h,p,row,note]=box.children,[buy,restore]=row.children;
 h.textContent=t.title;p.textContent=s.owned?t.owned:t.intro;row.style.display=s.owned?'none':'';
 buy.textContent=t.buy.replace('{price}',s.price||'');restore.textContent=t.restore;
 buy.disabled=restore.disabled=s.busy;
 note.textContent=s.owned?'':(t[s.note]||'');note.hidden=!note.textContent;
}

let ready=Promise.resolve(),live=null;
function start(win){
 const store=win.Capacitor?.Plugins?.NativePurchases;
 if(!win.PokeFlipNative?.isNative||!store)return null;
 let storage=null;try{storage=win.localStorage}catch{}
 live=createBilling({store,storage,onChange:()=>{panel(win,live);win.dispatchEvent(new win.CustomEvent('cardstead:noads'))}});
 win.addEventListener('cardstead:lang',()=>panel(win,live));
 panel(win,live);
 ready=live.refresh().then(()=>panel(win,live)).catch(()=>{});
 return live;
}
if(root?.document&&root.PokeFlipNative?.isNative){
 const go=()=>start(root);
 if(root.document.readyState==='complete')go();else root.addEventListener('load',go);
}
return {PRODUCT,TEXT,owns,createBilling,panel,start,removed:()=>!!live?.removed(),whenReady:()=>ready};
});
