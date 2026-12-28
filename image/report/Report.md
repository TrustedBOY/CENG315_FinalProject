# Topic: Space Exploration

### Students: Yiğit Delikan (24050111038), Amirhossein Saebi 24050141029

We separated the robots' animation code from the main script so that each student could work on a different part. `rocket.js` controls the Rocket, while `moonwalker.js` controls the Moonwalker; the Rocket also uses the Moonwalker's position to orient its body and antenna. A night sky and Moon-like ground complete the scene. To run the project, start a local server with `python3 -m http.server 8000`, then open `http://localhost:8000` in your browser. Approximately 16-20 hours spent in total from creation of models to deployment in 3JS..

## Creation of Blender Objects

### Rocket.glb (Yiğit)

1) We used simple geometric shapes to build the rocket body. The legs were more difficult: We tried a Mirror modifier, but mirroring the leg across multiple axes did not work as We intended, so we modeled one leg separately, duplicated it, and joined the copies to the body.
2) We poked some faces, including those at the bottom of the rocket, and used loop cuts to make the glass panels. These changes gave the rocket body its final geometry.
3) We created the antenna's initial mesh as a starting shape.
4) We marked seams on the rocket body, but we left most UV islands as they were because we used repeating tile textures. We adjusted the glass panels' UV islands to fit their texture image.
5) We used different textures for the rocket fuel, body, tip, and legs. we also textured the antenna, although we did not mark seams on it.
6) We adjusted the antenna texture and its bump and displacement settings, then made the final geometry changes. The screenshot shows the model with three lights in the Blender scene.

### Moonwalker.glb (Amir)

1) We used simple shapes to build the body, head, antenna, and one leg made of an upper part, a round knee, and a pointed lower part. At first these were only separate objects in a collection, so they did not move together.
2) We set the origin of the upper leg at the hip and the origin of the knee at its center, then parented the parts in the order body, upper leg, knee, and lower leg. This lets each leg swing from the hip and bend at the knee.
3) We duplicated the finished leg three times and placed the copies around the body. The feet were below ground level, so we added an Empty named Moonwalker as the root object and used it to raise the robot.
4) We exported the model and imported it again as a test. The knees and lower legs were stretched because of non-uniform scale, so we applied the scale to all parts and exported it again.
5) We unwrapped the body and used image textures with color, roughness, and normal maps: rusty metal for the body, onyx for the head, and metal for the legs. We also added my initials, A.S., to the head.

### Ground.glb (Amir)

1) We started with a plane and added a circle as a guide for the Moonwalker's path. The plane was smaller than the circle, so we resized it to 30 x 30 meters and applied the scale.
2) We subdivided the plane to get enough geometry, then used proportional editing to shape the craters and hills. We kept the walking path flat because the Moonwalker moves at a fixed height.
3) We added a surface texture, but it appeared only once and looked stretched across the large plane. We scaled up the UVs so the texture repeats, then exported only the ground object.

## The scripts

### main.js

1) We use `main.js` to set up the scene, camera, renderer, lights, and ground; `applySky` changes the background and reflections between three HDRI images, keeping the current one if the next has not loaded yet.
2) We use `createMoonwalker` and `createRocket` to add the robots with one shared model loader, and pass the Moonwalker to the rocket so it can face it; both are stored in the `robots` list, and `animate` calls `update` on each one every frame with the same time value.
3) We use one `keydown` listener for the controls: Q, W, and E run the rocket's test loop, landing, and takeoff; A, S, and D start or stop the Moonwalker, change its speed, and turn its antenna signal on or off; H changes the sky, 1 resets the camera, and 2 starts or stops the camera tour.
4) We use `updateCamera` to move the camera along a closed Catmull–Rom spline during the tour or let the user control it, and `resize` to keep the view matched to the window size.

### rocket.js

1) We use `createRocket` to load and prepare the model and expose its controls; `moveRocketTrailPart` creates a Catmull–Rom spline from given points, `moveRocketTest` supplies a repeating test loop, and `trailProgress`, `placeOnTrail`, and `update` advance the model along that loop each frame.
2) We use `bodyOrientationAt` to build an orientation with the nose along the trail tangent and the antenna side toward the Moonwalker; `faceRocketBodyToMoonwalker` applies it to the body, `faceAntennaToMoonwalker` aims the antenna separately, and `orientRocketAndAntenna` calls both.
3) We use `parkRocket` and `resumeRocket` to start landing and takeoff at the saved trail position; `groundHeightAtCurrentPosition` and `applyParkedPose` handle the ground position, while `quadraticEaseInOut`, `advancePhase`, and `updateTransition` control the vertical motion and rotation between states.

### moonwalker.js

1) We use `createMoonwalker` to load the model, store the resting poses of the legs and antenna, and define a closed Catmull–Rom spline through four points; it returns the robot's controls, an `update` function that runs every frame, and `getPosition`, which the rocket uses to face the Moonwalker.
2) We use `updateWalk` to advance the model along the spline and turn it toward a point slightly ahead; a 90-degree correction is applied because the model's front does not match the axis used by `lookAt`.
3) We use `moveLeg` to rotate one leg from its resting pose, with a sine wave for the swing and a lift only during the forward half of the step; `updateLegs` moves the diagonal pairs half a cycle apart to create the walk.
4) We use `toggleWalking` to start or stop the robot, `changeSpeed` to switch between normal and double speed for both the path and the legs, and `toggleSignal` to turn on the antenna movement, which `updateAntenna` animates even when the robot is standing still.

![1798488885037](image/report/1798488885037.png)

![1798488969465](image/report/1798488969465.png)

![1798489039369](image/report/1798489039369.png)
