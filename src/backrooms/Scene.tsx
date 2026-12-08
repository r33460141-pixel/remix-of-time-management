import { Canvas, useFrame } from "@react-three/fiber";
import { Component, Suspense, useLayoutEffect, useMemo, useEffect, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { useGLTF, useAnimations } from "@react-three/drei";
import { SkeletonUtils } from "three-stdlib";
import { SIZE, WALL_H } from "@/game/maze";
import { LEVELS, lightState, phaseAt, stepSession, nearby, nearThing, visibleProp, dropPose, DESK_TOP, type Prop, type Session, type Controls, type Player } from "./rules";
import { colorToken, makeMaterials, type Materials } from "./materials";
import entityModel from "@/assets/models/entity-3.glb.asset.json";
import clarkModel from "@/assets/models/captain-clark.glb.asset.json";
import { HazmatAvatar, ImportedMap } from "./UploadedModels";
import { Viewmodel, DroppedPistol } from "./Viewmodel";
import { MAP_LADDER, MAP_EXIT, VENT_FLOOR, PARKOUR_BLOCKS } from "./uploaded-map";
import { gameSound } from "./sound";

class ModelBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function MonsterModel({ url }: { url: string }) {
  const { scene, animations } = useGLTF(url);
  const clone = useMemo(() => {
    const c = SkeletonUtils.clone(scene) as THREE.Group;
    const box = new THREE.Box3().setFromObject(c), size = box.getSize(new THREE.Vector3());
    c.scale.setScalar(2.4 / Math.max(size.x, size.y, size.z));
    const fit = new THREE.Box3().setFromObject(c), center = fit.getCenter(new THREE.Vector3());
    c.position.set(-center.x, -fit.min.y, -center.z);
    c.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = true;
      if (url === entityModel.url && o.material instanceof THREE.MeshStandardMaterial) {
        const material = o.material.clone();
        if (material.name === "material_0") { material.emissive.copy(colorToken("light")); material.emissiveMap = material.map; material.emissiveIntensity = .85; }
        o.material = material;
      }
    });
    return c;
  }, [scene]);
  const { actions, names } = useAnimations(animations, clone);
  useEffect(() => {
    const clip = names.includes("run") ? "run" : names[0], action = clip ? actions[clip] : undefined;
    if (action) action.reset().setEffectiveTimeScale(1).fadeIn(0.3).play();
    return () => { action?.fadeOut(0.3); };
  }, [actions, names]);
  return <primitive object={clone} />;
}

export interface Live { session: Session; controls: Controls; pitch: number; paused: boolean; use: boolean; touchX: number; touchY: number; shot?: number; punch?: number; inspect?: number; aiming?: boolean; unarmed?: boolean }
function Architecture({ s, mats, revision }: { s: Session; mats: Materials; revision: number }) {
  const walls = useRef<THREE.InstancedMesh>(null), floors = useRef<THREE.InstancedMesh>(null), ceilings = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4();
    for (const [ref, kind] of [[walls, "wall"], [floors, "floor"], [ceilings, "ceiling"]] as const) {
      const mesh = ref.current; if (!mesh) continue; let count = 0;
      for (let y = -1; y <= WALL_H; y++) for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
        if (!s.vox.get(x, y, z)) continue;
        if (kind === "floor" ? y !== -1 : kind === "ceiling" ? y !== WALL_H || s.vox.outdoor : y < 0 || y === WALL_H) continue;
        if (kind === "wall" && !s.vox.exposed(x, y, z)) continue;
        matrix.makeTranslation(x + .5, y + .5, z + .5); mesh.setMatrixAt(count++, matrix);
      }
      mesh.count = count; mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
    }
  }, [s, revision]);
  return <group>
    <instancedMesh ref={walls} args={[undefined, mats.wall, 5000]}><boxGeometry /></instancedMesh>
    <instancedMesh ref={floors} args={[undefined, mats.floor, 2000]}><boxGeometry /></instancedMesh>
    {!s.vox.outdoor && <instancedMesh ref={ceilings} args={[undefined, mats.ceiling, 2000]}><boxGeometry /></instancedMesh>}
  </group>;
}
function Box({ at, size, material }: { at: [number, number, number]; size: [number, number, number]; material: THREE.Material }) {
  return <mesh position={at} material={material}><boxGeometry args={size} /></mesh>;
}

