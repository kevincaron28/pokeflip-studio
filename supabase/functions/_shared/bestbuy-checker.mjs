// Best Buy Canada stock check: only stock that Best Buy sells itself, at its own price (owner decision, 11 Dec 2026).
// Best Buy Canada lists ~435 Pokémon TCG products, nearly all from marketplace resellers at resale prices. Its own offers
// carry the seller id "bbyca": only those are restocks worth an alert. Same rules as the Shopify checker
// (shop-checker.mjs): the named User-Agent, one request at a time a few seconds apart, back-off after 403/429, the first
// read is quiet, and an in-stock change is read a second time before it becomes a drop event.
// Two public JSON addresses the bestbuy.ca site itself uses (neither is disallowed in its robots.txt):
//  - the Pokémon TCG category listing (categoryid 10857174), 100 products a page, read at most every 6 hours;
//  - the stock answer for up to 75 SKUs per request, read every pass (the checker runs a pass about every 3 minutes).
// Only products whose name matches one known set and one product size (drop-match.mjs) are followed.
import { parseTitle, KIND } from './drop-match.mjs';
import { catalogueIndex, UA } from './shop-checker.mjs';

export const HOST = 'bestbuy.ca';
export const CATEGORY = '10857174';
export const SELLER = 'bbyca';
// Best Buy answers slowly (about 9 s a request from GitHub's runners, measured 11 Dec 2026), so few big requests:
// 75 SKUs a stock request (it answers 400 at 100), 100 products a listing page, and a pass that reads the listing reads no stock.
export const PACE = { batch: 75, gapMs: 3000, maxPages: 8, listEveryMs: 6 * 3600 * 1000 };
const BACKOFF_MIN = [30, 60, 120, 360];
const priceUrl = (sku) => `https://www.bestbuy.ca/api/v2/json/search?query=${encodeURIComponent(sku)}&lang=en-CA&pageSize=1`;
const listUrl = (page) => `https://www.bestbuy.ca/api/v2/json/search?categoryid=${CATEGORY}&lang=en-CA&pageSize=100&page=${page}`;
export const stockUrl = (skus) => 'https://www.bestbuy.ca/ecomm-api/availability/products?accept=application%2Fvnd.bestbuy.standardproduct.v1%2Bjson'
  + '&accept-language=en-CA&skus=' + encodeURIComponent(skus.join('|'));
const productUrl = (sku) => `https://www.bestbuy.ca/en-ca/product/${encodeURIComponent(sku)}`;
const SKU = /^[A-Za-z\d]\d{5,7}$/;

/** Followed products from category pages: sealed products of one known set. Pure. */
export function followed(products, index) {
  const out = [];
  for (const p of products || []) {
    if (!p || !SKU.test(String(p.sku)) || typeof p.name !== 'string') continue;
    const m = parseTitle(p.name, index.SETP);
    if (!m) continue;
    const ref = index.byKey.get(m.setPhrase + '|' + m.kind) || null;
    const productKey = `${(ref?.set.slug || m.setPhrase.replace(/\s+/g, '-'))}|${m.kind}${m.variant ? ':' + m.variant : ''}|${m.lang}`;
    // The listing's price is the current best offer, usually a reseller's: kept only when Best Buy itself sells it.
    const price = p.isMarketplace === false ? [p.salePrice, p.regularPrice].map(Number).find((n) => Number.isFinite(n) && n > 0) ?? null : null;
    out.push({ sku: String(p.sku), name: p.name.slice(0, 200), productKey, kind: m.kind, lang: m.lang, variant: m.variant || null,
      setName: ref?.set.name || null, asOf: ref?.set.asOf || null, image: ref?.product.image || null,
      marketCad: ref && !m.variant && Number.isFinite(ref.product.marketCad) ? ref.product.marketCad : null, price });
  }
  return out;
}

/** In stock from Best Buy itself: its own offer (seller bbyca) and buyable online or for pickup. Pure. */
export function ownStock(a) {
  if (!a || String(a.sellerId) !== SELLER) return false;
  const ship = String(a.shipping?.status || ''), pick = a.pickup || {};
  return /^InStock/i.test(ship) || /^(InStock|Available)/i.test(String(pick.status || '')) && pick.purchasable === true;
}

export function eventFor({ p, inStock, now }) {
  const kindLabel = { box: 'Booster Box', etb: 'Elite Trainer Box', 'etb-pc': 'Pokémon Center Elite Trainer Box', pack: 'Booster Pack', bundle: 'Booster Bundle', blister: 'Blister', bnb: 'Build & Battle Box', collection: 'Collection', tin: 'Tin' }[p.kind];
  const nowIso = new Date(now).toISOString();
  return {
    product_key: p.productKey, product_name: (p.setName && !p.variant ? `${p.setName} ${kindLabel}` : p.name).slice(0, 160) + (p.lang === 'FR' ? ' (FR)' : ''),
    product_lang: p.lang, product_kind: KIND[p.kind], product_upc: null, matched_by: 'title',
    store_key: HOST, store_name: 'Best Buy', chain_key: 'bestbuy-ebgames', region: null, city: null,
    url: productUrl(p.sku), price_cad: p.price, msrp_cad: null, seller: 'store', in_stock: inStock, limit_per_order: null,
    source: 'shop_check', confidence: 'medium', event_key: `${HOST}|${p.productKey}|${p.sku}|${inStock}|${nowIso.slice(0, 13)}`,
    first_seen_at: nowIso, market_cad: p.marketCad, market_source: p.marketCad ? 'TCGplayer market price' : null, market_as_of: p.asOf,
    image_url: p.image, source_updated_at: null,
  };
}

