const CACHE_NAME = "kbiz-pos-shell-v2";
const SHELL_URLS = [
  "/",
  "/pos",
  "/index.html",
  "/manifest.webmanifest",
  // Pictures on the POS tiles, so they still show with no internet
  "/images/products/basket.svg",
  "/images/products/eggs.svg",
  "/images/products/feed.svg",
  "/images/products/fish.svg",
  "/images/products/grain.svg",
  "/images/products/live-bird.svg",
  "/images/products/maize.svg",
  "/images/products/paint-blue.svg",
  "/images/products/paint-green.svg",
  "/images/products/paint-red.svg",
  "/images/products/paint-white.svg",
  "/images/products/paint-yellow.svg",
  "/images/products/peppers.svg",
  "/images/products/tomatoes.svg",
  "/images/products/tools.svg",
  "/images/pos/empty-sale.svg",
  "/images/brand/app-icon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          return res;
        })
        .catch(() => caches.match("/index.html").then((hit) => hit || caches.match("/pos"))),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(
      (cached) =>
        cached ||
        fetch(req).then((res) => {
          if (res.ok && url.origin === self.location.origin) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        }),
    ),
  );
});
