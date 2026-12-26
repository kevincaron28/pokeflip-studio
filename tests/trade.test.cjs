'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const T=require('../trade.js'),W=require('../ebay-watch.js'),R=require('../routes.js'),Nav=require('../nav.js');
const card=(x={})=>({ref:'card:1:Holofoil',kind:'card',pid:1,name:'A',sub:'',market:100,state:'NM',ask:null,manual:null,qty:1,...x}),box=(x={})=>({ref:'sealed:2',kind:'sealed',pid:2,name:'B',sub:'',market:200,state:'NM',ask:null,manual:null,qty:1,...x});
test('one copy: market value, lower for a played card, asking price for a graded one, your own price first',()=>{
 assert.deepEqual(T.unit(card()),{cad:100,how:'sold'});assert.deepEqual(T.unit(card({state:'LP'})),{cad:80,how:'estimate'});
 assert.deepEqual(T.unit(card({state:'PSA 10',ask:900})),{cad:900,how:'asking'});assert.equal(T.unit(card({state:'PSA 10'})),null,'the raw price never stands in for a graded one');
 assert.deepEqual(T.unit(card({state:'PSA 10',manual:850})),{cad:850,how:'yours'});assert.deepEqual(T.unit(card({market:null,manual:0})),{cad:0,how:'yours'});
 assert.equal(T.unit(card({market:null})),null);assert.deepEqual(T.unit(box()),{cad:200,how:'sold'});
 assert.deepEqual(T.SHARE,W.COND_SHARE,'same condition shares as eBay deals');
});
test('the answer: fair within 5%, ahead, behind, or can’t tell; never a missing price counted as zero',()=>{
 const c=(give,get,x={})=>T.check({give,get,giveCash:0,getCash:0,...x});
 assert.equal(c([card()],[]).code,'empty');assert.equal(c([],[],{giveCash:20}).code,'empty');assert.equal(c([card()],[],{getCash:100}).code,'even','cards for cash');
 assert.equal(c([card()],[card({market:104})]).code,'even');
 const a=c([card()],[box()]);assert.equal(a.code,'ahead');assert.equal(a.diff,100);assert.equal(a.share,.5);
 assert.equal(c([box()],[card()]).code,'behind');assert.equal(c([box()],[card()],{getCash:100}).code,'even','the cash it suggests makes it even');
 const u=c([card()],[box(),card({market:null})]);assert.equal(u.code,'unknown');assert.equal(u.get.unpriced,1);
 assert.equal(c([card({qty:2})],[box()]).code,'even');assert.equal(c([card()],[card({state:'LP'})]).get.soft,true);assert.equal(c([card()],[box()]).get.soft,false);
 assert.equal(c([card({market:.1,qty:3})],[card({market:.3})]).diff,0);
});
test('saved trades: bad data is dropped, sides swap with their cash',()=>{
 assert.deepEqual(T.clean(null),{give:[],get:[],giveCash:0,getCash:0});assert.deepEqual(T.clean({give:[{ref:'x',name:'y'},null,5],giveCash:-3,getCash:'9'}),{give:[],get:[],giveCash:0,getCash:0});
 const l=T.clean({get:[{...card(),qty:-1,state:'<b>',market:NaN,extra:1}]}).get[0];assert.equal(l.qty,1);assert.equal(l.state,'NM');assert.equal(l.market,null);assert.equal('extra' in l,false);
 const t={give:[card()],get:[box()],giveCash:5,getCash:0};assert.deepEqual(T.swap(t),{give:[box()],get:[card()],giveCash:0,getCash:5});assert.deepEqual(T.clean(T.clean(t)),T.clean(t));
});
test('its page: under Prices, with an address, in both languages, shipped with the app',()=>{
 const read=f=>fs.readFileSync(f,'utf8');assert.equal(Nav.groupOf('trade').id,'prices');assert.deepEqual(R.parse('#/trade'),{page:'trade'});
 assert.match(read('index.html'),/<section id="trade" class="hidden">/);assert.match(read('sw.js'),/'\.\/trade\.js'/);
 const ui=read('ui-i18n.js'),keys=[...new Set([...read('trade.js').matchAll(/t\('(td\.[A-Za-z.]*[A-Za-z])'/g)].map(m=>m[1]).concat(['sold','estimate','asking','yours'].map(k=>'td.how.'+k),['td.give','td.get','td.ahead','td.behind']))];
 assert.ok(keys.length>20);for(const k of keys)assert.equal(ui.split(`'${k}':`).length,3,k+' in English and French');
});
