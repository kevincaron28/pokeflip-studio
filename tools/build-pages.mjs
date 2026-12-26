#!/usr/bin/env node
/* Builds dist/ for Cloudflare Pages: the same files Vercel serves (everything except mobile/, see .vercelignore),
 * plus:
 *  - _headers:     the security headers of vercel.json for every file, except the Content-Security-Policy
 *                  (too long for a _headers line; functions/_middleware.js adds the full set on pages);
 *  - sets/, products/, fr/… and a longer sitemap.xml: one plain page per card set and sealed product (tools/build-set-pages.mjs, docs/SET-PAGES.md);
 *  - _routes.json: where Functions run (the pages, the service worker and /api/*); everything else is static.
 * Cloudflare Pages settings: build command "node tools/build-pages.mjs", output directory "dist".
 * Run locally: node tools/build-pages.mjs && npx wrangler pages dev dist
 */
import {cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {writeSetPages} from './build-set-pages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'dist');
// Not served: the Android project (as on Vercel), server code (api/ runs as a Function, its source is not a page), host code and config, build output, caches, git and CI.
export const SKIP = new Set(['mobile', 'api', 'functions', 'dist', 'node_modules', '.git', '.github', '.vercel', '.wrangler',
  'wrangler.toml', '.vercelignore', '.gitignore', '.gitattributes']);
const SKIP_PATHS = ['tools/.cache'];
export const FUNCTION_ROUTES = ['/', '/index.html', '/privacy', '/privacy.html', '/sw.js', '/api/*'];

// The set pages run no script, so they get a short policy of their own as a static header, not the app's through a Function.
export const SET_PAGES_CSP = "default-src 'none'; img-src 'self' https://assets.tcgdex.net https://tcgplayer-cdn.tcgplayer.com; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests";

export function headerRules(vercel) {
  const all = vercel.headers.find(h => h.source === '/(.*)').headers;
  const lines = ['/*', ...all.filter(h => h.key !== 'Content-Security-Policy').map(h => `  ${h.key}: ${h.value}`)];
  for (const p of ['/sets/*', '/fr/sets/*', '/products/*', '/fr/products/*']) lines.push(p, '  Content-Security-Policy: ' + SET_PAGES_CSP);
  for (const l of lines) if (l.length > 2000) throw new Error('A _headers line is over 2,000 characters: ' + l.slice(0, 60));
  return lines.join('\n') + '\n';
}

function copyTree(from, to, rel = '') {
  for (const name of readdirSync(from)) {
    const r = rel ? rel + '/' + name : name;
    if ((!rel && SKIP.has(name)) || SKIP_PATHS.includes(r) || name.startsWith('.DS_Store')) continue;
    const src = path.join(from, name), dst = path.join(to, name);
    if (statSync(src).isDirectory()) { mkdirSync(dst, {recursive: true}); copyTree(src, dst, r); }
    else cpSync(src, dst);
  }
}

// functions/_security-headers.js: vercel.json's headers as a plain module. The Pages build image bundles
// Functions with wrangler 3, which can't read `import ... with {type: 'json'}` (deploys failed from 27 Nov 2026).
export const HEADERS_MODULE = path.join(ROOT, 'functions', '_security-headers.js');
export function headersModule(vercel) {
  const all = vercel.headers.find(h => h.source === '/(.*)').headers;
  return '/* Generated from vercel.json by tools/build-pages.mjs; edit vercel.json, not this file. */\n'
    + 'export const SECURITY_HEADERS = ' + JSON.stringify(all, null, 1) + ';\n';
}

export function build() {
  if (existsSync(OUT)) rmSync(OUT, {recursive: true, force: true});
  mkdirSync(OUT, {recursive: true});
  copyTree(ROOT, OUT);
  // The set pages must never stop the app from deploying: on a failure the site goes out without them, with its own sitemap.
  try {
    const {pages, skipped} = writeSetPages(OUT);
    console.log(`${pages} set pages written` + (skipped.length ? `; skipped: ${skipped.join('; ')}` : ''));
  } catch (e) { console.error('Set pages not built:', e.message); }
  const vercel = JSON.parse(readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  writeFileSync(path.join(OUT, '_headers'), headerRules(vercel));
  writeFileSync(HEADERS_MODULE, headersModule(vercel));
  writeFileSync(path.join(OUT, '_routes.json'), JSON.stringify({version: 1, include: FUNCTION_ROUTES, exclude: []}, null, 2) + '\n');
  return OUT;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build();
  console.log('Built dist/ for Cloudflare Pages:', readdirSync(OUT).length, 'top-level entries');
}
