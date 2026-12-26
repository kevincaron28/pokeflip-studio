// Builds one plain web page per card set, in English and French, that search engines can read without running the app:
//   dist/sets/<set>/index.html and dist/fr/sets/<set>/index.html, a list of every set at /sets/ and /fr/sets/,
//   dist/products/<product>/index.html and dist/fr/products/… for each sealed product of the recent sets,
//   and dist/sitemap.xml (the hand-kept sitemap.xml plus these pages).
// Called by tools/build-pages.mjs on every Cloudflare deploy. The daily price refresh pushes to main, which deploys, so
// the pages carry the same prices as the app. Every page says which day its prices were read; none says "today".
// Data: data/sets/ (cards, market prices), data/release-calendar.json and data/official-releases.json (sets not out
// yet), price-history.js (trends), pack-ev-data.js (Bank of Canada rate), data/sets/names-fr.json (official French set
// names from TCGdex, when known), data/sets/cards-fr.json (French card names, tools/build-card-names-fr.mjs). No request is made here. Details: docs/SET-PAGES.md.
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {cardName} from './build-sets.mjs';
import {sealedType} from './build-pack-ev.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const Chart = require('../price-chart.js'), Calendar = require('../calendar.js'), Sets = require('../sets.js'), {PACKS} = require('../alert-value.js');
export const SITE = 'https://cardstead.kcaron.top';
const PLAY = 'https://play.google.com/store/apps/details?id=top.kcaron.cardstudio';
export const LANGS = ['en', 'fr'];
const DAY = 86400000;
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/* ---------- words ---------- */
const RARITY_FR = {Common: 'Commune', Uncommon: 'Peu commune', 'Holo Rare': 'Rare holo', 'Double Rare': 'Double rare', 'Ultra Rare': 'Ultra rare',
  'Illustration Rare': 'Illustration rare', 'Special Illustration Rare': 'Illustration spéciale rare', 'Hyper Rare': 'Hyper rare', 'Mega Hyper Rare': 'Méga hyper rare',
  'Secret Rare': 'Rare secrète', 'Classic Collection': 'Collection classique'};
const SERIES_FR = {'mega-evolution': 'Méga-Évolution', 'scarlet-violet': 'Écarlate et Violet', 'sword-shield': 'Épée et Bouclier', 'sun-moon': 'Soleil et Lune',
  'black-white': 'Noir et Blanc', hgss: 'HeartGold SoulSilver', platinum: 'Platine', 'diamond-pearl': 'Diamant et Perle', wotc: 'Set de Base, Jungle, Fossile et Gym', other: 'Promos et produits spéciaux'};
