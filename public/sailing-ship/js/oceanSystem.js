import * as THREE from 'three';
import { HULL_GLSL_SNIPPET } from './hullProfile.js';

const NUM_WAVES = 6;

/**
 * Base wave spectrum (direction offset in radians, wavelength in meters,
 * base amplitude ratio, base steepness, speed multiplier).
 */
const BASE_SPECTRUM = [
  { angleOffset: 0.0, wavelength: 64.0, ampWeight: 0.42, steepWeight: 0.34, speedMul: 1.0 },
  { angleOffset: 0.34, wavelength: 39.0, ampWeight: 0.27, steepWeight: 0.30, speedMul: 1.04 },
  { angleOffset: -0.28, wavelength: 25.0, ampWeight: 0.16, steepWeight: 0.25, speedMul: 1.08 },
  { angleOffset: 0.62, wavelength: 14.8, ampWeight: 0.09, steepWeight: 0.20, speedMul: 1.12 },
  { angleOffset: -0.55, wavelength: 8.6, ampWeight: 0.04, steepWeight: 0.16, speedMul: 1.16 },
  { angleOffset: 0.15, wavelength: 4.9, ampWeight: 0.02, steepWeight: 0.12, speedMul: 1.2 },
];

/**
 * Builds an adaptive ocean grid:
 * - Dense 0.45m resolution near the ship [-36m, +36m] for crisp waves & hull contact
 * - Smoothly expanding radial rings out to 1750m horizon
 */
function createAdaptiveOceanGeometry() {
  const halfInner = 36.0;
  const innerSegs = 128; // 0.5625m grid step
  const outerRings = 34;
  const maxRadius = 1750.0;

  // Build square grid with outer rings warped smoothly outward
  const n = innerSegs + outerRings * 2;
  const coords = new Float32Array(n + 1);

  for (let i = 0; i <= n; i++) {
    const idxFromCenter = i - n * 0.5;
    const innerHalfCount = innerSegs * 0.5;
    const absIdx = Math.abs(idxFromCenter);
    const sign = Math.sign(idxFromCenter);

    if (absIdx <= innerHalfCount) {
      coords[i] = (idxFromCenter / innerHalfCount) * halfInner;
    } else {
      const t = (absIdx - innerHalfCount) / outerRings;
      // Exponential expansion toward horizon
      const dist = halfInner + (maxRadius - halfInner) * Math.pow(t, 2.75);
      coords[i] = sign * dist;
    }
  }

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iz = 0; iz <= n; iz++) {
    for (let ix = 0; ix <= n; ix++) {
      const x = coords[ix];
      const z = coords[iz];
      positions.push(x, 0, z);
      uvs.push(ix / n, iz / n);
    }
  }

  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      const a = iz * (n + 1) + ix;
      const b = a + 1;
      const c = a + (n + 1) + 1;
      const d = a + (n + 1);
      indices.push(a, d, c, a, c, b);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return {
    geometry: geom,
    gridStep: (halfInner * 2.0) / innerSegs,
  };
}

const OCEAN_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform vec4 uWaveDirs[${NUM_WAVES}];   // xy = unit direction, z = frequency k, w = speed omega
uniform vec2 uWaveAmps[${NUM_WAVES}];   // x = amplitude, y = steepness Q

varying vec3 vWorldPos;
varying vec3 vWaveNormal;
varying float vFoamCrest;
varying float vDistFromOrigin;

void main() {
  vec4 worldBase = modelMatrix * vec4(position, 1.0);
  vec2 xz = worldBase.xz;

  // Distance attenuation prevents far-horizon mesh aliasing
  float dist = length(xz - cameraPosition.xz);
  float farFade = 1.0 - smoothstep(260.0, 1150.0, dist);

  vec3 offset = vec3(0.0);
  vec3 tangent = vec3(1.0, 0.0, 0.0);
  vec3 binormal = vec3(0.0, 0.0, 1.0);
  float crestSum = 0.0;

  for (int i = 0; i < ${NUM_WAVES}; i++) {
    vec2 dir = uWaveDirs[i].xy;
    float k = uWaveDirs[i].z;
    float omega = uWaveDirs[i].w;
    float amp = uWaveAmps[i].x * mix(0.25, 1.0, farFade);
    float steep = uWaveAmps[i].y * farFade;

    float phase = dot(dir, xz) * k + uTime * omega;
    float c = cos(phase);
    float s = sin(phase);

    float qa = steep * amp;
    offset.x += dir.x * qa * c;
    offset.z += dir.y * qa * c;
    offset.y += amp * s;

    float wa = k * amp;
    float qwa = steep * wa;

    tangent += vec3(
      -dir.x * dir.x * qwa * s,
      dir.x * wa * c,
      -dir.x * dir.y * qwa * s
    );
    binormal += vec3(
      -dir.x * dir.y * qwa * s,
      dir.y * wa * c,
      -dir.y * dir.y * qwa * s
    );

    crestSum += steep * s;
  }

  vec3 displacedWorld = worldBase.xyz + offset;
  vWorldPos = displacedWorld;
  vWaveNormal = normalize(cross(binormal, tangent));
  vFoamCrest = crestSum;
  vDistFromOrigin = dist;

  gl_Position = projectionMatrix * viewMatrix * vec4(displacedWorld, 1.0);
}
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform mat4 uInvShipMatrix;
uniform float uMaskEnabled;
uniform float uInspectWaterline;
uniform float uShipSpeed;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uNightFactor;

