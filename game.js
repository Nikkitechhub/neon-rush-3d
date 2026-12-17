
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

// GAME SETUP
const container = document.getElementById('game-container');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x071329);
scene.fog = new THREE.Fog(0x071329, 25, 110);

const camera = new THREE.PerspectiveCamera(
  65, window.innerWidth / window.innerHeight, 0.1, 200
);
camera.position.set(0, 6, 12);
camera.lookAt(0, 1, -12);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;
container.appendChild(renderer.domElement);

// LIGHTS
scene.add(new THREE.HemisphereLight(0x9edfff, 0x15203c, 2));

const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.position.set(-5, 15, 10);
sun.castShadow = true;
scene.add(sun);

const glow = new THREE.PointLight(0x00d9ff, 30, 40);
glow.position.set(0, 5, -12);
scene.add(glow);

// MATERIALS
const mat = (color, metalness = 0, roughness = 0.5) =>
  new THREE.MeshStandardMaterial({
    color, metalness, roughness
  });

const cyan = mat(0x00eaff, 0.5, 0.25);
const dark = mat(0x111a31, 0.4);
const gold = mat(0xffd700, 0.6, 0.2);
const red = mat(0xff3155, 0.3);
const white = mat(0xffffff);

// HELPERS
function box(w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d), material
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// TRACK
const ground = box(12, 0.3, 200, mat(0x151e35), 0, -0.25, -65);
scene.add(ground);

const railMat = mat(0x8ba5c9, 0.8, 0.25);

[-2, 0, 2].forEach(x => {
  const rail1 = box(0.12, 0.12, 200, railMat, x - 0.65, 0.05, -65);
  const rail2 = box(0.12, 0.12, 200, railMat, x + 0.65, 0.05, -65);
  scene.add(rail1, rail2);
});

// TRACK SLEEPERS
const sleepers = [];
for (let i = 0; i < 35; i++) {
  const s = box(5.2, 0.13, 0.35, mat(0x59647c), 0, 0.0, -i * 3);
  scene.add(s);
  sleepers.push(s);
}

// NEON LANE LINES
for (let x of [-3, 3]) {
  const line = new THREE.Mesh(
    new THREE.BoxGeometry(0.035, 0.04, 200), cyan
  );
  line.position.set(x, 0.08, -65);
  scene.add(line);
}

// CITY BUILDINGS
const buildings = [];

for (let side of [-1, 1]) {
  for (let i = 0; i < 16; i++) {
    const height = 5 + Math.random() * 14;
    const width = 3 + Math.random() * 3;

    const building = box(
      width, height, 5,
      mat(
        [0x18294d, 0x202c50, 0x252044][i % 3],
        0.3, 0.6
      ),
      side * (7 + Math.random() * 4),
      height / 2 - 0.2,
      -i * 10
    );

    scene.add(building);
    buildings.push(building);

    // Neon rooftop
    const roof = box(width + 0.1, 0.12, 5.1, cyan,
      building.position.x, height - 0.15, building.position.z);
    scene.add(roof);
    buildings.push(roof);
  }
}

// PLAYER CHARACTER
const player = new THREE.Group();
scene.add(player);

const body = box(0.85, 1.15, 0.5, cyan, 0, 1.1, 0);
player.add(body);

const head = new THREE.Mesh(
  new THREE.SphereGeometry(0.43, 24, 24),
  mat(0xffbd91)
);
head.position.y = 2;
player.add(head);

