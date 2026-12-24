// Pearl Diver 3D v2 - Smooth Detailed Graphics + Mobile Touch Controls

const WORLD_RADIUS = 115;
const SURFACE_Y = 0;
const BASE_SEABED_Y = -28;

let scene, camera, renderer, clock, waterSurface;
let worldGroup, pearls = [], octopuses = [], jellyfishes = [], sharks = [], plants = [];
let playerYaw = 0, playerPitch = -0.15;
let keys = {};
let isPlaying = false;
let isPaused = false;
let pointerLocked = false;
let isTouchDevice = false;

// Touch state
const joystick = { active: false, id: null, x: 0, y: 0, originX: 0, originY: 0, maxDist: 42 };
const lookTouch = { active: false, id: null, lastX: 0, lastY: 0 };
const touchButtons = { up: false, down: false, sprint: false };

// Game State
let level = 1;
let pearlsCollected = 0;
let totalPearlsCollected = 0;
let pearlsNeeded = 6;
let air = 100;
let health = 100;
let damageCooldown = 0;
let bannerTimer = 0;

// DOM elements
const levelEl = document.getElementById('level-val');
const pearlsEl = document.getElementById('pearls-val');
const depthEl = document.getElementById('depth-val');
const healthEl = document.getElementById('health-val');
const airBarFill = document.getElementById('air-bar-fill');
const statusBanner = document.getElementById('status-banner');
const overlay = document.getElementById('overlay');
const gameOverOverlay = document.getElementById('game-over-overlay');
const endTitle = document.getElementById('end-title');
const endMessage = document.getElementById('end-message');
const endLevel = document.getElementById('end-level');
const endPearls = document.getElementById('end-pearls');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');
const touchControls = document.getElementById('touch-controls');
const joystickZone = document.getElementById('joystick-zone');
const joystickThumb = document.getElementById('joystick-thumb');
const touchLookZone = document.getElementById('touch-look-zone');
const btnUp = document.getElementById('btn-up');
const btnDown = document.getElementById('btn-down');
const btnSprint = document.getElementById('btn-sprint');

function seabedHeight(x, z) {
  return (
    BASE_SEABED_Y +
    Math.sin(x * 0.05) * 2.8 +
    Math.cos(z * 0.048) * 2.6 +
    Math.sin((x + z) * 0.022) * 2.0 +
    Math.cos(x * 0.12 - z * 0.1) * 0.55
  );
}

// Procedural Canvas Textures for smooth organic surfaces
function createSandTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8ae7e';
  ctx.fillRect(0, 0, 512, 512);

  // Soft sand ripples
  for (let y = 0; y < 512; y += 16) {
    const grad = ctx.createLinearGradient(0, y, 0, y + 16);
    grad.addColorStop(0, 'rgba(255,244,214,0.14)');
    grad.addColorStop(0.5, 'rgba(130,104,68,0.12)');
    grad.addColorStop(1, 'rgba(255,244,214,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 512, 16);
  }
  // Fine sand grain
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,250,235,0.18)' : 'rgba(92,72,44,0.18)';
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

function createWaterCausticsTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#29b6f6';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 60; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 10 + Math.random() * 34;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(220,252,255,0.35)');
    g.addColorStop(1, 'rgba(220,252,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  return tex;
}

function showBanner(text, duration = 2.4) {
  statusBanner.textContent = text;
  statusBanner.classList.add('show');
  bannerTimer = duration;
}

