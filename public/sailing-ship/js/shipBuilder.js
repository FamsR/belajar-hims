import * as THREE from 'three';
import {
  hullHalfBeam,
  keelY,
  sheerY,
  bulwarkTopY,
  stemZ,
  transomZ,
  clamp,
  mix,
  smoothstep,
} from './hullProfile.js';
import {
  createHullPlankTextures,
  createDeckPlankTextures,
  createSailTextures,
  createSternWindowTexture,
  createEnsignTexture,
} from './textures.js';

/**
 * Builds the lofted outer hull shell, inner bulwark walls, and transom bulkhead
 * from the shared mathematical hull lines in hullProfile.js.
 */
function createHullGeometry() {
  const nZ = 68;
  const nY = 26;
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  const colorCopper = new THREE.Color('#6d4433'); // copper-sheathed lower hull
  const colorWaterline = new THREE.Color('#2c221b'); // dark tarred boot-top
  const colorOak = new THREE.Color('#9e683b'); // oiled oak hull planking
  const colorStripe = new THREE.Color('#dfb052'); // ochre naval gun-deck stripe
  const colorBulwark = new THREE.Color('#3b281c'); // dark bulwark upper timber

  const getHullColor = (y, sheer, u) => {
    if (y < -0.35) return colorCopper;
    if (y < 0.08) return colorWaterline;
    if (y > sheer - 0.15 && y < sheer + 0.25 && u > 0.06 && u < 0.94) return colorStripe;
    if (y >= sheer + 0.25) return colorBulwark;
    return colorOak;
  };

  // Build symmetric port (-1) and starboard (+1) sides
  for (const side of [-1, 1]) {
    const baseVertex = positions.length / 3;

    for (let iz = 0; iz <= nZ; iz++) {
      const u = iz / nZ;

      for (let iy = 0; iy <= nY; iy++) {
        const v = iy / nY;
        // Map v cleanly from keel to bulwark top at an interpolated z
        const zMid = mix(-14.6, 15.0, u);
        const yMin = keelY(zMid);
        const yMax = bulwarkTopY(zMid);
        const y = mix(yMin, yMax, v);

        const zAft = transomZ(y);
        const zFwd = stemZ(y);
        const z = mix(zAft, zFwd, u);
        const halfB = hullHalfBeam(z, y);

        // Slight keel/stem bevel to keep mesh watertight
        const x = side * halfB;
        positions.push(x, y, z);
        uvs.push(u * 5.0, v * 2.2);

        const c = getHullColor(y, sheerY(z), u);
        colors.push(c.r, c.g, c.b);
      }
    }

    for (let iz = 0; iz < nZ; iz++) {
      for (let iy = 0; iy < nY; iy++) {
        const a = baseVertex + iz * (nY + 1) + iy;
        const b = baseVertex + (iz + 1) * (nY + 1) + iy;
        const c = baseVertex + (iz + 1) * (nY + 1) + (iy + 1);
        const d = baseVertex + iz * (nY + 1) + (iy + 1);

        if (side === 1) {
          indices.push(a, c, b, a, d, c);
        } else {
          indices.push(a, b, c, a, c, d);
        }
      }
    }
  }

  // Close the stern transom plate cleanly
  const transomBase = positions.length / 3;
  const nTY = 16;
  const nTX = 12;
  for (let iy = 0; iy <= nTY; iy++) {
    const v = iy / nTY;
    const y = mix(keelY(-14.2), bulwarkTopY(-14.8), v);
    const z = transomZ(y);
    const hb = hullHalfBeam(z + 0.04, y);
    for (let ix = 0; ix <= nTX; ix++) {
      const s = (ix / nTX) * 2.0 - 1.0;
      positions.push(s * hb, y, z);
      uvs.push(ix / nTX, v);
      const col = y < -0.2 ? colorCopper : y < sheerY(z) ? colorOak : colorBulwark;
      colors.push(col.r, col.g, col.b);
    }
  }
  for (let iy = 0; iy < nTY; iy++) {
    for (let ix = 0; ix < nTX; ix++) {
      const a = transomBase + iy * (nTX + 1) + ix;
      const b = a + 1;
      const c = a + (nTX + 1) + 1;
      const d = a + (nTX + 1);
      indices.push(a, c, b, a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds the inner bulwark wall lining and solid wooden cap rail above the deck
 * so the upper hull has real timber thickness when viewed from above or deck POV.
 */
function createInnerBulwarkGeometry() {
  const nZ = 60;
  const positions = [];
  const uvs = [];
  const indices = [];
  const thickness = 0.24;

  for (const side of [-1, 1]) {
    const base = positions.length / 3;
    for (let iz = 0; iz <= nZ; iz++) {
      const u = iz / nZ;
      const z = mix(-14.5, 14.8, u);
      const yDeck = sheerY(z) - 0.15;
      const yTop = bulwarkTopY(z);
      const hbBot = Math.max(0.08, hullHalfBeam(z, yDeck) - thickness);
      const hbTop = Math.max(0.08, hullHalfBeam(z, yTop) - thickness);
      const hbOuter = hullHalfBeam(z, yTop);

      // 3 profile points: deck inner foot -> inner top -> outer top rail
      positions.push(side * hbBot, yDeck, z);
      uvs.push(u * 5, 0);

      positions.push(side * hbTop, yTop, z);
      uvs.push(u * 5, 0.7);

      positions.push(side * (hbOuter + 0.04), yTop + 0.04, z);
      uvs.push(u * 5, 1.0);
    }

    for (let iz = 0; iz < nZ; iz++) {
      for (let k = 0; k < 2; k++) {
        const a = base + iz * 3 + k;
        const b = base + (iz + 1) * 3 + k;
        const c = base + (iz + 1) * 3 + (k + 1);
        const d = base + iz * 3 + (k + 1);
        if (side === 1) {
          indices.push(a, b, c, a, c, d);
        } else {
          indices.push(a, c, b, a, d, c);
        }
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a planked deck slab fitted cleanly to the inner hull beam profile.
 */
function createDeckGeometry(zStart, zEnd, yOffsetFn, inset = 0.16) {
  const nZ = 32;
  const nX = 12;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iz = 0; iz <= nZ; iz++) {
    const tz = iz / nZ;
    const z = mix(zStart, zEnd, tz);
    const y = yOffsetFn(z);
    const hb = Math.max(0.04, hullHalfBeam(z, y) - inset);

    for (let ix = 0; ix <= nX; ix++) {
      const tx = ix / nX;
      const x = mix(-hb, hb, tx);
      // Subtle transverse deck camber (crowning in middle for drainage)
      const camber = 0.12 * (1.0 - Math.pow(tx * 2.0 - 1.0, 2));
      positions.push(x, y + camber, z);
      uvs.push(x * 0.28 + 0.5, z * 0.12);
    }
  }

  for (let iz = 0; iz < nZ; iz++) {
    for (let ix = 0; ix < nX; ix++) {
      const a = iz * (nX + 1) + ix;
      const b = a + 1;
      const c = a + (nX + 1) + 1;
      const d = a + (nX + 1);
      indices.push(a, c, b, a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a subdivided square or triangular sail mesh and stores its rest vertex data
 * for real-time wind billowing and reefing/furling animation.
 */
function createAnimatedSail(widthTop, widthBottom, height, material, options = {}) {
  const segX = options.segX || 18;
  const segY = options.segY || 14;
  const triangular = options.triangular || false;

  const geom = new THREE.BufferGeometry();
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY; // 0 = top (at yard), 1 = bottom (foot)
    const y = -v * height;
    const rowWidth = triangular ? widthBottom * v : mix(widthTop, widthBottom, v);
    // Slight roach curve along bottom edge of square sails
    const roach = !triangular ? Math.sin(v * Math.PI) * 0.0 : 0.0;

    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const x = (u - 0.5) * rowWidth;
      positions.push(x, y + roach, 0);
      uvs.push(u, 1.0 - v);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1) + 1;
      const d = a + (segX + 1);
      indices.push(a, d, c, a, c, b);
    }
  }

  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const basePositions = new Float32Array(positions);
  return {
    mesh,
    basePositions,
    segX,
    segY,
    height,
    triangular,
    phaseOffset: options.phaseOffset || 0,
  };
}

/**
 * Helper to create a tapered rope line between two 3D points.
 */
function createRope(p1, p2, radius, material) {
  const start = new THREE.Vector3(...p1);
  const end = new THREE.Vector3(...p2);
  const diff = new THREE.Vector3().subVectors(end, start);
  const len = diff.length();
  const geom = new THREE.CylinderGeometry(radius, radius, len, 6, 1);
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.copy(start).addScaledVector(diff, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
  return mesh;
}

/**
 * Builds the complete historical three-masted sailing ship group and returns
 * handles for real-time sail/yard/lantern/flag animation.
 */
export function buildHistoricalShip() {
  const root = new THREE.Group();
  root.name = 'HistoricalFrigate';

  // Procedural textures
  const hullTex = createHullPlankTextures();
  const deckTex = createDeckPlankTextures();
  const sailTex = createSailTextures();
  const windowTex = createSternWindowTexture();
  const ensignTex = createEnsignTexture();

  // Shared materials
  const hullMat = new THREE.MeshStandardMaterial({
    map: hullTex.map,
    bumpMap: hullTex.bumpMap,
    bumpScale: 0.06,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.05,
    side: THREE.FrontSide,
  });

  const innerBulwarkMat = new THREE.MeshStandardMaterial({
    map: hullTex.map,
    bumpMap: hullTex.bumpMap,
    bumpScale: 0.04,
    color: new THREE.Color('#6b462a'),
    roughness: 0.82,
    side: THREE.DoubleSide,
  });

  const darkOakMat = new THREE.MeshStandardMaterial({
    map: hullTex.map,
    color: new THREE.Color('#3b2618'),
    roughness: 0.82,
    metalness: 0.05,
  });

  const trimGoldMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d6a84f'),
    roughness: 0.32,
    metalness: 0.78,
  });

  const deckMat = new THREE.MeshStandardMaterial({
    map: deckTex.map,
    bumpMap: deckTex.bumpMap,
    bumpScale: 0.04,
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const mastMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9c7045'),
    roughness: 0.75,
    metalness: 0.04,
  });

  const sparMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#402b1b'),
    roughness: 0.78,
  });

  const ropeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3c3022'),
    roughness: 0.95,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#272a2e'),
    roughness: 0.45,
    metalness: 0.75,
  });

  const sailMat = new THREE.MeshStandardMaterial({
    map: sailTex.map,
    bumpMap: sailTex.bumpMap,
    bumpScale: 0.025,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const windowMat = new THREE.MeshStandardMaterial({
    map: windowTex,
    emissiveMap: windowTex,
    emissive: new THREE.Color('#ffaa44'),
    emissiveIntensity: 0.2,
    roughness: 0.25,
    metalness: 0.15,
  });

  // 1. HULL & INNER BULWARKS
  const hullGroup = new THREE.Group();
  const hullMesh = new THREE.Mesh(createHullGeometry(), hullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  hullGroup.add(hullMesh);

  const innerBulwark = new THREE.Mesh(createInnerBulwarkGeometry(), innerBulwarkMat);
  innerBulwark.castShadow = true;
  innerBulwark.receiveShadow = true;
  hullGroup.add(innerBulwark);

  // Keel timber & stempost cutwater
  const keelBeam = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 28.0), darkOakMat);
  keelBeam.position.set(0, -3.72, -0.2);
  keelBeam.castShadow = true;
  hullGroup.add(keelBeam);

  // Curved bow cutwater & figurehead pedestal hugging stemZ(y)
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -3.2, 13.8),
    new THREE.Vector3(0, -1.2, 15.0),
    new THREE.Vector3(0, 0.8, 15.7),
    new THREE.Vector3(0, 2.4, 16.25),
    new THREE.Vector3(0, 3.25, 16.85),
  ]);
  const stemMesh = new THREE.Mesh(
    new THREE.TubeGeometry(stemCurve, 20, 0.22, 8, false),
    darkOakMat
  );
  stemMesh.castShadow = true;
  hullGroup.add(stemMesh);

  // Gilded figurehead crest at stemhead
  const figurehead = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 1), trimGoldMat);
  figurehead.scale.set(0.55, 1.35, 1.5);
  figurehead.position.set(0, 3.25, 17.0);
  figurehead.rotation.x = 0.45;
  hullGroup.add(figurehead);

  // Headrails flanking the beakhead
  for (const s of [-1, 1]) {
    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 1.4, 2.55, 13.7),
      new THREE.Vector3(s * 0.68, 2.95, 15.4),
      new THREE.Vector3(s * 0.16, 3.3, 16.75),
    ]);
    hullGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(railCurve, 12, 0.06, 6, false), trimGoldMat)
    );
  }

  // Stern Rudder
  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.3, 1.35), darkOakMat);
  rudder.position.set(0, -1.75, -14.75);
  rudder.castShadow = true;
  hullGroup.add(rudder);

  // 2. DECKS (Main waist, Forecastle, Quarterdeck, Poop deck)
  const mainDeck = new THREE.Mesh(
    createDeckGeometry(-14.6, 14.9, (z) => sheerY(z), 0.18),
    deckMat
  );
  mainDeck.receiveShadow = true;
  hullGroup.add(mainDeck);

  // Raised Forecastle deck (z = 8.8 to 15.2)
  const forecastleDeck = new THREE.Mesh(
    createDeckGeometry(8.8, 15.2, (z) => sheerY(z) + 1.12, 0.20),
    deckMat
  );
  forecastleDeck.castShadow = true;
  forecastleDeck.receiveShadow = true;
  hullGroup.add(forecastleDeck);

  // Forecastle aft bulkhead
  const fcBulkhead = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.25, 0.22), darkOakMat);
  fcBulkhead.position.set(0, sheerY(8.8) + 0.55, 8.85);
  fcBulkhead.castShadow = true;
  hullGroup.add(fcBulkhead);

  // Raised Quarterdeck (z = -14.8 to -4.2)
  const quarterDeck = new THREE.Mesh(
    createDeckGeometry(-14.8, -4.2, (z) => sheerY(z) + 1.08, 0.20),
    deckMat
  );
  quarterDeck.castShadow = true;
  quarterDeck.receiveShadow = true;
  hullGroup.add(quarterDeck);

  // Quarterdeck forward bulkhead + companionway stairs
  const qdBulkhead = new THREE.Mesh(new THREE.BoxGeometry(7.9, 1.15, 0.22), darkOakMat);
  qdBulkhead.position.set(0, sheerY(-4.2) + 0.55, -4.25);
  qdBulkhead.castShadow = true;
  hullGroup.add(qdBulkhead);

  // Raised Poop Deck (z = -15.1 to -10.2)
  const poopDeck = new THREE.Mesh(
    createDeckGeometry(-15.1, -10.2, (z) => sheerY(z) + 2.38, 0.20),
    deckMat
  );
  poopDeck.castShadow = true;
  poopDeck.receiveShadow = true;
  hullGroup.add(poopDeck);

  const poopBulkhead = new THREE.Mesh(new THREE.BoxGeometry(6.3, 1.32, 0.22), darkOakMat);
  poopBulkhead.position.set(0, sheerY(-10.2) + 1.72, -10.25);
  poopBulkhead.castShadow = true;
  hullGroup.add(poopBulkhead);

  // 3. ORNATE STERN TRANSOM & CABIN WINDOWS
  const sternPanel = new THREE.Mesh(new THREE.BoxGeometry(4.55, 2.25, 0.24), darkOakMat);
  sternPanel.position.set(0, 3.35, -14.98);
  sternPanel.rotation.x = -0.11;
  hullGroup.add(sternPanel);

  // Upper & lower glowing stern cabin windows
  const upperWindow = new THREE.Mesh(new THREE.PlaneGeometry(3.85, 0.86), windowMat);
  upperWindow.position.set(0, 3.85, -15.18);
  upperWindow.rotation.y = Math.PI;
  upperWindow.rotation.x = 0.11;
  hullGroup.add(upperWindow);

  const lowerWindow = new THREE.Mesh(new THREE.PlaneGeometry(4.15, 0.72), windowMat);
  lowerWindow.position.set(0, 2.55, -14.95);
  lowerWindow.rotation.y = Math.PI;
  lowerWindow.rotation.x = 0.11;
  hullGroup.add(lowerWindow);

  // Gold stern arch & side quarter galleries
  const taffrail = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.22, 0.3), trimGoldMat);
  taffrail.position.set(0, 4.65, -15.22);
  hullGroup.add(taffrail);

  for (const s of [-1, 1]) {
    const gallery = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.45, 2.2), darkOakMat);
    gallery.position.set(s * 2.55, 2.85, -13.95);
    hullGroup.add(gallery);

    const galWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.56), windowMat);
    galWindow.position.set(s * 2.85, 2.95, -13.95);
    galWindow.rotation.y = s * (Math.PI * 0.5);
    hullGroup.add(galWindow);
  }

  // 4. DECK FITTINGS (Cannons, Grating, Helm Wheel, Longboat, Capstan, Anchors, Lanterns)
  // Broadside cannons along waist & quarterdeck
  const cannonBarrelGeom = new THREE.CylinderGeometry(0.08, 0.13, 1.35, 10);
  const cannonCarriageGeom = new THREE.BoxGeometry(0.42, 0.28, 0.72);
  const cannonZList = [-2.5, -0.5, 1.5, 3.5, 5.5, 7.2];
  for (const cz of cannonZList) {
    const yDeck = sheerY(cz) + 0.35;
    const hb = hullHalfBeam(cz, yDeck + 0.2);
    for (const s of [-1, 1]) {
      const barrel = new THREE.Mesh(cannonBarrelGeom, ironMat);
      barrel.rotation.z = s * (Math.PI * 0.5);
      barrel.position.set(s * (hb - 0.15), yDeck + 0.12, cz);
      barrel.castShadow = true;
      hullGroup.add(barrel);

      const carriage = new THREE.Mesh(cannonCarriageGeom, darkOakMat);
      carriage.position.set(s * (hb - 0.65), yDeck - 0.08, cz);
      hullGroup.add(carriage);
    }
  }

  // Main cargo hatch grating (dry deck detail!)
  const hatchFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 3.4), darkOakMat);
  hatchFrame.position.set(0, sheerY(3.0) + 0.16, 3.0);
  hullGroup.add(hatchFrame);
  const hatchGrate = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.36, 3.0),
    new THREE.MeshStandardMaterial({ color: '#8f6942', roughness: 0.9 })
  );
  hatchGrate.position.set(0, sheerY(3.0) + 0.17, 3.0);
  hullGroup.add(hatchGrate);

  // Ship's Longboat cradled midships
  const longboatGroup = new THREE.Group();
  const boatHull = new THREE.Mesh(new THREE.SphereGeometry(0.82, 14, 10), deckMat);
  boatHull.scale.set(0.85, 0.55, 2.55);
  boatHull.position.set(0, 0.32, 0);
  longboatGroup.add(boatHull);
  longboatGroup.position.set(0, sheerY(3.0) + 0.45, 3.0);
  hullGroup.add(longboatGroup);

  // Capstan on waist deck
  const capstan = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.95, 10), darkOakMat);
  capstan.position.set(0, sheerY(-2.4) + 0.5, -2.4);
  capstan.castShadow = true;
  hullGroup.add(capstan);

  // Quarterdeck Helm Wheel & Binnacle
  const helmGroup = new THREE.Group();
  const helmY = sheerY(-9.4) + 1.18;
  helmGroup.position.set(0, helmY, -9.4);
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.92, 0.52), darkOakMat);
  pedestal.position.y = 0.46;
  helmGroup.add(pedestal);
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 8, 20), trimGoldMat);
  wheelRim.position.set(0, 0.95, 0.32);
  helmGroup.add(wheelRim);
  for (let sp = 0; sp < 8; sp++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.28, 6), mastMat);
    spoke.position.set(0, 0.95, 0.32);
    spoke.rotation.z = (sp * Math.PI) / 4;
    helmGroup.add(spoke);
  }
  hullGroup.add(helmGroup);

  // Bowsprit anchors at port/starboard catheads
  for (const s of [-1, 1]) {
    const anchorShank = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6), ironMat);
    anchorShank.position.set(s * 2.3, sheerY(12.2) + 0.65, 12.6);
    anchorShank.rotation.z = s * 0.25;
    hullGroup.add(anchorShank);

    const anchorStock = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.1), darkOakMat);
    anchorStock.position.set(s * 2.38, sheerY(12.2) + 1.25, 12.6);
    hullGroup.add(anchorStock);
  }

  // Ornate Stern Lanterns & Warm Point Lights (auto-brightened at night)
  const lanternLights = [];
  const lanternGlassMats = [];

  const createLantern = (x, y, z, intensityScale = 1.0) => {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.48, 6), trimGoldMat);
    cage.position.y = 0.24;
    group.add(cage);

    const glassMat = new THREE.MeshStandardMaterial({
      color: '#ffcf70',
      emissive: new THREE.Color('#ff9d2e'),
      emissiveIntensity: 0.4,
      roughness: 0.2,
    });
    lanternGlassMats.push(glassMat);

    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.36, 6), glassMat);
    glass.position.y = 0.24;
    group.add(glass);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 6), trimGoldMat);
    cap.position.y = 0.56;
    group.add(cap);

    const light = new THREE.PointLight('#ff9a36', 0.0, 24, 1.6);
    light.position.set(0, 0.24, 0);
    group.add(light);
    lanternLights.push({ light, baseIntensity: 18.0 * intensityScale });

    hullGroup.add(group);
  };

  createLantern(0, 5.15, -15.35, 1.3);
  createLantern(-1.45, 4.9, -15.2, 0.85);
  createLantern(1.45, 4.9, -15.2, 0.85);
  // Warm quarterdeck waist lantern
  createLantern(0, sheerY(-4.2) + 2.4, -4.3, 1.0);

  // External Chainwales (channels) for shrouds
  const mastConfigs = [
    { name: 'fore', z: 7.8, baseY: sheerY(7.8) + 0.9, height: 19.5, rake: -0.04, rBase: 0.34 },
    { name: 'main', z: -0.6, baseY: sheerY(-0.6), height: 23.8, rake: -0.055, rBase: 0.41 },
    { name: 'mizzen', z: -8.9, baseY: sheerY(-8.9) + 1.05, height: 17.5, rake: -0.075, rBase: 0.28 },
  ];

  const yardEntries = [];
  const sailEntries = [];
  const mastTops = {};

  // 5. MASTS, FIGHTING TOPS, YARDS, STANDING RIGGING & SAILS
  for (const cfg of mastConfigs) {
    const mastGroup = new THREE.Group();
    mastGroup.position.set(0, cfg.baseY, cfg.z);
    mastGroup.rotation.x = cfg.rake; // slight aft rake

    // Lower mast + topmast + topgallant mast
    const h1 = cfg.height * 0.48;
    const h2 = cfg.height * 0.31;
    const h3 = cfg.height * 0.21;

    const lowerMast = new THREE.Mesh(
      new THREE.CylinderGeometry(cfg.rBase * 0.78, cfg.rBase, h1, 12),
      mastMat
    );
    lowerMast.position.y = h1 * 0.5;
    lowerMast.castShadow = true;
    mastGroup.add(lowerMast);

    // Fighting top (crow's nest platform)
    const topPlatform = new THREE.Mesh(
      new THREE.BoxGeometry(cfg.rBase * 6.8, 0.2, cfg.rBase * 5.2),
      darkOakMat
    );
    topPlatform.position.y = h1;
    topPlatform.castShadow = true;
    mastGroup.add(topPlatform);

    const topMast = new THREE.Mesh(
      new THREE.CylinderGeometry(cfg.rBase * 0.52, cfg.rBase * 0.74, h2, 10),
      mastMat
    );
    topMast.position.set(0, h1 + h2 * 0.5 - 0.4, 0.22);
    topMast.castShadow = true;
    mastGroup.add(topMast);

    // Upper crosstrees
    const crossTree = new THREE.Mesh(
      new THREE.BoxGeometry(cfg.rBase * 4.2, 0.14, cfg.rBase * 2.4),
      darkOakMat
    );
    crossTree.position.set(0, h1 + h2 - 0.4, 0.22);
    mastGroup.add(crossTree);

    const topGallant = new THREE.Mesh(
      new THREE.CylinderGeometry(cfg.rBase * 0.22, cfg.rBase * 0.46, h3, 8),
      mastMat
    );
    topGallant.position.set(0, h1 + h2 + h3 * 0.5 - 0.6, 0.34);
    topGallant.castShadow = true;
    mastGroup.add(topGallant);

    // Masthead truck ball
    const truck = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), trimGoldMat);
    truck.position.set(0, h1 + h2 + h3 - 0.55, 0.34);
    mastGroup.add(truck);

    // Yards & Sails on this mast
    const yLevels =
      cfg.name === 'mizzen'
        ? [
            { y: h1 * 0.72, wTop: 7.4, wBot: 8.2, h: 4.5, zOff: 0.35, hasSail: true },
            { y: h1 + h2 * 0.72, wTop: 5.2, wBot: 6.1, h: 4.1, zOff: 0.45, hasSail: true },
          ]
        : [
            {
              y: h1 * 0.80,
              wTop: cfg.name === 'main' ? 11.4 : 9.8,
              wBot: cfg.name === 'main' ? 12.2 : 10.5,
              h: cfg.name === 'main' ? 6.4 : 5.6,
              zOff: 0.42,
              hasSail: true,
            },
            {
              y: h1 + h2 * 0.76,
              wTop: cfg.name === 'main' ? 8.6 : 7.3,
              wBot: cfg.name === 'main' ? 10.0 : 8.6,
              h: cfg.name === 'main' ? 5.6 : 4.8,
              zOff: 0.52,
              hasSail: true,
            },
            {
              y: h1 + h2 + h3 * 0.62,
              wTop: cfg.name === 'main' ? 5.6 : 4.8,
              wBot: cfg.name === 'main' ? 7.0 : 6.0,
              h: cfg.name === 'main' ? 4.0 : 3.4,
              zOff: 0.56,
              hasSail: true,
            },
          ];

    yLevels.forEach((yl, idx) => {
      const yardPivot = new THREE.Group();
      yardPivot.position.set(0, yl.y, yl.zOff);

      const yardLen = yl.wTop + 1.1;
      const yardGeom = new THREE.CylinderGeometry(0.11 - idx * 0.02, 0.11 - idx * 0.02, yardLen, 8);
      yardGeom.rotateZ(Math.PI * 0.5);
      const yardMesh = new THREE.Mesh(yardGeom, sparMat);
      yardMesh.castShadow = true;
      yardPivot.add(yardMesh);

      if (yl.hasSail) {
        const sail = createAnimatedSail(yl.wTop, yl.wBot, yl.h, sailMat, {
          phaseOffset: cfg.z * 0.3 + idx * 1.1,
        });
        sail.mesh.position.set(0, -0.08, 0.12);
        yardPivot.add(sail.mesh);
        sailEntries.push(sail);
      }

      mastGroup.add(yardPivot);
      yardEntries.push({ pivot: yardPivot, type: 'square' });
    });

    // Mizzen Spanker (aft gaff sail)
    if (cfg.name === 'mizzen') {
      const spankerPivot = new THREE.Group();
      spankerPivot.position.set(0, h1 * 0.35, -0.2);

      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 7.6, 8), sparMat);
      boom.rotation.x = Math.PI * 0.5;
      boom.position.set(0, 0, -3.8);
      spankerPivot.add(boom);

      const gaff = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.8, 8), sparMat);
      gaff.rotation.x = Math.PI * 0.38;
      gaff.position.set(0, 5.6, -2.5);
      spankerPivot.add(gaff);

      const spankerGeom = createAnimatedSail(4.6, 6.2, 4.7, sailMat, {
        segX: 14,
        segY: 12,
        phaseOffset: 2.2,
      });
      spankerGeom.mesh.rotation.y = Math.PI * 0.5;
      spankerGeom.mesh.position.set(0, 4.75, -3.35);
      spankerGeom.mesh.castShadow = false;
      spankerPivot.add(spankerGeom.mesh);
      sailEntries.push(spankerGeom);

      mastGroup.add(spankerPivot);
      yardEntries.push({ pivot: spankerPivot, type: 'spanker' });
    }

    hullGroup.add(mastGroup);

    // Record world-ish anchor points in ship-local coords for rigging stays
    mastTops[cfg.name] = {
      top1: [0, cfg.baseY + h1, cfg.z],
      top2: [0, cfg.baseY + h1 + h2 - 0.4, cfg.z],
      top3: [0, cfg.baseY + h1 + h2 + h3 - 0.6, cfg.z],
    };

    // Port & Starboard Shrouds + Ratlines
    const shroudCount = cfg.name === 'mizzen' ? 4 : 5;
    const chanY = sheerY(cfg.z) + 0.55;
    const chanX = hullHalfBeam(cfg.z, chanY) + 0.32;

    for (const s of [-1, 1]) {
      const channel = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 2.8), darkOakMat);
      channel.position.set(s * (chanX - 0.15), chanY, cfg.z - 0.4);
      hullGroup.add(channel);

      for (let i = 0; i < shroudCount; i++) {
        const sz = cfg.z + 0.7 - i * 0.58;
        hullGroup.add(
          createRope([s * chanX, chanY, sz], [s * 0.45, cfg.baseY + h1 - 0.2, cfg.z], 0.025, ropeMat)
        );
      }

      // Horizontal ratline rungs across the shroud fan
      const ratSteps = 14;
      for (let r = 1; r < ratSteps; r++) {
        const t = r / ratSteps;
        const ry = mix(chanY + 0.3, cfg.baseY + h1 - 0.6, t);
        const rx = s * mix(chanX, 0.45, t);
        const rzA = mix(cfg.z + 0.7, cfg.z, t);
        const rzB = mix(cfg.z + 0.7 - (shroudCount - 1) * 0.58, cfg.z, t);
        hullGroup.add(createRope([rx, ry, rzA], [rx, ry, rzB], 0.012, ropeMat));
      }
    }
  }

  // 6. BOWSPRIT, JIBBOOM & JIB SAILS
  const bowspritGroup = new THREE.Group();
  bowspritGroup.position.set(0, sheerY(14.8) + 0.85, 14.5);
  bowspritGroup.rotation.x = 1.18; // pointing forward and upward

  const bowspritSpar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 12.2, 10), mastMat);
  bowspritSpar.position.y = 5.6;
  bowspritSpar.castShadow = true;
  bowspritGroup.add(bowspritSpar);

  // Spritsail yard
  const spritYard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6.2, 8), sparMat);
  spritYard.rotation.z = Math.PI * 0.5;
  spritYard.position.set(0, 5.2, -0.2);
  bowspritGroup.add(spritYard);
  hullGroup.add(bowspritGroup);

  const bowspritTip = [0, sheerY(14.8) + 5.1, 25.0];
  const bowspritMid = [0, sheerY(14.8) + 3.4, 21.0];

  // Longitudinal Standing Rigging (Forestays, Bobstay, Backstays)
  hullGroup.add(createRope([0, 0.4, 16.4], bowspritMid, 0.04, ropeMat)); // Bobstay
  hullGroup.add(createRope(mastTops.fore.top1, [0, sheerY(14.8) + 1.4, 15.8], 0.035, ropeMat));
  hullGroup.add(createRope(mastTops.fore.top2, bowspritMid, 0.028, ropeMat));
  hullGroup.add(createRope(mastTops.fore.top3, bowspritTip, 0.022, ropeMat));
  hullGroup.add(createRope(mastTops.main.top1, [0, mastConfigs[0].baseY + 1.2, mastConfigs[0].z], 0.038, ropeMat));
  hullGroup.add(createRope(mastTops.main.top2, mastTops.fore.top1, 0.028, ropeMat));
  hullGroup.add(createRope(mastTops.main.top3, mastTops.fore.top2, 0.022, ropeMat));
  hullGroup.add(createRope(mastTops.mizzen.top1, [0, mastConfigs[1].baseY + 1.2, mastConfigs[1].z], 0.032, ropeMat));
  hullGroup.add(createRope(mastTops.mizzen.top2, mastTops.main.top1, 0.024, ropeMat));

  // Two Triangular Jib Sails on the Bowsprit stays
  const outerJib = createAnimatedSail(0.1, 7.6, 10.4, sailMat, {
    triangular: true,
    segX: 12,
    segY: 12,
    phaseOffset: 0.4,
  });
  outerJib.mesh.position.set(0, 14.5, 16.5);
  outerJib.mesh.rotation.y = Math.PI * 0.5;
  outerJib.mesh.rotation.z = -0.58;
  hullGroup.add(outerJib.mesh);
  sailEntries.push(outerJib);

  const innerJib = createAnimatedSail(0.1, 6.0, 8.2, sailMat, {
    triangular: true,
    segX: 12,
    segY: 12,
    phaseOffset: 1.5,
  });
  innerJib.mesh.position.set(0, 12.2, 13.8);
  innerJib.mesh.rotation.y = Math.PI * 0.5;
  innerJib.mesh.rotation.z = -0.62;
  hullGroup.add(innerJib.mesh);
  sailEntries.push(innerJib);

  // 7. ANIMATED STERN ENSIGN & MAINMAST PENNANT
  const ensignMat = new THREE.MeshStandardMaterial({
    map: ensignTex,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const ensignFlag = createAnimatedSail(3.2, 3.2, 1.9, ensignMat, {
    segX: 14,
    segY: 8,
    phaseOffset: 3.1,
  });
  // Rotate so left edge attaches to stern flagstaff
  const flagStaff = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.4, 6), sparMat);
  flagStaff.position.set(0, 6.2, -15.4);
  flagStaff.rotation.x = -0.25;
  hullGroup.add(flagStaff);

  ensignFlag.mesh.position.set(0, 8.2, -17.3);
  ensignFlag.mesh.rotation.y = Math.PI * 0.5;
  hullGroup.add(ensignFlag.mesh);

  const pennantMat = new THREE.MeshStandardMaterial({
    color: '#9c221d',
    roughness: 0.8,
    side: THREE.DoubleSide,
  });
  const pennant = createAnimatedSail(4.2, 0.4, 0.65, pennantMat, {
    segX: 14,
    segY: 4,
    phaseOffset: 4.5,
  });
  pennant.mesh.position.set(0, mastTops.main.top3[1] + 0.1, mastTops.main.top3[2] - 2.1);
  pennant.mesh.rotation.y = Math.PI * 0.5;
  hullGroup.add(pennant.mesh);

  root.add(hullGroup);

  /**
   * Animates sails (billowing & reefing/furling), braces yards to wind,
   * waves flags, and scales stern/deck lantern glow with darkness.
   */
  function updateShipRig({ time, windSpeed, windRelAngle, sailTrim, nightFactor }) {
    // Brace square yards smoothly toward apparent wind (clamped to realistic ±38 deg)
    const targetBrace = clamp(Math.sin(windRelAngle) * 0.52, -0.64, 0.64);
    for (const entry of yardEntries) {
      if (entry.type === 'square') {
        entry.pivot.rotation.y += (targetBrace - entry.pivot.rotation.y) * 0.06;
      } else if (entry.type === 'spanker') {
        entry.pivot.rotation.y += (targetBrace * 0.65 - entry.pivot.rotation.y) * 0.06;
      }
    }

    // Update sail vertex positions for billowing and sailTrim (0.08 furled -> 1.0 full sail)
    const activeDrop = mix(0.12, 1.0, sailTrim);
    const bellyStrength = (0.35 + 0.85 * Math.min(windSpeed / 16.0, 1.35)) * sailTrim;

    for (const sail of sailEntries) {
      const posAttr = sail.mesh.geometry.attributes.position;
      const arr = posAttr.array;
      const base = sail.basePositions;
      const nX = sail.segX + 1;
      const nY = sail.segY + 1;

      for (let iy = 0; iy < nY; iy++) {
        const v = iy / sail.segY;
        const vProfile = Math.sin(v * Math.PI);
        for (let ix = 0; ix < nX; ix++) {
          const u = ix / sail.segX;
          const idx = (iy * nX + ix) * 3;
          const uProfile = sail.triangular ? Math.sin(u * Math.PI * 0.85) : Math.sin(u * Math.PI);

          const bx = base[idx];
          const by = base[idx + 1] * activeDrop;
          const flutter =
            Math.sin(time * (2.6 + windSpeed * 0.14) + u * 5.0 + v * 3.0 + sail.phaseOffset) *
            0.09 *
            (0.3 + windSpeed * 0.05) *
            v;

          // Billow forward (+Z in local sail coords)
          const belly = (uProfile * vProfile * 1.45 * bellyStrength + flutter) * sail.height * 0.18;
          arr[idx] = bx;
          arr[idx + 1] = by;
          arr[idx + 2] = base[idx + 2] + belly;
        }
      }
      posAttr.needsUpdate = true;
      sail.mesh.geometry.computeVertexNormals();
    }

    // Ripple ensign & pennant in the breeze
    for (const flag of [ensignFlag, pennant]) {
      const posAttr = flag.mesh.geometry.attributes.position;
      const arr = posAttr.array;
      const base = flag.basePositions;
      const nX = flag.segX + 1;
      const nY = flag.segY + 1;
      for (let iy = 0; iy < nY; iy++) {
        for (let ix = 0; ix < nX; ix++) {
          const u = ix / flag.segX;
          const idx = (iy * nX + ix) * 3;
          const wave =
            Math.sin(time * (5.0 + windSpeed * 0.35) - u * 7.5 + flag.phaseOffset) *
            0.22 *
            u *
            (0.4 + windSpeed * 0.06);
          arr[idx] = base[idx];
          arr[idx + 1] = base[idx + 1] + Math.sin(time * 3.2 - u * 4.0) * 0.05 * u;
          arr[idx + 2] = base[idx + 2] + wave;
        }
      }
      posAttr.needsUpdate = true;
      flag.mesh.geometry.computeVertexNormals();
    }

    // Nighttime lantern glow & stern cabin windows
    const glow = smoothstep(0.15, 0.85, nightFactor);
    windowMat.emissiveIntensity = 0.15 + glow * 1.65;
    for (const gm of lanternGlassMats) {
      gm.emissiveIntensity = 0.25 + glow * 2.4;
    }
    for (const l of lanternLights) {
      l.light.intensity = l.baseIntensity * (0.04 + glow * 1.15);
    }
  }

  return {
    root,
    hullGroup,
    rudder,
    updateShipRig,
  };
}
