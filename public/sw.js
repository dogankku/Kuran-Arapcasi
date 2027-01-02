// İnternet yokken de açılsın: sayfalar önce ağdan istenir (hep güncel sürüm), ağ yoksa son kopya gösterilir.
// Sürüm, kayıt adresindeki ?v= ile gelir; yeni sürümde eski kopyalar silinir. Hafız kayıtları saklanmaz (çok yer tutar).
const CACHE = `ayet-${new URL(self.location.href).searchParams.get("v") ?? "0"}`;
const BASE = new URL("./", self.location.href).pathname;
const PAGES = [`${BASE}dashboard/`, `${BASE}hatim/`];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([...PAGES, `${BASE}quran/sozluk.json`])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith("ayet-") && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});
// İlk açılışta bu betikten önce inen dosyalar sayfanın gönderdiği listeyle saklanır
self.addEventListener("message", event => {
  if (!Array.isArray(event.data)) return;
  event.waitUntil(caches.open(CACHE).then(cache => Promise.allSettled(event.data.filter(mine).map(async url => { if (!(await cache.match(url))) await cache.add(url); }))));
});

const mine = url => { const at = new URL(url, self.location.href); return at.origin === self.location.origin && at.pathname.startsWith(BASE) && !at.pathname.endsWith("/sw.js"); };
const keep = async (request, response) => { if (response.ok && response.type === "basic") (await caches.open(CACHE)).put(request, response.clone()); return response; };

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || !mine(request.url)) return;
  const path = new URL(request.url).pathname;
  if (request.mode === "navigate") {
    const page = PAGES.find(p => path.startsWith(p)) ?? PAGES[0];
    event.respondWith(fetch(request).then(response => keep(path.endsWith("/") ? path : request, response)).catch(async () => (await caches.match(path)) ?? (await caches.match(page)) ?? Response.error()));
  } else if (path.includes("/_next/static/")) {
    event.respondWith(caches.match(request).then(hit => hit ?? fetch(request).then(response => keep(request, response)))); // adı içeriğine bağlı: değişmez
  } else {
    event.respondWith(fetch(request).then(response => keep(request, response)).catch(async () => (await caches.match(request)) ?? Response.error()));
  }
});
