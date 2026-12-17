import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface HarvesterTruckRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  cutterReel: THREE.Group;
  frontLeftPivot: THREE.Group;
  frontRightPivot: THREE.Group;
  wheelMeshes: THREE.Mesh[];
  cutterHalfWidth: number;
  cutterForwardOffset: number;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  grad.addColorStop(0, 'rgba(32, 22, 10, 0.48)');
  grad.addColorStop(0.65, 'rgba(32, 22, 10, 0.22)');
  grad.addColorStop(1, 'rgba(32, 22, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHarvesterTruck(): HarvesterTruckRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Materials (varied roughness & metalness across adjacent parts)
  const redPaint = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.28,
    metalness: 0.14,
  });
  const darkRedMetal = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    roughness: 0.48,
    metalness: 0.3,
  });
  const creamTrim = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    roughness: 0.45,
    metalness: 0.05,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.08,
    metalness: 0.25,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.38,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.88,
  });
  const tyreMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.88,
    metalness: 0.04,
  });
  const yellowAccent = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.36,
    metalness: 0.12,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });

  // 1. Soft radial contact shadow decal flush with ground
  const shadowGeo = new THREE.PlaneGeometry(5.8, 6.2);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, 0.03, -0.2);
  root.add(contactShadow);

  // 2. Chassis frame & rear bumper (-Z is forward)
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 3.8), chassisMat);
  chassis.position.set(0, 0.56, 0.15);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // 3. Beveled Cartoon Cab + Hood silhouette (ExtrudeGeometry side profile)
  const cabShape = new THREE.Shape();
  // Profile in (Z_back_to_front, Y) -> rotated so it extrudes along X
  cabShape.moveTo(-1.75, 0.72);
  cabShape.lineTo(1.75, 0.72); // bottom bed to front nose
  cabShape.lineTo(1.75, 1.38); // front grille height
  cabShape.lineTo(1.05, 1.48); // hood slope
  cabShape.lineTo(0.72, 2.38); // angled windshield
  cabShape.lineTo(-0.35, 2.42); // cab roof
  cabShape.lineTo(-0.48, 1.52); // rear cab window drop
  cabShape.lineTo(-1.75, 1.46); // rear bed top
  cabShape.closePath();

  const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
    depth: 1.88,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 3,
  });
  // Center along extrusion Z, then rotate +90deg around Y so profile X maps to -Z (forward)
  cabGeo.translate(0, 0, -0.94);
  cabGeo.rotateY(Math.PI / 2);

  const cabMesh = new THREE.Mesh(cabGeo, redPaint);
  cabMesh.castShadow = true;
  cabMesh.receiveShadow = true;
  bodyGroup.add(cabMesh);

  // 4. Cream Roof Cap
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.14, 1.18), creamTrim);
  roofCap.position.set(0, 2.54, -0.2);
  roofCap.castShadow = true;
  bodyGroup.add(roofCap);

  // 5. Windshield & Side Windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.68, 0.12), glassMat);
  windshield.position.set(0, 1.94, -0.88);
  windshield.rotation.x = -0.34;
  bodyGroup.add(windshield);

  const sideWindows = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.56, 0.88), glassMat);
  sideWindows.position.set(0, 1.94, -0.18);
  bodyGroup.add(sideWindows);

  // 6. Rear Flatbed Deck & Chrome Exhaust Stack
  const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 1.16), darkRedMetal);
  rearDeck.position.set(0, 1.54, 1.14);
  rearDeck.castShadow = true;
  bodyGroup.add(rearDeck);

  const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.35, 10), chromeMat);
  exhaustPipe.position.set(-0.88, 2.02, 0.55);
  exhaustPipe.castShadow = true;
  bodyGroup.add(exhaustPipe);

  // 7. Front Chrome Grille & Twin Warm Headlights
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.42, 0.14), chromeMat);
  grille.position.set(0, 1.08, -1.86);
  bodyGroup.add(grille);

  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 12), headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(side * 0.78, 1.16, -1.86);
    bodyGroup.add(lamp);
  }

  // 8. Four Chunky Wheels (grounded so bottom of tyres sit at y = 0)
  const wheelMeshes: THREE.Mesh[] = [];
  const makeWheel = (radius: number, width: number) => {
    const wheelGroup = new THREE.Group();
    const tyreGeo = new THREE.CylinderGeometry(radius, radius, width, 18);
    tyreGeo.rotateZ(Math.PI / 2);
    const tyre = new THREE.Mesh(tyreGeo, tyreMat);
    tyre.castShadow = true;
    tyre.receiveShadow = true;
    wheelGroup.add(tyre);

    const hubGeo = new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, width + 0.04, 12);
    hubGeo.rotateZ(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, creamTrim);
    wheelGroup.add(hub);

    const capGeo = new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, width + 0.08, 10);
    capGeo.rotateZ(Math.PI / 2);
    const cap = new THREE.Mesh(capGeo, redPaint);
    wheelGroup.add(cap);

    wheelMeshes.push(tyre);
    return { wheelGroup, spinTarget: wheelGroup };
  };

  // Front wheels inside steering pivots
  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-1.14, 0.54, -1.16);
  const flWheel = makeWheel(0.54, 0.44);
  frontLeftPivot.add(flWheel.wheelGroup);
  root.add(frontLeftPivot);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(1.14, 0.54, -1.16);
  const frWheel = makeWheel(0.54, 0.44);
  frontRightPivot.add(frWheel.wheelGroup);
  root.add(frontRightPivot);

  // Rear big drive wheels
  const rlPivot = new THREE.Group();
  rlPivot.position.set(-1.18, 0.62, 1.18);
  const rlWheel = makeWheel(0.62, 0.54);
  rlPivot.add(rlWheel.wheelGroup);
  root.add(rlPivot);

  const rrPivot = new THREE.Group();
  rrPivot.position.set(1.18, 0.62, 1.18);
  const rrWheel = makeWheel(0.62, 0.54);
  rrPivot.add(rrWheel.wheelGroup);
  root.add(rrPivot);

  // Store the wheel groups for spinning around local X
  wheelMeshes.length = 0;
  wheelMeshes.push(
    flWheel.spinTarget as unknown as THREE.Mesh,
    frWheel.spinTarget as unknown as THREE.Mesh,
    rlWheel.spinTarget as unknown as THREE.Mesh,
    rrWheel.spinTarget as unknown as THREE.Mesh
  );

  // 9. Wide Spinning Front Cutter Header
  const cutterHalfWidth = 2.75;
  const cutterForwardOffset = 2.65;
  const cutterAssembly = new THREE.Group();
  cutterAssembly.position.set(0, 0.48, -cutterForwardOffset);
  bodyGroup.add(cutterAssembly);

  // Twin hydraulic support arms
  for (const side of [-0.72, 0.72]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 1.05), chassisMat);
    arm.position.set(side, 0.14, 0.56);
    arm.castShadow = true;
    cutterAssembly.add(arm);
  }

  // Cutter trough housing
  const trough = new THREE.Mesh(
    new THREE.BoxGeometry(cutterHalfWidth * 2, 0.42, 0.72),
    darkRedMetal
  );
  trough.position.set(0, 0.02, 0.16);
  trough.castShadow = true;
  trough.receiveShadow = true;
  cutterAssembly.add(trough);

  // Yellow pointed crop dividers at both outer tips
  const dividerGeo = new THREE.ConeGeometry(0.18, 0.88, 6);
  dividerGeo.rotateX(-Math.PI / 2);
  for (const side of [-1, 1]) {
    const divider = new THREE.Mesh(dividerGeo, yellowAccent);
    divider.position.set(side * (cutterHalfWidth + 0.05), -0.02, -0.26);
    divider.castShadow = true;
    cutterAssembly.add(divider);
  }

  // Spinning cylindrical cutter reel
  const cutterReel = new THREE.Group();
  cutterReel.position.set(0, 0.22, -0.22);
  cutterAssembly.add(cutterReel);

  const reelShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, cutterHalfWidth * 2 - 0.1, 10),
    chromeMat
  );
  reelShaft.rotation.z = Math.PI / 2;
  cutterReel.add(reelShaft);

  // End reel spider discs
  for (const side of [-1, 0, 1]) {
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12),
      yellowAccent
    );
    ring.rotation.z = Math.PI / 2;
    ring.position.x = side * (cutterHalfWidth - 0.24);
    cutterReel.add(ring);
  }

  // 6 horizontal paddle bars around the spinning reel
  const barCount = 6;
  const barRadius = 0.4;
  for (let b = 0; b < barCount; b++) {
    const ang = (b / barCount) * Math.PI * 2;
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(cutterHalfWidth * 2 - 0.22, 0.07, 0.07),
      creamTrim
    );
    bar.position.set(0, Math.sin(ang) * barRadius, Math.cos(ang) * barRadius);
    bar.castShadow = true;
    cutterReel.add(bar);
  }

  return {
    root,
    bodyGroup,
    cutterReel,
    frontLeftPivot,
    frontRightPivot,
    wheelMeshes,
    cutterHalfWidth,
    cutterForwardOffset,
  };
}

