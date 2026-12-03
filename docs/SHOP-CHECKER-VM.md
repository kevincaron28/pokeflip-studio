# Shop checker on the Oracle VM

> **Not installed (24 November 2026).** Tested before install, the VM (151.145.59.214) gets 429 from Shopify as well,
> with our User-Agent and with plain curl: Shopify throttles cloud and datacenter addresses generally. See
> [SHOP-CHECKER-WINDOWS.md](SHOP-CHECKER-WINDOWS.md) for the home-PC option and the sanctioned routes. This page is kept
> for a VM with a usable address.

**Why:** on its first passes from Supabase, 42 of 45 shops answered **429 (too many requests)** to their very first
request, while the same shops answer normally from a home connection. Shopify is limiting Supabase's shared outbound
address (many other projects use it), not our request rate. We do not work around that (no proxies, no address
rotation). Instead the checker runs on a machine with its own address: the free **Guilded-DB** Oracle VM, the same
way the Goblin Ledger collector runs there (systemd service and timer, own user, settings file under `/etc`, memory
limit, low priority).

**What runs:** the same checker code as the Supabase function (`supabase/functions/_shared/shop-checker.mjs`): public
storefront data only, a named User-Agent, ETags, back-off after 403/429, in-stock changes confirmed on the product page
before any alert. Every 2 minutes, it reads the shops that are due (each every 15 minutes or more), one at a time about 10 seconds apart, with the same shared one-hour back-off after repeated 429s; code comes only from `checker-vX.Y.Z` release tags.

**No Supabase secret on the VM.** It uses the public key (the website already ships it) plus its own **checker key**.
Supabase makes the key once (`checker_new_key`, SQL Editor only), shows it once, and stores only its SHA-256. The owner
pastes it as the single secret line of the VM's root-only settings file. With it the VM can
do five things and nothing else (`migrations/006-checker-key.sql`): read and save shop check state, read and save shop
stock, and add drop events of type "shop check, store seller, medium confidence at most".

| File | What |
| --- | --- |
| `deploy/shop-checker/install.sh` | One-time setup, as root: memory check (stops if under 250 MB available), Node 24 (reuses `/opt/node` from Goblin Ledger), user `cardstead`, `/opt/cardstead-checker/app` (only the checker files), the settings file with a new checker key, systemd units. Safe to run again |
| `deploy/shop-checker/run.sh` | One pass: updates the checker code from `main` at most once an hour, then runs `run.mjs` |
| `deploy/shop-checker/cardstead-checker.service` | The pass, as user `cardstead`: memory limit 192 MB (a pass peaks around 85 MB), lowest CPU and disk priority, first to stop if memory runs out |
| `deploy/shop-checker/cardstead-checker.timer` | Every 2 minutes |
| `/etc/cardstead-checker/checker.env` (server only) | Supabase URL and public key, `CHECKER_KEY` (the only secret), pacing; mode 0600 root only (systemd reads it before starting the pass as `cardstead`), never committed |

## Install (once, after this PR is merged)

Run from Git Bash on the owner's PC.

**1. Connect to the DB VM through the bot server, and look at memory.**

```bash
ssh -i ~/.ssh/guilded_oracle -o "ProxyCommand=ssh -i ~/.ssh/guilded_oracle -W %h:%p ubuntu@168.138.70.194" ubuntu@10.0.0.145
free -m
```

The "available" column should show at least 250 MB. On 23 November it showed 566 MB before the Goblin Ledger
collector was added; the collector itself runs about one minute an hour. The install script checks this again and
stops if there is too little.

**2. Run the install script.**

```bash
curl -fsSL https://raw.githubusercontent.com/kevincaron28/pokeflip-studio/main/deploy/shop-checker/install.sh -o /tmp/cardstead-install.sh
sudo bash /tmp/cardstead-install.sh
```

It ends with "CHECKER_KEY: missing" and the next steps. It does not start anything.

**3. The key (owner).** Supabase → SQL Editor: run `migrations/006-checker-key.sql` once, then

```sql
select public.checker_new_key('oracle-guilded-db');
```

It shows a 64-character key once (running it again makes a new key and the old one stops working). On the VM:

```bash
sudo nano /etc/cardstead-checker/checker.env
```

Put the key right after `CHECKER_KEY=` on that line (no spaces, no quotes), save (Ctrl+O, Enter, Ctrl+X). That one line
is the only secret on the VM; the file is readable by root only. Do not paste the key anywhere else (chat, issue,
commit). Supabase keeps only its hash, so a lost key is replaced by making a new one.

**4. Pause the Supabase cron job, do not delete it.** Supabase → Integrations → Cron → `shop-checker-tick` → switch
**Active** off. Two checkers must not run at the same time, and keeping the job (paused) makes going back one switch.
The same in SQL Editor:

```sql
select cron.alter_job(job_id := (select jobid from cron.job where jobname = 'shop-checker-tick'), active := false);
```

The `push-sender` job stays on: it sends what the checker finds. To go back to Supabase (for example while the VM is
down): stop the VM timer (below), then set `active := true`.

**5. First pass by hand, then the timer.**

```bash
sudo systemctl start cardstead-checker.service
sudo journalctl -u cardstead-checker -n 30 --no-pager
```

The last line is a summary such as `{"shops":45,"unchanged":0,"read":44,"refused":0,"failed":1,"events":0}`. The first
read of each shop records what is there without alerting. If most shops show as `refused` here too, stop and report it.
Otherwise turn on the timer:

```bash
sudo systemctl enable --now cardstead-checker.timer
systemctl list-timers cardstead-checker.timer --no-pager
```

## Day to day

| Check | Command (on the VM) |
| --- | --- |
| Next and last pass | `systemctl list-timers cardstead-checker.timer --no-pager` |
| Last passes | `sudo journalctl -u cardstead-checker -n 40 --no-pager` |
| Refusals today | `sudo journalctl -u cardstead-checker --since today --no-pager \| grep -c 'back off'` |
| Memory | `free -m` and `systemctl status cardstead-checker.service` (shows the pass's peak memory) |

The checker code updates itself from `main` (at most once an hour). Re-run step 2 only when `install.sh`, the
`.service` or the `.timer` change.

## Troubleshooting

- **`checker key not accepted`** (or "CHECKER_KEY must be the 64-character key"): the line in `checker.env` is not the
  current key. Make a new one (step 3) and replace the line.
- **Killed by the memory limit:** lower `CHECKER_CONCURRENCY` to 1 in `checker.env` (`sudo nano /etc/cardstead-checker/checker.env`).
- **Many 429s from the VM too:** set `CHECKER_CONCURRENCY=1` and `CHECKER_GAP_MS=3000`, and lower `CHECKER_MAX_SHOPS` to 30
  so a pass ends within the 110-second limit.
- **Stop:** `sudo systemctl disable --now cardstead-checker.timer`, then set the Supabase cron job back to active if wanted (step 4).
- **Remove everything:** stop as above, then
  `sudo rm /etc/systemd/system/cardstead-checker.* && sudo systemctl daemon-reload && sudo rm -rf /opt/cardstead-checker /etc/cardstead-checker && sudo userdel cardstead`,
  and in Supabase `delete from public.checker_keys where label = 'oracle-guilded-db';`.
