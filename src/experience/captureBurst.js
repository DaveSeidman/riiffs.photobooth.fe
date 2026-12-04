import { photoFaceBoxes } from "./countPhotoFaces.js";
import { withDeadline } from "./withDeadline.js";

const frameLimit = 10;
const burstTimeoutMs = 650;

function nextVideoFrame(video, timeout) {
  return new Promise(resolve => {
    let callback;
    const native = typeof video.requestVideoFrameCallback === "function";
    const previousTime = video.currentTime;
    const timer = setTimeout(() => {
      if (native) video.cancelVideoFrameCallback(callback);
      else cancelAnimationFrame(callback);
      resolve(false);
    }, timeout);
    const ready = () => { clearTimeout(timer); resolve(true); };
    if (native) callback = video.requestVideoFrameCallback(ready);
    else {
      const poll = () => {
        if (video.currentTime !== previousTime) ready();
        else callback = requestAnimationFrame(poll);
      };
      callback = requestAnimationFrame(poll);
    }
  });
}

function faceSharpness(frame, box, sampler) {
  const width = frame.width;
  const height = frame.height;
  const left = Math.max(0, (box.x + .16 * box.width) * width);
  const top = Math.max(0, (box.y + .13 * box.height) * height);
  const cropWidth = Math.min(width - left, .68 * box.width * width);
  const cropHeight = Math.min(height - top, .73 * box.height * height);
  if (cropWidth < 1 || cropHeight < 1) return 0;
  const size = 96;
  sampler.drawImage(frame, left, top, cropWidth, cropHeight, 0, 0, size, size);
  const pixels = sampler.getImageData(0, 0, size, size).data;
  const gray = new Float32Array(size * size);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = .213 * pixels[4*i] + .715 * pixels[4*i+1] + .072 * pixels[4*i+2];
  }
  let energy = 0;
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const i = y * size + x;
      const edge = gray[i-1] + gray[i+1] + gray[i-size] + gray[i+size] - 4 * gray[i];
      energy += edge * edge;
    }
  }
  return energy / (size - 2) ** 2;
}

export function isBetterBurstFrame(candidate, current) {
  // A frame cannot win by losing the hardest face to detect.
  return candidate.faceCount > current.faceCount ||
    (candidate.faceCount > 0 && candidate.faceCount === current.faceCount && candidate.sharpness > current.sharpness);
}

export async function captureBurst(video, getFrame, isCurrent = () => true) {
  const frames = [getFrame()];
  const deadline = performance.now() + burstTimeoutMs;
  while (frames.length < frameLimit && isCurrent()) {
    const remaining = deadline - performance.now();
    if (remaining <= 0 || !(await nextVideoFrame(video, remaining)) || !isCurrent()) break;
    frames.push(getFrame());
  }
  const sample = document.createElement("canvas");
  sample.width = sample.height = 96;
  const sampler = sample.getContext("2d", { willReadFrequently: true });
  let best = { frame: frames[0], faceCount: 0, sharpness: 0 };
  let finished = false;
  await withDeadline(async () => {
    for (const frame of frames) {
      if (finished || !isCurrent()) break;
      const boxes = await photoFaceBoxes(frame, { maxFaces: 6 });
      if (finished || !isCurrent()) break;
      const faces = boxes?.filter(box => box.confidence >= .55) ?? [];
      if (!faces.length) continue;
      const sharpness = Math.min(...faces.map(box => faceSharpness(frame, box, sampler)));
      const candidate = { frame, faceCount: faces.length, sharpness };
      if (isBetterBurstFrame(candidate, best)) best = candidate;
    }
  }, 1500);
  finished = true;
  const blob = await new Promise(resolve => best.frame.toBlob(resolve, "image/jpeg", .94));
  if (!blob) throw new Error("The camera could not capture that frame.");
  return { blob, faceCount: best.faceCount };
}
