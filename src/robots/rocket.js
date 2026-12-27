import * as THREE from 'three';

// ---------------------------------------------------------------
// Settings
// ---------------------------------------------------------------

const MODEL_PATH = '../assets/models/Rocket.glb'; // Relative to index.html.
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const WORLD_FORWARD = new THREE.Vector3(0, 0, 1);

// The dish's forward direction in Antenna's mesh coordinates (from its normals).
const ANTENNA_FORWARD = new THREE.Vector3(-0.676, -0.514, 0.529).normalize();

/**
 * Creates the rocket.
 * @param {THREE.Scene} scene - Scene that the robot is added to.
 * @param {GLTFLoader} loader - Shared model loader.
 * @param {object} moonwalker - Controller exposing getPosition(target).
 * @returns {object} Controller with update, moveRocketTrailPart, and moveRocketTest.
 */
export function createRocket(scene, loader, moonwalker) {
  let model = null; // Stays null until the file has loaded.
  let antenna = null;
  let antennaRestQuaternion = null;
  let trail = null;
  const tangent = new THREE.Vector3(0, 1, 0);
  const sampledTangent = new THREE.Vector3();
  const rocketPosition = new THREE.Vector3();
  const antennaPosition = new THREE.Vector3();
  const moonwalkerPosition = new THREE.Vector3();
  const towardMoonwalker = new THREE.Vector3();
  const frameUp = new THREE.Vector3();
  const frameRight = new THREE.Vector3(1, 0, 0);
  const frameMatrix = new THREE.Matrix4();
  const parentWorldQuaternion = new THREE.Quaternion();
  const restFacing = new THREE.Vector3();
  const aimRotation = new THREE.Quaternion();

  /** Roll the rocket body toward the Moonwalker while its nose follows the trail. */
  function faceRocketBodyToMoonwalker() {
    towardMoonwalker.set(0, 0, 0);
    if (moonwalker?.getPosition(moonwalkerPosition)) {
      model.getWorldPosition(rocketPosition);
      towardMoonwalker.copy(moonwalkerPosition).sub(rocketPosition);
      // Only the component perpendicular to the nose can select a side.
      towardMoonwalker.addScaledVector(tangent, -towardMoonwalker.dot(tangent));
    }

    if (towardMoonwalker.lengthSq() >= 1e-8) {
      frameRight.copy(towardMoonwalker).normalize();
    } else {
      // Retain the previous side when the target is ahead, behind, or not loaded.
      frameRight.addScaledVector(tangent, -frameRight.dot(tangent));
      if (frameRight.lengthSq() < 1e-8) frameRight.crossVectors(tangent, WORLD_UP);
      if (frameRight.lengthSq() < 1e-8) frameRight.crossVectors(tangent, WORLD_FORWARD);
      frameRight.normalize();
    }

    frameUp.crossVectors(frameRight, tangent).normalize();
    // Local +X is the antenna side; local +Y is the nose direction.
    frameMatrix.makeBasis(frameRight, tangent, frameUp);
    model.quaternion.setFromRotationMatrix(frameMatrix);
  }

  /** Rotate only the Antenna mesh so its dish faces the Moonwalker. */
  function faceAntennaToMoonwalker() {
    if (!antenna || !moonwalker?.getPosition(moonwalkerPosition)) return;

    antenna.getWorldPosition(antennaPosition);
    towardMoonwalker.copy(moonwalkerPosition).sub(antennaPosition);
    if (towardMoonwalker.lengthSq() < 1e-8) return;

    antenna.parent.getWorldQuaternion(parentWorldQuaternion).invert();
    towardMoonwalker.applyQuaternion(parentWorldQuaternion).normalize();
    restFacing.copy(ANTENNA_FORWARD).applyQuaternion(antennaRestQuaternion);
    aimRotation.setFromUnitVectors(restFacing, towardMoonwalker);
    antenna.quaternion.copy(aimRotation).multiply(antennaRestQuaternion);
  }

  function orientRocketAndAntenna() {
    faceRocketBodyToMoonwalker();
    faceAntennaToMoonwalker();
  }

  /** Position the whole model on its active spline and point the nose forward. */
  function placeOnTrail(progress) {
    trail.curve.getPointAt(progress, model.position);
    trail.curve.getTangentAt(progress, sampledTangent);
    if (sampledTangent.lengthSq() >= 1e-8) tangent.copy(sampledTangent).normalize();
    orientRocketAndAntenna();
  }

  /**
   * Start a spline animation. Starting a new part replaces the current one and
   * teleports the rocket to its first point. If the GLB is loading, it starts
   * as soon as the model is available.
   * @param {object} options
   * @param {(THREE.Vector3|number[])[]} options.points - Control points in world coordinates.
   * @param {number} options.duration - Seconds to travel the entire part.
   * @param {boolean} [options.closed=false] - Connect the last point to the first.
   * @param {boolean} [options.loop=false] - Keep repeating the part.
   * @param {'centripetal'|'chordal'|'catmullrom'} [options.curveType='centripetal']
   * @param {number} [options.tension=0.5] - Used with curveType 'catmullrom'.
   * @returns {THREE.CatmullRomCurve3}
   */
  function moveRocketTrailPart({
    points, duration, closed = false, loop = false,
    curveType = 'centripetal', tension = 0.5
  }) {

    const controlPoints = points.map((point) => {
      const position = point instanceof THREE.Vector3
        ? point.clone()
        : Array.isArray(point) && point.length === 3
          ? new THREE.Vector3(...point)
          : null;
      if (!position || ![position.x, position.y, position.z].every(Number.isFinite)) {
        throw new TypeError('Each trail point must be a finite Vector3 or [x, y, z].');
      }
      return position;
    });

    const curve = new THREE.CatmullRomCurve3(controlPoints, closed, curveType, tension);
    trail = { curve, duration, loop, elapsed: 0 };
    if (model) placeOnTrail(0);
    return curve;
  }

  /** Teleport to a sample loop and play one complete lap when T is pressed. */
  function moveRocketTest() {
    return moveRocketTrailPart({
      points: [
        [5, 2, 0], [2.5, 2, -4], [-2.5, 2, -4],
        [-5, 2, 0], [-2.5, 2, 4], [2.5, 2, 4]
      ],
      duration: 12,
      closed: true
    });
  }

  loader.load(MODEL_PATH, (gltf) => {
    model = gltf.scene;
    antenna = model.getObjectByName('Antenna');
    if (antenna) antennaRestQuaternion = antenna.quaternion.clone();
    else console.warn('Rocket Antenna node not found.');
    model.traverse((object) => {
      if (!object.isMesh) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (material.normalMap) {
          material.normalMap = null;
          material.needsUpdate = true;
        }
      }
    });

    scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 1));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    // Starting position, outside the Moonwalker's path.
    model.position.set(8, 0, 0);
    scene.add(model);
    gltf.scene.scale.set(0.1*gltf.scene.scale.x, 0.1*gltf.scene.scale.y, 0.1 * gltf.scene.scale.z);
    if (trail) placeOnTrail(0);
  }, undefined, (error) => console.error('Rocket loading failed:', error));

  return {
    moveRocketTrailPart,
    moveRocketTest,
    /**
     * Runs once per frame.
     * @param {number} delta - Time since the last frame, in seconds.
     */
    update(delta) {
      if (!model) return;
      if (trail) {
        trail.elapsed += Math.max(0, delta);
        const progress = trail.loop
          ? (trail.elapsed / trail.duration) % 1
          : Math.min(trail.elapsed / trail.duration, 1);
        placeOnTrail(progress);
        if (!trail.loop && progress === 1) trail = null;
      } else {
        orientRocketAndAntenna();
      }
    }
  };
}
