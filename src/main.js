import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

// Scene, camera and renderer
const viewport = document.getElementById('viewport');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdce5ed);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
camera.position.set(6, 5, 8);
const renderer = new THREE.WebGLRenderer({ antialias: true });

// Load a 360-degree image for reflections and ambient light.
new RGBELoader().load('src/models/Space.hdr', (texture) => {
  // Treat the flat image as a sphere around the scene.
  texture.mapping = THREE.EquirectangularReflectionMapping;

  // Reflect the image in all materials.
  scene.environment = texture;
}, undefined, (error) => console.error('HDRI loading failed:', error));

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
viewport.appendChild(renderer.domElement);

// Camera controls: drag to orbit, scroll to zoom.
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.8, 0);
controls.enableDamping = true;

// Example: a closed Catmull-Rom spline for a camera tour.
const homePosition = camera.position.clone();
const homeTarget = controls.target.clone();
const cameraPath = new THREE.CatmullRomCurve3([
  homePosition.clone(),
  new THREE.Vector3(-7, 4, 8),
  new THREE.Vector3(-9, 6, -5),
  new THREE.Vector3(5, 4, -9)
], true);

// ---------------------------------------------------------------
// Moonwalker _ circular walking path
// ---------------------------------------------------------------

const LAP_DURATION = 30;

// Closed Catmull-Rom spline through four points around the center.
const walkPath = new THREE.CatmullRomCurve3([
  new THREE.Vector3(4, 0, 0),
  new THREE.Vector3(0, 0, 4),
  new THREE.Vector3(-4, 0, 0),
  new THREE.Vector3(0, 0, -4)
], true);

// Measures the time between frames.
const clock = new THREE.Clock();

// Current position on the path: 0 is the start, 1 is a full lap.
let progress = 0;

// Controls whether the robot is moving.
let walking = true;

/**
 * Moves the robot along the path and turns it to face forward.
 * @param {number} delta - Time since the last frame, in seconds.
 */
function updateWalk(delta) {
  // Skip if the model is still loading or the robot is stopped.
  if (!moonwalkerModel || !walking) return;

  // Advance along the path and return to 0 after each lap.
  progress = (progress + delta / LAP_DURATION) % 1;

  // Place the robot at its current point on the path.
  moonwalkerModel.position.copy(walkPath.getPointAt(progress));
  // Face a point slightly ahead on the path.
  moonwalkerModel.lookAt(walkPath.getPointAt((progress + 0.01) % 1));

  // Correct the model's forward direction by 90 degrees.
  moonwalkerModel.rotateY(Math.PI / 2);
}

// ---------------------------------------------------------------
// Moonwalker: leg animation
// ---------------------------------------------------------------

const STEP_SPEED = 4;     // How quickly the legs move.
const SWING_ANGLE = 0.3;  // Forward and backward movement, in radians.
const LIFT_ANGLE = 0.25;  // Upward movement, in radians.

const legs = {};          // Each leg and its resting pose.
let walkTime = 0;         // Total time spent walking, in seconds.

/**
 * Moves one leg through its step cycle.
 * @param {string} name - Name of the leg in Blender.
 * @param {number} offset - Shifts the cycle: 0 or Math.PI.
 * @param {number} swingSign - Swing direction: 1 or -1.
 */
function moveLeg(name, offset, swingSign) {
  const { object, rest } = legs[name];
  const phase = walkTime * STEP_SPEED + offset;

  // Start from the resting pose so rotations do not build up.
  object.quaternion.copy(rest);

  // Swing back and forth, lifting only on the forward half.
  object.rotateZ(Math.sin(phase) * SWING_ANGLE * swingSign);
  object.rotateX(Math.max(0, Math.cos(phase)) * LIFT_ANGLE);
}

/**
 * Updates all four legs.
 * @param {number} delta - Time since the last frame, in seconds.
 */
function updateLegs(delta) {
  if (!moonwalkerModel || !walking) return;
  walkTime += delta;

  // Diagonal pair 1
moveLeg('Leg_FR', 0, -1);
moveLeg('Leg_BL', 0, 1);

// Diagonal pair 2: half a cycle later
moveLeg('Leg_FL', Math.PI, 1);
moveLeg('Leg_BR', Math.PI, -1);
  
}


const tourDuration = 12; // seconds per loop
let tourActive = false;
let tourStart = 0;

function stopTour() {
  tourActive = false;
  controls.enabled = true;
  controls.update();
}

window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  if (event.key.toLowerCase() === 'c') {
    stopTour();
    controls.reset();
    camera.position.copy(homePosition);
    controls.target.copy(homeTarget);
    controls.update();
  }
  if (event.key.toLowerCase() === 'a') {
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

// Basic lighting
scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 2));
const light = new THREE.DirectionalLight(0xffffff, 3);
light.position.set(5, 8, 4);
scene.add(light);

// A plain ground. Replace or modify it for your theme.
// const ground = new THREE.Mesh(
//   new THREE.PlaneGeometry(30, 30),
//   new THREE.MeshStandardMaterial({ color: 0xb9c1bd })
// );
// ground.rotation.x = -Math.PI / 2;
// scene.add(ground);
// scene.add(new THREE.GridHelper(30, 30, 0x87938e, 0xa5afaa));

// Load a model exported in glTF binary (.glb) format.
const loader = new GLTFLoader();

// Load the moon surface.
loader.load('./models/Ground.glb', (gltf) => {
  scene.add(gltf.scene);
}, undefined, (error) => console.error('Ground loading failed:', error));

let moonwalkerModel;

loader.load('./models/Moonwalker.glb', (gltf) => {
  moonwalkerModel = gltf.scene;
  scene.add(moonwalkerModel);

  // Store each leg with its resting pose.
  for (const name of ['Leg_FR', 'Leg_FL', 'Leg_BR', 'Leg_BL']) {
    const object = moonwalkerModel.getObjectByName(name);
    legs[name] = { object, rest: object.quaternion.clone() };
  }

  console.log('Loaded model:', moonwalkerModel);
}, undefined, (error) => console.error('Model loading failed:', error));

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

// Render loop. Add your animation code here.
function animate() {
  requestAnimationFrame(animate);

  // Move the camera along the tour, or let the user control it.
  if (tourActive) {
    const elapsed = (performance.now() - tourStart) / 1000;
    const t = (elapsed / tourDuration) % 1;
    cameraPath.getPointAt(t, camera.position);
    camera.lookAt(homeTarget);
  } else {
    controls.update();
  }

  // Update the robot using the time since the last frame.
  const delta = clock.getDelta();
  updateWalk(delta);
  updateLegs(delta);

  renderer.render(scene, camera);
}
animate();
