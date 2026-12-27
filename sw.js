const CACHE_VERSION = 'wanikanji-v2026-12-25.1';
// Every app on this origin shares CacheStorage: only ever delete our own caches.
const CACHE_PREFIX = 'wanikanji-';
// data/strokes.json is not listed: only writing practice needs its 1.7 MB. The
// app fetches it while that setting is on, and the fetch handler caches it.
const CORE_ASSETS = [
  '.', 'index.html', 'style.css', 'manifest.json', 'icon.svg', 'CHANGELOG.md',
  'js/kana.js', 'js/grading.js', 'js/srs.js', 'js/speech.js',
  'js/progress.js', 'js/data.js', 'js/notes.js', 'js/sentence-practice.js',
  'js/writing.js', 'js/writing-pad.js', 'js/app.js',
  'data/kanji.json', 'data/radicals.json',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' skips the HTTP cache, so a new release never precaches
  // stale copies of its own files.
  const fresh = CORE_ASSETS.map((url) => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE_VERSION).then((cache) => cache.addAll(fresh)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_VERSION).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

// Stale-while-revalidate for same-origin GETs.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE_VERSION).then(async (cache) => {
      const cached = await cache.match(event.request);
      const network = fetch(event.request)
        .then((response) => { if (response.ok) cache.put(event.request, response.clone()); return response; })
        .catch(() => cached);
      return cached || network;
    })
  );
});
