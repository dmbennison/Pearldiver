// Pearl Diver 3D - Open World Browser Game (Three.js)

const WORLD_RADIUS = 110;
const SURFACE_Y = 0;
const BASE_SEABED_Y = -28;

let scene, camera, renderer, clock;
let worldGroup, pearls = [], octopuses = [], jellyfishes = [], sharks = [], plants = [];
let playerYaw = 0, playerPitch = -0.15;
let keys = {};
let isPlaying = false;
let isPaused = false;
let pointerLocked = false;

// Game State
let level = 1;
let pearlsCollected = 0;
let totalPearlsCollected = 0;
let pearlsNeeded = 5;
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

function seabedHeight(x, z) {
  return (
    BASE_SEABED_Y +
    Math.sin(x * 0.06) * 2.8 +
    Math.cos(z * 0.055) * 2.6 +
    Math.sin((x + z) * 0.025) * 1.8
  );
}

function showBanner(text, duration = 2.6) {
  statusBanner.textContent = text;
  statusBanner.classList.add('show');
  bannerTimer = duration;
}

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x043452);
  scene.fog = new THREE.FogExp2(0x043452, 0.018);

  camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 260);
  camera.position.set(0, -1, 0);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  document.body.appendChild(renderer.domElement);

  clock = new THREE.Clock();

  // Lighting
  const hemiLight = new THREE.HemisphereLight(0x88f2ff, 0x0b2a3c, 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xc9f7ff, 0.9);
  sunLight.position.set(25, 60, 15);
  scene.add(sunLight);

  // Water surface plane (visible from below)
  const surfaceGeo = new THREE.PlaneGeometry(WORLD_RADIUS * 2.6, WORLD_RADIUS * 2.6, 24, 24);
  const surfaceMat = new THREE.MeshBasicMaterial({
    color: 0x38d9ff,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide
  });
  const surface = new THREE.Mesh(surfaceGeo, surfaceMat);
  surface.rotation.x = Math.PI / 2;
  surface.position.y = SURFACE_Y;
  scene.add(surface);

  // Seabed terrain
  const groundGeo = new THREE.PlaneGeometry(WORLD_RADIUS * 2.4, WORLD_RADIUS * 2.4, 60, 60);
  const posAttr = groundGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    // Plane will be rotated -PI/2 around X, so local Y corresponds to -Z
    const h = seabedHeight(x, -y);
    posAttr.setZ(i, h);
  }
  groundGeo.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xc2a878,
    roughness: 0.95,
    metalness: 0.05
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // Floating plankton/bubbles particles
  const bubbleGeo = new THREE.BufferGeometry();
  const bubbleCount = 600;
  const bubblePositions = new Float32Array(bubbleCount * 3);
  for (let i = 0; i < bubbleCount; i++) {
    bubblePositions[i * 3] = (Math.random() - 0.5) * WORLD_RADIUS * 2;
    bubblePositions[i * 3 + 1] = -Math.random() * 34;
    bubblePositions[i * 3 + 2] = (Math.random() - 0.5) * WORLD_RADIUS * 2;
  }
  bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePositions, 3));
  const bubbleMat = new THREE.PointsMaterial({
    color: 0xaef6ff,
    size: 0.25,
    transparent: true,
    opacity: 0.65
  });
  const bubbles = new THREE.Points(bubbleGeo, bubbleMat);
  scene.add(bubbles);

  worldGroup = new THREE.Group();
  scene.add(worldGroup);

  setupEvents();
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
  // Rocks
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x5c6770, roughness: 0.9 });
  for (let i = 0; i < 48; i++) {
    const { x, z } = randomPosInWorld(4, WORLD_RADIUS - 6);
    const radius = 1.2 + Math.random() * 3.0;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(radius, 0), rockMat);
    rock.position.set(x, seabedHeight(x, z) + radius * 0.45, z);
    rock.scale.set(1 + Math.random() * 0.6, 0.7 + Math.random() * 0.6, 1 + Math.random() * 0.6);
    rock.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    worldGroup.add(rock);
  }

  // Corals
  const coralColors = [0xff6b6b, 0xff9f1c, 0xc77dff, 0xff4d94, 0x06d6a0];
  for (let i = 0; i < 55; i++) {
    const { x, z } = randomPosInWorld(6, WORLD_RADIUS - 10);
    const baseY = seabedHeight(x, z);
    const group = new THREE.Group();
    const color = coralColors[i % coralColors.length];
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.65 });
    const branches = 3 + Math.floor(Math.random() * 4);
    for (let b = 0; b < branches; b++) {
      const h = 1.2 + Math.random() * 2.4;
      const r = 0.22 + Math.random() * 0.28;
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r, h, 7), mat);
      branch.position.set((Math.random() - 0.5) * 1.1, h / 2, (Math.random() - 0.5) * 1.1);
      branch.rotation.set((Math.random() - 0.5) * 0.45, 0, (Math.random() - 0.5) * 0.45);
      group.add(branch);
    }
    group.position.set(x, baseY, z);
    worldGroup.add(group);
  }

  // Sea plants / Kelp
  const plantMat = new THREE.MeshStandardMaterial({ color: 0x1b8a5a, roughness: 0.8 });
  for (let i = 0; i < 70; i++) {
    const { x, z } = randomPosInWorld(5, WORLD_RADIUS - 8);
    const baseY = seabedHeight(x, z);
    const group = new THREE.Group();
    const blades = 2 + Math.floor(Math.random() * 3);
    for (let b = 0; b < blades; b++) {
      const h = 2.5 + Math.random() * 5.0;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, h, 0.08), plantMat);
      blade.position.set((Math.random() - 0.5) * 0.6, h / 2, (Math.random() - 0.5) * 0.6);
      blade.rotation.y = Math.random() * Math.PI;
      group.add(blade);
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

  // Giant clam base
  const shellMat = new THREE.MeshStandardMaterial({ color: 0x3b4d61, roughness: 0.7 });
  const bottomShell = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.8, 0.35, 10), shellMat);
  bottomShell.position.y = 0.2;
  group.add(bottomShell);

  const topShell = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.9, 0.25, 10), shellMat);
  topShell.position.set(0, 0.95, -0.55);
  topShell.rotation.x = -0.95;
  group.add(topShell);

  // Glowing pearl
  const pearlMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e7,
    emissive: 0x80f5ff,
    emissiveIntensity: 0.85,
    roughness: 0.15,
    metalness: 0.35
  });
  const pearlMesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 16), pearlMat);
  pearlMesh.position.y = 0.85;
  group.add(pearlMesh);

  // Vertical light beacon so player can spot pearls in the open world
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0x7df9ff,
    transparent: true,
    opacity: 0.16,
    depthWrite: false
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.45, 22, 8, 1, true), beaconMat);
  beacon.position.y = 11.5;
  group.add(beacon);

  group.position.set(x, baseY, z);
  group.userData = { collected: false, pearlMesh, phase: Math.random() * Math.PI * 2 };
  pearls.push(group);
  worldGroup.add(group);
}

