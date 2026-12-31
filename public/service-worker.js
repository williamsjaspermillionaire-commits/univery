/* UNIVERY PWA service worker. Keep network-only operations out of the cache. */
let univeryMessaging = null;
try {
  importScripts("https://www.gstatic.com/firebasejs/12.0.0/firebase-app-compat.js");
  importScripts("https://www.gstatic.com/firebasejs/12.0.0/firebase-messaging-compat.js");
  if (self.firebase?.messaging) {
    self.firebase.initializeApp({
      apiKey: "AIzaSyCmz16hWXiCqQPDykzLWdBx--4C8n0khQk",
      authDomain: "univery-7d8e8.firebaseapp.com",
      projectId: "univery-7d8e8",
      storageBucket: "univery-7d8e8.firebasestorage.app",
      messagingSenderId: "1019910226406",
      appId: "1:1019910226406:web:8546cc2aaeabfc7cf99627",
      measurementId: "G-9ZYDYLXG0K"
    });
    univeryMessaging = self.firebase.messaging();
    univeryMessaging.onBackgroundMessage((payload) => {
      const title = payload?.notification?.title || "UNIVERY";
      self.registration.showNotification(title, {
        body: payload?.notification?.body || "You have a new update.",
        icon: "/univery-mark.png",
        badge: "/univery-mark.png",
        data: payload?.data || {}
      });
    });
  }
} catch (error) {
  // Push is optional; a blocked Firebase CDN must never prevent PWA installation.
  console.warn("UNIVERY background push is unavailable in this browser session.", error);
}

const CACHE_NAME = "univery-shell-v5";
const APP_SHELL = [
  "/univery-mark.png",
  "/univery-logo.png",
  "/univery-pwa.svg",
  "/univery-192.png",
  "/univery-512.png",
  "/manifest.webmanifest",
  "/francis-odeyemi-campus.jpg",
  "/uniport-campus-library.jpg"
];

// Vite rewrites production entry points to hashed /assets files; discover the
// critical same-origin scripts and stylesheets from the actual deployed shell
// rather than caching development-only source paths which are absent in dist.
function shellEntryAssets(html) {
  const assets = new Set();
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
    const source = tag.match(/\b(?:src|href)\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!source) continue;
    const url = new URL(source, self.location.origin);
    if (url.origin !== self.location.origin || !/\.(?:js|css)$/.test(url.pathname)) continue;
    if (/^\/(rest|auth|functions|storage|realtime|api)(\/|$)/.test(url.pathname)) continue;
    assets.add(url.pathname + url.search);
  }
  return [...assets];
}

async function cacheShellAsset(cache, url) {
  const response = await fetch(url, { cache: "reload" });
  if (!response.ok) throw new Error("App shell asset unavailable: " + url);
  const type = response.headers.get("content-type") || "";
  // Some SPA hosts rewrite missing static paths to their HTML index; never
  // cache that response as a JavaScript or CSS file.
  if (new URL(url, self.location.origin).pathname.endsWith(".js") && !/javascript|ecmascript/i.test(type)) throw new Error("Invalid JS response: " + url);
  if (new URL(url, self.location.origin).pathname.endsWith(".css") && !/text\/css/i.test(type)) throw new Error("Invalid CSS response: " + url);
  await cache.put(url, response);
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const shell = await fetch("/index.html", { cache: "reload" });
    if (!shell.ok) throw new Error("App shell unavailable");
    const html = await shell.clone().text();
    const entryAssets = shellEntryAssets(html);
    if (!entryAssets.some((path) => path.endsWith(".js")) || !entryAssets.some((path) => path.endsWith(".css"))) {
      throw new Error("App shell entry assets unavailable");
    }
    await cache.put("/", shell.clone());
    await cache.put("/index.html", shell);
    // Core entry failure must keep the previous working service worker alive.
    await Promise.all(entryAssets.map((url) => cacheShellAsset(cache, url)));
    // Optional branding assets should not prevent installation.
    await Promise.allSettled(APP_SHELL.map((url) => cacheShellAsset(cache, url)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("univery-") && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (/^\/(rest|auth|functions|storage|realtime|api)(\/|$)/.test(url.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME)
            .then((cache) => cache.put("/index.html", copy))
            .catch(() => {}));
        }
        return response;
      }).catch(async () => (await caches.match(request)) || (await caches.match("/index.html")) || Response.error())
    );
    return;
  }

  if (/\.(?:js|css|svg|png|jpe?g|webp|woff2?|webmanifest)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const refresh = fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE_NAME)
              .then((cache) => cache.put(request, copy))
              .catch(() => {}));
          }
          return response;
        }).catch(() => cached || Response.error());
        return cached || refresh;
      })
    );
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification?.data?.url || "/";
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(target);
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
