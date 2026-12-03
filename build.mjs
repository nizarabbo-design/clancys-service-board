import * as esbuild from "esbuild";
import { cpSync, rmSync, readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
rmSync("dist", { recursive: true, force: true });
cpSync("public", "dist", { recursive: true });
await esbuild.build({ entryPoints: ["src/app.js"], bundle: true, splitting: true, format: "esm", outdir: "dist", minify: true, target: ["es2020", "safari15.4"] });
const walk = d => readdirSync(d).flatMap(f => statSync(`${d}/${f}`).isDirectory() ? walk(`${d}/${f}`) : [`${d}/${f}`]);
const files = walk("dist").filter(f => !f.endsWith("_headers")).sort();
const hash = createHash("sha256"); files.forEach(f => hash.update(readFileSync(f)));
const version = hash.digest("hex").slice(0, 10);
const list = ["./", ...files.map(f => f.slice(5)).filter(f => f !== "config.js")];
writeFileSync("dist/sw.js", `// Online: always the newest files. Offline or very slow: the saved copy.
const CACHE = "clancys-${version}", FILES = ${JSON.stringify([...list, "config.js"])};
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("clancys-") && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(r, { ignoreSearch: true });
    // Settings file: newest when online. Everything else: the saved copy of this version,
    // so the app opens at once on bad Wi-Fi and never mixes old and new files.
    if (new URL(r.url).pathname.endsWith("/config.js")) {
      const net = fetch(r, { cache: "no-cache" }).then(res => { if (!res.ok) throw 0; cache.put(r, res.clone()); return res; });
      return saved ? Promise.race([net, new Promise(ok => setTimeout(() => ok(saved), 3000))]).catch(() => saved) : net;
    }
    return saved || fetch(r);
  })());
});
`);
console.log("built", version);
