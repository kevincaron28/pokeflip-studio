const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..');
const load=f=>import(path.join(ROOT,'supabase/functions/_shared',f).replace(/\\/g,'/').replace(/^([A-Za-z]):/,'file:///$1:'));

const T0=Date.parse('2026-11-24T19:00:00Z');
const OLD_USER='700000000000000000';                                  // account from 2020
const OLD_USER2='710000000000000000';
const youngUser=now=>String((BigInt(now-86400000)-1420070400000n)<<22n); // one day old

const ev=(o={})=>({id:'e1',product_key:'delta-reign-etb-en',product_name:'Delta Reign Elite Trainer Box',product_lang:'EN',product_kind:'etb',store_key:'boutiquefdb',store_name:'Boutique FDB',region:'qc-montreal',city:'Montréal',url:'https://www.boutiquefdb.com/products/dr-etb',price_cad:94.99,msrp_cad:79.99,seller:'store',in_stock:true,source:'shop_check',confidence:'high',first_seen_at:new Date(T0-60000).toISOString(),market_cad:107,market_source:'TCGplayer',market_as_of:'2026-11-24',...o});

function fakes(now){
 const sent=[],edits=[],dms=[],threads=[],roleAdds=[];let n=0;
 const discord={
  call:async(m,p)=>{if(p==='/users/@me/guilds')return [{id:'G'}];throw Error('unexpected '+p)},
  channels:async()=>[{id:'C-mtl',name:'qc-montreal',type:0},{id:'C-amz',name:'amazon-ca',type:0},{id:'C-rep',name:'report-a-drop',type:15},{id:'C-speed',name:'speed-log',type:0},{id:'C-mod',name:'mod-queue',type:0}],
  roles:async()=>[{id:'R-etb',name:'ETB'},{id:'R-trust',name:'Trusted reporter'},{id:'R-mod',name:'Moderator'}],
  send:async(ch,msg)=>{sent.push({ch,msg});return {id:'M'+(++n)}},
  edit:async(ch,id,msg)=>{edits.push({ch,id,msg});return {}},
  forumPost:async(ch,name,msg)=>{threads.push({ch,name,msg});return {id:'TH'+(++n)}},
  dm:async(u,msg)=>{dms.push({u,msg})},
  addRole:async(g,u,r)=>{roleAdds.push({g,u,r})},
  followUp:async()=>{},
 };
 const db={app:[],events:[],posts:new Map(),wt:new Map(),reports:new Map(),reporters:new Map(),codes:[],targets:[]};
 const store={
  newEvents:async()=>db.events.filter(e=>!e.processed_at),
  markEvent:async(id,outcome)=>{const e=db.events.find(x=>x.id===id);e.processed_at=1;e.outcome=outcome},
  retryEvent:async(id,outcome)=>{const e=db.events.find(x=>x.id===id);e.discord_outcome=outcome},
  insertEvent:async e=>{db.events.push({...e})},
  getPost:async k=>[...db.posts.values()].find(p=>p.key===k)||null,
  getPostById:async id=>db.posts.get(id)||null,
  upsertPost:async row=>{for(const [id,p] of db.posts)if(p.key===row.key)db.posts.delete(id);db.posts.set(row.id,{...row})},
  updatePost:async(id,patch)=>{Object.assign(db.posts.get(id),patch)},
  addWasntThere:async(id,u)=>{const s=db.wt.get(id)||new Set();s.add(u);db.wt.set(id,s);return s.size},
  insertReport:async r=>{db.reports.set(r.id,{...r})},
  getReport:async id=>db.reports.get(id)||null,
  moveReport:async(id,from,patch)=>{const r=db.reports.get(id);if(!r||r.status!==from)return null;Object.assign(r,patch);return {...r}},
  expiredReports:async t=>[...db.reports.values()].filter(r=>r.status==='pending'&&Date.parse(r.expires_at)<=t),
  bumpReporter:async(u,g,b)=>{const r=db.reporters.get(u)||{good:0,bad:0,trusted:false};r.good+=g;r.bad+=b;db.reporters.set(u,r);return {...r}},
  createLinkCode:async(c,u)=>db.codes.push({c,u}),
  queuedAppReports:async()=>db.app.filter(a=>a.status==='queued'),
  markAppReport:async(id,status,outcome)=>{const a=db.app.find(x=>x.id===id);if(!a||a.status!=='queued')return null;Object.assign(a,{status,outcome});return {...a}},
  dmTargets:async()=>db.targets,
  postsSince:async()=>[...db.posts.values()],
 };
 let ids=0;
 return {discord,store,db,sent,edits,dms,threads,roleAdds,deps:{discord,store,env:{CARDSTEAD_URL:'https://pokeflip-studio.vercel.app/',DISCORD_APP_ID:'APP'},now:()=>now.t,fetch:async()=>({ok:false}),uuid:()=>'u'+(++ids),random:n=>Array.from({length:n},(_,i)=>i*7)}};
}

test('events from the pipeline are checked before anything is posted',async()=>{
 const C=await load('discord-core.mjs');
 assert.equal(C.normalizeEvent(ev()).price_cad,94.99);
 assert.throws(()=>C.normalizeEvent(ev({product_lang:'DE'})),/product_lang/);
 assert.throws(()=>C.normalizeEvent(ev({region:null})),/region/);
 assert.throws(()=>C.normalizeEvent(ev({chain_key:'target'})),/chain/);
 assert.equal(C.normalizeEvent(ev({url:'http://evil.test/'})).url,null,'only https links');
});

