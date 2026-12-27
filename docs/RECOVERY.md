# When something breaks

Who finds out: the hourly live check (`live-smoke.yml`), the checks on every pull request, and mail to the contact address on the privacy page.

## The website
1. A bad release: revert its pull request on GitHub and merge the revert. Pushing to `main` deploys in a few minutes. Faster, if the site is down: Cloudflare Pages, project `cardstead`, Deployments, "Rollback to this deployment" on the last good one; then still revert on `main`, or the next push brings the fault back.
2. Browsers ask the server for new files on each visit (`sw.js`), so visitors get the repaired version on their next visit. Change `CACHE` in `sw.js` with each release.
3. Bad prices: the daily refresh is one commit of data files. Revert that commit. The refresh refuses to commit when too many cards lose their price.
4. The domain is down: `https://cardstead.pages.dev` is the same site (saved cards belong to an address, so people see an empty list there; tell them to wait, not to start over).

## The Android app
A release can't be taken back. Play Console, the release, "Halt rollout" stops new installs; then send a fix with a higher version code. Test builds go to internal testing only.

## Someone's cards
- Cards live on the device. The file from "Export backup" restores everything ("Import backup" asks before it replaces the list).
- The cloud backup is one copy per account. A device that is behind can't overwrite a newer copy (tested on a real database in `tests/db/cloud-backup.sql`); Download brings it up to date.
- Older copies are not kept. A person who uploads an empty list over a full one can only go back with a backup file or another device that still has the list.
- Never change `migrations/` files that already ran. A database fix is a new, numbered file that is safe to run twice.

## Limits (measured 2026-12-27)
- The device holds about 7,000 different cards (browsers give a site about 5 million characters; a card takes about 710).
- The cloud backup takes 3.5 million characters, about 4,900 different cards. Over that, the page says to export a file instead.
- One import reads 5,000 rows and says how many are left. Adding 5,000 cards takes about a third of a second on a computer (it was 34 seconds).
