/* Security headers on Cloudflare Pages, read from vercel.json so both hosts send the same ones.
 * Why a Function: Pages' _headers file allows at most 2,000 characters per line, and Cardstead's
 * Content-Security-Policy (it lists every shop the restock checks may call) is longer. _headers still
 * carries the short headers for every static file; this middleware runs only for the paths in
 * _routes.json (the pages, the service worker and /api/*), where a CSP matters, so ordinary static files
 * stay free and unlimited and only these requests count toward the Workers free plan (100,000 a day). */
import {SECURITY_HEADERS} from './_security-headers.js';

export {SECURITY_HEADERS};

const SITE = 'https://cardstead.kcaron.top/';

/* The home page is one file for both languages: ui-i18n.js shows French for ?lang=fr. Search engines need the
 * French address to name itself as canonical, or they fold it into the English page and never index it. So for
 * GET /?lang=fr (or /index.html?lang=fr) the head says French: lang="fr", canonical and og:url at /?lang=fr,
 * og:locale fr_CA. Every other request is passed through untouched. */
export function frenchHome(html) {
  return html
    .replace('<html lang="en">', '<html lang="fr">')
    .replace(`<link rel="canonical" href="${SITE}">`, `<link rel="canonical" href="${SITE}?lang=fr">`)
    .replace(`<meta property="og:url" content="${SITE}">`, `<meta property="og:url" content="${SITE}?lang=fr">`)
    .replace('<meta property="og:locale" content="en_CA"><meta property="og:locale:alternate" content="fr_CA">',
      '<meta property="og:locale" content="fr_CA"><meta property="og:locale:alternate" content="en_CA">');
}

function isFrenchHome(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  const url = new URL(request.url);
  return (url.pathname === '/' || url.pathname === '/index.html') && url.searchParams.get('lang') === 'fr';
}

export async function onRequest({request, next}) {
  const res = await next();
  let out = new Response(res.body, res);
  if (request && isFrenchHome(request) && res.status === 200 && (res.headers.get('Content-Type') || '').includes('text/html')) {
    const html = frenchHome(await res.text());
    out = new Response(request.method === 'HEAD' ? null : html, res);
    out.headers.delete('Content-Length');
    out.headers.delete('ETag');
  }
  for (const {key, value} of SECURITY_HEADERS) out.headers.set(key, value);
  return out;
}
