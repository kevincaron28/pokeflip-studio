# Releasing 4.8.0, the first Cardstead build with ads

Prepared 1 Dec 2026. **Nothing here has been done in Play Console or AdMob**: the 4.8.0 bundle is not uploaded, and the declarations are unchanged. The owner first switches the Play account to a trader account.

## Before uploading

1. **AdMob → Privacy & messaging:** create and **publish** a European regulations (GDPR) consent message for Cardstead (app ID `ca-app-pub-6948243189424271~2234980669`), with the privacy policy `https://pokeflip-studio.vercel.app/privacy.html`. A US states message is optional. The app asks Google's consent tool before any ad request; if that check fails, it shows no ad.
2. **Your phone:** add it as a test device in AdMob, and never tap your own real ads. Ask testers not to tap ads to "help": that counts as invalid traffic and can get the account limited.
3. Check `https://pokeflip-studio.vercel.app/app-ads.txt` shows `google.com, pub-6948243189424271, DIRECT, f08c47fec0942fa0`. Play lists the website as `http://pokeflip-studio.vercel.app` (Store settings, seen 1 Dec). If that website ever changes, the file must move with it.
4. Quebec: Law 25 has its own rules on technology that identifies, locates or profiles people, and Google's consent tool shows no form in Canada. The app asks for non-personalized ads there. Whether that is enough was **not** reviewed by a lawyer.

## Play Console, at the release (send together)

| Where | Change |
|---|---|
| Release → the testing or production track | Upload the signed `4.8.0` bundle (versionCode `40800`) |
| Policy → App content → **Ads** | **Yes, my app contains ads** |
| Policy → App content → **Advertising ID** | **Yes**, the app uses it (the ads library adds the `AD_ID` permission). Purposes: Advertising or marketing; Analytics; Fraud prevention, security and compliance |
| Policy → App content → **Data safety** | As in [data-safety.md](data-safety.md#from-480-ads-not-yet-in-play): shares data **yes**; add Approximate location, App interactions, Crash logs, Diagnostics; Device or other IDs becomes collected and shared, required |
| Grow → Store listing, **en-US** and **fr-CA** | Replace the "No ad networks" / "Aucune régie publicitaire" line with the new line in [store-listing.md](store-listing.md) |
| Policy → App content → Target audience | No change: keep it without under-13 age groups |

Publishing the new declarations before 4.8.0 is the live build would describe ads that testers do not have; publishing 4.8.0 without them breaks Play's rules. So send them in one go.

If you apply for production first (from about 8 Dec) with 4.7.1 on the track, leave all of this unchanged until you upload 4.8.0.

## After the app is public

- AdMob → Apps: link the app to its Google Play listing so AdMob can review it. Until then, expect few or no real ads.
- AdMob → app-ads.txt: confirm it is found (it can take a day or more).

## Release notes draft

<en-US>
Cardstead now shows one banner ad on the Prices and Sets screens. No full-screen ads. Privacy policy updated.
</en-US>
<fr-CA>
Cardstead affiche maintenant une bannière publicitaire sur les écrans Prix et Extensions. Aucune publicité plein écran. Politique de confidentialité mise à jour.
</fr-CA>

## Check on a phone (not done yet)

| Check | Expected |
|---|---|
| First start | Walkthrough first, no ad under it; then a banner on Prices |
| Prices, Sets | Banner above the tabs, nothing hidden behind it, tabs do not move |
| Product page, Drops, Watchlist, Settings, Help, privacy policy | No banner, no empty strip |
| Keyboard open | No banner |
| Airplane mode | No banner, no empty strip |
| Rotate sideways | No banner on a phone; it returns upright |
| Settings, with a consent message for your region | **Ad privacy choices** opens Google's form |

## Remove ads (one-time purchase)

A Google Play purchase that removes the banner (`mobile/web-overlay/native-billing.js`; owner decision 4 December 2026:
no close button on ads). Native plugin `@capgo/native-purchases` (Play Billing). Nothing shows in Settings until Play
offers the product, and the website has none of this code.

Owner steps, in Play Console, after the trader switch:

1. **Setup > Payments profile**: merchant account with bank and tax details.
2. Upload a bundle built with this change to a testing track (Play allows creating products only after that).
3. **Monetize with Play > Products > One-time products**: ID `remove_ads` (exactly), name "Remove ads" / "Retirer les
   publicités", price CA$3.99, then activate.
4. **Setup > License testing**: add your account; test buying, restoring after a reinstall, and a refund.
5. Review **Data safety**: Play handles the payment; the app itself sends no purchase data anywhere.
6. The privacy page already describes it: deploy the website before releasing the app.
