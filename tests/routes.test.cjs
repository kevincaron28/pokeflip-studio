'use strict';
const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs');
const R=require('../routes.js');
const read=f=>fs.readFileSync(f,'utf8'),html=read('index.html'),SITE='https://cardstead.kcaron.top/';
test('page addresses go both ways, and only our own are read',()=>{
  for(const page of Object.keys(R.PAGES))assert.deepStrictEqual(R.parse(R.toHash(page)),{page},page);
  assert.deepStrictEqual(R.parse(R.toHash('sets',24380)),{page:'sets',id:24380});
  for(const id of ['sealed:565606','card:106989:1st Edition Holofoil','card:89151:Holofoil:psa-9','card:42346'])assert.deepStrictEqual(R.parse(R.toHash('product',id)),{page:'product',id},id);
  assert.equal(R.toHash('product'),'');assert.equal(R.toHash('nowhere'),'');
  for(const bad of ['','#fr','#access_token=a&refresh_token=b','#/nowhere','#/product/x','#/product/sealed:1<script>','#/product/%E0%A4%A','#/sets/abc'])assert.equal(R.parse(bad),null,bad);
  assert.equal(R.shareUrl('#/'),SITE);assert.equal(R.shareUrl('#/sets/3'),SITE+'#/sets/3');
  assert.equal(R.shareUrl('#/sets/3','/fr/sets/delta-reign/'),SITE+'fr/sets/delta-reign/','a set goes out as its web page');
});
test('search engines and link previews get a current title, picture and both languages',()=>{
  assert.match(html,/<title>Cardstead \| Pokémon card prices in CA\$ and Canadian restock alerts<\/title>/);
  assert.doesNotMatch(html.slice(0,html.indexOf('<style>'))+read('manifest.webmanifest'),/command center|resale|profits/i);
  assert.ok(html.includes('<link rel="canonical" href="'+SITE+'">'));
  assert.ok(html.includes('hreflang="en" href="'+SITE+'"'),'English is the plain address, its own canonical');
  assert.ok(html.includes('hreflang="fr" href="'+SITE+'?lang=fr"'),'fr');
  assert.doesNotMatch(read('sitemap.xml'),/\?lang=en/,'no English copy that canonicalizes elsewhere');
  assert.ok(html.includes('<meta property="og:image" content="'+SITE+'og-image.jpg">'));
  for(const f of ['og-image.jpg','apple-touch-icon.png','favicon.ico','404.html'])assert.ok(fs.existsSync(f),f);
  assert.match(read('robots.txt'),new RegExp('Sitemap: '+SITE.replace(/\./g,'\\.')+'sitemap\\.xml'));
  assert.match(read('sitemap.xml'),/\?lang=fr<\/loc>/);
  assert.doesNotMatch(read('404.html'),/<script/);
});
test('the French home page names itself as canonical, so Google indexes it beside the English one',async()=>{
  const m=await import('../functions/_middleware.js');
  const page=async(url,method='GET')=>{const res=await m.onRequest({request:new Request(url,{method}),next:async()=>new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8'}})});return {res,body:method==='HEAD'?'':await res.text()}};
  let {res,body}=await page(SITE+'?lang=fr');
  assert.ok(body.includes('<link rel="canonical" href="'+SITE+'?lang=fr">'));
  assert.ok(body.includes('<meta property="og:url" content="'+SITE+'?lang=fr">'));
  assert.ok(body.startsWith('<!doctype html><html lang="fr">'));
  assert.ok(body.includes('<meta property="og:locale" content="fr_CA"><meta property="og:locale:alternate" content="en_CA">'));
  assert.ok(res.headers.get('Content-Security-Policy'),'security headers still sent');
  ({body}=await page(SITE+'index.html?lang=fr'));assert.ok(body.includes('href="'+SITE+'?lang=fr">'));
  for(const url of [SITE,SITE+'?lang=en',SITE+'privacy.html?lang=fr']){({body}=await page(url));assert.equal(body,html,url)}
});
