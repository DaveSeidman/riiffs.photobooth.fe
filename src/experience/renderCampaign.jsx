import { Component, Suspense, useEffect, useLayoutEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { MeshTransmissionMaterial } from "@react-three/drei";
import { MeshBasicMaterial, SRGBColorSpace, TextureLoader } from "three";
import BottleAsset from "../glass/BottleAsset.jsx";
import CameraEnvironment from "../glass/CameraEnvironment.jsx";
import { campaignArtwork, campaignCopyScale } from "./campaignLayout.js";
import { assetUrl } from "../api.js";
import { appConfig } from "../config.js";

class RenderBoundary extends Component {
  static getDerivedStateFromError() { return {failed:true}; }
  state = {failed:false};
  componentDidCatch(error) { this.props.fail(error); }
  render() { return this.state.failed ? null : this.props.children; }
}
const compositionWidth = 1200;
const compositionHeight = 1800;
const productCameraPosition = [2.7, 2.7, 32];

function ProductFrame({patch,photo,treatment,bottle,done,fail}) {
  const [texture,environment] = useLoader(TextureLoader,[patch,photo]);
  texture.colorSpace = environment.colorSpace = SRGBColorSpace;
  const {gl,scene,camera,setFrameloop} = useThree();
  const [lensX,lensY,lensZ] = productCameraPosition;
  const unitsPerPixelAt = z => 2 * (lensZ - z) * Math.tan(camera.fov * Math.PI / 360) / compositionHeight;
  // Recenter the crop at the bottle's original screen position after moving the lens.
  useLayoutEffect(() => {
    const unitsPerPixel = unitsPerPixelAt(0);
    camera.setViewOffset(compositionWidth,compositionHeight,
      bottle.x-lensX/unitsPerPixel,bottle.y+lensY/unitsPerPixel,bottle.width,bottle.height);
    return () => camera.clearViewOffset();
  }, [camera,bottle]);
  const patchAt = z => {
    const unitsPerPixel = unitsPerPixelAt(z);
    return {
      position: [
        (bottle.x + bottle.width / 2 - compositionWidth / 2) * unitsPerPixel + lensX*z/lensZ,
        (compositionHeight / 2 - bottle.y - bottle.height / 2) * unitsPerPixel + lensY*z/lensZ,
        z,
      ],
      width: bottle.width * unitsPerPixel,
      height: bottle.height * unitsPerPixel,
    };
  };
  const productView = patchAt(0);
  const backdropView = patchAt(-1);
  const backdrop = useRef();
  const product = useRef();
  const frames = useRef(0);
  useEffect(() => () => {
    useLoader.clear(TextureLoader,[patch,photo]);
    texture.dispose(); environment.dispose();
  },[texture,environment,patch,photo]);
  // Front-surface lettering must not appear in the background sampled through
  // the glass. Otherwise it is refracted once and drawn again as doubled text.
  useFrame(() => {
    product.current?.traverse(object => {
      if(object.userData.role==="label") object.visible=false;
    });
  },-1);
  useFrame(() => {
    product.current?.traverse(object => {
      if(object.userData.role==="label") object.visible=true;
    });
    gl.render(scene,camera);
  },1);
  useFrame(() => {
    if (++frames.current !== 3) return;
    requestAnimationFrame(async () => {
      // This is a still render. Release the GPU while encoding and uploading it.
      setFrameloop("never");
      try {
        const glass = await toBlob(gl.domElement,"image/png");
        // One cheap silhouette pass isolates the product from the photographic
        // backdrop. Its reflection must never mirror a rectangle of the photo.
        const material = new MeshBasicMaterial({color:"white",toneMapped:false});
        const previousMaterial = scene.overrideMaterial;
        const previousAlpha = gl.getClearAlpha();
        let mask;
        try {
          backdrop.current.visible = false;
          scene.overrideMaterial = material;
          gl.setClearAlpha(0);
          gl.render(scene,camera);
          mask = await toBlob(gl.domElement,"image/png");
        } finally {
          backdrop.current.visible = true;
          scene.overrideMaterial = previousMaterial;
          gl.setClearAlpha(previousAlpha);
          material.dispose();
        }
        done({glass,mask});
      }
      catch(error) { fail(error); }
    });
  });
  return <>
    <mesh ref={backdrop} position={backdropView.position}>
      <planeGeometry args={[backdropView.width,backdropView.height]}/>
      <meshBasicMaterial map={texture} toneMapped={false}/>
    </mesh>
    <CameraEnvironment source={{texture:environment,mirror:false}}
      settings={{cameraEnvironment:true,stillEnvironment:true,cameraEnvironmentStrength:treatment==="blush"?1.8:.4,environmentResolution:256,productSoftboxes:true}} />
    <ambientLight intensity={.3}/>
    <directionalLight position={[treatment==="pulse"?3:-3,4,5]} intensity={1.5}/>
    <directionalLight position={[treatment==="pulse"?-3:3,2,-2]} intensity={.6}/>
    <group ref={product} position={productView.position} scale={productView.height/3.45*.86}>
      <BottleAsset variant={treatment} campaign material={<MeshTransmissionMaterial
        backside samples={6} resolution={1024} backsideResolution={512}
        transmission={.92} thickness={.16} backsideThickness={.16 * (.3 / .22)} ior={1.46}
        backsideEnvMapIntensity={.45}
        roughness={.015} chromaticAberration={.012} anisotropicBlur={.003}
        color="#ffffff" attenuationDistance={15}
        clearcoat={1} clearcoatRoughness={.035} envMapIntensity={.55}
      />}/>
    </group>
  </>;
}
async function loadImage(url) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  return image;
}

