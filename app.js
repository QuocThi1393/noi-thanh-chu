// Nói thành chữ: phần điều khiển màn hình. Nhận diện nằm ở engine.js, đọc file âm thanh nằm ở media.js.
const VER = "1.0.0";
const MODEL = { name: "noi-tiengviet-1", parts: ["vi-1.bin", "vi-2.bin"], bytes: 36794081, sha: "3181dd5e2382c447fb09e204b90dd43f5cf93d44dab32ee20bb2b162cee139bb" };
const $ = i => document.getElementById(i), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const icon = n => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), u = document.createElementNS("http://www.w3.org/2000/svg", "use"); u.setAttribute("href", "#i-" + n); s.append(u); s.setAttribute("aria-hidden", "true"); return s; };
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const root = document.documentElement;

// ---------- tùy chọn ----------
const opt = Object.assign({ save: "both", limit: 15, awake: true, autocopy: false, theme: "light", lite: false }, (() => { try { return JSON.parse(localStorage.getItem("noi.opt")) || {}; } catch { return {}; } })());
const keepOpt = () => { try { localStorage.setItem("noi.opt", JSON.stringify(opt)); } catch {} };
const flag = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };
const darkMq = matchMedia("(prefers-color-scheme: dark)");
function look() {
  const d = opt.theme === "dark" || (opt.theme === "auto" && darkMq.matches);
  root.dataset.theme = d ? "dark" : "light"; root.classList.toggle("lite", opt.lite);
  document.querySelector("meta[name=theme-color]").content = d ? "#07080D" : "#F4F2EE";
}
look(); darkMq.addEventListener("change", look);

// ---------- kho trên máy ----------
const db = new Promise((ok, no) => {
  const r = indexedDB.open("noi-thanh-chu", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("recs", { keyPath: "id" }); r.result.createObjectStore("audio"); r.result.createObjectStore("model"); r.result.createObjectStore("tmp", { autoIncrement: true }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function tx(store, mode, f) {
  const d = await db;
  return new Promise((ok, no) => { const t = d.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); });
}
const recs = { all: () => tx("recs", "readonly", s => s.getAll()), get: id => tx("recs", "readonly", s => s.get(id)), put: r => tx("recs", "readwrite", s => s.put(r)), del: id => tx("recs", "readwrite", s => s.delete(id)) };
const audio = { get: k => tx("audio", "readonly", s => s.get(k)), put: (k, b) => tx("audio", "readwrite", s => s.put(b, k)), del: k => tx("audio", "readwrite", s => s.delete(k)) };
const akey = (id, i) => id + "/" + i;

// ---------- chữ ----------
const fmt = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s % 60).padStart(2, "0"); };
const longT = s => s < 60 ? Math.round(s) + " giây" : s < 3600 ? Math.round(s / 60) + " phút" : Math.floor(s / 3600) + " giờ " + Math.round(s % 3600 / 60) + " phút";
const isBreak = w => /^\s*\n/.test(w.text);
const join = ws => ws.reduce((a, w) => a + (isBreak(w) ? "" : (a && !w.join ? " " : "") + w.text), "");
// gom chữ thành đoạn: theo chỗ xuống dòng của bộ nhận diện, đoạn quá dài thì cắt ở cuối câu
function toParas(ws, add = 0) {
  const out = []; let cur = [];
  const end = () => { if (cur.length) out.push({ t: +(cur[0].start + add).toFixed(2), text: join(cur) }); cur = []; };
  for (const w of ws) { if (isBreak(w)) { end(); continue; } cur.push(w); if (cur.length >= 55 && /[.?!…]$/.test(w.text)) end(); }
  end(); return out;
}
const recText = r => r.parts.map(p => p.paras.map(a => a.text).join("\n\n")).filter(Boolean).join("\n\n");
const dur = r => r.parts.reduce((a, p) => a + p.dur, 0);
const nameOf = t => { const s = t.replace(/\s+/g, " ").trim(), c = s.split(/(?<=[.?!])\s/)[0]; const k = (c.length < 12 ? s : c).slice(0, 52); return k.length < s.length && !/[.?!]$/.test(k) ? k.replace(/\s\S*$/, "") + "…" : k.replace(/\.$/, ""); };
const when = t => { const d = new Date(t), n = new Date(), y = new Date(n); y.setDate(n.getDate() - 1); const hm = d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }); return d.toDateString() === n.toDateString() ? "Hôm nay " + hm : d.toDateString() === y.toDateString() ? "Hôm qua " + hm : d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }) + " " + hm; };
const mb = b => b < 1e5 ? "dưới 0,1 MB" : (b / 1e6).toFixed(b < 1e7 ? 1 : 0).replace(".", ",") + " MB";

