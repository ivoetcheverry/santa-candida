const APP_VERSION = "2026-12-02-v1"; // <-- Cambiá esto cada vez que subas una nueva versión
const CACHE_NAME = `santa-candida-offline-${APP_VERSION}`;

const CORE_ASSETS = [
  "./",
  "./index_7.html",
  "./manifest.json",
  "./logo.png"
];

const CDN_ASSETS = [
  "https://cdn.tailwindcss.com",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2",
  "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE_ASSETS);

      await Promise.allSettled(
        CDN_ASSETS.map(async (url) => {
          try {
            const response = await fetch(url, { mode: "cors" });
            if (response && (response.ok || response.type === "opaque")) {
              await cache.put(url, response);
            }
          } catch (err) {
            try {
              const opaqueRes = await fetch(url, { mode: "no-cors" });
              if (opaqueRes) await cache.put(url, opaqueRes);
            } catch (_) {}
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

  if (req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html")) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        const networkFetch = fetch(req)
          .then((netRes) => {
            if (netRes && netRes.ok) {
              const copy = netRes.clone();
              caches.open(CACHE_NAME).then((cache) => {
                cache.put("./index_7.html", copy.clone());
                cache.put("./", copy);
              });
            }
            return netRes;
          })
          .catch(() => null);

        if (cached) return cached;

        return networkFetch.then((netRes) => {
          return netRes || caches.match("./index_7.html") || caches.match("./");
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;

      return fetch(req)
        .then((netRes) => {
          if (netRes && (netRes.ok || netRes.type === "opaque")) {
            const copy = netRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return netRes;
        })
        .catch(() => new Response("", { status: 503, statusText: "Offline" }));
    })
  );
});