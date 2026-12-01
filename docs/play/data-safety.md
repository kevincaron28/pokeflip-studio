# Play Data safety (Cardstead)

What was saved in Play Console → App content → Data safety and published on 26 Nov 2026. Update this page and `privacy.html` whenever what the app sends changes.

**4.8.0 adds AdMob ads, and the form in Play has NOT been changed yet.** The answers up to "Judgement calls" below describe the form as saved on 26 Nov (for builds without ads). Change it at the 4.8.0 release: see "From 4.8.0" at the end.

- Collects data: yes. Shares data: no. Encrypted in transit: yes.
- Account method: "Username and other authentication" (email sign-in, optional).
- Deletion link: `https://pokeflip-studio.vercel.app/privacy.html#delete`.
- In the app: Settings → Account and privacy → **Delete my account** (needs `migrations/007-delete-account.sql` applied in Supabase), plus the privacy policy link there and in the footer.

| Data type | Required? | Purpose | What it is in Cardstead |
|---|---|---|---|
| Email address | Optional | App functionality, Account management | Sign-in for cloud backup (Supabase) |
| User IDs | Optional | App functionality, Account management | Supabase account ID; Discord ID if linked |
| Purchase history | Optional | App functionality | Price paid in the Watchlist, and older lots and sales, inside the cloud backup |
| Other user-generated content | Optional | App functionality | Watchlist, targets, set checklists, notes and watches in the cloud backup |
| In-app search history | Required | App functionality | Card searches sent to TCGdex, and through Cardstead's server to eBay |
| Device or other IDs | Optional | App functionality | Push address or token, when drop or price alerts are on |

All are marked collected, not shared, and not processed ephemerally.

Judgement calls:

- **eBay listings** are shown to the user and are not user data. The search words are declared as search history, to be safe: the server caches answers for up to 6 hours, filed under the words, with no account.
- **Amazon links** open in the browser; the app sends Amazon nothing else. The affiliate disclosure is in the listing, the privacy policy and, when a tag is set, the app.
- **Supabase, Vercel, Firebase** act as service providers, so this is not "sharing".
- **4.6.0:** price alerts read the cards and targets in the cloud backup once a day (declared above, for app functionality). Recent restocks and typical shop prices are asked for without an account and send no user data. The Play form was **not** opened again for 4.6.0; the change list showed no new data type.
- Not declared because the app does not collect them: location, contacts, photos, messages, diagnostics, analytics, advertising ID.

## From 4.8.0 (ads), not yet in Play

Source: Google's [data disclosure for the Mobile Ads SDK](https://developers.google.com/admob/android/privacy/play-data-disclosure) (read 1 Dec 2026, written for SDK 25.5.0; the app pins 25.4.0). It says the SDK collects **and shares** IP address, user product interactions, diagnostics, and device identifiers (advertising ID, app set ID) for advertising, analytics and fraud prevention, encrypted in transit. It does not name Play's data types: the mapping below is our reading. Check the page again on the release day.

- Collects data: yes. **Shares data: yes** (changes from no). Encrypted in transit: yes. Account and deletion answers: unchanged.

| Data type | Collected | Shared | Required? | Purposes | What it is |
|---|---|---|---|---|---|
| Location → **Approximate location** (new) | yes | yes | Required | Advertising or marketing; Analytics; Fraud prevention, security and compliance | IP address, which Google may use to estimate a general location |
| App activity → **App interactions** (new) | yes | yes | Required | the same three | Launches, taps, ad views |
| App info and performance → **Crash logs** (new) | yes | yes | Required | the same three | Crashes |
| App info and performance → **Diagnostics** (new) | yes | yes | Required | the same three | Launch time, hang rate, energy use |
| **Device or other IDs** (changes) | yes | yes | Required (was Optional) | the same three, plus App functionality (push) | Advertising ID and app set ID for ads; push token when alerts are on |

- Processed ephemerally: no, for all of them.
- Email address, user IDs, purchase history, user-generated content and search history: unchanged, collected and **not** shared. Cardstead passes none of them to the ads SDK.
