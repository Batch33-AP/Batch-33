/* Batch 33 code lab: C++ compiler worker (Clang/LLD built for WebAssembly by the YoWASP project).
   Compiles main.cpp to a WASI program; the page runs it in a separate worker (lab-run.mjs). */
import {setup, importCached} from "./lab-loader.js";

let clang = null, ready = null;
const dec = new TextDecoder();
/* the compiler's C++ library is built without exception support: these stubs let programs that use
   the standard containers link, and turn a throw into a clear message instead of a link error */
const RT = `#include <cstddef>
#include <cstdlib>
#include <cstdio>
extern "C" void* __cxa_allocate_exception(size_t n) { return malloc(n); }
extern "C" void __cxa_free_exception(void* p) { free(p); }
extern "C" [[noreturn]] void __cxa_throw(void*, void*, void (*)(void*)) { fputs("\\n[b33-exception]\\n", stderr); fflush(stderr); abort(); }
`;

async function boot() {
  const mod = await importCached("clang/bundle.js");
  clang = mod.runClang;
  /* warm up: the first call loads and compiles the 74 MB compiler */
  try { await clang(["clang++", "-c", "w.cpp", "-o", "w.o"], {"w.cpp": "int main(){return 0;}"}, {stdout: () => {}, stderr: () => {}}); } catch (e) {}
  postMessage({type: "ready"});
}

async function compile({code, id}) {
  const t0 = performance.now();
  let log = "";
  const take = b => { if (b) log += dec.decode(b, {stream: true}); };
  try {
    const out = await clang(["clang++", "-std=c++17", "-O1", "-Wall", "-Wno-unused-variable", "-Wno-unused-but-set-variable", "-fno-color-diagnostics",
      "main.cpp", "rt.cpp", "-o", "main.wasm"], {"main.cpp": code, "rt.cpp": RT}, {stdout: take, stderr: take});
    const wasm = out && out["main.wasm"];
    if (!wasm) throw new Error("no output");
    const buf = wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength);
    postMessage({type: "compiled", id, wasm: buf, log, ms: Math.round(performance.now() - t0)}, [buf]);
  } catch (e) {
    postMessage({type: "cerror", id, log: log || String(e && e.message || e), ms: Math.round(performance.now() - t0)});
  }
}

onmessage = async e => {
  const m = e.data;
  if (m.type === "init") {
    setup(m.base, (file, done, total) => postMessage({type: "progress", file, done, total}));
    ready = boot().catch(err => postMessage({type: "fail", text: String(err && err.message || err)}));
  } else if (m.type === "compile") {
    await ready;
    if (clang) compile(m);
  }
};
