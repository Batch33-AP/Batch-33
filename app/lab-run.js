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

async function start({wasm, input, echo, interactive, clockMs}) {
  outLen = 0;
  let collected = "", errText = "";
  const data = new TextEncoder().encode(input || "");
  const stdin = new W.OpenFile(new W.File(data));
  let askedEmpty = false, needInput = false;
  const read = stdin.fd_read.bind(stdin);
  /* hand the program one line per read, so each value is echoed when the program asks for it,
     like in a terminal */
  stdin.fd_read = function (size) {
    const pos = Number(stdin.file_pos);
    let n = size;
    const nl = data.indexOf(10, pos);
    if (nl >= 0) n = Math.min(size, nl - pos + 1);
    const r = read(n);
    if (r.data && r.data.length === 0) {
      askedEmpty = true;
      if (interactive) { needInput = true; postMessage({type: "need"}); throw new Error("b33-need-input"); }
    } else if (echo && r.data) emit("in", dec.decode(r.data));
    return r;
  };
  const out = new W.ConsoleStdout(b => { const t = dec.decode(b, {stream: true}); if (!echo) collected += t; emit("out", t); });
  const err = new W.ConsoleStdout(b => { const t = dec.decode(b, {stream: true}); errText += t; if (!t.includes("[b33-exception]")) emit("err", t); });
  const wasi = new W.WASI(["main"], [], [stdin, out, err, new W.PreopenDirectory(".", new Map())], {debug: false});
  const imports = Object.assign({}, wasi.wasiImport);
  let inst = null;
  if (clockMs) {
    /* a fixed wall clock for one interactive run, so srand(time(0)) gives the same numbers on every replay */
    const base = BigInt(Math.floor(clockMs)) * 1000000n, t0 = performance.now();
    imports.clock_time_get = (id, precision, ptr) => {
      if (id !== 0) return wasi.wasiImport.clock_time_get(id, precision, ptr);
      new DataView(inst.exports.memory.buffer).setBigUint64(ptr, base + BigInt(Math.floor((performance.now() - t0) * 1e3)) * 1000n, true);
      return 0;
    };
  }
  const t0 = performance.now();
  let code = 0, trap = null;
  try {
    const mod = await WebAssembly.compile(wasm);
    inst = await WebAssembly.instantiate(mod, {wasi_snapshot_preview1: imports});
    code = wasi.start(inst);
  } catch (e) {
    trap = needInput ? null : String(e && e.message || e);
  }
  postMessage({type: "done", ms: Math.round(performance.now() - t0), code, trap, needInput, exception: errText.includes("[b33-exception]"), askedEmpty: askedEmpty && data.length === 0, stdout: collected});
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
