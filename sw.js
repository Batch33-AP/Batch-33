/* Batch 33 offline cache. Caches nothing until the platform is installed (desktop app or "Install"),
   so phone browsers spend no data. Files are stored per content hash: updates fetch only changed files. */
const FILES = {"app-icon.png": "146b0142ec", "arabic-bank.html": "557487c181", "arabic-reference.pdf": "3afc0862bb", "arabic-summary.html": "5f80ee4000", "arabic-summary.pdf": "d7a85a916c", "arabic-trainer.html": "a52359b70b", "arcade.html": "57494184ac", "data-structures-bank.html": "d2cc7df3e1", "data-structures-reference.pdf": "2601377d1a", "data-structures-summary.html": "d44b4935ca", "data-structures-summary.pdf": "dd1582f946", "data-structures-trainer.html": "7d01d776f8", "english-bank.html": "a447e4966a", "english-reference.pdf": "fcee86c0c8", "english-summary.html": "3b52faac4a", "english-summary.pdf": "e2f74921e3", "english-trainer.html": "7b714605fb", "icon-512.png": "9f411a754d", "index.html": "1370290c5f", "information-systems-bank.html": "b8ac71729c", "information-systems-reference.pdf": "75f434027a", "information-systems-summary.html": "7716ae7051", "information-systems-summary.pdf": "ca41295dfc", "information-systems-trainer.html": "5b8fc78d95", "islamic-thought-bank.html": "ad11bdf3ce", "islamic-thought-reference.pdf": "dadc0b0283", "islamic-thought-summary.html": "ae3ea95d97", "islamic-thought-summary.pdf": "109fc48e08", "islamic-thought-trainer.html": "f17a6405c6", "it-principles-bank.html": "e6375b7100", "it-principles-reference.pdf": "29bc1a11cd", "it-principles-summary.html": "aed914aa23", "it-principles-summary.pdf": "7be0811643", "it-principles-trainer.html": "0d9b8300fe", "lab-cc.js": "80e1c217d6", "lab-loader.js": "a878e3c66b", "lab-py.js": "b7a9d05159", "lab-run.js": "0b68adba7a", "lab.html": "30a0d95bfe", "linear-algebra-bank.html": "2edcb76395", "linear-algebra-reference.pdf": "bfe03fa246", "linear-algebra-summary.html": "c82b32f17d", "linear-algebra-summary.pdf": "0e55e81ab6", "linear-algebra-trainer.html": "26ac4c90dd", "logic-bank.html": "c5bbeca9ec", "logic-reference.pdf": "f93e1e5403", "logic-summary.html": "916ea01f87", "logic-summary.pdf": "a9a20049d3", "logic-trainer.html": "84a8d05e19", "management-bank.html": "adca21bd7c", "management-reference.pdf": "82decc5fae", "management-summary.html": "0b09877b63", "management-summary.pdf": "83eb91cb48", "management-trainer.html": "5d05c64090", "physics-bank.html": "e434dbb93c", "physics-reference.pdf": "3889520fc9", "physics-summary.html": "547619dab6", "physics-summary.pdf": "11d0bb4935", "physics-trainer.html": "7122469809", "programming-methods-bank.html": "ed27c4541c", "programming-methods-reference.pdf": "7659e0773f", "programming-methods-summary.html": "a3364b3766", "programming-methods-summary.pdf": "4a8220f51b", "programming-methods-trainer.html": "2f486ca4ce", "python-bank.html": "a9f713ea21", "python-reference.pdf": "1081eabad7", "python-summary.html": "e93305dca6", "python-summary.pdf": "02c93ab5c1", "python-trainer.html": "a618f7fe25", "statistics-bank.html": "4a299eb3ce", "statistics-reference.pdf": "5075352c33", "statistics-summary.html": "f3ff8ae359", "statistics-summary.pdf": "aa2af84b7f", "statistics-trainer.html": "d8de395f38"};
const CACHE = "b33-offline", META = "b33-meta";
const key = f => f + "?v=" + FILES[f];
const scopePath = () => new URL("./", self.registration.scope).pathname;
const nameOf = url => { const u = new URL(url); if (u.origin !== location.origin || !u.pathname.startsWith(scopePath())) return null; const p = decodeURIComponent(u.pathname.slice(scopePath().length)); return p === "" ? "index.html" : p; };
async function full() { return !!(await (await caches.open(META)).match("full")); }
async function cacheAll(first) {
  const c = await caches.open(CACHE);
  for (const f of Object.keys(FILES)) {
    if (await c.match(key(f))) continue;
    try { const r = await fetch(f, {cache: "reload"}); if (r.ok) await c.put(key(f), r); } catch (e) {}
  }
  const want = new Set(Object.keys(FILES).map(f => new URL(key(f), self.registration.scope).href));
  for (const req of await c.keys()) { const u = new URL(req.url); if (u.search.startsWith("?v=") && !want.has(req.url)) await c.delete(req); }
  (await self.clients.matchAll()).forEach(cl => cl.postMessage({type: "cached", first}));
}
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil((async () => { if (await full()) await cacheAll(false); })()); });
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("message", e => {
  if (e.data !== "cache-all") return;
  e.waitUntil((async () => { const m = await caches.open(META), was = await m.match("full"); await m.put("full", new Response("1")); await cacheAll(!was); })());
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const f = nameOf(e.request.url);
  if (!f || f.startsWith("lab-engines/")) return;   /* the code lab caches its engines itself */
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (FILES[f]) {
      const hit = await c.match(key(f));
      if (hit) return hit;
      try { const r = await fetch(e.request); if (r.ok && await full()) c.put(key(f), r.clone()); return r; }
      catch (err) { return (e.request.mode === "navigate" && await c.match(key("index.html"))) || Response.error(); }
    }
    /* site-config.json, sheets and anything new: network first, cached copy when offline */
    try { const r = await fetch(e.request); if (r.ok && await full()) c.put(f, r.clone()); return r; }
    catch (err) { return (await c.match(f)) || Response.error(); }
  })());
});
