// Giữ app trong máy để chạy khi mất mạng. Mỗi lần sửa app: tăng số VER ở đây và ở đầu app.js.
const VER = "1.0.0", SHELL = "noi-app-" + VER;
const FILES = ["./", "index.html", "app.css", "app.js", "engine.js", "media.js", "manifest.webmanifest", "GIAY-PHEP.txt",
  "tinyasr.wasm", "tinyasr-relaxed.wasm", "tinyasr-mt-relaxed.wasm", "vad.bin", "para.bin",
  "font-latin-400.woff2", "font-latin-600.woff2", "font-vietnamese-400.woff2", "font-vietnamese-600.woff2",
  "icon-192.png", "icon-512.png", "icon-day.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" }))))));
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("noi-app-") && k !== SHELL) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("message", e => { if (e.data === "capnhat") self.skipWaiting(); });
// thêm COOP / COEP để trình duyệt cho chạy nhiều nhân (GitHub Pages không tự gửi được)
function iso(r) {
  if (!r || r.status === 0) return r;
  const h = new Headers(r.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin"); h.set("Cross-Origin-Embedder-Policy", "require-corp"); h.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}
// lỡ kho bị app khác cùng địa chỉ github.io dọn mất thì tự cất lại cho đủ
let filling = null;
function refill() {
  return filling = filling || (async () => {
    const c = await caches.open(SHELL);
    for (const f of FILES) if (!await c.match(f)) await c.add(new Request(f, { cache: "reload" })).catch(() => {});
  })().finally(() => { filling = null; });
}
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(SHELL);
    const hit = r.mode === "navigate" && !u.pathname.endsWith(".txt") ? await c.match("index.html") : await c.match(r, { ignoreSearch: true });
    if (!hit) e.waitUntil(refill());
    return iso(hit || await fetch(r));
  })());
});
