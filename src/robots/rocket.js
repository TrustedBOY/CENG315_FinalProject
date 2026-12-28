import * as THREE from 'three';

// ---------------------------------------------------------------
// Settings
// ---------------------------------------------------------------

const MODEL_PATH = '../assets/models/Rocket.glb'; // Relative to index.html.
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const WORLD_FORWARD = new THREE.Vector3(0, 0, 1);
const WORLD_DOWN = new THREE.Vector3(0, -1, 0);
const VERTICAL_DURATION = 1.2;
const ROTATION_DURATION = 0.6;
const PHASE = Object.freeze({
  FOLLOWING: 'following',
  LAND_ROTATING: 'landRotating',
  LAND_DESCENDING: 'landDescending',
  PARKED: 'parked',
  RESUME_ASCENDING: 'resumeAscending',
  RESUME_ROTATING: 'resumeRotating'
});

// The dish's forward direction in Antenna's mesh coordinates (from its normals).
const ANTENNA_FORWARD = new THREE.Vector3(-0.676, -0.514, 0.529).normalize();

/**
 * Creates the rocket.
 * @param {THREE.Scene} scene - Scene that the robot is added to.
 * @param {GLTFLoader} loader - Shared model loader.
 * @param {object} moonwalker - Controller exposing getPosition(target).
 * @returns {object} Controller for trail movement and parking.
 */
