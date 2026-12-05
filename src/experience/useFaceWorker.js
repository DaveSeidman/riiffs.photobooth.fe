import { useEffect, useLayoutEffect, useRef } from "react";

// Keep each model in its worker for the camera session. Only the live scene
// needs new frames, and a frame from a previous phase must never trigger capture.
export function useFaceWorker(videoRef, cameraLive, active, filename, {draw, onFaces, onError, interval = 125}) {
  const handlers = useRef(null);
  handlers.current = {draw, onFaces, onError};
  const phase = useRef({active, version:0});
  useLayoutEffect(() => { phase.current = {active, version:phase.current.version + 1}; }, [active]);

  useEffect(() => {
    if (!cameraLive) return;
    const worker = new Worker(`${import.meta.env.BASE_URL}vision/${filename}`);
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    let pending = null, timer, closed = false;
    async function tick() {
      const video = videoRef.current;
      if (closed || pending !== null || !phase.current.active || document.hidden || video?.paused || !video?.videoWidth) return;
      pending = phase.current.version;
      try {
        handlers.current.draw(context,video);
        const bitmap = await createImageBitmap(canvas);
        if (closed || phase.current.version !== pending) {
          bitmap.close();
          pending = null;
          return;
        }
        worker.postMessage({type:"frame",bitmap,timestamp:performance.now()}, [bitmap]);
      } catch { pending = null; }
    }
    const stop = () => { closed = true; clearInterval(timer); worker.terminate(); };
    const fail = () => { if (!closed) { stop(); handlers.current.onError(); } };
    worker.onmessage = ({data}) => {
      if (closed) return;
      if (data.type === "ready") { timer = setInterval(tick,interval); void tick(); }
      if (data.type === "error") fail();
      if (data.type === "faces") {
        if (pending === phase.current.version && phase.current.active) handlers.current.onFaces(data);
        pending = null;
      }
    };
    worker.onerror = fail;
    worker.postMessage({type:"init"});
    return stop;
  }, [videoRef, cameraLive, filename, interval]);
}