const T = {
  en: {
    locale: 'en-CA', og: 'en_CA', home: '/', app: '/', sets: 'Card sets', other: 'Français',
    printing: {Normal: 'Normal', Holofoil: 'Holo', 'Reverse Holofoil': 'Reverse holo', '1st Edition': '1st Edition', Unlimited: 'Unlimited', '1st Edition Holofoil': '1st Edition holo', 'Unlimited Holofoil': 'Unlimited holo'},
    sealed: {pack: 'Booster pack', bundle: 'Booster bundle', etb: 'Elite Trainer Box', 'etb-pc': 'Pokémon Center Elite Trainer Box', box: 'Booster box'},
    kind: {pack: 'Booster pack', sleeved: 'Sleeved booster pack', blister1: 'Blister', blister3: 'Blister', 'blister-premium': 'Blister', bundle: 'Booster bundle', etb: 'Elite Trainer Box', 'etb-pc': 'Pokémon Center Elite Trainer Box', box: 'Booster box', bnb: 'Build & Battle Box', 'bnb-stadium': 'Build & Battle Stadium', tin: 'Tin', collection: 'Collection', other: 'Sealed product'},
    pTitle: n => `${n}: price in CA$`,
    pDesc: (n, v, tr, date) => `${n}: ${v ? `market price ${v}` : 'no recent sale'}${tr ? `, ${tr} over 30 days` : ''}. Price history in Canadian dollars. Read on ${date}.`,
    pLead: (n, s, d) => `${n} is a sealed Pokémon TCG product from ${s}${d ? `, released on ${d}` : ''}.`, pLeadSoon: (n, s, d) => `${n} is a sealed Pokémon TCG product from ${s}, which comes out on ${d}.`,
    pValue: v => `It sells for about ${v}.`, pPresale: v => `Its presale price is about ${v}.`, pNone: 'It has no recent sale to give a price.', perPack: (v, n) => `That is about ${v} per pack (${n} packs).`,
    market: 'Market price', low: 'Lowest', high: 'Highest', since: d => `since ${d}`, graph: 'Price history', graphAlt: (d1, v1, d2, v2) => `Price graph: ${v1} on ${d1}, ${v2} on ${d2}.`,
    others: s => `Other ${s} products`, setLink: s => `Every ${s} card and its price`,
    pCta: 'Get an alert when it is in stock', pCtaText: 'Watch this product in Cardstead: Canadian shops are checked for you, and you can compare their prices. Free, in English and French.', pCtaBtn: 'Open this product',
    pSource: (r, d) => `The price is the TCGplayer market price (recent sales), converted at the Bank of Canada rate${d ? ` of ${d}` : ''} (1 USD = ${r} CAD); each day of the graph uses that day’s rate. It is not a Canadian shop price.`,
    title: n => `${n}: card list and prices in CA$`,
    desc: (n, c, top, date) => `Prices in Canadian dollars for the ${c} cards of ${n}.${top ? ` Top card: ${top}.` : ''} Prices read on ${date}.`,
    kicker: s => `${s} series`, kickerOther: 'Promos & special products',
    intro: (n, s, d) => `${n} is a Pokémon TCG set from the ${s} series${d ? `, released on ${d}` : ''}.`, introOther: (n, d) => `${n} is a group of Pokémon promo or special product cards${d ? `, from ${d}` : ''}.`,
    introSoon: (n, s, d) => `${n} is a Pokémon TCG set from the ${s} series. Its release date is ${d}.`,
    count: c => c === 1 ? 'This list has 1 card.' : `This list has ${c} cards.`,
    value: v => `One copy of each, in its cheapest printing, adds up to about ${v}.`,
    missing: k => k === 1 ? '1 card has no recent sale and is not in that total.' : `${k} cards have no recent sale and are not in that total.`,
    asOf: d => `Prices read on ${d}, in Canadian dollars.`,
    cards: 'Cards', setValue: 'Complete set', released: 'Released', releases: 'Release date', topCard: 'Top card',
    chase: 'Most valuable cards', sealedTitle: 'Sealed products', list: 'Card list and prices', no: 'No.', card: 'Card', price: 'Price (CA$)', product: 'Product', d7: '7 days', d30: '30 days',
    noSale: 'no recent sale', asking: 'asking price', trendNote: 'Trends compare the price with 7 and 30 days earlier.',
    cta: 'Track this set in Cardstead', ctaText: 'Check off the cards you own, see what you are missing and get alerts when Canadian shops restock. Free, in English and French.', ctaBtn: 'Open this set', play: 'Get the Android app',
    ctaSoon: 'Be ready for release day', ctaSoonText: 'Watch a product in Cardstead and get an alert when a Canadian shop lists it. Free, in English and French.', ctaSoonBtn: 'See the coming sets',
    more: s => `More ${s} sets`, moreOther: 'More promos and special products', all: 'All card sets',
    setGraph: 'Value of the complete set', setGraphNote: 'One copy of each card, in its cheapest printing. Each day compares the cards that had a price on both days, and leaves out a card that jumped by more than half in one day.',
    source: (r, d) => `Prices are TCGplayer market prices (recent sales, Near Mint, English cards), converted at the Bank of Canada rate${d ? ` of ${d}` : ''} (1 USD = ${r} CAD). They are not Canadian shop prices, and a French card can sell for a different price. An asking price is what sellers want, not a sale.`,
    legal: 'Cardstead is not affiliated with Nintendo, The Pokémon Company or TCGplayer.', privacy: 'Privacy policy',
    hubTitle: 'Pokémon card sets: card lists and prices in CA$', hubH1: 'Pokémon card sets and prices in CA$',
    hubDesc: (n, d) => `Card lists and prices in Canadian dollars for ${n} Pokémon card sets, from Base Set to the newest. Prices read on ${d}.`,
    hubIntro: n => `Pick a set to see every card with its price, the most valuable cards and the sealed products. ${n} sets, newest first.`, soon: 'Coming soon', nCards: c => c === 1 ? '1 card' : `${c} cards`, setAt: v => `set ${v}`,
    soonTitle: n => `${n}: release date, products and presale prices in CA$`,
    soonDesc: (n, d, p) => `${n} releases on ${d}. ${p} sealed products with their presale prices in Canadian dollars.`,
    soonList: 'Sealed products announced', presale: 'Presale price (CA$)', noPresale: 'no price yet', prerelease: d => `Prerelease events from ${d}.`, sources: 'Sources:',
    soonCards: 'The card list and card prices will be on this page once the set is out.', estimate: 'This date is an estimate from TCGplayer.',
    soonSource: (r, d) => `Presale prices are TCGplayer market prices, converted at the Bank of Canada rate${d ? ` of ${d}` : ''} (1 USD = ${r} CAD). Canadian shops set their own prices.`,
  },
  fr: {
    locale: 'fr-CA', og: 'fr_CA', home: '/?lang=fr', app: '/?lang=fr', sets: 'Extensions', other: 'English',
    printing: {Normal: 'Normale', Holofoil: 'Holo', 'Reverse Holofoil': 'Reverse holo', '1st Edition': '1re édition', Unlimited: 'Illimitée', '1st Edition Holofoil': '1re édition holo', 'Unlimited Holofoil': 'Illimitée holo'},
    sealed: {pack: 'Booster', bundle: 'Lot de boosters', etb: 'Coffret Dresseur d’élite', 'etb-pc': 'Coffret Dresseur d’élite Pokémon Center', box: 'Boîte de boosters'},
    // A product's kind: under its English name on a coming set's page, and on its own page.
    kind: {pack: 'Booster', sleeved: 'Booster sous carton', blister1: 'Blister', blister3: 'Blister', 'blister-premium': 'Blister', 'bnb-stadium': 'Coffret', other: 'Produit scellé', bundle: 'Lot de boosters', etb: 'Coffret Dresseur d’élite', 'etb-pc': 'Coffret Dresseur d’élite Pokémon Center', box: 'Boîte de boosters', bnb: 'Boîte Construis et combats', blister: 'Blister', tin: 'Boîte en métal', collection: 'Coffret'},
    pTitle: n => `${n} : prix en $ CA`,
    pDesc: (n, v, tr, date) => `${n} : ${v ? `prix du marché ${v}` : 'aucune vente récente'}${tr ? `, ${tr} en 30 jours` : ''}. Historique du prix en dollars canadiens. Relevé le ${date}.`,
    pLead: (n, s, d) => `${n} est un produit scellé du JCC Pokémon de l’extension ${s}${d ? `, sortie le ${d}` : ''}.`, pLeadSoon: (n, s, d) => `${n} est un produit scellé du JCC Pokémon de l’extension ${s}, qui sort le ${d}.`,
    pValue: v => `Ce produit se vend environ ${v}.`, pPresale: v => `Son prix de prévente est d’environ ${v}.`, pNone: 'Aucune vente récente ne permet de donner un prix.', perPack: (v, n) => `Cela revient à environ ${v} le booster (${n} boosters).`,
    market: 'Prix du marché', low: 'Le plus bas', high: 'Le plus haut', since: d => `depuis le ${d}`, graph: 'Historique du prix', graphAlt: (d1, v1, d2, v2) => `Graphique du prix : ${v1} le ${d1}, ${v2} le ${d2}.`,
    others: s => `Autres produits ${s}`, setLink: s => `Toutes les cartes ${s} et leur prix`,
    pCta: 'Reçois une alerte quand il est en stock', pCtaText: 'Suis ce produit dans Cardstead : les boutiques canadiennes sont vérifiées pour toi, et tu peux comparer leurs prix. Gratuit, en français et en anglais.', pCtaBtn: 'Ouvrir ce produit',
    pSource: (r, d) => `Le prix est celui du marché TCGplayer (ventes récentes), converti au taux de la Banque du Canada${d ? ` du ${d}` : ''} (1 USD = ${r} CAD); chaque jour du graphique utilise le taux de ce jour-là. Ce n’est pas un prix de boutique canadienne.`,
    title: n => `${n} : liste des cartes et prix en $ CA`,
    desc: (n, c, top, date) => `Prix en dollars canadiens des ${c} cartes de ${n}.${top ? ` Carte vedette : ${top}.` : ''} Prix relevés le ${date}.`,
    kicker: s => `Série ${s}`, kickerOther: 'Promos et produits spéciaux',
    intro: (n, s, d) => `${n} est une extension du JCC Pokémon de la série ${s}${d ? `, sortie le ${d}` : ''}.`, introOther: (n, d) => `${n} regroupe des cartes Pokémon promo ou de produits spéciaux${d ? `, à partir du ${d}` : ''}.`,
    introSoon: (n, s, d) => `${n} est une extension du JCC Pokémon de la série ${s}. Sa date de sortie est le ${d}.`,
    count: c => c === 1 ? 'Cette liste compte 1 carte.' : `Cette liste compte ${c} cartes.`,
    value: v => `Une copie de chacune, dans sa version la moins chère, revient à environ ${v}.`,
    missing: k => k === 1 ? '1 carte n’a pas de vente récente et n’est pas dans ce total.' : `${k} cartes n’ont pas de vente récente et ne sont pas dans ce total.`,
    asOf: d => `Prix relevés le ${d}, en dollars canadiens.`,
    cards: 'Cartes', setValue: 'Extension complète', released: 'Sortie', releases: 'Date de sortie', topCard: 'Carte vedette',
    chase: 'Les cartes qui valent le plus', sealedTitle: 'Produits scellés', list: 'Liste des cartes et prix', no: 'Nº', card: 'Carte', price: 'Prix ($ CA)', product: 'Produit', d7: '7 jours', d30: '30 jours',
    noSale: 'aucune vente récente', asking: 'prix demandé', trendNote: 'Les tendances comparent le prix à celui d’il y a 7 et 30 jours.',
    cta: 'Suis cette extension dans Cardstead', ctaText: 'Coche les cartes que tu as, vois celles qui te manquent et reçois une alerte quand une boutique canadienne est réapprovisionnée. Gratuit, en français et en anglais.', ctaBtn: 'Ouvrir cette extension', play: 'Obtenir l’application Android',
    ctaSoon: 'Sois prêt pour le jour de la sortie', ctaSoonText: 'Suis un produit dans Cardstead et reçois une alerte quand une boutique canadienne l’affiche. Gratuit, en français et en anglais.', ctaSoonBtn: 'Voir les prochaines sorties',
    more: s => `Autres extensions de la série ${s}`, moreOther: 'Autres promos et produits spéciaux', all: 'Toutes les extensions',
    setGraph: 'Valeur de l’extension complète', setGraphNote: 'Une copie de chaque carte, dans sa version la moins chère. Chaque jour compare les cartes qui avaient un prix les deux jours, sans celles dont le prix a bondi de plus de la moitié en une journée.',
    source: (r, d) => `Les prix sont ceux du marché TCGplayer (ventes récentes, état Near Mint, cartes anglaises), convertis au taux de la Banque du Canada${d ? ` du ${d}` : ''} (1 USD = ${r} CAD). Ce ne sont pas des prix de boutiques canadiennes, et une carte française peut se vendre à un autre prix. Un prix demandé est ce que veulent les vendeurs, pas une vente.`,
    cardNames: 'Noms français des cartes : TCGdex. Une carte sans nom français connu garde son nom anglais.',
    legal: 'Cardstead n’est pas affilié à Nintendo, à The Pokémon Company ni à TCGplayer.', privacy: 'Politique de confidentialité',
    hubTitle: 'Extensions Pokémon : listes de cartes et prix en $ CA', hubH1: 'Extensions Pokémon et prix en $ CA',
    hubDesc: (n, d) => `Listes de cartes et prix en dollars canadiens pour ${n} extensions Pokémon, du Set de Base à la plus récente. Prix relevés le ${d}.`,
    hubIntro: n => `Choisis une extension pour voir chaque carte avec son prix, celles qui valent le plus et les produits scellés. ${n} extensions, de la plus récente à la plus ancienne.`, soon: 'À venir', nCards: c => c === 1 ? '1 carte' : `${c} cartes`, setAt: v => `extension ${v}`,
    soonTitle: n => `${n} : date de sortie, produits et prix de prévente en $ CA`,
    soonDesc: (n, d, p) => `${n} sort le ${d}. ${p} produits scellés avec leur prix de prévente en dollars canadiens.`,
    soonList: 'Produits scellés annoncés', presale: 'Prix de prévente ($ CA)', noPresale: 'pas encore de prix', prerelease: d => `Avant-premières à partir du ${d}.`, sources: 'Sources :',
    soonCards: 'La liste des cartes et leurs prix seront sur cette page dès la sortie de l’extension.', estimate: 'Cette date est une estimation de TCGplayer.',
    soonSource: (r, d) => `Les prix de prévente sont ceux du marché TCGplayer, convertis au taux de la Banque du Canada${d ? ` du ${d}` : ''} (1 USD = ${r} CAD). Les boutiques canadiennes fixent leurs propres prix.`,
  },
};