function init() {
  isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x044061);
  scene.fog = new THREE.FogExp2(0x044061, 0.015);

  camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 280);
  camera.position.set(0, -1.2, 0);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  document.body.appendChild(renderer.domElement);

  clock = new THREE.Clock();

  // Rich underwater lighting
  const hemiLight = new THREE.HemisphereLight(0xa3f7ff, 0x0c2d40, 1.05);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xd9fbff, 1.15);
  sunLight.position.set(30, 70, 20);
  scene.add(sunLight);

  const fillLight = new THREE.DirectionalLight(0x2892b8, 0.45);
  fillLight.position.set(-40, -10, -30);
  scene.add(fillLight);

  // Smooth animated water surface
  const surfaceGeo = new THREE.PlaneGeometry(WORLD_RADIUS * 2.6, WORLD_RADIUS * 2.6, 48, 48);
  const surfaceMat = new THREE.MeshStandardMaterial({
    color: 0x45e3ff,
    map: createWaterCausticsTexture(),
    transparent: true,
    opacity: 0.42,
    roughness: 0.15,
    metalness: 0.1,
    side: THREE.DoubleSide
  });
  waterSurface = new THREE.Mesh(surfaceGeo, surfaceMat);
  waterSurface.rotation.x = Math.PI / 2;
  waterSurface.position.y = SURFACE_Y;
  scene.add(waterSurface);

  // High-resolution smooth seabed
  const groundGeo = new THREE.PlaneGeometry(WORLD_RADIUS * 2.4, WORLD_RADIUS * 2.4, 96, 96);
  const posAttr = groundGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    posAttr.setZ(i, seabedHeight(x, -y));
  }
  groundGeo.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({
    map: createSandTexture(),
    roughness: 0.92,
    metalness: 0.04
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // Soft god-ray light shafts from surface
  const rayMat = new THREE.MeshBasicMaterial({
    color: 0xaef6ff,
    transparent: true,
    opacity: 0.06,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  for (let i = 0; i < 12; i++) {
    const ray = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 6.5, 34, 16, 1, true), rayMat);
    const a = (i / 12) * Math.PI * 2;
    const d = 14 + (i % 3) * 20;
    ray.position.set(Math.cos(a) * d, -15, Math.sin(a) * d);
    ray.rotation.z = (Math.random() - 0.5) * 0.18;
    scene.add(ray);
  }

  // Soft glowing plankton / micro-bubbles
  const bubbleGeo = new THREE.BufferGeometry();
  const bubbleCount = 800;
  const bubblePositions = new Float32Array(bubbleCount * 3);
  for (let i = 0; i < bubbleCount; i++) {
    bubblePositions[i * 3] = (Math.random() - 0.5) * WORLD_RADIUS * 2;
    bubblePositions[i * 3 + 1] = -Math.random() * 34;
    bubblePositions[i * 3 + 2] = (Math.random() - 0.5) * WORLD_RADIUS * 2;
  }
  bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePositions, 3));
  const bubbleMat = new THREE.PointsMaterial({
    color: 0xc2fbff,
    size: 0.22,
    transparent: true,
    opacity: 0.55
  });
  scene.add(new THREE.Points(bubbleGeo, bubbleMat));

  worldGroup = new THREE.Group();
  scene.add(worldGroup);

  setupEvents();
  setupTouchControls();
  animate();
}

function clearWorldGroup() {
  while (worldGroup.children.length > 0) {
    worldGroup.remove(worldGroup.children[0]);
  }
  pearls = [];
  octopuses = [];
  jellyfishes = [];
  sharks = [];
  plants = [];
}

function randomPosInWorld(minRadius = 12, maxRadius = WORLD_RADIUS - 14) {
  const angle = Math.random() * Math.PI * 2;
  const dist = minRadius + Math.random() * (maxRadius - minRadius);
  return { x: Math.cos(angle) * dist, z: Math.sin(angle) * dist };
}

