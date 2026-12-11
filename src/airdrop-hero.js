import "./airdrop-hero.css";

const AIRCRAFT_IMAGE = "https://images.unsplash.com/photo-1758265861883-0b85a8d6303e?auto=format&fit=crop&fm=jpg&q=88&w=2600";

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const smooth = (start, end, value) => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};

function markup() {
  return `
    <section class="univery-airdrop-story" data-airdrop-story aria-label="UNIVERY delivery story">
      <div class="univery-airdrop-sticky">
        <div class="univery-airdrop-sky" aria-hidden="true">
          <div class="univery-airdrop-clouds univery-airdrop-clouds-back"></div>
          <img class="univery-airdrop-aircraft" src="${AIRCRAFT_IMAGE}" alt="" fetchpriority="high" decoding="async">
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
  const canopy = section.querySelector(".univery-airdrop-canopy");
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

  const render = () => {
    frame = 0;
    const rect = section.getBoundingClientRect();
    const scrollable = Math.max(1, section.offsetHeight - window.innerHeight);
    const p = reduced ? 0 : clamp(-rect.top / scrollable);
    const approach = smooth(0.02, 0.38, p);
    const release = smooth(0.32, 0.47, p);
    const canopyOpen = smooth(0.47, 0.66, p);
    const descent = smooth(0.56, 0.96, p);
    const landed = smooth(0.92, 1, p);

    sticky.style.setProperty("--airdrop-progress", p.toFixed(4));
    sticky.style.setProperty("--airdrop-plane-scale", (1.02 + approach * 0.52).toFixed(3));
    sticky.style.setProperty("--airdrop-plane-y", (approach * -7).toFixed(2) + "vh");
    sticky.style.setProperty("--airdrop-plane-opacity", (1 - smooth(0.36, 0.56, p) * 0.82).toFixed(3));
    sticky.style.setProperty("--airdrop-release", release.toFixed(3));
    sticky.style.setProperty("--airdrop-canopy", canopyOpen.toFixed(3));
    sticky.style.setProperty("--airdrop-package-y", (release * 7 + descent * (mobile ? 39 : 43)).toFixed(2) + "vh");
    sticky.style.setProperty("--airdrop-package-scale", (0.66 + release * 0.22 + descent * 0.28).toFixed(3));
    sticky.style.setProperty("--airdrop-package-tilt", (Math.sin(p * Math.PI * 8) * (1 - landed) * 3.2).toFixed(2) + "deg");
    sticky.style.setProperty("--airdrop-package-opacity", smooth(0.33, 0.43, p).toFixed(3));
    sticky.style.setProperty("--airdrop-landed", landed.toFixed(3));
    progressBar.style.transform = "scaleX(" + p + ")";

    const stage = p < 0.33 ? 0 : p < 0.48 ? 1 : p < 0.67 ? 2 : p < 0.91 ? 3 : 4;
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

  if (plane) {
    plane.addEventListener("load", schedule, { once: true });
    plane.addEventListener("error", () => sticky.classList.add("airdrop-image-fallback"), { once: true });
  }
  if (reduced) {
    section.classList.add("airdrop-reduced-motion");
    sticky.dataset.airdropStage = "0";
    packageEl.style.setProperty("--airdrop-package-opacity", "1");
    packageEl.style.setProperty("--airdrop-canopy", "1");
    packageEl.style.setProperty("--airdrop-package-y", "12vh");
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
