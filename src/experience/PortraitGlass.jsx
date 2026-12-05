import { Component, Suspense, useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { VideoTexture, SRGBColorSpace } from "three";
import FragranceDisplays from "./FragranceBottle.jsx";
import GlassScene from "../glass/GlassScene.jsx";
import BoothPostprocessing from "../glass/BoothPostprocessing.jsx";
import { glassDefaults } from "../glass/settings.js";
import { useSelfieVision } from "./useSelfieVision.js";

class GlassBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() { this.props.onFailure?.(); }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
export default function PortraitGlass({
  videoRef,
  facesRef,
  captureRef,
  visible,
  displays,
  displayPhoto,
  onDisplaysReady,
  onScentChange,
  onFailure,
  cameraLive,
  freeze,
  recede,
  retaking,
  settings = glassDefaults,
}) {
  const motionInfo = useRef({rear:0,focusDistance:8});
  const [source, setSource] = useState(null);
  const [displayDpr, setDisplayDpr] = useState(1);
  useEffect(() => {
    if (!displays) return;
    const update = () => setDisplayDpr(Math.min(1, 2560 / Math.max(window.innerWidth, window.innerHeight)));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [displays]);
  const vision = useSelfieVision(videoRef, cameraLive && (settings.segmentation ?? true), settings, visible);
  useEffect(() => {
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    const texture = new VideoTexture(video);
    texture.colorSpace = SRGBColorSpace;
    setSource({
      texture,
      width: video.videoWidth,
      height: video.videoHeight,
      mirror: true,
    });
    return () => texture.dispose();
  }, [videoRef,cameraLive]);
  if (!source && !displays) return null;
  return (
    <div className={`lunar-glass-preview${displays ? " displays" : ""}`} style={{ visibility: visible || displays ? "visible" : "hidden" }}>
      <GlassBoundary onFailure={onFailure}>
        <Canvas
          frameloop={freeze ? "demand" : visible || displays ? "always" : "never"}
          camera={{ position: [0, 0, 8], fov: 38 }}
          dpr={displays ? displayDpr : [1, 1.75]}
          gl={{
            antialias: false,
            preserveDrawingBuffer: true,
            powerPreference: "high-performance",
          }}
        >
          <Suspense fallback={null}>
            {displays ? <FragranceDisplays key={displayPhoto} photo={displayPhoto} retaking={retaking} onReady={onDisplaysReady}/> : <>
            <GlassScene
              showFloatingBottle={false}
              onScentChange={onScentChange}
              source={source}
              vision={vision}
              facesRef={facesRef}
              settings={settings}
              captureRef={captureRef}
              recede={recede}
              motionInfo={motionInfo}
            />
            <BoothPostprocessing settings={settings} motionInfo={motionInfo} />
            </>}
          </Suspense>
        </Canvas>
      </GlassBoundary>
    </div>
  );
}