function addVertexColor(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  const count = nonIndexed.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(hex);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return nonIndexed;
}

export function createCornStalkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Green stalk stem (bottom-center at y = 0)
  const stem = new THREE.CylinderGeometry(0.06, 0.1, 2.05, 5, 1);
  stem.translate(0, 1.025, 0);
  parts.push(addVertexColor(stem, 0x4d9e2a));

  // 2. Three broad angled corn leaves at staggered heights
  for (let l = 0; l < 3; l++) {
    const leaf = new THREE.BoxGeometry(0.09, 0.025, 0.62);
    leaf.translate(0, 0, 0.28);
    leaf.rotateX(-0.42);
    leaf.rotateY((l * Math.PI * 2) / 3 + 0.35);
    leaf.translate(0, 0.72 + l * 0.32, 0);
    parts.push(addVertexColor(leaf, l % 2 === 0 ? 0x62b838 : 0x448f24));
  }

  // 3. Plump golden corn cob upper body
  const cob = new THREE.CylinderGeometry(0.14, 0.17, 0.76, 6, 1);
  cob.translate(0, 1.85, 0);
  parts.push(addVertexColor(cob, 0xfbbf24));

  // 4. Sunlit bright gold tassel / cob tip
  const tip = new THREE.ConeGeometry(0.14, 0.42, 6);
  tip.translate(0, 2.44, 0);
  parts.push(addVertexColor(tip, 0xfef08a));

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  merged.computeBoundingSphere();
  return merged;
}

