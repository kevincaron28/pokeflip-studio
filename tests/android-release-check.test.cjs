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
