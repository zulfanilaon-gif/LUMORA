const CACHE_NAME = "lumora-github-v4";

const CORE = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./manifest.json",
  "./icon.svg"
];

// ========================================
// INSTALL
// ========================================

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE))
  );

  self.skipWaiting();
});

// ========================================
// ACTIVATE
// ========================================

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key =>
            key.startsWith("lumora-") &&
            key !== CACHE_NAME
          )
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

// ========================================
// FETCH - NETWORK FIRST
// ========================================

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  if (url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      try {
        const response = await fetch(
          event.request,
          { cache: "no-cache" }
        );

        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(
            event.request,
            response.clone()
          );
        }

        return response;
      } catch (error) {
        const cached = await caches.match(event.request);

        if (cached) return cached;

        if (event.request.mode === "navigate") {
          const fallback = await caches.match("./index.html");
          if (fallback) return fallback;
        }

        return new Response("Offline", {
          status: 503
        });
      }
    })()
  );
});

// ========================================
// PUSH NOTIFICATION
// ========================================

self.addEventListener("push", event => {
  let payload = {};

  try {
    payload = event.data ? event.data.json() : {};
  } catch (_) {
    payload = {
      body: event.data
        ? event.data.text()
        : "มีการแจ้งเตือนใหม่จาก LUMORA"
    };
  }

  const title = payload.title || "LUMORA · Smart Home";

  const options = {
    body: payload.body || "มีเหตุการณ์ใหม่จากบ้านของคุณ",
    icon: "./icon.svg",
    badge: "./icon.svg",
    tag: payload.tag || "lumora-notification",
    renotify: false,
    data: {
      url: payload.url || "./"
    }
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

// ========================================
// NOTIFICATION CLICK
// ========================================

self.addEventListener("notificationclick", event => {
  event.notification.close();

  const target = new URL(
    event.notification.data?.url || "./",
    self.registration.scope
  ).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true
      });

      for (const client of windows) {
        if (
          client.url.startsWith(self.registration.scope) &&
          "focus" in client
        ) {
          await client.focus();

          if ("navigate" in client) {
            await client.navigate(target);
          }

          return;
        }
      }

      await self.clients.openWindow(target);
    })()
  );
});