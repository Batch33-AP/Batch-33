/* Batch 33 code lab: Python worker (Pyodide). One run at a time; the page ends the worker to stop a run. */
import {setup, importCached} from "./lab-loader.js";

let py = null, ready = null, BASE = "";
const dec = new TextDecoder();
let sink = null, outLen = 0;
const LIMIT = 200000;

function emit(kind, text) {
  if (!text || outLen > LIMIT) return;
  outLen += text.length;
  if (outLen > LIMIT) text += "\n… (توقفت عن عرض باقي الناتج لأنه طويل جداً)\n";
  postMessage({type: "out", kind, text});
}

async function boot() {
  const {loadPyodide} = await importCached("pyodide/pyodide.mjs");
  const asm = await importCached("pyodide/pyodide.asm.mjs");
  py = await loadPyodide({indexURL: BASE + "pyodide/", createPyodideModule: asm.default, fullStdLib: false});
  py.setStdout({write: b => { if (sink) sink("out", dec.decode(b, {stream: true})); return b.length; }});
  py.setStderr({write: b => { if (sink) sink("err", dec.decode(b, {stream: true})); return b.length; }});
  postMessage({type: "ready"});
}

function cleanTraceback(msg) {
  const lines = String(msg).split("\n");
  let start = lines.findIndex(l => /^\s*File "main\.py"/.test(l));
  if (start < 0) return lines.filter(l => l.trim()).slice(-3).join("\n");
  const keep = [];
  for (let i = start; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*File "\/lib\//.test(l)) { i++; while (i < lines.length && /^\s{4}/.test(lines[i]) && !/^\s*File /.test(lines[i])) i++; i--; continue; }
    keep.push(l);
  }
  return keep.join("\n").trim();
}

async function run({code, input, echo, files, interactive, seed}) {
  outLen = 0;
  let collected = "", needInput = false;
  sink = (kind, text) => { if (needInput) return; if (!echo) collected += kind === "out" ? text : ""; emit(kind, text); };
  const lines = input === "" ? [] : String(input).replace(/\r/g, "").split("\n");
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  let askedEmpty = false;
  py.setStdin({stdin: () => {
    if (!lines.length) {
      askedEmpty = true;
      if (interactive && !needInput) { needInput = true; postMessage({type: "need"}); }
      return undefined;
    }
    const v = lines.shift();
    if (echo) emit("in", v + "\n");
    return v;
  }});
  const t0 = performance.now();
  const g = py.globals.get("dict")();
  g.set("__name__", "__main__");
  let error = null;
  try {
    if (files) for (const [n, c] of Object.entries(files)) py.FS.writeFile(n, c);
    /* the same random numbers on every replay of one interactive run */
    if (seed != null) py.runPython(`import random as _b33r\n_b33r.seed(${Number(seed)})\ndel _b33r`, {globals: g});
    await py.runPythonAsync(code, {globals: g, filename: "main.py"});
  } catch (e) {
    error = {type: e.type || e.name || "Error", text: cleanTraceback(e.message || e)};
  } finally {
    try { g.destroy(); } catch (e) {}
  }
  sink = null;
  postMessage({type: "done", ms: Math.round(performance.now() - t0), error: needInput ? null : error, askedEmpty, needInput, stdout: collected});
}

onmessage = async e => {
  const m = e.data;
  if (m.type === "init") {
    BASE = m.base;
    setup(BASE, (file, done, total) => postMessage({type: "progress", file, done, total}));
    ready = boot().catch(err => postMessage({type: "fail", text: String(err && err.message || err)}));
  } else if (m.type === "run") {
    await ready;
    if (py) run(m);
  }
};