/* ---------- pure helpers ---------- */
// Names and addresses are in sets.js, so the app's Share button gives the same address.
export const {displayName, slugify, slugMap, pagePath: urlPath, productPath} = Sets;
/** TCGplayer gives undated promo groups yesterday's date; a promo group's date is shown only once it is 60 days old. */
export const trustedDate = (s, asOf) => s.series !== 'other' || Date.parse(s.released) < Date.parse(asOf) - 60 * DAY;
const money = (v, lang) => new Intl.NumberFormat(T[lang].locale, {style: 'currency', currency: 'CAD', currencyDisplay: 'narrowSymbol'}).format(v);
/** A day in Canada: a plain date as written, a time in the Toronto day it falls on. */
export function day(d, lang) {
  const plain = /^\d{4}-\d{2}-\d{2}$/.test(d), t = Date.parse(plain ? d + 'T12:00:00Z' : d);
  if (!Number.isFinite(t)) return '';
  const s = new Intl.DateTimeFormat(T[lang].locale, {year: 'numeric', month: 'long', day: 'numeric', timeZone: plain ? 'UTC' : 'America/Toronto'}).format(t);
  return lang === 'fr' ? s.replace(/^1 /, '1er ') : s;
}
const pct = (v, lang) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v * 1000) / 10).toLocaleString(T[lang].locale) + (lang === 'fr' ? ' %' : '%');
const shortNumber = n => String(n || '').trim();
const picture = id => `https://tcgplayer-cdn.tcgplayer.com/product/${Number(id)}_200w.jpg`;