let toastT = 0;
function toast(msg, act, fn, ms = 4200) {
  const t = $("toast"); t.textContent = ""; t.append(el("span", "", msg));
  if (act) { const b = el("button", "", act); b.type = "button"; b.onclick = () => { t.classList.remove("on"); fn(); }; t.append(b); }
  t.classList.add("on"); clearTimeout(toastT); if (ms) toastT = setTimeout(() => t.classList.remove("on"), ms);
}
async function copy(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch {}
  const a = el("textarea"); a.value = t; a.style.cssText = "position:fixed;opacity:0"; document.body.append(a); a.select();
  let ok = false; try { ok = document.execCommand("copy"); } catch {} a.remove(); return ok;
}
function download(name, blob) { const a = el("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
const txt = t => new Blob(["\ufeff" + t.replace(/\n/g, "\r\n")], { type: "text/plain;charset=utf-8" });
async function share(title, t) {
  if (navigator.share) { try { await navigator.share({ title, text: t }); return; } catch (e) { if (e.name === "AbortError") return; } }
  download((title.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "ban-ghi") + ".txt", txt(t));
}
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };

// ---------- bộ nhận diện ----------
let W = null, ready = false, onEng = () => {}, waiters = {};
const waitFor = t => new Promise((ok, no) => { waiters[t] = { ok, no }; });
const grab = f => fetch(f).then(r => { if (!r.ok) throw new Error(f + ": " + r.status); return r.arrayBuffer(); });
// bộ tiếng Việt để trong kho riêng của app, vì các app khác cùng địa chỉ github.io có thể dọn mất bộ nhớ đệm chung
const mkey = p => MODEL.name + "/" + p, mget = p => tx("model", "readonly", s => s.get(mkey(p)));
async function hasModel() { for (const p of MODEL.parts) if (!await mget(p)) return false; return true; }
async function fetchModel(onPct) {
  let got = 0; const bufs = [];
  for (const p of MODEL.parts) {
    const r = await fetch(p, { cache: "no-store" }); if (!r.ok) throw new Error("thieu " + p);
    const rd = r.body.getReader(), ch = [];
    for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); got += value.length; onPct(Math.min(1, got / MODEL.bytes)); }
    bufs.push(new Blob(ch));
  }
  const all = await new Blob(bufs).arrayBuffer();
  if (self.crypto && crypto.subtle) {
    const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", all))].map(b => b.toString(16).padStart(2, "0")).join("");
    if (h !== MODEL.sha) throw new Error("hong");
  }
  await tx("model", "readwrite", s => { s.clear(); bufs.forEach((b, i) => s.put(b, mkey(MODEL.parts[i]))); });
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}
}
let booting = null;
function boot() {
  return booting = booting || (async () => {
    const blobs = await Promise.all(MODEL.parts.map(mget));
    const model = await new Response(new Blob(blobs).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    const pick = async n => { try { const b = await grab(n + "-relaxed.wasm"); if (WebAssembly.validate(b)) return b; } catch {} return null; };
    // điện thoại thường có 2 nhân mạnh; dùng thêm nhân yếu thì chậm hơn
    const threads = self.crossOriginIsolated && (navigator.hardwareConcurrency || 1) >= 4 ? 2 : 1;
    const [relaxed, mt, vad, para] = await Promise.all([pick("tinyasr"), threads > 1 ? pick("tinyasr-mt") : null, grab("vad.bin"), grab("para.bin")]);
    const wasm = relaxed || await grab("tinyasr.wasm");
    W = new Worker("engine.js");
    const up = waitFor("ready");
    W.onerror = e => { const w = waiters.ready; if (w) w.no(new Error(e.message || "engine")); };
    W.onmessage = e => {
      const m = e.data;
      if (m.type === "error") { console.error(m.on, m.text); for (const k in waiters) { waiters[k].no(new Error(m.text)); delete waiters[k]; } return; }
      if (waiters[m.type]) { waiters[m.type].ok(m); delete waiters[m.type]; }
      onEng(m);
    };
    W.postMessage({ type: "init", wasm, mt, threads, model, vad, para }, [wasm, model, vad, para].concat(mt ? [mt] : []));
    const r = await up; ready = true; root.dataset.threads = r.threads;
  })().catch(e => { booting = null; throw e; });
}

// ---------- chữ hiện dần ----------
// committed: chữ đã chắc; tail: chữ còn có thể đổi. Chỉ vẽ lại phần đuôi để máy nhẹ.
const view = {
  words: [], tail: [], fixed: 0, spans: [],
  clear() { this.words = []; this.tail = []; this.fixed = 0; this.spans = []; $("liveIn").textContent = ""; },
  feed(evs) {
    for (const e of evs) {
      if (e.type === "commit") { this.words.push(...e.words); this.tail = []; }
      else if (e.type === "replace") { this.words = e.words.slice(); this.tail = []; this.fixed = 0; this.spans = []; $("liveIn").textContent = ""; this.quiet = true; }
      else if (e.type === "partial") this.tail = [...(e.open || []), ...(e.tail || [])].map(w => typeof w === "string" ? { text: w } : w);
    }
    this.draw(); this.quiet = false;
  },
  draw() {
    const box = $("liveIn"), live = $("live"), stick = live.scrollHeight - live.scrollTop - live.clientHeight < 60;
    const all = this.words.length + this.tail.length;
    for (let i = this.fixed; i < all; i++) {
      const at = n => n < this.words.length ? this.words[n] : this.tail[n - this.words.length], sure = i < this.words.length, w = at(i), nx = i + 1 < all ? at(i + 1) : null, k = i - this.fixed;
      const t = isBreak(w) ? "\n" : w.text + (nx && !nx.join && !isBreak(nx) ? " " : "");
      let s = this.spans[k];
      if (!s) { s = this.spans[k] = el(isBreak(w) ? "br" : "span", calm || this.quiet ? "" : "n"); box.append(s); }
      else if ((s.tagName === "BR") !== isBreak(w)) { const n = el(isBreak(w) ? "br" : "span"); s.replaceWith(n); s = this.spans[k] = n; }
      if (s.tagName !== "BR" && s.textContent !== t) s.textContent = t;
      s.classList.toggle("t", !sure);
    }
    while (this.spans.length > all - this.fixed) this.spans.pop().remove();
    // chữ cũ gộp lại thành một khối cho nhẹ
    const sure = this.words.length - this.fixed;
    if (sure > 260) {
      const n = sure - 80, f = document.createDocumentFragment(); let t = "";
      for (let i = 0; i < n; i++) t += this.spans[i].tagName === "BR" ? "\n" : this.spans[i].textContent;
      f.append(document.createTextNode(t)); box.insertBefore(f, this.spans[0]);
      this.spans.splice(0, n).forEach(s => s.remove()); this.fixed += n; box.normalize();
    }
    if (stick) live.scrollTop = live.scrollHeight;
  }
};

// ---------- nút chính và quả cầu ----------
let mode = "boot", level = 0, last = null;  // last: bản ghi vừa xong
const cap = $("cap"), capB = $("capB");
for (let i = 0; i < 18; i++) $("wv").append(el("i"));
const bars = [...$("wv").children], blobs = [...document.querySelectorAll(".orb i")], orb = $("orb");
function setCap(state, text, label) {
  cap.dataset.state = state; if (text) $("capT").textContent = text;
  capB.setAttribute("aria-label", label || text || ""); capB.toggleAttribute("aria-busy", state === "load");
  $("orbz").dataset.s = state === "rec" ? "rec" : state === "load" ? "think" : "idle";
  document.body.classList.toggle("busy", state === "rec" || state === "load"); spin();
}
function hint(t) { $("hint").textContent = t || ""; $("hint").hidden = !t; }
const sub = t => { $("sub").textContent = t || ""; };
function note(t) { $("noteT").textContent = t || ""; $("note").hidden = !t; }
const say = t => { $("say").textContent = t; };
let raf = 0, ang = 0, lastF = 0, lv = 0;
function frame(now) {
  raf = 0;
  const dt = lastF ? Math.min(.05, (now - lastF) / 1000) : .016, t = now / 1000, s = $("orbz").dataset.s; lastF = now;
  lv += ((s === "rec" ? level : 0) - lv) * .22; ang += (s === "think" ? 3.4 : s === "rec" ? .9 + lv : .35) * dt;
  orb.style.transform = `scale(${((s === "think" ? .92 : 1) + Math.sin(t * 1.7) * .022 + lv * .15).toFixed(3)})`;
  blobs.forEach((b, i) => { const a = ang * (1 + i * .22) + i * 2.1, r = 25 + Math.sin(t * .9 + i * 1.4) * 6; b.style.transform = `translate(${(Math.cos(a) * r).toFixed(1)}px,${(Math.sin(a) * r).toFixed(1)}px)`; });
  if (s === "rec") bars.forEach((b, i) => { b.style.transform = `scaleY(${Math.min(1, .1 + lv * (.45 + .6 * Math.abs(Math.sin(t * 6 + i * .9)))).toFixed(2)})`; });
  spin();
}
// đang đọc file thì quả cầu đứng yên, để dành sức máy cho việc viết chữ
function spin() { if (!raf && mode !== "file" && !document.hidden && !$("v-noi").hidden && !(calm && raf === 0 && lastF)) raf = requestAnimationFrame(frame); }
document.addEventListener("visibilitychange", () => { lastF = 0; spin(); });

function buttons(list) {
  const a = $("acts"); a.textContent = "";
  for (const [ic, t, fn, c] of list) { const b = el("button", "bt" + (c ? " " + c : "")); b.type = "button"; b.append(icon(ic), el("span", "", t)); b.onclick = () => fn(b); a.append(b); }
}
const pickBtn = ["file", "Chọn file ghi âm", () => $("file").click(), "one"];
const flash = (b, t) => { const s = b.querySelector("span"), o = s.textContent; s.textContent = t; setTimeout(() => { s.textContent = o; }, 1400); };
function idle() {
  mode = "idle"; setCap("idle", "Bắt đầu nói"); buttons([pickBtn]);
  if (!view.words.length) hint("Bấm nút bên dưới rồi nói. Chữ hiện ra ngay ở đây.");
  sub(ready ? "" : "Đang mở bộ nhận diện, bấm nói luôn cũng được");
}
function finished(full) {
  mode = "idle"; const t = last ? recText(last) : "";
  setCap("idle", full ? `Ghi tiếp phần ${last.parts.length + 1}` : "Nói câu mới");
  buttons([["copy", "Chép", async b => { if (await copy(t)) { flash(b, "Đã chép"); say("Đã chép"); } }, "p"], ["share", "Chia sẻ", () => share(last.title, t)],
    full ? ["mic", "Bản mới", () => startRec(null)] : ["plus", "Nối thêm", () => startRec(last)]]);
  sub(last.tmpOnly ? "Không lưu, nhớ chép trước khi nói câu mới" : full ? `Đủ ${opt.limit} phút, đã lưu phần ${last.parts.length}. Bấm ghi tiếp là tự nối.` : last.pending != null ? `Mới viết tới ${fmt(last.pending)}. Viết tiếp ở mục Đã lưu` : `Đã lưu, dài ${longT(dur(last))}`);
  capB.onfull = full;
}

// ---------- ghi âm ----------
const MIC = `class P extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0}
process(i){const c=i[0][0];if(!c)return true;for(let j=0;j<c.length;j++){this.b[this.n++]=c[j];if(this.n===2048){this.port.postMessage(this.b,[this.b.buffer]);this.b=new Float32Array(2048);this.n=0}}return true}}registerProcessor("p",P)`;
let R = null, lock = null;
async function awake(on) { try { if (on && opt.awake && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request("screen"); lock.onrelease = () => { lock = null; }; } else if (!on && lock) { await lock.release(); lock = null; } } catch {} }
const newRec = src => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), title: "", created: Date.now(), src, parts: [] });

