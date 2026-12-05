import { Suspense, useEffect, useMemo, useRef } from "react";
import { addAfterEffect, useFrame, useThree } from "@react-three/fiber";
import {
  MeshTransmissionMaterial,
  OrbitControls,
} from "@react-three/drei";
import { Quaternion, Vector3 } from "three";
import { followTarget } from "./followTarget.js";
import { advanceFragranceCycle, createFragranceCycle, fragranceMix, swapPose } from "./fragranceCycle.js";
import CameraEnvironment from "./CameraEnvironment.jsx";
import BottleAsset from "./BottleAsset.jsx";
import SwirlSparkles from "./SwirlSparkles.jsx";
import { easeInOutQuad } from "./settings.js";
import { createOctagonalGlass } from "./geometry.js";
import PortraitRelighting from "./PortraitRelighting.jsx";

const captureBottle = { z: 1.1, scale: .18, bottomMargin: .24 };

function BoothOrbit({ settings, recede }) {
  const controls = useRef();
  useEffect(() => {
    controls.current?.reset();
  }, [settings.cameraReset, recede]);
  return <OrbitControls ref={controls} makeDefault enabled={(settings.orbit ?? true) && !recede}
    enablePan={settings.orbitPan ?? true} enableZoom={settings.orbitZoom ?? true}
    enableDamping dampingFactor={0.08} minDistance={3} maxDistance={16} />;
}