function RemotePlayer({ player }: { player: Player }) {
  const group = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (!group.current) return;
    const blend = 1 - Math.exp(-delta * 14);
    group.current.position.lerp(new THREE.Vector3(player.x, player.y, player.z), blend);
    group.current.rotation.y = player.yaw; group.current.visible = player.alive;
  });
  return <group ref={group} position={[player.x, player.y, player.z]} visible={player.alive}><Suspense fallback={null}><HazmatAvatar player={player} /></Suspense></group>;
}

function DroppedItem({ s, p, mats }: { s: Session; p: Prop; mats: Materials }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => { const pose = dropPose(s, p); group.current?.position.set(pose.x, pose.y, pose.z); });
  return <group ref={group} position={[p.x, p.y, p.z]}>
    {p.kind === "gun" ? <Suspense fallback={null}><DroppedPistol /></Suspense> : p.kind === "ammo" ? <><Box at={[0, 0, 0]} size={[.32, .24, .2]} material={mats.metal} />{Array.from({length: 10}, (_, i) => <Box key={i} at={[-.12 + (i % 5) * .06, .13, i < 5 ? -.05 : .05]} size={[.035, .025, .035]} material={mats.key} />)}</> : <mesh material={mats.metal}><cylinderGeometry args={[.065, .065, .24, 8]} /></mesh>}
  </group>;
}
function Props({ s, mats, revision }: { s: Session; mats: Materials; revision: number }) {
  const level = LEVELS[s.index];
  return <group key={revision}>
    {s.index === 0 && <>
      {PARKOUR_BLOCKS.map(([x, y, z]) => <Box key={`${x},${y},${z}`} at={[x + .5, y + .5, z + .5]} size={[1, 1, 1]} material={mats.wood} />)}
      <group position={[MAP_LADDER.x, VENT_FLOOR, (MAP_LADDER.z + MAP_EXIT.z) / 2]}>
        <Box at={[0, -.1, 0]} size={[2.2, .2, 10]} material={mats.metal} />
        {[-1, 1].map((side) => <Box key={side} at={[side * 1.2, 1.1, 0]} size={[.2, 2.2, 10]} material={mats.metal} />)}
        <Box at={[0, 2.28, 0]} size={[2.6, .15, 10]} material={mats.metal} />
        {[0, 2, 4, 6].map((z) => <Box key={z} at={[0, 2.16, z - 3]} size={[2, .03, .15]} material={mats.light} />)}
      </group>
      {s.blocks.map((key) => { const [x, y, z] = key.split(",").map(Number); return <Box key={key} at={[x + .5, y + .5, z + .5]} size={[1, 1, 1]} material={mats.wood} />; })}
    </>}
    {s.props.filter((p) => visibleProp(s, p)).map((p) => p.id.startsWith("drop-") ? <DroppedItem key={p.id} s={s} p={p} mats={mats} /> : <group key={p.id} position={[p.x, p.y, p.z]}>
      {p.kind === "objective" && (s.index === 0 ? <>
        <mesh material={mats.key} rotation-x={Math.PI / 2}><torusGeometry args={[.16, .045, 8, 16]} /></mesh>
        <Box at={[.25, 0, 0]} size={[.4, .08, .08]} material={mats.key} /><Box at={[.38, 0, .08]} size={[.07, .08, .15]} material={mats.key} />
      </> : <><Box at={[0, 0, 0]} size={[.55, .65, .16]} material={mats.metal} /><Box at={[0, .06, .1]} size={[.3, .35, .06]} material={mats.key} /></>)}
      {p.kind === "rung" && <Box at={[0, 0, 0]} size={[.75, .09, .09]} material={mats.wood} />}
      {p.kind === "ladder" && <>
        <Box at={[-.45, 1.7, 0]} size={[.09, 3.4, .12]} material={mats.wood} /><Box at={[.45, 1.7, 0]} size={[.09, 3.4, .12]} material={mats.wood} />
        {Array.from({ length: s.repaired ? 9 : 4 }, (_, i) => <Box key={i} at={[0, .25 + i * (s.repaired ? .35 : .75), 0]} size={[.9, .08, .12]} material={mats.wood} />)}
      </>}
      {p.kind === "exit" && <>
        {s.index !== 0 && <Box at={[0, 1.15, .25]} size={[1.7, 2.3, .18]} material={mats.metal} />}
        <Box at={[0, 2.45, .12]} size={[1.5, .22, .07]} material={s.index === 0 ? mats.ceiling : mats.exit} />
      </>}
    </group>)}
    {s.lockers.map(({ x, z }, i) => <group key={`locker-${i}`} position={[x, 0, z]}>
      <Box at={[0, 1.25, 0]} size={[.9, 2.5, .65]} material={mats.metal} />
      <Box at={[0, 1.25, .34]} size={[.78, 2.35, .03]} material={mats.wall} />
      {[0, 1, 2].map((j) => <Box key={j} at={[0, 1.95 - j * .1, .36]} size={[.5, .035, .025]} material={mats.entity} />)}
    </group>)}
    {s.desks.map(({ x, z }, i) => <group key={`desk-${i}`} position={[x, 0, z]}>
      <Box at={[0, DESK_TOP - .075, 0]} size={[2.4, .15, 1.3]} material={mats.wood} />
      {[-1, 1].flatMap((dx) => [-.5, .5].map((dz) => <Box key={`${dx},${dz}`} at={[dx, .5, dz]} size={[.12, 1, .12]} material={mats.metal} />))}
    </group>)}
    {s.barrels.map(({ x, z }, i) => {
      const opened = s.opened.includes(`barrel-${i}`);
      return <group key={`barrel-${i}`} position={[x, 0, z]} rotation-z={opened ? .12 : 0}>
        <mesh position={[0, .55, 0]} material={opened ? mats.metal : mats.wood}><cylinderGeometry args={[.45, .5, 1.1, 12]} /></mesh>
        {[.15, .85].map((y) => <mesh key={y} position={[0, y, 0]} rotation-x={Math.PI / 2} material={mats.metal}><torusGeometry args={[.47, .035, 6, 16]} /></mesh>)}
        <mesh position={[opened ? -.6 : 0, opened ? .2 : 1.11, 0]} rotation-x={opened ? -.4 : -Math.PI / 2} material={mats.metal}><circleGeometry args={[.43, 12]} /></mesh>
      </group>;
    })}
    {level.theme === "pools" && [[12, 6], [20, 16], [13, 26]].map(([x, z], i) => <Box key={i} at={[x, .015, z]} size={[7, .025, 5]} material={mats.water} />)}
    {["pipes", "electrical"].includes(level.theme) && [5, 15, 26].map((z) => <group key={z} position={[0, 0, z]}>
      <mesh position={[19, 3.7, 0]} rotation-z={Math.PI / 2} material={mats.metal}><cylinderGeometry args={[.22, .22, 34, 10]} /></mesh>
    </group>)}
    {level.theme === "hills" && [[5, 12], [25, 15], [8, 29]].map(([x, z], i) => <group key={i} position={[x, 0, z]}>
      <Box at={[0, 1.5, 0]} size={[4, 3, 4]} material={mats.wall} />
      <mesh position={[0, 3.5, 0]} rotation-y={Math.PI / 4} material={mats.wood}><coneGeometry args={[3.5, 2, 4]} /></mesh>
      <Box at={[0, .9, 2.01]} size={[.8, 1.8, .06]} material={mats.metal} />
    </group>)}
  </group>;
}

