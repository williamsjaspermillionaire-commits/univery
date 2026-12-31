import "./airdrop-hero.css";
import { bindAirdropModel, getAirdropSceneState, getAirdropViewport, getAirdropPackageOffset } from "./airdrop-timeline.mjs";

const SKY_IMAGE = "https://images.unsplash.com/photo-1761981532566-81ddefb41639?auto=format&fit=crop&fm=jpg&q=84&w=2400";
const FALLBACK_AIRCRAFT_IMAGE = "https://images.unsplash.com/photo-1758265861883-0b85a8d6303e?auto=format&fit=crop&fm=jpg&q=82&w=2000";
const AIRCRAFT_MODEL = "https://cdn.mint.gg/owned-artifacts/e2220dc267ffa54926bd4f51c2382a539127efc05d4f8642ec381309eec22d98";
const PARACHUTE_MODEL = "https://cdn.mint.gg/owned-artifacts/26a4da4f123339113f5f21efd0bfa34d3d1ce42b4175d5d5ea039b499ed09a10";
const MODEL_VIEWER_SCRIPT = "https://cdn.jsdelivr.net/npm/@google/model-viewer@4.4.0/dist/model-viewer.min.js";

let modelViewerPromise;
function loadModelViewer() {
  if (!("customElements" in window)) return Promise.reject(new Error("Custom elements are not supported"));
  if (customElements.get("model-viewer")) return Promise.resolve();
  if (modelViewerPromise) return modelViewerPromise;

  modelViewerPromise = new Promise((resolve, reject) => {
    let script = document.querySelector('script[data-univery-model-viewer]');
    const fail = () => {
      if (script) script.dataset.failed = "true";
      reject(new Error("3D viewer could not be loaded"));
    };
    const verifyRegistration = () => {
      // Module execution has finished: if registration failed (for example
      // because WebGL was unavailable), do not hang waiting for whenDefined.
      if (customElements.get("model-viewer")) resolve();
      else fail();
    };
    if (script?.dataset.failed === "true") return fail();
    if (!script) {
      script = document.createElement("script");
      script.type = "module";
      script.src = MODEL_VIEWER_SCRIPT;
      script.dataset.univeryModelViewer = "true";
      script.addEventListener("error", fail, { once: true });
      script.addEventListener("load", verifyRegistration, { once: true });
      document.head.append(script);
    } else {
      script.addEventListener("error", fail, { once: true });
      script.addEventListener("load", verifyRegistration, { once: true });
    }
    customElements.whenDefined("model-viewer").then(resolve);
  });
  return modelViewerPromise;
}

