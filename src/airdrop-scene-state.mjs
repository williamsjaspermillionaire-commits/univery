import { clamp } from "./airdrop-timeline.mjs";

export const CARGO_RELEASE = .43;
export const TOUCHDOWN = .91;
const ease = (a, b, p) => {
  const t = clamp((p - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;

// The renderer and timeline use the same coordinate system: X right, Y up,
// Z toward the viewer. At every scroll position, pose is a pure calculation.
export function getSceneLayout(width, height) {
  const aspect = Math.max(.1, width / Math.max(1, height));
  const halfWidth = 5 * aspect;
  const mobile = aspect < .92 || (width <= 760 && aspect < 1.3);
  return {
    aspect, halfWidth, mobile, compact: mobile && height < 640,
    aircraftScale: Math.min(1, aspect * (mobile ? 1.35 : .71)),
    cargoScale: Math.min(1, aspect * (mobile ? 1.35 : .71)),
    centreX: mobile ? 0 : halfWidth * .56,
    landingTop: mobile ? (height < 640 ? -2.15 : -2.65) : -2.8,
    landingZ: .32,
  };
}

export function getAircraftPose(p, layout) {
  const approach = ease(0, CARGO_RELEASE, p);
  const departure = ease(CARGO_RELEASE, .72, p);
  const { aircraftScale: scale, centreX, halfWidth, mobile, compact } = layout;
  return {
    x: centreX + mix(mobile ? .18 : -.48, 0, approach) * scale + departure * (halfWidth + 5),
    y: mix(mobile ? (compact ? -1.10 : -.15) : 2.0, mobile ? (compact ? -1.30 : -.45) : 1.25, approach) + departure * 1.7,
    z: -.35,
    rx: .13 + .09 * Math.sin(p * Math.PI),
    ry: -.43 + .16 * approach,
    rz: -.06 + .08 * Math.sin(p * Math.PI * 2) + .10 * departure,
    scale,
    ramp: ease(.27, .39, p) * (1 - ease(.50, .62, p)),
    visible: p < .72,
  };
}

// Match Three.js Euler XYZ: rotate a local point around Z, then Y, then X.
function worldPoint(point, plane) {
  let [x, y, z] = point.map(n => n * plane.scale);
  [x, y] = [x * Math.cos(plane.rz) - y * Math.sin(plane.rz), x * Math.sin(plane.rz) + y * Math.cos(plane.rz)];
  [x, z] = [x * Math.cos(plane.ry) + z * Math.sin(plane.ry), -x * Math.sin(plane.ry) + z * Math.cos(plane.ry)];
  [y, z] = [y * Math.cos(plane.rx) - z * Math.sin(plane.rx), y * Math.sin(plane.rx) + z * Math.cos(plane.rx)];
  return [x + plane.x, y + plane.y, z + plane.z];
}

function carryAnchor(p) {
  const slide = ease(.35, CARGO_RELEASE, p);
  return [-1.42 - 1.65 * slide, -.08 - .30 * slide, .46 + .14 * slide];
}

/** A single crate is carried, slides out of its cargo bay, descends, lands.
 * No random state or frame accumulator: reversing scroll exactly reverses it.
 */
export function getAirdrop3DFrame(progress, width, height, reduced = false) {
  const p = reduced ? 1 : clamp(Number.isFinite(progress) ? progress : 0);
  const layout = getSceneLayout(width, height);
  const plane = getAircraftPose(p, layout);
  const releasePlane = getAircraftPose(CARGO_RELEASE, layout);
  const releasePoint = worldPoint(carryAnchor(CARGO_RELEASE), releasePlane);
  const landingX = layout.centreX - (layout.mobile ? 0 : .12);
  const halfCrateHeight = .35 * layout.cargoScale;
  const platform = {
    x: landingX, y: layout.landingTop - .12 - 5 * (1 - ease(.51, .79, p)),
    z: layout.landingZ, reveal: ease(.51, .79, p),
    scale: layout.cargoScale,
  };
  let cargo, canopy = 0;
  if (p <= CARGO_RELEASE) {
    const point = worldPoint(carryAnchor(p), plane);
    cargo = { x: point[0], y: point[1], z: point[2], rx: plane.rx, ry: plane.ry, rz: plane.rz, scale: layout.cargoScale };
  } else {
    const fall = ease(CARGO_RELEASE, TOUCHDOWN, p);
    const free = ease(CARGO_RELEASE, .54, p);
    const settle = ease(.82, TOUCHDOWN, p);
    cargo = {
      x: mix(releasePoint[0], landingX, fall) + Math.sin(Math.PI * fall * 2) * .08 * layout.cargoScale,
      y: mix(releasePoint[1], layout.landingTop + halfCrateHeight, fall),
      z: mix(releasePoint[2], layout.landingZ, fall),
      rx: mix(releasePlane.rx, 0, free), ry: mix(releasePlane.ry, -.12, free), rz: mix(releasePlane.rz, 0, free) + .07 * Math.sin(fall * Math.PI * 4) * (1 - settle),
      scale: layout.cargoScale,
    };
    canopy = ease(.49, .60, p) * (1 - ease(.91, .97, p));
    if (p >= TOUCHDOWN) {
      // Keep the contact pose exact and stationary after touchdown.
      cargo = { x: landingX, y: layout.landingTop + halfCrateHeight, z: layout.landingZ,
        rx: 0, ry: -.12, rz: 0, scale: layout.cargoScale };
    }
  }
  return {
    p, layout, plane, cargo, canopy, platform, cameraY: 3.2 + 1.1 * ease(.51,.86,p), landed: p >= TOUCHDOWN,
    chapter: p < .29 ? 0 : p < CARGO_RELEASE ? 1 : p < .61 ? 2 : p < TOUCHDOWN ? 3 : 4,
  };
}
