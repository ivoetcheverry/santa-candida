const APP_VERSION = "2026-12-24-v4";
const CACHE_NAME = `santa-candida-offline-${APP_VERSION}`;

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./logo.png"
];

const CDN_ASSETS = [
  "https://cdn.tailwindcss.com",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2",
  "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        CORE_ASSETS.map(async (url) => {
          const res = await fetch(url, { cache: "reload" });
          if (res && res.ok) {
            await cache.put(url, res);
          }
        })
      );

      await Promise.allSettled(
        CDN_ASSETS.map(async (url) => {
          try {
            const response = await fetch(url, { mode: "cors" });
            if (response && (response.ok || response.type === "opaque")) {
              await cache.put(url, response);
            }
          } catch (_) {
            try {
              const opaqueRes = await fetch(url, { mode: "no-cors" });
              if (opaqueRes) await cache.put(url, opaqueRes);
            } catch (__) {}
          }
        })
      );
    })
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) return caches.delete(key);
        })
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;

  if (req.method !== "GET" || req.url.includes("supabase.co")) {
    return;
  }

  // No cachear nunca sw.js para que el celular detecte nuevas versiones al instante
  if (req.url.includes("sw.js")) {
    event.respondWith(fetch(req, { cache: "no-store" }));
    return;
  }

  // Navegación / HTML: Network First con fallback a caché si no hay señal
  if (req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const netRes = await fetch(req, { cache: "no-cache" });
          if (netRes && netRes.ok) {
            await cache.put("./index.html", netRes.clone());
            await cache.put("./", netRes.clone());
            return netRes;
          }
        } catch (_) {}

        const cached =
          (await cache.match(req, { ignoreSearch: true })) ||
          (await cache.match("./index.html")) ||
          (await cache.match("./"));

        return (
          cached ||
          new Response("Sin conexión", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          })
        );
      })()
    );
    return;
  }

  // Otros recursos (CSS, JS, imágenes, CDN): Cache First con actualización en segundo plano
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req, { ignoreSearch: true });

      const networkPromise = fetch(req)
        .then(async (netRes) => {
          if (netRes && (netRes.ok || netRes.type === "opaque")) {
            await cache.put(req, netRes.clone());
          }
          return netRes;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      const netRes = await networkPromise;
      return netRes || new Response("", { status: 503, statusText: "Offline" });
    })()
  );
});
