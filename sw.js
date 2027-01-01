// Caches the app's own files so it opens offline. Data requests to Google are never cached.
const CACHE = 'pockets-v16';
const SHELL = ['./', './manifest.webmanifest',
  './icons/favicon-64.png', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Network first for the app's files, so updates show up. On a slow or missing connection the saved copy opens
// instead, and the new one is kept for next time.
const PATIENCE = 2000;

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Any page address opens the app itself.
  const saved = async () => (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? caches.match('./') : undefined);
  // GitHub lets browsers reuse a file for 10 minutes; no-cache checks for a newer one every time.
  const fresh = fetch(req, { cache: 'no-cache' }).then((res) => ({ res, copy: res.ok ? res.clone() : null }));
  event.waitUntil(fresh.then(({ copy }) => copy && caches.open(CACHE).then((c) => c.put(req, copy))).catch(() => {}));
  // An error page never replaces a working saved copy.
  const answer = fresh.then(async ({ res }) => (res.ok ? res : (await saved()) || res));
  const late = new Promise((done) => setTimeout(done, PATIENCE)).then(saved).then((hit) => hit || answer);
  event.respondWith(Promise.race([answer, late]).catch(async () => (await saved()) || Response.error()));
});
