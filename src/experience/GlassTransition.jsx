import { useLayoutEffect, useState } from "react";
import cornerMap from "./assets/glass-corner.png?inline";
import "./glassTransition.css";

const directions = ["right", "down", "left", "up", "down", "right", "up", "left"];

export default function GlassTransition({sequence, returning, treatment, kind, onMidpoint, onFinish}) {
  const [finished, setFinished] = useState(false);
  const [index] = useState(() => sequence.current);
  useLayoutEffect(() => { sequence.current = index + 1; }, [sequence,index]);
  if (finished) return null;
  return <div className="glass-transition" data-direction={directions[index % directions.length]} data-kind={kind} data-returning={returning} data-scent={treatment} aria-hidden="true">
    <svg className="glass-transition-filter" width="0" height="0" focusable="false">
      <defs>
        <filter id="booth-glass-corner" x="0" y="0" width="100%" height="100%" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
          <feImage href={cornerMap} preserveAspectRatio="none" x="0" y="0" width="1" height="1" result="surface" />
          <feDisplacementMap in="SourceGraphic" in2="surface" scale=".34" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
    {onMidpoint && <span className="glass-transition-midpoint" onAnimationEnd={onMidpoint} />}
    <div className="glass-transition-pane" onAnimationEnd={() => { setFinished(true); onFinish(); }}>
      <div className="glass-transition-shell glass-transition-shell--cap">
        <div className="glass-transition-face" />
      </div>
      <div className="glass-transition-shell glass-transition-shell--base">
        <div className="glass-transition-face" />
      </div>
    </div>
  </div>;
}