test('one ping per restock, 30-minute cooldown, sold out edits the same message',async()=>{
 const C=await load('discord-core.mjs');const e=C.normalizeEvent(ev());
 assert.deepEqual([C.planAlert(e,null,T0).action,C.planAlert(e,null,T0).ping],['post',true]);
 const live={state:'live',pinged_at:new Date(T0).toISOString()};
 assert.equal(C.planAlert(e,live,T0+60000).action,'edit');
 assert.equal(C.planAlert(e,live,T0+60000).ping,false);
 assert.equal(C.planAlert({...e,in_stock:false},live,T0).state,'sold_out');
 assert.equal(C.planAlert({...e,in_stock:false},null,T0).action,'skip');
 const out={state:'sold_out',pinged_at:new Date(T0).toISOString()};
 assert.deepEqual([C.planAlert(e,out,T0+10*60000).action,C.planAlert(e,out,T0+10*60000).ping],['edit',false],'back inside 30 min: no new ping');
 assert.deepEqual([C.planAlert(e,out,T0+31*60000).action,C.planAlert(e,out,T0+31*60000).ping],['post',true]);
 assert.equal(C.planAlert({...e,confidence:'low'},null,T0).action,'skip','low confidence is never posted');
 const mk=C.planAlert({...e,price_cad:149.99},null,T0);
 assert.deepEqual([mk.action,mk.ping,mk.marketplace],['post',false,true],'above 1.3x MSRP is a marketplace price, no ping');
 assert.equal(C.planAlert({...e,seller:'marketplace'},null,T0).ping,false);
});

test('alert card: bilingual, CA$ verdict, seller, confidence, role ping only, Wasn\'t there button',async()=>{
 const C=await load('discord-core.mjs');const e=C.normalizeEvent(ev());
 const m=C.alertMessage(e,'live',{ping:true,roleIds:{ETB:'R-etb'},postId:'p1',siteUrl:'https://pokeflip-studio.vercel.app/'});
 assert.equal(m.content,'<@&R-etb>');
 assert.deepEqual(m.allowed_mentions,{parse:[],roles:['R-etb']},'never @everyone');
 const em=m.embeds[0],f=Object.fromEntries(em.fields.map(x=>[x.name,x.value]));
 assert.equal(em.title,'Restock · Retour en stock');
 assert.match(f['Price · Prix'],/^CA\$94\.99$/);
 assert.match(f['Value · Valeur'],/Under value by CA\$12\.01\nSous la valeur/);
 assert.match(f['Seller · Vendeur'],/The store/);
 assert.match(f['Confidence · Confiance'],/High · Élevée\nshop data seen twice/);
 assert.match(f['First seen · Vu'],/^<t:\d+:R>$/);
 const b=m.components[0].components;
 assert.deepEqual(b.map(x=>x.label),['Open at store · Ouvrir','View in Cardstead',"Wasn't there · Pas là"]);
 assert.equal(b[2].custom_id,'wt:p1');
 const sold=C.alertMessage(e,'sold_out',{postId:'p1'});
 assert.equal(sold.embeds[0].title,'Sold out · Épuisé');assert.equal(sold.content,'');
 assert.ok(!sold.components[0]?.components.some(x=>x.custom_id),'no button on a sold-out card');
 const jp=C.normalizeEvent(ev({product_lang:'JP',product_kind:'booster_box'}));assert.equal(C.productRole(jp),'Japanese & Asian');
});

test('Amazon: no price unless from Amazon\'s API, tagged link, disclosure',async()=>{
 const C=await load('discord-core.mjs');
 const a=C.normalizeEvent(ev({chain_key:'amazon-ca',region:null,store_key:'amazon',store_name:'Amazon.ca',url:'https://www.amazon.ca/dp/B0TEST',source:'retailer_email'}));
 const m=C.alertMessage(a,'live',{amazonTag:'cardstead-20'}),f=Object.fromEntries(m.embeds[0].fields.map(x=>[x.name,x.value]));
 assert.match(f['Price · Prix'],/Check price at Amazon/);
 assert.match(m.embeds[0].footer.text,/As an Amazon Associate I earn from qualifying purchases\./);
 assert.equal(m.components[0].components[0].url,'https://www.amazon.ca/dp/B0TEST?tag=cardstead-20');
 const api=C.alertMessage({...a,source:'amazon_api'},'live',{});
 assert.match(api.embeds[0].fields[1].value,/CA\$94\.99/);
 assert.equal(C.alertMessage(C.normalizeEvent(ev()),'live',{amazonTag:'cardstead-20'}).components[0].components[0].url,'https://www.boutiquefdb.com/products/dr-etb','tag only on amazon.ca');
});

test('value verdict uses the same 5% band as the app',async()=>{
 const C=await load('discord-core.mjs');
 assert.equal(C.verdict(100,100,null).key,'fair');assert.equal(C.verdict(104,100,null).key,'fair');
 assert.equal(C.verdict(90,100,null).key,'under');assert.equal(C.verdict(120,100,100).key,'over');
 assert.equal(C.verdict(160,100,100).key,'scalper');assert.equal(C.verdict(50,null,null).key,'unknown');
});

