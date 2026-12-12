import "./airdrop-hero.css";
import { clamp, getAirdropSceneState } from "./airdrop-timeline.mjs";

const SKY_IMAGE = "https://images.unsplash.com/photo-1761981532566-81ddefb41639?auto=format&fit=crop&fm=jpg&q=84&w=2400";
const FALLBACK_AIRCRAFT_IMAGE = "https://images.unsplash.com/photo-1758265861883-0b85a8d6303e?auto=format&fit=crop&fm=jpg&q=82&w=2000";
const PARACHUTE_MODEL = "https://cdn.mint.gg/owned-artifacts/26a4da4f123339113f5f21efd0bfa34d3d1ce42b4175d5d5ea039b499ed09a10";
const MODEL_VIEWER_SCRIPT = "https://cdn.jsdelivr.net/npm/@google/model-viewer@4.4.0/dist/model-viewer.min.js";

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
          <iframe class="univery-airdrop-aircraft" src="https://sketchfab.com/models/809e3e068f324db6b9cfe57611a69726/embed?autostart=1&preload=1&transparent=1&ui_infos=0&ui_controls=0&ui_stop=0&ui_watermark=0&ui_watermark_link=0&ui_help=0&ui_settings=0&ui_vr=0&ui_fullscreen=0" title="Animated C-17 Globemaster III cargo aircraft" allow="autoplay; fullscreen; xr-spatial-tracking" loading="eager" referrerpolicy="strict-origin-when-cross-origin"></iframe>
          <div class="univery-airdrop-clouds univery-airdrop-clouds-front"></div>
          <div class="univery-airdrop-horizon"></div>
        </div>
        <div class="univery-airdrop-terrain" aria-hidden="true">
          <div class="univery-airdrop-terrain-skyline"></div>
          <div class="univery-airdrop-terrain-ridge"></div>
          <div class="univery-airdrop-terrain-ground">
            <div class="univery-airdrop-terrain-road"></div>
            <div class="univery-airdrop-terrain-pad"><span>U</span><i></i></div>
            <div class="univery-airdrop-terrain-grass"></div>
          </div>
          <div class="univery-airdrop-impact-ring"></div>
          <div class="univery-airdrop-impact-dust"></div>
        </div>
        <div class="univery-airdrop-cargo-ramp" aria-hidden="true"><span></span></div>
        <div class="univery-airdrop-goods" aria-hidden="true">
          <i class="univery-airdrop-good good-one"><b>U</b></i>
          <i class="univery-airdrop-good good-two"><b>U</b></i>
          <i class="univery-airdrop-good good-three"><b>U</b></i>
          <div class="univery-airdrop-secondary-cargo cargo-left" aria-hidden="true"><svg viewBox="0 0 240 150" role="presentation"><path d="M12 76C22 26 62 8 120 8s98 18 108 68c-32 23-65 34-108 34S44 99 12 76Z" fill="#f7f7f2" stroke="#fff" stroke-width="3"/><path d="M12 76c32 23 65 34 108 34V8C62 8 22 26 12 76Z" fill="#d9d8ce"/><path d="M120 8v102M60 18l60 92m60-92-60 92" stroke="#aeb3aa" stroke-width="2"/><path d="M24 69c30 19 62 27 96 27s66-8 96-27" fill="none" stroke="#c8ff45" stroke-width="6"/><path d="M25 76 95 132m-35-33 48 33m12-22v22m12-22-12 22m60-55-70 55" fill="none" stroke="#f7f7f2" stroke-width="2"/></svg><span class="cargo-box"><b>univery</b><small>DELIVERY</small></span></div>
          <div class="univery-airdrop-secondary-cargo cargo-right" aria-hidden="true"><svg viewBox="0 0 240 150" role="presentation"><path d="M12 76C22 26 62 8 120 8s98 18 108 68c-32 23-65 34-108 34S44 99 12 76Z" fill="#f7f7f2" stroke="#fff" stroke-width="3"/><path d="M12 76c32 23 65 34 108 34V8C62 8 22 26 12 76Z" fill="#d9d8ce"/><path d="M120 8v102M60 18l60 92m60-92-60 92" stroke="#aeb3aa" stroke-width="2"/><path d="M24 69c30 19 62 27 96 27s66-8 96-27" fill="none" stroke="#c8ff45" stroke-width="6"/><path d="M25 76 95 132m-35-33 48 33m12-22v22m12-22-12 22m60-55-70 55" fill="none" stroke="#f7f7f2" stroke-width="2"/></svg><span class="cargo-box"><b>univery</b><small>ESSENTIALS</small></span></div>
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
            <span class="univery-airdrop-box-brand"><img src="/univery-logo.png" alt="" style="display:inline-block;width:clamp(13px,1.7vw,22px);height:clamp(13px,1.7vw,22px);object-fit:contain;vertical-align:middle;margin-right:3px"><b>univery</b></span>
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
  const ramp = section.querySelector(".univery-airdrop-cargo-ramp");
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
    const nav = site.querySelector(".topbar");
    const navBottom = Math.max(0, nav?.getBoundingClientRect().bottom || 0);
    const sceneHeight = Math.max(1, window.innerHeight - navBottom);
    const sceneActive = rect.top <= navBottom && rect.bottom >= window.innerHeight;

    // Some mobile browser/layout ancestors disable position:sticky. Pin the scene
    // explicitly while its story section crosses the viewport, then release it.
    sticky.style.position = sceneActive ? "fixed" : "absolute";
    sticky.style.top = sceneActive ? navBottom + "px" : (rect.top > navBottom ? "0px" : Math.max(0, section.offsetHeight - sceneHeight) + "px");
    sticky.style.left = "0";
    sticky.style.width = "100%";
    sticky.style.height = sceneHeight + "px";
    sticky.style.maxHeight = "none";
    sticky.style.zIndex = "1";

    const scrollable = Math.max(1, section.offsetHeight - sceneHeight);
    const p = reduced ? 0.52 : clamp((navBottom - rect.top) / scrollable);
    const state = getAirdropSceneState(p, window.matchMedia?.("(max-width: 760px)")?.matches === true);

    sticky.style.setProperty("--airdrop-progress", state.progress.toFixed(4));
    sticky.style.setProperty("--airdrop-plane-y", state.planeY.toFixed(2) + "vh");
    sticky.style.setProperty("--airdrop-cargo-y", state.cargoY.toFixed(2) + "vh");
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
    sticky.style.setProperty("--airdrop-ramp", state.rampOpen.toFixed(3));
    sticky.style.setProperty("--airdrop-goods", state.goodsDrop.toFixed(3));
    sticky.style.setProperty("--airdrop-goods-y", (state.goodsDrop * (mobile ? 24 : 32)).toFixed(2) + "vh");
    sticky.style.setProperty("--airdrop-terrain", state.terrain.toFixed(3));
    sticky.style.setProperty("--airdrop-impact", state.impact.toFixed(3));
    sticky.style.setProperty("--airdrop-site-reveal", state.siteReveal.toFixed(3));
    sticky.style.setProperty("--airdrop-shadow-opacity", (0.25 + state.landed * 0.65).toFixed(3));
    sticky.style.setProperty("--airdrop-shadow-scale", (1 + state.landed * 1.6).toFixed(3));
    progressBar.style.transform = "scaleX(" + state.progress + ")";

    if (state.progress > 0.30 && !parachuteRequested) {
      parachuteRequested = true;
      modelViewerReady.then((ready) => {
        if (ready && parachute && !parachute.hasAttribute("src")) parachute.setAttribute("src", parachute.dataset.modelSrc);
      });
    }

    const stage = state.progress < 0.29 ? 0 : state.progress < 0.43 ? 1 : state.progress < 0.61 ? 2 : state.progress < 0.91 ? 3 : 4;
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

  // Wait for Sketchfab's actual WebGL viewer-ready message; iframe load alone is not proof
  // that the 3D aircraft rendered successfully.
  const onAircraftMessage = (event) => {
    if (event.source !== plane?.contentWindow || event.origin !== "https://sketchfab.com" || event.data?.type !== "viewerready") return;
    sticky.classList.add("airdrop-model-ready");
    fallbackAircraft?.setAttribute("hidden", "");
    schedule();
    window.removeEventListener("message", onAircraftMessage);
  };
  window.addEventListener("message", onAircraftMessage);
  plane?.addEventListener("load", () => {
    plane.contentWindow?.postMessage({ type: "subscribe", eventName: "viewerready" }, "https://sketchfab.com");
  }, { once: true });
  plane?.addEventListener("error", () => sticky.classList.add("airdrop-model-fallback"), { once: true });
  // A stalled third-party model must never leave a blank sky where the aircraft belongs.
  window.setTimeout(() => {
    if (!sticky.classList.contains("airdrop-model-ready")) sticky.classList.add("airdrop-model-fallback");
  }, 12000);
  parachute?.addEventListener("load", () => sticky.classList.add("airdrop-parachute-ready"), { once: true });
  parachute?.addEventListener("error", () => sticky.classList.add("airdrop-parachute-fallback"), { once: true });
  fallbackAircraft?.addEventListener("error", () => sticky.classList.add("airdrop-image-fallback"), { once: true });
  modelViewerReady.then((ready) => { if (!ready) sticky.classList.add("airdrop-parachute-fallback"); });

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
