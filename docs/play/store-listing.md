# Play store listing (en-US and fr-CA)

Package `top.kcaron.cardstudio`, Play Console app 4973209881069245345. Change the text here first, then in the console.

**Status, 22 Dec 2026 (4.10.1):** the live Play listing (seen 22 Dec, last updated 13 Dec) still says "A banner ad appears on the Prices and Sets screens. No full-screen or pop-up ads." The app shows the banner on the 8 screens in `AD_PAGES` and sells Remove ads. Replace that line in Play Console, Main store listing, with the **ADS** line below (en-US and fr-CA), together with the 4.10.1 release. Nothing else in the listing changes.

**Status, 1 Dec 2026:** the texts below are the search-optimised listing of 27 Nov **with one line changed for 4.8.0**, the first build with ads. **Do not paste the ad line into Play before the 4.8.0 release:** change it in the console together with that release and the declarations in [ads-release.md](ads-release.md).

What Play has: the 27 Nov search-optimised listing (with the "No ad networks" line) was saved as a draft on 27 Nov and submitted for review on 28 Nov with the 4.7.1 closed release (that release session's notes; the review result is not recorded here).

The listing before it is the one sent on 26 Nov (this file at commit `17e8d65`), seen **Published** together with the 4.6.0 closed release.

**AI asset declaration** (26 Nov, answered with the owner's approval): "Label assets as created or edited using AI", with only the **app icon** and the **feature graphic** ticked. Both were generated with ChatGPT image generation. The screenshots are real captures and are **not** labelled.

## Keyword choice

Source: Google Play web search in Canada (`gl=CA`, `en_CA` and `fr_CA`) on 27 Nov 2026, signed in, so suggestions may be personalised. **No search-volume data**: a suggestion shows that people type something like it, not how often.

| Typed | Suggestions shown |
|---|---|
| `pokemon card p` | pokemon card price · pokemon card price checker · pokemon card packs · pokemon card pull · pokemon card price scanner |
| `card price checker` | card price checker · **tcg card price checker** · football card price checker · pokemon card price checker · naruto card price checker |
| `tcg card` | tcg card shop simulator · tcg card scanner · tcg card shop · tcg card · tcg card shop tycoon |
| `prix carte` | prix carte pokemon · prix carte hockey · prix carte pokémon · prix carte pokemon gratuit · prix carte |
| `valeur carte` | valeur carte pokemon · valeur carte hockey · valeur carte pokemon gratuit · valeur carte pokémon · valeur carte |
| `prix cartes tcg` | none |

Search results for "pokemon card price", "tcg card price canada", "card price checker" and "prix carte pokemon" are mostly **card scanners**. Cardstead has no scanner, so "scanner" is not used. "tcg" alone returns card games.

- **Primary keyword, English: "TCG card price"** (inside the suggestion "tcg card price checker"). In the title, the short description, the first sentence and once more.
- **Primary keyword, French: "prix de cartes TCG"** (close to "prix carte"; the exact words drew no suggestion). In the title, the short description, the first sentence and once more.
- **"Pokémon" is not in the title or short description**, although the most direct suggestions contain it and many competing titles use it. Google's [Intellectual Property](https://support.google.com/googleplay/android-developer/answer/9888072) policy bars using another party's trademark without permission or in a way that could confuse users, and the [Impersonation](https://support.google.com/googleplay/android-developer/answer/9888374) policy bars implying a relationship; this project renamed itself for that reason ([PLAY-STORE-READINESS.md](../PLAY-STORE-READINESS.md), section 1). Neither page says a disclaimer is enough.
- **One factual mention in the first paragraph** ("It covers the Pokémon Trading Card Game") so people know which game it is, plus the disclaimer. That is the grey area the readiness note describes, and it is new: the 26 Nov text named the company only in the disclaimer. To avoid it, delete that sentence in both languages.

## App name (30 characters at most)

English (26):

<!-- title:start -->
Cardstead: TCG Card Prices
<!-- title:end -->

French (Canada) (30):

<!-- title-fr:start -->
Cardstead : prix de cartes TCG
<!-- title-fr:end -->

The name under the icon on the phone stays "Cardstead".

The new short descriptions avoid "$". On 27 Nov the editor said the app may not be promoted on Google Play because the short description should not contain special characters; it appeared with the live "CA$ …" text, and was gone after the new texts were saved and the page reloaded. That "$" was the cause is an inference. The live listing keeps the old text until the draft is sent.

## English (United States), default

### Short description (80 characters at most; 80)

<!-- short:start -->
Check TCG card prices in Canadian dollars, track your sets, see recent restocks.
<!-- short:end -->

### Full description (4,000 characters at most; 3393)

<!-- full:start -->
Cardstead is a TCG card price checker made for collectors in Canada. Know what a card is worth in Canadian dollars before you buy, sell or trade, keep an eye on the cards you want, and see restocks it has spotted (beta). It covers the Pokémon Trading Card Game, and the app works in English and French.

KNOW WHAT YOUR CARDS ARE WORTH
• Search sealed products and the cards of every listed set by name or number. French names work too.
• Every TCG card price shows in CA$ with its sources, their date and a confidence level, so you know how far to trust it.
• Based on TCGplayer and Cardmarket sold prices, converted at the Bank of Canada rate.
• Follow price history over 7 days, 30 days or 1 year, where history is available.

CHECK A LISTING BEFORE YOU PAY
• See the typical eBay.ca asking price of an exact printing now, with a link to the cheapest matching listing that delivers to Canada.
• Find eBay.ca listings of sought-after cards priced under market value.
• Use Buy or Pass to see if a seller's price for a collection leaves room after fees and shipping.
• eBay.ca figures are asking prices, not completed sales.

TRACK THE CARDS YOU WANT
• Build a watchlist with each card's language, printing, condition or grade.
• Set a target price or an "under value" level and see which ones reach it.
• Cardstead checks prices once a day while it is open. Low-confidence prices never trigger an alert.

FINISH YOUR SETS
• Tick the cards you own and see your progress, the value you have and the cost to complete.
• Count one of each, or every printing in Master set mode, then add the missing ones to your watchlist.
• Compare the value of a booster pack opened or sealed, where pull rates are published.

RESTOCKS SEEN AT CANADIAN SHOPS (BETA)
• See coming release dates for new sets and sealed products.
• Browse restocks that Cardstead’s periodic shop checks saw at Canadian online shops over the last 7 days, with the time of each sighting. Not real time.
• See the typical shop asking price of a sealed product when at least three checked shops have it in stock.
• Watch a product with the most you would pay, and choose your province and stores.

OPTIONAL ALERTS (SIGN-IN NEEDED)
• Drop alerts (beta): a notification when a periodic shop check sees a sealed product back in stock in your area. Not real time.
• Price alerts: at most one notification a day when a card reaches your target. For ungraded English Near Mint cards added from a set page, using your cloud backup.
• Shop checks can pause, and alerts can be late or missed. Only a store can confirm availability.

YOUR CARDS STAY YOURS
• No account needed to check prices, keep a watchlist or tick sets.
• Everything you enter stays on your phone unless you sign in by email for cloud backup. No password.
• Export a backup file, or delete your account in the app.
• A small banner ad appears above the bottom tab bar on browsing screens. No full-screen or pop-up ads. One purchase removes it.
• Some Amazon.ca links may be affiliate links; the app says so on screen when they are.

Prices are informational. They are not appraisals, grades or financial advice. Check the exact card and its condition before you buy or sell.

Cardstead is an independent app. It is not affiliated with, endorsed or sponsored by Nintendo, Creatures Inc., GAME FREAK inc., The Pokémon Company, eBay, Amazon, TCGplayer or Cardmarket. Card names and images belong to their respective owners.
<!-- full:end -->

## French (Canada)

### Short description (80)

<!-- short-fr:start -->
Trouve le prix de cartes TCG en dollars canadiens et vois les arrivages récents.
<!-- short-fr:end -->

### Full description (3872)

<!-- full-fr:start -->
Cardstead montre le prix de cartes TCG aux collectionneurs du Canada. Sache ce que vaut une carte en dollars canadiens avant d’acheter, de vendre ou d’échanger, surveille les cartes que tu veux et vois les arrivages repérés (bêta). Elle couvre le Jeu de cartes à collectionner Pokémon, en français et en anglais.

SACHE CE QUE VALENT TES CARTES
• Cherche les produits scellés et les cartes des extensions répertoriées, par nom ou numéro, en français aussi.
• Les prix de cartes TCG s’affichent en $ CA avec leurs sources, leur date et un niveau de confiance, pour savoir à quel point t’y fier.
• D’après les prix de vente TCGplayer et Cardmarket, convertis au taux de la Banque du Canada.
• Suis l’historique des prix sur 7 jours, 30 jours ou 1 an, quand il existe.

VÉRIFIE UNE ANNONCE AVANT DE PAYER
• Vois le prix demandé habituel d’une impression exacte sur eBay.ca, avec un lien vers l’annonce correspondante la moins chère livrée au Canada.
• Trouve des annonces eBay.ca de cartes recherchées sous la valeur marchande.
• Avec Acheter ou passer, vois si le prix demandé pour une collection laisse une marge après les frais et l’envoi.
• Les montants eBay.ca sont des prix demandés, pas des ventes conclues.

SUIS LES CARTES QUE TU VEUX
• Monte une liste de suivi avec la langue, l’impression, l’état ou la gradation de chaque carte.
• Fixe un prix cible ou un seuil « sous la valeur » et vois celles qui l’atteignent.
• Cardstead vérifie les prix une fois par jour quand elle est ouverte. Un prix de faible confiance ne déclenche jamais d’alerte.

COMPLÈTE TES EXTENSIONS
• Coche tes cartes et vois ta progression, la valeur possédée et le coût pour compléter.
• Compte une de chaque, ou toutes les impressions en mode Master set, puis ajoute les manquantes à ta liste de suivi.
• Compare la valeur d’un booster ouvert ou scellé, quand les taux de tirage sont publiés.

ARRIVAGES VUS DANS DES BOUTIQUES CANADIENNES (BÊTA)
• Les dates de sortie à venir des nouvelles extensions et des produits scellés.
• Les arrivages vus par les vérifications périodiques de Cardstead dans des boutiques en ligne canadiennes depuis 7 jours, avec l’heure de chaque observation. Pas en temps réel.
• Le prix demandé habituel d’un produit scellé quand au moins trois boutiques vérifiées l’ont en stock.
• Surveille un produit avec le maximum que tu paierais, et choisis ta province et tes magasins.

ALERTES FACULTATIVES (CONNEXION REQUISE)
• Alertes d’arrivage (bêta) : une notification quand une vérification périodique voit un produit scellé de retour en stock dans ta région. Pas en temps réel.
• Alertes de prix : au plus une notification par jour quand une carte atteint ta cible. Pour les cartes anglaises non gradées Near Mint ajoutées depuis la page d’une extension, avec ta sauvegarde infonuagique.
• Les vérifications peuvent s’arrêter, et une alerte peut tarder ou manquer. Seul le magasin confirme la disponibilité.

TES CARTES RESTENT À TOI
• Aucun compte requis pour vérifier les prix, tenir une liste de suivi ou cocher des extensions.
• Ce que tu saisis reste sur ton téléphone, sauf si tu te connectes par courriel pour la sauvegarde infonuagique. Aucun mot de passe.
• Exporte un fichier de sauvegarde, ou supprime ton compte dans l’application.
• Une petite bannière publicitaire s’affiche au-dessus de la barre d’onglets sur les écrans de navigation. Aucune publicité plein écran ni fenêtre surgissante. Un achat unique la retire.
• Certains liens Amazon.ca peuvent être affiliés; l’application l’indique à l’écran.

Les prix sont indicatifs : ni évaluations, ni gradations, ni conseils financiers. Vérifie la carte exacte et son état avant d’acheter ou de vendre.

Cardstead est une application indépendante, sans affiliation, approbation ni commandite de Nintendo, Creatures Inc., GAME FREAK inc., The Pokémon Company, eBay, Amazon, TCGplayer ou Cardmarket. Les noms et images des cartes appartiennent à leurs propriétaires.
<!-- full-fr:end -->

## Graphics

- Icon and feature graphic: new on 26 Nov 2026, generated with ChatGPT image generation (made separately from the listing text) and labelled as AI in Play Console. Label any later AI-made or AI-edited asset the same way.
- Phone screenshots (1080×1920), real captures of the live 4.6.0 site on 26 Nov 2026, in this order: Prices, Watchlist, set checklist, card page with the eBay.ca asking price, product page with its history, Coming drops, alert settings.
- 7-inch and 10-inch tablet screenshots (1440×2560): Prices, Watchlist, set checklist, card page, product page.
- French (Canada) has no graphics of its own, so Play shows the English ones.
- Watchlist cards and ticked cards are demo choices; prices are what the app showed. Card and product artwork is replaced by a neutral placeholder. No AI-made screenshots.
- No screenshot of **Recent restocks**: on 26 Nov the page said "Shop checks have not run yet" above sightings from that day and the day before.

## Keep true

- Before sending the ad line: 4.8.0 is on the track, the Ads declaration says **Yes**, and the AI declaration still labels the icon and feature graphic if Play asks again.
- Apart from the ad line, the text describes **4.6.0**. Add later features only once they were seen working.
- **Ads:** one banner, on the screens in `AD_PAGES` (`mobile/web-overlay/native-ads.js`; Prices, Sets, Pack value, Drops, Calendar, eBay deals, Watchlist, Help since 11 Dec 2026). If another format or screen is added, change this text, `privacy.html` and [data-safety.md](data-safety.md).
- **Drop alerts and price alerts** are described because app push is switched on in the released build, `/api/config` offers price alerts (`priceAlerts`), and a shop checker is installed. **Delivery to a phone has not been verified.** Test it, or remove the OPTIONAL ALERTS section.
- **Restocks and typical asking price** depend on the shop checker (`docs/SHOP-CHECKER-WINDOWS.md`). On 26 Nov most requests were refused (429), and no product had a typical price (it needs three shops).
- **Restocks and drop alerts are worded as beta and "not real time"** (audit of 3 December 2026) until the checker has held a week of good reads. Never promise real-time, instant or guaranteed alerts, or coverage of every shop.
- Price alerts cover only ungraded English Near Mint cards added from a set page (`docs/DROPS-PUSH.md`).
- **Buy or Pass** is under Settings, Advanced. **eBay deals** is under Drops and covers a fixed list of sought-after cards.
- eBay alerts and watchlist price checks run while the app is open.
- Never call asking prices (eBay.ca or shops) sales, and never imply a grade.
- No "best", "#1", "free" in the title, or lists of repeated keywords ([Metadata policy](https://support.google.com/googleplay/android-developer/answer/9898842)).

## After production (from the testing provider's ASO advice, not done)

- Watch the store listing conversion rate in Play Console.
- Try store listing experiments on the first three screenshots and the short description.
- Ship a small update every 6 to 8 weeks.
