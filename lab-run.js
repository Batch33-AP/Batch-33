/* Batch 33 code lab: runs one compiled C++ program (WASI) with the student's input.
   The page ends this worker to stop a program that runs too long. */
import {setup, importCached} from "./lab-loader.js";

const dec = new TextDecoder();
let W = null, ready = null, outLen = 0;
const LIMIT = 200000;

function emit(kind, text) {
  if (!text || outLen > LIMIT) return;
  outLen += text.length;
  if (outLen > LIMIT) text += "\n… (توقفت عن عرض باقي الناتج لأنه طويل جداً)\n";
  postMessage({type: "out", kind, text});
}

async function start({wasm, input, echo}) {
  outLen = 0;
  let collected = "", errText = "";
  const data = new TextEncoder().encode(input || "");
  const file = new W.File(data);
  const stdin = new W.OpenFile(file);
  let askedEmpty = false, lastPos = 0n;
  const read = stdin.fd_read.bind(stdin);
  stdin.fd_read = function (size) {
    const r = read(size);
    if (r.data && r.data.length === 0) askedEmpty = true;
    if (echo && r.data && r.data.length) emit("in", dec.decode(r.data));
    return r;
  };
  const out = new W.ConsoleStdout(b => { const t = dec.decode(b, {stream: true}); if (!echo) collected += t; emit("out", t); });
  const err = new W.ConsoleStdout(b => { const t = dec.decode(b, {stream: true}); errText += t; if (!t.includes("[b33-exception]")) emit("err", t); });
  const wasi = new W.WASI(["main"], [], [stdin, out, err, new W.PreopenDirectory(".", new Map())], {debug: false});
  const t0 = performance.now();
  let code = 0, trap = null;
  try {
    const mod = await WebAssembly.compile(wasm);
    const inst = await WebAssembly.instantiate(mod, {wasi_snapshot_preview1: wasi.wasiImport});
    code = wasi.start(inst);
  } catch (e) {
    trap = String(e && e.message || e);
  }
  postMessage({type: "done", ms: Math.round(performance.now() - t0), code, trap, exception: errText.includes("[b33-exception]"), askedEmpty: askedEmpty && data.length === 0, stdout: collected});
}

onmessage = async e => {
  const m = e.data;
  if (m.type === "init") {
    setup(m.base, () => {});
    ready = importCached("wasi/wasi-shim.mjs").then(mod => { W = mod; postMessage({type: "ready"}); })
      .catch(err => postMessage({type: "fail", text: String(err && err.message || err)}));
  } else if (m.type === "run") {
    await ready;
    if (W) start(m);
  }
};