function createEnvironment() {
  // Smooth organic boulders (subdivided & gently displaced)
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x5c6f78, roughness: 0.85, metalness: 0.05 });
  for (let i = 0; i < 46; i++) {
    const { x, z } = randomPosInWorld(5, WORLD_RADIUS - 8);
    const radius = 1.2 + Math.random() * 2.8;
    const geo = new THREE.SphereGeometry(radius, 20, 16);
    const p = geo.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const vx = p.getX(v), vy = p.getY(v), vz = p.getZ(v);
      const n = 1 + Math.sin(vx * 1.7 + i) * 0.14 + Math.cos(vz * 1.5 - vy * 1.3) * 0.12;
      p.setXYZ(v, vx * n, vy * n * 0.72, vz * n);
    }
    geo.computeVertexNormals();
    const rock = new THREE.Mesh(geo, rockMat);
    rock.position.set(x, seabedHeight(x, z) + radius * 0.35, z);
    rock.rotation.y = Math.random() * Math.PI * 2;
    worldGroup.add(rock);
  }

  // Smooth curved coral reefs
  const coralColors = [0xff6b6b, 0xff9f1c, 0xc77dff, 0xff4d94, 0x06d6a0, 0x4cc9f0];
  for (let i = 0; i < 52; i++) {
    const { x, z } = randomPosInWorld(7, WORLD_RADIUS - 10);
    const baseY = seabedHeight(x, z);
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: coralColors[i % coralColors.length],
      roughness: 0.52,
      metalness: 0.08
    });
    const branches = 3 + Math.floor(Math.random() * 4);
    for (let b = 0; b < branches; b++) {
      const h = 1.5 + Math.random() * 2.6;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3((Math.random() - 0.5) * 0.8, h * 0.5, (Math.random() - 0.5) * 0.8),
        new THREE.Vector3((Math.random() - 0.5) * 1.3, h, (Math.random() - 0.5) * 1.3)
      ]);
      const tubeGeo = new THREE.TubeGeometry(curve, 12, 0.14 + Math.random() * 0.12, 10, false);
      const branch = new THREE.Mesh(tubeGeo, mat);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), mat);
      tip.position.copy(curve.getPoint(1));
      group.add(branch, tip);
    }
    group.position.set(x, baseY, z);
    worldGroup.add(group);
  }

  // Smooth curved kelp / sea plants
  const plantMat = new THREE.MeshStandardMaterial({
    color: 0x1ea36d,
    roughness: 0.65,
    side: THREE.DoubleSide
  });
  for (let i = 0; i < 65; i++) {
    const { x, z } = randomPosInWorld(6, WORLD_RADIUS - 9);
    const baseY = seabedHeight(x, z);
    const group = new THREE.Group();
    const strands = 2 + Math.floor(Math.random() * 3);
    for (let s = 0; s < strands; s++) {
      const h = 2.8 + Math.random() * 5.2;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5),
        new THREE.Vector3((Math.random() - 0.5) * 1.0, h * 0.35, (Math.random() - 0.5) * 1.0),
        new THREE.Vector3((Math.random() - 0.5) * 1.1, h * 0.7, (Math.random() - 0.5) * 1.1),
        new THREE.Vector3((Math.random() - 0.5) * 0.8, h, (Math.random() - 0.5) * 0.8)
      ]);
      const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.09, 8, false), plantMat);
      group.add(stem);
    }
    group.position.set(x, baseY, z);
    group.userData = { phase: Math.random() * Math.PI * 2 };
    plants.push(group);
    worldGroup.add(group);
  }
}

function createPearl(x, z) {
  const baseY = seabedHeight(x, z);
  const group = new THREE.Group();

  // Smooth scalloped giant clam shells
  const shellMat = new THREE.MeshStandardMaterial({ color: 0x3b5266, roughness: 0.55, metalness: 0.15 });
  const bottomShell = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 28, 16, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
    shellMat
  );
  bottomShell.scale.set(1.15, 0.55, 1.0);
  bottomShell.position.y = 0.55;
  group.add(bottomShell);

  const topShell = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
    shellMat
  );
  topShell.scale.set(1.15, 0.55, 1.0);
  topShell.position.set(0, 0.7, -0.45);
  topShell.rotation.x = -0.95;
  group.add(topShell);

  // Iridescent glowing pearl
  const pearlMat = new THREE.MeshStandardMaterial({
    color: 0xfffaf0,
    emissive: 0x7ef9ff,
    emissiveIntensity: 0.85,
    roughness: 0.08,
    metalness: 0.45
  });
  const pearlMesh = new THREE.Mesh(new THREE.SphereGeometry(0.48, 32, 24), pearlMat);
  pearlMesh.position.y = 0.88;
  group.add(pearlMesh);

  // Soft vertical light beacon
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0x7df9ff,
    transparent: true,
    opacity: 0.14,
    depthWrite: false
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.52, 24, 16, 1, true), beaconMat);
  beacon.position.y = 12.2;
  group.add(beacon);

  group.position.set(x, baseY, z);
  group.userData = { collected: false, pearlMesh, phase: Math.random() * Math.PI * 2 };
  pearls.push(group);
  worldGroup.add(group);
}

