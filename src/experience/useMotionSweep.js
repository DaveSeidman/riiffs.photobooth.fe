import { useEffect, useRef } from "react";
import { downsample, grayscale, trackPoint } from "../lib/opticalFlow.js";

export function useMotionSweep(videoRef, facesRef, active, onSweep) {
  const callback = useRef(onSweep);
  callback.current = onSweep;
  useEffect(() => {
    if (!active) return;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    let previous, lastFace, streak = 0, direction = 0, travel = 0, cooldown = 0;
    const sample = () => {
      const video = videoRef.current;
      const face = facesRef.current[0];
      if (document.hidden || !video?.videoWidth || !face) {
        previous = null;
        streak = 0;
        return;
      }
      const width = 96;
      const height = Math.max(24, Math.round(width * video.videoHeight / video.videoWidth));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        previous = null;
      }
      const center = face.x + face.width / 2;
      context.drawImage(video, 0, 0, width, height);
      const current = grayscale(context.getImageData(0, 0, width, height).data);
      const prior = previous;
      previous = current;
      const headMotion = lastFace == null ? 0 : Math.abs(center - lastFace);
      lastFace = center;
      if (!prior || performance.now() < cooldown || headMotion > .025) {
        streak = 0;
        return;
      }
      const pyramid = { previous: downsample(prior, width, height), current: downsample(current, width, height) };
      const shoulder = Math.min(.78, face.y + face.height * 1.2);
      const vectors = [];
      for (const dy of [-.08, .06]) {
        for (const dx of [-.18, -.075, .075, .18]) {
          const flow = trackPoint(prior, current, width, height, (center + dx) * width, (shoulder + dy) * height, pyramid);
          if (flow.confidence > .13 && Math.abs(flow.x) > 1.4 && Math.abs(flow.x) > 1.25 * Math.abs(flow.y)) vectors.push(flow);
        }
      }
      const left = vectors.filter(flow => flow.x < 0);
      const right = vectors.filter(flow => flow.x > 0);
      const coherent = left.length > right.length ? left : right;
      if (coherent.length < 2 || coherent.length <= vectors.length / 2) {
        streak = 0;
        return;
      }
      const speed = coherent.reduce((sum, flow) => sum + flow.x, 0) / coherent.length;
      const nextDirection = -Math.sign(speed); // The guest sees the mirrored feed.
      if (!streak || direction !== nextDirection) {
        streak = 0;
        travel = 0;
      }
      direction = nextDirection;
      streak++;
      travel += Math.abs(speed);
      if (streak < 3 || travel < 7) return;
      cooldown = performance.now() + 1800;
      streak = 0;
      callback.current({direction, tilt: .065 * direction});
    };
    const timer = setInterval(sample, 100);
    return () => clearInterval(timer);
  }, [videoRef, facesRef, active]);
}
