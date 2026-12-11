/* Android app only (build-web.mjs adds this file to mobile/www; the website and PWA never load it).
 * One standard 320x50 AdMob banner (BANNER; owner, 4 Dec 2026: the adaptive one was too tall) just above the bottom tab bar, on the browsing screens (AD_PAGES).
 * - Google's consent tool (UMP) runs before any ad request; ads are non-personalized until consent.
 * - Ads are limited to content rated T (Teen) or lower.
 * - The space is reserved while a banner is loading or shown; when none loads, nothing is left on screen.
 * - Someone who bought "Remove ads" (native-billing.js) gets no banner, no consent question and no ads SDK. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.CardsteadAds=api;})(typeof window!=='undefined'?window:undefined,function(root){
'use strict';
// An allow list (owner, 11 Dec 2026: "monetize Cardstead"; before, only Prices and Sets showed it, so most visits saw none).
// The browsing screens carry it. A product page (the buy decision, with store and Amazon links), Settings (sign-in and the
// Remove ads purchase), the Advanced tools and any new page get no ad unless someone adds it here.
const AD_PAGES=['prices','sets','packs','restock','calendar','deals','mycards','help'];
// Anything drawn over a page: privacy policy, report, walkthrough, store comparison (dialogs) and the set checklist's card sheet.
const COVERS='dialog[open],.sc-sheet:not([hidden])';
// Space between the ad and what can be tapped, so it is not hit by accident.
const GAP_TOP=8,GAP_BOTTOM=12;
const RETRY_MS=60000;
// The longest ads wait for Google Play to say whether they were bought off.
const BILLING_WAIT_MS=4000;
// Google's standard BANNER is 320x50: the reserved space is this plus the two gaps, nothing more.
const BANNER_HEIGHT=50;
// A phone held sideways has too little height: the banner would cover the side menu.
const MIN_HEIGHT=560;
const LABEL={en:'Ad privacy choices',fr:'Choix de confidentialité des annonces'};

/** True when the screen in front of the person may carry the banner. */
function eligible(doc){
 const page=doc.querySelector('main > section:not(.hidden)');
 if(!page||!AD_PAGES.includes(page.id))return false;
 if(doc.defaultView&&doc.defaultView.innerHeight<MIN_HEIGHT)return false;
 const body=doc.body.classList;
 if(body.contains('kb-open')||body.contains('mobile-menu-open'))return false;
 return !doc.querySelector(COVERS)&&doc.visibilityState!=='hidden';
}
/** Non-personalized unless the person has answered Google's consent form; Google's SDK then applies that answer. */
function bannerOptions(adId,consent,margin){return {adId,adSize:'BANNER',position:'BOTTOM_CENTER',margin,npa:consent?.status!=='OBTAINED'}}

