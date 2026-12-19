/* Batch 33 offline cache. Caches nothing until the platform is installed (desktop app or "Install"),
   so phone browsers spend no data. Files are stored per content hash: updates fetch only changed files. */
const FILES = {"app-icon.png": "146b0142ec", "arabic-bank.html": "d0ec1460b8", "arabic-reference.pdf": "3afc0862bb", "arabic-summary.html": "fbdb3ac761", "arabic-summary.pdf": "d7a85a916c", "arabic-trainer.html": "bfe8c6693b", "arcade.html": "70801de4b3", "data-structures-bank.html": "b4f1fe87e6", "data-structures-reference.pdf": "2601377d1a", "data-structures-summary.html": "f0042e5bb9", "data-structures-summary.pdf": "dd1582f946", "data-structures-trainer.html": "f2b5120b3f", "icon-512.png": "9f411a754d", "index.html": "fa70bd0231", "information-systems-bank.html": "3c3864a564", "information-systems-reference.pdf": "75f434027a", "information-systems-summary.html": "06154f3547", "information-systems-summary.pdf": "ca41295dfc", "information-systems-trainer.html": "2e0484c20d", "islamic-thought-bank.html": "eee94e853f", "islamic-thought-reference.pdf": "0cbed134ed", "islamic-thought-summary.html": "f0b57d4c47", "islamic-thought-summary.pdf": "664f450a59", "islamic-thought-trainer.html": "37eedc3e1b", "it-principles-bank.html": "d46b9178d1", "it-principles-reference.pdf": "29bc1a11cd", "it-principles-summary.html": "00e314abff", "it-principles-summary.pdf": "7be0811643", "it-principles-trainer.html": "4c6fca3233", "linear-algebra-bank.html": "f497a5db0e", "linear-algebra-reference.pdf": "5a9505beef", "linear-algebra-summary.html": "56e34e54c2", "linear-algebra-summary.pdf": "61cb52547e", "linear-algebra-trainer.html": "6430b80658", "management-bank.html": "1257cab271", "management-reference.pdf": "82decc5fae", "management-summary.html": "68f941f6da", "management-summary.pdf": "83eb91cb48", "management-trainer.html": "930b03bc30", "physics-bank.html": "b77d2dae6d", "physics-reference.pdf": "747b126e85", "physics-summary.html": "7deda5727d", "physics-summary.pdf": "49605f4d79", "physics-trainer.html": "c8e2858ac5", "programming-methods-bank.html": "e8c01c941d", "programming-methods-reference.pdf": "7659e0773f", "programming-methods-summary.html": "82d0180c24", "programming-methods-summary.pdf": "4a8220f51b", "programming-methods-trainer.html": "92647f606e", "python-bank.html": "09b5fa20a0", "python-reference.pdf": "1081eabad7", "python-summary.html": "abedd2624e", "python-summary.pdf": "02c93ab5c1", "python-trainer.html": "25712ce6b7", "statistics-bank.html": "cbe9dcfec5", "statistics-reference.pdf": "3a6e327d9a", "statistics-summary.html": "38a0c0ba35", "statistics-summary.pdf": "09a2c6b0e8", "statistics-trainer.html": "0c6a069cbe"};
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
  if (!f) return;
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
