import * as THREE from 'three';

const MODEL_PATH = '../assets/models/Moonwalker.glb';
const LEG_NAMES = ['Leg_FR', 'Leg_FL', 'Leg_BR', 'Leg_BL'];

const LAP_DURATION = 30;
const STEP_SPEED = 4;
const SWING_ANGLE = 0.3;
const LIFT_ANGLE = 0.25;

// Creates the Moonwalker, which walks around a circular path.
export function createMoonwalker(scene, loader) {

  // Closed Catmull-Rom spline through four points around the center.
  const walkPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(5, 0, 0),
    new THREE.Vector3(0, 0, 4),
    new THREE.Vector3(-4, 0, 0),
    new THREE.Vector3(0, 0, -4)
  ], true);

  const legs = {};
  let model = null;
  let progress = 0;
  let walkTime = 0;
  let walking = true;
  let speed = 1;
  let signaling = false;
  let signalTime = 0;
  let antenna = null;
  let antennaRest = null;

  loader.load(MODEL_PATH, (gltf) => {
    model = gltf.scene;
    scene.add(model);

    // Store each leg with its resting pose.
    for (const name of LEG_NAMES) {
      const object = model.getObjectByName(name);
      legs[name] = { object, rest: object.quaternion.clone() };
    }

    // Store the antenna with its resting pose.
    antenna = model.getObjectByName('Antenna');
    if (antenna) {
      antennaRest = antenna.quaternion.clone();
    } else {
      console.warn('Moonwalker: no object named "Antenna" in the model.');
    }
  }, undefined, (error) => console.error('Moonwalker loading failed:', error));

  /**
   * Moves the robot along the path and turns it to face forward.
   * @param delta - Time since the last frame, in seconds.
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
   * @param name - Name of the leg in Blender.
   * @param offset - Shifts the cycle: 0 or Math.PI.
   * @param swingSign - Swing direction: 1 or -1.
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
   * @param delta - Time since the last frame, in seconds.
   */
  function updateLegs(delta) {
    walkTime += delta;

    moveLeg('Leg_FR', 0, -1);
    moveLeg('Leg_BL', 0, 1);

    moveLeg('Leg_FL', Math.PI, 1);
    moveLeg('Leg_BR', Math.PI, -1);
  }

  /**
   * Sways the antenna while the robot is signaling.
   * @param delta - Time since the last frame, in seconds.
   */
  function updateAntenna(delta) {
    if (!antenna) return;

    antenna.quaternion.copy(antennaRest);
    if (!signaling) return;

    signalTime += delta;
    antenna.rotateX(Math.sin(signalTime * 5) * 0.3);
  }

  return {
    /**
    * Returns the robot's current position on its path.
    * @param target - Optional vector to store the result in.
    * @returns Current position.
    */
    getPosition(target = new THREE.Vector3()) {
      return walkPath.getPointAt(progress, target);
    },

    toggleWalking() { walking = !walking; },
    changeSpeed() { speed = speed === 1 ? 2 : 1; },
    toggleSignal() { signaling = !signaling; },

    update(delta) {
      if (!model) return;

      // Speed affects the path and legs equally, so the steps still match.
      if (walking) {
        updateWalk(delta * speed);
        updateLegs(delta * speed);
      }

      // The antenna works even when the robot is standing still.
      updateAntenna(delta);
    }
  };
}