/* ---------- pages ---------- */
/** The page around `body`. `at` gives its address in a language. */
function shell({lang, at, title, desc, body, crumbs, noindex}) {
  const t = T[lang], other = lang === 'fr' ? 'en' : 'fr', url = SITE + at(lang);
  const ld = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, href], i) => ({'@type': 'ListItem', position: i + 1, name, item: SITE + href}))};
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#111a2e">
<title>${esc(title)} | Cardstead</title>
<meta name="description" content="${esc(desc)}">${noindex ? '\n<meta name="robots" content="noindex,follow">' : ''}
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="en" href="${SITE + at('en')}"><link rel="alternate" hreflang="fr" href="${SITE + at('fr')}"><link rel="alternate" hreflang="x-default" href="${SITE + at('en')}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Cardstead"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:locale" content="${t.og}"><meta property="og:image" content="${SITE}/og-image.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icon-192.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="stylesheet" href="/set-pages.css">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script></head>
<body><header class="bar"><a class="brand" href="${t.home}"><img src="/icon-192.png" width="36" height="36" alt="">Cardstead</a><nav><a href="${urlPath(lang)}">${t.sets}</a><a href="${at(other)}" hreflang="${other}" lang="${other}">${t.other}</a></nav></header>
<main>${crumbs.length > 1 ? `<nav class="crumbs" aria-label="${lang === 'fr' ? 'Fil d’Ariane' : 'Breadcrumb'}">${crumbs.map(([name, href], i) => i === crumbs.length - 1 ? `<span aria-current="page">${esc(name)}</span>` : `<a href="${esc(href)}">${esc(name)}</a>`).join(' <span aria-hidden="true">›</span> ')}</nav>` : ''}
${body}
</main><footer><p>${t.legal}</p><p><a href="${t.home}">Cardstead</a> · <a href="${urlPath(lang)}">${t.all}</a> · <a href="/privacy.html">${t.privacy}</a></p></footer></body></html>
`;
}
const cta = (t, title, text, btn, href) => `<section class="cta"><h2>${title}</h2><p>${text}</p><p class="btns"><a class="btn primary" href="${esc(href)}">${btn}</a><a class="btn" href="${PLAY}" rel="noopener">${t.play}</a></p></section>`;
const stat = (label, value, small = '') => `<div><dt>${label}</dt><dd>${value}${small ? `<small>${small}</small>` : ''}</dd></div>`;

/** Everything the pages share, from the files in `root`. */
export function readData(root = ROOT) {
  const json = f => JSON.parse(readFileSync(path.join(root, f), 'utf8')), opt = f => { try { return json(f); } catch { return null; } };
  const script = f => require(path.join(root, f)), optScript = f => { try { return script(f); } catch { return null; } };
  return {index: json('data/sets/index.json'), setFile: id => json(`data/sets/${id}.json`), calendar: opt('data/release-calendar.json'), official: opt('data/official-releases.json'),
    namesFr: opt('data/sets/names-fr.json')?.names || {}, values: opt('data/sets/value-history.json'), cardsFr: opt('data/sets/cards-fr.json')?.names || {}, pack: script('pack-ev-data.js'), history: optScript('price-history.js')};
}
/** Every sealed product with a page: those of the recent sets the app follows (pack-ev-data.js) and of the sets not out
 *  yet. A product keeps its address when its set comes out. */
function sealedProducts({index, pack}, soon) {
  const listed = new Map(index.sets.map(s => [s.id, s])), out = [];
  for (const g of pack.sets || []) { const set = listed.get(g.groupId); if (set) for (const [id, name, type, usd] of g.sealed || []) out.push({id, name, type, usd, set, soon: false}); }
  for (const r of soon) for (const p of r.products) { const type = sealedType(p.name); if (type) out.push({id: p.productId, name: p.name, type, usd: p.marketUsd, set: r, soon: true}); }
  return out;
}
/** Prepared once per build: addresses, names, series lists and the rate. */
export function context(data) {
  const {index, calendar, official, pack} = data, fx = pack?.fx?.usdToCad;
  if (!isNum(fx) || fx <= 0) throw new Error('set pages: no USD to CAD rate');
  if (!Array.isArray(index?.sets) || !Number.isFinite(Date.parse(index.asOf))) throw new Error('set pages: no set list');
  const have = new Set(index.sets.map(s => s.id)), names = new Set(index.sets.map(s => slugify(s.name))), today = index.asOf.slice(0, 10);
  // Sets that are not out yet: a real set (not TCGplayer's "Miscellaneous" group) with sealed products, not already listed.
  const soon = Calendar.releases(calendar, official, today).filter(r => r.products.length && !/^miscellaneous/i.test(r.set) && !have.has(r.products[0].setId) && !names.has(slugify(r.set)))
    .map(r => ({...r, id: r.products[0].setId, name: r.set}));
  const slugs = slugMap([...index.sets, ...soon]);
  const series = new Map(); for (const s of index.sets) { if (!series.has(s.series)) series.set(s.series, []); series.get(s.series).push(s); }
  for (const l of series.values()) l.sort((a, b) => b.released.localeCompare(a.released) || a.name.localeCompare(b.name));
  const order = [...series.keys()].sort((a, b) => (a === 'other') - (b === 'other') || series.get(b)[0].released.localeCompare(series.get(a)[0].released));
  // A trend only counts when the price history reaches the day the prices were read.
  const current = h => { const last = h?.dates?.[h.dates.length - 1]; return last && Math.abs(Date.parse(last) - Date.parse(index.asOf)) < 4 * DAY ? h : null; };
  const history = current(data.history), values = current(data.values);
  const products = sealedProducts(data, soon), productSlugs = slugMap(products);
  return {...data, fx, fxDate: pack.fx.date, soon, slugs, series, order, history, values, products, productSlugs};
}
const nameOf = (ctx, s, lang) => { const en = displayName(s.name), fr = lang === 'fr' ? ctx.namesFr[s.id] : null; return fr && fr !== en ? `${fr} (${en})` : en; };
/** A card's name as shown: [name, its English name when the page shows the French one, else '']. */
const cardOf = (ctx, id, english, lang) => { const en = cardName(english), fr = lang === 'fr' ? ctx.cardsFr?.[id] : null; return fr && fr !== en ? [fr, en] : [en, '']; };
const seriesOf = (id, name, lang) => lang === 'fr' ? SERIES_FR[id] || name : name;
const rate = (ctx, lang) => ctx.fx.toLocaleString(T[lang].locale, {minimumFractionDigits: 4, maximumFractionDigits: 4});

function trendCell(ctx, key, range, lang) {
  const c = ctx.history && Chart.trend(ctx.history, key)[range]; if (!c) return '';
  return `<span class="tr ${c.dir}">${pct(c.rel, lang)}</span>`;
}
const topPrint = row => Object.entries(row?.[4] || {}).sort((a, b) => b[1] - a[1])[0];
const setLink = (ctx, s, lang) => `<a href="${urlPath(lang, ctx.slugs.get(s.id))}">${esc(nameOf(ctx, s, lang))}</a>`;

/** The value of a whole set over time in CA$: {pts, d7, d30}. The history is an index (tools/set-value-history.mjs), brought to
 *  today's total, so a card that gains or loses its price makes no jump. */
function setValue(ctx, s) {
  const key = String(s.id), pts = ctx.values && s.setValueUsd > 0 ? Chart.points(ctx.values, key, 365) : []; if (!pts.length) return {pts: []};
  const k = s.setValueUsd * ctx.fx / pts.at(-1).cad;
  return {pts: pts.map(p => ({...p, cad: p.cad * k})), ...Chart.trend(ctx.values, key)};
}
/** The sealed products of a set as small links, without the ones in `skip`. */
function otherProducts(ctx, setId, skip, lang) {
  const list = ctx.products.filter(p => p.set.id === setId && !skip.has(p.id));
  return list.length ? `<ul class="chips">${list.map(p => `<li><a href="${productPath(lang, ctx.productSlugs.get(p.id))}">${esc(productName(ctx, p, lang)[0])}</a></li>`).join('')}</ul>` : '';
}
/** A set's name as printed on its boxes ("Scarlet & Violet" for "Scarlet & Violet Base Set"). */
const boxName = s => s.name.replace(/(?<=.) Base Set$/, '');
/** A product's name as shown: [name, its English name when the page shows a French one, else '']. The plain products of a
 *  set ("Delta Reign Booster Box") are named by kind and set in French; any other keeps the name on its box. */
function productName(ctx, p, lang) {
  const en = displayName(p.name), set = displayName(boxName(p.set)), rest = en.startsWith(set + ' ') ? en.slice(set.length + 1).replace(/ \(Exclusive\)$/, '') : '';
  const kind = lang === 'fr' && {'Booster Pack': 'pack', 'Booster Bundle': 'bundle', 'Elite Trainer Box': 'etb', 'Pokémon Center Elite Trainer Box': 'etb-pc', 'Booster Box': 'box'}[rest];
  return kind ? [`${T.fr.sealed[kind]} ${ctx.namesFr[p.set.id] || set}`, en] : [en, ''];
}
/** A price graph as a plain picture, no script: up to a year of market prices in CA$. '' with fewer than 8 days on file. */
function graph(pts, lang) {
  if (pts.length < 8) return '';
  const t = T[lang], w = 640, h = 220, R = 12, top = 12, B = 26, vals = pts.map(p => p.cad); let lo = Math.min(...vals), hi = Math.max(...vals);
  if (lo === hi) { lo *= .95; hi *= 1.05; } const pad = (hi - lo) * .08; lo = Math.max(0, lo - pad); hi += pad;
  const marks = [lo + (hi - lo) * .1, (lo + hi) / 2, hi - (hi - lo) * .1], labels = marks.map(v => Chart.axisMoney(v, lang, hi - lo < 4)), L = Math.max(56, ...labels.map(s => s.length * 7 + 10));
  const first = pts[0], last = pts.at(-1), x = v => (L + (v - first.t) / (last.t - first.t) * (w - L - R)).toFixed(1), y = v => (top + (1 - (v - lo) / (hi - lo)) * (h - top - B)).toFixed(1);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + x(p.t) + ' ' + y(p.cad)).join(' ');
  return `<svg class="g-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(t.graphAlt(day(first.date, lang), money(first.cad, lang), day(last.date, lang), money(last.cad, lang)))}">${marks.map((v, i) => `<line class="g-grid" x1="${L}" x2="${w - R}" y1="${y(v)}" y2="${y(v)}"/><text class="g-lab" x="${L - 6}" y="${(Number(y(v)) + 4).toFixed(1)}" text-anchor="end">${esc(labels[i])}</text>`).join('')}<path class="g-area" d="${line} L${x(last.t)} ${h - B} L${x(first.t)} ${h - B} Z"/><path class="g-line" d="${line}"/><circle class="g-last" cx="${x(last.t)}" cy="${y(last.cad)}" r="4"/><text class="g-lab" x="${L}" y="${h - 6}">${esc(day(first.date, lang))}</text><text class="g-lab" x="${w - R}" y="${h - 6}" text-anchor="end">${esc(day(last.date, lang))}</text></svg>`;
}
/** One sealed product's page: price, trend, a year of prices, the other products of its set. */
export function productPage(ctx, p, lang) {
  const t = T[lang], M = usd => money(usd * ctx.fx, lang), [name, en] = productName(ctx, p, lang), setName = nameOf(ctx, p.set, lang), key = String(p.id), hasPrice = isNum(p.usd) && p.usd > 0;
  const asOf = p.soon ? ctx.calendar.asOf : ctx.pack.generated || ctx.index.asOf, read = day(asOf, lang), released = day(p.soon ? p.set.date : p.set.released, lang);
  const packs = /\+|&| and |Costco|Set of/i.test(p.name.replace(boxName(p.set), '')) || !['box', 'bundle', 'blister3'].includes(p.type) ? 0 : PACKS[p.type];
  const pts = ctx.history ? Chart.points(ctx.history, key, 365) : [], tr = ctx.history ? Chart.trend(ctx.history, key) : {}, cads = pts.map(x => x.cad), svg = graph(pts, lang), since = pts.length ? t.since(day(pts[0].date, lang)) : '';
  const lead = [p.soon ? t.pLeadSoon(name, setName, released) : t.pLead(name, setName, released), hasPrice ? (p.soon ? t.pPresale : t.pValue)(M(p.usd)) : t.pNone, ...(hasPrice && packs ? [t.perPack(M(p.usd / packs), packs)] : [])].join(' ');
  const body = `<article><p class="kicker">${esc(t.kind[p.type] || t.kind.other)} · ${esc(p.soon ? t.soon : displayName(p.set.name))}</p><h1>${esc(t.pTitle(name))}</h1>