async function startRec(to) {
  if (mode !== "idle") return;
  mode = "opening"; note(""); $("toast").classList.remove("on");
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch (e) {
    mode = "idle";
    note(e.name === "NotAllowedError" ? "App chưa được dùng micro. Bấm biểu tượng bên trái thanh địa chỉ (hoặc giữ icon app, chọn Thông tin ứng dụng), mở Quyền, bật Micro rồi thử lại." : e.name === "NotReadableError" ? "Micro đang được app khác dùng, ví dụ cuộc gọi. Tắt bên đó rồi thử lại." : "Không mở được micro trên máy này.");
    return;
  }
  const ctx = new AudioContext();
  try { await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([MIC], { type: "text/javascript" }))); }
  catch (e) { stream.getTracks().forEach(t => t.stop()); ctx.close(); mode = "idle"; note("Trình duyệt này quá cũ. Cập nhật Chrome rồi mở lại app."); return; }
  if (!to) last = null;
  view.clear(); hint(to ? "" : "Đang nghe, bạn nói đi");
  const r = R = { stream, ctx, to, n: 0, rate: ctx.sampleRate, t0: performance.now(), max: opt.limit * 60, warned: false, chunks: [], done: 0, slow: 0, keep: opt.save, seq: Date.now(), away: 0 };
  W && ready ? 0 : sub("Đang mở bộ nhận diện, cứ nói, chữ sẽ hiện ra sau");
  r.pend = [];
  const send = m => { if (ready) { if (r.pend.length) { r.pend.forEach(p => W.postMessage(p)); r.pend = []; } W.postMessage(m, m.x ? [m.x.buffer] : []); } else r.pend.push(m); };
  r.send = send;
  onEng = m => { if (m.type !== "events") return; r.done = m.done || r.done; if (m.ev.length) { if (m.ev.some(e => (e.words || e.open || e.tail || []).length)) hint(""); view.feed(m.ev); } };
  send({ type: "start", rate: r.rate, low: flag("noi.low") === "1" });
  const node = new AudioWorkletNode(ctx, "p", { numberOfOutputs: 0 });
  node.port.onmessage = e => {
    if (R !== r || r.ending) return;
    const x = e.data; let p = 0; for (let i = 0; i < x.length; i += 4) p += x[i] * x[i];
    level = Math.min(1, Math.sqrt(p / (x.length / 4)) * 9); r.n += x.length; send({ type: "audio", x }); tick(r);
  };
  ctx.createMediaStreamSource(stream).connect(node);
  if (ctx.state === "suspended") ctx.resume();
  if (r.keep === "both" && window.MediaRecorder) {
    const mime = ["audio/webm;codecs=opus", "audio/mp4"].find(t => MediaRecorder.isTypeSupported(t));
    try { r.mr = new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 32000 }); r.mr.ondataavailable = e => { if (e.data.size) { r.chunks.push(e.data); snap(r, e.data); } }; r.mr.start(10000); } catch { r.mr = null; }
  } else if (r.keep === "text") r.iv = setInterval(() => snap(r), 10000);
  stream.getAudioTracks()[0].onended = () => { if (R === r) { toast("Micro bị ngắt giữa chừng. Phần đã nói vẫn được giữ."); stopRec(); } };
  mode = "rec"; $("tm").classList.remove("end"); $("tm").textContent = "0:00"; setCap("rec", null, "Dừng ghi"); buttons([]); if (ready) sub(to ? `Đang nối phần ${to.parts.length + 1}` : ""); say("Đang nghe"); awake(true); buzz(20);
}
function tick(r) {
  const s = r.n / r.rate, left = r.max - s;
  $("tm").textContent = left <= 60 ? "-" + fmt(Math.ceil(left)) : fmt(s);
  if (left <= 60 && !r.warned) { r.warned = true; $("tm").classList.add("end"); buzz([180, 90, 180]); toast(`Còn 1 phút là đủ ${Math.round(r.max / 60)} phút. App sẽ tự lưu, bạn bấm ghi tiếp để nói phần sau.`, null, null, 9000); }
  const lag = s - r.done;
  if (ready && lag > 12 && !r.lagging) { r.lagging = true; sub("Máy viết chậm hơn lời nói. Cứ nói, app sẽ viết bù"); flag("noi.low", "1"); }
  else if (r.lagging && lag < 4) { r.lagging = false; sub(""); }
  if (left <= 0) stopRec(true);
}
// cứ 10 giây cất tạm một lần, lỡ app bị tắt giữa chừng thì mở lại vẫn còn
function snap(r, blob) {
  if (r.keep === "none") return;
  tx("tmp", "readwrite", s => s.put({ seq: r.seq, to: r.to && r.to.id, dur: r.n / r.rate, words: view.words.concat(view.tail), blob: blob || null })).catch(() => {});
}
async function stopRec(full = false) {
  const r = R; if (!r || r.ending) return;
  r.ending = true; mode = "saving"; level = 0; setCap("load", null, "Đang viết nốt"); say("Đang viết nốt");
  const d = r.n / r.rate; clearInterval(r.iv);
  if (r.mr && r.mr.state !== "inactive") { const e = new Promise(k => { r.mr.onstop = k; }); r.mr.stop(); await e; }
  r.stream.getTracks().forEach(t => t.stop()); r.ctx.close(); if (full) buzz([260, 120, 260]);
  if (d - r.done > 6) sub("Đang viết bù phần còn lại");
  let bad = false;
  try { if (!ready) await boot(); const e = waitFor("stopped"); r.send({ type: "stop" }); await e; } catch (e) { bad = true; }
  R = null; onEng = () => {}; awake(false);
  view.tail = []; view.draw(); hint("");
  const paras = toParas(view.words);
  if (!paras.length && !bad && !(r.chunks.length && d > 10)) { clearTmp(); if (r.to) { last = r.to; showRec(last); finished(); } else { view.clear(); idle(); } hint("Chưa nghe được chữ nào. Thử nói gần micro hơn."); buzz(60); return; }
  let blob = r.chunks.length ? new Blob(r.chunks, { type: r.mr.mimeType }) : null;
  if (blob) blob = await tidy(blob);
  await store(r.to || newRec("mic"), { dur: d, paras }, blob, r.keep);
  clearTmp();
  if (bad) note("Bộ nhận diện bị lỗi giữa chừng. Phần chữ và âm thanh đã có vẫn được giữ, bạn đóng app rồi mở lại nhé.");
  if (r.to) showRec(last);
  await done(full);
}
async function done(full) {
  let msg = last.tmpOnly ? "Xong" : full ? `Đã lưu phần ${last.parts.length}` : "Đã lưu";
  if (opt.autocopy && await copy(recText(last))) msg = "Đã chép";
  $("okT").textContent = msg; setCap("ok", null, msg); say(msg); sub(""); buttons([]);
  await new Promise(k => setTimeout(k, 1500));
  finished(full);
}
const clearTmp = () => tx("tmp", "readwrite", s => s.clear()).catch(() => {});
function showRec(r) { view.clear(); $("liveIn").textContent = recText(r); $("live").scrollTop = 1e9; }
// file của MediaRecorder thiếu thời lượng nên không tua được; đóng gói lại, không nén lại
async function tidy(blob) {
  try {
    const M = await import("./media.js"), input = new M.Input({ source: new M.BlobSource(blob), formats: M.ALL_FORMATS });
    const output = new M.Output({ format: new M.WebMOutputFormat(), target: new M.BufferTarget() });
    const c = await M.Conversion.init({ input, output }); await c.execute();
    const b = new Blob([output.target.buffer], { type: "audio/webm" });
    return b.size > blob.size * .5 ? b : blob;
  } catch (e) { console.warn("tidy", e); return blob; }
}
async function store(rec, part, blob, keep) {
  const i = rec.parts.length; part.bytes = 0;
  rec.parts.push(part); rec.updated = Date.now();
  if (!rec.title) rec.title = nameOf(recText(rec)) || "Bản ghi " + when(rec.created);
  last = rec; rec.tmpOnly = keep === "none" && !rec.saved;
  if (rec.tmpOnly) return;
  if (blob && keep === "both") { try { await audio.put(akey(rec.id, i), blob); part.bytes = blob.size; } catch { toast("Máy gần hết bộ nhớ nên chỉ lưu được chữ, không lưu âm thanh."); } }
  rec.saved = true; delete rec.tmpOnly;
  try { await recs.put(rec); } catch { note("Không lưu được vì máy hết bộ nhớ. Bấm Chép ngay để khỏi mất chữ."); }
}
async function rescue() {
  const all = await tx("tmp", "readonly", s => s.getAll()).catch(() => []); if (!all || !all.length) return;
  const z = all[all.length - 1], set = all.filter(a => a.seq === z.seq), ch = set.map(a => a.blob).filter(Boolean), paras = toParas(z.words.filter(w => w.start != null));
  if (paras.length || ch.length) {
    const rec = (z.to && await recs.get(z.to)) || newRec("mic"); rec.created = rec.parts.length ? rec.created : z.seq;
    await store(rec, { dur: z.dur, paras }, ch.length ? await tidy(new Blob(ch, { type: ch[0].type })) : null, ch.length ? "both" : "text");
    toast("Lần trước app bị tắt khi đang ghi. Phần đã nói vẫn còn.", "Xem", () => { location.hash = "xem-" + rec.id; }, 9000); last = null;
  }
  clearTmp();
}

