import {useEffect, useRef, useState} from 'react';
import {generationPresentation} from './generationPresentation.js';

export default function GenerationScreen({treatment,elapsed,stage}) {
  const [videoFailed,setVideoFailed]=useState(false);
  const videoRef = useRef(null);
  const {mode,message,caption}=generationPresentation(treatment,elapsed,stage);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.src = `${import.meta.env.BASE_URL}riiffs/${mode}.mp4`;
    let active = true;
    video.muted = false;
    video.play().catch(error => {
      if (!active) return;
      if (error.name !== 'NotAllowedError') { setVideoFailed(true); return; }
      video.muted = true;
      video.play().catch(() => { if (active) setVideoFailed(true); });
    });
    return () => {
      active = false;
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [mode,videoFailed]);
  const poster = `${import.meta.env.BASE_URL}riiffs/${mode}-poster.webp`;
  return <section className={`generation-screen generation-screen--${mode}`} aria-label={`Creating your Lunar ${mode} portrait`}>
    <div className="generation-film">
      {videoFailed ? <img src={poster} alt="" /> : <video ref={videoRef} poster={poster}
        loop playsInline preload="none" aria-hidden="true"
        onError={()=>setVideoFailed(true)} />}
    </div>
    <div className="generation-footer">
      <p className="generation-message" role="status" aria-live="polite" aria-atomic="true">{message}</p>
      <div className="generation-progress" role="progressbar" aria-label="Portrait generation"
        aria-valuetext={caption}>
        <span />
      </div>
      <p className="generation-caption" role="status">{caption}</p>
    </div>
  </section>;
}