<div class="product"><img src="${picture(p.id)}" width="200" height="200" alt="${esc(name)}"><div><p class="lead">${esc(lead)}</p>${en ? `<p class="note" lang="en">${esc(en)}</p>` : ''}<p class="asof">${t.asOf(`<time datetime="${asOf}">${read}</time>`)}</p></div></div>
<dl class="stats">${stat(p.soon ? t.presale : t.market, hasPrice ? M(p.usd) : '—')}${['d7', 'd30'].map(k => tr[k] ? stat(t[k], `<span class="tr ${tr[k].dir}">${pct(tr[k].rel, lang)}</span>`) : '').join('')}${svg ? stat(t.low, money(Math.min(...cads), lang), since) + stat(t.high, money(Math.max(...cads), lang), since) : ''}</dl>
${svg ? `<section><h2>${t.graph}</h2>${svg}</section>` : ''}
${p.soon ? cta(t, t.ctaSoon, t.ctaSoonText, t.ctaSoonBtn, `${t.app}#/drops/calendar`) : cta(t, t.pCta, t.pCtaText, t.pCtaBtn, `${t.app}#/product/sealed%3A${p.id}`)}
<section><h2>${esc(t.others(displayName(p.set.name)))}</h2>${otherProducts(ctx, p.set.id, new Set([p.id]), lang)}<p><a href="${urlPath(lang, ctx.slugs.get(p.set.id))}">${esc(t.setLink(setName))}</a></p></section>
<p class="note">${t.pSource(rate(ctx, lang), day(ctx.fxDate, lang))}</p></article>`;
  const at = l => productPath(l, ctx.productSlugs.get(p.id));
  return shell({lang, at, title: t.pTitle(name), desc: t.pDesc(name, hasPrice ? M(p.usd) : '', tr.d30 ? pct(tr.d30.rel, lang) : '', read), body, noindex: !hasPrice,
    crumbs: [['Cardstead', t.home], [t.sets, urlPath(lang)], [setName, urlPath(lang, ctx.slugs.get(p.set.id))], [name, at(lang)]]});
}
/** One set's page. `cards` are the rows of data/sets/<id>.json. */
export function setPage(ctx, s, cards, lang) {
  const t = T[lang], M = usd => money(usd * ctx.fx, lang), name = nameOf(ctx, s, lang), series = seriesOf(s.series, s.seriesName, lang), isOther = s.series === 'other';
  const read = day(ctx.index.asOf, lang), future = s.released > ctx.index.asOf.slice(0, 10), released = trustedDate(s, ctx.index.asOf) ? day(s.released, lang) : '';
  const rows = new Map(cards.map(c => [c[0], c])), top = s.chase?.[0], topName = top ? cardOf(ctx, top[0], top[1], lang)[0] : '', topText = top ? `${topName} (${shortNumber(top[2])}), ${M(top[4])}` : '', unpriced = s.cards - s.priced;
  const intro = [isOther ? t.introOther(name, released) : future ? t.introSoon(name, series, released) : t.intro(name, series, released), t.count(s.cards),
    ...(s.setValueUsd > 0 ? [t.value(M(s.setValueUsd)), ...(unpriced > 0 ? [t.missing(unpriced)] : [])] : [])].join(' ');
  const worth = setValue(ctx, s), worthGraph = graph(worth.pts, lang), moves = ['d7', 'd30'].map(k => worth[k] ? stat(`${t.setValue}, ${t[k]}`, `<span class="tr ${worth[k].dir}">${pct(worth[k].rel, lang)}</span>`) : '').join('');
  const chase = (s.chase || []).map(c => { const [shown, en] = cardOf(ctx, c[0], c[1], lang), p = topPrint(rows.get(c[0])), tr = p ? trendCell(ctx, c[0] + '|' + p[0], 'd30', lang) : '';
    return `<li><img src="${picture(c[0])}" width="200" height="279" loading="lazy" decoding="async" alt="${esc(shown)}"><strong>${esc(shown)}</strong>${en ? `<span lang="en">${esc(en)}</span>` : ''}<span>${esc(shortNumber(c[2]))}${rarity(c[3], lang) ? ' · ' + esc(rarity(c[3], lang)) : ''}</span><b>${M(c[4])}</b>${tr ? `<span>${t.d30} ${tr}</span>` : ''}</li>`; }).join('');
  const kinds = ['box', 'etb', 'etb-pc', 'bundle', 'pack'].filter(k => s.sealed?.[k]);
  const sealedRows = kinds.map(k => { const [id, usd] = s.sealed[k]; return {k, id, usd, d7: trendCell(ctx, String(id), 'd7', lang), d30: trendCell(ctx, String(id), 'd30', lang)}; }), trends = sealedRows.some(r => r.d7 || r.d30);
  const sealed = sealedRows.length ? `<section><h2>${t.sealedTitle}</h2><div class="scroll"><table><thead><tr><th scope="col">${t.product}</th><th scope="col" class="n">${t.price}</th>${trends ? `<th scope="col" class="n">${t.d7}</th><th scope="col" class="n">${t.d30}</th>` : ''}</tr></thead><tbody>${sealedRows.map(r =>
    `<tr><th scope="row">${ctx.productSlugs.has(r.id) ? `<a href="${productPath(lang, ctx.productSlugs.get(r.id))}">${t.sealed[r.k]}</a>` : t.sealed[r.k]}</th><td class="n">${M(r.usd)}</td>${trends ? `<td class="n">${r.d7 || '—'}</td><td class="n">${r.d30 || '—'}</td>` : ''}</tr>`).join('')}</tbody></table></div>${trends ? `<p class="note">${t.trendNote}</p>` : ''}${otherProducts(ctx, s.id, new Set(sealedRows.map(r => r.id)), lang)}</section>` : '';
  const list = cards.map(c => { const [shown, en] = cardOf(ctx, c[0], c[1], lang), rar = rarity(c[3], lang), prints = Object.entries(c[4] || {}).sort((a, b) => a[1] - b[1]), asks = prints.length ? [] : Object.entries(c[5] || {}).sort((a, b) => a[1] - b[1]);
    const line = ([p, v], note = '') => `<span>${prints.length + asks.length > 1 || p !== 'Normal' ? `<i>${esc(t.printing[p] || p)}</i> ` : ''}${M(v)}${note}</span>`;
    return `<tr><td>${esc(shortNumber(c[2]))}</td><th scope="row">${esc(shown)}${en ? `<small lang="en">${esc(en)}</small>` : ''}${rar ? `<small>${esc(rar)}</small>` : ''}</th><td class="n">${prints.length ? prints.map(p => line(p)).join('') : asks.length ? line(asks[0], ` <i>(${t.asking})</i>`) : `<i>${t.noSale}</i>`}</td></tr>`; }).join('\n');
  const mates = ctx.series.get(s.series).filter(x => x.id !== s.id), at = ctx.series.get(s.series).findIndex(x => x.id === s.id), near = isOther ? mates.slice(Math.max(0, at - 6), Math.max(0, at - 6) + 12) : mates;
  const more = near.length ? `<section><h2>${isOther ? t.moreOther : esc(t.more(series))}</h2><ul class="chips">${near.map(x => `<li>${setLink(ctx, x, lang)}</li>`).join('')}</ul><p><a href="${urlPath(lang)}">${t.all}</a></p></section>` : '';
  const logo = /^https:\/\/assets\.tcgdex\.net\/[^"<>\s]+$/.test(s.logo || '') ? `<img class="logo" src="${s.logo}" alt="" height="70">` : '';
  const body = `<article>${logo}<p class="kicker">${isOther ? esc(t.kickerOther) : esc(t.kicker(series))}${s.code ? ' · ' + esc(s.code) : ''}</p><h1>${esc(t.title(name))}</h1>
