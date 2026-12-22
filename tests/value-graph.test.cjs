// Collection value graph on My cards (4.11.0): one total a day on the device, kept in the backed-up value history,
// estimated earlier days only when every priced card has a TCGplayer history, never a partial one.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const V=require('../value-graph.js');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const m=cad=>({cad,confidence:'medium',sources:[],at:'2026-12-22T10:00:00Z'});
const items=[
 {id:'a',name:'Pikachu',qty:2,market:m(10)},
 {id:'b',name:'Mew',qty:1,market:m(5.5)},
 {id:'c',name:'Charizard',qty:1,grade:'PSA 10',market:m(900)},
 {id:'d',name:'Eevee',qty:3,market:null},
 {id:'e',name:'Old',qty:1,archived:true,market:m(100)},
 {id:'f',name:'Unknown',qty:1,category:'review',market:m(50)}];

test('total: price × quantity of ungraded, confirmed, kept cards; cards without a price are counted apart',()=>{
 assert.deepEqual(V.total(items),{cad:25.5,cards:3,unpriced:3});
 assert.deepEqual(V.total([]),{cad:0,cards:0,unpriced:0});
});

test('one point a day: a later check replaces today, older kinds of points stay, at most 366',()=>{
 const old=[{date:'2026-11-01',value:400},{date:'2026-12-21',value:20,src:'watchlist',cards:2}];
 let h=V.record(old,{cad:25.5,cards:3},'2026-12-22');
 assert.deepEqual(h.map(p=>[p.date,p.value]),[['2026-11-01',400],['2026-12-21',20],['2026-12-22',25.5]]);
 h=V.record(h,{cad:30,cards:3},'2026-12-22');assert.equal(h.length,3);assert.equal(h[2].value,30);assert.equal(h[2].src,'watchlist');
 assert.deepEqual(V.record(old,{cad:0,cards:0},'2026-12-22'),old,'nothing priced: nothing written');
 const long=Array.from({length:400},(_, k)=>({date:new Date(Date.UTC(2025,0,1)+k*864e5).toISOString().slice(0,10),value:k,src:'watchlist'}));
 assert.equal(V.record(long,{cad:1,cards:1},'2027-12-31').length,366);
 // the cloud and JSON backups accept the points (date and value checks in cloud-sync.js and app.js)
 for(const p of h)assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(p.date)&&Number.isFinite(p.value)&&p.value>=0);
});

test('only Watchlist points are drawn; estimated days only before the first recorded one',()=>{
 const now=Date.parse('2026-12-22T15:00:00Z');
 const hist=[{date:'2026-11-01',value:400},{date:'2026-12-21',value:20,src:'watchlist'},{date:'2026-12-22',value:25,src:'watchlist'}];
 const est=[{date:'2026-12-19',value:18,est:true},{date:'2026-12-21',value:99,est:true}];
 const pts=V.points(hist,est,30,now);
 assert.deepEqual(pts.map(p=>[p.date,p.cad,p.est]),[['2026-12-19',18,true],['2026-12-21',20,false],['2026-12-22',25,false]]);
 assert.equal(V.points(hist,[],1,now).length,1,'range limits the days');
});

test('estimates need a TCGplayer history for every priced card, else none',()=>{
 const ph={dates:['2026-12-20','2026-12-21'],fx:[1.4,1.5],series:{'1|Normal':[1,2],'2|Holofoil':[10,null]}};
 const a={id:'a',qty:2,tcgplayerId:1,tcgPrint:'Normal',market:m(3)},b={id:'b',qty:1,tcgplayerId:2,tcgPrint:'Holofoil',market:m(14)};
 assert.deepEqual(V.backfill([a,b],ph),[{date:'2026-12-20',value:16.8,est:true}],'a day missing a price is left out');
 assert.deepEqual(V.backfill([a,{...b,tcgplayerId:null,idCode:'sv1-1'}],ph),[],'one card without history: no estimate');
 assert.deepEqual(V.backfill([a,{...b,grade:'PSA 9'}],ph).map(p=>p.value),[2.8,6],'graded cards are not counted');
 assert.deepEqual(V.backfill([],ph),[]);assert.deepEqual(V.backfill([a],null),[]);
});

test('strings in English and French (tu), loaded on My cards, offline and in the Android app',()=>{
 global.window=global;const I=require('../ui-i18n.js');
 const used=[...read('value-graph.js').matchAll(/t\('(vg\.[A-Za-z0-9]+)'/g)].map(x=>x[1]).concat(Object.keys(V.RANGES).map(r=>'vg.'+r));
 for(const k of used)assert.ok(k in I.S.en&&k in I.S.fr,k);
 const fr=Object.keys(I.S.fr).filter(k=>k.startsWith('vg.')).map(k=>I.S.fr[k]).map(v=>typeof v==='function'?v(2):v).join(' ');
 assert.ok(!/\bvous\b|\bvotre\b|\bvos\b/i.test(fr));
 assert.match(read('index.html'),/<script src="\.\/value-graph\.js" defer><\/script>/);
 assert.ok(read('sw.js').includes("'./value-graph.js'"));
 assert.match(read('mycards.js'),/CardsteadValueGraph\.render\(\$\('mcValue'\)\)/);
 assert.match(read('value-graph.js'),/'pokeflip-portfolio-v2'/,'the history the backups already carry');
});