function markup() {
  return `
    <section class="univery-airdrop-story" data-airdrop-story aria-label="UNIVERY delivery story">
      <div class="univery-airdrop-sticky">
        <div class="univery-airdrop-sky" aria-hidden="true">
          <img class="univery-airdrop-sky-photo" src="${SKY_IMAGE}" alt="" fetchpriority="high" decoding="async">
          <div class="univery-airdrop-clouds univery-airdrop-clouds-back"></div>
          <svg class="univery-airdrop-vector-aircraft" viewBox="0 0 780 380" aria-hidden="true" focusable="false">
            <defs><linearGradient id="airdrop-airframe" x1=".18" y1="0" x2=".83" y2="1"><stop stop-color="#f2f4ec"/><stop offset=".45" stop-color="#a1adb0"/><stop offset="1" stop-color="#526b80"/></linearGradient><linearGradient id="airdrop-wing" x2=".4" y2="1"><stop stop-color="#ebf0e9"/><stop offset="1" stop-color="#658092"/></linearGradient></defs>
            <path d="M300 167 165 35 215 35 459 148 509 160 485 193Z" fill="url(#airdrop-wing)" stroke="#b9c6cb" stroke-width="3"/>
            <path d="M139 165 93 77 123 77 217 163Z" fill="url(#airdrop-airframe)" stroke="#b9c6cb" stroke-width="3"/>
            <path d="M630 147Q706 150 757 183Q770 198 744 207L667 220 161 216Q103 215 51 192L19 169 122 169Q164 157 219 155Z" fill="url(#airdrop-airframe)" stroke="#d4dbd8" stroke-width="3"/>
            <path d="M377 178 236 330 305 333 565 207 580 183Z" fill="url(#airdrop-wing)" stroke="#b9c6cb" stroke-width="3"/>
            <g fill="#aab8bf" stroke="#425b70" stroke-width="5"><ellipse cx="342" cy="143" rx="39" ry="15"/><ellipse cx="408" cy="155" rx="42" ry="15"/><ellipse cx="357" cy="250" rx="39" ry="15"/><ellipse cx="452" cy="226" rx="42" ry="15"/></g>
            <g fill="#253e50"><path d="M681 162 719 169 730 179 679 177Z"/><path d="m641 156 34 5-3 15-31-3Z"/></g>
            <path d="M162 207 655 213" fill="none" stroke="#c8ff45" stroke-width="6" stroke-linecap="round"/>
            <text x="480" y="196" fill="#172a3a" font-family="system-ui,sans-serif" font-size="25" font-weight="800" letter-spacing="1.5">UNIVERY</text>
          </svg>
          <img class="univery-airdrop-fallback-aircraft" src="${FALLBACK_AIRCRAFT_IMAGE}" alt="" loading="eager" fetchpriority="high" decoding="async">
          <model-viewer class="univery-airdrop-aircraft" src="${AIRCRAFT_MODEL}" alt="Four-engine cargo transport aircraft in flight" camera-orbit="-30deg 74deg 125%" camera-target="0m 0.05m 0m" field-of-view="32deg" environment-image="neutral" exposure="1.12" shadow-intensity="1.1" shadow-softness="0.9" tone-mapping="commerce" interaction-prompt="none" loading="eager" fetchpriority="high" reveal="auto" disable-zoom touch-action="pan-y" aria-label="Interactive 3D cargo aircraft"></model-viewer>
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
        <div class="univery-airdrop-scroll-cue"><span>SCROLL TO FOLLOW THE DELIVERY</span><i aria-hidden="true"></i><button type="button" data-airdrop-skip>Skip animation ↓</button></div>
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
  const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const mobileQuery = window.matchMedia?.("(max-width: 760px)");
  const pointerQuery = window.matchMedia?.("(hover: hover) and (pointer: fine)");
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  let observer;
  let visibility;
  const labels = [
    ["01", "A better kind of delivery.", "From campus stores to the things you need."],
    ["02", "The cargo is released.", "Your essentials leave the aircraft, ready for delivery."],
    ["03", "Parachute deployed.", "The cargo slows to a controlled descent."],
    ["04", "Approaching campus.", "Follow the parcel all the way to the landing point."],
    ["05", "Delivery, made simple.", "From here, discover your campus stores and services."]
  ];
  let frame = 0;
  let lastStage = -1;
  let pointerFrame = 0;
  let pointer = null;
  let parachuteRequested = false;
  let geometryKey = "";
  let geometry;
  const modelViewerReady = loadModelViewer().then(() => true).catch(() => false);

  const render = () => {
    frame = 0;
    if (!section.isConnected || signal.aborted) return;
    const reduced = motionQuery?.matches === true;
    const mobile = mobileQuery?.matches === true;
    section.classList.toggle("airdrop-reduced-motion", reduced);
    const rect = section.getBoundingClientRect();
    // Public pages use .public-header, not the authenticated app's .topbar.
    const nav = site.querySelector(".public-header");
    const visualViewport = window.visualViewport;
    const viewportHeight = visualViewport && Math.abs(visualViewport.scale - 1) < .01
      ? Math.min(window.innerHeight, visualViewport.height) : window.innerHeight;
    const scene = getAirdropViewport({
      top: rect.top, bottom: rect.bottom, width: rect.width, left: rect.left,
      sectionHeight: section.offsetHeight, viewportHeight,
      headerBottom: nav?.getBoundingClientRect().bottom || 0,
    });
    if (reduced) {
      // Keep the scene in normal document flow: an absolute/fixed child inside
      // a height:auto section collapses the whole story in reduced-motion mode.
      ["position", "top", "left", "width", "height", "max-height", "z-index"].forEach((property) => sticky.style.removeProperty(property));
    } else {
      // Explicit pinning keeps all five chapters working on browsers where an
      // ancestor's overflow breaks sticky positioning. Recalculate on rotation
      // and on dynamic iOS/Android browser chrome changes.
      sticky.style.position = scene.pinned ? "fixed" : "absolute";
      sticky.style.top = scene.top + "px";
      sticky.style.left = scene.left + "px";
      sticky.style.width = scene.width + "px";
      sticky.style.height = scene.height + "px";
      sticky.style.maxHeight = "none";
      sticky.style.zIndex = "1";
    }
    const p = reduced ? 0.58 : scene.progress;
    const state = getAirdropSceneState(p, mobile);
    const sceneHeight = reduced ? (sticky.clientHeight || scene.height) : scene.height;
    const key = [Math.round(scene.width), Math.round(sceneHeight), mobile, reduced].join(":");
    if (geometryKey !== key) {
      geometryKey = key;
      geometry = {
        sceneHeight,
        rampTop: ramp.offsetTop, rampHeight: ramp.offsetHeight,
        packageTop: packageEl.offsetTop, packageHeight: packageEl.offsetHeight,
      };
    }
    const sceneUnit = (value) => (value * sceneHeight / 100).toFixed(2) + "px";

    sticky.style.setProperty("--airdrop-progress", state.progress.toFixed(4));
    sticky.style.setProperty("--airdrop-plane-y", sceneUnit(state.planeY));
    sticky.style.setProperty("--airdrop-cargo-y", sceneUnit(state.cargoY));
    sticky.style.setProperty("--airdrop-plane-scale", state.planeScale.toFixed(3));
    sticky.style.setProperty("--airdrop-plane-opacity", state.planeOpacity.toFixed(3));
    sticky.style.setProperty("--airdrop-plane-bank", state.planeBank.toFixed(2) + "deg");
    sticky.style.setProperty("--airdrop-release", state.release.toFixed(3));
    sticky.style.setProperty("--airdrop-canopy", state.canopyOpen.toFixed(3));
    sticky.style.setProperty("--airdrop-canopy-scale", (0.12 + state.canopyOpen * 0.88).toFixed(3));
    sticky.style.setProperty("--airdrop-parachute-scale", (0.42 + state.canopyOpen * 0.58).toFixed(3));
    sticky.style.setProperty("--airdrop-package-y", getAirdropPackageOffset(state, geometry, mobile).toFixed(2) + "px");
    sticky.style.setProperty("--airdrop-package-scale", state.packageScale.toFixed(3));
    sticky.style.setProperty("--airdrop-package-tilt", state.packageTilt.toFixed(2) + "deg");
    sticky.style.setProperty("--airdrop-package-opacity", state.packageOpacity.toFixed(3));
    sticky.style.setProperty("--airdrop-landed", state.landed.toFixed(3));
    sticky.style.setProperty("--airdrop-ramp", state.rampOpen.toFixed(3));
    sticky.style.setProperty("--airdrop-goods", state.goodsDrop.toFixed(3));
    sticky.style.setProperty("--airdrop-goods-y", sceneUnit(state.goodsDrop * (mobile ? 24 : 32)));
    sticky.style.setProperty("--airdrop-terrain", state.terrain.toFixed(3));
    sticky.style.setProperty("--airdrop-impact", state.impact.toFixed(3));
    sticky.style.setProperty("--airdrop-site-reveal", state.siteReveal.toFixed(3));
    sticky.style.setProperty("--airdrop-shadow-opacity", (0.25 + state.landed * 0.65).toFixed(3));
    sticky.style.setProperty("--airdrop-shadow-scale", (1 + state.landed * 1.6).toFixed(3));
    progressBar.style.transform = "scaleX(" + state.progress + ")";

    if (state.progress > 0.30 && !parachuteRequested) {
      parachuteRequested = true;
      modelViewerReady.then((ready) => {
        if (ready && !signal.aborted && section.isConnected && parachute && !parachute.hasAttribute("src")) parachute.setAttribute("src", parachute.dataset.modelSrc);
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

  // The external poster remains visible until model-viewer confirms a first
  // render. Every subsequent error, including context loss, restores it.
  const aircraftStatus = bindAirdropModel(plane, sticky, {
    readyClass: "airdrop-model-ready", fallbackClass: "airdrop-model-fallback", signal, onChange: schedule,
  });
  const parachuteStatus = bindAirdropModel(parachute, sticky, {
    readyClass: "airdrop-parachute-ready", fallbackClass: "airdrop-parachute-fallback", signal, onChange: schedule,
  });
  const imageReady = () => sticky.classList.toggle("airdrop-photo-ready", true);
  const imageFailed = () => sticky.classList.toggle("airdrop-photo-ready", false);
  fallbackAircraft?.addEventListener("load", imageReady, { signal });
  fallbackAircraft?.addEventListener("error", imageFailed, { signal });
  if (fallbackAircraft?.complete && fallbackAircraft.naturalWidth > 0) imageReady();
  modelViewerReady.then((ready) => {
    if (!ready && !signal.aborted) {
      aircraftStatus.fail();
      parachuteStatus.fail();
    }
  });

  window.addEventListener("scroll", schedule, { passive: true, signal });
  window.addEventListener("resize", schedule, { passive: true, signal });
  window.addEventListener("pageshow", schedule, { signal });
  window.visualViewport?.addEventListener("resize", schedule, { passive: true, signal });
  const queryChanged = () => {
    sticky.style.setProperty("--airdrop-pointer-x", "0px");
    sticky.style.setProperty("--airdrop-pointer-y", "0px");
    schedule();
  };
  for (const query of [motionQuery, mobileQuery, pointerQuery].filter(Boolean)) {
    if (query.addEventListener) query.addEventListener("change", queryChanged);
    else query.addListener?.(queryChanged);
  }
  if ("IntersectionObserver" in window) {
    visibility = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) schedule();
    }, { rootMargin: "120px 0px" });
    visibility.observe(section);
  }

  // Decorative pointer parallax never captures touch scrolling. The media
  // query is evaluated at event time because tablet orientation/input changes.
  sticky.addEventListener("pointermove", (event) => {
    if (motionQuery?.matches || mobileQuery?.matches || !pointerQuery?.matches) return;
    const bounds = sticky.getBoundingClientRect();
    pointer = {
      x: (event.clientX - bounds.left) / Math.max(1, bounds.width) - 0.5,
      y: (event.clientY - bounds.top) / Math.max(1, bounds.height) - 0.5,
    };
    if (pointerFrame) return;
    pointerFrame = window.requestAnimationFrame(() => {
      if (pointer && !signal.aborted) {
        sticky.style.setProperty("--airdrop-pointer-x", (pointer.x * 12).toFixed(2) + "px");
        sticky.style.setProperty("--airdrop-pointer-y", (pointer.y * 10).toFixed(2) + "px");
      }
      pointerFrame = 0;
    });
  }, { passive: true, signal });
  sticky.addEventListener("pointerleave", () => {
    pointer = null;
    sticky.style.setProperty("--airdrop-pointer-x", "0px");
    sticky.style.setProperty("--airdrop-pointer-y", "0px");
  }, { passive: true, signal });

  section.querySelector("[data-airdrop-skip]")?.addEventListener("click", () => {
    const target = [...main.children].find((child) => child !== section && !child.inert
      && child.getBoundingClientRect().height > 0 && child.querySelector("h2, h3, h1"));
    if (!target) return;
    const heading = target.querySelector("h2, h3, h1");
    const navBottom = site.querySelector(".public-header")?.getBoundingClientRect().bottom || 0;
    const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - Math.max(0, navBottom));
    try { window.scrollTo({ top, behavior: "instant" }); } catch { window.scrollTo(0, top); }
    if (heading) {
      const oldTabIndex = heading.getAttribute("tabindex");
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
      heading.addEventListener("blur", () => {
        if (oldTabIndex === null) heading.removeAttribute("tabindex");
        else heading.setAttribute("tabindex", oldTabIndex);
      }, { once: true });
    }
  }, { signal });

  // renderPublicHome replaces the page during navigation. Release global
  // listeners, pending frames and observers rather than retaining old 3D scenes.
  if ("MutationObserver" in window) {
    observer = new MutationObserver(() => {
      if (section.isConnected) return;
      lifecycle.abort();
      observer.disconnect();
      visibility?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      if (pointerFrame) window.cancelAnimationFrame(pointerFrame);
      for (const query of [motionQuery, mobileQuery, pointerQuery].filter(Boolean)) {
        if (query.removeEventListener) query.removeEventListener("change", queryChanged);
        else query.removeListener?.(queryChanged);
      }
    });
    observer.observe(root, { childList: true, subtree: true });
  }
  render();
  return section;
}
