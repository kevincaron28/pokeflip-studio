// Assembles mobile/www: the website files, vendored third-party libraries (so the app works offline,
// no CDN), and the native overlay. The website itself is NOT modified; index.html is rewritten in www only.
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), mobile = resolve(here, '..'), repo = resolve(mobile, '..'), out = join(mobile, 'www');
const nm = (...p) => join(mobile, 'node_modules', ...p);

export function buildIndex(html) {
  const swap = (re, repl, what) => { if (!re.test(html)) throw new Error('index.html: expected script not found: ' + what); html = html.replace(re, repl); };
  // The native bridge (with the app-only banner ads and the "Remove ads" purchase, and whether this build has app push) loads before every page script.
  swap(/<\/main>/, '</main><script src="./fcm-config.js" defer></script><script src="./native-bridge.js" defer></script><script src="./native-billing.js" defer></script><script src="./native-ads.js" defer></script>', 'end of main');
  swap(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[^"]+"[^>]*>\s*<\/script>/, '<script src="./vendor/supabase.min.js" defer></script>', 'supabase');
  if (/https:\/\/cdn\.jsdelivr\.net/.test(html)) throw new Error('index.html still references the CDN');
  return html;
}

export function shellFiles(swSource) { // the same file list the PWA service worker caches
  const m = swSource.match(/const SHELL=\[([^\]]+)\]/); if (!m) throw new Error('SHELL list not found in sw.js');
  return [...m[1].matchAll(/'\.\/([^']+)'/g)].map(x => x[1]).filter(f => f && f !== 'index.html');
}

export function build() {
  rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'vendor'), { recursive: true });
  for (const f of shellFiles(readFileSync(join(repo, 'sw.js'), 'utf8'))) { const src = join(repo, f); if (!existsSync(src)) throw new Error('missing web file ' + f); cpSync(src, join(out, f)); }
  writeFileSync(join(out, 'index.html'), buildIndex(readFileSync(join(repo, 'index.html'), 'utf8')));
  // Native only: the website has no ad or billing code (the banner, its consent check and the purchase live in this overlay).
  for (const f of ['native-bridge.js', 'native-billing.js', 'native-ads.js']) cpSync(join(here, '..', 'web-overlay', f), join(out, f));
  // App push stays off until the owner adds Firebase's google-services.json (docs/DROPS-PUSH.md).
  const fcm = existsSync(join(here, '..', 'android', 'app', 'google-services.json'));
  writeFileSync(join(out, 'fcm-config.js'), `window.CARDSTEAD_FCM=${fcm};\n`);
  cpSync(nm('@supabase', 'supabase-js', 'dist', 'umd', 'supabase.js'), join(out, 'vendor', 'supabase.min.js'));
  const size = d => readdirSync(d).reduce((a, f) => { const p = join(d, f); return a + (statSync(p).isDirectory() ? size(p) : statSync(p).size); }, 0);
  console.log('www ready: ' + (size(out) / 1048576).toFixed(1) + ' MB');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) build();
