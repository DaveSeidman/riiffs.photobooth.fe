import { useEffect, useRef, useState } from "react";
import { createArmSweepDetector } from "./armSweep.js";
import { useFaceWorker } from "./useFaceWorker.js";

export function useArmSweep(videoRef, cameraLive, active, onSweep) {
  const detect = useRef(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    detect.current = createArmSweepDetector();
    if (!cameraLive) setReady(false);
  }, [cameraLive, active]);
  useFaceWorker(videoRef, cameraLive, active, "sweep-worker.js", {
    interval: 160,
    draw(context, video) {
      const target = window.innerWidth / window.innerHeight;
      const width = Math.min(video.videoWidth, video.videoHeight * target);
      const height = width / target;
      const canvasWidth = Math.round(320 * Math.min(1, target));
      const canvasHeight = Math.round(320 * Math.min(1, 1 / target));
      if (context.canvas.width !== canvasWidth || context.canvas.height !== canvasHeight) {
        context.canvas.width = canvasWidth;
        context.canvas.height = canvasHeight;
      }
      context.drawImage(video, (video.videoWidth-width)/2, (video.videoHeight-height)/2,
        width, height, 0, 0, canvasWidth, canvasHeight);
    },
    onFaces({arms,timestamp}) {
      setReady(true);
      const direction = detect.current?.(arms, timestamp);
      if (direction) onSweep(direction);
    },
    onError() { setReady(false); },
  });
  return ready;
}
