importScripts('./vision_bundle.js');

let landmarker;
self.onmessage = async ({data}) => {
  if (data.type === 'init') {
    try {
      const files = await Vision.FilesetResolver.forVisionTasks(new URL('./wasm', self.location.href).href);
      landmarker = await Vision.PoseLandmarker.createFromOptions(files, {
        baseOptions: {modelAssetPath:new URL('./pose-landmarker-lite.task',self.location.href).href,delegate:'CPU'},
        runningMode:'VIDEO', numPoses:2,
      });
      self.postMessage({type:'ready'});
    } catch(error) { self.postMessage({type:'error',message:error.message}); }
    return;
  }
  if (data.type !== 'frame') return;
  try {
    const {landmarks} = landmarker.detectForVideo(data.bitmap, data.timestamp);
    const arms = landmarks.flatMap(points => [[11,15],[12,16]].flatMap(([shoulderIndex,wristIndex]) => {
      const shoulder = points[shoulderIndex], wrist = points[wristIndex];
      if (Math.min(shoulder.visibility, wrist.visibility) < .6 || Math.abs(wrist.y - shoulder.y) > .22) return [];
      // The booth mirrors the camera, so x increases toward the viewer's right.
      return [{side:wristIndex, x:1-wrist.x, y:wrist.y, shoulderX:1-shoulder.x, shoulderY:shoulder.y}];
    }));
    self.postMessage({type:'faces', arms, timestamp:data.timestamp});
  } catch(error) { self.postMessage({type:'error',message:error.message}); }
  finally { data.bitmap.close(); }
};
