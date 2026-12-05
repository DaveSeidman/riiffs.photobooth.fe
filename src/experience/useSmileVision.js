import { useRef, useState } from "react";
import { useFaceWorker } from "./useFaceWorker.js";

const emptySample = {scores:[], centers:[], timestamp:0, status:"loading"};

function drawFraming(context, video, wide) {
  const aspect = wide ? video.videoWidth / video.videoHeight : innerWidth / innerHeight;
  const w = Math.min(video.videoWidth, video.videoHeight * aspect), h = w / aspect;
  const width = Math.max(1, Math.min(640, Math.round(640 * aspect)));
  const height = Math.max(1, Math.round(width / aspect));
  const canvas = context.canvas;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  context.drawImage(video, (video.videoWidth-w)/2, (video.videoHeight-h)/2, w,h,0,0,width,height);
}

export function useSmileVision(videoRef, cameraLive, active, wide = false) {
  const [sample,setSample] = useState(emptySample);
  const latest = useRef(sample);
  function publish(value) { latest.current = value; setSample(value); }
  useFaceWorker(videoRef, cameraLive, active, "smile-worker.js", {
    draw: (context, video) => drawFraming(context, video, wide),
    onFaces: data => publish({...data,status:"ready"}),
    onError: () => publish({...emptySample,status:"unavailable"}),
  });
  return {sample,latest};
}
