CENG 315 - Assignment 5-6 | Three.js Starter Scene

1. Extract the ZIP file into a folder.
2. Open a terminal in that folder and run:
       python3 -m http.server 8000
   On Windows, you can also use: py -m http.server 8000
3. Open http://localhost:8000/ in a modern browser.
   Internet access is required to load Three.js from the CDN.
   Do not open index.html directly from the file system.
4. Drag to orbit the camera and scroll to zoom. You should see a
   static model consisting of three colored boxes on a flat ground.

CAMERA EXAMPLE
- Press C to stop the tour and reset the camera to its initial view.
- Press A to start or stop a looping Catmull-Rom camera tour.
- The camera follows a closed curve while looking at the scene center.
- Inspect cameraPath and the render loop in main.js for the example.
- OrbitControls is available when the tour is stopped.

USING YOUR BLENDER MODELS
- Keep independently movable components as separate objects.
- Give them meaningful, unique names in Blender and set their origins
  appropriately (for example, the center of a wheel).
- Export using File > Export > glTF 2.0, with glTF Binary (.glb).
- Copy the exported file into this folder and adapt the loader example
  in main.js. Repeat for the other group members' models.
- Open the browser developer console to inspect the loaded model and
  check for errors. The example has named nodes Base, Body and Top.

YOUR TASK
Replace the example model with your own models. Modify the scene to
suit your theme. Implement the animation, Catmull-Rom splines, texture
and interaction requirements described in the assignment PDF.
The example model is only for testing and is not a submission asset.
The provided camera controls and spline tour do not satisfy the
assignment interaction or spline requirements. Implement your own.

Three.js version: r170 (loaded from jsDelivr).
