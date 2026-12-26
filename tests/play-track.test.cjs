// A version tag may reach Google Play's private test track by itself, never the public.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('no workflow uploads to a public Play track',()=>{
 const dir=path.join(__dirname,'..','.github','workflows');
 const files=fs.readdirSync(dir).map(f=>fs.readFileSync(path.join(dir,f),'utf8'));
 const tracks=files.flatMap(s=>[...s.matchAll(/^\s*tracks?:\s*(.+)$/gm)].map(m=>m[1].trim()));
 assert.deepEqual(tracks,['internal']);
 assert.equal(files.join('\n').match(/uses:\s*r0adkll\/upload-google-play@/g).length,1);
});
