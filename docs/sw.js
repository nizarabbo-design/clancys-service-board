// Online: always the newest files. Offline or very slow: the saved copy.
const CACHE = "clancys-0750bd4840", FILES = ["./","app.js","chunk-BMAKBWPX.js","fonts/i400.woff2","fonts/i500.woff2","fonts/i600.woff2","fonts/i700.woff2","fonts/ix400.woff2","fonts/ix500.woff2","fonts/ix600.woff2","fonts/ix700.woff2","fonts/s600.woff2","fonts/s700.woff2","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable.png","index.html","manifest.webmanifest","styles.css","team-4ZTZTNFU.js","config.js"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("clancys-") && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(r, { ignoreSearch: true });
    const net = fetch(r, { cache: "no-cache" }).then(res => { if (res.ok) cache.put(r, res.clone()); return res; });
    if (!saved) return net;
    return Promise.race([net.then(res => res.ok ? res : saved), new Promise(ok => setTimeout(() => ok(saved), 3000))]).catch(() => saved);
  })());
});
