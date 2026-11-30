import { useEffect, useState } from "react";
import { button, folder, useControls } from "leva";
import { glassDefaults } from "../glass/settings.js";

const boothSettings = {
  ...glassDefaults,
  autoFragranceCycle: true,
  fragranceCycleSeconds: 30,
  fragranceBackground: true,
  backgroundStyle: "bottle",
  backgroundGap: 24,
  pulseBackgroundOpacity: .995,
  backgroundOpacity: .75,
  backgroundSpeed: 1,
  segmentation: true,
  neonOutline: true,
  outlineColor: "#ff19bd",
  pulseOutlineColor: "#00cfff",
  outlineStrength: 1.8,
  outlineOffset: 10,
  outlineWidth: 1.5,
  showMask: false,
  positionFollow: 4,
  headOrbit: true,
  headOrbitMoving: true,
  headOrbitSpeed: .4,
  headOrbitPhase: 0,
  headOrbitRadius: 1.6,
  headOrbitDepth: 1.6,
  headOrbitLift: .1,
  headOrbitScale: .3,
  relight: true,
  relightStrength: 1.6,
  relightAmbient: .8,
  relightReach: 4,
  relightRim: 1.2,
  relightRimWidth: 1.5,
  relightColor: "#ff9fce",
  relightBackColor: "#8b80ff",
  backgroundBrightness: .45,
  maskBlur: 4,
  maskSmoothingMs: 160,
  maskThreshold: .5,
  maskSoftness: .24,
  positionX: 0,
  positionY: 0,
  positionZ: 0,
  postprocessing: true,
  dof: true,
  focusDistance: 8,
  focusRange: 2,
  bokehScale: 2,
  bloom: true,
  bloomIntensity: 0.2,
  bloomThreshold: 1,
  bloomSmoothing: 0.15,
  vignette: 0.15,
  transmission: 1,
  backside: true,
  clearcoat: 1,
  cameraEnvironment: true,
  sparkles: true,
  sparkleSize: 0.045,
  sparkleOpacity: 0.8,
  sparkleFollow: 1.8,
  spinning: true,
  moveDuration: 1.4,
};

export function useBoothControls(actions) {
  const [visible, setVisible] = useState(false);
  const [previewMode, setPreviewMode] = useState("auto");
  useEffect(() => {
    const toggle = (event) => {
      if ((event.key !== "F1" && event.code !== "F1") || event.repeat) return;
      event.preventDefault();
      event.stopPropagation();
      setVisible((value) => !value);
    };
    window.addEventListener("keydown", toggle, true);
    return () => window.removeEventListener("keydown", toggle, true);
  }, []);
  const jump = (phase, treatment) => button(() => actions.current.preview(phase, treatment));
  useControls({
    "Preview phase": folder({
      "Live": jump("welcome"),
      "Countdown": jump("countdown"),
      "Selection": jump("selection"),
      "Blush wait": jump("generating", "blush"),
      "Pulse wait": jump("generating", "pulse"),
      "Blush result": jump("result", "blush"),
      "Pulse result": jump("result", "pulse"),
    }),
  });
  return {
    visible,
    previewMode,
    setPreviewMode,
    toggle: () => setVisible((value) => !value),
    settings: { ...boothSettings,
      ...(previewMode === "auto" ? {} : {model:previewMode === "pulse" ? "Lunar Pulse" : "Lunar Blush", backgroundStyle:previewMode, autoFragranceCycle:false}),
    },
  };
}
