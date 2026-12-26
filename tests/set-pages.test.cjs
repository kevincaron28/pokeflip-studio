const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('fs');const os=require('os');const path=require('path');
const P=import('../tools/build-set-pages.mjs'),B=import('../tools/build-sets.mjs');
const SITE='https://cardstead.kcaron.top';
const day=(from,n)=>new Date(Date.parse(from)+n*864e5).toISOString().slice(0,10);
/** A small site: a main set, an older set with the same name, a promo group with a made-up recent date, a set with no price, and one not out yet. */
function data(over={}){
 const asOf='2026-12-24T15:52:31.403Z',dates=Array.from({length:31},(_,i)=>day('2026-11-24',i));
 const s=(id,name,x={})=>({id,name,code:'',released:'2026-11-06',series:'mega-evolution',seriesName:'Mega Evolution',cards:3,priced:2,listed:1,setValueUsd:30,chase:[[11,'Big <Rex> ex - 2/3','2/3','Special Illustration Rare',20]],sealed:{},...x});
 const files={10:{cards:[[12,'Small Fry','1/3','Common',{Normal:10,'Reverse Holofoil':12}],[11,'Big <Rex> ex - 2/3','2/3','Special Illustration Rare',{Holofoil:20}],[13,'Odd One','3/3','Rare',{},{Normal:7}]]}};
 for(const id of [20,30,40])files[id]=files[10];
 files[40]={cards:[[14,'Sample','1','None',{}]]};
 return {index:{asOf,sets:[s(10,'Test & Reign',{logo:'https://assets.tcgdex.net/en/me/x/logo.webp',sealed:{pack:[99,5],box:[98,100]}}),s(20,'Test and Reign',{released:'2006-05-01'}),s(30,'Odd Promos',{series:'other',seriesName:'Promos & special products',released:'2026-12-23'}),s(40,'No Price Samples',{series:'other',seriesName:'Promos & special products',released:'2002-08-02',priced:0,cards:1,setValueUsd:0,chase:[]})]},
  setFile:id=>{if(!files[id])throw new Error('missing');return files[id]},
  calendar:{asOf,items:[{date:'2027-02-06',setId:50,set:'Next Fists',code:'NXT',productId:1,name:'Next Fists Booster Box',kind:'box',marketUsd:100},{date:'2027-02-06',setId:50,set:'Next Fists',code:'NXT',productId:2,name:'Next Fists Pokemon Center Box',kind:'etb-pc',marketUsd:null},{date:'2027-01-15',setId:60,set:'Miscellaneous Cards & Products',code:'M',productId:3,name:'Box',kind:'other',marketUsd:5}]},
  official:{releases:[{set:'Next Fists',series:'Mega Evolution',date:'2027-02-06',prerelease:'2027-01-23',status:'announced',note:'Announced.',noteFr:'Annoncé.',sources:[{name:'Source',url:'https://example.com/a'}]}]},
  namesFr:{10:'Règne Test'},pack:{fx:{usdToCad:1.5,date:'2026-12-23'}},
  history:{dates,fx:dates.map(()=>1.5),series:{'99':dates.map((_,i)=>4+i/30),'11|Holofoil':dates.map(()=>20)}},...over};
}
const page=async(d,id,lang)=>{const m=await P,c=m.context(d);return m.setPage(c,c.index.sets.find(s=>s.id===id),d.setFile(id).cards,lang)};

test('a set page holds every card and price as plain HTML, with no script to run',async()=>{
 const en=await page(data(),10,'en');
 assert.match(en,/<html lang="en">/);assert.match(en,/<h1>Test &amp; Reign: card list and prices in CA\$<\/h1>/);
 for(const x of ['Small Fry','Odd One','$15.00','$18.00','$30.00'])assert.ok(en.includes(x),x);
 assert.match(en,/Odd One<small>Rare<\/small><\/th><td class="n"><span>\$10\.50 <i>\(asking price\)<\/i>/,'an asking price is never shown as a sale');
 assert.ok(en.includes('Big &lt;Rex&gt; ex')&&!en.includes('<Rex>'),'names are escaped');
 assert.deepEqual([...en.matchAll(/<script[^>]*>/g)].map(m=>m[0]),['<script type="application/ld+json">'],'structured data only');
 const ld=JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(en)[1]);assert.equal(ld['@type'],'BreadcrumbList');assert.equal(ld.itemListElement.length,3);
 assert.doesNotMatch(en,/"Offer"|"Product"/,'Cardstead sells nothing, so no offer markup');
});

