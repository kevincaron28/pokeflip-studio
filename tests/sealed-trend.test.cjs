const {test}=require('node:test');const assert=require('node:assert/strict');
const C=require('../price-chart.js');
// 31 daily points: 100 USD for 23 days, then 110 for the last 4; the rate stays 1.4.
const dates=[],s=[],fx=[];for(let i=0;i<31;i++){const d=new Date(Date.UTC(2026,10,21+i));dates.push(d.toISOString().slice(0,10));s.push(i<27?100:110);fx.push(1.4)}
const history={dates,fx,series:{'735050':s,'1':[null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,50,51,52],'2':s.map(()=>80)}};

test('7 and 30 day trends come from the price history, in CA$',()=>{
 const tr=C.trend(history,'735050');
 assert.ok(tr.d7&&tr.d30);
 assert.equal(tr.d7.from,140);assert.equal(tr.d7.to,154);assert.equal(tr.d7.dir,'up');
 assert.equal(tr.d30.from,140);assert.equal(tr.d30.to,154);
 assert.ok(Math.abs(tr.d30.rel-0.1)<1e-9);
});
test('a product with only a few days of history gets no 7 or 30 day trend',()=>{
 const tr=C.trend(history,'1');assert.equal(tr.d7,null,'3 days do not make a 7 day trend');assert.equal(tr.d30,null);
});
test('within 2% is steady, and an unknown product has no trend',()=>{
 assert.equal(C.trend(history,'2').d30.dir,'flat');
 assert.deepEqual(C.trend(history,'nope'),{d7:null,d30:null});
 assert.deepEqual(C.trend(null,'735050'),{d7:null,d30:null});
});
test('a falling price says down',()=>{
 const h={dates,fx,series:{x:s.map((v,i)=>200-i*2)}};const tr=C.trend(h,'x');
 assert.equal(tr.d7.dir,'down');assert.equal(tr.d30.dir,'down');
});
