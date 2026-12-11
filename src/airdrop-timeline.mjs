export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const smooth = (start, end, value) => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};

/**
 * Convert the scroll position into a vertical aircraft-and-cargo flight path.
 * Distances are viewport-height units so the same choreography adapts to phones and desktops.
 */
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
