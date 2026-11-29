/* Firebase Cloud Messaging background worker for UNIVERY.
   Keep this config in sync with src/firebase.js. */
importScripts("https://www.gstatic.com/firebasejs/12.0.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/12.0.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyCmz16hWXiCqQPDykzLWdBx--4C8n0khQk",
  authDomain: "univery-7d8e8.firebaseapp.com",
  projectId: "univery-7d8e8",
  storageBucket: "univery-7d8e8.firebasestorage.app",
  messagingSenderId: "1019910226406",
  appId: "1:1019910226406:web:8546cc2aaeabfc7cf99627",
  measurementId: "G-9ZYDYLXG0K",
});

const messaging = firebase.messaging();
messaging.onBackgroundMessage((payload) => {
  const title = payload?.notification?.title || "UNIVERY";
  const options = {
    body: payload?.notification?.body || "You have a new update.",
    icon: "/favicon.svg",
    badge: "/favicon.svg",
    data: payload?.data || {},
  };
  self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification?.data?.url || "/";
  event.waitUntil(clients.openWindow(target));
});
