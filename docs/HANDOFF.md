# Cardstead: project handoff (12 December 2026)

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
| Shop checker | Kevin's PC: Task Scheduler "Cardstead shop checker", every 2 minutes, runs from `%LOCALAPPDATA%\Cardstead\checker` (not from the repo folder). Shopify blocks cloud IPs, so it stays on the PC. Keep the Supabase cron `shop-checker-tick` paused. |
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
- **Guilded-DB Oracle VM:** an older checker setup targeted it (`docs/SHOP-CHECKER-VM.md`); the live checker is on
  Kevin's PC.

## 3. Current state

- Latest app tags: `v4.9.2`, `v4.9.1`, `v4.9.0`; checker `checker-v1.1.0`. As of 6 December, 4.9.0 (40900) was on
  Play **internal testing only**; check Play Console for the current track before planning a rollout.
- Live and merged: portfolio and price-check redesign (#67), every set and price page, card values, Watchlist and set
  completion (#75), eBay live prices in code (#68, #71; needs production keys), pack and item pictures (#72), Discord
  and logos (#65, #66, #69, #70), move to cardstead.kcaron.top and price alert setting (#91, #93, #99, #100), shop
  paging, release check and caps (#101-#103), supporter removes ads (#104).

## 4. Rules and decisions

- No scraping of sites with bot walls (Amazon, Pokémon Center, Walmart, Best Buy), no proxies or evasion. The checker
  stays on Kevin's PC. The auto-buy extension was declined (24 Nov).
- Never treat asking prices as sales; never imply a scanned condition is a grade (`AGENTS.md`).

## 5. Recipes

- **Android release:** tag `v<x>` on the merge commit; the Android release job builds the signed Play bundle as a run
  artifact (no GitHub release). Signing key in `Desktop\Cardstead\signing`.
- **Pages commands** (`wrangler pages ...`) run only from the repo folder `Desktop\Cardstead\pokeflip-studio`.
- **Checker status:** `node %LOCALAPPDATA%\Cardstead\checker\app\deploy\shop-checker\windows\run-windows.mjs --status`.
- **Checks:** `npm run check`, `python tests/browser_embedded.py`.

## 6. Open work

- Production rollout of the current Android build and an on-phone `remove_ads` purchase check.
- Android push (Firebase).
- Retailer back-in-stock email parsing (needs the drops@ mailbox).
- Set view: card detail on tap and the "⋯" menu actions (see `docs/ROADMAP.md`).

## 7. Owner-only steps still owed

- Resend sign-up, then mail.kcaron.top DNS; Kevin pastes the key in Supabase SMTP (`docs/AUTH-EMAIL-SMTP.md`).
- `CARDSTEAD_URL` in the Supabase function secrets and in the checker's `checker.env`.
- Supabase Authentication Site URL set to https://cardstead.kcaron.top.
- Play Console privacy and data-deletion URLs.
- eBay production keys and the Amazon Associates tag on Pages.
- The drops@ mailbox.
- Migration 011.
- OK for the Play production rollout.