// ---------- file ghi âm có sẵn: đọc từng khúc, viết tới đâu nối tới đó ----------
let job = null;
async function* pcm(file, from) {
  const M = await import("./media.js"), input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
  let track = null; try { track = await input.getPrimaryAudioTrack(); } catch {}
  if (track && await track.canDecode()) {
    yield { total: await track.computeDuration() };
    let buf = [], n = 0, rate = 0;
    for await (const s of new M.AudioSampleSink(track).samples(from)) {
      const f = s.numberOfFrames, c = s.numberOfChannels, x = new Float32Array(f); rate = s.sampleRate;
      const p = c > 1 ? new Float32Array(f) : x;
      for (let k = 0; k < c; k++) { s.copyTo(p, { planeIndex: k, format: "f32-planar" }); if (c > 1) for (let i = 0; i < f; i++) x[i] += p[i] / c; }
      s.close(); buf.push(x); n += f;
      if (n >= rate * 5) { yield { x: cat(buf, n), rate }; buf = []; n = 0; }
    }
    if (n) yield { x: cat(buf, n), rate };
    return;
  }
  if (file.size > 40e6) throw new Error("kieu-file");
  const b = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await file.arrayBuffer()).catch(() => { throw new Error("kieu-file"); });
  yield { total: b.duration };
  const x = new Float32Array(b.length); for (let k = 0; k < b.numberOfChannels; k++) { const c = b.getChannelData(k); for (let i = 0; i < x.length; i++) x[i] += c[i] / b.numberOfChannels; }
  for (let o = Math.floor(from * 16000); o < x.length; o += 80000) yield { x: x.slice(o, o + 80000), rate: 16000 };
}
const cat = (b, n) => { const o = new Float32Array(n); let k = 0; for (const x of b) { o.set(x, k); k += x.length; } return o; };
async function runFile(file, rec, from) {
  if (mode !== "idle") { toast("Đang bận, xong việc này rồi mở file nhé."); return; }
  mode = "file"; const j = job = { stop: false }; note(""); view.clear(); hint("Đang đọc file…"); buttons([]); location.hash = "noi";
  setCap("load", null, "Đang viết"); awake(true); sub("Đang mở file");
  const fresh = !rec, keep = opt.save; rec = rec || Object.assign(newRec("file"), { title: file.name.replace(/\.[^.]+$/, "").slice(0, 80) || "File ghi âm" });
  const part = rec.parts[0] || (rec.parts[0] = { dur: 0, paras: [], bytes: 0 }), before = part.paras.slice();
  let err = null, pos = from, total = 0, lastSave = from, reached = from;
  const save = async pend => {
    part.paras = before.concat(toParas(view.words, from)); part.dur = total || part.dur; rec.updated = Date.now(); rec.pending = pend;
    if (keep !== "none") { rec.saved = true; await recs.put(rec).catch(() => {}); }
  };
  try {
    if (!ready) { sub("Đang mở bộ nhận diện"); await boot(); }
    onEng = m => { if (m.type === "events") { hint(""); view.feed(m.ev); const w = view.words[view.words.length - 1]; if (w) reached = from + w.end; } };
    let started = false, wait = [];
    for await (const c of pcm(file, from)) {
      if (j.stop) break;
      if (c.total != null) {
        total = c.total;
        // file dài thì cất bản gốc trước, lỡ bị tắt giữa chừng còn viết tiếp được
        if (fresh && keep !== "none") { try { await audio.put(akey(rec.id, 0), file); part.bytes = file.size; } catch { part.bytes = 0; } await save(from); }
        buttons([["pause", "Dừng ở đây", () => { j.stop = true; }, "one"]]); continue;
      }
      if (!started) { W.postMessage({ type: "fstart", rate: c.rate }); started = true; }
      const sec = c.x.length / c.rate, ack = waitFor("fack"); W.postMessage({ type: "fchunk", x: c.x }, [c.x.buffer]); await ack;
      pos += sec; sub(total ? `Viết được ${fmt(Math.min(pos, total))} / ${fmt(total)} (${Math.min(99, Math.round(pos / total * 100))}%)` : `Viết được ${fmt(pos)}`);
      if (reached - lastSave > 300) { lastSave = reached; await save(reached); }
    }
    // bấm dừng thì vẫn viết nốt đoạn đã nghe rồi mới nghỉ
    if (started) { buttons([]); sub("Đang viết nốt"); const e = waitFor("fdone"); W.postMessage({ type: "fend" }); await e; if (j.stop && pos < total - 1) reached = Math.max(reached, pos); else j.stop = false; }
  } catch (e) { err = e; console.error(e); }
  onEng = () => {}; awake(false); job = null; mode = "saving"; view.tail = []; view.draw();
  const got = view.words.length || before.length;
  if (err && !got) {
    if (fresh) { await recs.del(rec.id).catch(() => {}); await audio.del(akey(rec.id, 0)).catch(() => {}); }
    view.clear(); idle(); hint("");
    note(err.message === "kieu-file" ? "Không đọc được loại file này. App đọc được m4a, mp3, wav, ogg, opus, aac, flac, webm và mp4." : "File bị lỗi nên không đọc được. Thử file khác xem sao."); return;
  }
  if (!got && !j.stop) { if (fresh) { await recs.del(rec.id).catch(() => {}); await audio.del(akey(rec.id, 0)).catch(() => {}); } view.clear(); idle(); hint("File này không nghe thấy tiếng nói nào."); return; }
  await save(j.stop || err ? reached : null);
  if (rec.pending == null) delete rec.pending;
  if (keep === "text" && rec.pending == null && part.bytes) { await audio.del(akey(rec.id, 0)).catch(() => {}); part.bytes = 0; }
  if (keep !== "none") await recs.put(rec).catch(() => {}); else rec.tmpOnly = true;
  last = rec; if (err) note(`File bị lỗi ở đoạn ${fmt(reached)}, app giữ lại phần đã viết.`);
  if (before.length) showRec(rec);
  hint(""); await done(false);
}
$("file").onchange = () => { const f = $("file").files[0]; $("file").value = ""; if (f) runFile(f, null, 0); };

