const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;

let deferredInstallPrompt = null;
let installUi = null;

async function installUnivery() {
  if (isStandalone()) return { outcome: "installed" };
  if (!deferredInstallPrompt) {
    const ua = navigator.userAgent || "";
    const isAndroid = /Android/i.test(ua);
    const isIOS = /iPhone|iPad|iPod/i.test(ua);
    if (isAndroid) {
      // In-app browsers and custom tabs often suppress beforeinstallprompt.
      // Hand the user off to Chrome, where the installability UI is available.
      window.location.href = "intent://univery.vercel.app/?source=install#Intent;scheme=https;package=com.android.chrome;end";
      return { outcome: "external_browser" };
    }
    if (isIOS) {
      window.alert("To install UNIVERY on iPhone or iPad: open this page in Safari, tap Share, then choose Add to Home Screen.");
      return { outcome: "manual_instructions" };
    }
    window.alert("To install UNIVERY, open your browser menu and choose Install app or Add to Home Screen.");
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
  if (installUi || isStandalone() || !deferredInstallPrompt) return;

  installUi = document.createElement("aside");
  installUi.className = "univery-install-prompt";
  installUi.setAttribute("aria-label", "Install UNIVERY");
  installUi.innerHTML =
    '<div class="univery-install-copy"><strong>Get the UNIVERY app</strong><span>Install for quick access from your home screen.</span></div><button type="button" class="univery-install-action">Install</button><button type="button" class="univery-install-close" aria-label="Dismiss install prompt">×</button>';

  document.body.append(installUi);
  installUi.querySelector(".univery-install-close").addEventListener("click", removeInstallUi);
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
      .catch((error) => console.warn("UNIVERY offline support could not be registered:", error));
  }
});
