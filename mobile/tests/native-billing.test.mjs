import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const B = require('../web-overlay/native-billing.js');
const A = require('../web-overlay/native-ads.js');
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const paid = { productIdentifier: 'remove_ads', purchaseState: '1' };

function fake({ owned = [], offer = true, offline = false, refuse = false } = {}) {
  const calls = [];
  const store = {
    owned,
    getPurchases: async o => { calls.push(['getPurchases', o]); if (offline) throw Error('offline'); return { purchases: store.owned }; },
    isBillingSupported: async () => ({ isBillingSupported: true }),
    getProducts: async () => ({ products: offer ? [{ identifier: 'remove_ads', priceString: 'CA$3.99' }] : [] }),
    purchaseProduct: async o => { calls.push(['purchaseProduct', o]); if (refuse) throw Error('cancelled'); store.owned = [paid]; },
    restorePurchases: async () => { calls.push(['restorePurchases']); },
  };
  return { store, calls };
}
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };

test('only a paid purchase of remove_ads counts', () => {
  assert.equal(B.PRODUCT, 'remove_ads');
  assert.equal(B.owns([paid]), true);
  assert.equal(B.owns([{ ...paid, purchaseState: '2' }]), false);
  assert.equal(B.owns([{ productIdentifier: 'other', purchaseState: '1' }]), false);
  assert.equal(B.owns(undefined), false);
});
test('Play is asked: price when not owned, nothing when the product does not exist yet', async () => {
  const a = B.createBilling({ store: fake().store, storage: memory() });
  await a.refresh();
  assert.deepEqual([a.removed(), a.state.price], [false, 'CA$3.99']);
  const b = B.createBilling({ store: fake({ offer: false }).store, storage: memory() });
  await b.refresh();
  assert.equal(b.state.price, null);
});
test('the answer is remembered for offline starts, and a refund brings ads back', async () => {
  const storage = memory();
  await B.createBilling({ store: fake({ owned: [paid] }).store, storage }).refresh();
  const offline = B.createBilling({ store: fake({ offline: true }).store, storage });
  assert.equal(offline.removed(), true);
  await offline.refresh();
  assert.equal(offline.removed(), true);
  const refunded = B.createBilling({ store: fake().store, storage });
  await refunded.refresh();
  assert.equal(refunded.removed(), false);
});
test('buying removes ads; cancelled and empty restore say so', async () => {
  const bought = fake();
  const a = B.createBilling({ store: bought.store, storage: memory() });
  await a.buy();
  assert.deepEqual([a.removed(), a.state.note, a.state.busy], [true, '', false]);
  assert.deepEqual(bought.calls.find(c => c[0] === 'purchaseProduct')[1], { productIdentifier: 'remove_ads', productType: 'inapp', quantity: 1 });
  const b = B.createBilling({ store: fake({ refuse: true }).store, storage: memory() });
  await b.buy();
  assert.deepEqual([b.removed(), b.state.note], [false, 'failed']);
  const c = B.createBilling({ store: fake().store, storage: memory() });
  await c.restore();
  assert.equal(c.state.note, 'nothing');
});
test('an owner gets no banner: nothing is asked of AdMob', async () => {
  const asked = [];
  const AdMob = new Proxy({}, { get: (_, name) => async () => { asked.push(name); return {}; } });
  const doc = { body: { style: { getPropertyValue: () => '', removeProperty() {} }, classList: { contains: () => false, toggle() {} } }, getElementById: () => null, querySelector: () => null };
  await A.createController({ AdMob, adId: 'x', win: {}, doc, removed: () => true }).sync();
  assert.deepEqual(asked, []);
});
test('the purchase is in the app only, in Settings, in both languages', () => {
  for (const f of ['../../index.html', '../../sw.js']) assert.doesNotMatch(read(f), /native-billing|remove_ads|NativePurchases/, f);
  assert.match(read('../web-overlay/native-billing.js'), /getElementById\('aboutPanel'\)/);
  assert.match(read('../../index.html'), /<section id="settings"[\s\S]*?id="aboutPanel"/);
  assert.deepEqual(Object.keys(B.TEXT.fr), Object.keys(B.TEXT.en));
  assert.equal(JSON.parse(read('../package.json')).dependencies['@capgo/native-purchases'], '8.11.2');
  assert.match(read('../android/app/capacitor.build.gradle'), /capgo-native-purchases/);
});