// ---------- nút chính ----------
async function press() {
  if (mode === "idle") startRec(capB.onfull && last ? last : null);
  else if (mode === "rec") stopRec();
  else if (mode === "need") getModel();
}
capB.onclick = () => { press(); if (mode !== "rec") capB.onfull = false; };
$("orbz").onclick = () => capB.click();
async function getModel() {
  mode = "loading"; setCap("load", null, "Đang tải"); note(""); hint("Đang tải bộ tiếng Việt. Chỉ tải một lần, lần sau tắt mạng vẫn dùng được.");
  try {
    await fetchModel(p => sub(`Đã tải ${Math.round(p * 37)} / 37 MB`));
    sub("Đang mở bộ nhận diện"); await boot();
    chip(); $("okT").textContent = "Xong"; setCap("ok", null, "Xong"); say("Tải xong"); sub(""); await new Promise(k => setTimeout(k, 1300)); idle();
  } catch (e) {
    console.error(e); need();
    note(/^thieu/.test(e.message) ? `Thiếu file ${e.message.slice(6)} trên GitHub. Tải file đó lên rồi thử lại.` : e.message === "hong" ? "File tiếng Việt tải về bị thiếu hoặc hỏng. Kiểm tra vi-1.bin và vi-2.bin trên GitHub rồi thử lại." : navigator.onLine === false ? "Đang mất mạng. Lần đầu cần có mạng để tải bộ tiếng Việt." : "Tải chưa xong. Kiểm tra mạng rồi bấm tải lại.");
  }
}
function need() { mode = "need"; setCap("idle", "Tải tiếng Việt · 37 MB"); hint("Lần đầu cần tải bộ tiếng Việt về máy. Nên dùng Wi-Fi. Sau đó app chạy không cần mạng."); sub(""); buttons([]); chip(true); }
function chip(no) { $("chip").classList.toggle("w", !!no); $("chipT").textContent = no ? "Chưa tải tiếng Việt" : "Không cần mạng"; $("mst").textContent = no ? "Chưa tải" : "Đã có trong máy, 37 MB"; }