function createOctopus(x, z, speed) {
  const baseY = seabedHeight(x, z);
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xa42cd6, roughness: 0.5 });

  const head = new THREE.Mesh(new THREE.SphereGeometry(1.1, 14, 14), mat);
  head.scale.set(1, 1.25, 1);
  head.position.y = 1.4;
  group.add(head);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe66d });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), eyeMat);
  eyeL.position.set(-0.4, 1.45, 0.9);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.4;
  group.add(eyeL, eyeR);

  const tentacles = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.28, 2.2, 8), mat);
    t.position.set(Math.cos(angle) * 0.9, 0.65, Math.sin(angle) * 0.9);
    t.rotation.z = Math.cos(angle) * 0.7;
    t.rotation.x = -Math.sin(angle) * 0.7;
    tentacles.push(t);
    group.add(t);
  }

  group.position.set(x, baseY + 0.3, z);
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
    color: 0xff66c4,
    emissive: 0xff3ea5,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.78
  });

  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65),
    bellMat
  );
  group.add(bell);

  const tentMat = new THREE.MeshBasicMaterial({ color: 0xffb3e6, transparent: true, opacity: 0.7 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.02, 2.8, 6), tentMat);
    t.position.set(Math.cos(a) * 0.55, -1.35, Math.sin(a) * 0.55);
    group.add(t);
  }

  group.position.set(x, y, z);
  group.userData = { baseY: y, phase: Math.random() * Math.PI * 2, speed, driftAngle: Math.random() * Math.PI * 2 };
  jellyfishes.push(group);
  worldGroup.add(group);
}