<p class="lead">${esc(intro)}</p><p class="asof">${t.asOf(`<time datetime="${ctx.index.asOf}">${read}</time>`)}</p>
<dl class="stats">${stat(t.cards, s.cards)}${s.setValueUsd > 0 ? stat(t.setValue, M(s.setValueUsd)) : ''}${moves}${top ? stat(t.topCard, M(top[4]), esc(topName)) : ''}${released ? stat(future ? t.releases : t.released, released) : ''}</dl>
${chase ? `<section><h2>${t.chase}</h2><ul class="chase">${chase}</ul></section>` : ''}
${sealed}
${worthGraph ? `<section><h2>${t.setGraph}</h2>${worthGraph}<p class="note">${t.setGraphNote}</p></section>` : ''}
${cta(t, t.cta, t.ctaText, t.ctaBtn, `${t.app}#/sets/${s.id}`)}
<section id="cards"><h2>${t.list}</h2><table class="cards"><thead><tr><th scope="col">${t.no}</th><th scope="col">${t.card}</th><th scope="col" class="n">${t.price}</th></tr></thead><tbody>
${list}
</tbody></table></section>
<p class="note">${t.source(rate(ctx, lang), day(ctx.fxDate, lang))}${t.cardNames ? ' ' + t.cardNames : ''}</p>
${more}</article>`;
  return shell({lang, at: l => urlPath(l, ctx.slugs.get(s.id)), title: t.title(name), desc: t.desc(name, s.cards, topText, read), body, noindex: !s.priced,
    crumbs: [['Cardstead', t.home], [t.sets, urlPath(lang)], [name, urlPath(lang, ctx.slugs.get(s.id))]]});
}
const rarity = (r, lang) => !r || r === 'None' || r === 'Unconfirmed' ? '' : lang === 'fr' ? RARITY_FR[r] || r : r;

/** The page of a set that is not out yet: its release date, sealed products and presale prices. */
export function soonPage(ctx, r, lang) {
  const t = T[lang], M = usd => money(usd * ctx.fx, lang), name = nameOf(ctx, r, lang), o = r.official, date = day(r.date, lang), read = day(ctx.calendar.asOf, lang);
  const products = r.products.map(p => `<tr><th scope="row">${ctx.productSlugs.has(p.productId) ? `<a href="${productPath(lang, ctx.productSlugs.get(p.productId))}">${esc(displayName(p.name))}</a>` : esc(displayName(p.name))}${lang === 'fr' && t.kind[p.kind] ? `<small>${t.kind[p.kind]}</small>` : ''}</th><td class="n">${isNum(p.marketUsd) && p.marketUsd > 0 ? M(p.marketUsd) : `<i>${t.noPresale}</i>`}</td></tr>`).join('');
  const seriesName = o?.series || '', seriesId = seriesName.toLowerCase().replace(/&/g, '').replace(/\s+/g, '-');
  const notes = [o ? (lang === 'fr' && o.noteFr || o.note || '') : t.estimate, o?.prerelease ? t.prerelease(day(o.prerelease, lang)) : ''].filter(Boolean).map(esc).join(' ');
  const links = (o?.sources || []).filter(x => /^https:\/\//.test(x.url)).map(x => `<a href="${esc(x.url)}" rel="noopener">${esc(x.name)}</a>`).join(' · ');
  const body = `<article><p class="kicker">${t.soon}${seriesName ? ' · ' + esc(t.kicker(seriesOf(seriesId, seriesName, lang))) : ''}</p><h1>${esc(t.soonTitle(name))}</h1>