// ---------- danh sách ----------
const bare = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
async function list() {
  const box = $("list"), q = $("q").value.trim(), k = bare(q), all = (await recs.all()).sort((a, b) => b.updated - a.updated);
  const rs = all.filter(r => !gone.has(r.id) && (!k || bare(r.title + " " + recText(r)).includes(k)));
  $("cnt").textContent = rs.length ? rs.length + " bản ghi" : ""; box.textContent = "";
  if (!rs.length) { box.append(el("p", "empty", q ? "Không có bản ghi nào chứa chữ này." : "Chưa có bản ghi nào. Nói thử một câu, nó sẽ nằm ở đây.")); return; }
  for (const r of rs) {
    const it = el("div", "item"), rm = el("span", "rm"), a = el("a"), t = recText(r).replace(/\s+/g, " "); rm.append(icon("trash")); rm.setAttribute("aria-hidden", "true"); a.href = "#xem-" + r.id; a.draggable = false;
    const p = el("p"), at = k ? bare(t).indexOf(k) : -1;
    if (at >= 0 && bare(t).length === t.length) { const s = Math.max(0, at - 24); p.append((s ? "…" : "") + t.slice(s, at), el("mark", "", t.slice(at, at + k.length)), t.slice(at + k.length, at + 160)); } else { const h = r.title.replace(/…$/, ""); p.textContent = (t.startsWith(h) ? t.slice(h.length).replace(/^[\s.,?!…]+/, "") : t).slice(0, 180) || (t ? "" : "(không có chữ)"); }
    const info = [when(r.updated), longT(dur(r))]; if (r.parts.length > 1) info.push(r.parts.length + " phần"); if (r.parts.some(x => x.bytes)) info.push("có âm thanh"); if (r.pending != null) info.push("chưa viết hết");
    a.append(el("b", "", r.title), p, el("small", "", info.join(" · "))); it.append(rm, a); box.append(it); swipe(it, a, r);
  }
}
$("q").oninput = list;
function swipe(it, a, r) {
  let x0 = null, y0, dx = 0, on = false;
  a.onpointerdown = e => { if (e.button) return; x0 = e.clientX; y0 = e.clientY; dx = 0; on = false; };
  a.onpointermove = e => {
    if (x0 == null) return; dx = Math.min(0, e.clientX - x0);
    if (!on && dx < -10 && Math.abs(e.clientY - y0) < 14) { on = true; it.classList.add("drag"); try { a.setPointerCapture(e.pointerId); } catch {} }
    if (on) a.style.transform = `translateX(${dx}px)`;
  };
  const end = () => { if (x0 == null) return; x0 = null; if (!on) return; if (dx < -110) { a.style.transition = "transform .25s"; a.style.transform = "translateX(-110%)"; remove(r, it); } else { a.style.transform = ""; setTimeout(() => it.classList.remove("drag"), 60); } };
  a.onpointerup = end; a.onpointercancel = end;
  a.onclick = e => { if (on) { e.preventDefault(); on = false; } };
}
const gone = new Map();
function remove(r, it) {
  buzz(20);
  if (it) { it.style.height = it.offsetHeight + "px"; requestAnimationFrame(() => { it.style.height = "0"; it.style.opacity = "0"; }); setTimeout(list, 340); }
  const go = async () => { gone.delete(r.id); await recs.del(r.id); for (let i = 0; i < r.parts.length; i++) await audio.del(akey(r.id, i)); if (last && last.id === r.id) { last = null; if (mode === "idle") { view.clear(); idle(); } } };
  gone.set(r.id, { go, t: setTimeout(go, 6000) });
  toast("Đã xóa 1 bản ghi", "Hoàn tác", () => { const g = gone.get(r.id); if (g) { clearTimeout(g.t); gone.delete(r.id); } if (!$("v-luu").hidden) list(); }, 5800);
}
addEventListener("pagehide", () => { for (const g of gone.values()) { clearTimeout(g.t); g.go(); } });

