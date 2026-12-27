import * as THREE from 'three';

// ---------------------------------------------------------------
// Settings
// ---------------------------------------------------------------

const MODEL_PATH = '../assets/models/Rocket.glb'; // Relative to index.html.
const WORLD_UP = new THREE.Vector3(0, 1, 0);

/**
 * Creates the rocket.
 * @param {THREE.Scene} scene - Scene that the robot is added to.
 * @param {GLTFLoader} loader - Shared model loader.
 * @returns {object} Controller with update, moveRocketTrailPart, and moveRocketTest.
 */
export function createRocket(scene, loader) {
  let model = null; // Stays null until the file has loaded.
  let trail = null;
  const tangent = new THREE.Vector3();
  const frameUp = new THREE.Vector3();
  const frameRight = new THREE.Vector3();
  const frameMatrix = new THREE.Matrix4();

  /** Position the whole model on its active spline and point the nose forward. */
  function placeOnTrail(progress) {
    trail.curve.getPointAt(progress, model.position);
    trail.curve.getTangentAt(progress, tangent);
    if (tangent.lengthSq() < 1e-8) return;
    tangent.normalize();

    // Keep the model's local +Z side upright on an XZ trail, avoiding roll.
    frameUp.copy(WORLD_UP).addScaledVector(tangent, -WORLD_UP.dot(tangent));
    if (frameUp.lengthSq() < 1e-8) {
      frameUp.set(0, 0, 1).addScaledVector(tangent, -tangent.z);
    }
    frameUp.normalize();
    frameRight.crossVectors(tangent, frameUp).normalize();
    // The GLB's nose is local +Y, so the second basis vector is the tangent.
    frameMatrix.makeBasis(frameRight, tangent, frameUp);
    model.quaternion.setFromRotationMatrix(frameMatrix);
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
    if (!Array.isArray(points) || points.length < (closed ? 3 : 2)) {
      throw new TypeError('A trail needs at least two points, or three when closed.');
    }
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new RangeError('Trail duration must be a positive number of seconds.');
    }
    if (!['centripetal', 'chordal', 'catmullrom'].includes(curveType)) {
      throw new RangeError('Unknown Catmull-Rom curve type.');
    }
    if (!Number.isFinite(tension)) {
      throw new RangeError('Trail tension must be finite.');
    }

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
    // TODO: find the movable parts with model.getObjectByName('PartName').
  }, undefined, (error) => console.error('Rocket loading failed:', error));

  return {
    moveRocketTrailPart,
    moveRocketTest,
    /**
     * Runs once per frame.
     * @param {number} delta - Time since the last frame, in seconds.
     */
    update(delta) {
      if (!model || !trail) return;
      trail.elapsed += Math.max(0, delta);
      const progress = trail.loop
        ? (trail.elapsed / trail.duration) % 1
        : Math.min(trail.elapsed / trail.duration, 1);
      placeOnTrail(progress);
      if (!trail.loop && progress === 1) trail = null;
    }
  };
}