export function createMeadowBackdrop(scene: THREE.Scene): {
  clouds: THREE.Group[];
  dispose: () => void;
} {
  // Gradient Sky Dome
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 16;
  skyCanvas.height = 256;
  const sctx = skyCanvas.getContext('2d')!;
  const grad = sctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#2998F2');
  grad.addColorStop(0.48, '#74C7FC');
  grad.addColorStop(0.75, '#BAE6FD');
  grad.addColorStop(1, '#E0F2FE');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 16, 256);

  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyGeo = new THREE.SphereGeometry(360, 24, 16);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    fog: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  // Extended lush green meadow floor surrounding the field
  const meadowGeo = new THREE.PlaneGeometry(720, 720);
  meadowGeo.rotateX(-Math.PI / 2);
  const meadowMat = new THREE.MeshStandardMaterial({
    color: 0x6ba83e,
    roughness: 0.94,
    metalness: 0,
  });
  const meadow = new THREE.Mesh(meadowGeo, meadowMat);
  meadow.position.y = -0.04;
  meadow.receiveShadow = true;
  scene.add(meadow);

  // Distant sculpted rolling cartoon hills around the horizon
  const hillGeo = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const hillColors = [0x60a138, 0x72b644, 0x569432, 0x80c252];
  const hillMats = hillColors.map(
    (col) =>
      new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.92,
        metalness: 0,
      })
  );
  const hillsGroup = new THREE.Group();
  const hillCount = 22;
  for (let i = 0; i < hillCount; i++) {
    const ang = (i / hillCount) * Math.PI * 2;
    const dist = 165 + (i % 3) * 26;
    const hill = new THREE.Mesh(hillGeo, hillMats[i % hillMats.length]);
    hill.position.set(Math.cos(ang) * dist, -1.5, Math.sin(ang) * dist);
    hill.scale.set(42 + (i % 4) * 14, 15 + (i % 5) * 4.5, 36 + (i % 3) * 12);
    hill.rotation.y = ang;
    hillsGroup.add(hill);
  }
  scene.add(hillsGroup);

  // Fluffy drifting cartoon clouds
  const cloudGeo = new THREE.SphereGeometry(1, 12, 10);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0,
    emissive: 0xe0f2fe,
    emissiveIntensity: 0.15,
  });
  const clouds: THREE.Group[] = [];
  for (let c = 0; c < 14; c++) {
    const cloud = new THREE.Group();
    const ang = (c / 14) * Math.PI * 2;
    const dist = 95 + (c % 4) * 35;
    cloud.position.set(Math.cos(ang) * dist, 42 + (c % 3) * 9, Math.sin(ang) * dist);
    const puffs = [
      { x: 0, y: 0, z: 0, sx: 8, sy: 4.5, sz: 5.5 },
      { x: -5.5, y: -0.8, z: 1.2, sx: 5.5, sy: 3.5, sz: 4.2 },
      { x: 5.8, y: -0.6, z: -0.8, sx: 6, sy: 3.8, sz: 4.4 },
      { x: 1.2, y: 1.8, z: 0.6, sx: 5.2, sy: 3.6, sz: 4.0 },
    ];
    for (const pf of puffs) {
      const puff = new THREE.Mesh(cloudGeo, cloudMat);
      puff.position.set(pf.x, pf.y, pf.z);
      puff.scale.set(pf.sx, pf.sy, pf.sz);
      cloud.add(puff);
    }
    cloud.rotation.y = Math.random() * Math.PI;
    scene.add(cloud);
    clouds.push(cloud);
  }

  return {
    clouds,
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
      skyTex.dispose();
      meadowGeo.dispose();
      meadowMat.dispose();
      hillGeo.dispose();
      hillMats.forEach((m) => m.dispose());
      cloudGeo.dispose();
      cloudMat.dispose();
    },
  };
}
