const {test}=require('node:test'),assert=require('node:assert/strict');require('../card-lookup.js');const {lookup}=globalThis.PokeFlipCardLookup;
const request=(map)=>async url=>({ok:!!map[url],status:map[url]?200:404,json:async()=>map[url]});
test('exact set and collector number uses direct card endpoint',async()=>{
 let path='https://api.tcgdex.net/v2/fr/sets/base1/4',expected={id:'base1-4',localId:'4',name:'Dracaufeu'};
 assert.deepEqual(await lookup('4','fr','base1',request({[path]:expected})),[expected]);
});
test('wrong expansion is rejected even with identical art',async()=>{
 let p='https://api.tcgdex.net/v2/fr/sets/base1/4';assert.deepEqual(await lookup('4','fr','base1',request({[p]:{id:'base2-4',localId:'4'}})),[]);
});
test('card IDs cannot override a confirmed different set',async()=>{
 await assert.rejects(lookup('base2-4','fr','base1',request({})),/conflicts/);
});
test('named lookup within confirmed set does not depend on global 60-card cutoff',async()=>{
 let p='https://api.tcgdex.net/v2/en/sets/base1',list={cards:[{id:'base1-4',name:'Charizard'},{id:'base1-10',name:'Mewtwo'},{id:'base2-4',name:'Charizard'}]};
 assert.deepEqual(await lookup('charizard','en','base1',request({[p]:list})),[list.cards[0]]);
});
test('set lookup preserves French accents',async()=>{
 let p='https://api.tcgdex.net/v2/fr/sets/base1',list={cards:[{id:'base1-1',name:'Électhor'}]};
 assert.equal((await lookup('electhor','fr','base1',request({[p]:list}))).length,1);
});
test('the number printed on a card (4/102) asks only the sets of that size, and a name before it narrows the list',async()=>{
 const K=globalThis.PokeFlipCardLookup,api='https://api.tcgdex.net/v2/en',asked=[];
 const sets=[{id:'base1',name:'Base Set',cardCount:{official:102}},{id:'dp5',name:'Other',cardCount:{official:102}},{id:'base2',name:'Jungle',cardCount:{official:64}},{id:'A1',name:'Pocket set',cardCount:{official:102}},{id:'sv01',name:'New',cardCount:{official:198}}];
 const map={[api+'/sets']:sets,[api+'/sets/base1/4']:{id:'base1-4',localId:'4',name:'Charizard'},[api+'/sets/dp5/4']:{id:'dp5-4',localId:'4',name:'Dialga'},[api+'/sets/sv01/025']:{id:'sv01-025',localId:'025',name:'Pikachu'}};
 const ask=async url=>{asked.push(url);return request(map)(url)};
 assert.deepEqual((await K.lookup('4/102','en','',ask)).map(c=>c.id).sort(),['base1-4','dp5-4']);
 assert.ok(!asked.some(u=>/\/sets\/(base2|A1|sv01)\//.test(u)),'no other set is asked, nor the phone game');
 assert.deepEqual((await K.lookup('Charizard 4/102','en','',ask)).map(c=>c.id),['base1-4']);
 assert.deepEqual((await K.lookup('25 / 198','en','',ask)).map(c=>c.id),['sv01-025'],'new sets write 025');
 assert.equal(K.printed('sv01-25'),null);assert.equal(K.printed('Pikachu'),null);assert.equal(K.printed('025'),null);
});
test('a printed number missing in one language is looked up in the other catalogue, and says so',async()=>{
 const fr='https://api.tcgdex.net/v2/fr',en='https://api.tcgdex.net/v2/en',set=[{id:'base1',cardCount:{official:102}}];
 const r=await lookup('4/102','fr','',request({[fr+'/sets']:[],[en+'/sets']:set,[en+'/sets/base1/4']:{id:'base1-4',localId:'4',name:'Charizard'}}));
 assert.deepEqual(r.map(c=>[c.id,c.lookupLanguage]),[['base1-4','en']]);
});
