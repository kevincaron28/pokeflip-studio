const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../calendar.js');
const cal={items:[
 {date:'2027-01-29',set:'Miscellaneous Cards & Products',name:'Pokemon Day 2027 Collection',kind:'collection',productId:736404,marketUsd:41.2},
 {date:'2027-02-06',set:'Flowing Fists',name:'Flowing Fists Booster Pack',kind:'pack',productId:735046,marketUsd:16.63},
 {date:'2027-02-06',set:'Flowing Fists',name:'Flowing Fists Elite Trainer Box',kind:'etb',productId:735050,marketUsd:75.13},
 {date:'2027-02-06',set:'Flowing Fists',name:'Flowing Fists Half Booster Box',kind:'box',productId:735053,marketUsd:null},
 {date:'2027-03-27',set:'Next One',name:'Next One Booster Box',kind:'box',productId:1,marketUsd:150}]};
const official={releases:[{set:'Flowing Fists',date:'2027-02-06',prerelease:'2027-01-23',status:'announced'}]};

test('the countdown is for the next real set, not the Miscellaneous group, with the days left',()=>{
 const n=C.nextSet(cal,official,'2026-12-23');
 assert.equal(n.set,'Flowing Fists');assert.equal(n.date,'2027-02-06');assert.equal(n.daysLeft,45);assert.equal(n.official.status,'announced');
 assert.deepEqual(n.products.map(p=>p.kind),['etb','box','pack'],'Elite Trainer Box first, then boxes, then packs');
});
test('it stays up on release day, then moves on to the next set',()=>{
 assert.equal(C.nextSet(cal,official,'2027-02-06').daysLeft,0);
 assert.equal(C.nextSet(cal,official,'2027-02-07').set,'Next One');
 assert.equal(C.nextSet(cal,official,'2027-03-28'),null);
 assert.equal(C.nextSet(null,null),null);
});
test('one tap watches at the presale price in CA$, rounded up, in your area',()=>{
 const n=C.nextSet(cal,official,'2026-12-23'),etb=n.products[0];
 assert.deepEqual({...C.watchFor(etb,1.44,'Saint-Jean-sur-Richelieu, Montérégie, Québec')},{product:'Flowing Fists Elite Trainer Box',format:'etb',ceiling:109,language:'en',region:'Saint-Jean-sur-Richelieu, Montérégie, Québec'});
 const half=n.products.find(p=>p.productId===735053);
 assert.equal(C.watchFor(half,1.44,'Québec'),null,'no presale price and no max typed: no watch');
 assert.equal(C.watchFor(half,1.44,'Québec',59.5).ceiling,59.5,'the max you type is used');
 assert.equal(C.watchFor({name:'X 3-Pack Blister',kind:'blister',marketUsd:30},1.4,'').format,'any','a kind without a watch format is Any');
 assert.equal(C.watchFor(etb,1.44,'').region,'Canada');
});
