# Shop checker on GitHub Actions

**Why (7 December 2026).** The owner asked to run the stock checker online for free instead of on his PC. The PC
checker had stopped on 3 December and its last days were mostly refused (429) even from the home connection. A one-time
test from a GitHub Actions runner on 7 December read 6 of 6 shops with 200 (one request each, 10 s apart, run
47829654759), where Supabase and the Oracle VM got 429 on 24 November. The first real run (47830501794, checker-v1.0.0) read 25 shops in 3 passes, 0 refused.

**What runs:** `.github/workflows/shop-checker.yml`, every 10 minutes (GitHub may start a run late or skip one). It
checks out the newest `checker-vX.Y.Z` release tag (never `main`) and runs `deploy/shop-checker/run.mjs`, the same code
as the PC and VM runners: public storefront data only, the named User-Agent, one shop at a time at least 10 s apart, at
most 10 shops a pass, back-off after 403/429 and the shared one-hour pause after 3 refusals in a row. A run does up to 3
passes 2 minutes apart. The shared back-off (`throttle.json`) and the catalogue are carried between runs in the Actions
cache. No proxies and no deliberate address changes: GitHub picks the runner, and a refusal still backs off.

**Cost:** free. The repository is public, so standard runner minutes are free (a run takes about 5 minutes).
GitHub turns scheduled workflows off after 60 days without activity in the repository; the daily price refresh keeps
it active.

## Setup (once)

1. Supabase > SQL Editor: `select public.checker_new_key('github-actions');` It shows a key once.
2. GitHub > Settings > Secrets and variables > Actions > New repository secret: name `CHECKER_KEY`, the key as value.
3. Actions > Shop checker > Run workflow, and read the summary lines (for example
   `{"shops":10,"unchanged":3,"read":7,"refused":0,"failed":0,"events":0}`).
4. Only one checker at a time: turn the PC task off (`Disable-ScheduledTask -TaskName 'Cardstead shop checker'`) and keep
   the Supabase cron job `shop-checker-tick` paused.

## Day to day

| Check | Where |
| --- | --- |
| Last passes | Actions > Shop checker > newest run > "Up to 3 passes" |
| Pause | Actions > Shop checker > ... > Disable workflow, or repository variable `SHOP_CHECKER=off` |
| New code | Tag a reviewed commit of `main` `checker-vX.Y.Z`; the next run uses it |
| Revoke the key | Supabase: `delete from public.checker_keys where label = 'github-actions';` |

If most shops show as `refused` here too, pause the workflow and report it: do not work around it.
