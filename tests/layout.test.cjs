'use strict';
const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
const html=read('index.html'),css=read('studio-theme.css');
test('no text is styled under 12 px',()=>{
  for(const f of ['index.html','studio-theme.css','mobile-lab.css']){
    const small=[...read(f).matchAll(/font-size:\s*([\d.]+)px/g)].filter(m=>Number(m[1])<12).map(m=>m[0]);
    assert.deepStrictEqual(small,[],f);
  }
});
test('the footer shows the version in package.json',()=>{
  const [major,minor]=require('../package.json').version.split('.');
  assert.match(html,new RegExp('class="footer">Cardstead '+major+'\\.'+minor+' ·'));
});
test('the Drops page says what alerts really do',()=>{
  assert.match(html,/<section id="restock"[^>]*><h1><span data-i18n="nav.drops">Drops<\/span> <span class="beta-badge" data-i18n="feed.beta">Beta<\/span><\/h1>/);
  assert.doesNotMatch(html,/Restock Watch|does not monitor inventory while closed|genuine always-on/);
  assert.match(html,/never guarantee stock/);
});
test('Add card floats only where cards are looked up or listed; navigation is plain buttons',()=>{
  assert.match(css,/body:not\(\[data-group="prices"\]\):not\(\[data-group="mycards"\]\) \.add-card-fab\{display:none\}/);
  assert.doesNotMatch(html,/role="tablist"/);
  for(const id of ['pushGood','pushChains'])assert.match(html,new RegExp('<label class="checkline"><input type="checkbox" id="'+id+'"'));
});
test('the Discord panel stays hidden until there is a real invite or a linked account',()=>{
  assert.match(html,/<div class="panel" id="discordPanel" hidden>/);
  const D=require('../discord-link.js'),C=require('../api/_config-core.js');
  assert.equal(D.invite('https://discord.gg/abc123'),'https://discord.gg/abc123');
  assert.equal(D.invite('https://discord.com/invite/abc123'),'https://discord.com/invite/abc123');
  for(const bad of [null,'','javascript:alert(1)','https://discord.gg.evil.example/x','http://discord.gg/abc','https://discord.com/channels/1'])assert.equal(D.invite(bad),null,String(bad));
  assert.equal(C.config({}).discordInvite,null);
  assert.equal(C.config({DISCORD_INVITE_URL:' https://discord.gg/abc123 '}).discordInvite,'https://discord.gg/abc123');
  assert.equal(C.config({DISCORD_INVITE_URL:'https://evil.example/abc'}).discordInvite,null);
});
test('empty-state pictures exist and are cached with the app',()=>{
  const sw=read('sw.js');
  for(const n of ['deals','lots','watches']){const f='assets/empty/empty-'+n+'.webp';assert.ok(fs.existsSync(f),f);assert.ok(sw.includes("'./"+f+"'"),f)}
});
test('Drops are labelled beta in both languages, and the paused line reads naturally',()=>{
  const ui=fs.readFileSync('ui-i18n.js','utf8');
  assert.match(ui,/'feed\.beta':'Beta'/);assert.match(ui,/'feed\.beta':'Bêta'/);
  assert.doesNotMatch(ui,/since \$\{when\}|depuis \$\{when\}/);
  assert.match(fs.readFileSync('restock-feed.js','utf8'),/feed\.betaNote/);
});
test('the eBay notice speaks to visitors, not to the site owner',()=>{
  assert.doesNotMatch(html.replace(/<!--[\s\S]*?-->/g,''),/EBAY_CLIENT_ID|docs\/EBAY-SETUP\.md/);
});
test('cut-over to cardstead.kcaron.top: moved notice on the old address only, both languages, new origins kept beside the old',()=>{
  assert.match(html,/id="movedNotice"[^>]*hidden/);
  const nav=read('nav.js'),ui=read('ui-i18n.js');
  assert.match(nav,/OLD_HOST='pokeflip-studio\.vercel\.app'/);
  assert.match(nav,/hostname!==OLD_HOST\|\|root\.PokeFlipNative\?\.isNative\)return/);
  assert.match(ui,/'moved\.text':'Cardstead moved: Export backup here, then open cardstead\.kcaron\.top and Import it \(or sign in to sync\)\.'/);
  assert.match(ui,/'moved\.text':'Cardstead a déménagé : exporte une sauvegarde ici, puis ouvre cardstead\.kcaron\.top et importe-la/);
  assert.match(read('ebay-watch.js'),/let base=native\(\)\?SITE:''/);
  for(const f of ['api/_ebay-core.js','api/_config-core.js']){const s=read(f);assert.ok(s.includes("'https://cardstead.kcaron.top'")&&s.includes("'https://pokeflip-studio.vercel.app'"),f)}
  const m=JSON.parse(read('extension/manifest.json')).content_scripts.find(c=>c.js.includes('content/cardstead-signal.js')).matches;
  assert.deepEqual(m,['https://cardstead.kcaron.top/*','https://pokeflip-studio.vercel.app/*']);
});
