import { cloneElement, useEffect, useLayoutEffect, useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Box3, MeshBasicMaterial, Raycaster, RepeatWrapping, TextureLoader, Vector3 } from "three";
import { shadeBottleLiquid } from "./bottleLiquid.js";
import { applyBottleLettering } from "./bottle-lettering.js";

const bottleScale = .85;
const bottleCenter = 2.04;

export default function BottleAsset({ variant, material, glassRef, surfaceDetail = 1, campaign = false }) {
  const base = import.meta.env.BASE_URL;
  const { scene: original } = useGLTF(`${base}models/lunar-${variant}.glb`);
  const normalMap = useLoader(TextureLoader, `${base}textures/bottle-glass-normal.png`);
  const blush = variant.startsWith("blush");
  const normalStrength = (blush ? .084 : .14) * surfaceDetail;

  const { scene, glass, lettering, labels, fills, ownedGeometry } = useMemo(() => {
    const scene = original.clone(true);
    const shells = [], parts = [], remove = [], labels = [], ownedGeometry = [];
    const fills = new Map();
    const clear = variant.endsWith("-clear");
    const lettering = new MeshBasicMaterial({
      color: "#ffffff", toneMapped: false, transparent: true, depthWrite: false,
    });
    scene.updateMatrixWorld(true);
    scene.traverse(object => {
      if (!object.isMesh) return;
      const { role } = object.userData;
      if (role === "label") {
        const originalGeometry = object.geometry;
        applyBottleLettering(object);
        if (object.geometry !== originalGeometry) ownedGeometry.push(object.geometry);
        object.material = lettering;
        labels.push(object);
      }
      if (role === "liquid" && !clear) {
        if (campaign) {
          object.geometry.computeBoundingBox();
          const {min,max} = object.geometry.boundingBox;
          const geometry = object.geometry.clone();
          const position = geometry.attributes.position;
          const centerX = (min.x + max.x) / 2;
          const centerZ = (min.z + max.z) / 2;
          const halfX = (max.x - min.x) / 2;
          const halfZ = (max.z - min.z) / 2;
          const shoulder = .64;
          const floor = min.y - (blush ? .022 : .048);
          const flatten = blush ? .34 : .24;
          for (let i = 0; i < position.count; i++) {
            const x = position.getX(i) - centerX;
            const z = position.getZ(i) - centerZ;
            const diagonal = Math.sin(2 * Math.atan2(z / halfZ, x / halfX));
            const scale = 1 + .12 * diagonal ** 2;
            position.setX(i, centerX + x * scale);
            position.setZ(i, centerZ + z * scale);
            const y = position.getY(i);
            if (y < shoulder) {
              const t = (y - min.y) / (shoulder - min.y);
              const profile = t - flatten * t * (1 - t) ** 2;
              position.setY(i, floor + (shoulder - floor) * profile);
            }
          }
          geometry.computeVertexNormals();
          geometry.computeBoundingBox();
          geometry.computeBoundingSphere();
          object.geometry = geometry;
          ownedGeometry.push(geometry);
        }
        const source = object.material;
        if (!fills.has(source)) {
          const fill = source.clone();
          // The shell bends the already-rendered pigmented liquid.
          fill.transmission = 0;
          fill.transparent = false;
          fill.opacity = 1;
          fill.depthWrite = true;
          shadeBottleLiquid(fill, blush, campaign);
          fills.set(source, fill);
        }
        object.material = fills.get(source);
      }
      if (role !== "glass" && !(clear && role === "liquid")) return;
      remove.push(object);
      if (/neck.?seat/i.test(object.name)) return;
      if (role === "glass") shells.push({ mesh: object, box: new Box3().setFromObject(object) });
      const geometry = object.geometry.index
        ? object.geometry.toNonIndexed()
        : object.geometry.clone();
      geometry.applyMatrix4(object.matrixWorld);
      for (const key of Object.keys(geometry.attributes)) {
        if (!["position", "normal", "uv"].includes(key)) geometry.deleteAttribute(key);
      }
      parts.push(geometry);
    });

    shells.sort((a, b) => a.box.min.y - b.box.min.y);
    const [body] = shells;
    if (body) {
      const ray = new Raycaster(new Vector3(0, 0, body.box.max.z + .1), new Vector3(0, 0, -1));
      const position = new Vector3();
      for (const label of labels) {
        label.getWorldPosition(position);
        ray.ray.origin.x = position.x;
        ray.ray.origin.y = position.y;
        const surface = ray.intersectObject(body.mesh)[0];
        position.z = (surface?.point.z ?? body.box.max.z) + .005;
        label.position.copy(label.parent.worldToLocal(position));
      }
    }
    remove.forEach(object => object.removeFromParent());
    const glass = mergeGeometries(parts, false);
    parts.forEach(part => part.dispose());
    glass.scale(bottleScale, bottleScale, bottleScale);
    glass.translate(0, -bottleCenter * bottleScale, 0);
    return { scene, glass, lettering, labels, fills, ownedGeometry };
  }, [original, variant, blush, campaign]);

  useLayoutEffect(() => {
    // Match the glTF UV origin on the merged transmission mesh.
    normalMap.flipY = false;
    normalMap.wrapS = normalMap.wrapT = RepeatWrapping;
    normalMap.needsUpdate = true;
  }, [normalMap]);
  useEffect(() => () => {
    glass.dispose();
    lettering.dispose();
    fills.forEach(fill => fill.dispose());
    ownedGeometry.forEach(geometry => geometry.dispose());
  }, [glass, lettering, fills, ownedGeometry]);

  return (
    <>
      <primitive object={scene} scale={bottleScale} position={[0, -bottleCenter * bottleScale, 0]} />
      <mesh ref={node => glassRef?.(node, labels)} geometry={glass}>
        {cloneElement(material, {
          normalMap,
          normalScale: [normalStrength, normalStrength],
          clearcoatNormalMap: normalMap,
          clearcoatNormalScale: [normalStrength * 1.4, normalStrength * 1.4],
        })}
      </mesh>
    </>
  );
}
