/* Batch 33 code lab: shared engine loader for the lab workers.
   Engine files are downloaded once, kept in the Cache API, and served from there afterwards,
   so the lab works offline after the first run (in the browser and inside the Android app).
   The big binaries are stored gzipped on the site and unpacked here. */
const SIZES = {"clang/bundle.js": 253926, "clang/llvm-resources.tar": 4246570, "clang/llvm.core.wasm": 22500583, "clang/llvm.core2.wasm": 37626, "clang/llvm.core3.wasm": 5458, "clang/llvm.core4.wasm": 787, "pyodide/pyodide-lock.json": 119077, "pyodide/pyodide.asm.mjs": 1250259, "pyodide/pyodide.asm.wasm": 3542444, "pyodide/pyodide.mjs": 17758, "pyodide/python_stdlib.zip": 2545550, "wasi/wasi-shim.mjs": 29169};
const GZ = new Set(["pyodide/pyodide.asm.wasm", "clang/llvm.core.wasm", "clang/llvm-resources.tar"]);
const TYPES = {wasm: "application/wasm", tar: "application/x-tar", zip: "application/zip", json: "application/json", mjs: "text/javascript", js: "text/javascript"};
const CACHE = "b33-lab-engines-py314-clang22";
const origFetch = self.fetch.bind(self);
let BASE = "", onProgress = null;

export function setup(base, progress) {
  BASE = base;
  onProgress = progress;
  self.fetch = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith(BASE)) return getFile(url.slice(BASE.length));
    return origFetch(input, init);
  };
  caches.keys().then(keys => keys.forEach(k => { if (k.startsWith("b33-lab-engines-") && k !== CACHE) caches.delete(k); })).catch(() => {});
}

async function download(rel) {
  const gz = GZ.has(rel);
  const res = await origFetch(BASE + rel + (gz ? ".gz" : ""), {cache: "no-cache"});
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${rel}`);
  const total = SIZES[rel] || 0;
  let done = 0;
  let body = res.body.pipeThrough(new TransformStream({
    transform(chunk, ctl) { done += chunk.byteLength; if (onProgress) onProgress(rel, Math.min(done, total || done), total || done); ctl.enqueue(chunk); }
  }));
  if (gz) body = body.pipeThrough(new DecompressionStream("gzip"));
  const buf = await new Response(body).arrayBuffer();
  const ext = rel.split(".").pop();
  return new Response(buf, {headers: {"content-type": TYPES[ext] || "application/octet-stream"}});
}

export async function getFile(rel) {
  let cache = null;
  try { cache = await caches.open(CACHE); } catch (e) {}
  const key = BASE + rel;
  if (cache) {
    const hit = await cache.match(key);
    if (hit) { if (onProgress) onProgress(rel, SIZES[rel] || 1, SIZES[rel] || 1); return hit; }
  }
  const res = await download(rel);
  if (cache) { try { await cache.put(key, res.clone()); } catch (e) {} }
  return res;
}

/* import an engine module through the cache; import.meta.url is pinned to its real address
   so the module still finds its sibling files */
export async function importCached(rel) {
  const text = await (await getFile(rel)).text();
  const fixed = text.split("import.meta.url").join(JSON.stringify(BASE + rel));
  try {
    return await import(URL.createObjectURL(new Blob([fixed], {type: "text/javascript"})));
  } catch (e) {
    return import(BASE + rel);   /* where blob: modules are not allowed, load it straight from the site */
  }
}

export async function isCached(rels) {
  try {
    const cache = await caches.open(CACHE);
    for (const r of rels) if (!(await cache.match(BASE + r))) return false;
    return true;
  } catch (e) { return false; }
}