function createShark(x, y, z, speed) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x4b5c6b, roughness: 0.45 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xc9d6df, roughness: 0.55 });

  // Body
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.95, 5.2, 12), bodyMat);
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 10), bellyMat);
  belly.scale.set(0.9, 0.55, 2.1);
  belly.position.y = -0.35;
  group.add(belly);

  // Dorsal fin
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.4, 4), bodyMat);
  dorsal.position.set(0, 1.0, 0);
  dorsal.rotation.x = -0.35;
  group.add(dorsal);

  // Tail fin
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.1, 1.1), bodyMat);
  tail.position.set(0, 0, -2.7);
  tail.rotation.x = 0.2;
  group.add(tail);

  // Pectoral fins
  const finL = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 0.8), bodyMat);
  finL.position.set(-1.1, -0.25, 0.3);
  finL.rotation.y = 0.35;
  const finR = finL.clone();
  finR.position.x = 1.1;
  finR.rotation.y = -0.35;
  group.add(finL, finR);

  group.position.set(x, y, z);
  group.userData = {
    orbitRadius: 22 + Math.random() * 48,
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

  // Spawn Pearls
  for (let i = 0; i < pearlsNeeded; i++) {
    const { x, z } = randomPosInWorld(14, WORLD_RADIUS - 16);
    createPearl(x, z);
  }

  // Spawn Octopuses on seabed (scales with level)
  const octopusCount = 2 + lvl * 2;
  for (let i = 0; i < octopusCount; i++) {
    const { x, z } = randomPosInWorld(16, WORLD_RADIUS - 16);
    createOctopus(x, z, 0.55 + lvl * 0.16);
  }

  // Spawn Floating Jellyfish (scales with level)
  const jellyfishCount = 5 + lvl * 3;
  for (let i = 0; i < jellyfishCount; i++) {
    const { x, z } = randomPosInWorld(12, WORLD_RADIUS - 14);
    const y = -5 - Math.random() * 17;
    createJellyfish(x, y, z, 0.6 + lvl * 0.15);
  }

  // Spawn Roaming Sharks (scales with level)
  const sharkCount = 1 + lvl;
  for (let i = 0; i < sharkCount; i++) {
    const { x, z } = randomPosInWorld(22, WORLD_RADIUS - 18);
    const y = -6 - Math.random() * 15;
    createShark(x, y, z, 0.22 + lvl * 0.06);
  }

  updateHUD();
  showBanner(`Level ${lvl} — Collect ${pearlsNeeded} pearls!`);
}

function updateHUD() {
  levelEl.textContent = level;
  pearlsEl.textContent = `${pearlsCollected} / ${pearlsNeeded}`;
  const depth = Math.max(0, Math.round(-camera.position.y));
  depthEl.textContent = `${depth}m`;
  healthEl.textContent = Math.max(0, Math.round(health));

  airBarFill.style.width = `${Math.max(0, Math.min(100, air))}%`;
  if (air < 25) {
    airBarFill.style.background = 'linear-gradient(90deg, #ff4d4d, #ff9e00)';
  } else {
    airBarFill.style.background = 'linear-gradient(90deg, #00e5ff, #36f1a2)';
  }
}

function triggerGameOver(title, message) {
  isPlaying = false;
  document.exitPointerLock?.();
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
  const sprinting = keys['KeyE'];
  const speed = (sprinting ? 18 : 11) * dt;

  // Direction vectors
  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

  if (keys['KeyW']) camera.position.addScaledVector(forward, speed);
  if (keys['KeyS']) camera.position.addScaledVector(forward, -speed);
  if (keys['KeyD']) camera.position.addScaledVector(right, speed);
  if (keys['KeyA']) camera.position.addScaledVector(right, -speed);
  if (keys['Space']) camera.position.y += speed * 0.9;
  if (keys['ShiftLeft'] || keys['ShiftRight']) camera.position.y -= speed * 0.9;

  // Keep player within open-world cylinder
  const distFromCenter = Math.hypot(camera.position.x, camera.position.z);
  if (distFromCenter > WORLD_RADIUS - 2) {
    const scale = (WORLD_RADIUS - 2) / distFromCenter;
    camera.position.x *= scale;
    camera.position.z *= scale;
  }

  // Surface and seabed clamping
  if (camera.position.y > SURFACE_Y - 0.35) {
    camera.position.y = SURFACE_Y - 0.35;
  }
  const minY = seabedHeight(camera.position.x, camera.position.z) + 1.4;
  if (camera.position.y < minY) {
    camera.position.y = minY;
  }

  // Air replenishment at surface, drain underwater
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

  // Subtle camera underwater tint based on depth
  const depthFactor = Math.min(1, Math.max(0, -camera.position.y / 30));
  scene.fog.density = 0.015 + depthFactor * 0.012;
  const r = Math.round(6 * (1 - depthFactor) + 2 * depthFactor);
  const g = Math.round(80 * (1 - depthFactor) + 32 * depthFactor);
  const b = Math.round(115 * (1 - depthFactor) + 52 * depthFactor);
  const col = (r << 16) | (g << 8) | b;
  scene.background.setHex(col);
  scene.fog.color.setHex(col);

  // Camera orientation
  camera.rotation.order = 'YXZ';
  camera.rotation.y = playerYaw;
  camera.rotation.x = playerPitch;
}

