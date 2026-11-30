import { Component, Suspense, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { MeshTransmissionMaterial } from "@react-three/drei";
import { MeshBasicMaterial, SRGBColorSpace, TextureLoader } from "three";
import BottleAsset from "../glass/BottleAsset.jsx";
import CameraEnvironment from "../glass/CameraEnvironment.jsx";
import { photoFaceBoxes } from "./countPhotoFaces.js";
import { campaignLayout } from "./campaignLayout.js";
import { assetUrl } from "../api.js";
import { appConfig } from "../config.js";

class RenderBoundary extends Component {
  static getDerivedStateFromError() { return {failed:true}; }
  state = {failed:false};
  componentDidCatch(error) { this.props.fail(error); }
  render() { return this.state.failed ? null : this.props.children; }
}
function ProductFrame({patch,photo,treatment,width,height,done,fail}) {
  const [texture,environment] = useLoader(TextureLoader,[patch,photo]);
  texture.colorSpace = environment.colorSpace = SRGBColorSpace;
  const {gl,scene,camera} = useThree();
  const backdrop = useRef();
  const frames = useRef(0);
  useEffect(() => () => {
    useLoader.clear(TextureLoader,[patch,photo]);
    texture.dispose(); environment.dispose();
  },[texture,environment,patch,photo]);
  useFrame(() => {
    if (++frames.current !== 3) return;
    requestAnimationFrame(async () => {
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
    <mesh ref={backdrop} position={[0,0,-1]}>
      <planeGeometry args={[width/600,height/600]}/>
      <meshBasicMaterial map={texture} toneMapped={false}/>
    </mesh>
    <CameraEnvironment source={{texture:environment,mirror:false}}
      settings={{cameraEnvironment:true,stillEnvironment:true,cameraEnvironmentStrength:.4}} />
    <ambientLight intensity={.4}/>
    <directionalLight position={[0,3,6]} intensity={1.0}/>
    <group scale={height/600/3.45*.88} rotation={[0,0,0]}>
      <BottleAsset variant={treatment} material={<MeshTransmissionMaterial
        transmissionSampler samples={4} resolution={512}
        transmission={1} thickness={.08} ior={1.32}
        roughness={.025} chromaticAberration={.025} anisotropicBlur={.005}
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
    layer.drawImage(mask,0,0);
    const {data} = layer.getImageData(0,0,product.width,product.height);
    let bottom=-1,left=product.width,right=0;
    for(let y=0;y<product.height;y++) for(let x=0;x<product.width;x++) {
      if(data[(y*product.width+x)*4+3]<128) continue;
      bottom=Math.max(bottom,y); left=Math.min(left,x); right=Math.max(right,x);
    }
    if(bottom<0) throw new Error("The bottle silhouette could not be rendered.");
    layer.globalCompositeOperation="source-in";
    layer.drawImage(glass,0,0);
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
  const faces = await photoFaceBoxes(photo,{maxFaces:12});
  const layout = campaignLayout(faces);
  signal?.throwIfAborted();
  const canvas = document.createElement("canvas");
  canvas.width = 1200; canvas.height = 1800;
  const context = canvas.getContext("2d");
  context.drawImage(photo,0,0,1200,1800);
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
        <Canvas orthographic camera={{position:[0,0,8],zoom:600,near:.1,far:50}}
          dpr={1} gl={{antialias:true,preserveDrawingBuffer:true,alpha:true}}>
          <Suspense fallback={null}><ProductFrame patch={patchUrl} photo={photoUrl} treatment={treatment}
            width={bottle.width} height={bottle.height} done={resolve} fail={reject}/></Suspense>
        </Canvas>
      </RenderBoundary>);
    });
    await groundProduct(context,render,bottle,treatment);
    const base = import.meta.env.BASE_URL;
    const [house,product] = await Promise.all([
      loadImage(`${base}riiffs/riiffs-logo.png`),loadImage(`${base}riiffs/lunar-${treatment}.svg`),
    ]);
    const title=layout.title,x=title.x*1200,y=title.y*1800,width=title.width*1200;
    const region=context.getImageData(Math.round(x),Math.round(y),Math.round(width),Math.round(title.height*1800));
    let light=0;
    for(let i=0;i<region.data.length;i+=16) light+=.2126*region.data[i]+.7152*region.data[i+1]+.0722*region.data[i+2];
    const mean=light/(region.data.length/16);
    const ink=mean>145?"#472437":"#ffffff";
    function logo(image,left,top,w) {
      const layer=document.createElement("canvas");
      layer.width=Math.round(w); layer.height=Math.round(w*image.naturalHeight/image.naturalWidth);
      const c=layer.getContext("2d");
      c.drawImage(image,0,0,layer.width,layer.height);
      c.globalCompositeOperation="source-in";c.fillStyle=ink;c.fillRect(0,0,layer.width,layer.height);
      context.drawImage(layer,left,top);
    }
    logo(house,x,y,width*.38);
    logo(product,x,y+98,width);
    context.fillStyle=ink;context.font="23px Arial";
    context.fillText("Scent From Another World",x,y+98+width*product.naturalHeight/product.naturalWidth+44,width);
    signal?.throwIfAborted();
    const form=new FormData();
    form.append("photo",await toBlob(canvas),"composition.jpg");
    form.append("layout",JSON.stringify({faces,title:layout.title,bottle:layout.bottle}));
    const response=await fetch(`${appConfig.apiUrl}/api/compositions/${output.photoId}`,{
      method:"POST",headers:{Authorization:`Bearer ${output.compositionToken}`},body:form,signal,
    });
    if (!response.ok) throw new Error((await response.json()).message || "Could not save the finished portrait.");
    return {...output,compositionVersion:3,compositionPending:false,postcard:`${output.postcard}?rendered=1`};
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
