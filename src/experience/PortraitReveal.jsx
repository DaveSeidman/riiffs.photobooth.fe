import { useEffect, useRef, useState } from "react";

import { photoFaceBoxes } from "./countPhotoFaces.js";

function mastheadPosition(faces, treatment) {
  const outer = treatment === "blush" ? .48 : .04;
  const positions = [[.26,.025], [outer,.025], [.52-outer,.025], [outer,.76], [.26,.84]];
  if (!faces?.length) return [outer,.76];
  return positions.find(([x,y]) => faces.every(face =>
    face.x + face.width < x-.02 || face.x > x+.5 ||
    face.y + face.height < y-.02 || face.y > y+.12)) ?? null;
}

export default function PortraitReveal({ original, generated, treatment, composed, children }) {
  const source = useRef(), portrait = useRef(), played = useRef(false);
  const [ratio,setRatio] = useState(2/3);
  const [placement,setPlacement] = useState(null);
  const flashSound = useRef(null);
  const [running,setRunning] = useState(false), [complete,setComplete] = useState(false);
  useEffect(() => {
    if (played.current) return;
    let cancelled = false;
    // Decode both images before the pop so the flickers never expose an empty frame.
    Promise.allSettled([source.current?.decode(),portrait.current?.decode()]).then(() => {
      if (cancelled) return;
      played.current = true;
      const image = portrait.current;
      if (image.naturalWidth) {
        setRatio(image.naturalWidth/image.naturalHeight);
        if (!composed) photoFaceBoxes(image).then(faces => {
          if (!cancelled) setPlacement(mastheadPosition(faces,treatment));
        });
      }
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setComplete(true);
      else setRunning(true);
    });
    const sound = flashSound.current;
    return () => { cancelled = true; sound?.pause(); };
  }, [original,generated,treatment,composed]);
  return <div className={`lunar-portrait-reveal ${complete ? "is-developed" : running ? "is-developing" : "is-loading"}`}
    aria-busy={!complete}>
    <audio ref={flashSound} preload="auto" src={`${import.meta.env.BASE_URL}riiffs/reveal-flash-pops.mp3`} />
    <div className="lunar-reveal-images" onAnimationStart={event => {
      if (event.animationName === "lunar-reveal-impact") flashSound.current?.play().catch(() => {});
    }}>
      <div className="mirror-print-frame" style={{"--print-ratio":ratio}}>
      <img ref={source} className="lunar-reveal-source" src={original} alt="" aria-hidden="true" />
      <img crossOrigin="anonymous" ref={portrait} className="lunar-unit lunar-reveal-portrait" src={generated}
        alt="Your cinematic Lunar fragrance campaign portrait"
        onAnimationEnd={event=>{if(event.animationName === "lunar-portrait-develop")setComplete(true);}} />
      {complete && placement && <div className="mirror-print-masthead" style={{left:`${placement[0]*100}%`,top:`${placement[1]*100}%`}}>{children}</div>}
      </div>
    </div>
    <div className="lunar-reveal-flash" aria-hidden="true" />
    <div className="lunar-reveal-grain" aria-hidden="true" />
    {!complete && <div className="lunar-viewfinder" aria-hidden="true">
      <div className="lunar-viewfinder-top">
        <span><b>M</b> <span className="lunar-viewfinder-af">AF-C</span> <span>ϟ</span></span>
        <span>RAW <small>14 BIT</small><svg viewBox="0 0 28 14" className="lunar-viewfinder-battery"><path d="M1 2H23V12H1ZM25 5H27V9H25M5 5V9M10 5V9M15 5V9" /></svg></span>
      </div>
      <svg className="lunar-viewfinder-guides" viewBox="0 0 1000 700" preserveAspectRatio="none">
        <path vectorEffect="non-scaling-stroke" d="M150 125V100H185M815 100H850V125M150 575V600H185M815 600H850V575" />
        <path vectorEffect="non-scaling-stroke" className="lunar-viewfinder-focus" d="M470 340V325H485M515 325H530V340M470 360V375H485M515 375H530V360M493 350H507M500 343V357" />
      </svg>
      <div className="lunar-viewfinder-status">
        <span className="lunar-viewfinder-lock">FOCUS LOCKED</span>
        <span className="lunar-viewfinder-develop">EXPOSURE / DEVELOPING</span>
      </div>
      <div className="lunar-viewfinder-bottom">
        <span>1/250 <span>F1.8</span> <span>ISO 400</span></span>
        <div className="lunar-viewfinder-meter"><span>−2</span><span>−1</span><span>0</span><span>+1</span><span>+2</span><i /></div>
        <span className="lunar-viewfinder-count"><span className="lunar-viewfinder-count-track"><span>001</span><span>002</span><span>003</span></span><small> / LUNAR</small></span>
      </div>
    </div>}
  </div>;
}
