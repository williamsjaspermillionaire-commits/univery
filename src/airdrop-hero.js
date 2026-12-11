import "./airdrop-hero.css";

const SKY_IMAGE = "https://images.unsplash.com/photo-1761981532566-81ddefb41639?auto=format&fit=crop&fm=jpg&q=84&w=2400";
const FALLBACK_AIRCRAFT_IMAGE = "https://images.unsplash.com/photo-1758265861883-0b85a8d6303e?auto=format&fit=crop&fm=jpg&q=82&w=2000";
const AIRCRAFT_MODEL = "https://cdn.mint.gg/owned-artifacts/e2220dc267ffa54926bd4f51c2382a539127efc05d4f8642ec381309eec22d98";
const PARACHUTE_MODEL = "https://cdn.mint.gg/owned-artifacts/26a4da4f123339113f5f21efd0bfa34d3d1ce42b4175d5d5ea039b499ed09a10";
const MODEL_VIEWER_SCRIPT = "https://cdn.jsdelivr.net/npm/@google/model-viewer@4.4.0/dist/model-viewer.min.js";

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const smooth = (start, end, value) => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};

export function getAirdropSceneState(progress, isMobile = false) {
  const p = clamp(Number.isFinite(progress) ? progress : 0);
  const planeTravel = smooth(0, 0.62, p);
  const release = smooth(0.34, 0.46, p);
  const canopyOpen = smooth(0.43, 0.58, p);
  const descent = smooth(0.49, 0.94, p);
  const landed = smooth(0.92, 1, p);

  return {
    progress: p,
    planeY: -30 + planeTravel * 124,
    planeScale: 0.94 + smooth(0.18, 0.62, p) * 0.12,
    planeOpacity: 1 - smooth(0.66, 0.78, p) * 0.96,
    planeBank: Math.sin(p * Math.PI * 2.2) * (1 - smooth(0.52, 0.72, p)) * 2.2,
    release,
    canopyOpen,
    descent,
    packageY: (isMobile ? 27 : 35) + descent * (isMobile ? 78 : 82),
    packageScale: 0.72 + release * 0.16 + descent * 0.2,
    packageTilt: Math.sin(p * Math.PI * 7) * (1 - landed) * 2.2,
    packageOpacity: smooth(0.35, 0.41, p),
    landed
  };
}

function loadModelViewer() {
  if (!("customElements" in window)) return Promise.reject(new Error("Custom elements are not supported"));
  if (customElements.get("model-viewer")) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let script = document.querySelector('script[data-univery-model-viewer]');
    if (script?.dataset.failed === "true") {
      reject(new Error("3D viewer could not be loaded"));
      return;
    }
    if (!script) {
      script = document.createElement("script");
      script.type = "module";
      script.src = MODEL_VIEWER_SCRIPT;
      script.integrity = "sha384-wjsPzEO+lXOf7d9csIDfAQpPt2OKuUU3m0K9qsdKIuzX4N8czSF6hdh23eAbZa3p";
      script.crossOrigin = "anonymous";
      script.dataset.univeryModelViewer = "true";
      script.onerror = () => {
        script.dataset.failed = "true";
        reject(new Error("3D viewer could not be loaded"));
      };
      document.head.append(script);
    } else {
      script.addEventListener("error", () => reject(new Error("3D viewer could not be loaded")), { once: true });
    }
    customElements.whenDefined("model-viewer").then(resolve);
  });
}

