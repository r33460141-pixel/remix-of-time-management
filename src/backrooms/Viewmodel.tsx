import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { SkeletonUtils } from "three-stdlib";
import pistolAsset from "@/assets/models/pistol-new.glb.asset.json";
import fistsAsset from "@/assets/models/fists.glb.asset.json";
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
    const aim = live.aiming ? "Aim_" : "";
    let clip = live.controls.forward || live.controls.strafe ? live.controls.sprint && !live.aiming ? "RIG_UE5_Comando_Run" : `RIG_UE5_Comando_${aim}Walk` : `RIG_UE5_Comando_${aim}Idle`;
    if (live.session.inv.reloadLeft > 0) clip = "RIG_UE5_Comando_Reload";
    if (state.current.shot !== nextShot) {
      state.current.shot = nextShot; state.current.fireUntil = clock.elapsedTime + .58;
      model.actions.get("RIG_UE5_Comando_Fire")?.reset();
    }
    if (clock.elapsedTime < state.current.fireUntil) clip = `RIG_UE5_Comando_${aim}Fire`;
    if (clip !== state.current.clip) {
      model.actions.get(state.current.clip)?.fadeOut(.12);
      const action = model.actions.get(clip);
      if (action) { action.reset().fadeIn(.12).play(); if (clip.endsWith("_Fire") || clip.endsWith("_Reload")) action.setLoop(THREE.LoopOnce, 1); }
      state.current.clip = clip;
    }
    gl.domElement.parentElement?.setAttribute("data-viewmodel-animation", clip);
    model.wrapper.position.x = live.aiming ? .03 : .19;
    model.wrapper.position.z = live.aiming ? -.48 : -.65;
    if (!live.paused) model.mixer.update(Math.min(delta, .05));
  });
  useEffect(() => {
    model.actions.get("RIG_UE5_Comando_Idle")?.play();
    return () => { model.mixer.stopAllAction(); };
  }, [model]);
  return <primitive object={model.wrapper} />;
}

function Fists({ live }: { live: Live }) {
  const gltf = useGLTF(fistsAsset.url);
  const model = useMemo(() => {
    const clone = SkeletonUtils.clone(gltf.scene), mixer = new THREE.AnimationMixer(clone);
    const actions = new Map(gltf.animations.map(clip => [clip.name, mixer.clipAction(clip)]));
    clone.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const originals = Array.isArray(o.material) ? o.material : [o.material];
      if (originals.some(m => m.name === "Skybox")) { o.visible = false; o.geometry = new THREE.BufferGeometry(); return; }
      o.frustumCulled = false; o.renderOrder = 100;
      const copy = (original: THREE.Material) => {
        const m = original.clone(); m.depthTest = false; m.depthWrite = false;
        if (m instanceof THREE.MeshStandardMaterial) {
          m.emissiveIntensity = .05;
          if (original.name === "Uniform") { m.map = null; m.emissiveMap = null; m.color.set(colorToken("suit")); m.emissive.set(colorToken("suit")); m.metalness = 0; m.roughness = .85; }
        }
        return m;
      };
      o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
    });
    actions.get("rig|Idle")?.play(); mixer.update(.01); clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone), center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const wrapper = new THREE.Group(); wrapper.add(clone);
    wrapper.scale.setScalar(.8 / Math.max(size.x, .1)); clone.position.sub(center);
    wrapper.position.set(0, -.32, -.55); wrapper.rotation.y = Math.PI;
    return { wrapper, mixer, actions };
  }, [gltf]);
  const state = useRef({ clip: "rig|Idle", punch: live.punch ?? 0, inspect: live.inspect ?? 0, once: "", until: 0 });
  useFrame(({ gl, clock }, delta) => {
    gl.domElement.parentElement?.setAttribute("data-hand-ready", "1");
    const nextPunch = live.punch ?? 0, nextInspect = live.inspect ?? 0;
    if (state.current.punch !== nextPunch || state.current.inspect !== nextInspect) {
      const punch = state.current.punch !== nextPunch;
      state.current.punch = nextPunch; state.current.inspect = nextInspect;
      state.current.once = punch ? nextPunch % 2 ? "rig|Punch" : "rig|Punch_2" : "rig|Inspect";
      const action = model.actions.get(state.current.once);
      state.current.until = clock.elapsedTime + (action?.getClip().duration ?? .7);
      action?.reset();
    }
    const clip = clock.elapsedTime < state.current.until ? state.current.once : live.controls.forward || live.controls.strafe ? live.controls.sprint ? "rig|Run" : "rig|Walk" : "rig|Idle";
    if (state.current.clip !== clip) {
      model.actions.get(state.current.clip)?.fadeOut(.12);
      const action = model.actions.get(clip);
      if (action) { action.reset().fadeIn(.12).play(); action.setLoop(clip === "rig|Idle" || clip === "rig|Walk" || clip === "rig|Run" ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); action.clampWhenFinished = true; }
      state.current.clip = clip;
    }
    gl.domElement.parentElement?.setAttribute("data-viewmodel-animation", clip);
    if (!live.paused) model.mixer.update(Math.min(delta, .05));
  });
  useEffect(() => () => { model.mixer.stopAllAction(); }, [model]);
  return <primitive object={model.wrapper} />;
}

export function Viewmodel({ live }: { live: Live }) {
  return live.session.inv.gun && !live.unarmed ? <Pistol live={live} /> : <Fists live={live} />;
}

export function DroppedPistol() {
  const gltf = useGLTF(pistolAsset.url);
  const model = useMemo(() => {
    const clone = SkeletonUtils.clone(gltf.scene);
    new THREE.AnimationMixer(clone).clipAction(gltf.animations.find(c => c.name === "RIG_UE5_Comando_Idle") ?? new THREE.AnimationClip("empty", 0, [])).play();
    let gun: THREE.Mesh | undefined;
    clone.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const materials = Array.isArray(o.material) ? o.material : [o.material];
      o.visible = materials.some(m => m.name === "HIpistol");
      if (o.visible) gun = o;
    });
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gun ?? clone), center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    clone.position.sub(center);
    const wrapper = new THREE.Group(); wrapper.add(clone); wrapper.scale.setScalar(.42 / Math.max(size.x, size.y, size.z)); wrapper.rotation.z = Math.PI / 2;
    return wrapper;
  }, [gltf]);
  return <primitive object={model} />;
}
