// The Android release job (tag v*) runs the whole repository check before it builds and signs (audit 5 December 2026).
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
test('android release job runs npm run check from the repository root before the release build',()=>{
 const w=fs.readFileSync(path.join(__dirname,'..','.github/workflows/android.yml'),'utf8').replace(/\r\n/g,'\n');
 const job=w.slice(w.indexOf('\n  release-aab:'));assert.ok(job.length>20,'release-aab job present');
 const steps=job.split('\n      - ');const at=re=>steps.findIndex(s=>re.test(s));
 const check=at(/run: npm run check/);
 assert.ok(check>0,'npm run check step in release-aab');
 assert.match(steps[check],/working-directory: \.\n/,'runs at the repository root, not mobile/');
 for(const re of [/Decode upload keystore/,/bundleRelease/])assert.ok(at(re)>check,'check comes before '+re);
});
// Play Console warned that 4.10.1 had no native debug symbols: AGP could not find the NDK it needs to strip the plugins'
// .so libraries and copy their symbol tables into the bundle (22 December 2026).
test('release builds install the pinned NDK and fail when the bundle carries no native debug symbols',()=>{
 const g=fs.readFileSync(path.join(__dirname,'..','mobile/android/app/build.gradle'),'utf8');
 assert.match(g,/ndkVersion = "\d+\.\d+\.\d+"/,'ndkVersion pinned');
 assert.match(g,/debugSymbolLevel 'SYMBOL_TABLE'/,'symbol tables go into the bundle');
 const w=fs.readFileSync(path.join(__dirname,'..','.github/workflows/android.yml'),'utf8').replace(/\r\n/g,'\n');
 for(const job of ['release-smoke','release-aab']){
  const start=w.indexOf('\n  '+job+':'),rest=w.slice(start+1),end=rest.search(/\n  [a-z-]+:\n/);
  const body=end>0?rest.slice(0,end):rest;
  const install=body.indexOf('android-debug-symbols.sh install'),bundle=body.indexOf('bundleRelease'),check=body.indexOf('android-debug-symbols.sh check');
  assert.ok(install>0&&install<bundle&&bundle<check,job+': install the NDK, build the bundle, then check its symbols');
 }
 const sh=fs.readFileSync(path.join(__dirname,'..','scripts/android-debug-symbols.sh'),'utf8');
 assert.match(sh,/BUNDLE-METADATA\/com\.android\.tools\.build\.debugsymbols\//);
});