function createOctopus(x, z, speed) {
  const baseY = seabedHeight(x, z);
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x9b2fd9, roughness: 0.35, metalness: 0.08 });

  // Smooth bulbous mantle
  const head = new THREE.Mesh(new THREE.SphereGeometry(1.05, 28, 24), mat);
  head.scale.set(1.0, 1.28, 1.08);
  head.position.y = 1.45;
  group.add(head);

  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfff3b0, roughness: 0.2 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
  [-0.38, 0.38].forEach(ex => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), eyeWhiteMat);
    eye.position.set(ex, 1.48, 0.92);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), pupilMat);
    pupil.position.set(ex, 1.48, 1.06);
    group.add(eye, pupil);
  });

  // Curved organic tentacles
  const tentacles = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dx * 0.5, 0.85, dz * 0.5),
      new THREE.Vector3(dx * 1.15, 0.45, dz * 1.15),
      new THREE.Vector3(dx * 1.75, 0.15, dz * 1.75),
      new THREE.Vector3(dx * 2.15, 0.42, dz * 2.15)
    ]);
    const tent = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.18, 10, false), mat);
    tentacles.push(tent);
    group.add(tent);
  }

  group.position.set(x, baseY + 0.2, z);
  group.userData = {
    homeX: x,
    homeZ: z,
    angle: Math.random() * Math.PI * 2,
    speed,
    patrolRadius: 6 + Math.random() * 7,
    tentacles
  };
  octopuses.push(group);
  worldGroup.add(group);
}

function createJellyfish(x, y, z, speed) {
  const group = new THREE.Group();
  const bellMat = new THREE.MeshStandardMaterial({
    color: 0xff6ec7,
    emissive: 0xff2f9e,
    emissiveIntensity: 0.48,
    roughness: 0.2,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide
  });

  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.62),
    bellMat
  );
  group.add(bell);

  // Flowing curved tentacles
  const tentMat = new THREE.MeshBasicMaterial({ color: 0xffb8e6, transparent: true, opacity: 0.65 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ox = Math.cos(a) * 0.52, oz = Math.sin(a) * 0.52;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0.0, oz),
      new THREE.Vector3(ox * 1.15, -1.0, oz * 1.15),
      new THREE.Vector3(ox * 0.75, -2.0, oz * 0.75),
      new THREE.Vector3(ox * 1.1, -2.9, oz * 1.1)
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.035, 8, false), tentMat));
  }

  group.position.set(x, y, z);
  group.userData = {
    baseY: y,
    phase: Math.random() * Math.PI * 2,
    speed,
    driftAngle: Math.random() * Math.PI * 2,
    bell
  };
  jellyfishes.push(group);
  worldGroup.add(group);
}

