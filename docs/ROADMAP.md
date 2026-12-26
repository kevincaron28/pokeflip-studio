# Cardstead — release backlog (2026-11-21)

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
- [ ] 4.13.0, mid-February 2027. Its pull requests are merged and on the website since 2026-12-26. The app gets the trade check, graded prices, set trends and the new Share links with 4.13.0: a private test on Google Play first (Kevin, 2026-12-26), the release to everyone on his yes after the phone check (`docs/play/phone-check-4.13.0.md`). (The French card names and the sealed product pages are website pages, not in the app.)
  - [x] Graded card prices: PSA 10, 9, 8, BGS 9.5 and CGC 10 asking prices from eBay.ca on each card's page, one lookup per tap (`graded.js`). Built. There is no free source of graded sale prices, so they are marked as asking prices.
  - [x] Trade check, under Prices (`trade.js`, `#/trade`): what you give and what you get, with condition or grade, cash and your own prices; says fair within 5%, who comes out ahead, or that it can't tell. Built. Stays on the device.
  - [x] A release reaches returning visitors at once: browsers kept scripts for hours, so someone could see new pages with old menus (found live on 2026-12-26). The service worker now asks the server each time (`sw.js`, `tests/service-worker.test.cjs`).
- [ ] Still unchecked from the health check: whether the custom sign-in email (SMTP) is set up. Tagged builds upload to Play's internal testing by themselves (never to production) only once the `PLAY_SERVICE_ACCOUNT_JSON` secret is set; it was missing on 2026-12-23.

The backlog below is from 2026-11-21 and was not rechecked item by item on 2026-12-23.

## Delivered and verified
- [x] Source committed to GitHub: https://github.com/kevincaron28/pokeflip-studio
- [x] Deployed to Vercel at https://pokeflip-studio.vercel.app (READY on latest published commit).
- [x] Dedicated Canada Central Supabase project; RLS, owner-only SELECT, atomic revision-controlled saves; unprivileged public RPC wrapper around non-exposed internal writer. Supabase security advisor shows zero warnings.
- [x] Browser tested mobile navigation, lot purchase, 100-card bulk intake, cloud autosave conflicts in a mocked environment, and filtering 1,200 separate inventory records.
- [x] TCGdex TCGplayer/Cardmarket reference quotes shown as USD/EUR with source/age warnings, never treated as confirmed CAD sold sales.
- [x] Conservative eBay documented sold-price comparisons; duplicate and unsubstantiated observations do not count toward an estimated price.

## P0: Live acceptance before broad public launch
- [ ] Configure Supabase Authentication Site URL and redirect allowlist for https://pokeflip-studio.vercel.app; verify real magic link or OTP email.
- [ ] Verify the actual Pixel camera, lighting, bottom-symbol focus and French/English card identification from real photos.
- [ ] Run live two-account RLS tests, two-device cloud backup/restore and conflict exercises using authorized test identities (current browser test uses a mock).
- [ ] Enable Vercel GitHub App authorization for automatic push-to-deploy; confirm GitHub Actions checks are visible and green.
- [ ] Real HTTPS assets, PWA install and operational monitoring acceptance checks.

## P1: External integrations requiring source authorization
- [ ] Obtain legal/authorized eBay sold-sales data access or maintain user-supplied Product Research comparables. No scraping protected APIs.
- [ ] Authorized Canadian retailer/alert-provider feeds, recurring server polling, freshness/deduplication, and opt-in push notifications to Android. Do not fabricate live stock.
- [ ] Optional saved scan photos and scalable encrypted backing storage with a documented privacy policy.

## Quality and expansion
- [ ] Benchmark a labeled set of at least 100 real FR/EN cards (exact printing, holo variant, symbol, condition) before advertising automatic accuracy.
- [ ] Accessibility and French-UI localization review; recoverability and 10,000-entry load benchmark.
- [ ] Clear support/incident protocol, backed-up data export and rollback playbook.

Production build readiness is **not** equivalent to completion of all live acceptance gates. See GitHub issues #1–#6.

- [ ] Android (Cardstead): set up custom SMTP so the Supabase magic-link email can carry the 6-digit code; add upload keystore secrets; test on a Pixel (camera, offline OCR, deep link, notifications); host privacy policy and account-deletion page.

- [ ] Background stock alerts: server poller for allow-listed Shopify shops + FCM/Web Push (design in docs/CANADA-STOCK-ALERTS.md); needs owner decisions on hosting, Firebase and privacy policy.

- [ ] Cardstead Drops Discord server: bot built (docs/DISCORD-DROPS.md); owner creates the bot application, pastes the token into Supabase secrets, runs the migration, deploys, runs setup and the cron jobs; launch after the server-side checker catches real drops.

## Set view: card details and set tracking (requested 2026-12-11, built 2026-12-12 in the card-details PR)
- [x] Card detail view in every set: tapping a card tile opens a detail screen with more info (set, number, rarity, printings, larger image) and its price (current reference quotes, price history, source/age warnings). **Conflict:** today a tap checks the card off as owned (`sc.hint` in `ui-i18n.js`: "Tap a card to check it off. Hold (or ⋯) for quantities and printings"). Checking off must move somewhere else (e.g. a checkbox on the tile or a button in the detail view), and the hint text (EN/FR) must change with it.
- [x] Card "⋯" menu actions: add "Add to wishlist/watchlist" and "Add to my set" so set completion progress can be tracked per set. Keep the existing quantities and printings (reverse holo, 1st Edition…) options in the same menu. Reuse the existing Watchlist tab and `set-completion.js` rather than building a parallel tracker.
  - Built: a tap opens the details (bigger picture, set, number, rarity, release date, price of every printing with its confidence, price history where Cardstead keeps one, eBay.ca asking when there is no TCGplayer price). Ticking moved to "Add to my set" in the ⋯ menu and in the details; long press opens the ⋯ menu. Progress uses the existing bar, money figures and My sets chip. Still to check on a Pixel: the larger TCGplayer picture (`_in_1000x1000.jpg`, falls back to the 200 px one).

## Project structure
- [x] Separate Cardstead from the Guilded project (done 2026-12-12): Cardstead's status and owner steps moved out of the Guilded docs into `docs/HANDOFF.md` (#116, Guilded #1644); local folders gathered in `C:\Users\Kev\Desktop\Cardstead\` (`pokeflip-studio`, `signing`, `play-listing`, `art`). The code already had its own repo, so no git history was split.
