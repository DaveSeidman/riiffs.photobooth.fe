import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { Environment, MeshTransmissionMaterial, RoundedBox, useFBO, useEnvironment, useGLTF } from "@react-three/drei";
import { Color, ExtrudeGeometry, NoToneMapping, SRGBColorSpace, TextureLoader } from "three";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";
import BottleAsset from "../glass/BottleAsset.jsx";

const variants = ["blush", "pulse"];
const studio = { files: `${import.meta.env.BASE_URL}environments/studio_small_03_1k.hdr` };
const logoUrl = variant => `${import.meta.env.BASE_URL}riiffs/lunar-${variant}.svg`;

function BottleContactShadow({ width, depth, bottleHeight }) {
  return (
    <mesh position={[0, .008, -depth * .45]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[Math.min(width * .96, bottleHeight * .82), depth * .82]} />
      <shaderMaterial
        transparent depthWrite={false} toneMapped={false}
        vertexShader={`
          varying vec2 shadowUv;
          void main() {
            shadowUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          }
        `}
        fragmentShader={`
          varying vec2 shadowUv;
          void main() {
            float radius = length(shadowUv * 2. - 1.);
            float softShadow = 1. - smoothstep(.18, 1., radius);
            float contact = 1. - smoothstep(.06, .55, radius);
            gl_FragColor = vec4(.19, .12, .16, .25 * softShadow + .27 * contact);
          }
        `}
      />
    </mesh>
  );
}

export function preloadFragranceDisplays() {
  useEnvironment.preload(studio);
  for (const variant of variants) {
    useGLTF.preload(`${import.meta.env.BASE_URL}models/lunar-${variant}.glb`);
    useLoader.preload(SVGLoader, logoUrl(variant));
  }
}

function Pedestal({ variant, bounds, reducedMotion, buffer, glassRef }) {
  const bottle = useRef();
  const svg = useLoader(SVGLoader, logoUrl(variant));
  const lettering = useMemo(() => {
    const geometry = new ExtrudeGeometry(svg.paths.flatMap(path => SVGLoader.createShapes(path)), {
      depth: 2, bevelEnabled: true, bevelThickness: 1, bevelSize: 1, bevelSegments: 1, curveSegments: 3,
    });
    geometry.center();
    geometry.computeBoundingBox();
    const width = geometry.boundingBox.max.x - geometry.boundingBox.min.x;
    geometry.scale(1/width, 1/width, 1/width);
    return geometry;
  }, [svg]);
  useLayoutEffect(() => () => lettering.dispose(), [lettering]);
  useFrame((_,delta) => {
    if (!reducedMotion) bottle.current.rotation.y += Math.min(delta,.1) * (variant === "blush" ? .28 : .34);
  }, -1);
  const { x, y, width, height, bottleHeight } = bounds;
  const depth = width * .65;
  return <group position={[x,y,0]}>
    <RoundedBox args={[width,height,depth]} radius={width*.018} smoothness={2} position={[0,-height/2,-depth/2]}>
      <meshPhysicalMaterial color="#f6eff2" roughness={.3} clearcoat={.45}/>
    </RoundedBox>
    <BottleContactShadow width={width} depth={depth} bottleHeight={bottleHeight} />
    <mesh position={[0,-width*.05,.004]}>
      <boxGeometry args={[width*.87,width*.009,.008]}/>
      <meshStandardMaterial color="#fff6eb" emissive="#ffead5" emissiveIntensity={.65}/>
    </mesh>
    <mesh geometry={lettering} position={[0,-width*.15,.009]} scale={[width*.75,-width*.75,width*.75]}>
      <meshStandardMaterial color="#afa6ae" roughness={.35} metalness={.22}/>
    </mesh>
    <group ref={bottle} position={[0,bottleHeight/2,-depth*.45]} scale={bottleHeight/3.45}
      rotation-y={variant === "blush" ? .16 : -.16}>
      <BottleAsset variant={variant} glassRef={glassRef} surfaceDetail={1.2} material={<MeshTransmissionMaterial buffer={buffer} samples={6} resolution={512}
        transmission={1} thickness={.13} ior={1.32}
        roughness={.095} chromaticAberration={.025} anisotropicBlur={.01}
        color="#ffffff" attenuationColor="#ffffff" attenuationDistance={14.7}
        clearcoat={.65} clearcoatRoughness={.12} envMapIntensity={1.1} />}/>
    </group>
  </group>;
}

