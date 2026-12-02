import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildHistoricalShip } from './shipBuilder.js';
import { OceanSystem } from './oceanSystem.js';
import { EnvironmentSystem } from './environmentSystem.js';

const CAMERA_PRESETS = {
  orbit: { label: 'Free Orbit', pos: [26, 13, 30], target: [0, 5.5, 0], localFollow: false },
  chase: { label: 'Quarter Chase', pos: [-22, 11, -30], target: [0, 6.0, 2.0], localFollow: true },
  bow: { label: 'Bow Watch', pos: [11, 6.2, 24], target: [0, 5.5, -2.0], localFollow: true },
  deck: { label: 'Helm POV', pos: [1.35, 4.9, -8.5], target: [0.2, 5.2, 14.0], localFollow: true },
  crowsnest: { label: "Crow's Nest", pos: [1.5, 16.2, -1.2], target: [0, 3.2, 15.0], localFollow: true },
  broadside: { label: 'Broadside', pos: [42, 9.5, 0], target: [0, 7.5, 0], localFollow: false },
  waterline: { label: 'Waterline Inspect', pos: [15.5, 3.8, 14.5], target: [0.5, 0.35, 4.5], localFollow: true },
};

const SEA_PRESETS = {
  calm: { waveHeight: 0.45, waveChop: 0.32, windSpeed: 6.0, cloudCover: 0.25, fogDensity: 0.0007 },
  moderate: { waveHeight: 1.45, waveChop: 0.72, windSpeed: 12.5, cloudCover: 0.42, fogDensity: 0.0011 },
  rough: { waveHeight: 2.55, waveChop: 1.08, windSpeed: 19.0, cloudCover: 0.68, fogDensity: 0.0017 },
  storm: { waveHeight: 3.75, waveChop: 1.38, windSpeed: 26.0, cloudCover: 0.90, fogDensity: 0.0025 },
};

const TIME_PRESETS = {
  dawn: { timeOfDay: 6.1, sunAzimuth: 105 },
  noon: { timeOfDay: 12.2, sunAzimuth: 165 },
  golden: { timeOfDay: 17.45, sunAzimuth: 245 },
  dusk: { timeOfDay: 18.65, sunAzimuth: 262 },
  night: { timeOfDay: 22.8, sunAzimuth: 300 },
};

const state = {
  cameraMode: 'orbit',
  fov: 48,
  autoOrbit: false,
  paused: false,
  simSpeed: 1.0,

  timeOfDay: 17.0, // Golden late afternoon default for dramatic lighting
  sunAzimuth: 122,
  cloudCover: 0.44,
  fogDensity: 0.0011,

  seaPreset: 'moderate',
  waveHeight: 1.45,
  waveChop: 0.72,
  windSpeed: 12.5,
  windDirection: 35,

  sailTrim: 0.92,
  rudder: 0.0,
  autoSail: true,
  buoyancyEnabled: true,
  maskEnabled: true,
  inspectWaterline: false,
};

// Initialize Renderer
const canvas = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

// Scene & Camera
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(state.fov, window.innerWidth / window.innerHeight, 0.25, 3200);
camera.position.set(...CAMERA_PRESETS.orbit.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 4.0;
controls.maxDistance = 160.0;
controls.maxPolarAngle = Math.PI * 0.495; // Keep camera gracefully above mean water horizon in orbit
controls.target.set(...CAMERA_PRESETS.orbit.target);
controls.update();

// Core Systems
const environment = new EnvironmentSystem(scene);
const ocean = new OceanSystem();
scene.add(ocean.mesh);

const ship = buildHistoricalShip();
scene.add(ship.root);

// Camera transition helpers
let transitionAlpha = 1.0;
const prevShipPos = new THREE.Vector3();
const tmpVecA = new THREE.Vector3();
const tmpVecB = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();

function applyCameraPreset(mode) {
  state.cameraMode = mode;
  const preset = CAMERA_PRESETS[mode];
  if (!preset) return;

  // Enable OrbitControls only in free orbit / broadside; lock smoothly in fixed-ship POVs or allow looking around in orbit
  const isLockedPov = mode === 'deck' || mode === 'crowsnest' || mode === 'chase' || mode === 'bow' || mode === 'waterline';
  controls.enabled = !isLockedPov;
  if (!isLockedPov) {
    controls.target.copy(ship.root.position).add(new THREE.Vector3(...preset.target));
    camera.position.copy(ship.root.position).add(new THREE.Vector3(...preset.pos));
    controls.update();
  }
  transitionAlpha = 0.0;

  document.querySelectorAll('[data-cam]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.cam === mode);
  });
}

