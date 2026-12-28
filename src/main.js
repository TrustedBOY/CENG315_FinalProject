import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

// Robots: one file per group member.
import { createMoonwalker } from './robots/moonwalker.js';
import { createRocket } from './robots/rocket.js';

// ---------------------------------------------------------------
// Scene, camera and renderer
// ---------------------------------------------------------------

const viewport = document.getElementById('viewport');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
camera.position.set(30, 20, 30);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
viewport.appendChild(renderer.domElement);

// Camera controls: drag to orbit, scroll to zoom.
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.8, 0);
controls.enableDamping = true;

// ---------------------------------------------------------------
// Environment: sky, lighting and ground
// ---------------------------------------------------------------

// HDRI files the user can switch between.
const skyPaths = [
  '../assets/models/Space_01.hdr',
  '../assets/models/Space_02.hdr',
  '../assets/models/Space_03.hdr'
];
const skies = [];
let currentSky = 0;

/**
 * Shows one sky and uses it for reflections.
 * @param {number} index - Position of the sky in the array.
 */
function applySky(index) {
  // Keep the current sky if the new one has not loaded yet.
  if (!skies[index]) return;

  currentSky = index;
  scene.environment = skies[index];
  scene.background = skies[index];
}

// Load every sky, then show the first one as soon as it is ready.
const skyLoader = new RGBELoader();
skyPaths.forEach((path, index) => {
  skyLoader.load(path, (texture) => {
    texture.mapping = THREE.EquirectangularReflectionMapping;
    skies[index] = texture;
    if (index === currentSky) applySky(index);
  }, undefined, (error) => console.error('HDRI loading failed:', path, error));
});

scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 2));
const light = new THREE.DirectionalLight(0xffffff, 3);
light.position.set(5, 8, 4);
scene.add(light);

// One loader shared by the ground and all robots.
const loader = new GLTFLoader();

loader.load('../assets/models/Ground.glb', (gltf) => {
  scene.add(gltf.scene);
}, undefined, (error) => console.error('Ground loading failed:', error));

// ---------------------------------------------------------------
// Robots
// ---------------------------------------------------------------

// Every robot in this list is updated once per frame.
const moonwalker = createMoonwalker(scene, loader);
const rocket = createRocket(scene, loader, moonwalker);
const robots = [
  moonwalker,
  rocket,
];

// ---------------------------------------------------------------
// Camera tour
// ---------------------------------------------------------------

const homePosition = camera.position.clone();
const homeTarget = controls.target.clone();
const cameraPath = new THREE.CatmullRomCurve3([
  homePosition.clone(),
  new THREE.Vector3(-20, 15, 20),
  new THREE.Vector3(-20, 16, -20),
  new THREE.Vector3(20, 22, -20)
], true);
const tourDuration = 30;
let tourActive = false;
let tourStart = 0;

function stopTour() {
  tourActive = false;
  controls.enabled = true;
  controls.update();
}

window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  if (event.key.toLowerCase() === 'q') {
    rocket.moveRocketTest();
  }
  if (event.key.toLowerCase() === 'w') {
    rocket.parkRocket();
  }
  if (event.key.toLowerCase() === 'e') {
    rocket.resumeRocket();
  }
  if (event.key.toLowerCase() === '1') {
    stopTour();
    controls.reset();
    camera.position.copy(homePosition);
    controls.target.copy(homeTarget);
    controls.update();
  }
  if (event.key.toLowerCase() === 'h') {
    applySky((currentSky + 1) % skyPaths.length);
  }
  if (event.key.toLowerCase() === 'a') {
    moonwalker.toggleWalking();
  }
  if (event.key.toLowerCase() === 's') {
    moonwalker.changeSpeed();
  }
  if (event.key.toLowerCase() === 'd') {
    moonwalker.toggleSignal();
  }
  if (event.key.toLowerCase() === '2') {
    if (tourActive) {
      stopTour();
    } else {
      tourActive = true;
      tourStart = performance.now();
      controls.enabled = false;
      controls.target.copy(homeTarget);
    }
  }
});
controls.saveState();

// Moves the camera along the tour, or lets the user control it.
function updateCamera() {
  if (tourActive) {
    const elapsed = (performance.now() - tourStart) / 1000;
    const t = (elapsed / tourDuration) % 1;
    // getPointAt samples the curve at approximately uniform speed.
    cameraPath.getPointAt(t, camera.position);
    camera.lookAt(homeTarget);
  } else {
    controls.update();
  }
}

// ---------------------------------------------------------------
// Window size and render loop
// ---------------------------------------------------------------

// Keep the camera and renderer consistent with the window size.
function resize() {
  const width = viewport.clientWidth;
  const height = Math.max(1, viewport.clientHeight);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}
window.addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  // Call getDelta only once per frame, then share the result.
  const delta = clock.getDelta();

  updateCamera();
  for (const robot of robots) {
    robot.update(delta);
  }

  renderer.render(scene, camera);
}
animate();
