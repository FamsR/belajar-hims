import * as THREE from 'three';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

/**
 * Deterministic pseudo-random helper for repeatable wood/canvas grain.
 */
function seededNoise(x, y, seed = 1337) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates weathered oak hull planking albedo and bump textures.
 */
export function createHullPlankTextures() {
  const w = 512;
  const h = 512;
  const albedoCanvas = makeCanvas(w, h);
  const bumpCanvas = makeCanvas(w, h);
  const ctxA = albedoCanvas.getContext('2d');
  const ctxB = bumpCanvas.getContext('2d');

  const planks = 14;
  const plankH = h / planks;

  for (let p = 0; p < planks; p++) {
    const y0 = p * plankH;
    const tone = (seededNoise(p, 1) - 0.5) * 28;
    const r = Math.round(218 + tone);
    const g = Math.round(208 + tone * 0.9);
    const b = Math.round(196 + tone * 0.8);

    ctxA.fillStyle = `rgb(${r},${g},${b})`;
    ctxA.fillRect(0, y0, w, plankH);

    ctxB.fillStyle = `rgb(155,155,155)`;
    ctxB.fillRect(0, y0, w, plankH);

    // Wood grain streaks
    for (let s = 0; s < 38; s++) {
      const sy = y0 + seededNoise(p, s, 9) * plankH;
      const alpha = 0.06 + seededNoise(s, p, 3) * 0.11;
      const dark = seededNoise(s, p, 17) > 0.45;
      ctxA.fillStyle = dark ? `rgba(60,42,28,${alpha})` : `rgba(255,248,236,${alpha * 0.7})`;
      ctxA.fillRect(0, sy, w, 1 + seededNoise(p, s, 5) * 2);

      ctxB.fillStyle = dark ? `rgba(95,95,95,${alpha * 1.4})` : `rgba(195,195,195,${alpha})`;
      ctxB.fillRect(0, sy, w, 1.5);
    }

    // Staggered butt joints & treenails
    const joints = 3;
    const offset = ((p * 173) % w);
    for (let j = 0; j < joints; j++) {
      const jx = (offset + j * (w / joints)) % w;
      ctxA.fillStyle = 'rgba(22,13,7,0.8)';
      ctxA.fillRect(jx, y0, 2, plankH);
      ctxB.fillStyle = 'rgb(30,30,30)';
      ctxB.fillRect(jx, y0, 2, plankH);

      // Treenails near joint
      for (const dy of [0.28, 0.72]) {
        const ty = y0 + plankH * dy;
        ctxA.fillStyle = 'rgba(30,18,9,0.65)';
        ctxA.beginPath();
        ctxA.arc((jx + 7) % w, ty, 1.6, 0, Math.PI * 2);
        ctxA.arc((jx - 7 + w) % w, ty, 1.6, 0, Math.PI * 2);
        ctxA.fill();
      }
    }

    // Caulked horizontal seam
    ctxA.fillStyle = 'rgba(18,10,5,0.88)';
    ctxA.fillRect(0, y0, w, 2.2);
    ctxB.fillStyle = 'rgb(20,20,20)';
    ctxB.fillRect(0, y0, w, 2.5);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}

/**
 * Generates weathered deck planking with black pitch caulking.
 */
export function createDeckPlankTextures() {
  const w = 512;
  const h = 512;
  const albedoCanvas = makeCanvas(w, h);
  const bumpCanvas = makeCanvas(w, h);
  const ctxA = albedoCanvas.getContext('2d');
  const ctxB = bumpCanvas.getContext('2d');

  const planks = 18;
  const plankW = w / planks;

  for (let p = 0; p < planks; p++) {
    const x0 = p * plankW;
    const tone = (seededNoise(p, 7, 21) - 0.5) * 20;
    const r = Math.round(148 + tone);
    const g = Math.round(115 + tone * 0.85);
    const b = Math.round(78 + tone * 0.6);

    ctxA.fillStyle = `rgb(${r},${g},${b})`;
    ctxA.fillRect(x0, 0, plankW, h);

    ctxB.fillStyle = 'rgb(165,165,165)';
    ctxB.fillRect(x0, 0, plankW, h);

    for (let s = 0; s < 26; s++) {
      const sx = x0 + seededNoise(p, s, 44) * plankW;
      const alpha = 0.05 + seededNoise(s, p, 33) * 0.08;
      ctxA.fillStyle = `rgba(65,45,25,${alpha})`;
      ctxA.fillRect(sx, 0, 1.2, h);
    }

    // Butt joints
    const j1 = ((p * 149) % h);
    const j2 = (j1 + h * 0.5) % h;
    for (const jy of [j1, j2]) {
      ctxA.fillStyle = 'rgba(30,22,15,0.85)';
      ctxA.fillRect(x0, jy, plankW, 2);
      ctxB.fillStyle = 'rgb(28,28,28)';
      ctxB.fillRect(x0, jy, plankW, 2);
    }

    // Pitch caulking seam
    ctxA.fillStyle = 'rgba(26,20,16,0.92)';
    ctxA.fillRect(x0, 0, 2.1, h);
    ctxB.fillStyle = 'rgb(22,22,22)';
    ctxB.fillRect(x0, 0, 2.2, h);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 7);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 7);
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}

