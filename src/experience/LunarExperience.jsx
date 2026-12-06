import { useEffect, useRef, useState } from "react";
import { assetUrl, submitPhoto } from "../api.js";
import { usePreviewPortraits } from "./usePreviewPortraits.js";
import { usePortraitCamera } from "./usePortraitCamera.js";
import { Leva } from "leva";
import { QRCodeSVG } from "qrcode.react";
import { useBoothControls } from "./useBoothControls.js";
import GlassTransition from "./GlassTransition.jsx";
import BoothPrompt from "./BoothPrompt.jsx";
import CapturedPrint from "./CapturedPrint.jsx";
import GenerationScreen from "./GenerationScreen.jsx";
import { preloadFragranceDisplays } from "./FragranceBottle.jsx";
import PortraitGlass from "./PortraitGlass.jsx";
import { renderCampaign } from "./renderCampaign.jsx";
import PortraitReveal from "./PortraitReveal.jsx";
import TakeawayFlashes from "../takeaway/TakeawayFlashes.jsx";
import { useSmileVision } from "./useSmileVision.js";
import { previewShortcut } from "./previewShortcut.js";
import { createSmileGate } from "./handsFree.js";
import { createFacePresence } from "../lib/facePresence.js";
import { groupFramingMix } from "./groupFraming.js";
import { useMotionSweep } from "./useMotionSweep.js";
import { useBoothInactivity } from "../hooks/useBoothInactivity.js";
import "./experience.css";
import "./mirror.css";

const RESULT_SECONDS = 30;