export default function FragranceDisplays({ photo, onReady, retaking }) {
  const { camera, gl, size, viewport } = useThree();
  const [layout,setLayout] = useState(null);
  const elapsed = useRef(0), ready = useRef(false);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const env = useEnvironment(studio);
  const bottles = useRef({});
  const portraitPlane = useRef(null);
  const [portrait,setPortrait] = useState(null);
  const backdrop = useMemo(() => new Color("#f7eaf0"), []);
  const bufferScale = Math.min(viewport.dpr, 2560 / Math.max(size.width,size.height));
  const buffer = useFBO(Math.max(1,Math.round(size.width*bufferScale)), Math.max(1,Math.round(size.height*bufferScale)));
  useEffect(() => {
    let active = true;
    const texture = new TextureLoader().load(photo, loaded => {
      if (active) setPortrait(loaded);
    });
    texture.colorSpace = SRGBColorSpace;
    return () => { active = false; texture.dispose(); };
  }, [photo]);
  useLayoutEffect(() => {
    const home = camera.position.clone(), rotation = camera.quaternion.clone();
    camera.position.set(0,0,8);
    camera.lookAt(0,0,0);
    gl.autoClear = true;
    return () => { camera.position.copy(home); camera.quaternion.copy(rotation); };
  }, [camera,gl]);
  useLayoutEffect(() => {
    const canvas = gl.domElement.getBoundingClientRect();
    const unit = 16*Math.tan(camera.fov*Math.PI/360)/canvas.height;
    const bounds = variants.map(variant => {
      const anchor = document.querySelector(`.lunar-treatment--${variant} .fragrance-bottle`);
      if (!anchor) return null;
      const rect = anchor.getBoundingClientRect();
      return {
        x: (rect.left+rect.width/2-canvas.left-canvas.width/2)*unit,
        y: (canvas.top+canvas.height/2-rect.bottom)*unit,
        width: rect.width*unit, height: Math.max(canvas.height-rect.bottom+canvas.top,rect.width)*unit*1.4,
        bottleHeight: Math.min(rect.height*.9,rect.width*1.18)*unit,
      };
    });
    const guide = document.querySelector(".mirror-print-slot");
    if (bounds.every(Boolean) && guide) {
      const sizing = guide.getBoundingClientRect();
      const photoUnit = unit * 10 / 8; // The portrait plane sits two units behind the pedestals.
      const aspect = portrait ? portrait.image.width / portrait.image.height : 1;
      const height = Math.min(sizing.height, sizing.width / aspect);
      setLayout({bounds, printHeight:height*photoUnit, printWidth:height*aspect*photoUnit,
        printY:(canvas.top+canvas.height/2-sizing.top-sizing.height/2)*photoUnit});
    }
  }, [camera,gl,size.width,size.height,portrait]);
  useFrame(({scene},delta) => {
    if (!layout) return;
    if (!ready.current) { ready.current = true; onReady(); }
    elapsed.current = Math.max(0, Math.min(1.05, elapsed.current + Math.min(delta,.1) * (retaking ? -1.05/.65 : 1)));
    const t = reducedMotion ? 1 : Math.min(1,elapsed.current/1.05);
    camera.position.z = 8 - 4*(1-t)**3;
    const target = gl.getRenderTarget();
    const background = scene.background;
    const toneMapping = gl.toneMapping;
    try {
      // Both shells sample the same lit pedestals, liquid and captured print.
      for (const variant of variants) {
        const { shell, labels } = bottles.current[variant];
        shell.visible = false;
        labels.forEach(label => { label.visible = false; });
      }
      if (portraitPlane.current) portraitPlane.current.visible = true;
      scene.background = backdrop;
      gl.toneMapping = NoToneMapping;
      gl.setRenderTarget(buffer);
      gl.render(scene,camera);
    } finally {
      gl.setRenderTarget(target);
      gl.toneMapping = toneMapping;
      scene.background = background;
      if (portraitPlane.current) portraitPlane.current.visible = false;
      for (const variant of variants) {
        const { shell, labels } = bottles.current[variant];
        shell.visible = true;
        labels.forEach(label => { label.visible = true; });
      }
    }
  });
  return <>
    <Environment map={env} environmentIntensity={.52}/>
    {portrait && layout && <mesh ref={portraitPlane} visible={false} position={[0,layout.printY,-2]}>
      <planeGeometry args={[layout.printWidth,layout.printHeight]}/>
      <meshBasicMaterial map={portrait} toneMapped={false}/>
    </mesh>}
    <hemisphereLight intensity={1.1} color="#fffafa" groundColor="#aa91a1"/>
    <directionalLight position={[-4,6,5]} intensity={1.6}/>
    <directionalLight position={[4,2,-2]} intensity={1.2} color="#ffdded"/>
    {layout && variants.map((variant,i)=><Pedestal key={variant} variant={variant} bounds={layout.bounds[i]} reducedMotion={reducedMotion}
      buffer={buffer.texture} glassRef={(shell, labels) => { bottles.current[variant] = { shell, labels }; }}/>)}
  </>;
}