// The stills come from the tracking scene's rose petal meshes and albedo.
// Place them in the open part of the portrait, below the copy and above the table.
async function addBlushPetals(context) {
  const base = import.meta.env.BASE_URL;
  const petals = await Promise.all([0, 1, 2].map(index =>
    loadImage(`${base}riiffs/petals/rose-petal-${index}.png`),
  ));
  const roseGlow = context.createRadialGradient(180, 720, 30, 180, 720, 450);
  roseGlow.addColorStop(0, "rgba(237, 105, 151, .13)");
  roseGlow.addColorStop(1, "rgba(237, 105, 151, 0)");
  context.fillStyle = roseGlow;
  context.fillRect(0, 0, 630, 1170);

  const placements = [
    {index: 1, x: 290, y: 520, size: 66, angle: -.6, opacity: .40, blur: 2.8},
    {index: 0, x: 95, y: 650, size: 122, angle: -.35, opacity: .68, blur: 1.4},
    {index: 2, x: 348, y: 785, size: 97, angle: .56, opacity: .58, blur: 2},
    {index: 1, x: 218, y: 930, size: 72, angle: .8, opacity: .42, blur: 3.2},
    {index: 0, x: 35, y: 1040, size: 109, angle: -1.1, opacity: .48, blur: 4},
  ];
  for (const {index, x, y, size, angle, opacity, blur} of placements) {
    const petal = petals[index];
    const height = size * petal.naturalHeight / petal.naturalWidth;
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.filter = `blur(${blur}px)`;
    context.globalAlpha = opacity;
    context.drawImage(petal, -size / 2, -height / 2, size, height);
    context.restore();
  }
}
const toBlob = (canvas,type="image/jpeg") => new Promise((resolve,reject) =>
  canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not encode the finished image.")),type,.97));

async function groundProduct(context,render,bottle,treatment) {
  const [glass,mask] = await Promise.all([
    createImageBitmap(render.glass),createImageBitmap(render.mask),
  ]);
  try {
    const product = document.createElement("canvas");
    product.width=bottle.width; product.height=bottle.height;
    const layer = product.getContext("2d");
    layer.drawImage(mask,0,0,product.width,product.height);
    const {data} = layer.getImageData(0,0,product.width,product.height);
    let bottom=-1,left=product.width,right=0;
    for(let y=0;y<product.height;y++) for(let x=0;x<product.width;x++) {
      if(data[(y*product.width+x)*4+3]<128) continue;
      bottom=Math.max(bottom,y); left=Math.min(left,x); right=Math.max(right,x);
    }
    if(bottom<0) throw new Error("The bottle silhouette could not be rendered.");
    layer.globalCompositeOperation="source-in";
    layer.drawImage(glass,0,0,product.width,product.height);
    const baseY=bottle.y+bottom+1;
    const centerX=bottle.x+(left+right)/2;
    const width=right-left;
    const reflection=document.createElement("canvas");
    reflection.width=product.width; reflection.height=1800-baseY;
    if(reflection.height>0) {
      const c=reflection.getContext("2d");
      c.save(); c.translate(0,bottom+1); c.scale(1,-1);
      c.drawImage(product,0,0); c.restore();
      c.globalCompositeOperation="destination-in";
      const fade=c.createLinearGradient(0,0,0,reflection.height);
      fade.addColorStop(0,treatment==="blush"?"rgba(0,0,0,.32)":"rgba(0,0,0,.42)");
      fade.addColorStop(1,"rgba(0,0,0,0)");
      c.fillStyle=fade; c.fillRect(0,0,reflection.width,reflection.height);
      context.save(); context.filter="blur(1.5px)";
      context.drawImage(reflection,bottle.x,baseY); context.restore();
    }
    // Broad table shadow, followed by a tighter contact shadow at the actual
    // rendered base. The silhouette also keeps both aligned if geometry changes.
    for(const [radiusX,radiusY,blur,opacity] of [
      [width*.57,12,10,treatment==="blush"?.18:.45],
      [width*.46,3,2,treatment==="blush"?.3:.65],
    ]) {
      context.save(); context.filter=`blur(${blur}px)`;
      context.fillStyle=`rgba(20,12,24,${opacity})`;
      context.beginPath(); context.ellipse(centerX,baseY,radiusX,radiusY,0,0,Math.PI*2);
      context.fill(); context.restore();
    }
    context.drawImage(product,bottle.x,bottle.y);
  } finally { glass.close(); mask.close(); }
}

async function composeCampaign(output,treatment,signal) {
  const photo = await loadImage(assetUrl(output.artwork));
  const layout = campaignArtwork;
  signal?.throwIfAborted();
  const canvas = document.createElement("canvas");
  canvas.width = 1200; canvas.height = 1800;
  const context = canvas.getContext("2d");
  context.drawImage(photo,0,0,1200,1800);
  if (treatment === "blush") await addBlushPetals(context);
  const bottle = {x:Math.round(layout.bottle.x*1200),y:Math.round(layout.bottle.y*1800),
    width:Math.round(layout.bottle.width*1200),height:Math.round(layout.bottle.height*1800)};
  const patch = document.createElement("canvas");
  patch.width=bottle.width; patch.height=bottle.height;
  patch.getContext("2d").drawImage(canvas,bottle.x,bottle.y,bottle.width,bottle.height,0,0,bottle.width,bottle.height);
  const patchUrl = URL.createObjectURL(await toBlob(patch,"image/png"));
  const photoUrl = URL.createObjectURL(await toBlob(canvas));
  const host = document.createElement("div");
  Object.assign(host.style,{position:"fixed",left:"-1400px",top:"0",width:`${bottle.width}px`,height:`${bottle.height}px`,pointerEvents:"none"});
  document.body.append(host);
  const root = createRoot(host);
  let abort,timeout;
  try {
    const render = await new Promise((resolve,reject) => {
      abort = () => reject(new DOMException("Render cancelled","AbortError"));
      signal?.addEventListener("abort",abort,{once:true});
      if (signal?.aborted) { abort(); return; }
      timeout = setTimeout(()=>reject(new Error("The glass render timed out. Please try again.")),30000);
      root.render(<RenderBoundary fail={reject}>
        <Canvas camera={{position:productCameraPosition,rotation:[0,0,0],fov:14,near:.1,far:50}}
          dpr={2} gl={{antialias:true,preserveDrawingBuffer:true,alpha:true}}>
          <Suspense fallback={null}><ProductFrame patch={patchUrl} photo={photoUrl} treatment={treatment} bottle={bottle}
            done={resolve} fail={reject}/></Suspense>
        </Canvas>
      </RenderBoundary>);
    });
    await groundProduct(context,render,bottle,treatment);
    const base = import.meta.env.BASE_URL;
    const logoTone = treatment === "pulse" ? "white" : "dark";
    const [house,product] = await Promise.all([
      loadImage(`${base}riiffs/riiffs-full-logo-${logoTone}.png`),loadImage(`${base}riiffs/lunar-${treatment}.svg`),
    ]);
    const title=layout.title,x=title.x*1200,y=title.y*1800,width=title.width*1200;
    const ink = treatment === "pulse" ? "#ffffff" : "#231f20";
    const houseWidth = Math.round(width * .30);
    const houseHeight = houseWidth * house.naturalHeight / house.naturalWidth;
    context.drawImage(house, x, y, houseWidth, houseHeight);

    const productTop = y + houseHeight + 44;
    const productHeight = Math.round(width * product.naturalHeight / product.naturalWidth);
    const productMark = document.createElement("canvas");
    productMark.width = Math.round(width);
    productMark.height = productHeight;
    const markContext = productMark.getContext("2d");
    markContext.drawImage(product, 0, 0, productMark.width, productHeight);
    markContext.globalCompositeOperation = "source-in";
    markContext.fillStyle = ink;
    markContext.fillRect(0, 0, productMark.width, productHeight);
    context.drawImage(productMark, x, productTop);

    context.fillStyle = ink;
    context.font = `${30 * campaignCopyScale}px Arial`;
    context.textAlign = layout.align;
    context.fillText("Scent From Another World", x, productTop + productHeight + 65, width);
    signal?.throwIfAborted();
    const form=new FormData();
    form.append("photo",await toBlob(canvas),"composition.jpg");
    form.append("layout",JSON.stringify({faces:[],faceCheck:"disabled",alignment:layout.align,title:layout.title,bottle:layout.bottle}));
    const response=await fetch(`${appConfig.apiUrl}/api/compositions/${output.photoId}`,{
      method:"POST",headers:{Authorization:`Bearer ${output.compositionToken}`},body:form,signal,
    });
    const completed=await response.json();
    if (!response.ok) throw new Error(completed.message || "Could not save the finished portrait.");
    return {...output,printStatus:completed.printStatus||output.printStatus,compositionVersion:3,compositionPending:false,postcard:`${output.postcard}?rendered=1`};
  } finally {
    clearTimeout(timeout);signal?.removeEventListener("abort",abort);
    root.unmount();host.remove();URL.revokeObjectURL(patchUrl);URL.revokeObjectURL(photoUrl);
  }
}


export async function renderCampaign(output,treatment,signal) {
  try { return await composeCampaign(output,treatment,signal); }
  catch (error) {
    if (!signal?.aborted) {
      await fetch(`${appConfig.apiUrl}/api/compositions/${output.photoId}`,{
        method:"POST",headers:{Authorization:`Bearer ${output.compositionToken}`,"Content-Type":"application/json"},
        body:JSON.stringify({failure:error.message}),signal:AbortSignal.timeout(3000),
      }).catch(()=>{});
    }
    throw error;
  }
}
