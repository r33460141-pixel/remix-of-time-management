import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { SkeletonUtils } from "three-stdlib";
import mapAsset from "@/assets/models/backrooms-map.glb.asset.json";
import hazmatAsset from "@/assets/models/hazmat.glb.asset.json";
import { MAP_TRANSFORM } from "./map-data";
import { lightState, type Player, type Session } from "./rules";
import { MAP_LADDER, MAP_EXIT, VENT_FLOOR } from "./uploaded-map";

export function ImportedMap({ session }: { session: Session }) {
  const { scene } = useGLTF(mapAsset.url);
  const clone = useMemo(() => {
    const c = scene.clone(true);
    const materials: { material: THREE.MeshBasicMaterial | THREE.MeshStandardMaterial; color: THREE.Color }[] = [];
    c.traverse((o) => { if (o instanceof THREE.Mesh) {
      o.receiveShadow = true;
      const copy = (m: THREE.Material) => {
        const material = m.clone();
        if (/wall|ceiling/i.test(m.name)) {
          material.onBeforeCompile = (shader) => {
            shader.vertexShader = "varying vec3 brWorldPosition;\n" + shader.vertexShader;
            shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", "brWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>");
            shader.fragmentShader = "varying vec3 brWorldPosition;\n" + shader.fragmentShader;
            shader.fragmentShader = shader.fragmentShader.replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\nif (abs(brWorldPosition.x - ${MAP_LADDER.x.toFixed(4)}) < 1.1 && brWorldPosition.z >= ${(MAP_LADDER.z - .5).toFixed(4)} && brWorldPosition.z <= ${(MAP_EXIT.z + 1).toFixed(4)} && brWorldPosition.y > ${VENT_FLOOR.toFixed(4)}) discard;`);
          };
          material.customProgramCacheKey = () => "backrooms-vent-opening";
        }
        if (material instanceof THREE.MeshBasicMaterial || material instanceof THREE.MeshStandardMaterial) materials.push({ material, color: material.color.clone() });
        return material;
      };
      o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
    } });
    return { scene: c, materials };
  }, [scene]);
  useFrame(({ gl }) => {
    gl.domElement.parentElement?.setAttribute("data-scene-ready", "1");
    const state = lightState(session.elapsed), lit = state === "on" || (state === "flicker" && Math.floor(session.elapsed * 14) % 2 === 0);
    for (const { material, color } of clone.materials) material.color.copy(color).multiplyScalar(lit ? 1 : .08);
  });
  return <group name="uploaded-backrooms-map" position={MAP_TRANSFORM.position} scale={MAP_TRANSFORM.scale}><primitive object={clone.scene} /></group>;
}

export function HazmatAvatar({ player }: { player: Player }) {
  const { scene } = useGLTF(hazmatAsset.url);
  const model = useMemo(() => {
    const clone = SkeletonUtils.clone(scene);
    clone.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(clone), height = bounds.max.y - bounds.min.y;
    const wrapper = new THREE.Group(); wrapper.add(clone);
    wrapper.scale.setScalar(1.95 / height);
    const center = bounds.getCenter(new THREE.Vector3());
    clone.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z));
    wrapper.updateMatrixWorld(true);
    const joints: { bone: THREE.Bone; base: THREE.Quaternion; axis: THREE.Vector3; side: number; arm: boolean }[] = [];
    clone.traverse((o) => {
      if (o instanceof THREE.Mesh) { o.castShadow = true; o.frustumCulled = false; }
      if (!(o instanceof THREE.Bone) || !/^(Left|Right)(Arm|UpLeg)_/.test(o.name)) return;
      const arm = o.name.includes("Arm"), side = o.name.startsWith("Left") ? 1 : -1;
      const parentQ = o.parent?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion();
      if (arm) {
        const child = o.children.find((c) => c instanceof THREE.Bone);
        if (child) {
          const direction = child.getWorldPosition(new THREE.Vector3()).sub(o.getWorldPosition(new THREE.Vector3())).normalize();
          const turn = new THREE.Quaternion().setFromUnitVectors(direction, new THREE.Vector3(side * .12, -1, 0).normalize());
          o.quaternion.premultiply(parentQ.clone().invert().multiply(turn).multiply(parentQ));
        }
      }
      joints.push({ bone: o, base: o.quaternion.clone(), axis: new THREE.Vector3(1, 0, 0).applyQuaternion(parentQ.clone().invert()), side, arm });
    });
    return { wrapper, joints };
  }, [scene]);
  useFrame(({ clock, gl }) => {
    gl.domElement.parentElement?.setAttribute("data-hazmat-ready", "1");
    const swing = player.moving ? Math.sin(clock.elapsedTime * (player.sprint ? 14 : 9)) * (player.sprint ? .65 : .4) : 0;
    for (const j of model.joints) j.bone.quaternion.copy(j.base).premultiply(new THREE.Quaternion().setFromAxisAngle(j.axis, swing * j.side * (j.arm ? -.7 : 1)));
  });
  return <group name="uploaded-hazmat-player" scale={player.crouch ? [1, .72, 1] : [1, 1, 1]}><primitive object={model.wrapper} /></group>;
}