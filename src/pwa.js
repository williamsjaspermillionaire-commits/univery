import "./release-notice.js";

const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;

let deferredInstallPrompt = null;
let installUi = null;
let dismissedForSession = false;
try { dismissedForSession = sessionStorage.getItem("univery.install.dismissed") === "true"; } catch (_) {}

function installInstructions() {
  const ua = navigator.userAgent || "";
  const isIOS = /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  if (isIOS) {
    window.alert("Install UNIVERY: open this page in Safari, tap Share, then choose Add to Home Screen. If you are in WhatsApp or another in-app browser, first open the page in Safari.");
  } else if (isAndroid) {
    window.alert("Install UNIVERY: open this page in Google Chrome, tap the ⋮ menu, then choose Install app or Add to Home screen. If you are inside WhatsApp or another app, choose Open in Chrome first.");
  } else {
    window.alert("Install UNIVERY: open your browser menu and choose Install UNIVERY, Install app or Create shortcut. The wording depends on your browser.");
  }
}

async function installUnivery() {
  if (isStandalone()) return { outcome: "installed" };
  if (!deferredInstallPrompt) {
    installInstructions();
    return { outcome: "manual_instructions" };
  }
  const promptEvent = deferredInstallPrompt;
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    deferredInstallPrompt = null;
    return choice || { outcome: "dismissed" };
  } catch (error) {
    console.warn("UNIVERY installation prompt could not be opened:", error);
    return { outcome: "error" };
  }
}

window.UNIVERY_INSTALL_APP = installUnivery;

function removeInstallUi() {
  installUi?.remove();
  installUi = null;
}

function showInstallUi() {
  if (installUi || isStandalone() || dismissedForSession) return;
  installUi = document.createElement("aside");
  installUi.className = "univery-install-prompt";
  installUi.setAttribute("aria-label", "Install UNIVERY");
  installUi.innerHTML =
    '<div class="univery-install-copy"><strong>Get the UNIVERY app</strong><span>Install UNIVERY on your home screen for quicker access.</span></div><button type="button" class="univery-install-action">Install</button><button type="button" class="univery-install-close" aria-label="Dismiss install prompt">×</button>';
  document.body.append(installUi);
  installUi.querySelector(".univery-install-close").addEventListener("click", () => {
    dismissedForSession = true;
    try { sessionStorage.setItem("univery.install.dismissed", "true"); } catch (_) {}
    removeInstallUi();
  });
  installUi.querySelector(".univery-install-action").addEventListener("click", async () => {
    const installButton = installUi?.querySelector(".univery-install-action");
    if (installButton) installButton.disabled = true;
    const choice = await installUnivery();
    if (choice.outcome === "accepted" || choice.outcome === "dismissed" || choice.outcome === "installed") {
      removeInstallUi();
    } else if (installButton) {
      installButton.disabled = false;
    }
  });
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  showInstallUi();
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  removeInstallUi();
});

window.addEventListener("load", () => {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/service-worker.js", { scope: "/" })
      .then((registration) => registration?.update().catch(() => {}))
      .catch((error) => console.warn("UNIVERY offline support could not be registered:", error));
  }
  if (!isStandalone()) showInstallUi();
});