function createController({AdMob,adId,win,doc,now=Date.now,removed=()=>false}){
 let consent=null,asking=null,formShown=false,started=false;
 let state='none',visible=false,height=0,key='',failedAt=-Infinity;
 let queued=false,chain=Promise.resolve();
 const body=doc.body;

 const px=v=>parseFloat(v)||0;
 /** Height of the bottom tab bar (0 on wide screens, which have none). */
 function dockHeight(){const d=doc.querySelector('.mobile-dock');return d&&win.getComputedStyle(d).display!=='none'?d.offsetHeight:0}
 /** The part of the bar behind the phone's own navigation bar: the plugin adds it to the margin itself. */
 let probe=null;
 // The probe stays in the page: adding it again each time would count as a change and run this for ever.
 function safeBottom(){if(!probe){probe=doc.createElement('div');probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding-bottom:env(safe-area-inset-bottom,0px)';body.append(probe)}return px(win.getComputedStyle(probe).paddingBottom)}
 // Only touches the page when something changes, because the page is watched for changes.
 function reserve(){
  const on=visible&&state!=='none'&&height>0;
  const block=on?height+GAP_TOP+GAP_BOTTOM+'px':'',dock=on?dockHeight()+'px':'';
  const style=body.style;
  if(style.getPropertyValue('--ad-block')!==block){block?style.setProperty('--ad-block',block):style.removeProperty('--ad-block')}
  if(style.getPropertyValue('--ad-dock')!==dock){dock?style.setProperty('--ad-dock',dock):style.removeProperty('--ad-dock')}
  if(body.classList.contains('has-ad')!==on)body.classList.toggle('has-ad',on);
 }
 function privacyButton(){
  const needed=consent?.privacyOptionsRequirementStatus==='REQUIRED';
  let b=doc.getElementById('adPrivacy');
  if(!needed){b?.remove();return}
  const after=doc.querySelector('#settings [data-tour]');if(!after)return;
  if(!b){b=doc.createElement('button');b.type='button';b.id='adPrivacy';b.className=after.className;b.setAttribute('data-no-translate','');b.addEventListener('click',()=>{choices()});after.after(b)}
  const label=LABEL[win.CardsteadI18n?.lang?.()==='fr'?'fr':'en'];
  if(b.textContent!==label)b.textContent=label;
 }
 /** Asks Google what this person's region requires. Not an ad request. */
 function ask(){
  if(!asking)asking=AdMob.requestConsentInfo().then(c=>{consent=c;privacyButton();return c}).catch(e=>{asking=null;throw e});
  return asking;
 }
 /** True once ads may be requested: consent checked (and the form answered where required), then the SDK started. */
 async function ready(){
  await ask();
  if(consent.status==='REQUIRED'&&consent.isConsentFormAvailable&&!formShown){
   // The form waits for a screen with nothing over it.
   if(!eligible(doc))return false;
   formShown=true;
   try{consent={...consent,...await AdMob.showConsentForm()};privacyButton()}catch(e){formShown=false;throw e}
  }
  if(!consent.canRequestAds)return false;
  if(!started){await AdMob.initialize({maxAdContentRating:'Teen'});started=true}
  return true;
 }
 function fail(){state='none';visible=false;height=0;failedAt=now();reserve();win.setTimeout?.(sync,RETRY_MS+500)}
 async function drop(){if(state==='none')return;state='none';visible=false;height=0;reserve();try{await AdMob.removeBanner()}catch{}}
 async function step(){
  // Bought: take the banner away for good, and Google's privacy choice in Settings with it.
  if(removed()){doc.getElementById('adPrivacy')?.remove();await drop();return}
  if(!eligible(doc)){
   if(state!=='none'&&visible){visible=false;reserve();try{await AdMob.hideBanner()}catch{}}
   return;
  }
  if(now()-failedAt<RETRY_MS)return;
  try{if(!await ready())return}catch{fail();return}
  if(!eligible(doc))return step();
  const margin=Math.max(0,Math.round(dockHeight()-safeBottom()+GAP_BOTTOM)),at=win.innerWidth+':'+margin;
  // Rotating the phone changes the banner's width and place: start again.
  if(state!=='none'&&at!==key)await drop();
  try{
   if(state==='none'){
    // Asked only to wait: it answers from Android's screen thread, so a banner removed just above is really gone before the next one.
    await AdMob.getAdaptiveBannerSize();
    if(!eligible(doc))return step();
    state='loading';visible=true;key=at;height=BANNER_HEIGHT;reserve();
    await AdMob.showBanner(bannerOptions(adId,consent,margin));
   }else if(!visible){visible=true;await AdMob.resumeBanner()}
   reserve();
  }catch{await drop();fail();return}
  if(!eligible(doc))return step();
 }
 /** Brings the banner in line with the screen. Calls are folded together and run one at a time. */
 function sync(){
  if(queued)return chain;
  queued=true;
  chain=chain.then(()=>{queued=false;return step()}).catch(()=>{});
  return chain;
 }
 /** Settings → Ad privacy choices: Google's form again, then a fresh banner under the new answer. */
 function choices(){
  chain=chain.then(async()=>{await AdMob.showPrivacyOptionsForm();asking=null;await drop();await ask()}).catch(()=>{});
  return chain.then(sync);
 }
 async function listen(){
  await AdMob.addListener('bannerAdLoaded',()=>{
   if(state==='none')return;state='loaded';
   // It can arrive after the person has moved to a screen without ads.
   if(!eligible(doc)){visible=false;reserve();Promise.resolve(AdMob.hideBanner()).catch(()=>{})}else reserve();
  });
  await AdMob.addListener('bannerAdSizeChanged',s=>{if(state!=='none'&&s?.height>0){height=Math.ceil(s.height);reserve()}});
  // The plugin removes the banner itself when loading fails.
  await AdMob.addListener('bannerAdFailedToLoad',()=>fail());
 }
 return {sync,listen,choices,ask,privacyButton,get state(){return {state,visible,height,consent}}};
}

const STYLE=`body.has-ad::before{content:"";position:fixed;left:0;right:0;bottom:var(--ad-dock,0px);height:var(--ad-block,0px);background:#0b1220;z-index:29}
body.has-ad::after{content:"";display:block;height:var(--ad-block,0px)}
body.has-ad .to-top,body.has-ad .add-card-fab,body.has-ad #toast{margin-bottom:var(--ad-block,0px)}`;

async function start(win){
 const doc=win.document,plugins=win.Capacitor?.Plugins||{},AdMob=plugins.AdMob;
 if(!win.PokeFlipNative?.isNative||!AdMob||!plugins.AdConfig)return null;
 // The ad unit comes from the Android build: Google's test unit in debug builds, the real one only in release.
 const {bannerAdUnitId:adId}=await plugins.AdConfig.get();
 if(!adId)return null;
 const style=doc.createElement('style');style.id='adStyle';style.textContent=STYLE;doc.head.append(style);
 // Play is asked first, so an owner on a new phone sees no ad and no consent question. Ads do not wait long for it.
 const billing=win.CardsteadBilling;
 if(billing)await Promise.race([billing.whenReady(),new Promise(done=>win.setTimeout(done,BILLING_WAIT_MS))]);
 const removed=()=>!!billing?.removed();
 const ads=createController({AdMob,adId,win,doc,removed});
 await ads.listen();
 new win.MutationObserver(()=>ads.sync()).observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','open','hidden']});
 for(const e of ['cardstead:show','cardstead:noads','resize'])win.addEventListener(e,()=>ads.sync());
 win.addEventListener('cardstead:lang',()=>ads.privacyButton());
 doc.addEventListener('visibilitychange',()=>ads.sync());
 if(!removed())ads.ask().catch(()=>{});
 ads.sync();
 return ads;
}
if(root?.document&&root.PokeFlipNative?.isNative){
 // After the first page and the first-run walkthrough have opened.
 const go=()=>root.setTimeout(()=>start(root).catch(()=>{}),800);
 if(root.document.readyState==='complete')go();else root.addEventListener('load',go);
}
return {AD_PAGES,COVERS,GAP_TOP,GAP_BOTTOM,RETRY_MS,BANNER_HEIGHT,MIN_HEIGHT,eligible,bannerOptions,createController,start};
});
