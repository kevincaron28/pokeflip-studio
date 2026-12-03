// Cardstead shop checker on the owner's Windows PC (a home address; Shopify refuses cloud and datacenter addresses).
// Task Scheduler starts it every 2 minutes, hidden, only while the PC is on and the owner is signed in (install-windows.ps1). One pass, same code
// and rules as the server checker (../run.mjs). Settings, including the one secret CHECKER_KEY line, come from a file
// that only the owner's Windows account can read: %LOCALAPPDATA%\Cardstead\checker\checker.env.
// Output goes to %LOCALAPPDATA%\Cardstead\checker\logs\checker.log (kept under 1 MB, one older file kept). The last
// pass is summed up in status.txt; `node run-windows.mjs --status` prints it with its age.
import { readFileSync, writeFileSync, appendFileSync, statSync, utimesSync, renameSync, mkdirSync, existsSync, openSync, closeSync, unlinkSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
export const HOME = process.env.CARDSTEAD_CHECKER_HOME || join(process.env.LOCALAPPDATA || '.', 'Cardstead', 'checker');

/** KEY=VALUE lines; # comments and blank lines ignored; values are not unquoted or expanded. */
export function parseEnv(text) {
  const out = {};
  for (const line of String(text).replace(/^﻿/, '').split(/\r?\n/)) {
    const m = /^\s*([A-Z][A-Z0-9_]*)\s*=(.*)$/.exec(line);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

/** Appends timestamped lines; past maxBytes the file becomes checker.log.1 (the previous .1 is replaced). */
export function fileLog(file, { maxBytes = 1024 * 1024, now = () => new Date() } = {}) {
  mkdirSync(dirname(file), { recursive: true });
  return (msg) => {
    try { if (statSync(file).size > maxBytes) renameSync(file, file + '.1'); } catch {}
    appendFileSync(file, `${now().toISOString()} ${String(msg).replace(/\r?\n/g, ' ')}\n`);
  };
}

/** The newest checker release tag (checker-vX.Y.Z) in `git ls-remote --tags` output, with the commit it points to
 *  (the peeled ^{} line for an annotated tag). Null when there is none. Pure. */
export function latestReleaseTag(lsRemote) {
  const tags = new Map();
  for (const line of String(lsRemote || '').split(/\r?\n/)) {
    const m = /^([0-9a-f]{40})\s+refs\/tags\/(checker-v(\d+)\.(\d+)\.(\d+))(\^\{\})?$/.exec(line.trim());
    if (!m) continue;
    const t = tags.get(m[2]) || { tag: m[2], v: [+m[3], +m[4], +m[5]] };
    if (m[6] || !t.sha) t.sha = m[1];
    tags.set(m[2], t);
  }
  const all = [...tags.values()].sort((a, b) => b.v[0] - a.v[0] || b.v[1] - a.v[1] || b.v[2] - a.v[2]);
  return all.length ? { tag: all[0].tag, sha: all[0].sha } : null;
}

/** Updates the checker code to the newest checker release tag (never a branch: a push to main does not run here),
 *  looking at most once an hour (the app folder is a shallow, sparse git copy). A failed look also waits an hour. */
export function selfUpdate(appDir, log, { git = 'git', maxAgeMs = 3600 * 1000, run = execFileSync, now = Date.now() } = {}) {
  const stamp = join(appDir, '.git', 'cardstead-update-check');
  try { if (existsSync(stamp) && now - statSync(stamp).mtimeMs < maxAgeMs) return false; } catch {}
  try { writeFileSync(stamp, new Date(now).toISOString() + '\n'); utimesSync(stamp, new Date(now), new Date(now)); } catch {}
  const opts = { windowsHide: true, timeout: 60000 };
  try {
    const latest = latestReleaseTag(run(git, ['-C', appDir, 'ls-remote', '--tags', 'origin', 'checker-v*'], { ...opts, encoding: 'utf8' }));
    if (!latest) { log('code update skipped: no checker release tag (checker-vX.Y.Z) yet'); return false; }
    const head = String(run(git, ['-C', appDir, 'rev-parse', 'HEAD'], { ...opts, encoding: 'utf8' })).trim();
    if (head === latest.sha) return false;
    run(git, ['-C', appDir, 'fetch', '-q', '--depth', '1', 'origin', `+refs/tags/${latest.tag}:refs/tags/${latest.tag}`], { ...opts, stdio: 'ignore' });
    run(git, ['-C', appDir, 'reset', '-q', '--hard', `refs/tags/${latest.tag}^{commit}`], { ...opts, stdio: 'ignore' });
    log(`code updated to ${latest.tag}`);
    return true;
  } catch (e) { log('code update skipped: ' + (e.message || e).toString().slice(0, 120)); return false; }
}

/** True only for the copy install-windows.ps1 made (%LOCALAPPDATA%\Cardstead\checker\app). */
export function isInstalledCopy(appDir, home = HOME) {
  return resolve(appDir).toLowerCase() === resolve(home, 'app').toLowerCase();
}

/** One pass at a time: a lock file older than 5 minutes is treated as left over from a crash. */
export function lock(file) {
  try { if (Date.now() - statSync(file).mtimeMs > 5 * 60 * 1000) unlinkSync(file); } catch {}
  try { closeSync(openSync(file, 'wx')); return () => { try { unlinkSync(file); } catch {} }; } catch { return null; }
}

/** The one-line status written after every pass (status.txt), in plain words. */
export function statusLine({ at, summary, error }) {
  const t = at.toISOString();
  if (error) return `${t} ERROR ${String(error).replace(/\s+/g, ' ').slice(0, 200)}`;
  const s = summary;
  const paused = s.pausedUntil && !s.shops ? ` PAUSED until ${s.pausedUntil} after repeated refusals (429), nothing read` : s.pausedUntil ? `; PAUSED until ${s.pausedUntil} after repeated refusals (429)` : '';
  if (paused && !s.shops) return `${t}${paused}`;
  return `${t} OK ${s.shops} shops due: ${s.read} read, ${s.unchanged} unchanged, ${s.refused} refused (429/403, backing off), ${s.failed} failed, ${s.events} new drops${paused}`;
}

/** What --status prints: the last pass and how long ago; a warning when passes have stopped. */
export function describeStatus(text, now = new Date()) {
  const line = String(text || '').trim();
  const at = Date.parse(line.split(' ')[0]);
  if (!line || Number.isNaN(at)) return 'No pass yet. Run one by hand (docs/SHOP-CHECKER-WINDOWS.md, step 2).';
  const mins = Math.round((now.getTime() - at) / 60000);
  const ago = mins < 1 ? 'less than a minute ago' : mins === 1 ? '1 minute ago' : `${mins} minutes ago`;
  const warn = mins > 10 ? '  WARNING: no pass for over 10 minutes (PC was off or signed out, or the task is disabled).' : '';
  return `Last pass ${ago} (${new Date(at).toLocaleString()}): ${line.split(' ').slice(1).join(' ')}${warn}`;
}

async function run() {
  const startedAt = Date.now();
  const log = fileLog(join(HOME, 'logs', 'checker.log'));
  const status = (o) => { try { writeFileSync(join(HOME, 'status.txt'), statusLine({ at: new Date(), ...o }) + '\n'); } catch {} };
  const release = lock(join(HOME, 'pass.lock'));
  if (!release) { log('previous pass still running, skipped'); return; }
  try {
    // Only the installed copy updates itself: never reset a developer checkout that happens to run this file.
    const appDir = resolve(here, '..', '..', '..');
    if (isInstalledCopy(appDir) && existsSync(join(appDir, '.git'))) selfUpdate(appDir, log);
    const e = { ...process.env, ...parseEnv(readFileSync(join(HOME, 'checker.env'), 'utf8')), CACHE_DIR: join(HOME, 'cache') };
    const { main } = await import('../run.mjs');
    status({ summary: await main({ e, log, startedAt }) });
  } catch (err) {
    const msg = String(err && err.message || err);
    log('error: ' + msg); status({ error: msg }); process.exitCode = 1;
  } finally { release(); }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--status')) {
    let text = ''; try { text = readFileSync(join(HOME, 'status.txt'), 'utf8'); } catch {}
    console.log(describeStatus(text));
  } else run();
}
