import { useEffect, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Box3, Color, MeshBasicMaterial, Vector3 } from "three";

export default function BottleAsset({ variant, material, glassRef, studio=false }) {
  const { scene: original } = useGLTF(
    `${import.meta.env.BASE_URL}models/lunar-${variant}.glb`,
  );
  const { scene, glass, lettering, studioMaterials } = useMemo(() => {
    const scene = original.clone(true),
      parts = [],
      remove = [];
    const lettering = new MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
    const studioMaterials = new Map();
    scene.updateMatrixWorld(true);
    scene.traverse((object) => {
      if (object.isMesh && object.userData.role === "label")
        object.material = lettering;
      if(studio && object.isMesh && ["liquid","shimmer"].includes(object.userData.role)) {
        // Uniform radial scaling retains the lathed vessel's symmetry while
        // restoring the clear margin visible in the product photographs.
        const radius=variant==="blush"?.86:.92;
        object.scale.x*=radius;object.scale.z*=radius;
      }
      if (studio && object.isMesh && object.userData.role === "liquid") {
        const originalMaterial=object.material;
        if(!studioMaterials.has(originalMaterial)) {
          const liquid=originalMaterial.clone();
          liquid.roughness=.18;
          liquid.clearcoat=.8;
          liquid.clearcoatRoughness=.16;
          liquid.transmission=.22;
          liquid.thickness=.45;
          liquid.envMapIntensity=1.15;
          liquid.emissive.set("white");
          liquid.emissiveMap=liquid.map;
          liquid.emissiveIntensity=.07;
          // The photography shows a softly pearlescent suspension, with fine
          // champagne flecks. Keep this surface treatment inside the product;
          // the clear shell continues to use real scene refraction.
          liquid.onBeforeCompile=shader=>{
            shader.uniforms.pearlColour={value:new Color(variant==="blush"?"#f2a29b":"#b5cdff")};
            shader.uniforms.pearlStrength={value:variant==="blush"?.18:.025};
            shader.vertexShader=shader.vertexShader
              .replace("#include <common>","#include <common>\nvarying vec3 bottleSurface;")
              .replace("#include <begin_vertex>","#include <begin_vertex>\nbottleSurface=position;");
            shader.fragmentShader=shader.fragmentShader
              .replace("#include <common>",`#include <common>
                varying vec3 bottleSurface;
                uniform vec3 pearlColour;
                uniform float pearlStrength;
                float bottleFleck(vec3 p) {
                  p=fract(p*.1031);p+=dot(p,p.yzx+33.33);
                  return fract((p.x+p.y)*p.z);
                }`)
              .replace("#include <map_fragment>",`#include <map_fragment>
                diffuseColor.rgb=mix(diffuseColor.rgb,pearlColour,pearlStrength);
                float fleck=step(.99,bottleFleck(floor(bottleSurface*100.)));
                diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.68,.43),fleck*.75);`);
          };
          liquid.customProgramCacheKey=()=>`lunar-studio-pearl-${variant}`;
          studioMaterials.set(originalMaterial,liquid);
        }
        object.material=studioMaterials.get(originalMaterial);
      }
      if (
        !object.isMesh ||
        !(
          object.userData.role === "glass" ||
          (variant.endsWith("-clear") && object.userData.role === "liquid")
        )
      )
        return;
      const geometry = object.geometry.index
        ? object.geometry.toNonIndexed()
        : object.geometry.clone();
      geometry.applyMatrix4(object.matrixWorld);
      for (const key of Object.keys(geometry.attributes))
        if (!["position", "normal"].includes(key))
          geometry.deleteAttribute(key);
      parts.push(geometry);
      remove.push(object);
    });
    remove.forEach((object) => object.removeFromParent());
    const glass = mergeGeometries(parts, false);
    parts.forEach((part) => part.dispose());
    // Some exports retained the old, shallow label depth after the glass was
    // made square. Keep the printed lettering just outside the front surface.
    glass.computeBoundingBox();
    const front = glass.boundingBox.max.z + .005;
    scene.traverse(object => {
      if(!object.isMesh || object.userData.role!=="label") return;
      const label = new Box3().setFromObject(object);
      const position = object.getWorldPosition(new Vector3());
      position.z += front-label.min.z;
      object.position.copy(object.parent.worldToLocal(position));
      object.updateMatrixWorld(true);
    });
    glass.scale(0.85, 0.85, 0.85);
    glass.translate(0, -2.04 * 0.85, 0);
    return { scene, glass, lettering, studioMaterials };
  }, [original, variant, studio]);
  useEffect(() => () => {
    glass.dispose();
    lettering.dispose();
    studioMaterials.forEach(material=>material.dispose());
  }, [glass, lettering, studioMaterials]);
  return (
    <>
      <primitive object={scene} scale={0.85} position={[0, -2.04 * 0.85, 0]} />
      <mesh ref={glassRef} geometry={glass}>{material}</mesh>
    </>
  );
}
