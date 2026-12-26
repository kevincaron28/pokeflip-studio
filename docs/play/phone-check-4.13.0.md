# Phone check for 4.13.0 (about 5 minutes)

Do it on the private test version from Google Play (internal testing). It installs as an update over the app and keeps your cards. Do not install the test APK over the Play app: Android refuses it (another signing key), and uninstalling first erases cards that are not in the cloud backup.

| Do this | Expect |
|---|---|
| Settings, scroll down | The footer says Cardstead 4.13 |
| Watchlist | Your cards are all still there |
| Prices, **Trade check**: add a card on each side, set one to PSA 10 | Both totals in CA$, and a line that says who comes out ahead |
| Close the app fully, open Trade check again | The trade is still there |
| Open a card, **Graded copies**, tap **eBay price** beside PSA 10 | A price with the number of listings, marked as asking |
| Prices, **All sets** | 7 and 30 day trends beside the sets (they come with the daily price update of Dec 27) |
| Open a set, tap **Share**, send it to yourself | The phone's share sheet opens; the link opens that set's web page |
| The phone's Back button, from Trade check and from a set | Goes back one page, does not close the app |
| Switch the language to French, open Trade check | Everything reads in French, nothing cut off |

Trade check shows no banner ad (it is not in `AD_PAGES`, `mobile/web-overlay/native-ads.js`). Never tap a real ad.