varying vec3 vWorldPos;
varying vec3 vWaveNormal;
varying float vFoamCrest;
varying float vDistFromOrigin;

${HULL_GLSL_SNIPPET}

// Fast procedural value noise & FBM for capillary micro-ripples and foam texture
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = rot * p * 2.05;
    a *= 0.5;
  }
  return v;
}

vec3 getMicroNormal(vec2 xz, float distFade) {
  float eps = 0.14;
  vec2 p1 = xz * 0.65 + vec2(uTime * 0.42, -uTime * 0.28);
  vec2 p2 = xz * 1.45 + vec2(-uTime * 0.55, uTime * 0.48);

  float h0 = fbm(p1) * 0.6 + fbm(p2) * 0.4;
  float hx = fbm(p1 + vec2(eps, 0.0)) * 0.6 + fbm(p2 + vec2(eps, 0.0)) * 0.4;
  float hz = fbm(p1 + vec2(0.0, eps)) * 0.6 + fbm(p2 + vec2(0.0, eps)) * 0.4;

  float strength = 0.34 * distFade;
  return normalize(vec3((h0 - hx) / eps * strength, 1.0, (h0 - hz) / eps * strength));
}

void main() {
  // 1. WATER-HULL SEPARATION: Transform ocean fragment into ship-local coordinates
  vec3 localPos = (uInvShipMatrix * vec4(vWorldPos, 1.0)).xyz;
  float hSdf = hullSignedDistance(localPos);
  float kY = hullKeelY(clamp(localPos.z, -15.5, 16.5));
  float bTop = hullBulwarkTopY(clamp(localPos.z, -15.5, 16.5));

  // Discard any ocean surface fragment inside the ship's watertight hull envelope
  if (uMaskEnabled > 0.5 && hSdf < -0.015 && localPos.y >= kY - 0.1 && localPos.y <= bTop + 0.15) {
    discard;
  }

  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float detailFade = 1.0 - smoothstep(45.0, 420.0, vDistFromOrigin);

  // Combine analytic Gerstner wave normal with high-frequency capillary ripples
  vec3 microN = getMicroNormal(vWorldPos.xz, detailFade);
  vec3 N = normalize(vec3(vWaveNormal.x + microN.x, vWaveNormal.y, vWaveNormal.z + microN.z));
  if (!gl_FrontFacing) N = -N;

  // 2. FRESNEL & SKY REFLECTION
  float cosTheta = clamp(dot(N, viewDir), 0.0, 1.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - cosTheta, 5.0);

  vec3 reflDir = reflect(-viewDir, N);
  float reflUp = clamp(reflDir.y, 0.0, 1.0);
  vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, pow(reflUp, 0.55));

  // Sun / Moon glint in reflection
  float specAlign = max(dot(reflDir, normalize(uSunDir)), 0.0);
  vec3 sunSpec = uSunColor * (pow(specAlign, 220.0) * 3.8 + pow(specAlign, 24.0) * 0.25);

  // 3. DEEP WATER BODY & SUBSURFACE SCATTERING
  vec3 deepWater = mix(vec3(0.012, 0.075, 0.125), vec3(0.005, 0.022, 0.045), uNightFactor);
  vec3 shallowTeal = mix(vec3(0.035, 0.22, 0.27), vec3(0.015, 0.06, 0.09), uNightFactor);

  // Sunlight scattering through wave crests
  float sssView = pow(clamp(dot(viewDir, -uSunDir + N * 0.55), 0.0, 1.0), 3.0);
  float sssHeight = smoothstep(-0.2, 1.6, vWorldPos.y) * clamp(vFoamCrest * 0.8 + 0.35, 0.0, 1.0);
  vec3 sssColor = vec3(0.05, 0.38, 0.36) * sssView * sssHeight * (1.0 - uNightFactor * 0.88);

  float diff = max(dot(N, normalize(uSunDir)), 0.0);
  vec3 waterBody = mix(deepWater, shallowTeal, diff * 0.45 + 0.15) + sssColor;

  vec3 color = mix(waterBody, skyRefl, fresnel * 0.88) + sunSpec;

  // 4. WHITECAPS, HULL MENISCUS FOAM & KELVIN WAKE
  float foamNoise = fbm(vWorldPos.xz * 0.42 + vec2(uTime * 0.25, -uTime * 0.18));
  float fineFoam = fbm(vWorldPos.xz * 1.65 - vec2(uTime * 0.4, uTime * 0.3));

  // Natural wave crest foam
  float crestFoam = smoothstep(0.62, 1.35, vFoamCrest + foamNoise * 0.45) * detailFade;

  // Waterline meniscus contact foam hugging the hull exterior
  float hullBand = 1.0 - smoothstep(0.0, 0.95, max(hSdf, 0.0));
  float hullContactNoise = smoothstep(0.22, 0.72, foamNoise * 0.7 + fineFoam * 0.5 + hullBand * 0.55);
  float hullFoam = hullBand * hullContactNoise;

  // Bow splash enhancement + V-wake trailing astern
  float bowRegion = smoothstep(7.0, 16.5, localPos.z) * (1.0 - smoothstep(0.0, 2.2, max(hSdf, 0.0)));
  float bowSplash = bowRegion * (0.35 + 0.65 * clamp(uShipSpeed / 6.0, 0.0, 1.0)) * hullContactNoise;

  float wakeMask = 0.0;
  if (localPos.z < -12.0 && localPos.z > -75.0) {
    float aftDist = -localPos.z - 12.0;
    float wakeHalfW = 2.0 + aftDist * 0.24;
    float wakeEdge = abs(abs(localPos.x) - wakeHalfW * 0.78);
    float vArm = 1.0 - smoothstep(0.0, 1.6 + aftDist * 0.05, wakeEdge);
    float centerChurn = (1.0 - smoothstep(0.0, 2.2 + aftDist * 0.04, abs(localPos.x))) * 0.75;
    float fadeAft = (1.0 - smoothstep(8.0, 62.0, aftDist));
    wakeMask = max(vArm * 0.8, centerChurn) * fadeAft * smoothstep(0.32, 0.75, foamNoise * 0.8 + fineFoam * 0.4);
    wakeMask *= clamp(uShipSpeed / 3.5, 0.12, 1.0);
  }

  float totalFoam = clamp(crestFoam * 0.75 + hullFoam * 0.95 + bowSplash * 0.85 + wakeMask * 0.7, 0.0, 1.0);
  vec3 foamColor = mix(vec3(0.88, 0.94, 0.97), vec3(0.28, 0.36, 0.46), uNightFactor * 0.82);
  foamColor *= (0.45 + 0.55 * clamp(uSunColor, vec3(0.2), vec3(1.2)));
  color = mix(color, foamColor, totalFoam * 0.88);

  // Optional waterline separation diagnostic highlight
  if (uInspectWaterline > 0.5) {
    float ring = 1.0 - smoothstep(0.0, 0.16, abs(hSdf));
    color = mix(color, vec3(0.15, 0.95, 0.88), ring * 0.95);
  }

  // 5. EXPONENTIAL DISTANCE FOG BLENDING TO HORIZON
  float fogFactor = 1.0 - exp(-pow(vDistFromOrigin * uFogDensity, 2.0));
  color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

  gl_FragColor = vec4(color, 1.0);
}
`;

/**
 * Manages the Gerstner ocean mesh, GPU uniforms, synchronized CPU wave sampling,
 * and ship multi-point buoyancy + sailing kinematics.
 */
export class OceanSystem {
  constructor() {
    const { geometry, gridStep } = createAdaptiveOceanGeometry();
    this.gridStep = gridStep;

    this.waveParams = [];
    this.uniforms = {
      uTime: { value: 0 },
      uWaveDirs: { value: Array.from({ length: NUM_WAVES }, () => new THREE.Vector4()) },
      uWaveAmps: { value: Array.from({ length: NUM_WAVES }, () => new THREE.Vector2()) },
      uInvShipMatrix: { value: new THREE.Matrix4() },
      uMaskEnabled: { value: 1.0 },
      uInspectWaterline: { value: 0.0 },
      uShipSpeed: { value: 3.5 },
      uSunDir: { value: new THREE.Vector3(0.5, 0.6, -0.5) },
      uSunColor: { value: new THREE.Color('#fff1d6') },
      uSkyZenith: { value: new THREE.Color('#1d5aa8') },
      uSkyHorizon: { value: new THREE.Color('#8ec5e8') },
      uFogColor: { value: new THREE.Color('#8ec5e8') },
      uFogDensity: { value: 0.0012 },
      uNightFactor: { value: 0.0 },
    };

    this.material = new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERTEX_SHADER,
      fragmentShader: OCEAN_FRAGMENT_SHADER,
      uniforms: this.uniforms,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;

    // Ship physics state
    this.shipPos = new THREE.Vector3(0, 0, 0);
    this.heading = 0.0; // radians, 0 = sailing toward +Z
    this.speed = 3.2; // m/s
    this.heave = 0.0;
    this.heaveVel = 0.0;
    this.pitch = 0.0;
    this.pitchVel = 0.0;
    this.roll = 0.0;
    this.rollVel = 0.0;
    this.buoyancyInitialized = false;

    this.updateWaveSpectrum({ waveHeight: 1.45, waveChop: 0.72, windDirectionDeg: 35 });
  }

  /**
   * Recomputes the 6 Gerstner wave components for both CPU physics and GPU shader.
   */
  updateWaveSpectrum({ waveHeight, waveChop, windDirectionDeg }) {
    const baseDir = (windDirectionDeg * Math.PI) / 180.0;
    const g = 9.81;
    this.waveParams = [];

    for (let i = 0; i < NUM_WAVES; i++) {
      const spec = BASE_SPECTRUM[i];
      const angle = baseDir + spec.angleOffset;
      const dx = Math.sin(angle);
      const dz = Math.cos(angle);
      const k = (2.0 * Math.PI) / spec.wavelength;
      const omega = Math.sqrt(g * k) * spec.speedMul;
      const amp = waveHeight * spec.ampWeight;
      // Clamp steepness so waves never self-intersect (Q * k * amp < 1)
      const maxQ = 0.72 / Math.max(0.001, k * amp * NUM_WAVES * 0.48);
      const steep = Math.min(waveChop * spec.steepWeight * 2.2, maxQ);

      this.waveParams.push({ dx, dz, k, omega, amp, steep });
      this.uniforms.uWaveDirs.value[i].set(dx, dz, k, omega);
      this.uniforms.uWaveAmps.value[i].set(amp, steep);
    }
  }

  /**
   * Exact CPU counterpart of the vertex shader Gerstner wave height at world (x, z).
   */
  sampleWaveHeight(x, z, time) {
    let y = 0.0;
    for (let i = 0; i < this.waveParams.length; i++) {
      const w = this.waveParams[i];
      const phase = (w.dx * x + w.dz * z) * w.k + time * w.omega;
      y += w.amp * Math.sin(phase);
    }
    return y;
  }

  /**
   * Updates ship sailing kinematics, multi-point buoyancy physics, and syncs
   * the ocean mesh & inverse hull matrix.
   */
  update({
    dt,
    time,
    shipRoot,
    rudderMesh,
    buoyancyEnabled,
    maskEnabled,
    inspectWaterline,
    sailTrim,
    windSpeed,
    windDirectionDeg,
    rudderInput,
    autoSail,
  }) {
    this.uniforms.uTime.value = time;
    this.uniforms.uMaskEnabled.value = maskEnabled ? 1.0 : 0.0;
    this.uniforms.uInspectWaterline.value = inspectWaterline ? 1.0 : 0.0;

    // 1. Sailing propulsion & helm steering
    const windRad = (windDirectionDeg * Math.PI) / 180.0;
    const windRel = Math.atan2(
      Math.sin(windRad - this.heading),
      Math.cos(windRad - this.heading)
    );

    // Square-rigger performs best with wind aft / quartering, slower close-hauled
    const windAlignment = 0.55 + 0.45 * Math.cos(windRel);
    const targetSpeed = autoSail
      ? sailTrim * (1.2 + windSpeed * 0.42) * Math.max(0.28, windAlignment)
      : 0.0;
    this.speed += (targetSpeed - this.speed) * Math.min(1.0, dt * 1.4);
    this.uniforms.uShipSpeed.value = this.speed;

    // Turn rate proportional to rudder angle & forward flow
    const steerRate = rudderInput * (0.14 + 0.08 * Math.min(this.speed, 6.0));
    this.heading += steerRate * dt;
    if (rudderMesh) {
      rudderMesh.rotation.y += (-rudderInput * 0.48 - rudderMesh.rotation.y) * Math.min(1.0, dt * 6.0);
    }

    // Advance ship in world XZ along heading
    this.shipPos.x += Math.sin(this.heading) * this.speed * dt;
    this.shipPos.z += Math.cos(this.heading) * this.speed * dt;

    // Snap ocean grid to discrete step so inner vertices never swim
    this.mesh.position.x = Math.round(this.shipPos.x / this.gridStep) * this.gridStep;
    this.mesh.position.z = Math.round(this.shipPos.z / this.gridStep) * this.gridStep;

    // 2. Multi-point hull buoyancy sampling
    if (buoyancyEnabled) {
      const cosH = Math.cos(this.heading);
      const sinH = Math.sin(this.heading);
      const toWorld = (lx, lz) => [
        this.shipPos.x + lx * cosH + lz * sinH,
        this.shipPos.z - lx * sinH + lz * cosH,
      ];

      const [bx, bz] = toWorld(0, 11.8);
      const [sx, sz] = toWorld(0, -11.8);
      const [px, pz] = toWorld(-3.5, 0);
      const [stx, stz] = toWorld(3.5, 0);
      const [cx, cz] = toWorld(0, 0);

      const hBow = this.sampleWaveHeight(bx, bz, time);
      const hStern = this.sampleWaveHeight(sx, sz, time);
      const hPort = this.sampleWaveHeight(px, pz, time);
      const hStbd = this.sampleWaveHeight(stx, stz, time);
      const hMid = this.sampleWaveHeight(cx, cz, time);

      const targetHeave = (hBow + hStern + hPort + hStbd + hMid * 2.0) / 6.0 - 0.12;
      // Note: positive pitch tilts bow down in Three.js (+X rotation), so negate bow-stern slope
      const targetPitch = -Math.atan2(hBow - hStern, 23.6) * 0.88 - this.speed * 0.004;
      // Wind heel pushes vessel leeward when sails are deployed
      const windHeel = Math.sin(windRel) * sailTrim * Math.min(windSpeed / 22.0, 1.0) * 0.14;
      const targetRoll = Math.atan2(hStbd - hPort, 7.0) * 0.85 + windHeel;

      if (!this.buoyancyInitialized) {
        this.heave = targetHeave;
        this.pitch = targetPitch;
        this.roll = targetRoll;
        this.buoyancyInitialized = true;
      }

      // Damped spring physics for realistic heavy timber inertia
      const springK = 8.5;
      const damp = 3.6;
      this.heaveVel += ((targetHeave - this.heave) * springK - this.heaveVel * damp) * dt;
      this.heave += this.heaveVel * dt;

      this.pitchVel += ((targetPitch - this.pitch) * 6.5 - this.pitchVel * 3.1) * dt;
      this.pitch += this.pitchVel * dt;

      this.rollVel += ((targetRoll - this.roll) * 7.2 - this.rollVel * 2.8) * dt;
      this.roll += this.rollVel * dt;
    } else {
      this.heave += (0.0 - this.heave) * Math.min(1.0, dt * 5.0);
      this.pitch += (0.0 - this.pitch) * Math.min(1.0, dt * 5.0);
      this.roll += (0.0 - this.roll) * Math.min(1.0, dt * 5.0);
    }

    // Apply transform to ship root (order YXZ: yaw heading, pitch, roll)
    shipRoot.position.set(this.shipPos.x, this.heave, this.shipPos.z);
    shipRoot.rotation.order = 'YXZ';
    shipRoot.rotation.set(this.pitch, this.heading, this.roll);
    shipRoot.updateMatrixWorld(true);

    // Sync exact inverse ship matrix into ocean shader for water-hull separation
    this.uniforms.uInvShipMatrix.value.copy(shipRoot.matrixWorld).invert();

    return {
      windRel,
      speedKnots: this.speed * 1.94384,
      pitchDeg: THREE.MathUtils.radToDeg(this.pitch),
      rollDeg: THREE.MathUtils.radToDeg(this.roll),
      heaveM: this.heave,
    };
  }
}