function createShark(x, y, z, speed) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x465a6b, roughness: 0.35, metalness: 0.12 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xd9e4ec, roughness: 0.45 });

  // Smooth streamlined fuselage using LatheGeometry
  const points = [
    new THREE.Vector2(0.02, -3.1),
    new THREE.Vector2(0.28, -2.5),
    new THREE.Vector2(0.55, -1.6),
    new THREE.Vector2(0.82, -0.5),
    new THREE.Vector2(0.9, 0.6),
    new THREE.Vector2(0.72, 1.6),
    new THREE.Vector2(0.38, 2.35),
    new THREE.Vector2(0.02, 2.7)
  ];
  const bodyGeo = new THREE.LatheGeometry(points, 28);
  bodyGeo.rotateX(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.scale.set(0.88, 0.96, 1.0);
  group.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.72, 20, 16), bellyMat);
  belly.scale.set(0.82, 0.48, 2.5);
  belly.position.set(0, -0.36, 0.4);
  group.add(belly);

  // Curved dorsal fin
  const dorsalShape = new THREE.Shape();
  dorsalShape.moveTo(0, 0);
  dorsalShape.quadraticCurveTo(0.2, 1.1, -0.55, 1.35);
  dorsalShape.quadraticCurveTo(-0.35, 0.55, -0.95, 0);
  dorsalShape.closePath();
  const dorsalGeo = new THREE.ExtrudeGeometry(dorsalShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 4 });
  dorsalGeo.center();
  dorsalGeo.rotateY(Math.PI / 2);
  const dorsal = new THREE.Mesh(dorsalGeo, bodyMat);
  dorsal.position.set(0, 0.98, 0.25);
  group.add(dorsal);

  // Tail fin
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0);
  tailShape.quadraticCurveTo(-0.6, 1.2, -1.0, 1.45);
  tailShape.quadraticCurveTo(-0.45, 0.3, -0.3, 0);
  tailShape.quadraticCurveTo(-0.45, -0.3, -0.85, -1.1);
  tailShape.quadraticCurveTo(-0.45, -0.75, 0, 0);
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 });
  tailGeo.center();
  tailGeo.rotateY(Math.PI / 2);
  const tail = new THREE.Mesh(tailGeo, bodyMat);
  tail.position.set(0, 0.1, -3.15);
  group.add(tail);

  // Pectoral fins
  const pecShape = new THREE.Shape();
  pecShape.moveTo(0, 0);
  pecShape.quadraticCurveTo(1.1, -0.25, 1.85, -0.85);
  pecShape.quadraticCurveTo(1.0, -0.75, 0, -0.35);
  pecShape.closePath();
  const pecGeo = new THREE.ExtrudeGeometry(pecShape, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 });
  pecGeo.rotateX(Math.PI / 2);
  const finR = new THREE.Mesh(pecGeo, bodyMat);
  finR.position.set(0.55, -0.2, 0.8);
  const finL = finR.clone();
  finL.scale.x = -1;
  finL.position.x = -0.55;
  group.add(finL, finR);

  group.position.set(x, y, z);
  group.userData = {
    orbitRadius: 24 + Math.random() * 46,
    angle: Math.random() * Math.PI * 2,
    speed,
    baseY: y,
    tail
  };
  sharks.push(group);
  worldGroup.add(group);
}

function buildLevel(lvl) {
  clearWorldGroup();
  createEnvironment();

  pearlsCollected = 0;
  pearlsNeeded = 4 + lvl * 2;
  air = 100;
  health = Math.min(100, health + 25);

  camera.position.set(0, -1.2, 0);
  playerYaw = 0;
  playerPitch = -0.15;

  for (let i = 0; i < pearlsNeeded; i++) {
    const { x, z } = randomPosInWorld(14, WORLD_RADIUS - 16);
    createPearl(x, z);
  }
  for (let i = 0; i < 2 + lvl * 2; i++) {
    const { x, z } = randomPosInWorld(16, WORLD_RADIUS - 16);
    createOctopus(x, z, 0.55 + lvl * 0.15);
  }
  for (let i = 0; i < 5 + lvl * 3; i++) {
    const { x, z } = randomPosInWorld(12, WORLD_RADIUS - 14);
    createJellyfish(x, -5 - Math.random() * 17, z, 0.6 + lvl * 0.15);
  }
  for (let i = 0; i < 1 + lvl; i++) {
    const { x, z } = randomPosInWorld(22, WORLD_RADIUS - 18);
    createShark(x, -6 - Math.random() * 15, z, 0.22 + lvl * 0.06);
  }

  updateHUD();
  showBanner(`Level ${lvl} — Collect ${pearlsNeeded} pearls!`);
}

function updateHUD() {
  levelEl.textContent = level;
  pearlsEl.textContent = `${pearlsCollected} / ${pearlsNeeded}`;
  depthEl.textContent = `${Math.max(0, Math.round(-camera.position.y))}m`;
  healthEl.textContent = Math.max(0, Math.round(health));

  airBarFill.style.width = `${Math.max(0, Math.min(100, air))}%`;
  airBarFill.style.background =
    air < 25
      ? 'linear-gradient(90deg, #ff4d4d, #ff9e00)'
      : 'linear-gradient(90deg, #00e5ff, #36f1a2)';
}

