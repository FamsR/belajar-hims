import * as THREE from 'three';

const SKY_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldDir;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uSunColor;
uniform float uCloudCover;
uniform float uNightFactor;

varying vec3 vWorldDir;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise2(p);
    p = m * p * 2.04;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vWorldDir);
  float up = clamp(dir.y, 0.0, 1.0);

  // Sky dome vertical gradient
  vec3 sky = mix(uSkyHorizon, uSkyZenith, pow(up, 0.52));

  // Sun disk & Mie atmospheric glow
  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
  float sunHalo = pow(sunDot, 8.0) * 0.35 + pow(sunDot, 48.0) * 0.55;
  float sunDisk = smoothstep(0.9991, 0.99965, sunDot);
  float dayVis = 1.0 - smoothstep(0.5, 0.9, uNightFactor);
  sky += uSunColor * (sunHalo * 0.65 + sunDisk * 2.4) * dayVis;

  // Moon disk & silver halo at night
  float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
  float moonHalo = pow(moonDot, 36.0) * 0.32;
  float moonDisk = smoothstep(0.9993, 0.9997, moonDot);
  sky += vec3(0.75, 0.84, 0.98) * (moonHalo + moonDisk * 1.45) * uNightFactor;

  // Procedural starfield at night
  if (uNightFactor > 0.15 && dir.y > 0.02) {
    vec2 starUV = dir.xz / (dir.y + 0.35) * 95.0;
    vec2 cell = floor(starUV);
    vec2 gv = fract(starUV) - 0.5;
    float rnd = hash21(cell);
    if (rnd > 0.965) {
      float twinkle = 0.65 + 0.35 * sin(uTime * 2.5 + rnd * 62.0);
      float star = smoothstep(0.18, 0.01, length(gv)) * twinkle * smoothstep(0.02, 0.25, dir.y);
      sky += vec3(0.88, 0.92, 1.0) * star * uNightFactor * 1.1;
    }
  }

  // Drifting procedural clouds projected onto sky plane
  if (dir.y > 0.02 && uCloudCover > 0.02) {
    vec2 cloudUV = (dir.xz / (dir.y + 0.18)) * 1.15 + vec2(uTime * 0.008, uTime * 0.004);
    float n = fbm(cloudUV);
    float density = smoothstep(1.0 - uCloudCover * 0.72, 1.02 - uCloudCover * 0.35, n);
    float horizonFade = smoothstep(0.02, 0.22, dir.y);

    vec3 cloudLight = mix(vec3(0.95, 0.96, 0.98), uSunColor * 1.05, 0.55);
    cloudLight = mix(cloudLight, vec3(0.16, 0.21, 0.32), uNightFactor * 0.85);
    vec3 cloudShadow = mix(uSkyHorizon * 0.72, vec3(0.06, 0.09, 0.16), uNightFactor);

    float shade = smoothstep(0.35, 0.82, n) * 0.65 + 0.35 * pow(sunDot, 3.0);
    vec3 cloudCol = mix(cloudShadow, cloudLight, clamp(shade, 0.0, 1.0));
    sky = mix(sky, cloudCol, density * horizonFade * 0.85);
  }

  gl_FragColor = vec4(sky, 1.0);
}
`;

/**
 * Manages celestial sky dome, sun/moon shadow lights, hemisphere bounce, and fog.
 */
export class EnvironmentSystem {
  constructor(scene) {
    this.scene = scene;

    this.uniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.6, -0.6) },
      uMoonDir: { value: new THREE.Vector3(-0.4, 0.5, 0.6) },
      uSkyZenith: { value: new THREE.Color('#1d5aa8') },
      uSkyHorizon: { value: new THREE.Color('#8ec5e8') },
      uSunColor: { value: new THREE.Color('#fff3da') },
      uCloudCover: { value: 0.42 },
      uNightFactor: { value: 0.0 },
    };

    const skyGeom = new THREE.SphereGeometry(1850, 48, 32);
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeom, skyMat);
    this.skyMesh.frustumCulled = false;
    scene.add(this.skyMesh);

    // Key Directional Light (Sun by day, Moon by night) with soft PCF shadows
    this.keyLight = new THREE.DirectionalLight('#fff2da', 2.8);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 5;
    this.keyLight.shadow.camera.far = 160;
    const d = 32;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.03;
    scene.add(this.keyLight);
    scene.add(this.keyLight.target);

    this.hemiLight = new THREE.HemisphereLight('#8ec5e8', '#143044', 0.85);
    scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight('#4a6278', 0.25);
    scene.add(this.ambientLight);
  }

  /**
   * Updates sun/moon positions, sky palette, fog, and ocean shader uniforms.
   */
  update({
    time,
    timeOfDay,
    sunAzimuthDeg,
    cloudCover,
    fogDensity,
    shipPos,
    oceanUniforms,
  }) {
    this.uniforms.uTime.value = time;
    this.uniforms.uCloudCover.value = cloudCover;
    this.skyMesh.position.copy(shipPos);

    // Map timeOfDay [0..24] -> sun elevation angle (noon = +66 deg, midnight = -66 deg)
    const dayPhase = ((timeOfDay - 6.0) / 24.0) * Math.PI * 2.0;
    const elev = Math.sin(dayPhase) * 1.15; // ~ ±66 deg max
    const azim = (sunAzimuthDeg * Math.PI) / 180.0;

    const sunDir = new THREE.Vector3(
      Math.cos(elev) * Math.sin(azim),
      Math.sin(elev),
      Math.cos(elev) * Math.cos(azim)
    ).normalize();

    const moonDir = sunDir.clone().negate();
    this.uniforms.uSunDir.value.copy(sunDir);
    this.uniforms.uMoonDir.value.copy(moonDir);

    // Night factor: 0 = full day, 1 = full night
    const sunY = sunDir.y;
    const nightFactor = THREE.MathUtils.smoothstep(-sunY, -0.08, 0.22);
    const sunsetBand = Math.exp(-Math.pow((sunY - 0.07) / 0.16, 2.0));
    this.uniforms.uNightFactor.value = nightFactor;

    // Color palettes across day / golden hour / twilight / midnight
    const dayZenith = new THREE.Color('#1a4f96');
    const sunsetZenith = new THREE.Color('#272b5e');
    const nightZenith = new THREE.Color('#040914');

    const dayHorizon = new THREE.Color('#8ec5e8');
    const sunsetHorizon = new THREE.Color('#f08242');
    const nightHorizon = new THREE.Color('#0d1a2d');

    const zenith = dayZenith
      .clone()
      .lerp(sunsetZenith, sunsetBand * 0.78)
      .lerp(nightZenith, nightFactor);

    const horizon = dayHorizon
      .clone()
      .lerp(sunsetHorizon, sunsetBand * 0.92)
      .lerp(nightHorizon, nightFactor);

    const daySunCol = new THREE.Color('#fff4df');
    const sunsetSunCol = new THREE.Color('#ff7b36');
    const moonCol = new THREE.Color('#84a6d8');

    const sunColor = daySunCol
      .clone()
      .lerp(sunsetSunCol, sunsetBand)
      .lerp(moonCol, nightFactor);

    this.uniforms.uSkyZenith.value.copy(zenith);
    this.uniforms.uSkyHorizon.value.copy(horizon);
    this.uniforms.uSunColor.value.copy(sunColor);

    // Position shadow-casting directional light around the ship
    const activeLightDir = sunY > -0.02 ? sunDir : moonDir;
    const lightDist = 65;
    this.keyLight.position.copy(shipPos).addScaledVector(activeLightDir, lightDist);
    this.keyLight.target.position.copy(shipPos);
    this.keyLight.target.updateMatrixWorld();

    const dayIntensity = THREE.MathUtils.clamp(sunY * 3.4 + 0.65, 0.0, 3.2);
    const moonIntensity = nightFactor * 0.72;
    this.keyLight.intensity = sunY > -0.02 ? dayIntensity : moonIntensity;
    this.keyLight.color.copy(sunColor);

    this.hemiLight.color.copy(horizon).lerp(zenith, 0.35);
    this.hemiLight.groundColor.set('#143b54').lerp(new THREE.Color('#040b14'), nightFactor);
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.18, 0.32, nightFactor);
    this.ambientLight.intensity = THREE.MathUtils.lerp(0.46, 0.18, nightFactor);

    // Sync ocean shader lighting & fog uniforms
    oceanUniforms.uSunDir.value.copy(activeLightDir);
    oceanUniforms.uSunColor.value.copy(sunColor);
    oceanUniforms.uSkyZenith.value.copy(zenith);
    oceanUniforms.uSkyHorizon.value.copy(horizon);
    oceanUniforms.uFogColor.value.copy(horizon);
    oceanUniforms.uFogDensity.value = fogDensity;
    oceanUniforms.uNightFactor.value = nightFactor;

    return { nightFactor };
  }
}