function updateEntities(dt, elapsed) {
  // Plants sway
  for (const p of plants) {
    p.rotation.z = Math.sin(elapsed * 1.4 + p.userData.phase) * 0.08;
  }

  // Pearls bob & check collection
  for (const pearl of pearls) {
    if (pearl.userData.collected) continue;
    pearl.userData.pearlMesh.position.y = 0.85 + Math.sin(elapsed * 2.5 + pearl.userData.phase) * 0.14;
    if (camera.position.distanceTo(pearl.position) < 2.8) {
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

  // Octopuses patrol seabed
  for (const oct of octopuses) {
    const d = oct.userData;
    d.angle += d.speed * 0.35 * dt;
    const tx = d.homeX + Math.cos(d.angle) * d.patrolRadius;
    const tz = d.homeZ + Math.sin(d.angle) * d.patrolRadius;
    oct.position.x = tx;
    oct.position.z = tz;
    oct.position.y = seabedHeight(tx, tz) + 0.35;
    oct.rotation.y = -d.angle;

    if (camera.position.distanceTo(oct.position) < 2.9) {
      damagePlayer(18, 'Octopus');
    }
  }

  // Jellyfish bob & drift
  for (const jf of jellyfishes) {
    const d = jf.userData;
    jf.position.y = d.baseY + Math.sin(elapsed * 1.8 + d.phase) * 2.1;
    jf.position.x += Math.cos(d.driftAngle) * d.speed * dt;
    jf.position.z += Math.sin(d.driftAngle) * d.speed * dt;
    if (Math.hypot(jf.position.x, jf.position.z) > WORLD_RADIUS - 10) {
      d.driftAngle += Math.PI;
    }
    if (camera.position.distanceTo(jf.position) < 2.4) {
      damagePlayer(12, 'Jellyfish');
    }
  }

  // Sharks roam open water & chase slightly if player is close
  for (const s of sharks) {
    const d = s.userData;
    const distToPlayer = camera.position.distanceTo(s.position);

    if (distToPlayer < 22 && camera.position.y < -1.8) {
      const dir = new THREE.Vector3().subVectors(camera.position, s.position).normalize();
      s.position.addScaledVector(dir, (6.2 + level * 0.8) * dt);
      s.lookAt(camera.position);
    } else {
      d.angle += d.speed * dt;
      const nx = Math.cos(d.angle) * d.orbitRadius;
      const nz = Math.sin(d.angle) * d.orbitRadius;
      const ny = d.baseY + Math.sin(elapsed * 0.7 + d.angle) * 2.0;
      const nextPos = new THREE.Vector3(nx, ny, nz);
      s.lookAt(nextPos);
      s.position.copy(nextPos);
    }

    d.tail.rotation.y = Math.sin(elapsed * 8) * 0.35;

    if (camera.position.distanceTo(s.position) < 3.0) {
      damagePlayer(28, 'Shark');
    }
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

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === renderer.domElement;
  });

  renderer.domElement.addEventListener('click', () => {
    if (isPlaying && !pointerLocked) {
      renderer.domElement.requestPointerLock?.();
    }
  });

  document.addEventListener('mousemove', (e) => {
    if (!isPlaying || !pointerLocked || isPaused) return;
    playerYaw -= e.movementX * 0.0024;
    playerPitch -= e.movementY * 0.0022;
    playerPitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, playerPitch));
  });

  startBtn.addEventListener('click', () => {
    overlay.classList.add('hidden');
    level = 1;
    health = 100;
    totalPearlsCollected = 0;
    isPlaying = true;
    isPaused = false;
    buildLevel(level);
    renderer.domElement.requestPointerLock?.();
  });

  restartBtn.addEventListener('click', () => {
    gameOverOverlay.classList.add('hidden');
    level = 1;
    health = 100;
    totalPearlsCollected = 0;
    isPlaying = true;
    isPaused = false;
    buildLevel(level);
    renderer.domElement.requestPointerLock?.();
  });
}

init();
