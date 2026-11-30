import { useLayoutEffect, useRef } from "react";

export default function CapturedPrint({src, pulledBack, retaking}) {
  const print = useRef(null);
  const pullback = useRef(null);
  useLayoutEffect(() => {
    const image = print.current;
    if (!pulledBack || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const pullBack = () => {
      const rect = image.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const scale = Math.min(innerWidth / rect.width, innerHeight / rect.height);
      const dx = innerWidth / 2 - rect.left - rect.width / 2;
      const dy = innerHeight / 2 - rect.top - rect.height / 2;
      pullback.current = image.animate([
        {transform:`translate(${dx}px, ${dy}px) scale(${scale})`},
        {transform:"none"},
      ], {duration:1050, easing:"cubic-bezier(.2,.75,.18,1)", fill:"both"});
    };
    if (image.complete && image.naturalWidth) pullBack();
    else image.addEventListener("load", pullBack, {once:true});
    return () => { image.removeEventListener("load", pullBack); pullback.current?.cancel(); pullback.current = null; };
  }, [pulledBack,src]);
  useLayoutEffect(() => {
    if (retaking && pullback.current) {
      pullback.current.updatePlaybackRate(-1050 / 650);
      pullback.current.play();
    }
  }, [retaking]);
  return <div className="mirror-photo-carrier">
    <div className="mirror-print-slot" data-settled={pulledBack}>
      <img ref={print} className="lunar-captured-photo" src={src} alt="Your captured photo" />
    </div>
  </div>;
}
