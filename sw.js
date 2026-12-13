// Offline shell: cache-first for our own files, network-only for rate APIs.
// Bump VERSION whenever any file below changes, or phones keep the old copy.
const VERSION = 'otoku-2';
const FILES = [
  './', 'index.html', 'app.css', 'app.js', 'calc.js', 'manifest.webmanifest',
  'icon.svg', 'icon-180.png', 'icon-512.png',
  'fonts/IBMPlexSans_400Regular.ttf', 'fonts/IBMPlexSans_600SemiBold.ttf',
  'fonts/IBMPlexSansJP_700Bold-otoku.ttf', 'fonts/IBMPlexMono_400Regular.ttf', 'fonts/IBMPlexMono_600SemiBold.ttf',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true })
    .then((hit) => hit || (e.request.mode === 'navigate' ? caches.match('index.html') : null))
    .then((hit) => hit || fetch(e.request)));
});
