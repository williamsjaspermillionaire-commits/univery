export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const smooth = (start, end, value) => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};

/** Scroll choreography for aircraft arrival, cargo release and terrain landing. */
export function getAirdropSceneState(progress, isMobile = false) {
  const p = clamp(Number.isFinite(progress) ? progress : 0);
  // Keep the plane within the scene while the door opens and cargo is
  // released. Only then accelerate it out of view. On phones the model sits
  // lower in the composition, so its initial travel is shorter.
  const planeStart = isMobile ? -8 : -30;
  const releaseHeight = 20;
  const planeAt = (position) => planeStart
    + smooth(0, 0.43, position) * (releaseHeight - planeStart)
    + smooth(0.43, 0.66, position) * 74;
  // Cargo door and released parcels remain aligned with the aircraft at the release moment.
  const cargoOrigin = planeAt(Math.min(p, 0.43));
  const release = smooth(0.34, 0.46, p);
  const rampOpen = smooth(0.27, 0.39, p);
  const goodsDrop = smooth(0.37, 0.54, p);
  const canopyOpen = smooth(0.43, 0.58, p);
  const descent = smooth(0.49, 0.90, p);
  const terrain = smooth(0.57, 0.82, p);
  const impact = smooth(0.875, 0.94, p);
  const landed = smooth(0.92, 0.985, p);
  const siteReveal = smooth(0.95, 1, p);

  return {
    progress: p,
    planeY: planeAt(p),
    cargoY: cargoOrigin,
    planeScale: 0.94 + smooth(0.18, 0.62, p) * 0.12,
    planeOpacity: 1 - smooth(0.66, 0.78, p) * 0.96,
    planeBank: Math.sin(p * Math.PI * 2.2) * (1 - smooth(0.52, 0.72, p)) * 2.2,
    release, rampOpen, goodsDrop, canopyOpen, descent, terrain, impact, landed, siteReveal,
    packageY: (isMobile ? -18 : -22) + descent * (isMobile ? 27 : 30),
    packageScale: 0.72 + release * 0.16 + descent * 0.12,
    packageTilt: Math.sin(p * Math.PI * 7) * (1 - landed) * 2.2,
    packageOpacity: smooth(0.35, 0.41, p),
  };
}

/**
 * model-viewer 4 requires WebGL2. Probe on a tiny detached canvas before
 * inserting custom elements or loading the viewer; release the probe context
 * immediately so it cannot compete with the actual renderers for GPU slots.
 */
export function supportsAirdropWebGL2(doc = globalThis.document) {
  let context;
  try {
    const canvas = doc?.createElement?.("canvas");
    if (!canvas) return false;
    canvas.width = canvas.height = 1;
    context = canvas.getContext("webgl2");
    return !!context && !context.isContextLost?.();
  } catch {
    return false;
  } finally {
    try {
      context?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      // The probe must never break the SVG fallback, even during cleanup.
    }
  }
}

/**
 * Model-viewer emits "load" only after the first rendered frame. A later
 * "error" (including WebGL context loss) must undo readiness immediately.
 * Do not permanently hide the fallback or rely on a successful download.
 */
export function bindAirdropModel(model, host, { readyClass, fallbackClass, signal, onChange = () => {} }) {
  const settle = (ready) => {
    if (signal?.aborted) return;
    host.classList.toggle(readyClass, ready);
    host.classList.toggle(fallbackClass, !ready);
    onChange();
  };
  const ready = () => settle(true);
  const fail = () => settle(false);
  model?.addEventListener("load", ready, { signal });
  model?.addEventListener("error", fail, { signal });
  // model-viewer forwards context loss as an error. Handle the native event
  // too if a browser dispatches it on the custom element.
  model?.addEventListener("webglcontextlost", fail, { signal });
  if (model?.loaded === true) ready();
  return { ready, fail };
}

/** Geometry shared by desktop, tablet and mobile pinning. */
export function getAirdropViewport({ top, bottom, width, left, sectionHeight, viewportHeight, headerBottom }) {
  const height = Math.max(1, viewportHeight);
  const navBottom = clamp(headerBottom || 0, 0, Math.max(0, height - 1));
  const sceneHeight = Math.max(1, height - navBottom);
  const scrollable = Math.max(1, sectionHeight - sceneHeight);
  const pinned = top <= navBottom && bottom >= height;
  return {
    pinned,
    top: pinned ? navBottom : top > navBottom ? 0 : Math.max(0, sectionHeight - sceneHeight),
    left: pinned ? left : 0,
    width,
    height: sceneHeight,
    progress: clamp((navBottom - top) / scrollable),
  };
}

/** Keep the visible parcel's centre attached to the cargo release, then
 * interpolate to the runway landing point independently of model aspect ratio.
 * All lengths are scene pixels, not the changing mobile browser's vh units.
 */
export function getAirdropPackageOffset(state, { sceneHeight, rampTop, rampHeight, packageTop, packageHeight }, isMobile = false) {
  const releasedAt = rampTop + state.cargoY * sceneHeight / 100 + rampHeight;
  const landingAt = sceneHeight * (isMobile ? .77 : .74);
  const origin = clamp(releasedAt, sceneHeight * .32, sceneHeight * .67);
  const center = origin + (landingAt - origin) * state.descent;
  return center - packageTop - packageHeight * .64 * state.packageScale;
}
