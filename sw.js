const VERSION = "27b377976e9b345d";
const PREFIX = "map-picker:" + self.registration.scope + ":";
const CACHE = PREFIX + VERSION;
const FILES = ["index.html","style.css","app.js","browser.js","manifest.webmanifest","icon.png",
    "vendor/leaflet.js","vendor/leaflet.css","vendor/transform.js"];
self.addEventListener("install", event => event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting())
));
self.addEventListener("activate", event => event.waitUntil((async () => {
    for (const name of await caches.keys()) {
        if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
})()));
self.addEventListener("fetch", event => {
    const url = new URL(event.request.url);
    if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
    const path = url.href.slice(self.registration.scope.length);
    const file = path === "" ? "index.html" : path;
    if (FILES.includes(file)) event.respondWith(
        caches.open(CACHE).then(async cache => (await cache.match(file)) || fetch(event.request))
    );
});
