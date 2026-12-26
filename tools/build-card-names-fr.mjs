// Official French card names for the French set pages (docs/SET-PAGES.md): data/sets/cards-fr.json, {TCGplayer product id: name}.
// Source: TCGdex's open card database (github.com/tcgdex/cards-database, MIT licence), one small file per card with its name in
// each language and, for most cards, its TCGplayer product id. Its files are only read as text, never run.
// A name is used only when the card is surely the same one: same product id, or same set and number, and in both cases the same
// English name. Anything else keeps its English name on the page: a French name is never guessed or translated here.
// Run (the daily refresh does it): node tools/build-card-names-fr.mjs --from <copy of the database>
import {existsSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), SETS = join(ROOT, 'data/sets'), OUT = join(SETS, 'cards-fr.json');
const plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const SYMBOLS = [[/[☆★]/g, ' star '], [/◇/g, ' prism star '], [/δ/g, ' delta species '], [/♀/g, ' f '], [/♂/g, ' m ']];
/** An English card name to compare: no "- 082", "[Staff]" or "(Cosmos Holo)", symbols as words. Pure. */
export function compareName(name) {
  let s = String(name || ''); for (const [re, word] of SYMBOLS) s = s.replace(re, word);
  const delta = /\(delta species\)|\bdelta species\b/i.test(s);
  s = s.replace(/\([^)]*\)/g, ' ').replace(/\[(staff|winner|participation|professor [a-z]+|set of \d+)\]/gi, ' ').replace(/\s+-\s+[A-Za-z]*\d+[A-Za-z]*(\/[A-Za-z]*\d+[A-Za-z]*)?(?=\s|$)/g, ' ');
  return plain(s.replace(/\bdelta species\b/gi, ' ')) + (delta ? ' delta' : '');
}
/** "082", "SWSH082/307" and "82" compare as "82", "swsh82". Pure. */
export const compareNumber = n => String(n || '').split('/')[0].trim().toLowerCase().replace(/^([a-z]*)0+(?=\d)/, '$1');
/** A French name fit to print: TCGdex leaves an English energy word in a few ("Énergie Fire Nitro"). Pure. */
export const goodName = s => typeof s === 'string' && s.length > 1 && s.length < 80 && !/[<>{}\n]/.test(s) && !/(Grass|Fire|Water|Lightning|Psychic|Fighting|Darkness|Metal|Fairy|Colorless)/.test(s);

/** {en, fr} from one database file's `name: {…}`. Pure. */
export function names(source) {
  const block = /(?:^|\n)[ \t]*name:\s*\{([\s\S]*?)\n?[ \t]*\}/.exec(source)?.[1] || '', out = {};
  for (const lang of ['en', 'fr']) {
    const m = new RegExp(`(?:^|[\\s,{])["']?${lang}["']?\\s*:\\s*("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*'|\`[^\`]*\`)`).exec(block);
    if (m) out[lang] = m[1].slice(1, -1).replace(/\\(.)/g, '$1').trim();
  }
  return out;
}
const ids = source => [...source.matchAll(/\btcgplayer:\s*(\d+)/g)].map(m => Number(m[1]));
/** Every set of the database: {en, group (TCGplayer's), cards: [{number, en, fr, ids}]}. */
export function readDatabase(dir) {
  const sets = [], data = join(dir, 'data'), folder = p => existsSync(p) && statSync(p).isDirectory();
  for (const serie of readdirSync(data)) if (folder(join(data, serie))) for (const f of readdirSync(join(data, serie))) {
    if (!f.endsWith('.ts')) continue;
    const text = readFileSync(join(data, serie, f), 'utf8'), cards = join(data, serie, f.slice(0, -3));
    sets.push({...names(text), group: ids(text)[0] || null, cards: !folder(cards) ? [] : readdirSync(cards).filter(c => c.endsWith('.ts')).map(c => { const t = readFileSync(join(cards, c), 'utf8'); return {number: c.slice(0, -3), ...names(t), ids: ids(t)}; })});
  }
  return sets;
}
/** French name per TCGplayer product id. `ours`: [{id, name, cards: rows of data/sets/<id>.json}]. A name that is the same in
 *  French is left out, and so is a card two different French names fit. Pure. */
export function frenchCards(ours, database) {
  const byId = new Map(), bySet = new Map(), add = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); }, out = {};
  for (const s of database) {
    for (const c of s.cards) for (const id of c.ids) add(byId, id, c);
    if (s.group) add(bySet, s.group, s); if (s.en) add(bySet, plain(s.en), s);
  }
  for (const s of ours) {
    const name = String(s.name), sets = bySet.get(s.id) || bySet.get(plain(name)) || bySet.get(plain(name.split(':')[0])) || [], numbered = new Map();
    for (const t of sets) for (const c of t.cards) add(numbered, compareNumber(c.number), c);
    for (const [id, english, number] of s.cards) {
      const want = compareName(english), same = l => (l || []).filter(c => c.en && compareName(c.en) === want && goodName(c.fr));
      const hits = same(byId.get(id)), match = hits.length ? hits : same(numbered.get(compareNumber(number)));
      if (new Set(match.map(c => c.fr)).size === 1 && match[0].fr !== match[0].en) out[id] = match[0].fr;
    }
  }
  return out;
}
function main() {
  const from = process.argv[process.argv.indexOf('--from') + 1]; if (!process.argv.includes('--from') || !from) throw new Error('--from <copy of the TCGdex database>');
  const index = JSON.parse(readFileSync(join(SETS, 'index.json'), 'utf8')).sets, ours = index.map(s => ({...s, cards: JSON.parse(readFileSync(join(SETS, s.id + '.json'), 'utf8')).cards}));
  const names = frenchCards(ours, readDatabase(from)), n = Object.keys(names).length;
  const before = existsSync(OUT) ? Object.keys(JSON.parse(readFileSync(OUT, 'utf8')).names).length : 0;
  // Far fewer than last time means the database changed its shape, not that the cards lost their names: the last good file stays.
  if (n < before * .9) throw new Error(`only ${n} French card names, ${before} before: data/sets/cards-fr.json kept`);
  writeFileSync(OUT, JSON.stringify({source: 'TCGdex cards-database (MIT), official French card names by TCGplayer product id', names}, null, 0).replace(/("names":\{|",)(?=")/g, '$1\n') + '\n');
  console.log(`${n} French card names written to data/sets/cards-fr.json`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
