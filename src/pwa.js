const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;

let deferredInstallPrompt = null;
let installUi;

function ensureInstallUi() {
  if (installUi || isStandalone()) return;
  installUi = document.createElement("aside");
  installUi.className = "univery-install-prompt";
  installUi.setAttribute("aria-label", "Install UNIVERY");
  installUi.innerHTML = '<div class="univery-install-copy"><strong>Get the UNIVERY app</strong><span>Install for quick access from your home screen.</span></div><button type="button" class="univery-install-action">Install</button><button type="button" class="univery-install-close" aria-label="Dismiss install prompt">×</button>';
  document.body.append(installUi);
  installUi.querySelector(".univery-install-close").addEventListener("click", () => installUi.remove());
  installUi.querySelector(".univery-install-action").addEventListener("click", async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      installUi?.remove();
      installUi = null;
      return;
    }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const instructions = ios
      ? "On iPhone or iPad: tap Share in Safari, then choose Add to Home Screen."
      : "Open your browser menu and choose Install app or Add to Home Screen.";
    const message = document.createElement("div");
    message.className = "univery-install-help";
    message.setAttribute("role", "status");
    message.textContent = instructions;
    installUi?.querySelector(".univery-install-copy")?.append(message);
  });
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  ensureInstallUi();
});
window.addEventListener("appinstalled", () => {
  installUi?.remove();
  installUi = null;
  deferredInstallPrompt = null;
});
window.addEventListener("load", () => {
  if (!isStandalone()) ensureInstallUi();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/service-worker.js", { scope: "/" })
      .catch((error) => console.warn("UNIVERY offline support could not be registered:", error));
  }
});
