/* Settings -> Discord alerts: link a Cardstead account to the Cardstead Drops Discord server for opt-in DMs about your own watches. */
(function(root){'use strict';
const core={
 /** Only a real Discord invite address, or null. */
 invite(x){try{const u=new URL(x);return u.protocol==='https:'&&(u.hostname==='discord.gg'&&u.pathname.length>1||u.hostname==='discord.com'&&u.pathname.startsWith('/invite/'))?u.href:null}catch{return null}},
 cleanCode(x){const c=String(x||'').toUpperCase().replace(/[^A-Z0-9]/g,'');return /^[A-HJ-NP-Z2-9]{8}$/.test(c)?c:''},
 REGIONS:[['qc-montreal','Montréal area'],['qc-quebec-regions','Québec City and regions'],['on-gta','Greater Toronto'],['on-ottawa-other','Ottawa and rest of Ontario'],['bc','British Columbia'],['prairies','Alberta, Saskatchewan, Manitoba'],['atlantic','Atlantic Canada'],['online-canada','Online, ships in Canada']],
 CHAINS:[['','Not a chain / independent shop'],['walmart','Walmart'],['bestbuy-ebgames','Best Buy / EB Games'],['costco','Costco'],['pokemon-center','Pokémon Center'],['amazon-ca','Amazon.ca'],['indigo-mastermind','Indigo / Mastermind'],['pharmacies-grocery','Shoppers, London Drugs, Superstore']],
 /** Checks an "I saw it in stock" sighting before it is sent. Same rules as /report in Discord, so nothing is refused later for a reason the form could catch. */
 sighting(o){const product=String(o.product||'').trim(),store=String(o.store||'').trim(),region=String(o.region||''),chain=String(o.chain||''),city=String(o.city||'').trim().slice(0,80),lang=['EN','FR','JP'].includes(String(o.lang||'EN').toUpperCase())?String(o.lang||'EN').toUpperCase():'EN';
  let link=String(o.link||'').trim();try{const u=new URL(link);link=u.protocol==='https:'?u.href:''}catch{link=''}
  const raw=String(o.price??'').trim().replace(',','.').replace(/[$\s]/g,''),price=raw===''?null:Number(raw);
  if(product.length<4||product.length>160)return {error:'Name the product (4 to 160 characters).'};
  if(store.length<2||store.length>100)return {error:'Name the store.'};
  if(!core.REGIONS.some(r=>r[0]===region))return {error:'Pick a region.'};
  if(chain&&!core.CHAINS.some(c=>c[0]===chain))return {error:'Unknown chain.'};
  if(!link)return {error:'Add the https:// link of the product page so others can check.'};
  if(price!==null&&!(price>0&&price<=20000))return {error:'Price looks wrong.'};
  return {args:{p_product:product,p_store:store,p_region:region,p_chain:chain||null,p_city:city||null,p_link:link,p_price:price===null?null:Math.round(price*100)/100,p_lang:lang}}},
 statusText(s){if(!s||!s.linked)return 'Not linked. Type /link in the Cardstead Drops server to get a code.';return s.dms_enabled?'Linked. You get a DM when a drop matches one of your watches at or under your max price.':'Linked. DMs are off.'}
};
root.CardsteadDiscordCore=core;
if(typeof document==='undefined'){if(typeof module!=='undefined'&&module.exports)module.exports=core;return}
const $=id=>document.getElementById(id);
function show(t){const m=$('discordStatus');if(m)m.textContent=t}
// The panel stays out of the way until the server can be joined, or this account is already linked.
let invite=null,linked=false,asked=false;
function reveal(){const p=$('discordPanel');if(p)p.hidden=!(invite||linked);const j=$('discordJoin');if(j){j.hidden=!invite||linked;if(invite)j.querySelector('a').href=invite}}
async function loadInvite(){const base=root.PokeFlipNative&&root.PokeFlipNative.isNative?'https://cardstead.kcaron.top':'';
 try{const r=await fetch(base+'/api/config'+(base?'?src=app':''));if(r.ok)invite=core.invite((await r.json()).discordInvite)}catch{}reveal()}
async function rpc(name,args){const client=root.PokeFlipCloudClient&&root.PokeFlipCloudClient();if(!client)throw Error('Sign in first (Settings, Your account and backup).');const {data:u}=await client.auth.getUser();if(!u?.user)throw Error('Sign in first (Settings, Your account and backup).');const {data,error}=await client.rpc(name,args||{});if(error)throw Error(error.message);return data}
async function refresh(){try{const rows=await rpc('discord_link_status');const s=Array.isArray(rows)?rows[0]:rows;linked=!!s?.linked;reveal();show(core.statusText(s));const t=$('discordDms');if(t){t.disabled=!s?.linked;t.textContent=s?.dms_enabled?'Turn DMs off':'Turn DMs on';t.dataset.on=s?.dms_enabled?'1':''}const un=$('discordUnlink');if(un)un.disabled=!s?.linked}catch(e){show(e.message)}}
function wireSighting(){const f=$('sightForm');if(!f)return;const say=t=>{const m=$('sightStatus');if(m)m.textContent=t};
 const fill=(id,rows)=>{const el=$(id);if(el&&!el.options.length)rows.forEach(([v,t])=>el.add(new Option(t,v)))};fill('sightRegion',core.REGIONS);fill('sightChain',core.CHAINS);
 f.onsubmit=async e=>{e.preventDefault();const v=core.sighting({product:$('sightProduct').value,store:$('sightStore').value,region:$('sightRegion').value,chain:$('sightChain').value,city:$('sightCity').value,link:$('sightLink').value,price:$('sightPrice').value,lang:$('sightLang').value});
  if(v.error){say(v.error);return}const b=$('sightSend');if(b)b.disabled=true;
  try{await rpc('app_report_drop',v.args);f.reset();say('Thanks! It is posted in #report-a-drop on Discord within a minute. When a second member confirms it, everyone following that store gets the alert.')}
  catch(err){say(/Link Discord/.test(err.message)?'Link your Discord account first (Settings, Discord alerts). Reports are checked by a second Discord member before they become alerts.':err.message)}
  finally{if(b)b.disabled=false}}}
function wire(){wireSighting();if(!$('discordLink'))return;
 $('discordLink').onclick=async()=>{const code=core.cleanCode($('discordCode').value);if(!code){show('Enter the 8-character code from /link.');return}try{await rpc('discord_link_account',{p_code:code});$('discordCode').value='';await refresh()}catch(e){show(e.message)}};
 $('discordDms').onclick=async()=>{try{await rpc('discord_set_dms',{p_enabled:!$('discordDms').dataset.on});await refresh()}catch(e){show(e.message)}};
 $('discordUnlink').onclick=async()=>{try{await rpc('discord_unlink');await refresh()}catch(e){show(e.message)}};
 // Asked when Settings opens, not on every visit.
 root.addEventListener('cardstead:show',e=>{if(e.detail!=='settings')return;if(!asked){asked=true;loadInvite()}refresh()});
 refresh()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wire);else wire();
})(typeof window!=='undefined'?window:globalThis);