function Backdrop({ source, settings, framing }) {
  const { viewport, camera, controls } = useThree();
  const group = useRef(), image = useRef();
  const direction = useMemo(() => new Vector3(), []);
  const origin = useMemo(() => new Vector3(), []);
  useFrame(() => {
    // Keep the live feed facing the viewer as the camera orbits the model.
    const distance = camera.position.distanceTo(controls?.target ?? origin) + Math.max(2.2,(settings.headOrbitDepth ?? 1.6)+.8);
    camera.getWorldDirection(direction);
    group.current.position.copy(camera.position).addScaledVector(direction, distance);
    group.current.quaternion.copy(camera.quaternion);
    const view = viewport.getCurrentViewport(camera, group.current.position);
    const aspectWidth = view.height * source.width / source.height;
    const cover = Math.max(view.width, aspectWidth);
    const contain = Math.min(view.width, aspectWidth);
    const width = cover + (contain - cover) * framing.current.mix;
    image.current.scale.set(source.mirror ? -width : width, width * source.height / source.width, 1);
  });
  const view = viewport.getCurrentViewport(camera, [0, 0, -2.2]);
  const imageAspect = source.width / source.height;
  const width = Math.max(view.width, view.height * imageAspect);
  const height = width / imageAspect;
  return (
    <group ref={group} position={[0, 0, -2.2]}>
      <mesh
        ref={image}
        renderOrder={-2}
        scale={[source.mirror ? -width : width, height, 1]}
      >
        <planeGeometry />
        <meshBasicMaterial map={source.texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

function TransmissionGlass({ settings, materialRef, ...optics }) {
  return (
    <MeshTransmissionMaterial ref={materialRef} {...optics}
      backside={settings.backside ?? true}
      samples={6}
      resolution={512}
      backsideResolution={256}
      transmission={settings.transmission ?? 1}
      thickness={settings.thickness}
      backsideThickness={
        settings.backsideThickness ?? settings.thickness * 0.35
      }
      ior={settings.ior}
      roughness={settings.roughness}
      chromaticAberration={settings.chromatic}
      anisotropicBlur={0.02}
      distortion={settings.distortion ?? 0}
      temporalDistortion={0}
      color={settings.tint}
      attenuationColor={settings.tint}
      attenuationDistance={settings.attenuationDistance ?? 4}
      clearcoat={settings.clearcoat ?? 1}
      clearcoatRoughness={settings.clearcoatRoughness ?? 0.035}
      envMapIntensity={settings.highlights}
      backsideEnvMapIntensity={settings.highlights}
    />
  );
}

function Glass({ onScentChange, settings, recede = false, pose, source, facesRef, motionInfo, showFloatingBottle, waveRequest }) {
  const mesh = useRef(),
    angle = useRef(0);
  const { viewport, camera, controls } = useThree();
  const headAngle = useRef(0);
  const bottles = useRef({});
  const glassMaterials = useRef({});
  const cycle = useRef(createFragranceCycle(settings.model?.includes("Pulse") ? "pulse" : "blush"));
  const reducedMotion = useMemo(()=>window.matchMedia("(prefers-reduced-motion: reduce)"),[]);
  useEffect(()=>{ cycle.current=createFragranceCycle(settings.model?.includes("Pulse") ? "pulse" : "blush"); },[settings.model]);
  const tracking = useMemo(() => ({
    direction:new Vector3(), right:new Vector3(), up:new Vector3(), origin:new Vector3(),
    center:new Vector3(), anchor:new Vector3(), position:new Vector3(), targetPosition:new Vector3(), initialized:false, radius:0, rear:0, focusDistance:8, positioned:false, missingFor:0,
  }), []);
  const motion = useRef({ from: 0, to: 0, progress: 0, started: null });
  useEffect(() => {
    motion.current = {
      from: motion.current.progress,
      to: recede ? 1 : 0,
      progress: motion.current.progress,
      started: null,
    };
  }, [recede]);
  const geometry = useMemo(
    () => showFloatingBottle ? createOctagonalGlass(settings) : null,
    [showFloatingBottle, settings.convexity, settings.bevel],
  );
  useEffect(() => () => geometry?.dispose(), [geometry]);
  useFrame(({ clock }, delta) => {
    const rotationDelta = settings.spinning ? Math.min(delta, .05) : 0;
    const m = motion.current;
    if (m.started === null) m.started = clock.elapsedTime;
    const t = easeInOutQuad(
      (clock.elapsedTime - m.started) / (settings.moveDuration || 1.4),
    );
    m.progress = m.from + (m.to - m.from) * t;
    const baseScale = Math.min(1, viewport.width / 5.1) * settings.scale;
    const hoveringScale = settings.headOrbit ? settings.headOrbitScale ?? .3 : 1;
    let x = settings.positionX ?? 0, y = settings.positionY ?? 0, z = settings.positionZ ?? 0;
    if (settings.headOrbit) {
      const a = tracking;
      camera.getWorldDirection(a.direction);
      a.right.setFromMatrixColumn(camera.matrixWorld,0);
      a.up.setFromMatrixColumn(camera.matrixWorld,1);
      const target = controls?.target ?? a.origin;
      const distance = camera.position.distanceTo(target);
      a.center.copy(camera.position).addScaledVector(a.direction,distance);
      const view = viewport.getCurrentViewport(camera,a.center);
      const imageWidth = Math.max(view.width,view.height*source.width/source.height);
      const imageHeight = imageWidth*source.height/source.width;
      const faces = facesRef?.current ?? [];
      let headWidth = 0;
      if (faces.length) {
        const left = Math.min(...faces.map(f=>f.x)), right = Math.max(...faces.map(f=>f.x+f.width));
        const top = Math.min(...faces.map(f=>f.y)), bottom = Math.max(...faces.map(f=>f.y+f.height));
        const u = source.mirror ? 1-(left+right)/2 : (left+right)/2;
        a.center.addScaledVector(a.right,(u-.5)*imageWidth).addScaledVector(a.up,(.5-(top+bottom)/2)*imageHeight);
        headWidth = (right-left)*imageWidth;
        a.missingFor=0;
      } else {
        a.missingFor+=delta;
        if(a.initialized && a.missingFor<.8) a.center.copy(a.anchor);
        else a.center.addScaledVector(a.up,.45);
      }
      if (!a.initialized) { a.anchor.copy(a.center); a.initialized = true; }
      a.anchor.lerp(a.center,1-Math.exp(-2.8*Math.min(delta,.1)));
      if (settings.headOrbitMoving ?? true) headAngle.current += rotationDelta*(settings.headOrbitSpeed ?? .4);
      const theta = headAngle.current + (settings.headOrbitPhase ?? 0)*Math.PI/180;
      const targetRadius = Math.min(Math.max(settings.headOrbitRadius ?? 1.6,headWidth/2+.55),view.width*.43);
      if (!a.radius) a.radius=targetRadius;
      a.radius+=(targetRadius-a.radius)*(1-Math.exp(-2.5*Math.min(delta,.1)));
      const radius=a.radius;
      a.rear=Math.max(0,-Math.sin(theta));
      a.focusDistance=distance;
      a.position.copy(a.anchor)
        .addScaledVector(a.right,Math.cos(theta)*radius)
        .addScaledVector(a.up,(settings.headOrbitLift ?? .1)+Math.sin(theta*2)*.18)
        .addScaledVector(a.direction,-Math.sin(theta)*(settings.headOrbitDepth ?? 1.6));
      x += a.position.x; y += a.position.y; z += a.position.z;
    }
    const targetHeight = viewport.getCurrentViewport(
      camera,
      [0, 0, captureBottle.z],
    ).height;
    const targetY = -targetHeight / 2 + (3.45 * baseScale * captureBottle.scale) / 2 + captureBottle.bottomMargin;
    tracking.targetPosition.set(
      x * (1 - m.progress),
      y * (1 - m.progress) + targetY * m.progress,
      z * (1 - m.progress) + captureBottle.z*m.progress,
    );
    if (!tracking.positioned) {mesh.current.position.copy(tracking.targetPosition);tracking.positioned=true;}
    followTarget(mesh.current.position, tracking.targetPosition, delta, recede ? 9 : settings.positionFollow ?? 4);
    const scale = baseScale*(hoveringScale*(1-m.progress)+captureBottle.scale*m.progress);
    mesh.current.scale.setScalar(scale);
    angle.current += rotationDelta * settings.speed;
    pose.current.angle = angle.current + (settings.rotation * Math.PI) / 180;
    pose.current.position.copy(mesh.current.position);
    pose.current.scale = scale;
    mesh.current.rotation.set(
      0.12,
      angle.current + (settings.rotation * Math.PI) / 180,
      settings.model && settings.model !== "Octagon"
        ? -0.06
        : Math.PI / 2 - 0.06,
    );
    pose.current.quaternion.copy(mesh.current.quaternion);
    const wasSwapping = cycle.current.swapping;
    const wave = waveRequest?.current;
    if (waveRequest) waveRequest.current = null;
    const state=advanceFragranceCycle(cycle.current,settings.spinning ? Math.min(delta,.1) : 0,{
      rear:showFloatingBottle && settings.headOrbit ? tracking.rear : 1, paused:recede || document.hidden,
      waveDirection:wave?.direction, waveTilt:wave?.tilt,
      enabled:settings.autoFragranceCycle !== false && settings.model !== "Octagon",
      interval:settings.fragranceCycleSeconds ?? 30,
    });
    if (!wasSwapping && state.swapping) onScentChange?.(state.to, state.waveDirection);
    pose.current.fragranceMix=fragranceMix(state);
    pose.current.waveDirection=state.waveDirection;
    pose.current.waveTilt=state.waveTilt;
    pose.current.waveToPulse=state.to === "pulse";
    for(const variant of ["blush","pulse"]) {
      const bottle=bottles.current[variant]; if(!bottle) continue;
      if(state.swapping) {
        const p=swapPose(state.transition,variant===state.to,reducedMotion.matches);
        bottle.visible=p.scale>.001;
        bottle.scale.setScalar(Math.max(.001,p.scale));
        bottle.position.set(p.x,p.y,p.z); bottle.rotation.set(0,p.turn,p.x*.12);
      } else {
        bottle.visible=variant===state.current;
        bottle.scale.setScalar(1); bottle.position.set(0,0,0); bottle.rotation.set(0,0,0);
      }
      const material = glassMaterials.current[variant];
      if (material) material.visible = bottle.visible;
    }
    if(motionInfo) {
      motionInfo.current.rear += ((recede?0:tracking.rear)-motionInfo.current.rear)*(1-Math.exp(-4*delta));
      motionInfo.current.focusDistance=tracking.focusDistance;
    }
  }, -1);
  const scale = Math.min(1, viewport.width / 5.1) * settings.scale;
  return (
    <group ref={mesh} scale={scale} userData={{dofObject:true}}>
      {showFloatingBottle && (settings.model && settings.model !== "Octagon" ? (
        <Suspense fallback={null}>
          {["blush","pulse"].map(variant=><group key={variant} ref={node=>{bottles.current[variant]=node;}}
            visible={variant===cycle.current.current}>
            <BottleAsset variant={variant} material={<TransmissionGlass settings={settings} materialRef={node => { glassMaterials.current[variant] = node; }}/>}/>
          </group>)}
        </Suspense>
      ) : (
        <mesh geometry={geometry}>
          <TransmissionGlass settings={settings} />
        </mesh>
      ))}
    </group>
  );
}

export default function GlassScene({
  source,
  settings,
  canvasRef,
  captureRef,
  recede = false,
  vision,
  facesRef,
  motionInfo,
  onScentChange,
  showFloatingBottle = true,
  waveRequest,
  framingMix = 0,
}) {
  const { gl } = useThree();
  const product = useRef(null);
  const pendingCapture = useRef(null);
  const pose = useRef({ angle: 0, position: new Vector3(), quaternion: new Quaternion(), scale: 1 });
  const framing = useRef({ mix: 0, from: 0, to: 0, elapsed: 1 });
  const reducedMotion = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)"), []);
  useFrame((_, delta) => {
    // EffectComposer leaves autoClear disabled between its own frames.
    // Drei's earlier transmission passes reuse two FBOs and rely on render()
    // to clear them. Without this, old sparkles and depth accumulate in glass.
    gl.autoClear = true;
    if (pendingCapture.current) product.current.visible = false;
    const tween = framing.current;
    const target = framingMix;
    if (target !== tween.to) {
      tween.from = tween.mix;
      tween.to = target;
      tween.elapsed = 0;
    }
    tween.elapsed = reducedMotion.matches ? 1 : Math.min(1, tween.elapsed + delta);
    tween.mix = tween.from + (tween.to - tween.from) * easeInOutQuad(tween.elapsed);
  }, -100);
  useEffect(() => {
    if (!canvasRef) return;
    canvasRef.current = gl.domElement;
    return () => {
      canvasRef.current = null;
    };
  }, [gl, canvasRef]);
  useEffect(() => {
    if (!captureRef) return;
    captureRef.current = () => new Promise((resolve, reject) => {
      pendingCapture.current = { resolve, reject };
    });
    // Read the completed frame after the normal scene and postprocessing passes.
    const unsubscribe = addAfterEffect(() => {
      const request = pendingCapture.current;
      if (!request || product.current.visible) return;
      pendingCapture.current = null;
      try {
        gl.domElement.toBlob(blob => blob ? request.resolve(blob) :
          request.reject(new Error("The portrait could not be captured.")), "image/jpeg", 0.94);
      } catch (error) {
        request.reject(error);
      } finally {
        product.current.visible = true;
      }
    });
    return () => {
      unsubscribe();
      captureRef.current = null;
      pendingCapture.current?.reject(new Error("The camera closed during capture."));
      pendingCapture.current = null;
    };
  }, [gl, captureRef]);
  return (
    <>
      <ambientLight intensity={0.3} />
      <BoothOrbit settings={settings} recede={recede} />
      <Backdrop source={source} settings={settings} framing={framing} />
      <group ref={product}>
        {settings.visible && (
          <Glass
            settings={settings}
            onScentChange={onScentChange}
            recede={recede}
            pose={pose}
            source={source}
            facesRef={facesRef}
            motionInfo={motionInfo}
            showFloatingBottle={showFloatingBottle}
            waveRequest={waveRequest}
          />
        )}
        {showFloatingBottle && (settings.sparkles ?? true) && settings.visible && (
          <SwirlSparkles pose={pose} settings={settings} />
        )}
      </group>
      <PortraitRelighting source={source} settings={settings} vision={vision} facesRef={facesRef} pose={pose} framing={framing} />
      {showFloatingBottle && <CameraEnvironment source={source} settings={settings} />}
    </>
  );
}
