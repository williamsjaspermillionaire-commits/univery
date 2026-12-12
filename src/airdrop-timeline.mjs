export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const smooth = (start, end, value) => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};

/** Scroll choreography for aircraft arrival, cargo release and terrain landing. */
export function getAirdropSceneState(progress, isMobile = false) {
  const p = clamp(Number.isFinite(progress) ? progress : 0);
  const planeTravel = smooth(0, 0.62, p);
  // Cargo door and released parcels remain aligned with the aircraft at the release moment.
  const cargoOrigin = -30 + smooth(0, 0.62, Math.min(p, 0.43)) * 124;
  const release = smooth(0.34, 0.46, p);
  const rampOpen = smooth(0.27, 0.39, p);
  const goodsDrop = smooth(0.37, 0.57, p);
  const canopyOpen = smooth(0.43, 0.58, p);
  const descent = smooth(0.49, 0.90, p);
  const terrain = smooth(0.57, 0.82, p);
  const impact = smooth(0.875, 0.94, p);
  const landed = smooth(0.92, 0.985, p);
  const siteReveal = smooth(0.95, 1, p);

  return {
    progress: p,
    planeY: -30 + planeTravel * 124,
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
