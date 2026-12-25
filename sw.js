/* Batch 33 offline cache. Caches nothing until the platform is installed (desktop app or "Install"),
   so phone browsers spend no data. Files are stored per content hash: updates fetch only changed files. */
const FILES = {"app-icon.png": "146b0142ec", "arabic-bank.html": "f6178e58aa", "arabic-reference.pdf": "3afc0862bb", "arabic-summary.html": "c973e62cab", "arabic-summary.pdf": "d7a85a916c", "arabic-trainer.html": "b876b00f6b", "arcade.html": "57494184ac", "data-structures-bank.html": "ffa8a4ee26", "data-structures-reference.pdf": "2601377d1a", "data-structures-summary.html": "9f42c27a01", "data-structures-summary.pdf": "dd1582f946", "data-structures-trainer.html": "5b76a03cbe", "english-bank.html": "ea30594622", "english-reference.pdf": "fcee86c0c8", "english-summary.html": "24462dc009", "english-summary.pdf": "e2f74921e3", "english-trainer.html": "79fed127bf", "icon-512.png": "9f411a754d", "index.html": "3bde109c17", "information-systems-bank.html": "3c8bfc1cc1", "information-systems-reference.pdf": "75f434027a", "information-systems-summary.html": "08547016ee", "information-systems-summary.pdf": "ca41295dfc", "information-systems-trainer.html": "17803f46aa", "islamic-thought-bank.html": "139602db4e", "islamic-thought-reference.pdf": "0cbed134ed", "islamic-thought-summary.html": "edd6036c31", "islamic-thought-summary.pdf": "664f450a59", "islamic-thought-trainer.html": "31bb547a48", "it-principles-bank.html": "585d52dbb9", "it-principles-reference.pdf": "29bc1a11cd", "it-principles-summary.html": "3c2e3c0d27", "it-principles-summary.pdf": "7be0811643", "it-principles-trainer.html": "8461e2dc1c", "lab-cc.js": "80e1c217d6", "lab-loader.js": "a878e3c66b", "lab-py.js": "b7a9d05159", "lab-run.js": "0b68adba7a", "lab.html": "da3bc92877", "linear-algebra-bank.html": "ce3c1a67e4", "linear-algebra-reference.pdf": "5a9505beef", "linear-algebra-summary.html": "eedffab2e6", "linear-algebra-summary.pdf": "61cb52547e", "linear-algebra-trainer.html": "9ab01e04c8", "logic-bank.html": "d9c6082044", "logic-reference.pdf": "f93e1e5403", "logic-summary.html": "d3c6d0acaa", "logic-summary.pdf": "a9a20049d3", "logic-trainer.html": "c875eaf74b", "management-bank.html": "e35fb907b3", "management-reference.pdf": "82decc5fae", "management-summary.html": "ce387117d5", "management-summary.pdf": "83eb91cb48", "management-trainer.html": "0658220183", "physics-bank.html": "c8ba1ff083", "physics-reference.pdf": "3889520fc9", "physics-summary.html": "8cbc65c11c", "physics-summary.pdf": "f0861fc388", "physics-trainer.html": "8a44634c61", "programming-methods-bank.html": "153e3d7b4c", "programming-methods-reference.pdf": "7659e0773f", "programming-methods-summary.html": "4519728b4e", "programming-methods-summary.pdf": "4a8220f51b", "programming-methods-trainer.html": "6b4f2b6f78", "python-bank.html": "6c8a3c4d8c", "python-reference.pdf": "1081eabad7", "python-summary.html": "bfbdae49f6", "python-summary.pdf": "02c93ab5c1", "python-trainer.html": "7d9d7bb391", "statistics-bank.html": "6c9e8eaf5e", "statistics-reference.pdf": "3a6e327d9a", "statistics-summary.html": "a19cb12b18", "statistics-summary.pdf": "09a2c6b0e8", "statistics-trainer.html": "7c019585f7"};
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
