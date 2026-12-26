# Cardstead: project handoff (updated 12 December 2026)

Cardstead is its own project. Until 12 December 2026 its status, open work and owner steps were tracked inside the
Guilded repo (`ROADMAP.md`, `docs/GUILDED_PROJECT_HANDOFF.md`, `docs/AI_HANDOFF.md`). They now live here; Guilded only
links to this file. Start with this file, then `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md` and
`RELEASE-STATUS.md`.

No secret value is in this file. Secrets are named with where they live, never what they are.

## 1. What Cardstead is

Price checks, a light card list and retail drop alerts for Pokémon TCG collectors in Canada, in English and French.
Web app plus an Android app (Play package `top.kcaron.cardstudio`). The repo is still called `pokeflip-studio`
(Cardstead was PokéFlip Studio).

## 2. Where things are

| What | Where |
|---|---|
| Code | GitHub `kevincaron28/pokeflip-studio`; local clone `C:\Users\Kev\Desktop\Cardstead\pokeflip-studio` |
| Web app | https://cardstead.kcaron.top (Cloudflare Pages project `cardstead`, built from `main`); old https://pokeflip-studio.vercel.app kept during the move |
| Backend | Supabase (Canada Central): auth, cloud saves, functions, crons |
| Shop checker | GitHub Actions `.github/workflows/shop-checker.yml`, every 10 minutes, 3 passes, always runs the newest `checker-v*` tag (now `checker-v1.1.0`, Shopify shops + Best Buy Canada). GitHub's own cron is unreliable, so the Supabase cron `shop-checker-dispatch` (*/10) calls `public.dispatch_shop_checker()`, which dispatches the workflow with Vault secret `github_dispatch_token`. Repo secret `CHECKER_KEY`. The PC task "Cardstead shop checker" stopped 3 Dec (429s); keep the Supabase cron `shop-checker-tick` paused (never delete). Releasing checker code = merge, then make a new `checker-vX.Y.Z` tag (cloud sessions can't create tags: GitHub new-release page). |
| Play upload key | `C:\Users\Kev\Desktop\Cardstead\signing` (never copy or print) |
| Play listing and builds | `C:\Users\Kev\Desktop\Cardstead\play-listing` |
| Brand art and logos (old worktrees, merged as #43 and the logos PR) | `C:\Users\Kev\Desktop\Cardstead\art\brand-art`, `...\art\logos` |
| Discord | Cardstead Drops server (`docs/DISCORD-DROPS.md`) |

`main` on pokeflip-studio blocks only force-push and deletion, because the daily price refresh pushes to `main`.

### Shared with Kevin's other projects (Guilded, Goblin Ledger, kcaron.top)

These accounts serve several apps. Changes to them can affect the others, so check before touching them.

- **kcaron.top domain (Cloudflare):** `cardstead.kcaron.top`; `mail.kcaron.top` is the planned Resend sending subdomain.
- **Google Play merchant account:** `remove_ads` is a one-time CA$3.99 product in Cardstead and Goblin Ledger (English
  and French names). Kevin owes a payout bank method and the 15% service fee enrollment (one step for all apps).
- **Supporter removes ads:** Ko-fi supporters (webhook on the Guilded bot) and the Play purchase; Cardstead side is #104.
- **AdMob:** one account, banner only, ids public. Link Cardstead in AdMob after it is public on Play.
- **Firebase:** the Guilded phone app's Firebase project can host Cardstead's Android push, or a separate project
  (`docs/DROPS-PUSH.md`).
- **Guilded-DB Oracle VM:** an older checker setup targeted it (`docs/SHOP-CHECKER-VM.md`); not used.

## 3. Current state (12 December 2026)

- **Play:** production access granted 10 Dec. 4.9.0 then 4.9.1 published; 4.9.2 (40902) sent 11 Dec. **4.10.0 (41000, card details + ⋯ menu,
  PR 117) sent to production review 13 Dec**, full rollout, managed publishing off (goes live by itself). R8 is on in main (#109), first in the next build.
  Play app id 4973209881069245345. AdMob app linked to the Play listing (banner on Prices, Sets, Packs, Drops,
  Calendar, eBay deals, Watchlist, Help, #110).
- **Hosting:** Cloudflare Pages `cardstead` is reconnected to GitHub (auto deploy from `main`, build
  `node tools/build-pages.mjs`, output `dist`). Plain variables only through `wrangler.toml [vars]`; secrets
  (`EBAY_CLIENT_ID`/`EBAY_CLIENT_SECRET`) set in the Pages dashboard by Kevin. Vercel still serves the old address.
- **Affiliate income:** Amazon.ca Associates tag `cardstead-20` live on Vercel and Pages (Kevin did payment/tax info).
  TCGplayer via Impact: site verified, application in review. **eBay Partner Network: approved 12 Dec, campaign
  `5339280109`** (see section 6). `/api/config` already reads `EBAY_CAMPAIGN_ID` (#112).
- **eBay deals:** live on both hosts (`/api/ebay-search` configured:true). First visit scans by itself (#112).
- **Drops:** 98 of 99 shops read per hour in the 11 Dec check. **Best Buy Canada** own stock only (seller `bbyca`,
  category 10857174, 210 products followed, 0 refused) since `checker-v1.1.0` (#113). Kevin chose this on 11 Dec
  knowing Best Buy's terms forbid bots; no other big chain is checked (Walmart, EB Games, Pokémon Center, Costco,
  Canadian Tire, Staples, London Drugs: blocked or private APIs; Costco has no Pokémon TCG today).
- **"I saw it in stock"** (#114): Drops page form for members linked to Discord, `app_report_drop` (5 a day), posted to
  `#report-a-drop` by the publisher's minute tick, alert only after a second member confirms.
- **Database:** migrations 001-012 all applied in production (011 device cap and 012 app reports run 11 Dec).
- **Supabase functions:** deployed functions are single esbuild bundles. To redeploy without the CLI: build
  `esbuild supabase/functions/<fn>/index.ts --bundle --format=esm --platform=neutral`, push the bundle to a `claude/`
  branch, fetch it from raw.githubusercontent.com in the dashboard Code tab, set the editor, "Deploy updates". The
  `discord-publisher` bundle was redeployed this way on 11 Dec (main `ad8617d`).

## 4. Rules and decisions

- No proxies or bot-protection evasion. Best Buy Canada's public JSON is the one approved exception (own stock only,
  named User-Agent, slow pace, backs off on 403/429). Big chains otherwise come from member reports.
- The auto-buy extension was declined (24 Nov).
- Never treat asking prices as sales; never imply a scanned condition is a grade (`AGENTS.md`).
- Merges, store builds and releases need Kevin's OK. Never type keys, passwords or codes for him.

## 5. Recipes

- **Android release:** tag `v<x>` on the merge commit; the Android release job builds the signed Play bundle as a run
  artifact (no GitHub release). Signing key in `Desktop\Cardstead\signing`. With secret `PLAY_SERVICE_ACCOUNT_JSON` it also uploads to Play internal testing, never to production;
  update `mobile/play/whatsnew/` first (`docs/play/auto-upload.md`). Cloud sessions can't push tags: publish a release
  for the tag on GitHub's new-release page.
- **Pages commands** (`wrangler pages ...`) run only from the repo folder `Desktop\Cardstead\pokeflip-studio`.
- **Checker status:** the shop-checker workflow runs in GitHub Actions; each run logs `Running checker-vX.Y.Z` and a
  `bestbuy {...}` line per pass (`followed`, `read`, `events`, `refused`, `failed`).
- **Checks:** `npm run check`, `python tests/browser_embedded.py`.

## 6. Open work

- **eBay Partner Network:** approved 12 Dec. Campaign "Cardstead" id `5339280109` (the "default" campaign 5339279003 is
  unused) set as `EBAY_CAMPAIGN_ID` in `wrangler.toml` and on Vercel (production + preview). Check `/api/config` shows
  `ebayAffiliate: true`. EPN pays in USD and needs a W-8 tax form in the EPN dashboard before any payout (Kevin).
- TCGplayer affiliate links once Impact approves.
- Android push (Firebase).
- Retailer back-in-stock email parsing (needs the drops@ mailbox).

## 7. Owner-only steps still owed

- EPN W-8 tax form in the EPN dashboard (needed before eBay pays out).
- Resend sign-up, then mail.kcaron.top DNS; Kevin pastes the key in Supabase SMTP (`docs/AUTH-EMAIL-SMTP.md`).
- `CARDSTEAD_URL` in the Supabase function secrets.
- Supabase Authentication Site URL set to https://cardstead.kcaron.top.
- Play Console privacy and data-deletion URLs.
- The drops@ mailbox.