export function createRocket(scene, loader, moonwalker) {
  let model = null; // Stays null until the file has loaded.
  let antenna = null;
  let antennaRestQuaternion = null;
  let trail = null;
  let phase = PHASE.FOLLOWING;
  let phaseElapsed = 0;
  let verticalStartY = 0;
  let verticalEndY = 0;
  const groundRaycaster = new THREE.Raycaster();
  const groundRayOrigin = new THREE.Vector3();
  const savedTrailPosition = new THREE.Vector3();
  const phaseStartQuaternion = new THREE.Quaternion();
  const trailTargetQuaternion = new THREE.Quaternion();
  const uprightQuaternion = new THREE.Quaternion();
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

  /** Compute the body's trail orientation at a given position. */
  function bodyOrientationAt(position, result) {
    towardMoonwalker.set(0, 0, 0);
    if (moonwalker?.getPosition(moonwalkerPosition)) {
      towardMoonwalker.copy(moonwalkerPosition).sub(position);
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
    result.setFromRotationMatrix(frameMatrix);
  }

  /** Roll the rocket body toward the Moonwalker while its nose follows the trail. */
  function faceRocketBodyToMoonwalker() {
    model.getWorldPosition(rocketPosition);
    bodyOrientationAt(rocketPosition, model.quaternion);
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

  function trailProgress() {
    return trail.loop
      ? (trail.elapsed / trail.duration) % 1
      : Math.min(trail.elapsed / trail.duration, 1);
  }

  function quadraticEaseInOut(t) {
    return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
  }

  function advancePhase(delta, duration) {
    phaseElapsed = Math.min(phaseElapsed + Math.max(0, delta), duration);
    return phaseElapsed / duration;
  }

  /** Find the terrain height beneath the rocket without changing its X/Z. */
  function groundHeightAtCurrentPosition() {
    const ground = scene.getObjectByName('Moon_Ground');
    if (!ground) return 0;
    ground.updateWorldMatrix(true, true);
    groundRayOrigin.set(model.position.x, 1000, model.position.z);
    groundRaycaster.set(groundRayOrigin, WORLD_DOWN);
    const hits = groundRaycaster.intersectObject(ground, true);
    return hits.length > 0 ? hits[0].point.y : 0;
  }

  /** Used when J is pressed before the rocket model has loaded. */
  function applyParkedPose() {
    if (!model) return;
    model.position.y = groundHeightAtCurrentPosition();
    model.quaternion.copy(uprightQuaternion);
  }

  /** Freeze trail time and begin rotating upright before descending. */
  function parkRocket() {
    if (phase === PHASE.PARKED || phase === PHASE.LAND_ROTATING ||
        phase === PHASE.LAND_DESCENDING) return;
    if (!model) {
      phase = PHASE.PARKED;
      return;
    }
    phaseStartQuaternion.copy(model.quaternion);
    phaseElapsed = 0;
    phase = PHASE.LAND_ROTATING;
  }

  /** Rise to the saved trail point, then rotate back toward its tangent. */
  function resumeRocket() {
    if (!trail || phase === PHASE.FOLLOWING ||
        phase === PHASE.RESUME_ASCENDING || phase === PHASE.RESUME_ROTATING) return;
    if (!model) {
      phase = PHASE.FOLLOWING;
      return;
    }
    trail.curve.getPointAt(trailProgress(), savedTrailPosition);
    verticalStartY = model.position.y;
    verticalEndY = savedTrailPosition.y;
    phaseElapsed = 0;
    phase = PHASE.RESUME_ASCENDING;
  }

  /** Advance the current landing or resuming stage by one frame. */
  function updateTransition(delta) {
    if (phase === PHASE.LAND_ROTATING) {
      const t = advancePhase(delta, ROTATION_DURATION);
      model.quaternion.slerpQuaternions(phaseStartQuaternion, uprightQuaternion, t);
      faceAntennaToMoonwalker();
      if (t === 1) {
        verticalStartY = model.position.y;
        verticalEndY = groundHeightAtCurrentPosition();
        phaseElapsed = 0;
        phase = PHASE.LAND_DESCENDING;
      }
    } else if (phase === PHASE.LAND_DESCENDING) {
      const t = quadraticEaseInOut(advancePhase(delta, VERTICAL_DURATION));
      model.position.y = verticalStartY + (verticalEndY - verticalStartY) * t;
      if (phaseElapsed === VERTICAL_DURATION) phase = PHASE.PARKED;
    } else if (phase === PHASE.RESUME_ASCENDING) {
      const t = quadraticEaseInOut(advancePhase(delta, VERTICAL_DURATION));
      model.position.y = verticalStartY + (verticalEndY - verticalStartY) * t;
      if (phaseElapsed === VERTICAL_DURATION) {
        phaseStartQuaternion.copy(model.quaternion);
        phaseElapsed = 0;
        phase = PHASE.RESUME_ROTATING;
      }
    } else if (phase === PHASE.RESUME_ROTATING) {
      const t = advancePhase(delta, ROTATION_DURATION);
      const progress = trailProgress(); // trail.elapsed stays frozen until this stage ends.
      trail.curve.getTangentAt(progress, sampledTangent);
      if (sampledTangent.lengthSq() >= 1e-8) tangent.copy(sampledTangent).normalize();
      bodyOrientationAt(savedTrailPosition, trailTargetQuaternion);
      model.quaternion.slerpQuaternions(phaseStartQuaternion, trailTargetQuaternion, t);
      faceAntennaToMoonwalker();
      if (t === 1) {
        phase = PHASE.FOLLOWING;
        placeOnTrail(progress);
      }
    }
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
    phase = PHASE.FOLLOWING;
    if (model) placeOnTrail(0);
    return curve;
  }

  /** Teleport to a sample loop and keep circling when T is pressed. */
  function moveRocketTest() {
    return moveRocketTrailPart({
      points: [
        [15, 12, 0], [7.5, 12, -12], [-7.5, 12, -12],
        [-15, 12, 0], [-7.5, 12, 12], [7.5, 12, 12]
      ],
      duration: 12,
      closed: true,
      loop: true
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
    if (phase === PHASE.PARKED) applyParkedPose();
    else if (trail) placeOnTrail(trailProgress());
  }, undefined, (error) => console.error('Rocket loading failed:', error));

  return {
    moveRocketTrailPart,
    moveRocketTest,
    parkRocket,
    resumeRocket,
    
    /**
     * Runs once per frame.
     * @param {number} delta - Time since the last frame, in seconds.
     */
    update(delta) {
      if (!model) return;
      if (phase !== PHASE.FOLLOWING) {
        updateTransition(delta);
        return;
      }
      if (trail) {
        trail.elapsed += Math.max(0, delta);
        const progress = trailProgress();
        placeOnTrail(progress);
        if (!trail.loop && progress === 1) trail = null;
      } else {
        orientRocketAndAntenna();
      }
    }
  };
}