function markup() {
  return `
    <section class="univery-airdrop-story" data-airdrop-story aria-label="UNIVERY delivery story">
      <div class="univery-airdrop-sticky">
        <div class="univery-airdrop-sky" aria-hidden="true">
          <img class="univery-airdrop-sky-photo" src="${SKY_IMAGE}" alt="" fetchpriority="high" decoding="async">
          <div class="univery-airdrop-clouds univery-airdrop-clouds-back"></div>
          <img class="univery-airdrop-fallback-aircraft" src="${FALLBACK_AIRCRAFT_IMAGE}" alt="" decoding="async">
          <model-viewer class="univery-airdrop-aircraft" src="${AIRCRAFT_MODEL}" alt="Four-engine cargo transport aircraft in flight" camera-orbit="-34deg 68deg 165%" camera-target="0m 0.12m 0m" field-of-view="34deg" environment-image="neutral" exposure="1.12" shadow-intensity="1.1" shadow-softness="0.9" tone-mapping="commerce" interaction-prompt="none" loading="eager" reveal="auto" disable-zoom touch-action="pan-y" aria-label="Interactive 3D cargo aircraft"></model-viewer>
          <div class="univery-airdrop-clouds univery-airdrop-clouds-front"></div>
          <div class="univery-airdrop-horizon"></div>
        </div>
        <div class="univery-airdrop-vignette" aria-hidden="true"></div>
        <div class="univery-airdrop-copy">
          <span class="univery-airdrop-kicker"><i></i> CAMPUS DELIVERY, REIMAGINED</span>
          <h1>Campus stress?<br><em>Leave it to us.</em></h1>
          <p>From the sky to your doorstep. Discover food, essentials and campus services with UNIVERY.</p>
          <div class="univery-airdrop-actions">
            <button type="button" class="public-button public-button-lime" data-public-auth="register">Get started <span aria-hidden="true">↗</span></button>
            <a class="public-button public-button-glass" href="/explore">Explore campus <span aria-hidden="true">↗</span></a>
          </div>
          <div class="univery-airdrop-location"><span aria-hidden="true">⌖</span> STARTING AT UNIPORT · CHOBA</div>
        </div>
        <div class="univery-airdrop-flight-tag" aria-hidden="true"><span class="univery-airdrop-live-dot"></span><span><b>UNIVERY AIR DELIVERY</b><small>THE JOURNEY STARTS ABOVE</small></span><strong>01 — 05</strong></div>
        <div class="univery-airdrop-package" aria-hidden="true">
          <model-viewer class="univery-airdrop-parachute" data-model-src="${PARACHUTE_MODEL}" alt="Open parachute carrying a delivery crate" camera-orbit="0deg 66deg 145%" camera-target="0m 0.62m 0m" field-of-view="34deg" environment-image="neutral" exposure="1.15" shadow-intensity="1.2" shadow-softness="1" tone-mapping="commerce" interaction-prompt="none" loading="lazy" reveal="auto" disable-zoom touch-action="pan-y"></model-viewer>
          <div class="univery-airdrop-fallback-package">
            <svg class="univery-airdrop-canopy" viewBox="0 0 420 250" role="presentation">
            <defs>
              <linearGradient id="univery-canopy-shade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".62" stop-color="#f4f2e9"/><stop offset="1" stop-color="#c9c7bc"/></linearGradient>
              <linearGradient id="univery-canopy-lime" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e6ff9c"/><stop offset="1" stop-color="#9fce25"/></linearGradient>
            </defs>
            <path d="M24 166C36 68 108 12 210 12s174 56 186 154c-54 37-108 55-186 55S78 203 24 166Z" fill="url(#univery-canopy-shade)" stroke="#fff" stroke-width="5"/>
            <path d="M24 166C78 203 132 221 210 221V13C108 13 36 68 24 166Z" fill="#fff" opacity=".55"/>
            <path d="M210 13c102 0 174 55 186 153-54 37-108 55-186 55Z" fill="#d9d8ce" opacity=".38"/>
            <path d="M210 14v207M113 36l97 185M307 36l-97 185M48 112l162 109M372 112 210 221" stroke="#c4c3b9" stroke-width="2" opacity=".75"/>
            <path d="M38 151c52 30 108 44 172 44s120-14 172-44" fill="none" stroke="url(#univery-canopy-lime)" stroke-width="8" opacity=".9"/>
            <g stroke="#f7f7f2" stroke-width="2.5" opacity=".92" fill="none"><path d="M38 166 168 245 210 277"/><path d="M112 203 190 251 210 277"/><path d="M210 221v56"/><path d="M308 203 230 251 210 277"/><path d="M382 166 252 245 210 277"/></g>
          </svg>
          <div class="univery-airdrop-box">
            <span class="univery-airdrop-box-tape"></span>
            <span class="univery-airdrop-box-brand">U</span>
            <span class="univery-airdrop-box-label">CAMPUS<br>ESSENTIALS</span>
          </div>
          <span class="univery-airdrop-package-shadow"></span>
          </div>
          <span class="univery-airdrop-drop-brand">UNIVERY</span>
        </div>
        <div class="univery-airdrop-caption" aria-live="polite">
          <span class="univery-airdrop-caption-index">01</span>
          <span><b class="univery-airdrop-caption-title">A better kind of delivery.</b><small class="univery-airdrop-caption-detail">Your campus essentials are on their way.</small></span>
        </div>
        <div class="univery-airdrop-scroll-cue"><span>SCROLL TO FOLLOW THE DELIVERY</span><i></i></div>
        <div class="univery-airdrop-progress" aria-hidden="true"><span></span></div>
        <a class="univery-airdrop-model-credit" href="https://mint.gg/free-3d-models/cargo-transport-plane" target="_blank" rel="noopener noreferrer">3D aircraft model · CC0</a>
      </div>
    </section>`;
}

