/* Batch 33 offline cache. Caches nothing until the platform is installed (desktop app or "Install"),
   so phone browsers spend no data. Files are stored per content hash: updates fetch only changed files. */
const FILES = {"app-icon.png": "146b0142ec", "arabic-bank.html": "387434118e", "arabic-reference.pdf": "3afc0862bb", "arabic-summary.html": "c0ec5e23fd", "arabic-summary.pdf": "d7a85a916c", "arabic-trainer.html": "3b94c3dc7f", "arcade.html": "51b85d997a", "data-structures-bank.html": "1c56cb84c3", "data-structures-reference.pdf": "2601377d1a", "data-structures-summary.html": "dd375a0b3b", "data-structures-summary.pdf": "dd1582f946", "data-structures-trainer.html": "8fe14dfad0", "icon-512.png": "9f411a754d", "index.html": "a63b081b3f", "information-systems-bank.html": "f52fc1f170", "information-systems-reference.pdf": "75f434027a", "information-systems-summary.html": "400245896f", "information-systems-summary.pdf": "ca41295dfc", "information-systems-trainer.html": "e724a0ac8b", "islamic-thought-bank.html": "34c3d4aa45", "islamic-thought-reference.pdf": "0cbed134ed", "islamic-thought-summary.html": "fbb9f98436", "islamic-thought-summary.pdf": "664f450a59", "islamic-thought-trainer.html": "494cd169f2", "it-principles-bank.html": "40d5d34881", "it-principles-reference.pdf": "29bc1a11cd", "it-principles-summary.html": "1fd35a06b6", "it-principles-summary.pdf": "7be0811643", "it-principles-trainer.html": "5c153ae07e", "linear-algebra-bank.html": "ebf59b7469", "linear-algebra-reference.pdf": "5a9505beef", "linear-algebra-summary.html": "d758a22a98", "linear-algebra-summary.pdf": "61cb52547e", "linear-algebra-trainer.html": "4e615331f5", "management-bank.html": "3801dec06b", "management-reference.pdf": "82decc5fae", "management-summary.html": "a23af4a807", "management-summary.pdf": "83eb91cb48", "management-trainer.html": "ea0785d690", "physics-bank.html": "e8089932c1", "physics-reference.pdf": "747b126e85", "physics-summary.html": "59d961824b", "physics-summary.pdf": "49605f4d79", "physics-trainer.html": "e2ec56c6a7", "programming-methods-bank.html": "5405c01487", "programming-methods-reference.pdf": "7659e0773f", "programming-methods-summary.html": "233541059b", "programming-methods-summary.pdf": "4a8220f51b", "programming-methods-trainer.html": "4605efa723", "python-bank.html": "1889d10e85", "python-reference.pdf": "1081eabad7", "python-summary.html": "cb3becf867", "python-summary.pdf": "02c93ab5c1", "python-trainer.html": "0b17e96d6d", "statistics-bank.html": "1c53caddbf", "statistics-reference.pdf": "3a6e327d9a", "statistics-summary.html": "1897b0a18c", "statistics-summary.pdf": "09a2c6b0e8", "statistics-trainer.html": "ab22d01ff0"};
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
