/* UNIVERY PWA service worker. Keep network-only operations out of the cache. */
importScripts("https://www.gstatic.com/firebasejs/12.0.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/12.0.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyCmz16hWXiCqQPDykzLWdBx--4C8n0khQk",
  authDomain: "univery-7d8e8.firebaseapp.com",
  projectId: "univery-7d8e8",
  storageBucket: "univery-7d8e8.firebasestorage.app",
  messagingSenderId: "1019910226406",
  appId: "1:1019910226406:web:8546cc2aaeabfc7cf99627",
  measurementId: "G-9ZYDYLXG0K"
});
const messaging = firebase.messaging();
messaging.onBackgroundMessage((payload) => {
  const title = payload?.notification?.title || "UNIVERY";
  self.registration.showNotification(title, {
    body: payload?.notification?.body || "You have a new update.",
    icon: "/univery-mark.png",
    badge: "/univery-mark.png",
    data: payload?.data || {}
  });
});

const CACHE_NAME = "univery-shell-v2";
const APP_SHELL = [
  "/",
  "/index.html",
  "/pwa.css",
  "/univery-mark.png",
  "/manifest.webmanifest"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(APP_SHELL.map(async (url) => {
      const response = await fetch(url, { cache: "reload" });
      if (!response.ok) throw new Error("App shell asset unavailable: " + url);
      const type = response.headers.get("content-type") || "";
      if (url.endsWith(".png") && !type.includes("image/")) throw new Error("Unexpected app icon response.");
      if (url.endsWith(".css") && !type.includes("text/css")) throw new Error("Unexpected stylesheet response.");
      if (url.endsWith(".webmanifest") && !type.includes("json")) throw new Error("Unexpected manifest response.");
      await cache.put(url, response);
    }));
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
          caches.open(CACHE_NAME).then((cache) => cache.put("/index.html", copy));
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
          if (response.ok) caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone()));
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