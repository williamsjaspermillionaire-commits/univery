import { initializeApp } from "firebase/app";
import { getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";

const firebaseConfig = {
  apiKey: "AIzaSyCmz16hWXiCqQPDykzLWdBx--4C8n0khQk",
  authDomain: "univery-7d8e8.firebaseapp.com",
  projectId: "univery-7d8e8",
  storageBucket: "univery-7d8e8.firebasestorage.app",
  messagingSenderId: "1019910226406",
  appId: "1:1019910226406:web:8546cc2aaeabfc7cf99627",
  measurementId: "G-9ZYDYLXG0K",
};

export const firebaseApp = initializeApp(firebaseConfig);

let messagingInstance;

export async function getFirebaseMessaging() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  if (!(await isSupported())) return null;
  messagingInstance ??= getMessaging(firebaseApp);
  return messagingInstance;
}

/**
 * Ask for notification permission only after an explicit user action.
 * Supply the Web Push public VAPID key after it is created in Firebase Console.
 */
export async function enablePushNotifications(vapidPublicKey = import.meta.env.VITE_FIREBASE_VAPID_KEY) {
  if (!vapidPublicKey) throw new Error("Firebase Web Push VAPID key is not configured.");
  const messaging = await getFirebaseMessaging();
  if (!messaging) throw new Error("Push notifications are not supported in this browser.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { permission, token: null };
  const registration = await navigator.serviceWorker.register("/service-worker.js", { scope: "/" });
  const token = await getToken(messaging, { vapidKey: vapidPublicKey, serviceWorkerRegistration: registration });
  return { permission, token: token || null };
}

export async function getExistingPushToken(vapidPublicKey = import.meta.env.VITE_FIREBASE_VAPID_KEY) {
  if (!vapidPublicKey || typeof window === "undefined" || !("serviceWorker" in navigator) || typeof Notification === "undefined") return null;
  if (Notification.permission !== "granted") return null;
  const messaging = await getFirebaseMessaging();
  if (!messaging) return null;
  const registration = await navigator.serviceWorker.getRegistration("/service-worker.js");
  if (!registration) return null;
  return getToken(messaging, { vapidKey: vapidPublicKey, serviceWorkerRegistration: registration });
}

export async function listenForForegroundPush(callback) {
  const messaging = await getFirebaseMessaging();
  if (!messaging) return () => {};
  return onMessage(messaging, callback);
}
