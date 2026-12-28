/* Keeps a copy of the page, so Rotor opens without a network */
const CACHE = 'rotor-0.7.0';
const FILES = [
  './',
  'style.css',
  'core.js',
  'ai.js',
  'pack.js',
  'qr.js',
  'scan.js',
  'vendor/jsqr.js',
  'app.js',
  'icon.png',
  'manifest.webmanifest',
];
FILES.push(...[400, 500, 600].map((w) => `fonts/barlow-latin-${w}-normal.woff2`));
FILES.push(...[500, 600, 700].map((w) => `fonts/barlow-semi-condensed-latin-${w}-normal.woff2`));

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((k) =>
        Promise.all(k.filter((n) => n.startsWith('rotor-') && n !== CACHE).map((n) => caches.delete(n))),
      ),
  ),
);
/* Newest version first, the copy when offline. The model is never cached. */
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/v1/')) return;
  e.respondWith(
    fetch(e.request).catch(
      async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error(),
    ),
  );
});
