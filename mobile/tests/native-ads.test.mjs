import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { buildIndex, shellFiles } from '../scripts/build-web.mjs';
const require = createRequire(import.meta.url);
const A = require('../web-overlay/native-ads.js');
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const TEST_UNIT = 'ca-app-pub-3940256099942544/9214589741';
const REAL_UNIT = 'ca-app-pub-6948243189424271/5982653987';

test('debug builds use Google\'s test banner unit; the real unit is in release builds only', () => {
  const g = read('../android/app/build.gradle');
  const block = name => g.slice(g.indexOf(`        ${name} {`, g.indexOf('buildTypes {'))).split('\n        }')[0];
  assert.ok(block('debug').includes(`"admob_banner_unit_id", "${TEST_UNIT}"`));
  assert.ok(!block('debug').includes(REAL_UNIT));
  assert.ok(block('release').includes(`"admob_banner_unit_id", "${REAL_UNIT}"`));
  assert.equal(g.split(REAL_UNIT).length, 2, 'the real unit appears once');
  for (const f of ['../web-overlay/native-ads.js', '../scripts/build-web.mjs']) assert.ok(!read(f).includes('ca-app-pub-'), f);
});
test('Android project: AdMob app ID, delayed measurement, plugins registered, library versions pinned', () => {
  const m = read('../android/app/src/main/AndroidManifest.xml');
  assert.match(m, /com\.google\.android\.gms\.ads\.APPLICATION_ID"\s+android:value="ca-app-pub-6948243189424271~2234980669"/);
  assert.match(m, /com\.google\.android\.gms\.ads\.DELAY_APP_MEASUREMENT_INIT"\s+android:value="true"/);
  assert.match(read('../android/app/src/main/java/top/kcaron/cardstudio/MainActivity.java'), /registerPlugin\(AdConfigPlugin\.class\)/);
  assert.match(read('../android/app/capacitor.build.gradle'), /capacitor-community-admob/);
  assert.match(read('../android/variables.gradle'), /playServicesAdsVersion = '\d+\.\d+\.\d+'[\s\S]*userMessagingPlatformVersion = '\d+\.\d+\.\d+'/);
  assert.match(read('../android/gradle.properties'), /^nativeUIEngineVersion=\d+\.\d+\.\d+$/m);
  assert.equal(JSON.parse(read('../package.json')).dependencies['@capacitor-community/admob'], '8.5.1');
});
test('ad code is in the app only: the website and its service worker have none', () => {
  const index = read('../../index.html'), sw = read('../../sw.js');
  for (const text of [index, sw]) assert.doesNotMatch(text, /native-ads|native-billing|remove_ads|admob|googleads|adsbygoogle|googlesyndication/i);
  assert.ok(!shellFiles(sw).includes('native-ads.js'));
  assert.match(buildIndex(index), /<script src="\.\/native-bridge\.js" defer><\/script><script src="\.\/native-billing\.js" defer><\/script><script src="\.\/native-ads\.js" defer><\/script>/);
});
test('app-ads.txt names the AdMob publisher and ships with both website builds', () => {
  assert.equal(read('../../app-ads.txt').trim(), 'google.com, pub-6948243189424271, DIRECT, f08c47fec0942fa0');
  assert.doesNotMatch(read('../../.vercelignore'), /app-ads|\*\.txt/);
});
test('only the browsing screens may carry the banner (owner, 11 Dec 2026)', () => {
  assert.deepEqual(A.AD_PAGES, ['prices', 'sets', 'packs', 'restock', 'calendar', 'deals', 'mycards', 'help']);
  const doc = (id, { classes = [], cover = false, height = 780, visibility = 'visible' } = {}) => ({
    querySelector: s => (s === A.COVERS ? (cover ? {} : null) : { id }),
    body: { classList: { contains: c => classes.includes(c) } }, defaultView: { innerHeight: height }, visibilityState: visibility,
  });
  for (const id of A.AD_PAGES) assert.equal(A.eligible(doc(id)), true, id);
  for (const id of ['product', 'settings', 'deal', 'ebay', 'sealed', 'anything-new'])
    assert.equal(A.eligible(doc(id)), false, id);
  for (const o of [{ classes: ['kb-open'] }, { classes: ['mobile-menu-open'] }, { cover: true }, { height: 360 }, { visibility: 'hidden' }])
    assert.equal(A.eligible(doc('prices', o)), false, JSON.stringify(o));
});
test('the banner is the small 320x50 one, in a slot of its height plus the two gaps (owner, 4 Dec 2026)', () => {
  assert.equal(A.bannerOptions('x', undefined, 0).adSize, 'BANNER');
  assert.equal(A.BANNER_HEIGHT, 50);
  assert.deepEqual([A.GAP_TOP, A.GAP_BOTTOM], [8, 12]);
});
test('ads are non-personalized until the consent form has been answered', () => {
  for (const status of ['UNKNOWN', 'REQUIRED', 'NOT_REQUIRED', undefined]) assert.equal(A.bannerOptions('x', { status }, 0).npa, true, String(status));
  assert.equal(A.bannerOptions('x', undefined, 0).npa, true);
  assert.equal(A.bannerOptions('x', { status: 'OBTAINED' }, 0).npa, false);
});
test('without the app\'s plugins nothing starts', async () => {
  assert.equal(await A.start({ document: {}, PokeFlipNative: { isNative: false }, Capacitor: { Plugins: {} } }), null);
  assert.equal(await A.start({ document: {}, PokeFlipNative: { isNative: true }, Capacitor: { Plugins: { AdMob: {} } } }), null);
});
