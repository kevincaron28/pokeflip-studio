# Cardstead — release backlog (2026-11-21)

## Clean stop (2027-01-01)
Kevin asked for everything to be finished and then closed. 4.13.0 is live, no pull request is open, and these are the only things left:

| Open | Waits for | Next step |
|---|---|---|
| Sign-in emails (Resend, then Supabase) | Kevin, two screens | `docs/AUTH-EMAIL-SMTP.md` |
| eBay's W-8 tax form, Amazon's tax form | Kevin, before they pay out | The eBay Partner Network and Amazon Associates sites |
| One backup and restore on two devices with a real account | Kevin | |
| Which set pages Google picked up | 2027-01-10 to 2027-01-24 | Search Console, Pages |
| Flowing Fists alerts | The set, about 2027-02-06 | Built since 4.12.0; one look on the day |
| The server shop checker's new shop list | A new `checker-v*` tag on main | On main: `git tag checker-v1.1.2 && git push origin checker-v1.1.2` (the last one is 1.1.1) |
| Drop alerts in the Android app | A Firebase project, Kevin | `docs/DROPS-PUSH.md` |

## The gap list of 2026-12-11, checked line by line on 2027-01-01
- [x] eBay deals on a first visit, eBay affiliate links (#112, #119), last checked times (Compare, Drops and shop rows), graded prices (4.13.0), CSV import and export, the Add card button over the text (#112).
- [x] Built, waits for Kevin's yes: an alert when the price of a watched product that is already in stock drops (until now only "back in stock" told you), a card found by the whole number printed on it ("4/102", "Charizard 4/102"), and a Watchlist filter that ignores accents. The number search was tested with sample data, not with the live card database.
- [ ] More shops: 98 and Best Buy are read. Each new one is checked by hand first (`docs/CANADA-STOCK-ALERTS.md`); no list of candidates is waiting.
- [ ] TCGplayer affiliate links: the site is verified at Impact, their answer was still out on 2026-12-12. Kevin looks there.
- Left out on purpose: the big chains other than Best Buy (they block robots or forbid them), rewarded ads for extras (wait for about 100 monthly users), ads over the whole screen and subscriptions.

## Release plan (checked 2026-12-23)
Checked against the repository's releases and merged pull requests on 23 December 2026. The dated plan comes from the 22 December health check (its file is no longer in the project files).

- [x] 4.10.1: the Android app reads today's prices from the website (#124), released 2026-12-22.
- [x] 4.11.0: collection value graph, import from Collectr, TCGplayer and CSV, rating prompt after a good moment (#126), released 2026-12-22, ahead of its mid-January plan.
- [x] 4.12.0, planned by 2027-01-30, live on Google Play since 2026-12-23: alerts ready for the Flowing Fists set (expected about 2027-02-06). Built, merged and tagged on 2026-12-23 (`v4.12.0`, GitHub release with the same name). Its build made the app bundle but skipped the Play upload (no `PLAY_SERVICE_ACCOUNT_JSON` secret in the repository), so the bundle was sent from Play Console.
  - [x] New set countdown: the next set (Flowing Fists) at the top of Drops with its release date, its sealed products and one tap to watch each in your area (#131).
  - [x] Watch presales: a watch for a product that is not out yet alerts once at its first preorder and once at its first stock, from every check Cardstead makes, Cardstead's own shop checks included (#130).
  - [x] Sealed price trend: 7 and 30 day trend on each sealed product, in the Prices list and on its page (#129).
  - [x] Shop checker review: Face to Face Games, Board Game Bliss and Hobby Bee Canada added; ubecard.com (moved) and FrostPeak Collectibles (site down) dropped (#128).
  - [ ] The server shop checker uses the new shop list after a new `checker-v*` tag on main (cloud sessions can't make tags).
- [x] Set pages for search engines, asked for by Kevin on 2026-12-25 (website only, no app release). Live since 2026-12-26 (#134). How it works: `docs/SET-PAGES.md`.
  - [x] One plain page per card set in English and French (`/sets/…`, `/fr/sets/…`), with every card's CA$ price and the day it was read, sealed prices and trends; a page for Flowing Fists before it is out; a list of all sets; all in the site map.
  - [x] The daily price refresh no longer stops when a second old set falls just under 95% priced cards (it stopped on 2026-12-25).
  - [x] New site map sent in Google Search Console on 2026-12-26: Google read it the same minute and found 433 pages.
  - [ ] Look at which pages Google picked up, between 2027-01-10 and 2027-01-24.
  - [x] A page for each sealed product of the recent sets and of Flowing Fists (780 products, English and French): price, trend, price per pack, a year's graph. The Share button on a sealed product sends it.
  - [x] French card names on the French pages, with the English name under each (18,300 of 28,300 cards; the others have the same name in both languages, were never printed in French, or have no sure match).
  - [x] A 7 and 30 day trend and a graph for the value of a whole set, on its web page, and the trend in the app's All sets. Kept day by day since 2026-11-24 (rebuilt from the daily commits); how it is compared: `tools/set-value-history.mjs`.
  - [x] The Share button on a set in the app sends its page address, in the language shown, for a better preview.
- [x] 4.13.0, live for everyone on Google Play since 2026-12-27, ahead of its mid-February plan. Its pull requests are on the website since 2026-12-26. The app got the trade check, graded prices, set trends and the new Share links with it: a private test first, then everyone on Kevin's yes of 2026-12-27. (The French card names and the sealed product pages are website pages, not in the app.)
  - [x] Graded card prices: PSA 10, 9, 8, BGS 9.5 and CGC 10 asking prices from eBay.ca on each card's page, one lookup per tap (`graded.js`). Built. There is no free source of graded sale prices, so they are marked as asking prices.
  - [x] Trade check, under Prices (`trade.js`, `#/trade`): what you give and what you get, with condition or grade, cash and your own prices; says fair within 5%, who comes out ahead, or that it can't tell. Built. Stays on the device.
  - [x] A release reaches returning visitors at once: browsers kept scripts for hours, so someone could see new pages with old menus (found live on 2026-12-26). The service worker now asks the server each time (`sw.js`, `tests/service-worker.test.cjs`).
- [ ] Still unchecked from the health check: whether the custom sign-in email (SMTP) is set up. Tagged builds upload to Play's internal testing by themselves (never to production) only once the `PLAY_SERVICE_ACCOUNT_JSON` secret is set; it was missing on 2026-12-23.

- [x] Big lists (after 4.13.0; website first). `docs/RECOVERY.md` has the limits.
  - [x] Importing thousands of cards: one save for the whole file (5,000 cards took 34 seconds with the page frozen, now about a third of a second), nothing changed when the device has no room, and a line that says how many rows are left over 5,000 (`addCards` in `app.js`, `tests/large-list-browser.py`).
  - [x] The Watchlist filter redraws only the list, from one copy of the cards.
  - [x] Imports tell cards with one number and name apart (Poke Ball Pattern, Prerelease and so on): 99% of the 41,820 card printings in the set data are matched, up from 90%, and none to a wrong card. An unclear row still goes to Not confirmed.

## The November list, checked line by line on 2026-12-27
The list of 2026-11-21 was compared with the code and the merged pull requests.

### Done
- Pushing to `main` deploys (Cloudflare Pages since #41; Vercel stays for the old address). Checks run on every pull request.
- HTTPS files, install as an app and monitoring: the service worker and headers are tested, and a live check runs every hour (`live-smoke.yml`).
- Two accounts never see or change each other's cloud backup, and a device that is behind can't overwrite a newer one: run on a real PostgreSQL in CI (`tests/db/cloud-backup.sql`, 2026-12-27). Reading without an account is tried on the live database every hour (`tests/anon-access-smoke.mjs`).
- Canadian shop feeds, server checks and alerts: the server shop checker (#55, #106), Best Buy (#113), member sightings (#114), public feed (#83), web push (#57, #60).
- French review (#39, #79, #97) with a test that finds missing French; first accessibility fixes (#28, #81).
- Privacy policy and account deletion, in the app and on the web (#24, #77). Signing key for release builds.
- The Cardstead Drops Discord server and its bot (#48, #51, #65, #66, #70).
- Load test with thousands of cards, backup export, and what to do when something breaks (`docs/RECOVERY.md`, 2026-12-27).

### Dropped
- Camera scanner and everything around it (Pixel camera test, saved scan photos, a benchmark of 100 real cards, offline text reading): the scanner was removed on 2026-11-25 (#67).
- eBay sold prices: eBay gives no open access. Cardstead shows eBay asking prices, marked as asking (#68, #139), and TCGplayer sold prices.
- 10,000 cards in one list: a device holds about 7,000. More needs another way of storing them; worth doing when someone gets near it.

### Open, for Kevin
- [ ] Supabase Authentication: Site URL and allowed addresses set to https://cardstead.kcaron.top, then one real sign-in by email. Mail through Resend first: Kevin's yes on 2027-01-01, two screens with the short way in `docs/AUTH-EMAIL-SMTP.md`.
- [ ] One look on a phone with a real account: back up on one device, restore on another.
- [ ] Drop alerts in the Android app: needs a Firebase project (`docs/DROPS-PUSH.md`).
- [ ] The other owner steps are in `docs/HANDOFF.md`, section 7.

### Open, needs nothing from Kevin
- [x] An automatic accessibility check (labels, contrast, headings, button size, keyboard) on every page, in CI: `tests/accessibility-browser.py`, rules in `tests/accessibility-rules.js`.

## Set view: card details and set tracking (requested 2026-12-11, built 2026-12-12 in the card-details PR)
- [x] Card detail view in every set: tapping a card tile opens a detail screen with more info (set, number, rarity, printings, larger image) and its price (current reference quotes, price history, source/age warnings). **Conflict:** today a tap checks the card off as owned (`sc.hint` in `ui-i18n.js`: "Tap a card to check it off. Hold (or ⋯) for quantities and printings"). Checking off must move somewhere else (e.g. a checkbox on the tile or a button in the detail view), and the hint text (EN/FR) must change with it.
- [x] Card "⋯" menu actions: add "Add to wishlist/watchlist" and "Add to my set" so set completion progress can be tracked per set. Keep the existing quantities and printings (reverse holo, 1st Edition…) options in the same menu. Reuse the existing Watchlist tab and `set-completion.js` rather than building a parallel tracker.
  - Built: a tap opens the details (bigger picture, set, number, rarity, release date, price of every printing with its confidence, price history where Cardstead keeps one, eBay.ca asking when there is no TCGplayer price). Ticking moved to "Add to my set" in the ⋯ menu and in the details; long press opens the ⋯ menu. Progress uses the existing bar, money figures and My sets chip. Still to check on a Pixel: the larger TCGplayer picture (`_in_1000x1000.jpg`, falls back to the 200 px one).

## Project structure
- [x] Separate Cardstead from the Guilded project (done 2026-12-12): Cardstead's status and owner steps moved out of the Guilded docs into `docs/HANDOFF.md` (#116, Guilded #1644); local folders gathered in `C:\Users\Kev\Desktop\Cardstead\` (`pokeflip-studio`, `signing`, `play-listing`, `art`). The code already had its own repo, so no git history was split.
