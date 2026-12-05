import { useCallback, useEffect, useRef, useState } from "react";
import { useFaceWorker } from "./useFaceWorker.js";
import { withDeadline } from "./withDeadline.js";
import { countPhotoFaces } from "./countPhotoFaces.js";
import { captureBurst } from "./captureBurst.js";

export function usePortraitCamera(previewActive = false) {
  const videoRef = useRef(null),
    stream = useRef(null),
    version = useRef(0),
    urlRef = useRef(null);
  const facesRef = useRef([]);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState("Connecting camera…"),
    [error, setError] = useState(""),
    [photo, setPhoto] = useState(null),
    [detected, setDetected] = useState(0);
  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);
  const start = useCallback(async () => {
    const id = ++version.current;
    setError("");
    setStatus("Connecting camera…");
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error("Camera access needs localhost or HTTPS.");
      const media = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1600 },
          height: { ideal: 1200 },
        },
        audio: false,
      });
      if (id !== version.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stop();
      stream.current = media;
      videoRef.current.srcObject = media;
      await videoRef.current.play();
      if (id === version.current) setStatus("Live camera");
    } catch (e) {
      if (id === version.current) {
        stop();
        setStatus("Camera unavailable");
        setError(
          e.name === "NotAllowedError"
            ? "Allow camera access to continue."
            : e.message,
        );
      }
    }
  }, [stop]);
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void start();
    });
    return () => {
      cancelled = true;
      version.current++;
      stop();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, [start, stop]);
  const tracking = status === "Live camera" && !photo && !previewActive;
  const candidate = useRef({count:0, repeats:0});
  useEffect(() => {
    if (tracking) {
      candidate.current = {count:0, repeats:0};
      facesRef.current = [];
      setDetected(0);
    }
  }, [tracking]);
  useFaceWorker(videoRef, status === "Live camera", tracking, "portrait-worker.js", {
    draw(context,video) {
      const width = Math.min(640,video.videoWidth);
      const height = Math.round(width*video.videoHeight/video.videoWidth);
      const canvas = context.canvas;
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      context.drawImage(video,0,0,width,height);
    },
    onFaces({faces}) {
      facesRef.current = faces;
      const n = faces.length;
      const previous = candidate.current;
      candidate.current = {count:n,repeats:previous.count === n ? previous.repeats+1 : 1};
      if (candidate.current.repeats >= 3) setDetected(n);
    },
    onError() { facesRef.current = []; setDetected(0); },
  });
  const capture = async (isCurrent, { wide = false } = {}) => {
    const video = videoRef.current;
    if (!video?.videoWidth) throw new Error("Enable the camera first.");
    const wideWidth = Math.min(1600, video.videoWidth);
    const height = wide ? Math.round(wideWidth * video.videoHeight / video.videoWidth) : 1600;
    const width = wide ? wideWidth : Math.round(height * window.innerWidth / window.innerHeight);
    const target = width / height;
    const w = wide ? video.videoWidth : Math.min(video.videoWidth, video.videoHeight * target);
    const h = wide ? video.videoHeight : w / target;
    const x = (video.videoWidth - w) / 2;
    const y = (video.videoHeight - h) / 2;
    return captureBurst(video, () => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      context.translate(width, 0);
      context.scale(-1, 1);
      context.drawImage(video, x, y, w, h, 0, 0, width, height);
      return canvas;
    }, isCurrent);
  };
  const setCaptured = (blob, peopleCount = detected || undefined, sourceBlob = blob) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = URL.createObjectURL(blob);
    setPhoto({ sourceBlob, url: urlRef.current, peopleCount });
    setError("");
  };
  const upload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const bitmap = await createImageBitmap(file);
      bitmap.close();
      const faces = await withDeadline(() => countPhotoFaces(file), 2500);
      const peopleCount = faces > 0 ? Math.min(4,faces) : undefined;
      setCaptured(file, peopleCount);
      return peopleCount;
    } catch {
      setError("Please choose a JPG, PNG or WebP photo.");
    } finally { setUploading(false); }
  };
  const retake = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setPhoto(null);
  };
  return {
    videoRef,
    facesRef,
    status,
    error,
    photo,
    uploading,
    detected,
    start,
    capture,
    setCaptured,
    upload,
    retake,
  };
}