export function mountAirdropHero(root = document) {
  const site = root.querySelector?.('.public-site[data-public-page="home"]');
  const main = site?.querySelector("main");
  if (!main || main.querySelector("[data-airdrop-story]")) return null;
  const oldHero = main.querySelector(".public-hero");
  if (!oldHero) return null;
  oldHero.classList.add("univery-airdrop-legacy-hero");
  oldHero.setAttribute("aria-hidden", "true");
  oldHero.inert = true;
  oldHero.style.display = "none";
  oldHero.insertAdjacentHTML("beforebegin", markup());

  const section = main.querySelector("[data-airdrop-story]");
  const sticky = section.querySelector(".univery-airdrop-sticky");
  const plane = section.querySelector(".univery-airdrop-aircraft");
  const packageEl = section.querySelector(".univery-airdrop-package");
  const fallbackAircraft = section.querySelector(".univery-airdrop-fallback-aircraft");
  const parachute = section.querySelector(".univery-airdrop-parachute");
  const captionIndex = section.querySelector(".univery-airdrop-caption-index");
  const captionTitle = section.querySelector(".univery-airdrop-caption-title");
  const captionDetail = section.querySelector(".univery-airdrop-caption-detail");
  const progressBar = section.querySelector(".univery-airdrop-progress span");
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
  const mobile = window.matchMedia?.("(max-width: 760px)")?.matches === true;
  const labels = [
    ["01", "A better kind of delivery.", "Your campus essentials are on their way."],
    ["02", "The cargo is released.", "A UNIVERY package begins its descent."],
    ["03", "Parachute deployed.", "A gentle descent, guided all the way down."],
    ["04", "Almost at your doorstep.", "Your delivery is getting closer."],
    ["05", "Delivery, made simple.", "Discover what you need on your campus."]
  ];
  let frame = 0;
  let lastStage = -1;
  let pointerFrame = 0;
  let pointer = null;
  let parachuteRequested = false;
  const modelViewerReady = loadModelViewer().then(() => true).catch(() => false);

  const render = () => {
    frame = 0;
    const rect = section.getBoundingClientRect();
    const scrollable = Math.max(1, section.offsetHeight - window.innerHeight);
    const p = reduced ? 0.52 : clamp(-rect.top / scrollable);
    const state = getAirdropSceneState(p, window.matchMedia?.("(max-width: 760px)")?.matches === true);

    sticky.style.setProperty("--airdrop-progress", state.progress.toFixed(4));
    sticky.style.setProperty("--airdrop-plane-y", state.planeY.toFixed(2) + "vh");
    sticky.style.setProperty("--airdrop-plane-scale", state.planeScale.toFixed(3));
    sticky.style.setProperty("--airdrop-plane-opacity", state.planeOpacity.toFixed(3));
    sticky.style.setProperty("--airdrop-plane-bank", state.planeBank.toFixed(2) + "deg");
    sticky.style.setProperty("--airdrop-release", state.release.toFixed(3));
    sticky.style.setProperty("--airdrop-canopy", state.canopyOpen.toFixed(3));
    sticky.style.setProperty("--airdrop-canopy-scale", (0.12 + state.canopyOpen * 0.88).toFixed(3));
    sticky.style.setProperty("--airdrop-parachute-scale", (0.42 + state.canopyOpen * 0.58).toFixed(3));
    sticky.style.setProperty("--airdrop-package-y", state.packageY.toFixed(2) + "vh");
    sticky.style.setProperty("--airdrop-package-scale", state.packageScale.toFixed(3));
    sticky.style.setProperty("--airdrop-package-tilt", state.packageTilt.toFixed(2) + "deg");
    sticky.style.setProperty("--airdrop-package-opacity", state.packageOpacity.toFixed(3));
    sticky.style.setProperty("--airdrop-landed", state.landed.toFixed(3));
    sticky.style.setProperty("--airdrop-shadow-opacity", (0.25 + state.landed * 0.65).toFixed(3));
    sticky.style.setProperty("--airdrop-shadow-scale", (1 + state.landed * 1.6).toFixed(3));
    progressBar.style.transform = "scaleX(" + state.progress + ")";

    if (state.progress > 0.30 && !parachuteRequested) {
      parachuteRequested = true;
      modelViewerReady.then((ready) => {
        if (ready && parachute && !parachute.hasAttribute("src")) parachute.setAttribute("src", parachute.dataset.modelSrc);
      });
    }

    const stage = state.progress < 0.34 ? 0 : state.progress < 0.47 ? 1 : state.progress < 0.64 ? 2 : state.progress < 0.91 ? 3 : 4;
    if (stage !== lastStage) {
      lastStage = stage;
      const [number, title, detail] = labels[stage];
      captionIndex.textContent = number;
      captionTitle.textContent = title;
      captionDetail.textContent = detail;
      sticky.dataset.airdropStage = String(stage);
    }
  };
  const schedule = () => {
    if (!frame) frame = window.requestAnimationFrame(render);
  };

  plane?.addEventListener("load", () => {
    sticky.classList.add("airdrop-model-ready");
    fallbackAircraft?.setAttribute("hidden", "");
    schedule();
  }, { once: true });
  plane?.addEventListener("error", () => sticky.classList.add("airdrop-model-fallback"), { once: true });
  parachute?.addEventListener("load", () => sticky.classList.add("airdrop-parachute-ready"), { once: true });
  parachute?.addEventListener("error", () => sticky.classList.add("airdrop-parachute-fallback"), { once: true });
  fallbackAircraft?.addEventListener("error", () => sticky.classList.add("airdrop-image-fallback"), { once: true });
  modelViewerReady.then((ready) => { if (!ready) sticky.classList.add("airdrop-model-fallback", "airdrop-parachute-fallback"); });

  if (reduced) {
    section.classList.add("airdrop-reduced-motion");
    sticky.dataset.airdropStage = "0";
    packageEl.style.setProperty("--airdrop-package-opacity", "1");
    packageEl.style.setProperty("--airdrop-canopy", "1");
    packageEl.style.setProperty("--airdrop-canopy-scale", "1");
    packageEl.style.setProperty("--airdrop-parachute-scale", "1");
    packageEl.style.setProperty("--airdrop-package-y", "12vh");
    sticky.style.setProperty("--airdrop-plane-y", "0vh");
    sticky.style.setProperty("--airdrop-plane-opacity", "1");
  } else {
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    if ("IntersectionObserver" in window) {
      const visibility = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) schedule();
      }, { rootMargin: "120px 0px" });
      visibility.observe(section);
    }
  }

  if (!reduced && !mobile && window.matchMedia?.("(hover: hover) and (pointer: fine)")?.matches) {
    sticky.addEventListener("pointermove", (event) => {
      const bounds = sticky.getBoundingClientRect();
      pointer = {
        x: (event.clientX - bounds.left) / Math.max(1, bounds.width) - 0.5,
        y: (event.clientY - bounds.top) / Math.max(1, bounds.height) - 0.5
      };
      if (pointerFrame) return;
      pointerFrame = window.requestAnimationFrame(() => {
        if (pointer) {
          sticky.style.setProperty("--airdrop-pointer-x", (pointer.x * 12).toFixed(2) + "px");
          sticky.style.setProperty("--airdrop-pointer-y", (pointer.y * 10).toFixed(2) + "px");
        }
        pointerFrame = 0;
      });
    }, { passive: true });
    sticky.addEventListener("pointerleave", () => {
      pointer = null;
      sticky.style.setProperty("--airdrop-pointer-x", "0px");
      sticky.style.setProperty("--airdrop-pointer-y", "0px");
    }, { passive: true });
  }
  render();
  return section;
}
