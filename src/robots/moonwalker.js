import * as THREE from 'three';

// ---------------------------------------------------------------
// Settings
// ---------------------------------------------------------------

const MODEL_PATH = '../assets/models/Moonwalker.glb'; // Relative to index.html.
const LEG_NAMES = ['Leg_FR', 'Leg_FL', 'Leg_BR', 'Leg_BL'];

const LAP_DURATION = 30;  // Duration of one full lap, in seconds.
const STEP_SPEED = 4;     // How quickly the legs move.
const SWING_ANGLE = 0.3;  // Forward and backward movement, in radians.
const LIFT_ANGLE = 0.25;  // Upward movement, in radians.

/**
 * Creates the Moonwalker, which walks around a circular path.
 * @param {THREE.Scene} scene - Scene that the robot is added to.
 * @param {GLTFLoader} loader - Shared model loader.
 * @returns {object} Controller with update and getPosition.
 */
export function createMoonwalker(scene, loader) {
  // Closed Catmull-Rom spline through four points around the center.
  const walkPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(4, 0, 0),
    new THREE.Vector3(0, 0, 4),
    new THREE.Vector3(-4, 0, 0),
    new THREE.Vector3(0, 0, -4)
  ], true);

  const legs = {};      // Each leg and its resting pose.
  let model = null;     // Stays null until the file has loaded.
  let progress = 0;     // Position on the path, from 0 to 1.
  let walkTime = 0;     // Total time spent walking, in seconds.
  let walking = true;   // Controls whether the robot is moving.

  loader.load(MODEL_PATH, (gltf) => {
    model = gltf.scene;
    scene.add(model);

    // Store each leg with its resting pose.
    for (const name of LEG_NAMES) {
      const object = model.getObjectByName(name);
      legs[name] = { object, rest: object.quaternion.clone() };
    }
  }, undefined, (error) => console.error('Moonwalker loading failed:', error));

  /**
   * Moves the robot along the path and turns it to face forward.
   * @param {number} delta - Time since the last frame, in seconds.
   */
  function updateWalk(delta) {
    // Advance along the path and return to 0 after each lap.
    progress = (progress + delta / LAP_DURATION) % 1;
    model.position.copy(walkPath.getPointAt(progress));

    // Face a point slightly ahead on the path.
    model.lookAt(walkPath.getPointAt((progress + 0.01) % 1));

    // Correct the model's forward direction by 90 degrees.
    model.rotateY(Math.PI / 2);
  }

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
    walkTime += delta;

    // Diagonal pair 1
    moveLeg('Leg_FR', 0, -1);
    moveLeg('Leg_BL', 0, 1);

    // Diagonal pair 2: half a cycle later
    moveLeg('Leg_FL', Math.PI, 1);
    moveLeg('Leg_BR', Math.PI, -1);
  }

  return {
    /** Return the model's world position, or null until it has loaded. */
    getPosition(target) {
      return model ? model.getWorldPosition(target) : null;
    },
    update(delta) {
      // Skip if the model is still loading or the robot is stopped.
      if (!model || !walking) return;
      updateWalk(delta);
      updateLegs(delta);
    }
  };
}