const helmet = new THREE.Mesh(
  new THREE.SphereGeometry(0.45, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
  mat(0x172849, 0.7, 0.2)
);
helmet.position.y = 2.1;
player.add(helmet);

const visor = box(0.57, 0.16, 0.08, mat(0x00ffff, 0.7, 0.1), 0, 1.99, 0.36);
player.add(visor);

const arms = [];
const legs = [];

for (let side of [-1, 1]) {
  const arm = box(0.22, 0.75, 0.25, mat(0xffbd91), side * 0.58, 1.15, 0);
  player.add(arm);
  arms.push(arm);

  const leg = box(0.3, 0.75, 0.35, mat(0x253a70), side * 0.23, 0.38, 0);
  player.add(leg);
  legs.push(leg);
}

player.position.set(0, 0, 4);

// GAME VARIABLES
let lane = 1;
const laneX = [-2, 0, 2];

let running = false;
let score = 0;
let coins = 0;
let speed = 0.28;
let jumpVelocity = 0;
let jumping = false;
let sliding = false;
let slideTime = 0;
let spawnTimer = 0;
let animationTime = 0;

let objects = [];

let best = Number(localStorage.getItem('neonBest')) || 0;
document.getElementById('best').textContent = best;

// OBJECT CREATION
function createObstacle(type, laneIndex, z) {
  const group = new THREE.Group();
  const x = laneX[laneIndex];

  if (type === 'train') {
    const train = box(1.65, 2.8, 7, mat(0xd52d51, 0.6, 0.25), 0, 1.4, 0);
    group.add(train);

    const windowMat = mat(0x00eaff, 0.7, 0.1);
    for (let y of [1.8, 2.4]) {
      const window = box(1.3, 0.35, 0.08, windowMat, 0, y, 3.55);
      group.add(window);
    }

    const front = box(1.7, 0.12, 0.15, gold, 0, 0.3, 3.6);
    group.add(front);

  } else if (type === 'barrier') {
    const base = box(1.5, 0.8, 0.5, red, 0, 0.4, 0);
    group.add(base);

    const stripe = box(1.52, 0.12, 0.53, white, 0, 0.55, 0);
    group.add(stripe);

  } else if (type === 'gate') {
    const post1 = box(0.15, 2, 0.2, gold, -0.75, 1, 0);
    const post2 = box(0.15, 2, 0.2, gold, 0.75, 1, 0);
    const top = box(1.7, 0.3, 0.3, red, 0, 1.9, 0);
    group.add(post1, post2, top);
  }

  group.position.set(x, 0, z);
  scene.add(group);

  objects.push({
    mesh: group,
    type,
    lane: laneIndex,
    passed: false
  });
}

function createCoin(laneIndex, z, y = 1.3) {
  const coin = new THREE.Mesh(
    new THREE.TorusGeometry(0.35, 0.11, 10, 24),
    gold
  );
  coin.position.set(laneX[laneIndex], y, z);
  scene.add(coin);

  objects.push({
    mesh: coin,
    type: 'coin',
    lane: laneIndex,
    passed: false
  });
}

// SPAWN SYSTEM
function spawnObjects() {
  const randomLane = Math.floor(Math.random() * 3);
  const random = Math.random();

  if (random < 0.30) {
    createObstacle('train', randomLane, -85);
  } else if (random < 0.65) {
    createObstacle('barrier', randomLane, -85);
  } else {
    createObstacle('gate', randomLane, -85);
  }

  // Coin trail in another lane
  const coinLane = (randomLane + 1 + Math.floor(Math.random() * 2)) % 3;

  for (let i = 0; i < 5; i++) {
    createCoin(coinLane, -90 - i * 2.3);
  }
}

// MOVEMENT
function moveLeft() {
  if (running) lane = Math.max(0, lane - 1);
}

function moveRight() {
  if (running) lane = Math.min(2, lane + 1);
}

function jump() {
  if (running && !jumping && !sliding) {
    jumping = true;
    jumpVelocity = 0.24;
  }
}

function slide() {
  if (running && !jumping && !sliding) {
    sliding = true;
    slideTime = 0.7;
    player.scale.y = 0.5;
  }
}

// KEYBOARD CONTROLS
window.addEventListener('keydown', e => {
  if (e.repeat) return;

  if (e.key === 'ArrowLeft' || e.key === 'a') moveLeft();
  if (e.key === 'ArrowRight' || e.key === 'd') moveRight();
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === ' ') jump();
  if (e.key === 'ArrowDown' || e.key === 's') slide();
});

// MOBILE CONTROLS
document.querySelectorAll('[data-action]').forEach(button => {
  button.addEventListener('pointerdown', e => {
    e.preventDefault();
    const action = button.dataset.action;

    if (action === 'left') moveLeft();
    if (action === 'right') moveRight();
    if (action === 'jump') jump();
    if (action === 'slide') slide();
  });
});

