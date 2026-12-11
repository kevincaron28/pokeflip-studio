// Cardstead shop checker, one pass, outside Supabase (the owner's Oracle VM; docs/SHOP-CHECKER-VM.md).
// Same code and rules as the Supabase function (supabase/functions/_shared/shop-checker.mjs): public storefront data
// only, named User-Agent, ETags, back-off after 403/429, in-stock changes confirmed on the product page.
// It writes through the checker_* database functions with the public key plus CHECKER_KEY: no Supabase secret key here.
// Started every 2 minutes by cardstead-checker.timer. Settings come from /etc/cardstead-checker/checker.env.
// Pace: one shop at a time, at least 10 seconds apart, at most 10 shops per pass, and no new shop after
// CHECKER_PASS_SECONDS (90 by default). The settings can slow it down, never speed it past that. The shared back-off
// (several 429s in a row pause every shop for an hour) is kept between passes in <cache>/throttle.json.
import { readFileSync, writeFileSync, statSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runPass, checkerRpcStore, UA, PACE } from '../../supabase/functions/_shared/shop-checker.mjs';
import { runBestBuy } from '../../supabase/functions/_shared/bestbuy-checker.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const env = process.env;

export function settings(e = env) {
  const missing = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'CHECKER_KEY'].filter((k) => !e[k]);
  if (missing.length) throw Error('missing in checker.env: ' + missing.join(', '));
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(e.SUPABASE_URL)) throw Error('SUPABASE_URL must look like https://<project>.supabase.co');
  if (/^sb_secret_|service_role/.test(e.SUPABASE_PUBLISHABLE_KEY)) throw Error('SUPABASE_PUBLISHABLE_KEY must be the public key, never a secret key');
  if (!/^[0-9a-f]{64}$/.test(e.CHECKER_KEY.trim())) throw Error('CHECKER_KEY must be the 64-character key from checker_new_key');
  const num = (v, d, lo, hi) => { const n = v === undefined || v === '' ? d : Number(v); return Math.max(lo, Math.min(hi, Number.isFinite(n) ? n : d)); };
  return {
    url: e.SUPABASE_URL, publishableKey: e.SUPABASE_PUBLISHABLE_KEY, checkerKey: e.CHECKER_KEY.trim(),
    site: (e.CARDSTEAD_URL || 'https://pokeflip-studio.vercel.app/').replace(/\/?$/, '/'),
    // CHECKER_CONCURRENCY is no longer read: one shop at a time from a home address.
    maxShops: num(e.CHECKER_MAX_SHOPS, PACE.maxShops, 1, PACE.maxShops), concurrency: 1, gapMs: num(e.CHECKER_GAP_MS, PACE.gapMs, PACE.gapMs, 60000),
    passMs: num(e.CHECKER_PASS_SECONDS, 90, 10, 600) * 1000,
    cacheDir: e.STATE_DIRECTORY || e.CACHE_DIR || join(here, '.cache'),
  };
}

/** The product catalogue, rebuilt daily with the site's prices; kept on disk for 6 hours. */
export async function catalogue({ site, cacheDir, fetch: f = globalThis.fetch, now = Date.now() }) {
  const file = join(cacheDir, 'drop-catalogue.json');
  try { if (now - statSync(file).mtimeMs < 6 * 3600 * 1000) return JSON.parse(readFileSync(file, 'utf8')); } catch {}
  const r = await f(site + 'data/drop-catalogue.json', { headers: { 'user-agent': UA } });
  if (!r.ok) { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { throw Error('catalogue ' + r.status); } }
  const text = await r.text(); const data = JSON.parse(text);
  mkdirSync(cacheDir, { recursive: true }); writeFileSync(file, text);
  return data;
}

/** The shared back-off between passes: refusals (429) in a row and the pause, if any. Missing or broken file = none. */
export function readThrottle(cacheDir) {
  try { const t = JSON.parse(readFileSync(join(cacheDir, 'throttle.json'), 'utf8'));
    return { refusedInARow: Math.max(0, Number(t.refusedInARow) || 0), pausedUntil: typeof t.pausedUntil === 'string' ? t.pausedUntil : null }; }
  catch { return { refusedInARow: 0, pausedUntil: null }; }
}
export function writeThrottle(cacheDir, { refusedInARow, pausedUntil }) {
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(join(cacheDir, 'throttle.json'), JSON.stringify({ refusedInARow, pausedUntil }) + '\n');
}

/** One pass. Also used by the Windows runner (windows/run-windows.mjs), which passes its own settings and log. */
export async function main({ e = env, log = (m) => console.log(m), startedAt = Date.now() } = {}) {
  const s = settings(e);
  const shops = JSON.parse(readFileSync(join(here, '../../supabase/functions/_shared/drop-shops.json'), 'utf8')).shops;
  const throttle = readThrottle(s.cacheDir);
  const summary = await runPass({ store: checkerRpcStore(s), fetch, now: () => Date.now(), shops, catalogue: await catalogue(s),
    maxShops: s.maxShops, concurrency: s.concurrency, gapMs: s.gapMs, stopAt: startedAt + s.passMs, ...throttle, log });
  writeThrottle(s.cacheDir, summary);
  log(JSON.stringify(summary));
  // Best Buy Canada, its own stock only (bestbuy-checker.mjs). Off with BESTBUY_CHECK=off; skipped while every shop is paused.
  if (String(e.BESTBUY_CHECK || '').toLowerCase() !== 'off' && !summary.pausedUntil) {
    const file = join(s.cacheDir, 'bestbuy-list.json');
    let saved = {}; try { saved = JSON.parse(readFileSync(file, 'utf8')); } catch {}
    try {
      const bb = await runBestBuy({ store: checkerRpcStore(s), fetch, now: () => Date.now(), catalogue: await catalogue(s),
        list: Array.isArray(saved.list) ? saved.list : null, listedAt: Number(saved.listedAt) || 0, stopAt: Date.now() + 60000, log });
      if (bb.list) { mkdirSync(s.cacheDir, { recursive: true }); writeFileSync(file, JSON.stringify({ list: bb.list, listedAt: bb.listedAt })); }
      const { list, ...rest } = bb; log('bestbuy ' + JSON.stringify(rest)); summary.bestbuy = rest;
    } catch (err) { log('bestbuy failed: ' + String(err && err.message || err)); }
  }
  return summary;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
