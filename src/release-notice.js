import { releaseSignature, hasNewRelease } from "./release-signature.mjs";

// The existing service worker remains unchanged. A long-lived installed app
// can retain an old in-memory bundle even while the current site is deployed.
// Check the public HTML entry only and offer a user-controlled refresh.
const current = releaseSignature(document, window.location.origin);
const checkInterval = 90_000;
let checkedAt = 0, checking = false, dismissed = null, notice = null, shown = null;

function closeNotice() {
  notice?.remove();
  notice = null;
  shown = null;
}

function showNotice(latest) {
  if (dismissed === latest || shown === latest || !document.body) return;
  closeNotice();
  notice = document.createElement("aside");
  notice.className = "univery-release-notice";
  notice.setAttribute("aria-label", "UNIVERY app update");
  notice.innerHTML = '<div role="status" class="univery-release-copy"><strong>Update available</strong><span>Refresh when you’re ready to use the latest UNIVERY.</span></div><button type="button" class="univery-release-refresh">Refresh app</button><button type="button" class="univery-release-dismiss" aria-label="Dismiss this update">×</button>';
  shown = latest;
  notice.querySelector(".univery-release-refresh").addEventListener("click", () => {
    // Explicit user action only; do not clear browser storage or force reloads.
    window.location.reload();
  });
  notice.querySelector(".univery-release-dismiss").addEventListener("click", () => {
    dismissed = latest;
    closeNotice();
  });
  document.body.append(notice);
}

async function checkRelease() {
  if (!current || checking || document.visibilityState !== "visible" || navigator.onLine === false) return;
  const now = Date.now();
  if (now - checkedAt < checkInterval) return;
  checkedAt = now;
  checking = true;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(new URL("/", window.location.origin), {
      cache: "no-store", credentials: "omit", signal: controller.signal
    });
    if (!response.ok || !/text\/html/i.test(response.headers.get("content-type") || "")) return;
    const doc = new DOMParser().parseFromString(await response.text(), "text/html");
    const latest = releaseSignature(doc, window.location.origin);
    if (hasNewRelease(current, latest)) showNotice(latest);
    else if (latest === current) closeNotice();
  } catch (_) {
    // Offline/timeout or temporary deployment failure is not an available update.
  } finally {
    window.clearTimeout(timeout);
    checking = false;
  }
}

if (current) {
  window.addEventListener("load", checkRelease);
  window.addEventListener("focus", checkRelease);
  window.addEventListener("online", checkRelease);
  document.addEventListener("visibilitychange", checkRelease);
  window.setInterval(checkRelease, 5 * 60_000);
}
