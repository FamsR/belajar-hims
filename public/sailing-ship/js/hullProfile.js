/**
 * Shared mathematical hull lines for the 18th-century three-masted frigate.
 * Both the procedural Three.js hull mesh builder and the GLSL ocean water-hull
 * separation shader evaluate these exact functions so the water surface and
 * wooden hull planking align with sub-pixel accuracy.
 */

export const HULL_CONSTANTS = {
  Z_STERN_BASE: -14.8,
  Z_BOW_BASE: 15.6,
  Y_KEEL_BASE: -3.65,
  MAX_HALF_BEAM: 4.25,
};

export function clamp(x, minVal, maxVal) {
  return Math.max(minVal, Math.min(maxVal, x));
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

export function mix(a, b, t) {
  return a * (1.0 - t) + b * t;
}

/**
 * Forward stempost Z coordinate as a function of local Y.
 */
export function stemZ(y) {
  const t = clamp((y + 3.65) / 7.2, 0.0, 1.0);
  return 13.6 + 2.6 * Math.pow(t, 0.68);
}

/**
 * Aft sternpost / transom Z coordinate as a function of local Y.
 */
export function transomZ(y) {
  const t = clamp((y + 3.65) / 8.5, 0.0, 1.0);
  return -13.9 - 1.55 * Math.pow(t, 0.85);
}

/**
 * Keel bottom Y coordinate along the length Z.
 */
export function keelY(z) {
  const bowLift = smoothstep(11.0, 16.2, z) * 1.65;
  const sternLift = smoothstep(-11.5, -15.4, z) * 1.25;
  return -3.65 + bowLift + sternLift;
}

/**
 * Main weather deck sheer curve Y(z).
 */
export function sheerY(z) {
  const zn = clamp((z - 0.5) / 15.5, -1.0, 1.0);
  const sternRise = zn < 0 ? 0.95 * zn * zn : 0.0;
  const bowRise = zn >= 0 ? 1.05 * Math.pow(zn, 1.85) : 0.0;
  return 1.45 + sternRise + bowRise;
}

/**
 * Bulwark / rail top height Y(z), stepping up at forecastle, quarterdeck, and poop deck.
 */
export function bulwarkTopY(z) {
  const base = sheerY(z) + 1.18;
  const forecastleStep = smoothstep(8.2, 9.4, z) * 0.42;
  const quarterdeckStep = (1.0 - smoothstep(-4.8, -3.6, z)) * 0.65;
  const poopStep = (1.0 - smoothstep(-10.8, -9.6, z)) * 1.15;
  return base + forecastleStep + quarterdeckStep + poopStep;
}

/**
 * Exact half-beam width (in meters) at ship-local coordinates (z, y).
 * Returns 0 outside the longitudinal hull bounds.
 */
export function hullHalfBeam(z, y) {
  const zAft = transomZ(y);
  const zFwd = stemZ(y);
  if (z <= zAft || z >= zFwd) return 0.0;

  const u = clamp((z - zAft) / (zFwd - zAft), 0.0, 1.0);

  // Longitudinal hull fullness at waterline
  // Stern run widens toward transom above water, narrows cleanly near keel
  const sternFullness = mix(0.08, 0.62, smoothstep(-1.8, 1.4, y));
  const aftCurve = smoothstep(0.0, 0.42, u);
  const fwdCurve = Math.sin(Math.pow(clamp((1.0 - u) / 0.58, 0.0, 1.0), 0.76) * (Math.PI * 0.5));

  let longProfile;
  if (u < 0.42) {
    longProfile = mix(sternFullness, 1.0, aftCurve);
  } else {
    longProfile = fwdCurve;
  }

  // Vertical cross-section (bilge curve below waterline, tumblehome / bow flare above)
  const kY = keelY(z);
  const bTop = bulwarkTopY(z);
  if (y < kY || y > bTop + 0.05) return 0.0;

  let vertFactor = 1.0;
  if (y < 0.0) {
    const hNorm = clamp((y - kY) / Math.max(0.2, -kY), 0.0, 1.0);
    // Sharper V-section at bow/stern, fuller U-bilge midships
    const midFullness = smoothstep(0.05, 0.35, u) * (1.0 - smoothstep(0.68, 0.96, u));
    const bilgeExp = mix(0.95, 0.40, midFullness);
    vertFactor = Math.pow(hNorm, bilgeExp);
  } else {
    const hAbove = clamp(y / Math.max(0.5, bTop), 0.0, 1.0);
    // Classic 18th-century tumblehome midships & stern; gentle flare near bow
    const bowFlare = smoothstep(0.70, 0.96, u) * 0.18 * hAbove;
    const tumblehome = (1.0 - smoothstep(0.62, 0.88, u)) * 0.19 * Math.pow(hAbove, 1.45);
    vertFactor = 1.0 + bowFlare - tumblehome;
  }

  // Ensure crisp stempost / keel thickness minimum where within bounds
  return Math.max(0.02, HULL_CONSTANTS.MAX_HALF_BEAM * longProfile * vertFactor);
}

/**
 * Approximate signed distance in ship-local space to the watertight hull envelope.
 * Negative inside the hull, zero on the outer planking, positive outside.
 */
export function hullSignedDistance(localPos) {
  const { x, y, z } = localPos;
  const zAft = transomZ(y);
  const zFwd = stemZ(y);
  const zClamped = clamp(z, zAft + 0.01, zFwd - 0.01);
  const halfB = hullHalfBeam(zClamped, clamp(y, keelY(zClamped), bulwarkTopY(zClamped)));

  const dx = Math.abs(x) - halfB;
  const dzAft = zAft - z;
  const dzFwd = z - zFwd;
  const dz = Math.max(dzAft, dzFwd);

  if (dx < 0.0 && dz < 0.0) {
    return Math.max(dx, dz);
  }
  return Math.hypot(Math.max(dx, 0.0), Math.max(dz, 0.0));
}

/**
 * Generates matching GLSL helper code for the ocean fragment shader so
 * water-hull separation uses the exact same mathematical hull lines.
 */
export const HULL_GLSL_SNIPPET = /* glsl */ `
float hullStemZ(float y) {
  float t = clamp((y + 3.65) / 7.2, 0.0, 1.0);
  return 13.6 + 2.6 * pow(t, 0.68);
}

float hullTransomZ(float y) {
  float t = clamp((y + 3.65) / 8.5, 0.0, 1.0);
  return -13.9 - 1.55 * pow(t, 0.85);
}

float hullKeelY(float z) {
  float bowLift = smoothstep(11.0, 16.2, z) * 1.65;
  float sternLift = smoothstep(-11.5, -15.4, z) * 1.25;
  return -3.65 + bowLift + sternLift;
}

float hullSheerY(float z) {
  float zn = clamp((z - 0.5) / 15.5, -1.0, 1.0);
  float sternRise = zn < 0.0 ? 0.95 * zn * zn : 0.0;
  float bowRise = zn >= 0.0 ? 1.05 * pow(zn, 1.85) : 0.0;
  return 1.45 + sternRise + bowRise;
}

float hullBulwarkTopY(float z) {
  float base = hullSheerY(z) + 1.18;
  float forecastleStep = smoothstep(8.2, 9.4, z) * 0.42;
  float quarterdeckStep = (1.0 - smoothstep(-4.8, -3.6, z)) * 0.65;
  float poopStep = (1.0 - smoothstep(-10.8, -9.6, z)) * 1.15;
  return base + forecastleStep + quarterdeckStep + poopStep;
}

float hullHalfBeam(float z, float y) {
  float zAft = hullTransomZ(y);
  float zFwd = hullStemZ(y);
  if (z <= zAft || z >= zFwd) return 0.0;

  float u = clamp((z - zAft) / max(0.001, zFwd - zAft), 0.0, 1.0);
  float sternFullness = mix(0.08, 0.62, smoothstep(-1.8, 1.4, y));
  float aftCurve = smoothstep(0.0, 0.42, u);
  float fwdCurve = sin(pow(clamp((1.0 - u) / 0.58, 0.0, 1.0), 0.76) * 1.5707963);
  float longProfile = u < 0.42 ? mix(sternFullness, 1.0, aftCurve) : fwdCurve;

  float kY = hullKeelY(z);
  float bTop = hullBulwarkTopY(z);
  if (y < kY || y > bTop + 0.08) return 0.0;

  float vertFactor = 1.0;
  if (y < 0.0) {
    float hNorm = clamp((y - kY) / max(0.2, -kY), 0.0, 1.0);
    float midFullness = smoothstep(0.05, 0.35, u) * (1.0 - smoothstep(0.68, 0.96, u));
    float bilgeExp = mix(0.95, 0.40, midFullness);
    vertFactor = pow(hNorm, bilgeExp);
  } else {
    float hAbove = clamp(y / max(0.5, bTop), 0.0, 1.0);
    float bowFlare = smoothstep(0.70, 0.96, u) * 0.18 * hAbove;
    float tumblehome = (1.0 - smoothstep(0.62, 0.88, u)) * 0.19 * pow(hAbove, 1.45);
    vertFactor = 1.0 + bowFlare - tumblehome;
  }

  return max(0.02, 4.25 * longProfile * vertFactor);
}

float hullSignedDistance(vec3 localPos) {
  float zAft = hullTransomZ(localPos.y);
  float zFwd = hullStemZ(localPos.y);
  float zClamped = clamp(localPos.z, zAft + 0.01, zFwd - 0.01);
  float yClamped = clamp(localPos.y, hullKeelY(zClamped), hullBulwarkTopY(zClamped));
  float halfB = hullHalfBeam(zClamped, yClamped);

  float dx = abs(localPos.x) - halfB;
  float dzAft = zAft - localPos.z;
  float dzFwd = localPos.z - zFwd;
  float dz = max(dzAft, dzFwd);

  if (dx < 0.0 && dz < 0.0) {
    return max(dx, dz);
  }
  return length(vec2(max(dx, 0.0), max(dz, 0.0)));
}
`;
