// Lets the site open without internet. Always tries the newest file first; only this site's own files are kept.
const BOX = 'rrl-finder-6', FILES = ['./', 'browser.js', 'plan.js', 'account.js', 'cloud.js', 'firebase-config.txt', 'engine.js', 'cite.js', 'summary.js', 'sans.woff2', 'sans-ext.woff2', 'jszip.min.js', 'pdf.min.js', 'pdf.worker.min.js', 'manifest.webmanifest', 'logo-64.png', 'logo-192.png', 'logo-mark.png'];
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(BOX).then(c => c.addAll(FILES))); });
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('rrl-finder-') && n !== BOX).map(n => caches.delete(n)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(BOX).then(b => b.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