export default function LunarExperience() {
  const [previewPair,setPreviewPair] = useState(null);
  const [framingMix, setFramingMix] = useState(0);
  const wideFraming = framingMix > 0;
  const groupPresence = useRef(createFacePresence({ enterMs: 220, leaveMs: 1200 }));
  const camera = usePortraitCamera(Boolean(previewPair));
  useEffect(() => {
    const video = camera.videoRef.current;
    if (!video) return;
    const update = () => {
      const feedAspect = video.videoWidth / video.videoHeight;
      const screenAspect = video.clientWidth / video.clientHeight;
      const ratio = screenAspect / feedAspect;
      video.style.setProperty("--group-camera-scale", String(ratio > 0 ? 1 - (1 - Math.min(ratio, 1 / ratio)) * framingMix : 1));
    };
    update();
    video.addEventListener("loadedmetadata", update);
    window.addEventListener("resize", update);
    return () => {
      video.removeEventListener("loadedmetadata", update);
      window.removeEventListener("resize", update);
    };
  }, [camera.videoRef, framingMix]);
  useEffect(() => {
    if (window.requestIdleCallback) {
      const id = window.requestIdleCallback(preloadFragranceDisplays, { timeout: 1500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(preloadFragranceDisplays, 200);
    return () => window.clearTimeout(id);
  }, []);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
  useEffect(() => {
    const updateFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);
  const enterFullscreen = async () => {
    try { await document.documentElement.requestFullscreen(); } catch (error) { console.warn("Fullscreen unavailable", error); }
  };
  const actions = useRef({});
  const controls = useBoothControls(actions);
  const [graphicsFailed, setGraphicsFailed] = useState(false);
  const [displaysReady,setDisplaysReady] = useState(false);
  const [previewing,setPreviewing] = useState(false);
  const previewPortraits = usePreviewPortraits();
  const previewJump = useRef(0);
  const [previewPairError,setPreviewPairError]=useState("");

  const [phase, setPhase] = useState("welcome"),
    [count, setCount] = useState(1),
    [analyzing, setAnalyzing] = useState(false),
    [treatment, setTreatment] = useState(null),
    [error, setError] = useState(""),
    [countdown, setCountdown] = useState(null),
    [bottleDocked, setBottleDocked] = useState(false),
    [resetSeconds, setResetSeconds] = useState(RESULT_SECONDS),
    [leavingResult, setLeavingResult] = useState(false),
    [leavingChoice, setLeavingChoice] = useState(false),
    [stage, setStage] = useState("preparing"),
    [result, setResult] = useState(null),
    [revealRun, setRevealRun] = useState(0),
    [elapsed, setElapsed] = useState(0),
    [cue, setCue] = useState("waiting");
  const photo = previewing && countdown === null && previewPair ? {url: previewPair.input} : camera.photo;
  const countdownAudio = useRef(null);
  useEffect(() => {
    const sound = new Audio();
    sound.preload = "auto";
    sound.src = `${import.meta.env.BASE_URL}riiffs/countdown-flash.mp3`;
    countdownAudio.current = sound;
    return () => {
      sound.pause();
      countdownAudio.current = null;
    };
  }, []);
  const glassCaptureRef = useRef(null);
  const request = useRef(null),
    epoch = useRef(0),
    countdownTimer = useRef(null),
    resetTransitionTimer = useRef(null);
  useEffect(
    () => () => {
      epoch.current++;
      request.current?.abort();
      clearInterval(countdownTimer.current);
      clearTimeout(resetTransitionTimer.current);
    },
    [],
  );
  useEffect(() => {
    if (phase !== "generating") return;
    const start = Date.now();
    setElapsed(0);
    const t = setInterval(
      () => setElapsed(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => clearInterval(t);
  }, [phase]);
  const captureBusy = useRef(false), autoCountdown = useRef(0);
  const gate = useRef(createSmileGate());
  const smile = useSmileVision(camera.videoRef, camera.status === "Live camera", !previewing && !photo && !controls.visible, wideFraming);
  const [guestPresent,setGuestPresent] = useState(false);
  const [introducingScene,setIntroducingScene] = useState(true);
  const showingCamera = !photo && !previewing && phase !== "generating" && phase !== "result";
  const seesGuest = camera.detected > 0 || (smile.sample.status === "ready" && smile.sample.scores.length > 0);
  useEffect(() => {
    if (!showingCamera || camera.status !== "Live camera") {
      setGuestPresent(false);
      return;
    }
    if (seesGuest) {
      setGuestPresent(true);
      return;
    }
    const timer = window.setTimeout(() => setGuestPresent(false), 1900);
    return () => clearTimeout(timer);
  }, [showingCamera, camera.status, seesGuest]);
  useEffect(() => {
    if (!guestPresent) {
      setIntroducingScene(true);
      return;
    }
    const timer = window.setTimeout(() => setIntroducingScene(false), 1400);
    return () => clearTimeout(timer);
  }, [guestPresent]);
  const showAttractTitle = showingCamera && camera.status === "Live camera";
  const dockAttractTitle = guestPresent || countdown !== null || analyzing || camera.uploading || cue === "capturing";
  const waveRequest = useRef(null);
  const canWave = !photo && phase === "welcome" && camera.status === "Live camera" && !controls.visible && controls.previewMode === "auto" && !graphicsFailed;
  useMotionSweep(camera.videoRef, camera.facesRef, canWave, wave => {
    if (!captureBusy.current) waveRequest.current = wave;
  });
  const glassPassIndex = useRef(0);
  const [sweep,setSweep] = useState(null);
  const reset = (keepSweep = false) => {
    groupPresence.current = createFacePresence({ enterMs: 220, leaveMs: 1200 });
    setFramingMix(0);
    if (!keepSweep) setSweep(null);
    previewJump.current++;
    previewPortraits.cancel();
    setPreviewPairError("");
    setPreviewPair(null);
    setDisplaysReady(false);
    setPreviewing(false);
    countdownAudio.current?.pause();
    clearTimeout(resetTransitionTimer.current);
    setLeavingResult(false);
    setLeavingChoice(false);
    captureBusy.current = false;
    setAnalyzing(false);
    autoCountdown.current = 0;
    gate.current = createSmileGate();
    setCue("waiting");
    epoch.current++;
    request.current?.abort();
    request.current = null;
    clearInterval(countdownTimer.current);
    setCountdown(null);
    setBottleDocked(false);
    camera.retake();
    setTreatment(null);
    setResult(null);
    setRevealRun(0);
    setPhase("welcome");
    setError("");
  };
  const startOver = () => {
    if (leavingResult) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { reset(); return; }
    setLeavingResult(true);
    setSweep({kind:"restart", scent:treatment});
  };
  const retake = () => {
    if (leavingChoice) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { reset(); return; }
    setLeavingChoice(true);
    resetTransitionTimer.current = setTimeout(() => actions.current.reset(), 650);
  };
  const capture = ({ automatic = false, preview = false } = {}) => {
    if (!preview && (captureBusy.current || photo || camera.status !== "Live camera" || camera.uploading)) return;
    captureBusy.current = true;
    autoCountdown.current = automatic ? smile.latest.current.scores.length : 0;
    setError("");
    setPhase("capture");
    setTreatment(null);
    const id = epoch.current;
    let n = 3;
    setBottleDocked(true);
    setCountdown(n);
    const sound = countdownAudio.current;
    if (sound) {
      sound.currentTime = 0;
      // Hands-free captures can precede the browser's first user gesture.
      sound.play().catch(() => {});
    }
    countdownTimer.current = setInterval(async () => {
      if (automatic && document.hidden) {
        sound?.pause();
        clearInterval(countdownTimer.current);
        setCountdown(null); setBottleDocked(false); captureBusy.current = false; autoCountdown.current = 0;
        gate.current = createSmileGate(); setCue("waiting"); return;
      }
      n--;
      if (n > 0) {
        setCountdown(n);
        return;
      }
      clearInterval(countdownTimer.current);
      setCountdown(null);
      setCue("capturing");
      if (preview) {
        captureBusy.current = false;
        setCue("waiting");
        void actions.current.preview("selection");
        return;
      }
      setAnalyzing(true);
      try {
        if (id === epoch.current) {
          const capturePortrait = glassCaptureRef.current;
          // Sample the camera at the shutter, independently of the WebGL preview.
          const cleanFrame = camera.capture(() => id === epoch.current, { wide: wideFraming });
          const [{ blob: sourceBlob, faceCount }, previewBlob] = await Promise.all([
            cleanFrame,
            capturePortrait ? capturePortrait().catch(() => null) : null,
          ]);
          if (id !== epoch.current) return;
          camera.setCaptured(previewBlob ?? sourceBlob, undefined, sourceBlob);
          setCount(Math.max(1, Math.min(4, faceCount || autoCountdown.current || camera.detected || 1)));
          setPhase("capture");
        }
      } catch (e) {
        if (id === epoch.current) {
          setError(e.message);
          setBottleDocked(false);
          setCue("waiting");
        }
      } finally { if (id === epoch.current) { captureBusy.current = false; autoCountdown.current = 0; setAnalyzing(false); } }
    }, 1000);
  };
  const generate = async ({
    blob = camera.photo?.sourceBlob,
    selectedTreatment = treatment,
  } = {}) => {
    if (previewing) { preview("generating",selectedTreatment); return; }
    if (leavingChoice || !blob || !selectedTreatment || request.current || captureBusy.current || camera.uploading || analyzing) return;
    setTreatment(selectedTreatment);
    const id = ++epoch.current;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setStage("preparing");
    setPhase("generating");
    try {
      const response = await submitPhoto(blob, {
        style: "dramatic-pose",
        onProgress: setStage,
        portraitContext: { peopleCount: count, treatment: selectedTreatment },
        signal: controller.signal,
      });
      if (id !== epoch.current) return;
      if (!response.output?.postcard)
        throw new Error(
          "The campaign portrait was not returned. Please try again.",
        );
      setStage("finishing");
      const finished = response.output.compositionPending
        ? await renderCampaign(response.output, selectedTreatment, controller.signal) : response.output;
      if (id !== epoch.current) return;
      setResult(finished);
      setPhase("result");
    } catch (e) {
      if (id === epoch.current) {
        console.error("Portrait could not be completed", e);
        reset();
      }
    } finally {
      if (id === epoch.current) request.current = null;
    }
  };
  const preview = async (target, scent = "pulse") => {
    const jump = ++previewJump.current;
    previewPortraits.cancel();
    setPreviewPairError("");
    if (target === "welcome" || target === "countdown") {
      reset();
      if (target === "countdown") {
        setPreviewing(true);
        capture({preview:true});
      }
      return;
    }
    if (target === "generating") {
      const previousPair = previewPair;
      reset();
      setPreviewPair(previousPair);
      setDisplaysReady(Boolean(previousPair && displaysReady && phase !== "result"));
      setPreviewing(true);
      setPhase("generating");
      setTreatment(scent);
      setElapsed(0);
      setStage("generating");
      return;
    }
    try {
      const pair = await previewPortraits.load(scent);
      if (jump !== previewJump.current) return;
      const keepDisplays = displaysReady && photo?.url === pair.input && phase !== "result";
      reset();
      setDisplaysReady(keepDisplays);
      setPreviewing(true);
      setPreviewPair(pair);
      setPhase(target === "selection" ? "capture" : target);
      setBottleDocked(true);
      setTreatment(scent);
      if (target === "result") {
        setResult({photoId:pair.id, photo:pair.output, postcard:pair.output, compositionVersion:pair.compositionVersion, shareUrl:pair.shareUrl});
        setRevealRun(jump);
      }
    } catch (error) {
      if (jump === previewJump.current && error.name !== "AbortError") setPreviewPairError(error.message);
    }
  };
  actions.current = { capture, generate, reset, preview };
  const displayVisible = displaysReady || graphicsFailed;
  const choosingFragrance = Boolean(photo && phase === "capture");
  const returning = leavingChoice || leavingResult;
  const transition = sweep?.kind === "restart" ? "restart" : returning ? "return" :
    phase === "generating" || phase === "result" ? `${phase}-${treatment}` :
    choosingFragrance && displayVisible ? "selection" : !photo && countdown === null && sweep?.kind === "scent" ? `scent-${sweep.scent}` : null;
  useBoothInactivity(choosingFragrance && !leavingChoice ? "review" : phase, () => retake(), 30_000);
  useEffect(() => {
    if (camera.photo && phase === "welcome") setPhase("capture");
  }, [camera.photo, phase]);
  useEffect(() => {
    if (photo || previewing || camera.status !== "Live camera") return;
    const updateFraming = () => {
      if (captureBusy.current) return;
      const now = performance.now();
      const smileSample = smile.latest.current;
      const visibleSmiles = now - smileSample.timestamp < 700 ? smileSample.scores.length : 0;
      const faces = camera.facesRef.current;
      const hasGroup = Math.max(faces.length, visibleSmiles) >= 2;
      const present = groupPresence.current(hasGroup, now);
      const video = camera.videoRef.current;
      const ratio = video ? (video.clientWidth / video.clientHeight) / (video.videoWidth / video.videoHeight) : 1;
      const target = hasGroup ? groupFramingMix(faces, ratio) : 0;
      // Hold the widest framing until the group leaves so edge detections
      // cannot cause the camera to repeatedly zoom in and out.
      setFramingMix(previous => present ? Math.max(previous, target) : 0);
    };
    updateFraming();
    const timer = setInterval(updateFraming, 125);
    return () => clearInterval(timer);
  }, [photo, previewing, camera.status, camera.facesRef, camera.videoRef, smile.latest]);
  useEffect(() => {
    if (previewing || controls.visible || camera.uploading || ["generating", "result"].includes(phase) || smile.sample.status !== "ready") return;
    const sample = smile.sample;
    if (!photo && !captureBusy.current && performance.now() - smile.sample.timestamp < 700) {
      if (camera.detected >= 2 && (!wideFraming || sample.scores.length < camera.detected)) {
        gate.current = createSmileGate();
        setCue(wideFraming ? "smile" : "settling");
        return;
      }
      const next = gate.current(sample, sample.timestamp);
      setCue(next);
      if (next === "capture") actions.current.capture({automatic:true});
    }
  }, [smile.sample, Boolean(photo), previewing, camera.uploading, camera.detected, controls.visible, phase, wideFraming]);
  useEffect(() => {
    const keydown = event => {
      const mode=previewShortcut(event);
      if (!photo && mode) {
        event.preventDefault();
        event.stopPropagation();
        if (mode !== controls.previewMode && mode !== "auto") setSweep({kind:"scent", scent:mode});
        controls.setPreviewMode(mode);
        return;
      }
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || controls.visible || event.target?.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(event.target?.tagName ?? "")) return;
      if (event.code === "Escape") { event.preventDefault(); actions.current.reset(); }

      else if (!photo && event.code === "Space") { event.preventDefault(); actions.current.capture(); }
      else if (photo && phase === "capture" && ["KeyB","KeyP"].includes(event.code)) {
        event.preventDefault(); actions.current.generate({selectedTreatment:event.code === "KeyB" ? "blush" : "pulse"});
      }
    };
    window.addEventListener("keydown",keydown,true);
    return () => window.removeEventListener("keydown",keydown,true);
  }, [Boolean(photo), camera.status, phase, controls.visible, controls.previewMode]);
  useEffect(() => {
    if (phase !== "result" || leavingResult) return;
    const deadline = Date.now() + RESULT_SECONDS * 1000;
    setResetSeconds(RESULT_SECONDS);
    const timer = setInterval(() => {
      const remaining = Math.ceil((deadline - Date.now()) / 1000);
      if (remaining <= 0) startOver();
      else setResetSeconds(remaining);
    }, 250);
    return () => clearInterval(timer);
  }, [phase, leavingResult, result]);
  return (
    <>
      <aside className="mirror-tools" hidden={!controls.visible} aria-label="Booth tools">
        <p className="mirror-build-version" aria-label="Build version">{__BOOTH_BUILD_VERSION__}</p>
        <Leva fill hidden={!controls.visible} collapsed={false} titleBar={{title:"Lunar / Booth controls",drag:false}} />
      </aside>
    <main className={`lunar-experience lunar-mirror phase-${phase}${leavingResult ? " is-leaving-result" : ""}${leavingChoice ? " is-leaving-choice" : ""}`} data-treatment={treatment}>
      <span className="mirror-release-version">v{__BOOTH_VERSION__}</span>
      {!controls.visible && !isFullscreen && <button className="mirror-fullscreen-button" onClick={enterFullscreen}>Fullscreen</button>}
      {transition && <GlassTransition key={transition} sequence={glassPassIndex} returning={returning || transition === "restart"} treatment={transition === "restart" || transition.startsWith("scent-") ? sweep.scent : treatment}
        kind={transition} onMidpoint={transition === "restart" ? () => reset(true) : undefined}
        onFinish={() => setSweep(null)} />}
      {phase !== "result" && <div className="mirror-branding" aria-label="RiiFFS Parfums — Lunar">
        <div className="mirror-brand-riiffs">
          <img src={`${import.meta.env.BASE_URL}riiffs/riiffs-full-logo-${choosingFragrance ? "dark" : "white"}.png`} alt="RiiFFS Parfums" />
        </div>
        <div className="mirror-brand-lunar">
          <span className="mirror-brand-tagline">Scent from another world</span>
        </div>
      </div>}
      <div className="mirror-stage">
        <div className={`mirror-live-layer${photo ? " is-away" : ""}`}>
        <video ref={camera.videoRef} autoPlay playsInline muted className="lunar-camera" />
        </div>
        {!graphicsFailed && (camera.status === "Live camera" || photo) && (
          <PortraitGlass waveRequest={waveRequest} onScentChange={(scent, direction) => {
            if (!direction && !photo && countdown === null && !returning) setSweep({kind:"scent",scent});
          }} videoRef={camera.videoRef} facesRef={camera.facesRef} captureRef={glassCaptureRef} framingMix={framingMix}
            cameraLive={camera.status === "Live camera"} displays={Boolean(photo && phase !== "result")} displayPhoto={photo?.url}
            freeze={phase === "generating"} retaking={leavingChoice} onFailure={() => setGraphicsFailed(true)} onDisplaysReady={()=>setDisplaysReady(true)}
            visible={(!photo && phase !== "generating") || leavingChoice || leavingResult} recede={bottleDocked}
            settings={{...controls.settings, orbit:controls.visible && controls.settings.orbit}} />
        )}
        {photo && phase !== "result" && photo.url && <CapturedPrint src={photo.url} pulledBack={displayVisible} retaking={leavingChoice}/>}
        {phase === "result" && result && <>
          <PortraitReveal key={`${result.photoId}:${revealRun}`}
            original={photo?.url || assetUrl(result.sourcePhoto)} generated={assetUrl(result.compositionVersion ? result.postcard : result.photo)} treatment={treatment} composed={Boolean(result.compositionVersion)}>
          <div className="mirror-editorial-title" aria-label={`RiiFFS Lunar ${treatment === "blush" ? "Blush" : "Pulse"}`}>
            <img className="mirror-editorial-riiffs" src={`${import.meta.env.BASE_URL}riiffs/riiffs-logo.png`} alt="" />
            <img className="mirror-editorial-lunar" src={`${import.meta.env.BASE_URL}riiffs/lunar-${treatment === "blush" ? "blush" : "pulse"}.svg`} alt="" />
          </div>
          </PortraitReveal>
        </>}
      </div>
      {showAttractTitle && <div className="mirror-attract-title" data-docked={dockAttractTitle}>
        <h1>Lunar Photobooth</h1>
        <p aria-hidden={dockAttractTitle}>Another World. Another You.</p>
      </div>}
      {!photo && phase !== "generating" && countdown === null &&
        (!showAttractTitle || dockAttractTitle || smile.sample.status === "unavailable") &&
        <div className="mirror-prompt" data-attract-guide={showAttractTitle && dockAttractTitle} role="status" aria-live="polite">
        {camera.status === "Camera unavailable" ? <button onClick={camera.start}>Enable camera</button>
          : <BoothPrompt key={dockAttractTitle ? "engaged" : "idle"} immediate={camera.uploading || analyzing || cue === "capturing"} text={
            camera.status !== "Live camera" ? "Connecting…"
            : camera.uploading || analyzing || cue === "capturing" ? "One moment…"
            : introducingScene ? "Step into the scene"
            : smile.sample.status === "unavailable" ? "Tap to take a photo"
            : cue === "smile" ? "Everyone, smile"
            : cue === "settling" ? "Stay together"
            : "Step into the scene"
          } />}
      </div>}
      {countdown !== null && <div className="lunar-countdown mirror-countdown" data-final={countdown === 1} role="status" aria-live="assertive">
        <div className="mirror-countdown-look">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 21V3m-7 7 7-7 7 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>Look up</span>
        </div>
        <div className="mirror-countdown-dial" key={countdown}>
          <span className="mirror-countdown-number">{countdown}</span>
        </div>
        <span className="mirror-countdown-cue">{countdown === 1 ? "Smile!" : "Strike a pose"}</span>
      </div>}
      {phase === "capture" && cue === "capturing" && <div className="mirror-shutter-flash" aria-hidden="true" />}
      {!photo && phase !== "generating" && countdown === null && !captureBusy.current && camera.status === "Live camera" &&
        <button className="mirror-shutter" aria-label="Take photo" onClick={()=>capture()} disabled={camera.uploading} />}
      {(choosingFragrance || (phase === "generating" && photo)) && <section className="mirror-choice" aria-label="Choose your treatment" aria-hidden={phase === "generating" ? true : undefined} inert={phase === "generating" || leavingChoice ? true : undefined}>
        <div className="lunar-treatment-choices">
          {["blush","pulse"].map(id=><button key={id} data-testid={`treatment-${id}`}
            aria-label={`Select ${id === "blush" ? "Blush" : "Pulse"}`}
            className={`lunar-treatment fragrance-button lunar-treatment--${id}`}
            onClick={()=>generate({selectedTreatment:id})} disabled={camera.uploading || analyzing}>
            <span className="fragrance-bottle" aria-hidden="true" data-ready={displayVisible}>
              {graphicsFailed && <img src={`${import.meta.env.BASE_URL}riiffs/${id}-bottle.webp`} alt="" />}
            </span>
            <span className="fragrance-pedestal" aria-hidden="true">
              <span className="fragrance-tap">Tap for {id === "blush" ? "Blush" : "Pulse"}</span>
            </span>
          </button>)}
        </div>
        <div className="mirror-choice-controls">
          <div className="mirror-choice-heading">
            <h1 className="mirror-choice-title">Find your fragrance</h1>
            <p>{analyzing ? "One moment…" : "Tap one of the bottles"}</p>
          </div>
          <button className="fragrance-tap mirror-retake" onClick={retake} disabled={leavingChoice}>Retake</button>
        </div>
      </section>}
      {phase === "generating" && <GenerationScreen key={treatment} treatment={treatment} elapsed={elapsed} stage={stage} />}
      {phase === "result" && result && <div className={`mirror-result-actions mirror-result-actions--${treatment || "pulse"}`}>
        <div key={revealRun} className="mirror-reset-track" aria-hidden="true" style={{
          "--reset-duration": `${RESULT_SECONDS}s`,
          "--reset-remaining": resetSeconds / RESULT_SECONDS,
        }}><div className="mirror-reset-line" /></div>
        {(() => {
          const qrValue = result.shareUrl || assetUrl(result.postcard);
          return <div className="mirror-photo-qr">
            {location.hostname === "localhost"
              ? <a href={qrValue} target="_blank" rel="noreferrer" aria-label="Open takeaway page in a new tab">
                  <QRCodeSVG value={qrValue} size={184} level="M" marginSize={4}
                    bgColor={treatment === "blush" ? "#fff5fb" : "#f4f2ff"}
                    fgColor={treatment === "blush" ? "#70244e" : "#29205e"} title="Open takeaway page" />
                </a>
              : <QRCodeSVG value={qrValue} size={184} level="M" marginSize={4}
                  bgColor={treatment === "blush" ? "#fff5fb" : "#f4f2ff"}
                  fgColor={treatment === "blush" ? "#70244e" : "#29205e"} title="Scan to open your photo" />}
            <span>Scan for your photo</span>
          </div>;
        })()}
        <button onClick={startOver} disabled={leavingResult}>Start Over</button>
      </div>}
      {controls.visible && (error || previewPairError || (!previewing && camera.error)) && <p className="mirror-error" data-preview-error={Boolean(previewPairError)} role="alert">{error || previewPairError || camera.error}{previewPairError && <> · <a href="#/review">Portrait Review</a></>}</p>}
    </main>
    {phase === "result" && result?.photoId && !leavingResult && <TakeawayFlashes key={result.photoId} photoId={result.photoId}/>}
    </>
  );
}