test('publisher posts to the region channel, dedupes, and DMs only linked members whose watch matches',async()=>{
 const {service}=await load('discord-service.mjs');const now={t:T0};const F=fakes(now);
 F.db.targets=[{discord_user_id:'D1',watches:[{product:'Delta Reign ETB',enabled:true,ceiling:100,language:'en',format:'etb'}]},{discord_user_id:'D2',watches:[{product:'Delta Reign ETB',enabled:true,ceiling:80,language:'any',format:'any'}]},{discord_user_id:'D3',watches:[{product:'Pitch Black ETB',enabled:true,ceiling:200,language:'any',format:'any'}]}];
 F.db.events.push(ev(),ev({id:'e2'}),ev({id:'e3',product_lang:'XX'}));
 const out=await service(F.deps).publishPending();
 assert.match(out[0].outcome,/^posted: restock, pinged, 1 DM/);
 assert.match(out[1].outcome,/^edited: still in stock/);
 assert.match(out[2].outcome,/^rejected/);
 assert.equal(F.sent.length,1);assert.equal(F.sent[0].ch,'C-mtl');
 assert.deepEqual(F.dms.map(d=>d.u),['D1'],'D2 max price too low, D3 other product');
 assert.ok(F.dms[0].msg.components[0].components.every(b=>b.style===5),'no Wasn\'t there button in DMs');
 now.t+=5*60000;F.db.events.push(ev({id:'e4',in_stock:false}));await service(F.deps).publishPending();
 assert.equal(F.edits.at(-1).msg.embeds[0].title,'Sold out · Épuisé');
 now.t+=40*60000;F.db.events.push(ev({id:'e5',first_seen_at:new Date(now.t).toISOString()}));const o5=await service(F.deps).publishPending();
 assert.match(o5[0].outcome,/pinged/,'a new restock after the cooldown pings again');
 assert.equal(F.sent.length,2);
});

test('Wasn\'t there: two members mark the alert stale and count against the reporter',async()=>{
 const {service}=await load('discord-service.mjs');const now={t:T0};const F=fakes(now);
 F.db.events.push(ev({source:'member_report',reporter_id:'REP'}));const bot=service(F.deps);await bot.publishPending();
 const postId=[...F.db.posts.keys()][0];
 const click=u=>bot.interaction({type:3,guild_id:'G',member:{user:{id:u},roles:[]},data:{custom_id:'wt:'+postId}});
 let r=await click('A');await r.after();r=await click('A');await r.after();
 assert.equal(F.db.posts.get(postId).state,'live','the same member twice counts once');
 r=await click('B');await r.after();
 assert.equal(F.db.posts.get(postId).state,'stale');
 assert.equal(F.edits.at(-1).msg.embeds[0].title,'Reported not there · Signalé absent');
 assert.equal(F.db.reporters.get('REP').bad,1);
});

test('member reports: checks, second-member confirmation, 30-minute expiry, trusted reporters',async()=>{
 const C=await load('discord-core.mjs');const {service}=await load('discord-service.mjs');
 const base={product:'Delta Reign ETB',store:'Walmart Laval',region:'qc-montreal',chain:'walmart',price:69.97,link:'https://www.walmart.ca/x'};
 assert.match(C.validateReport(base,youngUser(T0),T0).error,/7 days/);
 assert.match(C.validateReport({...base,link:undefined},OLD_USER,T0).error,/link or a photo/);
 assert.match(C.validateReport({...base,link:'http://x.test'},OLD_USER,T0).error,/https/);
 assert.equal(C.validateReport(base,OLD_USER,T0).report.product_kind,'etb');
 const now={t:T0};const F=fakes(now);const bot=service(F.deps);
 const cmd=(u,roles=[])=>bot.interaction({type:2,guild_id:'G',token:'tok',member:{user:{id:u},roles},data:{name:'report',options:Object.entries(base).map(([name,value])=>({name,value}))}});
 let r=await cmd(OLD_USER);assert.equal(r.response.type,5);await r.after();
 assert.equal(F.threads.length,1);assert.equal(F.threads[0].ch,'C-rep');
 const rep=[...F.db.reports.values()][0];assert.equal(rep.status,'pending');
 const confirm=(u,roles=[])=>bot.interaction({type:3,guild_id:'G',member:{user:{id:u},roles},data:{custom_id:'rc:'+rep.id}});
 assert.match((await confirm(OLD_USER)).response.data.content,/second member/,'reporter cannot confirm');
 assert.match((await confirm(youngUser(T0))).response.data.content,/7 days/);
 r=await confirm(OLD_USER2);assert.equal(r.response.type,7);await r.after();
 assert.equal(F.db.reports.get(rep.id).status,'confirmed');
 const e=F.db.events.at(-1);assert.deepEqual([e.source,e.confidence,e.chain_key],['member_report','high','walmart']);
 assert.equal(F.db.reporters.get(OLD_USER).good,1);
 assert.match((await confirm('720000000000000000')).response.data.content,/closed/);
 r=await cmd(OLD_USER);await r.after();const rep2=[...F.db.reports.values()].at(-1);
 now.t+=31*60000;await bot.expireReports();
 assert.equal(F.db.reports.get(rep2.id).status,'expired');
 assert.match(F.edits.at(-1).msg.embeds[0].title,/Expired/);
 const before=F.db.events.length;r=await cmd(OLD_USER,['R-trust']);await r.after();
 assert.equal(F.db.events.length,before+1);assert.equal(F.db.events.at(-1).confidence,'medium','trusted reports post at Medium without waiting');
});

test('reporters become trusted after 10 good reports, not with many false ones',async()=>{
 const C=await load('discord-core.mjs');
 assert.equal(C.isTrustedNow({good:10,bad:0}),true);assert.equal(C.isTrustedNow({good:9,bad:0}),false);assert.equal(C.isTrustedNow({good:12,bad:4}),false);
});

