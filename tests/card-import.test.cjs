// Import from Collectr, TCGplayer and CSV (4.11.0): exact card and printing or Review, never a guess.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const C=require('../card-import.js');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const index={sets:[{id:10,name:'SV: Scarlet & Violet 151'},{id:11,name:'Base Set'},{id:12,name:'Celebrations'},{id:13,name:'Celebrations'}]};
const SETS={10:{id:10,name:'SV: Scarlet & Violet 151',cards:[
  [501,'Pikachu - 025/165','025/165','Common',{'Normal':0.4,'Reverse Holofoil':1.2}],
  [502,'Mew ex - 151/165','151/165','Double Rare',{'Holofoil':5}],
  [503,'Mew ex - 205/165','205/165','Special Illustration Rare',{'Holofoil':300}],
  [504,'Charmander - 004/165','004/165','Common',{'Normal':0.6,'Reverse Holofoil':2}]]},
 11:{id:11,name:'Base Set',cards:[[601,'Charizard','4/102','Holo Rare',{'Holofoil':400,'1st Edition Holofoil':9000}]]}};
const opts={index,loadSet:id=>SETS[id],usdToCad:1.4,now:Date.parse('2026-12-22T10:00:00Z')};

test('CSV reader: quotes, commas and line breaks inside quotes, BOM',()=>{
 assert.deepEqual(C.parseCsv('\ufeffa,b\r\n"x, y","say ""hi""\nthere"\n\n'),[['a','b'],['x, y','say "hi"\nthere']]);
});

test('the file kind comes from its columns',()=>{
 assert.equal(C.detect(['Portfolio Name','Category','Set','Product Name','Card Number','Variance','Grade','Card Condition','Quantity']),'collectr');
 assert.equal(C.detect(['Quantity','Name','Simple Name','Set','Card Number','Printing','Condition','Language','Product ID']),'tcgplayer');
 assert.equal(C.detect(['name','card_id','qty']),'cardstead');
 assert.equal(C.detect(['Card','Set','Count']),'csv');
});

test('TCGplayer: the product id finds the card, the printing is read, US amounts are not taken as CA$',async()=>{
 const csv='Quantity,Name,Simple Name,Set,Card Number,Set Code,Printing,Condition,Language,Rarity,Product ID,SKU\n'+
  '2,Pikachu - 025/165,Pikachu,SV: Scarlet & Violet 151,025/165,MEW,Reverse Holofoil,Lightly Played,English,Common,501,1\n'+
  '1,Mew ex - 151/165,Mew ex,SV: Scarlet & Violet 151,151/165,MEW,Holofoil,Near Mint,English,Double Rare,502,2\n';
 const p=await C.plan(csv,opts);
 assert.equal(p.kind,'tcgplayer');assert.equal(p.ok,2);assert.equal(p.review,0);assert.equal(p.paidSkipped,true);
 const [a,b]=p.entries;
 assert.deepEqual([a.name,a.tcgplayerId,a.tcgGroup,a.tcgPrint,a.finish,a.qty,a.condition,a.review],['Pikachu',501,10,'Reverse Holofoil','Reverse Holo',2,'Lightly Played',false]);
 assert.equal(a.market.cad,1.68);assert.equal(a.market.confidence,'medium');
 assert.equal(b.tcgPrint,'Holofoil');assert.equal(b.finish,'Holo');
});

test('Collectr: set without its code, number without zeros, grade kept, one printing needs no column',async()=>{
 const csv='Portfolio Name,Category,Set,Product Name,Card Number,Rarity,Variance,Grade,Card Condition,Average Cost Paid,Quantity\n'+
  'Main,Pokemon,Scarlet & Violet 151,Mew ex,151,Double Rare,,PSA 10,,50.00,1\n'+
  'Main,Pokemon,Scarlet & Violet 151,Charmander,4/165,Common,Normal,,Near Mint,0.10,3\n'+
  'Main,Magic: The Gathering,Alpha,Black Lotus,232,Rare,,,,1,1\n';
 const p=await C.plan(csv,opts);
 assert.equal(p.kind,'collectr');assert.equal(p.ok,2);assert.equal(p.skipped,1,'not Pokémon');
 const [mew,ch]=p.entries;
 assert.equal(mew.tcgplayerId,502);assert.equal(mew.grade,'PSA 10');assert.equal(mew.market,undefined,'graded: no price');assert.equal(mew.paid,'');
 assert.equal(ch.tcgplayerId,504);assert.equal(ch.tcgPrint,'Normal');assert.equal(ch.qty,3);
});

