// Lõi nhận diện, chạy ở luồng riêng để màn hình không bị khựng.
// Phần gọi thư viện dựa theo web/index.html của tinyasr (Telegram / dkaraush, Apache 2.0), đã sửa cho app này.
"use strict";
let MEM, H = 0, ctl, runTask, x = null, model = 0, S = 0, F = 0, rs = null, fed = 0, lowCpu = 0;
const mem = () => new Uint8Array(MEM.buffer);
function str(p) { if (!p) return null; const m = mem(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); }
const SPIN = 2000;

// ---- chạy nhiều nhân ----
function helperMain() {
  onmessage = ev => {
    const w = ev.data;
    const e = new WebAssembly.Instance(w.mod, { env: { memory: w.memory, now: () => performance.now() / 1000, parallel_for: () => { throw new Error("nested parallel step"); } } }).exports;
    e.__stack_pointer.value = w.top; e.__wasm_init_tls(w.tls);
    postMessage("up");
    const ctl = w.ctl, run = e.tinyasr_web_task; let seen = 0;
    for (;;) {
      for (let k = 0; Atomics.load(ctl, 0) === seen; k++) if (k > w.spin) Atomics.wait(ctl, 0, seen);
      seen = Atomics.load(ctl, 0);
      const n = ctl[1], task = ctl[4], ctx = ctl[5];
      for (;;) { const i = Atomics.add(ctl, 2, 1); if (i >= n) break; run(task, ctx, i); }
      Atomics.add(ctl, 3, 1); Atomics.notify(ctl, 3);
    }
  };
}
function parallel_for(n, task, ctx) {
  ctl[1] = n; ctl[4] = task; ctl[5] = ctx; Atomics.store(ctl, 2, 0); Atomics.store(ctl, 3, 0);
  Atomics.add(ctl, 0, 1); Atomics.notify(ctl, 0);
  for (;;) { const i = Atomics.add(ctl, 2, 1); if (i >= n) break; runTask(task, ctx, i); }
  for (let k = 0, done; (done = Atomics.load(ctl, 3)) < H; k++) if (k > SPIN) Atomics.wait(ctl, 3, done, 1);
}
async function instantiate(m) {
  const now = () => performance.now() / 1000;
  if (m.mt && m.threads > 1 && self.crossOriginIsolated && typeof SharedArrayBuffer === "function") {
    const helpers = []; let src, timeout;
    try {
      MEM = new WebAssembly.Memory({ initial: 1024, maximum: 16384, shared: true });
      ctl = new Int32Array(new SharedArrayBuffer(64));
      const mod = new WebAssembly.Module(m.mt);
      const ex = new WebAssembly.Instance(mod, { env: { memory: MEM, now, parallel_for } }).exports;
      runTask = ex.tinyasr_web_task;
      const STACK = 1 << 20;
      src = URL.createObjectURL(new Blob(["(" + helperMain + ")()"], { type: "text/javascript" }));
      await new Promise((resolve, reject) => {
        let up = 0;
        timeout = setTimeout(() => reject(new Error("helper startup timed out")), 10000);
        for (let k = 1; k < m.threads; k++) {
          const w = new Worker(src);
          helpers.push(w);
          w.onerror = w.onmessageerror = e => { e.preventDefault(); reject(e); };
          w.onmessage = () => { if (++up === m.threads - 1) resolve(); };
          w.postMessage({ mod, memory: MEM, ctl, top: ex.tinyasr_alloc(STACK) + STACK, tls: ex.tinyasr_alloc(ex.__tls_size.value), spin: SPIN });
        }
      });
      H = helpers.length;
      return ex;
    } catch (err) {
      helpers.forEach(w => w.terminate()); runTask = null; H = 0;
      console.warn("tinyasr: dùng một nhân", err);
    } finally { clearTimeout(timeout); if (src) URL.revokeObjectURL(src); }
  }
  const ex = new WebAssembly.Instance(new WebAssembly.Module(m.wasm), { env: { now } }).exports;
  MEM = ex.memory;
  return ex;
}

// ---- bộ nhớ WASM ----
function put(b) { const p = x.tinyasr_alloc(b.length); mem().set(b, p); return [p, b.length]; }
function free([p, n]) { x.tinyasr_dealloc(p, n); }
function withPcm(a, f) {
  const p = x.tinyasr_alloc(a.length * 4);
  new Float32Array(MEM.buffer, p, a.length).set(a);
  try { return f(p); } finally { x.tinyasr_dealloc(p, a.length * 4); }
}
function create(make) {
  const l = put(new TextEncoder().encode("vi\0")), err = x.tinyasr_alloc(512);
  mem()[err] = 0;
  const p = make(l[0], err, 512), e = str(err);
  free(l); x.tinyasr_dealloc(err, 512);
  if (!p) throw new Error(e || "could not start recognition");
  return p;
}

