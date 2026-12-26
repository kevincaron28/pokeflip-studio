# Set pages for search engines

In the app, sets sit behind `#/sets/…` addresses, which search engines read as the home page. So the website also has one
plain page per card set, readable without running the app:

| Address | What |
|---|---|
| `/sets/`, `/fr/sets/` | Every set by series |
| `/sets/delta-reign/`, `/fr/sets/delta-reign/` | One set: every card with its price, the most valuable cards, sealed products, 7 and 30 day trends |
| `/products/delta-reign-booster-box/`, `/fr/products/…` | One sealed product of a recent set or of a set that is not out yet: price, 7 and 30 day trend, price per pack, a graph of up to a year, the other products of the set |
| `/sets/flowing-fists/` | A set that is not out yet: release date, products, presale prices. The same address becomes the full page at release |

## How they are made
- `tools/build-set-pages.mjs` writes them into `dist/` during the Cloudflare build (`tools/build-pages.mjs`). They are not in
  the repository, and neither is the longer `sitemap.xml`: the one in the repository is its hand-kept start.
- If they fail to build, the app still deploys, without them. The build log says `N set pages written` or why not.
- No request is made while building. They read the same files as the app: `data/sets/`, `price-history.js`,
  `pack-ev-data.js` (Bank of Canada rate), `data/release-calendar.json`, `data/official-releases.json`.
- The Android app and the old Vercel address do not have them. The links in the app's footer go to cardstead.kcaron.top.

## Fresh prices
The daily refresh (`refresh-prices.yml`) pushes new prices to `main`, which deploys, which rebuilds every page. Each page says
the day its prices were read and never "today", so a missed refresh shows as an older date. A trend is left out when the price
history does not reach that day.

The value of a whole set is kept day by day in `data/sets/value-history.json` (`tools/set-value-history.mjs`), as an index that
compares only the cards priced on both days. If days are missing from it, `node tools/set-value-history.mjs --from-git`
rebuilds it from the daily commits (needs a full clone).

## Rules kept
- Prices are TCGplayer market prices of English cards in CA$, and the page says so. An asking price is marked as one.
- No script, no ads, no offer markup (Cardstead sells nothing). A short Content-Security-Policy comes from `_headers`, so the
  pages stay static and use no Function request.
- A set or product with no price at all has a page but is kept out of search (`noindex`, not in the site map).
- A price per pack only for a plain booster box (36), booster bundle (6) or 3-pack blister, the counts in `alert-value.js`.
- In French, the plain products of a set are named by kind and set (Boîte de boosters Règne Delta), with the English name
  under it. Any other product keeps the name on its box.
- TCGplayer gives undated promo groups yesterday's date, so a promo group's date shows only once it is 60 days old.

## Good to know
- Sealed products come from `pack-ev-data.js` (the sets the app follows, Sword & Shield on) and `data/release-calendar.json`
  (sets not out yet). A product keeps its address when its set comes out. About 2,000 pages in all; Cloudflare Pages takes 20,000 files.
- The Share button on a set or a sealed product in the app sends its page, in the language shown (`sets.js` holds the names and addresses, for
  the app and for these pages).
- An address comes from the set's TCGplayer name. If TCGplayer renames a set, its address changes and the old one is a 404.
- French set names come from TCGdex (`data/sets/names-fr.json`, written by the daily refresh). Until that file exists, or for a
  set it does not cover, the French page uses the English name. The address stays the same in both languages.
- French card names come from TCGdex's open card database (`data/sets/cards-fr.json`, written by the daily refresh with
  `tools/build-card-names-fr.mjs`), matched by TCGplayer product id, or by set and number, and always with the same English
  name. A card with no sure match keeps its English name: sets never printed in French (Skyridge), some promos, and a few
  energies whose French name is half English in the database. The English name stays under the French one, as the price is for
  the English card.

Look at them locally: `node tools/build-pages.mjs`, then serve `dist/`. Tests: `tests/set-pages.test.cjs`, `tests/set-pages-browser.py`.
