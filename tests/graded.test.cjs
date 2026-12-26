'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const G=require('../graded.js'),E=require('../ebay-live.js'),W=require('../ebay-watch.js');
test('a graded copy is looked up as the exact card in that grade, never with the ungraded search text',()=>{
 const raw={name:'Charizard',number:'4/102',set:'Base Set',printing:'Holofoil',ebayQuery:'charizard raw nm',marketUsd:400},c=G.copyOf(raw,'PSA 9');
 assert.equal(E.queryFor(c),'Charizard 4 Base Set PSA 9');assert.equal(c.grade,'PSA 9');assert.equal(c.marketUsd,undefined);
 assert.notEqual(E.keyFor(c),E.keyFor(G.copyOf(raw,'PSA 10')),'each grade has its own saved price');
});
test('asking prices of that grade only, from three listings up',()=>{
 const item=(title,price)=>({title,price,currency:'CAD',shipping:0,shippingCad:0,url:'https://www.ebay.ca/itm/1',feedback:10}),c=G.copyOf({name:'Charizard',number:'4/102',set:'Base Set'},'PSA 9');
 const nine=['PSA 9','PSA 9','PSA 9'].map((g,i)=>item(`Charizard 4/102 Base Set Holo ${g}`,3000+i*100)),ten=item('Charizard 4/102 Base Set Holo PSA 10',40000);
 for(const it of [...nine,ten])assert.equal(W.matches(it.title,c,it).ok,it!==ten,it.title);
});
test('times the ungraded price, only with both prices',()=>{
 assert.equal(G.times(320,100),3.2);assert.equal(G.times(1234,100),12);assert.equal(G.times(50,100),.5);
 for(const [a,b] of [[null,100],[100,null],[100,0],[NaN,1]])assert.equal(G.times(a,b),null);
});
test('ships with the app, in both languages, and says these are not sales',()=>{
 const read=f=>fs.readFileSync(f,'utf8');assert.match(read('index.html'),/ebay-live\.js" defer><\/script><script src="\.\/graded\.js"/);assert.match(read('sw.js'),/'\.\/graded\.js'/);
 const ui=read('ui-i18n.js');assert.match(ui,/'gr\.note':'Asking prices on eBay\.ca[^']*not sales/);assert.match(ui,/'gr\.note':'Prix demandés sur eBay\.ca[^']*pas des ventes/);
 assert.match(read('sets.js'),/data-cd-graded/);assert.match(read('product.js'),/id="productGraded"/);
});
