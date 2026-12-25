// Service Worker — CCMieles
// Cache-first para assets estáticos, network-first para navegación.
const CACHE = "ccmieles-v2";
const OFFLINE_URL = "/offline";

const PRECACHE = [
  "/",
  "/nosotros",
  "/eventos",
  "/visita",
  "/oracion-peticion",
  OFFLINE_URL,
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.allSettled(PRECACHE.map((url) => c.add(url).catch(() => {})))
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;

  const url = new URL(e.request.url);

  // No interceptar rutas de API ni admin
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin")) return;

  // Navegación: network-first, fallback a caché, luego offline
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request)
        .then((r) => {
          // Sólo páginas sanas: un 500 o una redirección cacheados romperían
          // el modo sin conexión.
          if (r.ok && !r.redirected) {
            const copia = r.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copia));
          }
          return r;
        })
        .catch(() =>
          caches
            .match(e.request)
            .then((cached) => cached || caches.match(OFFLINE_URL))
        )
    );
    return;
  }

  // Assets estáticos (_next/static): cache-first
  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(
      caches.match(e.request).then(
        (cached) =>
          cached ||
          fetch(e.request).then((r) => {
            // clone() ANTES de devolver r: si se clona después, el navegador
            // ya puede estar leyendo el cuerpo ("body already used").
            if (r.ok) {
              const copia = r.clone();
              caches.open(CACHE).then((c) => c.put(e.request, copia));
            }
            return r;
          })
      )
    );
  }
});
