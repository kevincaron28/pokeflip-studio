// The value of each whole set, day by day, for its price trend: data/sets/value-history.json, in the shape of
// price-history.js ({dates, fx, series}), so price-chart.js reads both.
// A set's total can jump because a card gains or loses its price, not because prices moved. So this keeps an index, not the
// total: 100 on the first day, then moved each day by the change of the cards (and printings) that have a price on both days.
// A card that jumps by more than half in one day is left out of that day: on a card that rarely sells it is one odd sale
// (one Gengar ex went from US$1,470 to US$5,500 in two sales in December 2026, and alone would have shown its set at +85%).
// build-sets.mjs adds a point each day from the files it is about to replace. Kept: every day for 35 days, then Mondays for a year.
// Run by hand only to rebuild the past from the daily commits: node tools/set-value-history.mjs --from-git [ref]
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), DAY = 86400000, JUMP = 1.5;
export const FILE = join(ROOT, 'data/sets/value-history.json');
const Chart = createRequire(import.meta.url)('../price-chart.js');

/** How the cards priced on both days moved together: 1.02 is +2%. Each card counts once, at its cheapest printing priced on
 *  both days; one that jumped by more than half is left out. null when fewer than half of the cards can be compared. Pure (rows of data/sets/<id>.json). */
export function change(before, after) {
  const old = new Map((before || []).map(c => [c[0], c[4] || {}])); let a = 0, b = 0, n = 0, priced = 0;
  for (const c of after || []) {
    const now = c[4] || {}, then = old.get(c[0]) || {}, both = Object.keys(now).filter(p => now[p] > 0 && then[p] > 0);
    if (Object.values(now).some(v => v > 0)) priced++;
    if (!both.length) continue;
    n++; const was = Math.min(...both.map(p => then[p])), is = Math.min(...both.map(p => now[p]));
    if (is <= was * JUMP && was <= is * JUMP) { a += was; b += is; }
  }
  return n && n >= priced / 2 && a > 0 ? b / a : null;
}
/** The days kept: the last 35, then Mondays back to a year. Pure. */
export function keptDays(dates) {
  const last = Date.parse(dates[dates.length - 1]);
  return dates.filter(d => { const age = (last - Date.parse(d)) / DAY; return age < 35 || (age <= 365 && new Date(d + 'T00:00:00Z').getUTCDay() === 1); });
}
/** The history with one more day. changes: {set id: change since the last day, or null to start again at 100}. The same day
 *  twice replaces its point. Pure. */
export function addDay(history, date, fx, changes) {
  const h = history?.dates ? history : {dates: [], fx: [], series: {}}, again = h.dates.at(-1) === date;
  if (h.dates.length && date < h.dates.at(-1)) return h;
  const dates = again ? h.dates : [...h.dates, date], keep = keptDays(dates), at = keep.map(d => dates.indexOf(d)), series = {};
  for (const [id, c] of Object.entries(changes)) {
    const old = h.series[id] || [], last = old.at(-1), line = again ? old.slice(0, -1) : [...old];
    while (line.length < dates.length - 1) line.unshift(null);
    // A set that could not be compared starts again: no trend is better than a wrong one.
    const next = c && last ? Math.round(last * c * 1e4) / 1e4 : 100, from = c && last ? line : line.map(() => null);
    from.push(next); series[id] = at.map(i => from[i] ?? null);
  }
  return {dates: keep, fx: [...(again ? h.fx.slice(0, -1) : h.fx), fx].filter((_, i) => at.includes(i)), series};
}
/** 7 and 30 day trend of a set in CA$: {d7, d30}, each a change (0.02 is +2%) or null. Pure. */
export function setTrend(history, id) { const t = Chart.trend(history, String(id)); return {d7: t.d7?.rel ?? null, d30: t.d30?.rel ?? null}; }
export const read = () => { try { return JSON.parse(readFileSync(FILE, 'utf8')); } catch { return null; } };
export const write = h => writeFileSync(FILE, JSON.stringify({note: 'Value of each whole set as an index (100 on its first day), from TCGplayer market prices; see tools/set-value-history.mjs', ...h}).replace(/("series":\{|\],)(?=")/g, '$1\n') + '\n');

/** Every daily commit of the set files, oldest first. */
function fromGit(ref) {
  const git = (...a) => execFileSync('git', a, {cwd: ROOT, maxBuffer: 1 << 28}), commits = git('log', '--reverse', '--format=%H', ref, '--', 'data/sets/index.json').toString().trim().split('\n');
  let h = null, before = null;
  for (const c of commits) {
    const dir = mkdtempSync(join(tmpdir(), 'sets-'));
    try {
      execFileSync('tar', ['-x', '-C', dir], {input: git('archive', c, 'data/sets', 'pack-ev-data.js')});
      const index = JSON.parse(readFileSync(join(dir, 'data/sets/index.json'), 'utf8')), fx = Number(/"usdToCad":([\d.]+)/.exec(readFileSync(join(dir, 'pack-ev-data.js'), 'utf8'))[1]);
      const now = new Map(readdirSync(join(dir, 'data/sets')).filter(f => /^\d+\.json$/.test(f)).map(f => [f.slice(0, -5), JSON.parse(readFileSync(join(dir, 'data/sets', f), 'utf8')).cards]));
      h = addDay(h, index.asOf.slice(0, 10), fx, Object.fromEntries(index.sets.filter(s => now.has(String(s.id))).map(s => [s.id, before ? change(before.get(String(s.id)), now.get(String(s.id))) : null])));
      before = now;
    } finally { rmSync(dir, {recursive: true, force: true}); }
  }
  return h;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const i = process.argv.indexOf('--from-git'); if (i < 0) throw new Error('--from-git [ref]');
  const h = fromGit(process.argv[i + 1] || 'origin/main'); write(h);
  console.log(`${Object.keys(h.series).length} sets, ${h.dates.length} days (${h.dates[0]} to ${h.dates.at(-1)})`);
}