<p class="lead">${esc(t.soonDesc(name, date, r.products.length))} ${t.soonCards}</p><p class="asof">${t.asOf(`<time datetime="${ctx.calendar.asOf}">${read}</time>`)}</p>
<dl class="stats">${stat(t.releases, date)}</dl><p class="note">${notes}${links ? ` ${t.sources} ${links}` : ''}</p>
<section><h2>${t.soonList}</h2><table><thead><tr><th scope="col">${t.product}</th><th scope="col" class="n">${t.presale}</th></tr></thead><tbody>${products}</tbody></table></section>
${cta(t, t.ctaSoon, t.ctaSoonText, t.ctaSoonBtn, `${t.app}#/drops/calendar`)}
<p class="note">${t.soonSource(rate(ctx, lang), day(ctx.fxDate, lang))}</p><p><a href="${urlPath(lang)}">${t.all}</a></p></article>`;
  return shell({lang, at: l => urlPath(l, ctx.slugs.get(r.id)), title: t.soonTitle(name), desc: t.soonDesc(name, date, r.products.length), body,
    crumbs: [['Cardstead', t.home], [t.sets, urlPath(lang)], [name, urlPath(lang, ctx.slugs.get(r.id))]]});
}
/** "30 days +2%" for the list of sets, '' without a trend. */
const month = (ctx, s, lang) => { const m = setValue(ctx, s).d30; return m ? `${T[lang].d30} ${pct(m.rel, lang)}` : ''; };
/** /sets/: every set by series, so each page is one click from here. */
export function hubPage(ctx, lang) {
  const t = T[lang], M = usd => money(usd * ctx.fx, lang), n = ctx.index.sets.length + ctx.soon.length, read = day(ctx.index.asOf, lang);
  const group = (id, title, items) => `<section id="${id}"><h2>${esc(title)}</h2><ul class="sets">${items}</ul></section>`;
  const body = `<article><h1>${t.hubH1}</h1><p class="lead">${t.hubIntro(n)}</p><p class="asof">${t.asOf(`<time datetime="${ctx.index.asOf}">${read}</time>`)}</p>