function triggerGameOver(title, message) {
  isPlaying = false;
  document.exitPointerLock?.();
  touchControls.classList.add('hidden');
  endTitle.textContent = title;
  endMessage.textContent = message;
  endLevel.textContent = level;
  endPearls.textContent = totalPearlsCollected;
  gameOverOverlay.classList.remove('hidden');
}

function damagePlayer(amount, sourceName) {
  if (damageCooldown > 0) return;
  health -= amount;
  damageCooldown = 1.1;
  showBanner(`Hit by ${sourceName}! -${amount} Health`, 1.8);
  if (health <= 0) {
    health = 0;
    updateHUD();
    triggerGameOver('Dive Failed', `You were overwhelmed by a ${sourceName}.`);
  }
}

function updatePlayer(dt) {
  const sprinting = keys['KeyE'] || touchButtons.sprint;
  const speed = (sprinting ? 18 : 11) * dt;

  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

  // Keyboard movement
  if (keys['KeyW']) camera.position.addScaledVector(forward, speed);
  if (keys['KeyS']) camera.position.addScaledVector(forward, -speed);
  if (keys['KeyD']) camera.position.addScaledVector(right, speed);
  if (keys['KeyA']) camera.position.addScaledVector(right, -speed);

  // Virtual joystick movement
  if (joystick.active) {
    camera.position.addScaledVector(forward, -joystick.y * speed);
    camera.position.addScaledVector(right, joystick.x * speed);
  }

  // Up / Down
  if (keys['Space'] || touchButtons.up) camera.position.y += speed * 0.9;
  if (keys['ShiftLeft'] || keys['ShiftRight'] || touchButtons.down) camera.position.y -= speed * 0.9;

  // World boundary
  const distFromCenter = Math.hypot(camera.position.x, camera.position.z);
  if (distFromCenter > WORLD_RADIUS - 2) {
    const scale = (WORLD_RADIUS - 2) / distFromCenter;
    camera.position.x *= scale;
    camera.position.z *= scale;
  }

  if (camera.position.y > SURFACE_Y - 0.35) camera.position.y = SURFACE_Y - 0.35;
  const minY = seabedHeight(camera.position.x, camera.position.z) + 1.4;
  if (camera.position.y < minY) camera.position.y = minY;

  // Oxygen
  if (camera.position.y >= -1.6) {
    air = Math.min(100, air + dt * 36);
  } else {
    const drainRate = (sprinting ? 5.6 : 3.4) + (level - 1) * 0.45;
    air -= drainRate * dt;
    if (air <= 0) {
      air = 0;
      updateHUD();
      triggerGameOver('Out of Air', 'You ran out of oxygen before reaching the surface.');
    }
  }

  // Smooth depth color transition
  const depthFactor = Math.min(1, Math.max(0, -camera.position.y / 30));
  scene.fog.density = 0.013 + depthFactor * 0.012;
  const r = Math.round(6 * (1 - depthFactor) + 2 * depthFactor);
  const g = Math.round(86 * (1 - depthFactor) + 34 * depthFactor);
  const b = Math.round(122 * (1 - depthFactor) + 56 * depthFactor);
  const col = (r << 16) | (g << 8) | b;
  scene.background.setHex(col);
  scene.fog.color.setHex(col);

  camera.rotation.order = 'YXZ';
  camera.rotation.y = playerYaw;
  camera.rotation.x = playerPitch;
}