// ---------- xem lại và sửa ----------
let doc = null, au = new Audio(), auPart = -1, auUrl = "", saveT = 0, seeking = false;
async function open(id) {
  const r = await recs.get(id); if (!r) { location.hash = "luu"; return; }
  if (doc && doc.id !== id) flush();
  quiet(); doc = r; $("title").value = r.title; const box = $("doc"); box.textContent = ""; box.scrollTop = 0;
  const has = r.parts.some(p => p.bytes);
  $("player").hidden = !has; if (has) loadPart(r.parts.findIndex(p => p.bytes));
  box.append(el("p", "tip", has ? "Bấm giờ để nghe lại đoạn đó, bấm vào chữ để sửa." : "Bấm vào chữ để sửa."));
  r.parts.forEach((p, i) => {
    if (r.parts.length > 1) box.append(el("p", "pt", `Phần ${i + 1}, ${longT(p.dur)}`));
    p.paras.forEach((a, j) => {
      const d = el("div", "pa"), h = p.bytes ? el("button") : el("span"); if (p.bytes) { h.type = "button"; h.append(icon("play"), fmt(a.t)); h.setAttribute("aria-label", "Nghe từ " + fmt(a.t)); h.onclick = () => playAt(i, a.t); } else h.textContent = fmt(a.t);
      const t = el("div", "", a.text); t.contentEditable = "plaintext-only"; if (t.contentEditable !== "plaintext-only") t.contentEditable = "true"; t.spellcheck = false; t.setAttribute("role", "textbox"); t.setAttribute("aria-multiline", "true"); t.setAttribute("aria-label", "Đoạn " + (j + 1));
      t.oninput = () => { a.text = t.innerText.replace(/\n$/, ""); later(); }; d.dataset.p = i; d.dataset.t = a.t; d.append(h, t); box.append(d);
    });
  });
  if (r.pending != null) { const b = el("button", "bt p", "Viết tiếp từ " + fmt(r.pending)); b.type = "button"; b.style.cssText = "width:100%;margin:12px 0"; b.onclick = async () => { const f = await audio.get(akey(r.id, 0)); if (!f) { toast("File gốc không còn trong máy. Mở lại file từ màn hình Nói."); return; } flush(); runFile(f, r, r.pending); }; box.append(b); }
  const acts = $("docActs"); acts.textContent = "";
  const mk = (ic, t, fn, c) => { const b = el("button", "bt " + (c || "")); b.type = "button"; b.append(icon(ic), el("span", "", t)); b.onclick = () => fn(b); acts.append(b); };
  mk("copy", "Chép hết", async b => { if (await copy(recText(doc))) flash(b, "Đã chép"); }, "p"); mk("share", "Chia sẻ", () => share(doc.title, recText(doc)));
  if (r.src === "mic") mk("plus", "Nối thêm", () => { flush(); const d = doc; location.hash = "noi"; if (mode === "idle") { last = d; showRec(d); startRec(d); } else toast("Đang bận, xong việc này đã nhé."); });
}
const later = () => { clearTimeout(saveT); saveT = setTimeout(flush, 500); };
function flush() { clearTimeout(saveT); saveT = 0; if (!doc || gone.has(doc.id)) return; doc.title = $("title").value.trim() || doc.title; recs.put(doc); if (last && last.id === doc.id) last = doc; }
$("title").oninput = later;
$("title").onkeydown = e => { if (e.key === "Enter") $("title").blur(); };
document.addEventListener("visibilitychange", () => { if (document.hidden && saveT) flush(); });
$("del").onclick = () => { const r = doc; quiet(); doc = null; clearTimeout(saveT); remove(r); location.hash = "luu"; };
async function loadPart(i) {
  if (auPart === i && auUrl) return; const id = doc.id, b = await audio.get(akey(id, i)); if (!b || !doc || doc.id !== id) return;
  if (auUrl) URL.revokeObjectURL(auUrl); auUrl = URL.createObjectURL(b); auPart = i; au.src = auUrl; $("seek").max = doc.parts[i].dur; show();
}
async function playAt(i, t) { await loadPart(i); const go = () => { au.currentTime = t; au.play().catch(() => toast("Máy không phát được file âm thanh này.")); }; au.readyState > 0 ? go() : au.addEventListener("loadedmetadata", go, { once: true }); }
function quiet() { au.pause(); au.removeAttribute("src"); auPart = -1; if (auUrl) URL.revokeObjectURL(auUrl); auUrl = ""; $("seek").value = 0; }
function show() {
  if (!doc || auPart < 0) return; const p = doc.parts[auPart], t = au.currentTime; if (!seeking) $("seek").value = t;
  $("tmr").textContent = (doc.parts.length > 1 ? `P${auPart + 1} ` : "") + fmt(t) + " / " + fmt(p.dur); $("seek").setAttribute("aria-valuetext", fmt(t));
  let cur = null; document.querySelectorAll("#doc .pa").forEach(d => { d.classList.remove("on"); if (+d.dataset.p === auPart && +d.dataset.t <= t + .05) cur = d; }); if (cur && (!au.paused || t > 0)) cur.classList.add("on");
}
const ppI = () => { $("pp").firstElementChild.firstElementChild.setAttribute("href", au.paused ? "#i-play" : "#i-pause"); $("pp").setAttribute("aria-label", au.paused ? "Nghe" : "Tạm dừng"); };
au.ontimeupdate = show; au.onplay = au.onpause = ppI;
au.onended = () => { const n = doc && doc.parts.findIndex((p, i) => i > auPart && p.bytes); if (n > 0) playAt(n, 0); };
$("pp").onclick = () => { au.paused ? au.play().catch(() => toast("Máy không phát được file âm thanh này.")) : au.pause(); };
$("seek").oninput = () => { seeking = true; au.currentTime = +$("seek").value; seeking = false; show(); };

