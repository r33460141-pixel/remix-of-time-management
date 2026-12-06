import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { SkeletonUtils } from "three-stdlib";
import pistolAsset from "@/assets/models/pistol.glb.asset.json";
import hazmatAsset from "@/assets/models/hazmat.glb.asset.json";
import { colorToken } from "./materials";
import type { Live } from "./Scene";

// Keep only triangles belonging to the requested arm joints, retaining UVs.
function armGeometry(mesh: THREE.SkinnedMesh, match: (name: string) => boolean) {
  const geometry = mesh.geometry.clone(), joints = geometry.getAttribute("skinIndex"), weights = geometry.getAttribute("skinWeight");
  const allowed = mesh.skeleton.bones.map((bone) => match(bone.name));
  const included = (v: number) => {
    let weight = 0;
    for (let k = 0; k < 4; k++) if (allowed[joints.getComponent(v, k)]) weight += weights.getComponent(v, k);
    return weight > .5;
  };
  const source = geometry.index, count = source?.count ?? geometry.getAttribute("position").count, indices: number[] = [];
  for (let i = 0; i < count; i += 3) {
    const a = source?.getX(i) ?? i, b = source?.getX(i + 1) ?? i + 1, c = source?.getX(i + 2) ?? i + 2;
    if (included(a) && included(b) && included(c)) indices.push(a, b, c);
  }
  geometry.setIndex(indices); return geometry;
}

function Pistol({ live }: { live: Live }) {
  const gltf = useGLTF(pistolAsset.url);
  const model = useMemo(() => {
    const clone = SkeletonUtils.clone(gltf.scene), mixer = new THREE.AnimationMixer(clone);
    const actions = new Map(gltf.animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
    actions.get("RIG_UE5_Comando_Idle")?.play(); mixer.update(.1); clone.updateMatrixWorld(true);
    let gun: THREE.Mesh | undefined;
    clone.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.frustumCulled = false; o.renderOrder = 100;
      const copy = (original: THREE.Material) => {
        const material = original.clone(); material.depthTest = false; material.depthWrite = false;
        if (material instanceof THREE.MeshStandardMaterial && original.name.includes("Shirt")) {
          material.map = null; material.color.set(colorToken("suit")); material.metalness = 0; material.roughness = .85;
        }
        return material;
      };
      const originals = Array.isArray(o.material) ? o.material : [o.material];
      if (originals.some((m) => m.name.includes("Shirt")) && o instanceof THREE.SkinnedMesh) o.geometry = armGeometry(o, (n) => /arm|hand|finger|thumb|palm|f_index|f_middle|f_ring|f_pinky/i.test(n));
      if (originals.some((m) => m.name === "HIpistol")) gun = o;
      o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
    });
    const bounds = new THREE.Box3().setFromObject(gun ?? clone), size = bounds.getSize(new THREE.Vector3());
    const scale = .42 / Math.max(size.x, size.y, size.z), center = bounds.getCenter(new THREE.Vector3());
    const wrapper = new THREE.Group(); wrapper.add(clone); wrapper.scale.setScalar(scale);
    clone.position.sub(center); wrapper.rotation.y = Math.PI; wrapper.position.set(.19, -.25, -.65);
    return { wrapper, mixer, actions, clone, gun };
  }, [gltf]);
  const state = useRef({ clip: "RIG_UE5_Comando_Idle", shot: live.shot ?? 0, fireUntil: 0 });
  useFrame(({ gl, clock }, delta) => {
    gl.domElement.parentElement?.setAttribute("data-pistol-ready", "1");
    const nextShot = live.shot ?? 0;
    let clip = live.controls.forward || live.controls.strafe ? live.controls.sprint ? "RIG_UE5_Comando_Run" : "RIG_UE5_Comando_Walk" : "RIG_UE5_Comando_Idle";
    if (state.current.shot !== nextShot) {
      state.current.shot = nextShot; state.current.fireUntil = clock.elapsedTime + .58;
      model.actions.get("RIG_UE5_Comando_Fire")?.reset();
    }
    if (clock.elapsedTime < state.current.fireUntil) clip = "RIG_UE5_Comando_Fire";
    if (clip !== state.current.clip) {
      model.actions.get(state.current.clip)?.fadeOut(.12);
      const action = model.actions.get(clip);
      if (action) { action.reset().fadeIn(.12).play(); if (clip.endsWith("_Fire")) action.setLoop(THREE.LoopOnce, 1); }
      state.current.clip = clip;
    }
    if (!live.paused) model.mixer.update(Math.min(delta, .05));
  });
  useEffect(() => {
    model.actions.get("RIG_UE5_Comando_Idle")?.play();
    return () => { model.mixer.stopAllAction(); };
  }, [model]);
  return <primitive object={model.wrapper} />;
}

function HazmatHand() {
  const { scene } = useGLTF(hazmatAsset.url);
  const arm = useMemo(() => {
    const clone = SkeletonUtils.clone(scene); clone.updateMatrixWorld(true);
    const group = new THREE.Group();
    const shoulder = clone.getObjectByName("RightArm_49"), hand = clone.getObjectByName("RightHand_47");
    if (!shoulder || !hand) return group;
    const from = shoulder.getWorldPosition(new THREE.Vector3()), to = hand.getWorldPosition(new THREE.Vector3());
    const direction = to.clone().sub(from), desired = new THREE.Vector3(-.05, .28, -.5);
    const rotation = new THREE.Quaternion().setFromUnitVectors(direction.clone().normalize(), desired.clone().normalize());
    const transform = new THREE.Matrix4().compose(new THREE.Vector3(), rotation, new THREE.Vector3().setScalar(desired.length() / direction.length()));
    clone.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return;
      const geometry = armGeometry(o, (name) => /^Right(Arm|ForeArm|Hand)/.test(name));
      const positions = geometry.getAttribute("position"), point = new THREE.Vector3(); o.skeleton.update();
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i); o.applyBoneTransform(i, point); point.applyMatrix4(o.matrixWorld).sub(from).applyMatrix4(transform).add(new THREE.Vector3(.36, -.6, -.08));
        positions.setXYZ(i, point.x, point.y, point.z);
      }
      geometry.computeVertexNormals();
      const material = Array.isArray(o.material) ? o.material[0]?.clone() : o.material.clone();
      if (!material) return;
      material.depthTest = false; material.depthWrite = false;
      if (material instanceof THREE.MeshStandardMaterial) { material.emissive.copy(colorToken("light")); material.emissiveMap = material.map; material.emissiveIntensity = .25; }
      const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; mesh.renderOrder = 100; group.add(mesh);
    });
    return group;
  }, [scene]);
  useFrame(({ gl, camera }) => {
    if (camera instanceof THREE.PerspectiveCamera) arm.position.x = Math.min(0, (camera.aspect - 1) * .32);
    gl.domElement.parentElement?.setAttribute("data-hand-ready", "1");
  });
  return <primitive object={arm} />;
}

export function Viewmodel({ live }: { live: Live }) {
  return live.session.inv.gun ? <Pistol live={live} /> : <HazmatHand />;
}