// UI Binding Helpers
function bindSlider(id, stateKey, onChange, formatter = (v) => v.toFixed(2)) {
  const input = document.getElementById(id);
  const valEl = document.getElementById(`${id}-val`);
  if (!input) return;

  const syncDisplay = (v) => {
    if (valEl) valEl.textContent = formatter(v);
  };

  input.value = state[stateKey];
  syncDisplay(state[stateKey]);

  input.addEventListener('input', () => {
    const val = parseFloat(input.value);
    state[stateKey] = val;
    syncDisplay(val);
    if (onChange) onChange(val);
  });
}

function setSliderValue(id, value, formatter = (v) => v.toFixed(2)) {
  const input = document.getElementById(id);
  const valEl = document.getElementById(`${id}-val`);
  if (input) input.value = value;
  if (valEl) valEl.textContent = formatter(value);
}

function formatClock(hours) {
  const wrapped = ((hours % 24) + 24) % 24;
  const h = Math.floor(wrapped);
  const m = Math.floor((wrapped - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function setupUI() {
  // Sliders
  bindSlider('time-of-day', 'timeOfDay', null, formatClock);
  bindSlider('sun-azimuth', 'sunAzimuth', null, (v) => `${Math.round(v)}°`);
  bindSlider('cloud-cover', 'cloudCover', null, (v) => `${Math.round(v * 100)}%`);
  bindSlider('fog-density', 'fogDensity', null, (v) => (v * 1000).toFixed(2));

  const syncWaves = () =>
    ocean.updateWaveSpectrum({
      waveHeight: state.waveHeight,
      waveChop: state.waveChop,
      windDirectionDeg: state.windDirection,
    });

  bindSlider('wave-height', 'waveHeight', syncWaves, (v) => `${v.toFixed(2)} m`);
  bindSlider('wave-chop', 'waveChop', syncWaves, (v) => v.toFixed(2));
  bindSlider('wind-speed', 'windSpeed', null, (v) => `${v.toFixed(1)} m/s`);
  bindSlider('wind-dir', 'windDirection', syncWaves, (v) => `${Math.round(v)}°`);

  bindSlider('sail-trim', 'sailTrim', null, (v) => `${Math.round(v * 100)}%`);
  bindSlider('rudder-angle', 'rudder', null, (v) => `${Math.round(v * 30)}°`);
  bindSlider('camera-fov', 'fov', (v) => {
    camera.fov = v;
    camera.updateProjectionMatrix();
  }, (v) => `${Math.round(v)}°`);

  // Camera buttons
  document.querySelectorAll('[data-cam]').forEach((btn) => {
    btn.addEventListener('click', () => applyCameraPreset(btn.dataset.cam));
  });

  // Sea state presets
  document.querySelectorAll('[data-sea]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = SEA_PRESETS[btn.dataset.sea];
      if (!p) return;
      state.seaPreset = btn.dataset.sea;
      Object.assign(state, p);
      setSliderValue('wave-height', p.waveHeight, (v) => `${v.toFixed(2)} m`);
      setSliderValue('wave-chop', p.waveChop);
      setSliderValue('wind-speed', p.windSpeed, (v) => `${v.toFixed(1)} m/s`);
      setSliderValue('cloud-cover', p.cloudCover, (v) => `${Math.round(v * 100)}%`);
      setSliderValue('fog-density', p.fogDensity, (v) => (v * 1000).toFixed(2));
      syncWaves();
      document.querySelectorAll('[data-sea]').forEach((b) =>
        b.classList.toggle('active', b.dataset.sea === btn.dataset.sea)
      );
    });
  });

  // Time presets
  document.querySelectorAll('[data-time]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = TIME_PRESETS[btn.dataset.time];
      if (!t) return;
      state.timeOfDay = t.timeOfDay;
      state.sunAzimuth = t.sunAzimuth;
      setSliderValue('time-of-day', t.timeOfDay, formatClock);
      setSliderValue('sun-azimuth', t.sunAzimuth, (v) => `${Math.round(v)}°`);
      document.querySelectorAll('[data-time]').forEach((b) =>
        b.classList.toggle('active', b.dataset.time === btn.dataset.time)
      );
    });
  });

  // Checkboxes / Toggles
  const bindToggle = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.checked = state[key];
    el.addEventListener('change', () => {
      state[key] = el.checked;
    });
  };

  bindToggle('toggle-mask', 'maskEnabled');
  bindToggle('toggle-inspect', 'inspectWaterline');
  bindToggle('toggle-buoyancy', 'buoyancyEnabled');
  bindToggle('toggle-autosail', 'autoSail');
  bindToggle('toggle-autoorbit', 'autoOrbit');

  // Panel collapse & pause controls
  const panel = document.getElementById('control-panel');
  const collapseBtn = document.getElementById('btn-collapse');
  collapseBtn?.addEventListener('click', () => {
    panel.classList.toggle('collapsed');
    collapseBtn.textContent = panel.classList.contains('collapsed') ? 'Show Controls' : 'Hide Controls';
  });

  const pauseBtn = document.getElementById('btn-pause');
  pauseBtn?.addEventListener('click', () => {
    state.paused = !state.paused;
    pauseBtn.textContent = state.paused ? 'Resume' : 'Pause';
    pauseBtn.classList.toggle('active', state.paused);
  });

  // Keyboard shortcuts
  const camOrder = ['orbit', 'chase', 'bow', 'deck', 'crowsnest', 'broadside', 'waterline'];
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key >= '1' && e.key <= '7') {
      applyCameraPreset(camOrder[Number(e.key) - 1]);
    } else if (e.code === 'Space') {
      e.preventDefault();
      pauseBtn?.click();
    } else if (e.key.toLowerCase() === 'h') {
      document.body.classList.toggle('hud-hidden');
    } else if (e.key.toLowerCase() === 'a' || e.key === 'ArrowLeft') {
      state.rudder = Math.max(-1, state.rudder - 0.15);
      setSliderValue('rudder-angle', state.rudder, (v) => `${Math.round(v * 30)}°`);
    } else if (e.key.toLowerCase() === 'd' || e.key === 'ArrowRight') {
      state.rudder = Math.min(1, state.rudder + 0.15);
      setSliderValue('rudder-angle', state.rudder, (v) => `${Math.round(v * 30)}°`);
    } else if (e.key.toLowerCase() === 'w' || e.key === 'ArrowUp') {
      state.sailTrim = Math.min(1, state.sailTrim + 0.1);
      setSliderValue('sail-trim', state.sailTrim, (v) => `${Math.round(v * 100)}%`);
    } else if (e.key.toLowerCase() === 's' || e.key === 'ArrowDown') {
      state.sailTrim = Math.max(0, state.sailTrim - 0.1);
      setSliderValue('sail-trim', state.sailTrim, (v) => `${Math.round(v * 100)}%`);
    }
  });
}