// ---------- tùy chọn ----------
for (const i of document.querySelectorAll("#opts input")) {
  const k = i.name; if (i.type === "radio") i.checked = String(opt[k]) === i.value; else i.checked = !!opt[k];
  i.onchange = () => { opt[k] = i.type === "radio" ? (k === "limit" ? +i.value : i.value) : i.checked; keepOpt(); look(); };
}
$("ver").textContent = VER;
async function usage() { const a = await recs.all(); $("use").textContent = `${a.length} bản, ${mb(a.reduce((s, r) => s + r.parts.reduce((x, p) => x + (p.bytes || 0), 0), 0))}`; }
$("exp").onclick = async () => {
  const a = (await recs.all()).sort((x, y) => x.created - y.created); if (!a.length) { toast("Chưa có bản ghi nào để xuất."); return; }
  const d = new Date(), p = n => String(n).padStart(2, "0");
  download(`noi-thanh-chu-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.txt`, txt(a.map(r => `${r.title}\n${when(r.created)}, dài ${longT(dur(r))}\n\n${recText(r)}`).join("\n\n----------\n\n")));
};
let armed = 0;
$("wipe").onclick = async e => {
  const b = e.currentTarget; if (Date.now() - armed > 4000) { armed = Date.now(); b.textContent = "Bấm lần nữa để xóa"; setTimeout(() => { b.textContent = "Xóa hết âm thanh"; }, 4000); return; }
  armed = 0; b.textContent = "Xóa hết âm thanh"; for (const r of await recs.all()) { r.parts.forEach(p => { p.bytes = 0; }); delete r.pending; await recs.put(r); }
  await tx("audio", "readwrite", s => s.clear()); if (last) last.parts.forEach(p => { p.bytes = 0; }); usage(); toast("Đã xóa âm thanh, chữ vẫn còn.");
};
let inst = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); inst = e; $("inst").hidden = false; });
addEventListener("appinstalled", () => { $("inst").hidden = true; });
$("instB").onclick = async () => { if (inst) { inst.prompt(); await inst.userChoice; inst = null; $("inst").hidden = true; } };

// ---------- chuyển màn hình (nút Back của Android dùng được) ----------
function route() {
  const h = location.hash.slice(1) || "noi", v = h.startsWith("xem-") ? "xem" : ["luu", "tuychon"].includes(h) ? h : "noi";
  if (v !== "xem" && doc) { if (saveT) flush(); quiet(); doc = null; }
  for (const n of ["noi", "luu", "xem", "tuychon"]) $("v-" + n).hidden = n !== v;
  document.querySelectorAll("#nav a").forEach(a => a.getAttribute("href") === "#" + (v === "xem" ? "luu" : v) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  lastF = 0; if (v === "luu") list(); if (v === "tuychon") usage(); if (v === "xem") open(h.slice(4)); if (v === "noi") spin();
}
addEventListener("hashchange", route);

// quay lại app khi đang ghi: báo nếu điện thoại đã ngắt micro lúc app ở nền
document.addEventListener("visibilitychange", () => {
  const r = R; if (!r || mode !== "rec") return;
  if (document.hidden) { r.hid = { n: r.n, t: performance.now() }; return; }
  awake(true); if (r.ctx.state !== "running") r.ctx.resume();
  if (r.hid) { const miss = (performance.now() - r.hid.t) / 1000 - (r.n - r.hid.n) / r.rate; if (miss > 3) toast(`Lúc app nằm ở nền, điện thoại ngắt micro khoảng ${longT(miss)}. Khi ghi nhớ để app mở trên màn hình.`, null, null, 9000); r.hid = null; }
});
addEventListener("beforeunload", e => { if (R || job) e.preventDefault(); });

// ---------- mở app ----------
(async () => {
  route(); setCap("idle", "Đang mở…");
  if ("serviceWorker" in navigator && isSecureContext) {
    try {
      const g = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }); await navigator.serviceWorker.ready;
      // lần đầu phải nạp lại một lần để bật chế độ nhiều nhân
      if (!self.crossOriginIsolated && !sessionStorage.getItem("noi.re")) { sessionStorage.setItem("noi.re", "1"); if (!navigator.serviceWorker.controller) await new Promise(k => { navigator.serviceWorker.addEventListener("controllerchange", k, { once: true }); setTimeout(k, 3000); }); location.reload(); return; }
      const fresh = w => toast("Có bản mới của app.", "Cập nhật", () => { navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true }); w.postMessage("capnhat"); }, 0);
      if (g.waiting && navigator.serviceWorker.controller) fresh(g.waiting);
      g.addEventListener("updatefound", () => { const w = g.installing; w && w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) fresh(w); }); });
    } catch (e) { console.warn("sw", e); }
  }
  if (!window.caches || !window.DecompressionStream || !window.AudioWorkletNode) { mode = "dead"; setCap("idle", "Chưa chạy được"); note("Trình duyệt này không chạy được app. Mở bằng Chrome bản mới, địa chỉ phải bắt đầu bằng https."); return; }
  await rescue().catch(e => console.warn("rescue", e));
  if (await hasModel()) { chip(); idle(); try { await boot(); if (mode === "idle" && !last) sub(""); if (R && R.pend.length) { const p = R.pend; R.pend = []; p.forEach(m => W.postMessage(m)); } } catch (e) { console.error(e); if (mode === "idle") { need(); note("Bộ tiếng Việt trong máy bị hỏng. Tải lại giúp mình nhé."); } } }
  else need();
})();
