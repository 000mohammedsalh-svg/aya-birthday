/**
 * Service Worker للعمل دون إنترنت (Offline-First PWA)
 * يتيح فتح الصفحة الرئيسية والمناسبات وركن الألعاب ولعبة الدومينو دون اتصال بالإنترنت
 */
const CACHE_NAME = "aya-hub-offline-v5";
const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./config.js",
  "./messages.js",
  "./events.js",
  "./events.html",
  "./events.css",
  "./events-page.js",
  "./app.js",
  "./icon.svg",
  "./manifest.json",
  "./games/index.html",
  "./games/games.css",
  "./games/storage.js",
  "./games/hub.js",
  "./games/vendor/three.min.js",
  "./games/avatar3d.js",
  "./games/characters.html",
  "./games/characters.js",
  "./games/domino.html",
  "./games/domino.css",
  "./games/domino-ai.js",
  "./games/domino.js",
  "./games/dont-press.html",
  "./games/dont-press.css",
  "./games/dont-press-data.js",
  "./games/dont-press.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // استراتيجية Network-First لملفات HTML/JS/CSS مع رجوع فوري للكاش عند انقطاع الإنترنت
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match("./index.html")))
  );
});