// ---- đổi mọi tần số lấy mẫu về 16 kHz, nối liền giữa các khúc ----
function resampler(rate) {
  if (rate === 16000) return { push: a => a, flush: () => new Float32Array(0) };
  const step = rate / 16000, cut = Math.min(1, 1 / step) * 0.94, half = Math.ceil(16 * Math.max(1, step)), P = 256, taps = 2 * half;
  const tab = new Float32Array((P + 1) * taps);
  for (let ph = 0; ph <= P; ph++) {
    let sum = 0;
    for (let i = 0; i < taps; i++) {
      const d = i - half + 1 - ph / P, w = Math.abs(d) >= half ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * d / half);
      const v = (d === 0 ? 1 : Math.sin(Math.PI * cut * d) / (Math.PI * cut * d)) * w;
      tab[ph * taps + i] = v; sum += v;
    }
    for (let i = 0; i < taps; i++) tab[ph * taps + i] /= sum;
  }
  let buf = new Float32Array(half - 1), pos = half - 1;
  const push = a => {
    const b = new Float32Array(buf.length + a.length); b.set(buf); b.set(a, buf.length);
    const out = new Float32Array(Math.max(0, Math.ceil((b.length - half - pos) / step) + 1)); let n = 0;
    while (pos + half < b.length) {
      const k = Math.floor(pos), row = Math.round((pos - k) * P) * taps, o = k - half + 1; let s = 0;
      for (let i = 0; i < taps; i++) s += b[o + i] * tab[row + i];
      out[n++] = s; pos += step;
    }
    const drop = Math.max(0, Math.floor(pos) - half + 1);
    buf = b.slice(drop); pos -= drop;
    return out.subarray(0, n);
  };
  return { push, flush: () => push(new Float32Array(half + 1)) };
}

function endAll() {
  if (S) { x.tinyasr_session_free(S); S = 0; }
  if (F) { x.tinyasr_file_free(F); F = 0; }
  rs = null; fed = 0;
}
function pushLive(a) {
  if (!a.length) return;
  const t = performance.now(), ev = JSON.parse(str(withPcm(a, p => x.tinyasr_session_push(S, p, a.length))));
  fed += a.length;
  postMessage({ type: "events", ev, done: fed / 16000, ms: performance.now() - t });
}
function drainFile() {
  for (let r; (r = x.tinyasr_file_next(F));) postMessage({ type: "events", ev: [{ type: "commit", words: JSON.parse(str(r)) }] });
}
function pushFile(a) {
  for (let o = 0; o < a.length; o += 80000) {
    const c = a.subarray(o, Math.min(o + 80000, a.length));
    withPcm(c, p => x.tinyasr_file_push(F, p, c.length)); fed += c.length; drainFile();
  }
}
async function handle(m) {
  if (m.type === "init") {
    x = await instantiate(m);
    const a = put(new Uint8Array(m.model)), v = put(new Uint8Array(m.vad)), err = x.tinyasr_alloc(256);
    model = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 256);
    free(a); free(v);
    const e = str(err); x.tinyasr_dealloc(err, 256);
    if (!model) throw new Error(e || "could not load the model");
    const pb = put(new Uint8Array(m.para)), pe = x.tinyasr_alloc(256);
    x.tinyasr_set_para(model, pb[0], pb[1], pe, 256);
    free(pb); x.tinyasr_dealloc(pe, 256);
    if (H) x.tinyasr_set_parallel_for(model, x.tinyasr_web_parallel_for(), 0, H + 1);
    postMessage({ type: "ready", threads: H + 1 });
  } else if (m.type === "start") {
    endAll(); rs = resampler(m.rate); lowCpu = m.low ? 1 : 0;
    S = create((l, err, n) => x.tinyasr_session_new(model, l, x.tinyasr_clock(), lowCpu ? 1 : 0, lowCpu, err, n));
  } else if (m.type === "audio") {
    if (S) pushLive(rs.push(m.x));
  } else if (m.type === "stop") {
    if (S) { pushLive(rs.flush()); postMessage({ type: "events", ev: JSON.parse(str(x.tinyasr_session_finish(S))), done: fed / 16000, ms: 0 }); }
    endAll(); postMessage({ type: "stopped" });
  } else if (m.type === "fstart") {
    endAll(); rs = resampler(m.rate);
    F = create((l, err, n) => x.tinyasr_file_new(model, l, 1, err, n));
  } else if (m.type === "fchunk") {
    if (F) pushFile(rs.push(m.x));
    postMessage({ type: "fack" });
  } else if (m.type === "fend") {
    if (F) { pushFile(rs.flush()); x.tinyasr_file_finish(F); drainFile(); }
    endAll(); postMessage({ type: "fdone" });
  } else if (m.type === "cancel") { endAll(); postMessage({ type: "cancelled" }); }
}
let q = Promise.resolve();  // làm lần lượt từng việc, không chen ngang
onmessage = ev => { q = q.then(() => handle(ev.data)).catch(err => postMessage({ type: "error", on: ev.data.type, text: String(err && err.message || err) })); };