function Scene({ live, revision, onInteraction, onEnd }: { live: Live; revision: number; onInteraction: () => void; onEnd: () => void }) {
  const s = live.session, level = LEVELS[s.index], mats = useMemo(() => makeMaterials(level.theme), [level.theme]);
  const entity = useRef<THREE.Group>(null), hand = useRef<THREE.Group>(null), lamps = useRef<THREE.Group>(null);
  const ambient = useRef<THREE.AmbientLight>(null), ready = useRef(false), ended = useRef(false), prompt = useRef("");
  const glReady = useRef<HTMLElement | null>(null);
  const soundState = useRef({ grounded: true, nextStep: 0 });
  useFrame(({ gl }) => {
    glReady.current = gl.domElement.parentElement;
    if (!ready.current && s.index !== 0) { gl.domElement.parentElement?.setAttribute("data-scene-ready", "1"); ready.current = true; }
  }, -2);
  useFrame(({ camera }, delta) => {
    if (!live.paused) {
      stepSession(s, live.controls, delta);
      const moving = Math.hypot(s.body.vx ?? 0, s.body.vz ?? 0) > .5;
      if (soundState.current.grounded && !s.body.grounded && (s.body.vy ?? 0) > 0) gameSound("jump");
      if (!soundState.current.grounded && s.body.grounded) gameSound("land");
      if (s.body.grounded && moving && s.elapsed > soundState.current.nextStep) { gameSound(s.climbed ? "vent" : "step"); soundState.current.nextStep = s.elapsed + (live.controls.sprint ? .3 : .48); }
      soundState.current.grounded = s.body.grounded;
      if (live.use) { live.use = false; onInteraction(); }
      if ((s.dead || s.complete) && !ended.current) { ended.current = true; onEnd(); }
    }
    const bob = live.controls.forward || live.controls.strafe ? Math.sin(s.elapsed * (live.controls.sprint ? 14 : 9)) * .04 : 0;
    camera.rotation.order = "YXZ"; camera.position.set(s.body.x, s.body.y + (live.controls.crouch ? 1.12 : 1.55) + bob, s.body.z);
    camera.rotation.set(live.pitch, live.controls.yaw, 0, "YXZ");
    if (hand.current) { hand.current.position.copy(camera.position); hand.current.quaternion.copy(camera.quaternion); hand.current.rotateZ(bob * .6); }
    const phase = phaseAt(s.elapsed), light = lightState(s.elapsed), lit = light === "on" || (light === "flicker" && Math.floor(s.elapsed * 14) % 2 === 0);
    if (entity.current) { entity.current.visible = s.monster.active; entity.current.position.set(s.monster.x, 0, s.monster.z); entity.current.rotation.y = level.entity.startsWith("Captain") ? s.monster.yaw : Math.PI + Math.atan2(s.body.x - s.monster.x, s.body.z - s.monster.z); }
    if (lamps.current) lamps.current.visible = lit;
    if (ambient.current) ambient.current.intensity = lit ? .55 : .1;
    if (s.dead && entity.current) {
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      entity.current.visible = true;
      entity.current.position.copy(camera.position).addScaledVector(forward, 1.5); entity.current.position.y -= 1.65;
      entity.current.rotation.y = (level.entity.startsWith("Captain") ? 0 : Math.PI) + Math.atan2(camera.position.x - entity.current.position.x, camera.position.z - entity.current.position.z);
      if (hand.current) hand.current.visible = false;
      entity.current.traverse(o => { if (o instanceof THREE.Mesh) { o.frustumCulled = false; o.renderOrder = 101; const materials = Array.isArray(o.material) ? o.material : [o.material]; for (const m of materials) { m.depthTest = false; m.depthWrite = false; if (m.name === "material_0") o.renderOrder = 102; } } });
      glReady.current?.setAttribute("data-death-ready", "1");
    }
    const p = nearby(s), thing = nearThing(s);
    const text = s.hide?.startsWith("locker") ? "E · Step out of locker" : p ? p.kind === "exit" ? s.index === 0 ? "Vent exit" : "E · Exit" : p.kind === "ladder" ? s.repaired ? "E · Climb ladder" : "E · Repair ladder" : `E · ${p.kind === "rung" ? "Ladder rung" : p.kind === "ammo" ? "10-round pack" : p.kind === "gun" ? "Pistol" : p.kind === "flash" ? "Flash grenade" : level.item}` : thing ? thing.kind === "locker" ? "E · Hide in locker" : s.opened.includes(`barrel-${thing.i}`) ? "Empty loot barrel" : "E · Open loot barrel" : "";
    if (text !== prompt.current) { prompt.current = text; const el = document.getElementById("backrooms-prompt"); if (el) el.textContent = text; }
  });
  const clark = level.entity.startsWith("Captain"), disguised = !s.dead && !!s.monster.disguise && phaseAt(s.elapsed) >= 5;
  const mimicPlayer: Player = { ...s.me, id: "mimic", name: s.monster.disguise ?? "Explorer", x: 0, y: 0, z: 0, yaw: 0, moving: s.monster.state === "hunt", sprint: true, hide: null, alive: true, crouch: false };
  return <>
    <color attach="background" args={[colorToken(level.theme === "hills" ? "sky" : "fog")]} />
    <fog attach="fog" args={[colorToken(level.theme === "hills" ? "sky" : "fog"), 15, level.theme === "hills" ? 60 : 43]} />
    <ambientLight ref={ambient} intensity={.55} /><hemisphereLight args={[colorToken("light"), colorToken("metal"), .6]} />
    <directionalLight position={[10, 20, 5]} intensity={level.theme === "hills" ? 2 : .3} />
    {s.index === 0 ? <Suspense fallback={null}><ImportedMap session={s} /></Suspense> : <Architecture s={s} mats={mats} revision={revision} />}
    <Props s={s} mats={mats} revision={revision} />
    {s.others.map((player) => <RemotePlayer key={player.id} player={player} />)}
    <group ref={lamps}>
      {[5, 16, 27, 34].flatMap((z) => [7, 27].map((x) => <group key={`${x},${z}`} position={[x, 4.85, z]}>
        <Box at={[0, 0, 0]} size={[2.4, .08, .55]} material={mats.metal} /><Box at={[0, -.055, 0]} size={[2.1, .035, .35]} material={mats.light} />
        <pointLight position={[0, -.5, 0]} color={colorToken(level.theme === "run" ? "alarm" : "light")} intensity={18} distance={14} decay={2} />
      </group>))}
    </group>
    <group ref={entity} visible={false}>
      {disguised ? <Suspense fallback={null}><HazmatAvatar player={mimicPlayer} /></Suspense> : <ModelBoundary key={clark ? "clark" : "entity-3"} fallback={null}><Suspense fallback={null}><MonsterModel url={clark ? clarkModel.url : entityModel.url} /></Suspense></ModelBoundary>}
    </group>
    <group ref={hand}>
      <Suspense fallback={null}><Viewmodel live={live} /></Suspense>
      <spotLight position={[0, 0, 0]} target-position={[0, 0, -8]} angle={.7} penumbra={.8} intensity={12} distance={15} />
    </group>
  </>;
}
export function BackroomsCanvas(props: { live: Live; revision: number; onInteraction: () => void; onEnd: () => void }) {
  return <Canvas dpr={[1, 1.5]} camera={{ fov: 75, near: .05, far: 100 }} gl={{ antialias: true }}><Scene key={props.live.session.index + ":" + props.live.session.seed} {...props} /></Canvas>;
}