test('anything unclear goes to Review instead of a guess',async()=>{
 const csv='Name,Set,Number,Printing,Language,Quantity\n'+
  'Pikachu,SV: Scarlet & Violet 151,25,,English,1\n'+       // two printings, none stated
  'Raichu,SV: Scarlet & Violet 151,25,Normal,English,1\n'+  // number fits, name does not
  'Mew ex,Unknown Set,1,,English,1\n'+                      // set not in the data
  'Pikachu,Celebrations,5,,English,1\n'+                    // two sets with that name
  'Pikachu,SV: Scarlet & Violet 151,25,Normal,Japanese,1\n'+// other language
  'Charizard,Base Set,4,1st Edition Holofoil,French,1\n'+   // certain: French copy of the exact card
  ',Base Set,4,,English,1\n'+'Pikachu,Base Set,4,,English,0\n';
 const p=await C.plan(csv,opts);
 assert.equal(p.ok,1);assert.equal(p.review,5);assert.equal(p.skipped,2);
 assert.deepEqual(p.reasons,{printing:1,name:1,set:2,language:1});
 const char=p.entries.find(e=>e.review===false);
 assert.deepEqual([char.tcgplayerId,char.tcgPrint,char.edition,char.lang],[601,'1st Edition Holofoil','1st','fr']);
 for(const e of p.entries.filter(e=>e.review))assert.equal(e.tcgplayerId,undefined,'Review cards are never priced from a guess');
});

test('prices paid come over only from a CA$ column; errors are reported',async()=>{
 const p=await C.plan('name,card_id,set,number,qty,paid_cad_each\nCharizard,,Base Set,4/102,1,120.50\n',opts);
 assert.equal(p.kind,'cardstead');assert.equal(p.entries[0].paid,120.5);assert.equal(p.paidSkipped,false);
 assert.equal((await C.plan('a,b\n',opts)).error,'empty');
 assert.equal((await C.plan('foo,bar\n1,2\n',opts)).error,'columns');
});

test('small helpers: grades, set names, numbers, names',()=>{
 assert.equal(C.grade('PSA 10'),'PSA 10');assert.equal(C.grade('cgc-9.5'),'CGC 9.5');assert.equal(C.grade('Ungraded'),'raw');assert.equal(C.grade('PSA 11'),'raw');
 assert.equal(C.setKey('SV: Scarlet & Violet 151'),C.setKey('Scarlet and Violet 151'));
 assert.equal(C.setKey('SWSH12: Silver Tempest'),C.setKey('Silver Tempest'));
 assert.equal(C.numKey('004/102'),'4/102');assert.equal(C.numKey('TG05/TG30'),'TG05/TG30');
 assert.ok(C.sameName('Pikachu - 025/165','pikachu'));assert.ok(C.sameName('Flabébé','Flabebe'));assert.ok(!C.sameName('Raichu','Pikachu'));
});

test('a card for Review is added as Not confirmed and never merged into a confirmed one',()=>{
 const src=read('app.js');
 assert.ok(src.includes("const review=c.review===true;"));assert.ok(src.includes("category:review?'review':'single'"));
 assert.ok(src.includes("const same=c.review===true?null:db.items.find(i=>!i.archived&&i.category!=='review'&&("));
});

test('wired in My cards with strings in both languages (tu), offline and in the app',()=>{
 global.window=global;const I=require('../ui-i18n.js');
 const src=read('card-import.js');
 const used=[...src.matchAll(/t\('(im\.[A-Za-z.]+)'/g)].map(x=>x[1]).filter(k=>!k.endsWith('.'));
 const dyn=['collectr','tcgplayer','cardstead','csv'].map(k=>'im.title.'+k).concat(['set','number','name','printing','language'].map(k=>'im.why.'+k),['empty','columns','read'].map(k=>'im.err.'+k));
 for(const k of used.concat(dyn))assert.ok(k in I.S.en&&k in I.S.fr,k);
 const fr=Object.keys(I.S.fr).filter(k=>k.startsWith('im.')).map(k=>I.S.fr[k]).map(v=>typeof v==='function'?v(2):v).join(' ');
 assert.ok(!/\bvous\b|\bvotre\b|\bvos\b/i.test(fr));
 assert.match(read('index.html'),/<script src="\.\/card-import\.js" defer><\/script>/);assert.ok(read('sw.js').includes("'./card-import.js'"));
 const mc=read('mycards.js');assert.ok(mc.includes('id="mcImportBtn"')&&mc.includes('root.CardsteadImport.read(file,render)'));
});

test('a good moment asks for a rating once: a watched card at its target, or an import that matched cards',()=>{
 assert.ok(read('mycards.js').includes("if(n)root.dispatchEvent(new Event('cardstead:good-moment'))"));
 assert.ok(read('card-import.js').includes("if(ok>=5)root.dispatchEvent(new Event('cardstead:good-moment'))"));
 assert.ok(read('app-actions.js').includes("root.addEventListener('cardstead:good-moment',()=>askForRating())"));
});