/** One Best Buy pass. deps: {store, fetch, now, catalogue, list (cached followed products or null), sleep, log}.
 *  Returns {list, listedAt, read, events, refused, failed}; the caller keeps list/listedAt between passes. */
export async function runBestBuy({ store, fetch: f, now, catalogue, list = null, listedAt = 0, stopAt = Infinity,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = () => {} }) {
  const summary = { list, listedAt, read: 0, events: 0, refused: 0, failed: 0, followed: list ? list.length : 0 };
  const state = (await store.shopStates()).find((s) => s.host === HOST) || { host: HOST, fails: 0 };
  const t = now();
  if (state.backoff_until && Date.parse(state.backoff_until) > t) return summary;
  const headers = { 'user-agent': UA, accept: 'application/json' };
  const base = () => ({ host: HOST, last_checked_at: new Date(now()).toISOString() });
  const refused = async (status) => { summary.refused++; const fails = (state.fails || 0) + 1, mins = BACKOFF_MIN[Math.min(fails - 1, BACKOFF_MIN.length - 1)];
    await store.saveShopState({ ...base(), last_status: status, fails, backoff_until: new Date(now() + mins * 60000).toISOString() });
    log(`${HOST}: ${status}, back off ${mins} min`); return summary; };
  const failed = async (status) => { summary.failed++; await store.saveShopState({ ...base(), last_status: status, fails: (state.fails || 0) + 1 }); return summary; };
  const get = async (url) => { try { return await f(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(15000) }); } catch { return null; } };

  // 1. The followed products, from the category listing (every 6 hours).
  if (!list || t - listedAt >= PACE.listEveryMs) {
    const all = [];
    for (let page = 1; page <= PACE.maxPages; page++) {
      if (page > 1) await sleep(PACE.gapMs);
      const r = await get(listUrl(page));
      if (!r) return failed(0);
      if (r.status === 403 || r.status === 429) return refused(r.status);
      if (!r.ok) return failed(r.status);
      let j; try { j = await r.json(); } catch { return failed(r.status); }
      all.push(...(j.products || []));
      if (!(Number(j.totalPages) > page)) break;
    }
    list = followed(all, catalogueIndex(catalogue)); listedAt = now();
    summary.list = list; summary.listedAt = listedAt; summary.followed = list.length;
    log(`${HOST}: ${all.length} listed, ${list.length} followed`);
    // Stock is read on the next pass: one slow pass for the listing, one for the stock.
    await store.saveShopState({ ...base(), last_status: 200, fails: 0 });
    return summary;
  }
  if (!list.length) { await store.saveShopState({ ...base(), last_status: 200, last_ok_at: base().last_checked_at, last_read_at: base().last_checked_at, fails: 0, backoff_until: null }); return summary; }

  // 2. Stock of every followed SKU, 25 a request.
  const stock = new Map();
  const read = async (skus) => {
    const r = await get(stockUrl(skus));
    if (!r) return { fail: 0 };
    if (r.status === 403 || r.status === 429) return { refused: r.status };
    if (!r.ok) return { fail: r.status };
    let j; try { j = await r.json(); } catch { return { fail: r.status }; }
    return { rows: j.availabilities || [] };
  };
  for (let i = 0; i < list.length; i += PACE.batch) {
    if (i) await sleep(PACE.gapMs);
    if (now() >= stopAt) { log(`${HOST}: pass time up, stock read again next pass`); return summary; }
    const res = await read(list.slice(i, i + PACE.batch).map((p) => p.sku));
    if (res.refused) return refused(res.refused);
    if (!res.rows) return failed(res.fail);
    for (const a of res.rows) stock.set(String(a.sku), ownStock(a));
  }
  summary.read = 1;

  // 3. Changes against what was seen; the first read records without alerting; an in-stock change is read again.
  const before = new Map((await store.shopStock(HOST)).map((r) => [r.handle, r]));
  const nowIso = new Date(now()).toISOString(), rows = [];
  for (const p of list) {
    if (!stock.has(p.sku)) continue;
    const inStock = stock.get(p.sku), prev = before.get(p.sku);
    let changed = state.last_ok_at && (prev ? prev.in_stock !== inStock : inStock);
    if (changed && inStock) {
      await sleep(PACE.gapMs);
      const again = await read([p.sku]);
      if (!again.rows || !again.rows.some((a) => String(a.sku) === p.sku && ownStock(a))) changed = false;
    }
    if (changed) {
      let price = null;
      // Best Buy's own price now (the listing can be 6 hours old and show a reseller's price).
      if (inStock) { await sleep(PACE.gapMs); const r = await get(priceUrl(p.sku));
        try { const it = r && r.ok ? ((await r.json()).products || []).find((x) => String(x.sku) === p.sku) : null;
          if (it && it.isMarketplace === false) price = [it.salePrice, it.regularPrice].map(Number).find((n) => Number.isFinite(n) && n > 0) ?? null; } catch {} }
      await store.insertEvent(eventFor({ p: { ...p, price }, inStock, now: now() })); summary.events++;
    }
    // Unconfirmed: keep what was known (a new product counts as sold out), so the next pass looks again.
    const keep = changed || !state.last_ok_at ? inStock : prev ? prev.in_stock : false;
    rows.push({ store_key: HOST, product_key: p.productKey, handle: p.sku, title: p.name, in_stock: keep, price_cad: p.price,
      seen_at: nowIso, changed_at: changed || !prev ? nowIso : prev.changed_at });
  }
  if (rows.length) await store.saveShopStock(rows);
  await store.saveShopState({ ...base(), last_status: 200, last_ok_at: nowIso, last_read_at: nowIso, fails: 0, backoff_until: null });
  return summary;
}
