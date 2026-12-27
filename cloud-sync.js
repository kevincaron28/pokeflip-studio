/* Optional, explicit, owner-isolated cloud snapshots. No automatic upload. */
(function(root){'use strict';
const CONFIG_KEY='pokeflip-cloud-config-v1',REV_KEY='pokeflip-cloud-revision-v1',AUTO_KEY='pokeflip-cloud-autosave-v1';
// Public project URL and publishable key only. Never embed a service-role key.
const DEFAULT_CONFIG={url:'https://fehvorwdcswhhonavyit.supabase.co',key:'sb_publishable_uRWUN4b6l2Op-rd0nDIOOg_r__6Tz-g'};
const $=id=>document.getElementById(id);
const PRIVACY_URL='https://cardstead.kcaron.top/privacy.html';
const core={
 /** The privacy policy in the app's language, at its deletion section when asked. Pure. */
 privacyUrl(lang,section){const fr=lang==='fr';return PRIVACY_URL+(section==='delete'?(fr?'#supprimer':'#delete'):(fr?'#fr':''))},
 /** True when the database does not have the deletion function yet (migration 007 not applied). Pure. */
 deletionMissing(error){return !!error&&(error.code==='PGRST202'||error.code==='42883'||/could not find the function|does not exist/i.test(String(error.message||'')))},
 /** A sign-in error from the server in plain words, or null to show it as it is. Pure. */
 authMessage(error){const m=String(error?.message||''),c=String(error?.code||'');
  if(c==='over_email_send_rate_limit'||c==='over_request_rate_limit'||/rate limit|only request this after/i.test(m))return 'Too many sign-in emails. Wait a few minutes, then try again.';
  if(c==='email_address_not_authorized'||/not authorized/i.test(m))return 'Cardstead cannot email this address yet. Sign-in is not open to everyone.';
  if(c==='otp_expired'||/token has expired|invalid (token|otp)/i.test(m))return 'That code is wrong or has expired. Ask for a new one.';
  if(/error sending|smtp/i.test(m))return 'The sign-in email could not be sent. Try again later.';
  if(/failed to fetch|networkerror|load failed/i.test(m))return 'No connection. Check your internet and try again.';
  return null},
 canAutoUpload(remoteRevision,expectedRevision){return Number.isSafeInteger(expectedRevision)&&expectedRevision>0&&remoteRevision===expectedRevision},validUrl(x){try{const u=new URL(x);return u.protocol==='https:'&&/^[a-z0-9-]+\.supabase\.co$/i.test(u.hostname)&&u.pathname==='/'?u.origin:''}catch{return ''}},
 validKey(k){return /^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(k)||/^eyJ[A-Za-z0-9._-]{80,}$/.test(k)},
 validateSnapshot(s){if(!s||s.schema!==5||!s.ledger||!Array.isArray(s.ledger.lots)||!Array.isArray(s.ledger.items)||!Array.isArray(s.ledger.sales))throw Error('Unsupported cloud backup');if(!Array.isArray(s.portfolioHistory)||!Array.isArray(s.ebayComparables)||!Array.isArray(s.sealedObservations)||!Array.isArray(s.alertHub)||!s.restockWatch)throw Error('Incomplete cloud backup');return true}};
root.PokeFlipCloudCore=core;
if(typeof document==='undefined')return;
let client=null,revision=null,busy=false,autoTimer=null,autoUserId='',lastSyncedPayload='',pendingAuto=false;
function autoSettings(){try{return JSON.parse(localStorage.getItem(AUTO_KEY)||'null')}catch{return null}}
function autoEnabled(userId){return !!userId&&autoSettings()?.userId===userId&&autoSettings()?.enabled===true}
/** Signed out: the email form. Signed in: the backup buttons. */
function showAuth(signedIn){const form=$('cloudSignIn'),tools=$('cloudSignedIn');if(form)form.hidden=signedIn;if(tools)tools.hidden=!signedIn}
function drawAuto(){showAuth(!!autoUserId);const b=$('cloudAutoToggle');if(!b)return;b.textContent=autoEnabled(autoUserId)?'Disable automatic cloud backup':'Enable automatic cloud backup';b.setAttribute('aria-pressed',String(autoEnabled(autoUserId)))}
function stopAuto(message){if(autoTimer)clearTimeout(autoTimer);autoTimer=null;localStorage.removeItem(AUTO_KEY);drawAuto();if(message)status(message,true)}
function rememberSynced(userId,rev,payload){revision=rev;localStorage.setItem(REV_KEY,JSON.stringify({userId,revision:rev}));lastSyncedPayload=JSON.stringify(payload);drawAuto()}
async function saveRemote(user,payload,expected){const {data,error}=await client.rpc('pokeflip_save_snapshot',{expected_revision:expected,next_payload:payload});if(error)throw error;const n=Number(data);if(!Number.isSafeInteger(n)||n<=expected)throw Error('Unexpected cloud revision');rememberSynced(user.id,n,payload);return n}
function scheduleAuto(delay=2500){if(autoTimer)clearTimeout(autoTimer);if(!autoEnabled(autoUserId)||busy||!client)return;autoTimer=setTimeout(()=>{autoTimer=null;safely(async()=>{const user=await requireUser();if(!autoEnabled(user.id))return;const last=JSON.parse(localStorage.getItem(REV_KEY)||'null');if(last?.userId!==user.id||!Number.isSafeInteger(last.revision)||last.revision<=0){stopAuto('Automatic cloud backup paused: upload or download once to establish your baseline.');return}const payload=localPayload();validatePayload(payload);const serialized=JSON.stringify(payload);if(serialized===lastSyncedPayload)return;const remote=await fetchRemote(user);if(!core.canAutoUpload(remote?.revision,last.revision)){stopAuto('Automatic backup stopped: another device changed cloud data. Export a JSON backup, then reconcile with Download.');return}await saveRemote(user,payload,last.revision);status('Automatically backed up changes · revision '+revision)}).then(()=>{if(autoEnabled(autoUserId))drawAuto()})},delay)}
function status(message,isError=false){const e=$('cloudStatus');if(e){e.textContent=message;e.style.color=isError?'#ffb9ae':''}}
function localPayload(){const ledger=root.pokeflipLedger?.getData();if(!ledger)throw Error('Inventory not loaded');const s={schema:5,ledger,portfolioHistory:root.pokeflipLedger.getPortfolioHistory()||[],ebayComparables:root.pokeflipEbay?.getComps?.()||[],sealedObservations:root.PokeFlipSealed?.getObservations?.()||[],restockWatch:root.PokeFlipRestock?.getData?.()||{watches:[],observations:[]},alertHub:root.PokeFlipAlerts?.getData?.()||[]};const sc=root.CardsteadSetCompletion?.get?.();if(sc)s.setCompletion=sc;core.validateSnapshot(s);return s}
function validatePayload(s){core.validateSnapshot(s);root.pokeflipLedger.validateLedger(s.ledger);if(s.portfolioHistory.length>366||s.portfolioHistory.some(h=>!h||!/^\d{4}-\d{2}-\d{2}$/.test(h.date)||!Number.isFinite(h.value)||h.value<0))throw Error('Invalid value history');root.pokeflipEbay?.getComps&&s.ebayComparables.forEach(root.pokeflipEbay.validate);root.PokeFlipSealed.validateBackup(s.sealedObservations);root.PokeFlipRestock.validateBackup(s.restockWatch);root.PokeFlipAlerts.validateBackup(s.alertHub);if(s.setCompletion!=null)root.CardsteadSetCompletion?.validate(s.setCompletion);if(JSON.stringify(s).length>3500000)throw Error('Your list is too big for the cloud backup. Export a backup file instead; your cards stay saved on this device.')}
function savedConfig(){try{return JSON.parse(localStorage.getItem(CONFIG_KEY)||'null')||DEFAULT_CONFIG}catch{return DEFAULT_CONFIG}}
function connect(){const c=savedConfig();if(!c)throw Error('Configure a dedicated cloud project first');if(!root.supabase?.createClient)throw Error('Supabase client could not load; check internet');if(!core.validUrl(c.url)||!core.validKey(c.key))throw Error('Invalid cloud configuration');client=root.supabase.createClient(c.url,c.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});return client}
root.PokeFlipCloudClient=()=>client||connect();
async function requireUser(){if(!client)connect();const {data,error}=await client.auth.getUser();if(error||!data?.user?.id)throw Error('Sign in and verify your email first');return data.user}
async function fetchRemote(user){const {data,error}=await client.from('pokeflip_snapshots').select('revision,payload,updated_at').eq('user_id',user.id).maybeSingle();if(error)throw Error('Cloud access failed. Check SQL schema and account permissions: '+error.message);return data}
async function safely(fn){if(busy)return;busy=true;for(const id of ['cloudPush','cloudPull','cloudSendOtp','cloudVerifyOtp','cloudConfigure','accountDelete'])if($(id))$(id).disabled=true;try{await fn()}catch(e){status(e.message||'Cloud operation failed',true)}finally{busy=false;for(const id of ['cloudPush','cloudPull','cloudSendOtp','cloudVerifyOtp','cloudConfigure','accountDelete'])if($(id))$(id).disabled=false;if(pendingAuto){pendingAuto=false;scheduleAuto(1500)}}}
function accountStatus(message,isError=false){const e=$('accountStatus');if(e){e.textContent=message;e.style.color=isError?'#ffb9ae':''}}
function setPrivacyLinks(){const lang=root.CardsteadI18n?.lang?.();document.querySelectorAll('[data-privacy]').forEach(a=>{a.href=core.privacyUrl(lang,a.dataset.privacy)})}
/** Forget the push subscription on this device; the stored copy goes with the account. */
async function dropPush(){try{localStorage.removeItem('cardstead-fcm-token')}catch{}try{const reg=await root.navigator?.serviceWorker?.getRegistration?.();const sub=await reg?.pushManager?.getSubscription?.();await sub?.unsubscribe()}catch{}}
async function deleteAccount(){
 if(!client)connect();const {data}=await client.auth.getUser();
 if(!data?.user?.id){accountStatus('Sign in first, then delete your account. If you cannot sign in, ask by email from the privacy policy page.',true);return}
 if(!confirm('Delete your Cardstead account for good? Your email address, cloud backup, drop alerts and Discord link are removed. Cards saved on this device stay here. This cannot be undone.'))return;
 stopAuto();const {error}=await client.rpc('pokeflip_delete_account');
 if(error){accountStatus(core.deletionMissing(error)?'Deleting from the app is not switched on yet. Ask by email from the privacy policy page.':'Your account was not deleted. Try again, or ask by email from the privacy policy page.',true);return}
 await dropPush();try{await client.auth.signOut({scope:'local'})}catch{}
 revision=null;autoUserId='';lastSyncedPayload='';localStorage.removeItem(REV_KEY);drawAuto();
 status('Signed out. Local inventory remains on this device.');accountStatus('Your account is deleted. Cards saved on this device are still here.')}
function init(){setPrivacyLinks();root.addEventListener('cardstead:lang',setPrivacyLinks);if(!$('cloudConfigure'))return;
 if($('accountDelete'))$('accountDelete').onclick=()=>safely(async()=>{try{await deleteAccount()}catch{accountStatus('Your account was not deleted. Try again, or ask by email from the privacy policy page.',true)}});
const c=savedConfig();if(c){$('cloudUrl').value=c.url||'';$('cloudKey').value=c.key||'';try{connect();status('Not signed in.')}catch(e){status(e.message,true)}}
if(client){
 client.auth.onAuthStateChange((event,session)=>{
  if(event==='SIGNED_IN'&&session?.user?.id){
   autoUserId=session.user.id;drawAuto();if(autoEnabled(autoUserId))scheduleAuto(6500);
   status('Signed in as '+(session.user.email||'your account')+'. Use Download if you already have cloud inventory, or Upload for a new cloud account.');
  }else if(event==='SIGNED_OUT'){autoUserId='';if(autoTimer)clearTimeout(autoTimer);drawAuto();status('Signed out. Local inventory remains on this device.');}
 });
 client.auth.getUser().then(({data})=>{
  if(data?.user?.id){autoUserId=data.user.id;drawAuto();status('Signed in as '+(data.user.email||'your account')+'. Cloud data is not transferred until you choose Upload or Download.');if(autoEnabled(autoUserId))scheduleAuto(6500);}
 }).catch(()=>{});
}
$('cloudConfigure').onclick=()=>safely(async()=>{const url=core.validUrl($('cloudUrl').value.trim()),key=$('cloudKey').value.trim();if(!url||!core.validKey(key))throw Error('Enter a valid HTTPS *.supabase.co project URL and publishable key. Never enter a secret key.');localStorage.setItem(CONFIG_KEY,JSON.stringify({url,key}));revision=null;localStorage.removeItem(REV_KEY);stopAuto();connect();showAuth(false);status('Project configured. Email sign-in is required. No data uploaded.')});
$('cloudSendOtp').onclick=()=>safely(async()=>{if(!client)connect();const email=$('cloudEmail').value.trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid email');status('Sending…');const {error}=await client.auth.signInWithOtp({email,options:{shouldCreateUser:true,emailRedirectTo:root.PokeFlipNative&&root.PokeFlipNative.isNative?root.PokeFlipNative.AUTH_URL:location.origin+location.pathname}});if(error)throw Error(core.authMessage(error)||error.message);status('Sign-in email sent. Type its code, or open its link on this device. Check your junk folder too.');$('cloudOtp').focus()});
async function afterSignIn(){const user=await requireUser();const remote=await fetchRemote(user);const prior=JSON.parse(localStorage.getItem(REV_KEY)||'null');revision=prior?.userId===user.id?prior.revision:0;autoUserId=user.id;drawAuto();status('Signed in. Cloud snapshot '+(remote?'exists (revision '+remote.revision+') — download before first upload':'not yet created')+'. No data exchanged.')}
$('cloudVerifyOtp').onclick=()=>safely(async()=>{if(!client)connect();if(!$('cloudOtp').value.trim())throw Error('Enter the code from the email.');const {error}=await client.auth.verifyOtp({email:$('cloudEmail').value.trim(),token:$('cloudOtp').value.trim(),type:'email'});if(error)throw Error(core.authMessage(error)||error.message);$('cloudOtp').value='';await afterSignIn()});
// Android app: the emailed sign-in link opens the app (top.kcaron.cardstudio://auth#...) and arrives here.
async function acceptAuthLink(a){if(!a)return;if(a.error)throw Error(a.error);if(!client)connect();if(a.accessToken){const {error}=await client.auth.setSession({access_token:a.accessToken,refresh_token:a.refreshToken});if(error)throw error}else if(a.code){const {error}=await client.auth.exchangeCodeForSession(a.code);if(error)throw error}else return;await afterSignIn()}
root.addEventListener('pokeflip:authlink',()=>{const a=root.PokeFlipNative?.takePendingAuth?.();if(a)safely(()=>acceptAuthLink(a))});
{const a=root.PokeFlipNative?.takePendingAuth?.();if(a)safely(()=>acceptAuthLink(a))}
$('cloudPush').onclick=()=>safely(async()=>{const user=await requireUser(),remote=await fetchRemote(user),last=JSON.parse(localStorage.getItem(REV_KEY)||'null');const expected=last?.userId===user.id?last.revision:0;if(remote&&expected===0)throw Error('A cloud snapshot already exists. Download it and reconcile before uploading.');if(remote&&remote.revision!==expected)throw Error('Another device updated your cloud snapshot. Download it and reconcile before uploading.');const payload=localPayload();validatePayload(payload);if(!confirm('Upload your current device inventory, pricing, alerts and watchlists to your private cloud account? This replaces the previous cloud snapshot.'))return;await saveRemote(user,payload,expected);autoUserId=user.id;status('Uploaded safely. Cloud revision '+revision+'. Keep periodic JSON backups too.')});
$('cloudPull').onclick=()=>safely(async()=>{const user=await requireUser(),remote=await fetchRemote(user);if(!remote)throw Error('No cloud data to download yet');validatePayload(remote.payload);if(!confirm('Replace all local inventory, prices, watchlists and imported alerts with cloud revision '+remote.revision+'? Export a local JSON backup first.'))return;
 const snapshot=localPayload();validatePayload(snapshot);
 try{root.pokeflipLedger.replaceFromCloud(remote.payload.ledger,remote.payload.portfolioHistory);root.pokeflipEbay.setComps(remote.payload.ebayComparables);root.PokeFlipSealed.setObservations(remote.payload.sealedObservations);root.PokeFlipRestock.setData(remote.payload.restockWatch);root.PokeFlipAlerts.setData(remote.payload.alertHub);if(remote.payload.setCompletion!=null){root.CardsteadSetCompletion?.setData(remote.payload.setCompletion);root.dispatchEvent(new Event('cardstead:sets-changed'))}}catch(e){try{root.pokeflipLedger.replaceFromCloud(snapshot.ledger,snapshot.portfolioHistory);root.pokeflipEbay.setComps(snapshot.ebayComparables);root.PokeFlipSealed.setObservations(snapshot.sealedObservations);root.PokeFlipRestock.setData(snapshot.restockWatch);root.PokeFlipAlerts.setData(snapshot.alertHub);if(snapshot.setCompletion!=null)root.CardsteadSetCompletion?.setData(snapshot.setCompletion)}catch{}throw Error('Restore failed; attempted local rollback: '+e.message)}
 rememberSynced(user.id,remote.revision,remote.payload);autoUserId=user.id;status('Downloaded cloud revision '+revision+'. Review your portfolio and export a backup.')});
$('cloudAutoToggle').onclick=()=>safely(async()=>{const user=await requireUser();autoUserId=user.id;if(autoEnabled(user.id)){stopAuto();status('Automatic backup disabled. Manual cloud controls still work.');return}const last=JSON.parse(localStorage.getItem(REV_KEY)||'null');if(last?.userId!==user.id||!Number.isSafeInteger(last.revision)||last.revision<=0)throw Error('Upload or download your cloud data once before enabling automatic backup.');const remote=await fetchRemote(user);if(!core.canAutoUpload(remote?.revision,last.revision))throw Error('Cloud data changed. Download and reconcile before enabling automatic backup.');localStorage.setItem(AUTO_KEY,JSON.stringify({userId:user.id,enabled:true}));drawAuto();status('Automatic backup enabled while Cardstead is open. Conflicts will stop uploads.');scheduleAuto(1000)});
root.addEventListener('pokeflip:saved',()=>{if(busy)pendingAuto=true;scheduleAuto()});root.addEventListener('online',()=>scheduleAuto(1000));
$('cloudLogout').onclick=()=>safely(async()=>{stopAuto();if(client)await client.auth.signOut();revision=null;autoUserId='';localStorage.removeItem(REV_KEY);status('Signed out. Local inventory remains on this device.')});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})(typeof window!=='undefined'?window:globalThis);