/**
 * Generates stitched linen sailcloth albedo & subtle bump textures.
 */
export function createSailTextures() {
  const w = 512;
  const h = 512;
  const albedo = makeCanvas(w, h);
  const bump = makeCanvas(w, h);
  const ctxA = albedo.getContext('2d');
  const ctxB = bump.getContext('2d');

  // Warm sun-bleached canvas base
  const grad = ctxA.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#e6dcc5');
  grad.addColorStop(0.5, '#ede4d0');
  grad.addColorStop(1, '#dfd2b5');
  ctxA.fillStyle = grad;
  ctxA.fillRect(0, 0, w, h);

  ctxB.fillStyle = 'rgb(140,140,140)';
  ctxB.fillRect(0, 0, w, h);

  // Fine woven threads
  ctxA.fillStyle = 'rgba(130,115,90,0.06)';
  for (let i = 0; i < w; i += 4) {
    ctxA.fillRect(i, 0, 1, h);
    ctxA.fillRect(0, i, w, 1);
  }

  // Vertical canvas cloth panels (tabling seams)
  const panels = 10;
  const panelW = w / panels;
  for (let p = 0; p < panels; p++) {
    const x = p * panelW;
    ctxA.fillStyle = 'rgba(115,98,72,0.28)';
    ctxA.fillRect(x, 0, 2, h);
    ctxB.fillStyle = 'rgb(190,190,190)';
    ctxB.fillRect(x, 0, 2.5, h);
  }

  // Horizontal reef bands
  for (const ry of [h * 0.28, h * 0.56]) {
    ctxA.fillStyle = 'rgba(120,102,75,0.24)';
    ctxA.fillRect(0, ry - 4, w, 8);
    ctxB.fillStyle = 'rgb(185,185,185)';
    ctxB.fillRect(0, ry - 3, w, 6);

    // Reef points
    for (let p = 0; p < panels; p++) {
      const rx = p * panelW + panelW * 0.5;
      ctxA.fillStyle = 'rgba(72,56,38,0.55)';
      ctxA.fillRect(rx - 1, ry, 2, 14);
    }
  }

  // Subtle perimeter bolt-rope border
  ctxA.strokeStyle = 'rgba(105,86,60,0.45)';
  ctxA.lineWidth = 10;
  ctxA.strokeRect(0, 0, w, h);

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}

/**
 * Generates warm leaded-glass stern cabin window texture (color + emissive).
 */
export function createSternWindowTexture() {
  const w = 256;
  const h = 128;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#2b1c10';
  ctx.fillRect(0, 0, w, h);

  const cols = 6;
  const rows = 3;
  const padX = 12;
  const padY = 10;
  const cellW = (w - padX * (cols + 1)) / cols;
  const cellH = (h - padY * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = padX + c * (cellW + padX);
      const y = padY + r * (cellH + padY);
      const g = ctx.createRadialGradient(
        x + cellW * 0.5,
        y + cellH * 0.5,
        2,
        x + cellW * 0.5,
        y + cellH * 0.5,
        cellW * 0.9
      );
      g.addColorStop(0, '#ffd88a');
      g.addColorStop(0.6, '#e59a3c');
      g.addColorStop(1, '#7a4416');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cellW, cellH);

      // Lead muntin crossbars
      ctx.strokeStyle = '#332011';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + cellW * 0.5, y);
      ctx.lineTo(x + cellW * 0.5, y + cellH);
      ctx.moveTo(x, y + cellH * 0.5);
      ctx.lineTo(x + cellW, y + cellH * 0.5);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an 18th-century maritime ensign flag texture.
 */
export function createEnsignTexture() {
  const w = 256;
  const h = 160;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');

  // Deep crimson & cream maritime stripes with gold compass rose canton
  const stripes = 7;
  const sh = h / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#8c1d18' : '#efe6d0';
    ctx.fillRect(0, i * sh, w, sh + 1);
  }

  // Navy canton
  const cw = w * 0.42;
  const ch = h * (4 / 7);
  ctx.fillStyle = '#14243e';
  ctx.fillRect(0, 0, cw, ch);

  // Gold compass star in canton
  const cx = cw * 0.5;
  const cy = ch * 0.5;
  ctx.fillStyle = '#d9b15f';
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8;
    const rad = i % 2 === 0 ? 22 : 7;
    const px = cx + Math.cos(angle) * rad;
    const py = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