test('prices are dated with the day they were read, never "today"',async()=>{
 const en=await page(data(),10,'en'),fr=await page(data(),10,'fr');
 assert.match(en,/Prices read on <time datetime="2026-12-24T15:52:31\.403Z">December 24, 2026<\/time>/);
 assert.match(fr,/Prix relevés le <time datetime="2026-12-24T15:52:31\.403Z">24 décembre 2026<\/time>/);
 assert.doesNotMatch(en+fr,/\btoday\b|aujourd/i);
 assert.match(en,/1\.5000 CAD/);assert.match(en,/Bank of Canada rate of December 23, 2026/);
 const m=await P;assert.equal(m.day('2026-12-25T02:00:00Z','en'),'December 24, 2026','the day in Toronto');assert.equal(m.day('2026-05-01','fr'),'1er mai 2026');
});

test('trends come from the price history, and only when it reaches the day the prices were read',async()=>{
 const en=await page(data(),10,'en');assert.match(en,/<span class="tr up">\+25%<\/span>/);assert.match(en,/30 days <span class="tr flat">0%<\/span>/);
 const d=data();d.index.asOf='2027-01-10T15:00:00Z';assert.doesNotMatch(await page(d,10,'en'),/class="tr /,'old history shows no trend');
 assert.doesNotMatch(await page(data({history:null}),10,'en'),/class="tr /);
});

test('French page: its own address, French name beside the English one, tu, French prices',async()=>{
 const m=await P,fr=await page(data(),10,'fr'),en=await page(data(),10,'en');
 assert.match(fr,/<html lang="fr">/);assert.match(fr,/<h1>Règne Test \(Test &amp; Reign\) : liste des cartes et prix en \$ CA<\/h1>/);
 assert.match(fr,/15,00\s\$/);assert.match(fr,/Illustration spéciale rare/);assert.match(fr,/cartes anglaises/);
 assert.doesNotMatch(fr,/\b(vous|votre|vos)\b/i);
 for(const [html,lang] of [[en,'en'],[fr,'fr']]){
  assert.ok(html.includes(`<link rel="canonical" href="${SITE}${m.urlPath(lang,'test-and-reign')}">`));
  for(const l of ['en','fr'])assert.ok(html.includes(`hreflang="${l}" href="${SITE}${m.urlPath(l,'test-and-reign')}"`));
 }
 assert.ok(en.includes('href="/#/sets/10"')&&fr.includes('href="/?lang=fr#/sets/10"'),'opens the same set in the app');
});

test('French page: a card’s official French name when it is known, its English name under it; never on the English page',async()=>{
 const d=data({cardsFr:{12:'Petite Friture',11:'Grand <Rex>-ex'}}),fr=await page(d,10,'fr'),en=await page(d,10,'en');
 assert.match(fr,/Petite Friture<small lang="en">Small Fry<\/small><small>Commune<\/small>/);
 assert.match(fr,/<strong>Grand &lt;Rex&gt;-ex<\/strong><span lang="en">Big &lt;Rex&gt; ex<\/span>/);
 assert.match(fr,/Carte vedette : Grand &lt;Rex&gt;-ex/);
 assert.match(fr,/<th scope="row">Odd One<small>/,'no French name: the English one, once');
 assert.match(fr,/Noms français des cartes : TCGdex/);assert.doesNotMatch(en,/Petite Friture|TCGdex/);
});

test('French card names: only a sure match, by product id or by set and number, with the same English name',async()=>{
 const m=await import('../tools/build-card-names-fr.mjs');
 assert.deepEqual(m.names('const card: Card = {\n\tname: {\n\t\ten: "Boss\'s \\"Orders\\"",\n\t\t\'es-mx\': "x",\n\t\tfr: \'Ordres d\\\'un Boss\'\n\t},\n\tattacks: [{\n\t\tname: {\n\t\t\ten: "No"\n\t\t}\n\t}]'),{en:'Boss\'s "Orders"',fr:"Ordres d'un Boss"});
 for(const [a,b] of [['Miraidon - 082 [Staff]','Miraidon'],['Celebi Prism Star','Celebi ◇'],['Umbreon Star','Umbreon ☆'],['Nidoran F','Nidoran♀'],['Pikachu (Delta Species) - 035 (Value Pack)','Pikachu δ'],["Professor's Research [Professor Oak] - 178/182","Professor's Research"]])assert.equal(m.compareName(a),m.compareName(b),a);
 assert.notEqual(m.compareName('Unown [Z]'),m.compareName('Unown [E]'));assert.notEqual(m.compareName('Lucario LV.X'),m.compareName('Lucario'));
 assert.equal(m.compareNumber('082'),m.compareNumber('82/100'));assert.equal(m.compareNumber('TG01/TG30'),'tg1');
 const db=[{en:'Test Set',group:7,cards:[{number:'001',en:'Charizard',fr:'Dracaufeu',ids:[1]},{number:'2',en:'Bulbasaur',fr:'Bulbizarre',ids:[]},{number:'3',en:'Fire Energy',fr:'Énergie Fire',ids:[3]},{number:'4',en:'Pikachu',fr:'Pikachu',ids:[4]},{number:'5',en:'Seel',fr:'Otaria',ids:[]},{number:'6',en:'Mew',ids:[6]}]},
  {en:'Other Set',group:8,cards:[{number:'9',en:'Wrong One',fr:'Mauvaise',ids:[5,9]},{number:'1',en:'Slowbro',fr:'Flagadoss',ids:[10]},{number:'2',en:'Slowbro',fr:'Autre nom',ids:[10]}]}];
 const ours=[{id:7,name:'Test Set',cards:[[1,'Charizard - 001/100','001/100'],[2,'Bulbasaur (Cosmos Holo)','002/100'],[3,'Fire Energy','3'],[4,'Pikachu','4'],[5,'Seel','5'],[6,'Mew','6'],[9,'Ivysaur','2'],[10,'Slowbro','77']]}];
 assert.deepEqual(m.frenchCards(ours,db),{1:'Dracaufeu',2:'Bulbizarre',5:'Otaria'},'no guess when the names, the number or two French names disagree');
});

test('a sealed product’s page: price, price per pack, trend, a year of prices as a plain picture, French name by kind and set',async()=>{
 const m=await P,d=data();d.pack={...d.pack,generated:'2026-12-24T15:50:00Z',sets:[{groupId:10,sealed:[[98,'Test & Reign Booster Box','box',100],[99,'Test & Reign Booster Pack','pack',5],[97,'Test & Reign <Big> Tin [A]','tin',null],[96,'Costco Test & Reign Booster Box','box',90]]},{groupId:999,sealed:[[95,'Set without a page Tin','tin',4]]}]};
 const c=m.context(d),of=(id,l)=>m.productPage(c,c.products.find(p=>p.id===id),l);
 assert.deepEqual(c.products.map(p=>p.id),[98,99,97,96,1,2],'a product of a set with no page has none');
 const en=of(98,'en'),fr=of(98,'fr');
 assert.match(en,/<h1>Test &amp; Reign Booster Box: price in CA\$<\/h1>/);assert.match(en,/It sells for about \$150\.00\. That is about \$4\.17 per pack \(36 packs\)/);
 assert.match(fr,/<h1>Boîte de boosters Règne Test : prix en \$ CA<\/h1>/);assert.match(fr,/<p class="note" lang="en">Test &amp; Reign Booster Box<\/p>/);
 assert.ok(en.includes(`<link rel="canonical" href="${SITE}/products/test-and-reign-booster-box/">`)&&en.includes(`hreflang="fr" href="${SITE}/fr/products/test-and-reign-booster-box/"`));
 assert.ok(en.includes('href="/#/product/sealed%3A98"')&&fr.includes('href="/fr/sets/test-and-reign/"'));
 assert.doesNotMatch(en,/<svg/,'no graph without a price history');assert.doesNotMatch(of(96,'en'),/per pack/,'a pack count is never assumed for a store bundle');
 const pack=of(99,'en');assert.match(pack,/<svg class="g-svg"[^>]*aria-label="Price graph: \$6\.00 on November 24, 2026, \$7\.50 on December 24, 2026\."/);assert.match(pack,/\+25%/);assert.match(pack,/<dt>Lowest<\/dt><dd>\$6\.00<small>since November 24, 2026/);
 const none=of(97,'en');assert.match(none,/noindex,follow/);assert.match(none,/no recent sale to give a price/);assert.ok(!none.includes('<Big>'));
 const soon=of(1,'fr');assert.match(soon,/qui sort le 6 février 2027\. Son prix de prévente est d’environ 150,00/);assert.ok(soon.includes('#/drops/calendar'));
 assert.doesNotMatch(en+fr+soon,/"Offer"|"Product"|<script>|\b[Vv](ous|otre)\b|style=/);
 const set=await page(d,10,'en');assert.match(set,/<a href="\/products\/test-and-reign-booster-box\/">Booster box<\/a>/);assert.match(set,/<ul class="chips"><li><a href="\/products\/test-and-reign-big-tin-a\/">/);
});

test('addresses: from the name, unique, and the same before and after release',async()=>{
 const m=await P;
 assert.equal(m.slugify('Pokemon GO'),'pokemon-go');assert.equal(m.slugify('SVE: Scarlet & Violet Energies'),'scarlet-and-violet-energies');assert.equal(m.slugify("Champion's Path"),'champions-path');
 const map=m.slugMap([{id:20,name:'Test and Reign'},{id:10,name:'Test & Reign'}]);
 assert.equal(map.get(10),'test-and-reign','the older set keeps the plain address');assert.equal(map.get(20),'test-and-reign-20');
 const d=data(),before=m.context(d).slugs.get(50);
 d.index.sets.push({...d.index.sets[0],id:50,name:'Next Fists',released:'2027-02-06'});
 const after=m.context(d);assert.equal(after.slugs.get(50),before);assert.equal(after.soon.length,0,'no presale page once the set has its card list');
});

test('the app’s Share button names a page that exists, for every real set',async()=>{
 const m=await P,Sets=require('../sets.js'),d=m.readData(),built=m.context(d).slugs,shared=Sets.slugMap(d.index.sets);
 for(const s of d.index.sets)assert.equal(shared.get(s.id),built.get(s.id),s.name);
 const items=require('../product.js').catalog(d.pack,null),pages=m.context(d).productSlugs,slugs=Sets.slugMap(items);
 for(const p of items)assert.equal(slugs.get(p.id),pages.get(p.id),p.name);
});

test('a set not out yet has a page with its date, products and presale prices; TCGplayer’s Miscellaneous group has none',async()=>{
 const m=await P,c=m.context(data());assert.deepEqual(c.soon.map(r=>r.name),['Next Fists']);
 const en=m.soonPage(c,c.soon[0],'en'),fr=m.soonPage(c,c.soon[0],'fr');
 assert.match(en,/<h1>Next Fists: release date, products and presale prices in CA\$<\/h1>/);assert.match(en,/February 6, 2027/);assert.match(en,/\$150\.00/);assert.match(en,/no price yet/);assert.match(en,/Prerelease events from January 23, 2027/);
 assert.match(fr,/6 février 2027/);assert.match(fr,/Annoncé\./);assert.match(fr,/Next Fists Booster Box<\/a><small>Boîte de boosters<\/small>/);assert.match(fr,/Série Méga-Évolution/);
});

test('a promo group’s made-up recent date is not shown as its release date',async()=>{
 assert.doesNotMatch(await page(data(),30,'en'),/December 23, 2026<\/dd>|from December 23/);
 assert.match(await page(data(),40,'en'),/August 2, 2002/);
});

test('files and sitemap: both languages, a set without prices stays out of search, one broken file never stops the rest',async()=>{
 const m=await P,out=fs.mkdtempSync(path.join(os.tmpdir(),'set-pages-'));
 try{
  const d=data(),read=d.setFile;d.setFile=id=>{if(id===20)throw new Error('broken');return read(id)};
  const r=m.writeSetPages(out,d);assert.equal(r.skipped.length,1);assert.match(r.skipped[0],/Test and Reign: broken/);
  const map=fs.readFileSync(path.join(out,'sitemap.xml'),'utf8'),locs=[...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>x[1]);
  for(const p of ['/','/privacy.html','/sets/','/fr/sets/','/sets/test-and-reign/','/fr/sets/test-and-reign/','/sets/next-fists/','/products/next-fists-booster-box/','/fr/products/next-fists-booster-box/'])assert.ok(locs.includes(SITE+p),p);
  assert.ok(!map.includes('next-fists-pokemon-center-box'),'no price, no search entry');
  assert.ok(!map.includes('test-and-reign-20')&&!map.includes('no-price-samples'));assert.ok(map.includes('<lastmod>2026-12-24</lastmod>'));
  assert.match(fs.readFileSync(path.join(out,'sets/no-price-samples/index.html'),'utf8'),/<meta name="robots" content="noindex,follow">/);
  assert.ok(!fs.readFileSync(path.join(out,'sets/index.html'),'utf8').includes('test-and-reign-20'),'the list links only to pages that exist');
 }finally{fs.rmSync(out,{recursive:true,force:true})}
});

test('the real data: a page in both languages for every set, every link between pages works',async()=>{
 const m=await P,out=fs.mkdtempSync(path.join(os.tmpdir(),'set-pages-real-'));
 try{
  const d=m.readData(),r=m.writeSetPages(out,d);assert.deepEqual(r.skipped,[]);
  const c=m.context(d);let n=0;
  for(const l of m.LANGS)for(const s of [...c.index.sets,...c.soon]){
   const html=fs.readFileSync(path.join(out,m.urlPath(l,c.slugs.get(s.id)),'index.html'),'utf8');n++;
   assert.doesNotMatch(html,/undefined|NaN|\[object|null</,s.name);
   for(const [,href] of html.matchAll(/href="(\/(?:fr\/)?(?:sets|products)\/[^"]*)"/g))assert.ok(fs.existsSync(path.join(out,href,'index.html')),s.name+' links to '+href);
  }
  for(const l of m.LANGS)for(const p of c.products){
   const html=fs.readFileSync(path.join(out,m.productPath(l,c.productSlugs.get(p.id)),'index.html'),'utf8');n++;
   assert.doesNotMatch(html,/undefined|NaN|\[object|null</,p.name);
   for(const [,href] of html.matchAll(/href="(\/(?:fr\/)?(?:sets|products)\/[^"]*)"/g))assert.ok(fs.existsSync(path.join(out,href,'index.html')),p.name+' links to '+href);
  }
  assert.ok(c.products.length>600,'the sealed products of the recent sets');
  assert.equal(r.pages,n+2);
  assert.ok(n<10000,'Cloudflare Pages takes 20,000 files');
 }finally{fs.rmSync(out,{recursive:true,force:true})}
});

test('the home page links to the list of sets in both languages, so search engines find it',()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 for(const p of ['/sets/','/fr/sets/'])assert.ok(html.includes(`href="${SITE}${p}"`),p);
});

test('French set names: matched through TCGdex’s own set ids, left out when missing or the same',async()=>{
 const {frenchNames}=await B;
 const en=[{id:'me02',name:'Phantasmal Flames'},{id:'sv03.5',name:'151'},{id:'base1',name:'Base Set'},{id:'x',name:'Only English'}],fr=[{id:'me02',name:'Flammes Fantasmagoriques'},{id:'sv03.5',name:'151'},{id:'base1',name:'Set de Base'}];
 assert.deepEqual(frenchNames([{id:1,name:'Phantasmal Flames'},{id:2,name:'Scarlet & Violet 151'},{id:3,name:'Base Set'},{id:4,name:'Only English'},{id:5,name:'Unknown'}],en,fr),{1:'Flammes Fantasmagoriques',3:'Set de Base'});
 assert.deepEqual(frenchNames([{id:1,name:'Base Set'}],null,null),{});
});

test('whole-set value: only cards priced on both days count, an odd one-day jump is left out, the index carries on',async()=>{
 const V=await import('../tools/set-value-history.mjs'),c=(id,p)=>[id,'x',String(id),'',p];
 assert.equal(V.change([c(1,{Normal:10}),c(2,{Normal:10})],[c(1,{Normal:11}),c(2,{Normal:11})]),1.1);
 assert.equal(V.change([c(1,{Normal:10}),c(2,{}),c(3,{Normal:5})],[c(1,{Normal:11}),c(2,{Normal:500}),c(3,{})]),1.1,'a price that appears or goes away moves nothing');
 assert.equal(V.change([c(1,{Holofoil:20})],[c(1,{Normal:2,Holofoil:22})]),1.1,'same printing on both days');
 assert.equal(V.change([c(1,{Normal:10}),c(2,{Normal:1400})],[c(1,{Normal:11}),c(2,{Normal:3500})]),1.1,'one odd sale');
 assert.equal(V.change([c(1,{Normal:10})],[c(1,{Normal:11}),c(2,{Normal:1}),c(3,{Normal:1})]),null,'too few cards to compare');assert.equal(V.change(null,[c(1,{Normal:1})]),null);
 let h=null;for(let i=0;i<40;i++)h=V.addDay(h,day('2026-11-01',i),1.4,{7:i?1.01:null,...(i>30?{8:i>31?1:null}:{})});
 assert.equal(h.dates.at(-1),'2026-12-10');assert.ok(h.dates.length<40&&h.dates.includes('2026-11-02')&&!h.dates.includes('2026-11-03'),'35 days, then Mondays');
 assert.equal(h.fx.length,h.dates.length);for(const l of Object.values(h.series))assert.equal(l.length,h.dates.length);
 assert.ok(Math.abs(V.setTrend(h,7).d7-(1.01**7-1))<1e-3);assert.equal(V.setTrend(h,8).d30,null,'a set too new has no 30 day trend');
 const again=V.addDay(h,'2026-12-10',1.4,{7:2,8:1});assert.equal(again.dates.length,h.dates.length);assert.ok(Math.abs(again.series[7].at(-1)/h.series[7].at(-1)-2)<1e-4,'a second run the same day replaces its point');
 const gap=V.addDay(h,'2026-12-11',1.4,{7:null,8:1});assert.equal(gap.series[7].filter(x=>x!==null).length,1,'no comparison: starts again, no made-up trend');
 assert.equal(V.addDay(h,'2026-12-01',1.4,{7:1}),h,'never goes back in time');
});

test('whole-set value on the page: trend and graph end at today’s total; the real file covers every set',async()=>{
 const dates=Array.from({length:31},(_,i)=>day('2026-11-24',i)),values={dates,fx:dates.map(()=>1.5),series:{10:dates.map((_,i)=>100+i)}};
 const en=await page(data({values}),10,'en');assert.match(en,/<dt>Complete set, 30 days<\/dt><dd><span class="tr up">\+30%/);assert.match(en,/Price graph: \$34\.62 on November 24, 2026, \$45\.00 on December 24, 2026\./);assert.match(en,/Value of the complete set/);
 assert.match(await page(data({values}),10,'fr'),/Extension complète, 30 jours/);
 assert.doesNotMatch(await page(data(),10,'en'),/Value of the complete set/);
 const m=await P,d=m.readData();for(const s of d.index.sets)assert.ok(d.values.series[s.id],s.name);
});