// COLLISION
function checkCollision() {
  for (const obj of objects) {
    if (obj.passed || obj.lane !== lane) continue;

    const distance = Math.abs(obj.mesh.position.z - player.position.z);

    if (obj.type === 'coin') {
      if (distance < 1.1 && Math.abs(player.position.y + 1 - obj.mesh.position.y) < 1.7) {
        obj.passed = true;
        scene.remove(obj.mesh);
        coins++;
        document.getElementById('coins').textContent = coins;
        score += 50;
      }
      continue;
    }

    if (distance < 1.25) {
      if (obj.type === 'train') {
        endGame();
        return;
      }

      if (obj.type === 'barrier' && player.position.y < 1.1) {
        endGame();
        return;
      }

      if (obj.type === 'gate' && !sliding) {
        endGame();
        return;
      }
    }
  }
}

// UPDATE HUD
function updateScore() {
  score += 1;
  document.getElementById('score').textContent = score;
}

// GAME OVER
function endGame() {
  running = false;

  best = Math.max(best, score);
  localStorage.setItem('neonBest', best);

  document.getElementById('best').textContent = best;
  document.getElementById('final-score').textContent = score;
  document.getElementById('game-over').classList.remove('hidden');
}

// START / RESTART
function startGame() {
  objects.forEach(obj => scene.remove(obj.mesh));
  objects = [];

  lane = 1;
  score = 0;
  coins = 0;
  speed = 0.28;
  spawnTimer = 0;
  jumpVelocity = 0;
  jumping = false;
  sliding = false;
  slideTime = 0;
  player.position.set(0, 0, 4);
  player.scale.set(1, 1, 1);

  document.getElementById('score').textContent = 0;
  document.getElementById('coins').textContent = 0;

  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('game-over').classList.add('hidden');

  running = true;
}

// ANIMATION LOOP
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.05);
  const dt = delta * 60;

  animationTime += delta;

  // Smooth lane movement
  player.position.x +=
    (laneX[lane] - player.position.x) * Math.min(1, 0.2 * dt);

  // Character running animation
  if (running) {
    arms[0].rotation.x = Math.sin(animationTime * 12) * 0.8;
    arms[1].rotation.x = -Math.sin(animationTime * 12) * 0.8;

    legs[0].rotation.x = Math.sin(animationTime * 12) * 0.8;
    legs[1].rotation.x = -Math.sin(animationTime * 12) * 0.8;

    player.position.y = Math.max(0, player.position.y + jumpVelocity * dt);
    jumpVelocity -= 0.015 * dt;

    if (player.position.y <= 0) {
      player.position.y = 0;
      jumping = false;
      jumpVelocity = 0;
    }

    if (sliding) {
      slideTime -= delta;
      if (slideTime <= 0) {
        sliding = false;
        player.scale.y = 1;
      }
    }

    // World movement
    sleepers.forEach(s => {
      s.position.z += speed * dt;
      if (s.position.z > 8) s.position.z -= 105;
    });

    buildings.forEach(b => {
      b.position.z += speed * dt;
      if (b.position.z > 15) b.position.z -= 160;
    });

    // Obstacles and coins
    objects.forEach(obj => {
      obj.mesh.position.z += speed * dt;

      if (obj.type === 'coin') {
        obj.mesh.rotation.y += 0.08 * dt;
        obj.mesh.rotation.x += 0.02 * dt;
      }

      if (obj.mesh.position.z > 12 && !obj.passed) {
        obj.passed = true;
        scene.remove(obj.mesh);
      }
    });

    objects = objects.filter(obj => !obj.passed);

    spawnTimer += delta;
    if (spawnTimer > 1.45) {
      spawnObjects();
      spawnTimer = 0;
    }

    speed += 0.00012 * dt;
    updateScore();
    checkCollision();

    // Camera follow
    camera.position.x += (player.position.x * 0.3 - camera.position.x) * 0.05;
    camera.lookAt(player.position.x * 0.25, 1, -12);
  } else {
    // Idle animation
    player.position.y = Math.sin(animationTime * 2) * 0.04;
    camera.lookAt(0, 1, -12);
  }

  renderer.render(scene, camera);
}

// BUTTONS
document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('restart-btn').addEventListener('click', startGame);

// RESIZE
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
