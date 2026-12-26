import * as THREE from 'three';

// ---------------------------------------------------------------
// Settings
// ---------------------------------------------------------------

const MODEL_PATH = '../assets/models/Rocket.glb'; // Relative to index.html.

/**
 * Creates the rocket.
 * @param {THREE.Scene} scene - Scene that the robot is added to.
 * @param {GLTFLoader} loader - Shared model loader.
 * @returns {{ update: function(number): void }} Object updated every frame.
 */
export function createRocket(scene, loader) {
  let model = null; // Stays null until the file has loaded.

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
    // TODO: find the movable parts with model.getObjectByName('PartName').
  }, undefined, (error) => console.error('Rocket loading failed:', error));

  // TODO: create the rocket's own Catmull-Rom spline here.
  // TODO: add the rocket's own key here. A and C are used by the camera.

  return {
    /**
     * Runs once per frame.
     * @param {number} delta - Time since the last frame, in seconds.
     */
    update(delta) {
      // Skip if the model is still loading.
      if (!model) return;

      // TODO: animate the rocket here.
    }
  };
}