function updateEntities(dt, elapsed) {
  // Gently animate water surface texture
  if (waterSurface.material.map) {
    waterSurface.material.map.offset.x = (elapsed * 0.025) % 1;
    waterSurface.material.map.offset.y = (elapsed * 0.018) % 1;
  }

  for (const p of plants) {
    p.rotation.z = Math.sin(elapsed * 1.4 + p.userData.phase) * 0.07;
  }

  for (const pearl of pearls) {
    if (pearl.userData.collected) continue;
    pearl.userData.pearlMesh.position.y = 0.88 + Math.sin(elapsed * 2.5 + pearl.userData.phase) * 0.14;
    if (camera.position.distanceTo(pearl.position) < 2.9) {
      pearl.userData.collected = true;
      pearl.visible = false;
      pearlsCollected++;
      totalPearlsCollected++;
      showBanner(`Pearl collected! (${pearlsCollected}/${pearlsNeeded})`, 1.6);
      if (pearlsCollected >= pearlsNeeded) {
        level++;
        buildLevel(level);
        return;
      }
    }
  }

  for (const oct of octopuses) {
    const d = oct.userData;
    d.angle += d.speed * 0.35 * dt;
    const tx = d.homeX + Math.cos(d.angle) * d.patrolRadius;
    const tz = d.homeZ + Math.sin(d.angle) * d.patrolRadius;
    oct.position.set(tx, seabedHeight(tx, tz) + 0.2, tz);
    oct.rotation.y = -d.angle;
    d.tentacles.forEach((t, i) => {
      t.position.y = Math.sin(elapsed * 3 + i) * 0.06;
    });
    if (camera.position.distanceTo(oct.position) < 2.9) {
      damagePlayer(18, 'Octopus');
    }
  }

  for (const jf of jellyfishes) {
    const d = jf.userData;
    jf.position.y = d.baseY + Math.sin(elapsed * 1.8 + d.phase) * 2.1;
    const pulse = 1 + Math.sin(elapsed * 2.8 + d.phase) * 0.08;
    d.bell.scale.set(pulse, 1 / pulse, pulse);
    jf.position.x += Math.cos(d.driftAngle) * d.speed * dt;
    jf.position.z += Math.sin(d.driftAngle) * d.speed * dt;
    if (Math.hypot(jf.position.x, jf.position.z) > WORLD_RADIUS - 10) d.driftAngle += Math.PI;
    if (camera.position.distanceTo(jf.position) < 2.4) damagePlayer(12, 'Jellyfish');
  }

  for (const s of sharks) {
    const d = s.userData;
    if (camera.position.distanceTo(s.position) < 22 && camera.position.y < -1.8) {
      const dir = new THREE.Vector3().subVectors(camera.position, s.position).normalize();
      s.position.addScaledVector(dir, (6.2 + level * 0.8) * dt);
      s.lookAt(camera.position);
    } else {
      d.angle += d.speed * dt;
      const nextPos = new THREE.Vector3(
        Math.cos(d.angle) * d.orbitRadius,
        d.baseY + Math.sin(elapsed * 0.7 + d.angle) * 2.0,
        Math.sin(d.angle) * d.orbitRadius
      );
      s.lookAt(nextPos);
      s.position.copy(nextPos);
    }
    d.tail.rotation.y = Math.sin(elapsed * 8) * 0.35;
    if (camera.position.distanceTo(s.position) < 3.0) damagePlayer(28, 'Shark');
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  if (isPlaying && !isPaused) {
    if (damageCooldown > 0) damageCooldown -= dt;
    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) statusBanner.classList.remove('show');
    }
    updatePlayer(dt);
    updateEntities(dt, elapsed);
    updateHUD();
  }
  renderer.render(scene, camera);
}

function startGame() {
  overlay.classList.add('hidden');
  gameOverOverlay.classList.add('hidden');
  level = 1;
  health = 100;
  totalPearlsCollected = 0;
  isPlaying = true;
  isPaused = false;
  buildLevel(level);

  if (isTouchDevice) {
    touchControls.classList.remove('hidden');
  } else {
    renderer.domElement.requestPointerLock?.();
  }
}