${ctx.soon.length ? group('soon', t.soon, ctx.soon.map(r => `<li>${setLink(ctx, r, lang)}<span>${day(r.date, lang)}</span></li>`).join('')) : ''}
${ctx.order.map(id => { const list = ctx.series.get(id); return group(id, seriesOf(id, list[0].seriesName, lang), list.map(s =>
    `<li>${setLink(ctx, s, lang)}<span>${[trustedDate(s, ctx.index.asOf) ? s.released.slice(0, 4) : '', t.nCards(s.cards), s.setValueUsd > 0 ? t.setAt(M(s.setValueUsd)) : '', month(ctx, s, lang)].filter(Boolean).join(' · ')}</span></li>`).join('')); }).join('\n')}
<p class="note">${t.source(rate(ctx, lang), day(ctx.fxDate, lang))}</p></article>`;
  return shell({lang, at: urlPath, title: t.hubTitle, desc: t.hubDesc(n, read), body, crumbs: [['Cardstead', t.home], [t.sets, urlPath(lang)]]});
}
/** The hand-kept sitemap plus one entry per page and language; `pages` are functions giving an address in a language. Pure. */
export function sitemap(base, pages, lastmod) {
  const alt = at => LANGS.map(l => [l, l]).concat([['x-default', 'en']]).map(([h, l]) => `<xhtml:link rel="alternate" hreflang="${h}" href="${SITE + at(l)}"/>`).join('');
  const urls = pages.flatMap(at => LANGS.map(l => `  <url><loc>${SITE + at(l)}</loc><lastmod>${lastmod}</lastmod>${alt(at)}</url>`));
  if (!base.includes('</urlset>')) throw new Error('sitemap.xml has no </urlset>');
  return base.replace('</urlset>', urls.join('\n') + '\n</urlset>');
}
/** Writes every page and the sitemap into `out`. A set whose file is missing or broken is skipped (and left out of the
 *  sitemap) so one bad file never stops the others. Returns {pages, skipped}. */
export function writeSetPages(out, data = readData()) {
  const ctx = context(data), put = (at, html) => { const dir = path.join(out, at); mkdirSync(dir, {recursive: true}); writeFileSync(path.join(dir, 'index.html'), html); };
  const listed = [urlPath], skipped = []; let pages = 0;
  const one = (s, make, index = true, at = l => urlPath(l, ctx.slugs.get(s.id))) => {
    try { const html = LANGS.map(make); LANGS.forEach((l, i) => put(at(l), html[i])); pages += html.length; if (index) listed.push(at); return true; }
    catch (e) { skipped.push(`${s.name}: ${e.message}`); return false; }
  };
  const ok = new Set();
  for (const s of ctx.index.sets) { const made = one(s, l => setPage(ctx, s, data.setFile(s.id).cards, l), s.priced > 0); if (made) ok.add(s.id); }
  for (const r of ctx.soon) if (one(r, l => soonPage(ctx, r, l))) ok.add(r.id);
  for (const p of ctx.products) if (ok.has(p.set.id)) one(p, l => productPage(ctx, p, l), p.usd > 0, l => productPath(l, ctx.productSlugs.get(p.id)));
  // The list of sets links only to pages that exist.
  const hub = {...ctx, index: {...ctx.index, sets: ctx.index.sets.filter(s => ok.has(s.id))}, soon: ctx.soon.filter(r => ok.has(r.id)), series: new Map([...ctx.series].map(([k, l]) => [k, l.filter(s => ok.has(s.id))]))};
  hub.order = ctx.order.filter(k => hub.series.get(k).length);
  LANGS.forEach(l => put(urlPath(l), hubPage(hub, l))); pages += LANGS.length;
  const base = path.join(out, 'sitemap.xml'), from = existsSync(base) ? base : path.join(ROOT, 'sitemap.xml');
  writeFileSync(base, sitemap(readFileSync(from, 'utf8'), listed, ctx.index.asOf.slice(0, 10)));
  return {pages, skipped};
}