setupUI();

// Telemetry DOM refs
const telSpeed = document.getElementById('tel-speed');
const telPitch = document.getElementById('tel-pitch');
const telRoll = document.getElementById('tel-roll');
const telHeading = document.getElementById('tel-heading');
const telFps = document.getElementById('tel-fps');

// Animation Loop
let simTime = 0;
let lastPerf = null;
let fpsFrames = 0;
let fpsAccum = 0;

function animate(now) {
  requestAnimationFrame(animate);

  if (lastPerf === null) lastPerf = now;
  const rawDt = Math.max(0.0, Math.min((now - lastPerf) / 1000, 0.05));
  lastPerf = now;

  // FPS counter
  fpsFrames++;
  fpsAccum += rawDt;
  if (fpsAccum >= 0.4) {
    if (telFps) telFps.textContent = `${Math.round(fpsFrames / fpsAccum)}`;
    fpsFrames = 0;
    fpsAccum = 0;
  }

  const dt = state.paused ? 0 : rawDt * state.simSpeed;
  simTime += dt;

  prevShipPos.copy(ship.root.position);

  // 1. Update Ocean Waves & Ship Buoyancy + Sailing Motion
  const telemetry = ocean.update({
    dt,
    time: simTime,
    shipRoot: ship.root,
    rudderMesh: ship.rudder,
    buoyancyEnabled: state.buoyancyEnabled,
    maskEnabled: state.maskEnabled,
    inspectWaterline: state.inspectWaterline,
    sailTrim: state.sailTrim,
    windSpeed: state.windSpeed,
    windDirectionDeg: state.windDirection,
    rudderInput: state.rudder,
    autoSail: state.autoSail,
  });

  // 2. Update Dynamic Sky & Atmospheric Lighting
  const { nightFactor } = environment.update({
    time: simTime,
    timeOfDay: state.timeOfDay,
    sunAzimuthDeg: state.sunAzimuth,
    cloudCover: state.cloudCover,
    fogDensity: state.fogDensity,
    shipPos: ship.root.position,
    oceanUniforms: ocean.uniforms,
  });

  // 3. Animate Sails, Yards, Flags & Stern Lanterns
  ship.updateShipRig({
    time: simTime,
    windSpeed: state.windSpeed,
    windRelAngle: telemetry.windRel,
    sailTrim: state.sailTrim,
    nightFactor,
  });

  // 4. Camera Follow & Preset Tracking
  const deltaMove = tmpVecA.subVectors(ship.root.position, prevShipPos);
  const preset = CAMERA_PRESETS[state.cameraMode];

  if (controls.enabled) {
    // Keep OrbitControls centered relative to the sailing vessel
    camera.position.add(deltaMove);
    controls.target.add(deltaMove);
    controls.autoRotate = state.autoOrbit;
    controls.autoRotateSpeed = 0.65;
    controls.update();
  } else if (preset && preset.localFollow) {
    transitionAlpha = Math.min(1.0, transitionAlpha + rawDt * 2.8);
    const lerpFactor = Math.min(1.0, rawDt * 5.5);

    // Compute world camera & target positions in ship's frame (heading + heave, optional pitch/roll for deck POV)
    if (state.cameraMode === 'deck' || state.cameraMode === 'crowsnest') {
      tmpQuat.copy(ship.root.quaternion);
    } else {
      tmpQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ocean.heading);
    }

    const desiredPos = tmpVecA.set(...preset.pos).applyQuaternion(tmpQuat).add(ship.root.position);
    const desiredTarget = tmpVecB.set(...preset.target).applyQuaternion(tmpQuat).add(ship.root.position);

    camera.position.lerp(desiredPos, lerpFactor);
    controls.target.lerp(desiredTarget, lerpFactor);
    camera.lookAt(controls.target);
  }

  // 5. Update Telemetry HUD
  if (telSpeed) telSpeed.textContent = `${telemetry.speedKnots.toFixed(1)} kt`;
  if (telPitch) telPitch.textContent = `${telemetry.pitchDeg >= 0 ? '+' : ''}${telemetry.pitchDeg.toFixed(1)}°`;
  if (telRoll) telRoll.textContent = `${telemetry.rollDeg >= 0 ? '+' : ''}${telemetry.rollDeg.toFixed(1)}°`;
  if (telHeading) {
    const deg = ((THREE.MathUtils.radToDeg(ocean.heading) % 360) + 360) % 360;
    telHeading.textContent = `${Math.round(deg)}°`;
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Expose minimal read-only state hook for automated inspection if needed
window.__SHIP_SIM__ = { state, ocean, ship, camera };

// Hide splash screen smoothly once initialized
const splash = document.getElementById('loading-splash');
if (splash) {
  requestAnimationFrame(() => splash.classList.add('fade-out'));
}

requestAnimationFrame(animate);