test('weekly speed log: median minutes and false-alert share per store',async()=>{
 const C=await load('discord-core.mjs');
 const p=(s,mins,state='live')=>({store_name:s,first_seen_at:new Date(T0).toISOString(),posted_at:new Date(T0+mins*60000).toISOString(),state});
 const {rows,message}=C.speedLog([p('Boutique FDB',1),p('Boutique FDB',3),p('Boutique FDB',2,'stale'),p('Walmart',20)],T0);
 assert.deepEqual(rows[0],{store:'Boutique FDB',alerts:3,minutes:2,stale:1});
 assert.match(message.embeds[0].description,/Boutique FDB\*\* · 3 alert\(s\) · 2 min median · 33% wasn't there/);
});

test('price check: CAD from TCGplayer and Cardmarket, confidence from agreement, query parsing',async()=>{
 const C=await load('discord-core.mjs');
 const card={name:'Umbreon VMAX',localId:'215',set:{name:'Evolving Skies',cardCount:{official:203}},pricing:{tcgplayer:{unit:'USD',updated:'2026-11-23',holofoil:{marketPrice:2000}},cardmarket:{unit:'EUR',trend:1700}}};
 const q=C.priceQuotes(card,{USD:1.4,EUR:1.55});
 assert.equal(Math.round(q.quotes[0].cad),2800);assert.equal(q.confidence,'high');
 assert.equal(C.priceQuotes({pricing:{tcgplayer:{holofoil:{marketPrice:100}},cardmarket:{trend:200}}},{USD:1,EUR:1}).confidence,'low');
 assert.deepEqual(C.parseCardQuery('umbreon vmax 215/203'),{name:'umbreon vmax',number:'215'});
 assert.deepEqual(C.parseCardQuery('charizard'),{name:'charizard',number:null});
 const m=C.priceMessage(card,q.quotes,q.confidence,'fr','https://x.test/');
 assert.match(m.embeds[0].description,/not Canadian sales/);assert.match(m.embeds[0].footer.text,/English listing/);
});

test('interactions are signature-checked; publisher needs the service role key',async()=>{
 const {verifySignature}=await load('discord-api.mjs');const {isServiceRole}=await load('discord-auth.mjs');
 const {subtle}=globalThis.crypto;const kp=await subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
 const pub=Buffer.from(await subtle.exportKey('raw',kp.publicKey)).toString('hex');
 const body='{"type":1}',ts='1700000000';
 const sig=Buffer.from(await subtle.sign({name:'Ed25519'},kp.privateKey,new TextEncoder().encode(ts+body))).toString('hex');
 assert.equal(await verifySignature(pub,sig,ts,body),true);
 assert.equal(await verifySignature(pub,sig,ts,body+' '),false);
 assert.equal(await verifySignature(pub,'00'.repeat(64),ts,body),false);
 assert.equal(await verifySignature('',sig,ts,body),false);
 assert.equal(isServiceRole('Bearer secret-key','secret-key'),true);
 assert.equal(isServiceRole('Bearer secret-kez','secret-key'),false);
 assert.equal(isServiceRole(null,'secret-key'),false);assert.equal(isServiceRole('Bearer x',''),false);
 const {serverKeys}=await load('discord-auth.mjs');
 const keys=serverKeys({SUPABASE_SERVICE_ROLE_KEY:'legacy-service-role-jwt-0123456789',SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_abcdefghijklmnopqrstuvwxyz'})});
 assert.equal(keys.length,2);
 assert.equal(isServiceRole(null,keys,'sb_secret_abcdefghijklmnopqrstuvwxyz'),true,'Supabase Cron sends the secret key as apikey');
 assert.equal(isServiceRole('Bearer legacy-service-role-jwt-0123456789',keys),true);
 assert.equal(isServiceRole(null,keys,'sb_publishable_abcdefghijklmnopqrstuvwxyz'),false,'the public key is refused');
 assert.equal(isServiceRole(null,serverKeys({}),'anything'),false,'no keys configured: refuse');
});

test('rate limits: the client waits as Discord asks instead of retrying at once',async()=>{
 const {discordClient}=await load('discord-api.mjs');const waits=[];let calls=0;
 const fetch=async()=>(++calls===1?{status:429,ok:false,json:async()=>({retry_after:1.5})}:{status:200,ok:true,text:async()=>'{"id":"M1"}'});
 const c=discordClient({token:'t',appId:'a',fetch,wait:async ms=>waits.push(ms)});
 assert.deepEqual(await c.send('C',{content:'x'}),{id:'M1'});assert.deepEqual(waits,[1500]);
});

test('setup creates roles, read-only alert channels and spam rules, and is safe to run twice',async()=>{
 const {service}=await load('discord-service.mjs');const now={t:T0};const F=fakes(now);
 const roles=[],chans=[],rules=[];let cmds=null;
 Object.assign(F.discord,{roles:async()=>roles.map((r,i)=>({id:'R'+i,name:r.name})),channels:async()=>chans.map((c,i)=>({id:'C'+i,...c})),createRole:async(g,r)=>{roles.push(r);return r},createChannel:async(g,c)=>{chans.push(c);return {id:'C'+(chans.length-1)}},registerCommands:async(g,c)=>{cmds=c},automodRules:async()=>rules,createAutomod:async(g,r)=>{rules.push(r)}});
 const bot=service(F.deps);await bot.setup();
 const names=chans.map(c=>c.name);
 for(const n of ['qc-montreal','on-gta','online-canada','pokemon-center','amazon-ca','report-a-drop','general','général','speed-log','mod-queue'])assert.ok(names.includes(n),n);
 const mtl=chans.find(c=>c.name==='qc-montreal');const everyone=mtl.permission_overwrites.find(p=>p.id==='G');
 assert.ok(BigInt(everyone.deny)&(1n<<10n),'region channel hidden from members without the region role');
 const welcome=chans.find(c=>c.name==='bienvenue-welcome').permission_overwrites.find(p=>p.id==='G');
 assert.ok(BigInt(welcome.deny)&(1n<<11n),'alert and info channels are read-only');
 assert.equal(chans.find(c=>c.name==='report-a-drop').type,15);
 assert.ok(roles.every(r=>r.mentionable===false),'members cannot ping roles');
 assert.deepEqual(cmds.map(c=>c.name),['price','prix','report','link','flag']);
 assert.equal(rules.length,3);
 assert.ok(rules.every(r=>r.actions.every(x=>x.type===1)),'AutoMod rules only block: a timeout (type 3) needs Moderate Members, which the bot is not given');
 const counts=[roles.length,chans.length,rules.length];await bot.setup();
 assert.deepEqual([roles.length,chans.length,rules.length],counts,'second run creates nothing');
});

test('/link gives a one-time code; the Settings panel accepts only that shape',async()=>{
 const {service}=await load('discord-service.mjs');const F=fakes({t:T0});
 const r=await service(F.deps).interaction({type:2,guild_id:'G',member:{user:{id:OLD_USER},roles:[]},data:{name:'link'}});
 const code=r.response.data.content.match(/\*\*([A-Z2-9]{8})\*\*/)[1];assert.equal(r.response.data.flags,64,'only the member sees it');
 assert.deepEqual(F.db.codes,[{c:code,u:OLD_USER}]);
 require('../discord-link.js');const L=globalThis.CardsteadDiscordCore;
 assert.equal(L.cleanCode(' '+code.toLowerCase()+' '),code);assert.equal(L.cleanCode('ABC'),'');assert.equal(L.cleanCode('ABCDEFG1'),'','no I, O, 0 or 1');
 assert.match(L.statusText({linked:true,dms_enabled:false}),/DMs are off/);
});

test('database: every Discord table has RLS on and nothing is granted to anonymous visitors',()=>{
 const sql=fs.readFileSync(path.join(ROOT,'migrations/002-discord-drops.sql'),'utf8');
 const tables=[...sql.matchAll(/create table if not exists public\.(\w+)/g)].map(m=>m[1]);
 assert.deepEqual(tables,['drop_events','discord_posts','discord_wasnt_there','discord_reports','discord_reporters','discord_link_codes','discord_links']);
 assert.match(sql,/enable row level security/);assert.match(sql,/revoke all on public\.%I from public, anon, authenticated/);
 assert.doesNotMatch(sql,/grant [^;]* to anon/i);
 assert.doesNotMatch(sql,/create policy/i,'no policies: only the service role reads these tables');
 assert.match(sql,/discord_dm_targets[\s\S]*where l\.dms_enabled/,'DMs only for members who turned them on');
 const cfg=fs.readFileSync(path.join(ROOT,'supabase/config.toml'),'utf8');assert.match(cfg,/discord-interactions\]\r?\nverify_jwt = false/);
 for(const f of ['discord-interactions','discord-publisher'])assert.doesNotMatch(fs.readFileSync(path.join(ROOT,'supabase/functions',f,'index.ts'),'utf8'),/sk_|Bot [A-Za-z0-9]{20}/,'no token in code');
});

test('pipeline contract additions: PC ETB, packs, Build & Battle, barcode vs title, MSRP wording, event key, Amazon 24 h',async()=>{
 const C=await load('discord-core.mjs');
 assert.equal(C.kindFromText('Pokémon Center Elite Trainer Box Delta Reign'),'etb_pc');
 assert.equal(C.kindFromText('Delta Reign ETB'),'etb');
 assert.equal(C.kindFromText('Build & Battle Box'),'build_battle');
 assert.equal(C.kindFromText('Delta Reign booster pack'),'pack');
 assert.equal(C.productRole(C.normalizeEvent(ev({product_kind:'etb_pc'}))),'ETB');
 assert.equal(C.productRole(C.normalizeEvent(ev({product_kind:'pack'}))),'Packs, bundles & blisters');
 const t=C.normalizeEvent(ev({matched_by:'title'}));assert.equal(t.confidence,'medium','title match is Medium at most');
 assert.match(C.alertMessage(t,'live',{}).embeds[0].footer.text,/Matched by title/);
 assert.equal(C.normalizeEvent(ev({matched_by:'barcode',product_upc:'0820650-85412'})).product_upc,'082065085412');
 assert.equal(C.verdict(79.99,null,79.99).en,'At MSRP');assert.match(C.verdict(89.99,null,79.99).en,/^Over MSRP by CA\$10\.00/);
 assert.match(C.alertMessage(C.normalizeEvent(ev()),'live',{}).embeds[0].footer.text,/MSRP CA\$79\.99/);
 assert.equal(C.eventKey('s','p',true,Date.parse('2026-11-24T19:42:00Z')),'s|p|true|2026-11-24T19');
 const pc=C.normalizeEvent(ev({product_name:'Delta Reign Pokémon Center Elite Trainer Box',product_kind:'etb_pc'}));
 assert.equal(C.matchingWatch(pc,[{product:'Delta Reign ETB',enabled:true,ceiling:200,language:'any',format:'etb'}],T0),null,'a regular ETB watch never matches the Pokémon Center ETB');
 assert.ok(C.matchingWatch(pc,[{product:'Delta Reign Pokemon Center ETB',enabled:true,ceiling:200,language:'any',format:'etb'}],T0));
 const amz=C.normalizeEvent(ev({chain_key:'amazon-ca',region:null,store_key:'amazon',store_name:'Amazon.ca',source:'amazon_api',first_seen_at:new Date(T0-25*3600e3).toISOString()}));
 assert.equal(C.planAlert(amz,null,T0).action,'skip','no Amazon price older than 24 h');
 assert.match(C.alertMessage(amz,'live',{now:T0}).embeds[0].fields[1].value,/Check price at Amazon/);
 assert.match(C.alertMessage(amz,'live',{now:T0-2*3600e3}).embeds[0].fields[1].value,/CA\$94\.99/);
 const sql=fs.readFileSync(path.join(ROOT,'migrations/002-discord-drops.sql'),'utf8');
 assert.match(sql,/event_key text unique/);assert.match(sql,/'etb_pc','pack'/);assert.match(sql,/not \(matched_by = 'title' and confidence = 'high'\)/);
});

test('Amazon tag: one setting (site /api/config), same link rules as affiliate.js',async()=>{
 const C=await load('discord-core.mjs');const A=require('../affiliate.js');
 for(const u of ['https://www.amazon.ca/dp/B0TEST','https://amazon.ca/s?k=etb','https://www.amazon.ca/gp/aws/cart/add.html?ASIN.1=B0X&Quantity.1=1','http://www.amazon.ca/dp/B0','https://www.amazon.com/dp/B0','https://evil.test/?amazon.ca'])
  assert.equal(C.amazonLink(u,'cardstead-20'),A.amazon(u,'cardstead-20'),u);
 assert.equal(C.amazonLink('https://www.amazon.ca/dp/B0','bad tag'),'https://www.amazon.ca/dp/B0','invalid tags are ignored');
 const {service}=await load('discord-service.mjs');const now={t:T0};const F=fakes(now);let calls=0;
 F.deps.fetch=async u=>{calls++;assert.equal(u,'https://pokeflip-studio.vercel.app/api/config');return {ok:true,json:async()=>({amazonTag:'cardstead-20'})}};
 F.db.events.push(ev({chain_key:'amazon-ca',region:null,store_key:'amazon',store_name:'Amazon.ca',url:'https://www.amazon.ca/dp/B0TEST',source:'amazon_api'}),ev({id:'e9',chain_key:'amazon-ca',region:null,store_key:'amazon',store_name:'Amazon.ca',product_key:'other',url:'https://www.amazon.ca/dp/B0OTHER',source:'amazon_api'}));
 await service(F.deps).publishPending();
 assert.equal(F.sent[0].msg.components[0].components[0].url,'https://www.amazon.ca/dp/B0TEST?tag=cardstead-20');
 assert.equal(calls,1,'tag cached between alerts');
});

test('setup: verification Medium, Onboarding within Discord limits (ids kept on re-runs), one welcome message edited not duplicated',async()=>{
 const {service}=await load('discord-service.mjs');const C=await load('discord-core.mjs');const now={t:T0};const F=fakes(now);
 const roles=[],chans=[{name:'general',type:0}],rules=[],sent=[],edits=[],patches=[];let onboarding=null;
 Object.assign(F.discord,{roles:async()=>roles.map((r,i)=>({id:'R'+i,name:r.name})),channels:async()=>chans.map((c,i)=>({id:'C'+i,...c})),createRole:async(g,r)=>{roles.push(r);return r},createChannel:async(g,c)=>{chans.push(c);return {id:'C'+(chans.length-1)}},registerCommands:async()=>{},automodRules:async()=>rules,createAutomod:async(g,r)=>{rules.push(r)},
  patchGuild:async(g,b)=>{patches.push(b)},getOnboarding:async()=>onboarding,putOnboarding:async(g,b)=>{onboarding=JSON.parse(JSON.stringify(b))},
  recentMessages:async(ch)=>sent.filter(m=>m.ch===ch).map((m,i)=>({id:'W'+i,author:{id:'APP'},embeds:m.msg.embeds})),
  send:async(ch,msg)=>{sent.push({ch,msg});return {id:'W'+sent.length}},edit:async(ch,id,msg)=>{edits.push({ch,id,msg})}});
 const bot=service(F.deps);const log=await bot.setup();
 assert.deepEqual(patches,[{verification_level:2}]);
 assert.ok(log.some(l=>/^onboarding 4 questions, 11 default channels$/.test(l)),log.join(' | '));
 assert.equal(onboarding.enabled,true);
 assert.deepEqual(onboarding.prompts.map(p=>p.title),['Region / Région','Stores / Magasins','Products / Produits','Language / Langue']);
 assert.deepEqual(onboarding.prompts.map(p=>p.options.length),[8,8,6,2]);
 assert.equal(onboarding.prompts[3].single_select,true);
 const ids=new Map(chans.map((c,i)=>['C'+i,c]));
 const defaults=onboarding.default_channel_ids.map(id=>ids.get(id));
 assert.ok(defaults.length>=7,'Discord needs at least 7 default channels');
 const writable=defaults.filter(c=>!(c.permission_overwrites||[]).some(p=>p.id==='G'&&BigInt(p.deny)&(1n<<11n)));
 assert.ok(writable.length>=5,'at least 5 where @everyone can send');
 assert.ok(defaults.every(c=>!(c.permission_overwrites||[]).some(p=>p.id==='G'&&BigInt(p.deny)&(1n<<10n))),'every default channel is visible to @everyone');
 for(const p of onboarding.prompts)for(const o of p.options){assert.equal(o.role_ids.length,1);assert.ok(o.title.length<=50)}
 assert.equal(sent.filter(m=>m.msg.embeds?.[0]?.title===C.WELCOME_TITLE).length,1,'welcome posted once');
 assert.match(sent.find(m=>m.msg.embeds?.[0]?.title===C.WELCOME_TITLE).msg.embeds[1].description,/Bienvenue/);
 const firstIds=JSON.stringify(onboarding.prompts.map(p=>[p.id,p.options.map(o=>o.id)]));
 now.t+=3600e3;await bot.setup();
 assert.equal(JSON.stringify(onboarding.prompts.map(p=>[p.id,p.options.map(o=>o.id)])),firstIds,'re-run keeps prompt and option ids');
 assert.equal(sent.filter(m=>m.msg.embeds?.[0]?.title===C.WELCOME_TITLE).length,1,'re-run does not post a second welcome');
 assert.equal(edits.length,1,'re-run edits the welcome');
 assert.throws(()=>C.onboardingBody({roles:{},channels:{},existing:null,now:T0}),/missing role/);
});

test('coming drops: same grouping as the website calendar, one message edited daily, official dates labelled',async()=>{
 const C=await load('discord-core.mjs');const Cal=require('../calendar.js');
 const cal=JSON.parse(fs.readFileSync(path.join(ROOT,'data/release-calendar.json'),'utf8'));
 const official=JSON.parse(fs.readFileSync(path.join(ROOT,'data/official-releases.json'),'utf8'));
 const today='2026-11-26';
 const mine=C.comingReleases(cal,official,today),site=Cal.releases(cal,official,today);
 assert.deepEqual(mine.map(r=>[r.set,r.date,r.dateDiffers,r.products.length]),site.map(r=>[r.set,r.date,r.dateDiffers,r.products.length]),'bot and website agree');
 const fake={items:[{date:'2027-02-05',set:'Flowing Fists',code:'FF',kind:'etb'},{date:'2027-02-05',set:'Flowing Fists',code:'FF',kind:'box'},{date:'2026-12-04',set:'30th Celebration',code:'30C',kind:'tin'},{date:'2026-01-01',set:'Old',kind:'pack'}]};
 const off={releases:[{set:'Flowing Fists',date:'2027-02-06',prerelease:'2027-01-23',status:'announced',sources:[{name:'x',url:'https://example.test/ff'}]}]};
 const list=C.comingReleases(fake,off,today);
 assert.deepEqual(list.map(r=>r.set),['30th Celebration','Flowing Fists'],'past releases dropped, soonest first');
 const m=C.comingMessage(list,{today,siteUrl:'https://pokeflip-studio.vercel.app/'}),d=m.embeds[0].description;
 assert.equal(m.embeds[0].title,C.COMING_TITLE);
 assert.match(d,/\*\*Flowing Fists\*\* \(FF\) · <t:\d+:D> · Announced · Annoncé · presale lists 2027-02-05/);
 assert.match(d,/\*\*30th Celebration\*\* \(30C\) · <t:\d+:D> · Presale estimate/);
 assert.match(d,/\[source\]\(https:\/\/example\.test\/ff\)/);
 assert.deepEqual(m.allowed_mentions,{parse:[]},'never pings');

 const {service}=await load('discord-service.mjs');const now={t:Date.parse('2026-11-26T12:00:00Z')};const F=fakes(now);
 const posted=[],edited=[];
 F.discord.channels=async()=>[{id:'C-cd',name:'coming-drops',type:0}];
 F.discord.recentMessages=async()=>posted.map((p,i)=>({id:'P'+i,author:{id:'APP'},embeds:p.embeds}));
 F.discord.send=async(ch,msg)=>{posted.push(msg);return {id:'P'+posted.length}};
 F.discord.edit=async(ch,id,msg)=>{edited.push({ch,id})};
 F.deps.fetch=async u=>({ok:true,json:async()=>(/official/.test(u)?off:fake)});
 const bot=service(F.deps);
 assert.deepEqual(await bot.comingDrops(),{sets:2,action:'posted'});
 assert.deepEqual(await bot.comingDrops(),{sets:2,action:'updated'});
 assert.equal(posted.length,1,'never a second message');assert.deepEqual(edited,[{ch:'C-cd',id:'P0'}]);
});

test('a failed post stays queued and is tried again, up to 5 tries; a post saved nowhere is never sent twice',async()=>{
 const {service}=await load('discord-service.mjs');const C=await load('discord-core.mjs');const now={t:T0};const F=fakes(now);
 let down=true;const send=F.discord.send;F.discord.send=async(ch,msg)=>{if(down){const e=Error('Discord POST /channels -> 503: unavailable');e.status=503;throw e}return send(ch,msg)};
 F.db.events.push(ev());
 let out=await service(F.deps).publishPending();
 assert.match(out[0].outcome,/^retry 1: Discord POST/);assert.equal(F.db.events[0].processed_at,undefined,'still queued');assert.equal(C.triesSoFar(F.db.events[0].discord_outcome),1);
 down=false;now.t+=60000;out=await service(F.deps).publishPending();
 assert.match(out[0].outcome,/^posted: restock, pinged/);assert.equal(F.db.events[0].processed_at,1);assert.equal(F.sent.length,1);
 // Gives up after MAX_TRIES.
 down=true;F.db.events.push(ev({id:'e9',store_key:'other',store_name:'Other',first_seen_at:new Date(now.t).toISOString(),discord_outcome:'retry 4: Discord 503'}));
 out=await service(F.deps).publishPending();assert.match(out[0].outcome,/^error after 5 tries: /);assert.equal(F.db.events.at(-1).processed_at,1);
 // Sent but not saved: never retried (it would post twice).
 down=false;const G=fakes(now);G.store.upsertPost=async()=>{throw Error('Database POST /discord_posts -> 500')};G.db.events.push(ev({first_seen_at:new Date(now.t).toISOString()}));
 out=await service(G.deps).publishPending();assert.match(out[0].outcome,/^error after 1 try: posted, but not saved/);assert.equal(G.sent.length,1);assert.equal(G.db.events[0].processed_at,1);
});

test('stock seen more than 30 minutes ago is never announced as in stock (after a pause); sold out still updates the post',async()=>{
 const {service}=await load('discord-service.mjs');const C=await load('discord-core.mjs');const now={t:T0};const F=fakes(now);
 const old=new Date(T0-45*60000).toISOString();
 assert.equal(C.knownAt({first_seen_at:old,created_at:new Date(T0).toISOString()}),T0,'a member report confirmed late is new news');
 F.db.events.push(ev({first_seen_at:old,created_at:old}));
 let out=await service(F.deps).publishPending();
 assert.match(out[0].outcome,/^skipped: in-stock sighting older than 30 min/);assert.equal(F.sent.length,0);
 F.db.events.push(ev({id:'e2',first_seen_at:new Date(T0).toISOString()}));await service(F.deps).publishPending();assert.equal(F.sent.length,1);
 now.t+=2*3600e3;F.db.events.push(ev({id:'e3',in_stock:false,first_seen_at:old,created_at:old}));out=await service(F.deps).publishPending();
 assert.match(out[0].outcome,/^edited: sold out/,'an old sold-out still corrects a live post');
 const {runPush}=await load('push-core.mjs');
 const marked=[],sent=[];const store={pendingEvents:async()=>[ev({id:'p1',first_seen_at:old,created_at:old}),ev({id:'p2',first_seen_at:new Date(T0).toISOString()})],
  subscriptions:async()=>[{id:'s',prefs:{},lang:'en'}],lastDelivery:async()=>null,recordDelivery:async()=>{},markEvent:async id=>marked.push(id),removeSubscription:async()=>{}};
 const r=await runPush({store,send:async(s,p)=>{sent.push(p);return {ok:true}},now:()=>T0});
 assert.equal(r.stale,1);assert.equal(r.sent,1);assert.deepEqual(marked,['p1','p2']);
});

test('sightings sent from the app wait for a second member like /report; bad ones are refused with the reason',async()=>{
 const {service}=await load('discord-service.mjs');const now={t:T0};const F=fakes(now);
 const base={status:'queued',product:'Destined Rivals Elite Trainer Box',store:'Walmart Brossard',region:'qc-montreal',chain:'walmart',city:'Brossard',link:'https://www.walmart.ca/en/ip/123',price_cad:64.97,lang:'EN'};
 F.db.app.push({id:'a1',discord_user_id:OLD_USER,...base},{id:'a2',discord_user_id:youngUser(T0),...base},{id:'a3',discord_user_id:OLD_USER,...base,region:'mars'});
 const bot=service(F.deps);
 assert.equal(await bot.appReports(),1);
 assert.equal(F.threads.length,1,'one forum post in #report-a-drop');assert.equal(F.threads[0].ch,'C-rep');
 const [r]=[...F.db.reports.values()];
 assert.equal(r.status,'pending');assert.equal(r.reporter_id,OLD_USER);assert.equal(r.chain_key,'walmart');assert.ok(r.thread_id,'thread kept for the confirm button');
 assert.equal(F.db.events.length,0,'nothing reaches the alert channels before a second member confirms');
 assert.deepEqual(F.db.app.map(a=>a.status),['sent','refused','refused']);
 assert.match(F.db.app[1].outcome,/7 days/);assert.match(F.db.app[2].outcome,/region/);
 assert.equal(await bot.appReports(),0,'each sighting is posted once');assert.equal(F.threads.length,1);
});

test('the app checks a sighting with the same rules as /report before sending it',async()=>{
 require('../discord-link.js');const L=globalThis.CardsteadDiscordCore;const C=await load('discord-core.mjs');
 assert.deepEqual(L.REGIONS.map(r=>r[0]),C.REGIONS.map(r=>r.key),'same regions as the bot');
 assert.deepEqual(L.CHAINS.map(c=>c[0]).filter(Boolean).sort(),C.CHAINS.map(c=>c.key).sort(),'same chains as the bot');
 const ok=L.sighting({product:' Destined Rivals ETB ',store:'EB Games Laval',region:'qc-montreal',chain:'bestbuy-ebgames',link:'https://www.ebgames.ca/x',price:'64,97 $',lang:'fr'});
 assert.deepEqual(ok.args,{p_product:'Destined Rivals ETB',p_store:'EB Games Laval',p_region:'qc-montreal',p_chain:'bestbuy-ebgames',p_city:null,p_link:'https://www.ebgames.ca/x',p_price:64.97,p_lang:'FR'});
 assert.match(L.sighting({...ok.args,product:'Destined Rivals ETB',store:'x y',region:'qc-montreal',link:'http://a.test/'}).error,/https/);
 assert.match(L.sighting({product:'Destined Rivals ETB',store:'EB',region:'nowhere',link:'https://a.test/'}).error,/region/);
 assert.match(L.sighting({product:'Destined Rivals ETB',store:'EB',region:'bc',link:'https://a.test/',price:'0'}).error,/Price/);
 assert.equal(L.sighting({product:'Destined Rivals ETB',store:'EB',region:'bc',link:'https://a.test/',price:''}).args.p_price,null);
});