function setupEvents() {
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'KeyP' && isPlaying) {
      isPaused = !isPaused;
      showBanner(isPaused ? 'Paused' : 'Resumed', 1.2);
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === renderer.domElement;
  });

  renderer.domElement.addEventListener('click', () => {
    if (isPlaying && !isTouchDevice && !pointerLocked) {
      renderer.domElement.requestPointerLock?.();
    }
  });

  document.addEventListener('mousemove', (e) => {
    if (!isPlaying || !pointerLocked || isPaused) return;
    playerYaw -= e.movementX * 0.0024;
    playerPitch -= e.movementY * 0.0022;
    playerPitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, playerPitch));
  });

  startBtn.addEventListener('click', startGame);
  restartBtn.addEventListener('click', startGame);
}

function bindHoldButton(btn, prop) {
  const on = (e) => {
    e.preventDefault();
    touchButtons[prop] = true;
    btn.classList.add('active');
  };
  const off = (e) => {
    e.preventDefault();
    touchButtons[prop] = false;
    btn.classList.remove('active');
  };
  btn.addEventListener('touchstart', on, { passive: false });
  btn.addEventListener('touchend', off, { passive: false });
  btn.addEventListener('touchcancel', off, { passive: false });
  btn.addEventListener('mousedown', on);
  btn.addEventListener('mouseup', off);
  btn.addEventListener('mouseleave', off);
}

function setupTouchControls() {
  bindHoldButton(btnUp, 'up');
  bindHoldButton(btnDown, 'down');
  bindHoldButton(btnSprint, 'sprint');

  // Virtual Joystick (Left side)
  joystickZone.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (joystick.active) return;
    const t = e.changedTouches[0];
    const rect = joystickZone.getBoundingClientRect();
    joystick.active = true;
    joystick.id = t.identifier;
    joystick.originX = rect.left + rect.width / 2;
    joystick.originY = rect.top + rect.height / 2;
    updateJoystick(t.clientX, t.clientY);
  }, { passive: false });

  joystickZone.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (!joystick.active) return;
    for (const t of e.changedTouches) {
      if (t.identifier === joystick.id) {
        updateJoystick(t.clientX, t.clientY);
        break;
      }
    }
  }, { passive: false });

  const endJoystick = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joystick.id) {
        joystick.active = false;
        joystick.id = null;
        joystick.x = 0;
        joystick.y = 0;
        joystickThumb.style.transform = 'translate(0px, 0px)';
        break;
      }
    }
  };
  joystickZone.addEventListener('touchend', endJoystick);
  joystickZone.addEventListener('touchcancel', endJoystick);

  // Look drag zone (Right side)
  touchLookZone.addEventListener('touchstart', (e) => {
    if (!isPlaying || isPaused || lookTouch.active) return;
    const t = e.changedTouches[0];
    lookTouch.active = true;
    lookTouch.id = t.identifier;
    lookTouch.lastX = t.clientX;
    lookTouch.lastY = t.clientY;
  }, { passive: true });

  touchLookZone.addEventListener('touchmove', (e) => {
    if (!lookTouch.active || !isPlaying || isPaused) return;
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouch.id) {
        const dx = t.clientX - lookTouch.lastX;
        const dy = t.clientY - lookTouch.lastY;
        lookTouch.lastX = t.clientX;
        lookTouch.lastY = t.clientY;
        playerYaw -= dx * 0.0052;
        playerPitch -= dy * 0.0046;
        playerPitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, playerPitch));
        break;
      }
    }
  }, { passive: true });

  const endLook = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouch.id) {
        lookTouch.active = false;
        lookTouch.id = null;
        break;
      }
    }
  };
  touchLookZone.addEventListener('touchend', endLook);
  touchLookZone.addEventListener('touchcancel', endLook);
}

function updateJoystick(clientX, clientY) {
  let dx = clientX - joystick.originX;
  let dy = clientY - joystick.originY;
  const dist = Math.hypot(dx, dy);
  if (dist > joystick.maxDist) {
    dx = (dx / dist) * joystick.maxDist;
    dy = (dy / dist) * joystick.maxDist;
  }
  joystick.x = dx / joystick.maxDist;
  joystick.y = dy / joystick.maxDist;
  joystickThumb.style.transform = `translate(${dx}px, ${dy}px)`;
}

init();
