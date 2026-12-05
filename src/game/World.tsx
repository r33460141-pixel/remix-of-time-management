import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { game, getState, useGame, openChest, openModal, finishRound, bumpVox, toast, setState, insertEye, closeModal, startRound, answerSign, guessWord, visibleRooms, recordTravel, recordPlacement } from "./store";
import { input, hud, heldActions, movementAxes } from "./input";
import { makeBlockTextures, makeWoodTexture, makeSignTexture, makeWallTexture, makeVoidTexture, makePortalTexture, makeEyeTexture, makeBreakTextures } from "./textures";
import { binds, getArrowMove, loadBinds } from "./keybinds";
import { stepBody, raycast, canPlaceBlock, canBreakBlock, breakDuration, stepBreak, underfootBlock, EYE, BREAK_STAGES, BREAK_TIME, type Body, type BreakState } from "./sim";
import { WALL_H, SIZE, type ChestDef, type SignDef } from "./maze";
import type { Room } from "./rooms";
import { canExit, portalLit, PORTAL_FRAMES } from "./rules";

// Absolute player position; surrounding maze copies are drawn when close.
const view = { x: 0, z: 0 };
const portalCenter = () => { const p = game.layout.portal; return { x: Math.round((p.x - 3) / 4) * 4 + 3, z: Math.round((p.z - 3) / 4) * 4 + 3 }; };

const VARIANTS = 7;
const TINT = { floor: new THREE.Color("#d9c7a8"), wall: new THREE.Color("#f2e8d8"), ceil: new THREE.Color("#a89c8a"), placed: new THREE.Color("#cfc7b8") };
let shared: { geom: THREE.BoxGeometry; breakGeom: THREE.BoxGeometry; wallMat: THREE.MeshLambertMaterial; placedMats: THREE.MeshLambertMaterial[]; woodMat: THREE.MeshLambertMaterial; breakMats: THREE.MeshBasicMaterial[] } | null = null;
function getShared() {
  if (!shared) {
    shared = {
      geom: new THREE.BoxGeometry(1, 1, 1),
      breakGeom: new THREE.BoxGeometry(1.006, 1.006, 1.006),
      wallMat: new THREE.MeshLambertMaterial({ map: makeWallTexture() }),
      placedMats: makeBlockTextures(VARIANTS).map((map) => new THREE.MeshLambertMaterial({ map })),
      woodMat: new THREE.MeshLambertMaterial({ map: makeWoodTexture() }),
      breakMats: makeBreakTextures(BREAK_STAGES).map((map) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })),
    };
  }
  return shared;
}

function Blocks({ room }: { room: Room }) {
  const ver = useGame(() => room.vox.revision);
  const { geom, wallMat, placedMats } = useMemo(() => getShared(), []);
  const wallRef = useRef<THREE.InstancedMesh>(null);
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  useLayoutEffect(() => {
    const v = room.vox, counts = Array(VARIANTS).fill(0), m = new THREE.Matrix4(), c = new THREE.Color();
    const wall = wallRef.current; let wc = 0;
    for (let y = -1; y <= WALL_H; y++) for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
      const t = v.get(x, y, z);
      if (!t || !v.exposed(x, y, z)) continue;
      m.makeTranslation(x + 0.5, y + 0.5, z + 0.5);
      const jitter = 0.92 + (((x * 73856093) ^ (z * 19349663) ^ (y * 83492791)) & 255) / 2000;
      if (t === 2) {
        const vi = (x + 2 * z + 4 * (y + 1)) % VARIANTS;
        const mesh = refs.current[vi]; if (!mesh) continue;
        const i = counts[vi]++;
        mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.copy(TINT.placed).multiplyScalar(jitter));
      } else if (wall) {
        wall.setMatrixAt(wc, m);
        wall.setColorAt(wc++, c.copy(y < 0 ? TINT.floor : y === WALL_H ? TINT.ceil : TINT.wall).multiplyScalar(jitter));
      }
    }
    if (wall) { wall.count = wc; wall.instanceMatrix.needsUpdate = true; if (wall.instanceColor) wall.instanceColor.needsUpdate = true; wall.computeBoundingSphere(); }
    refs.current.forEach((mesh, i) => {
      if (!mesh) return;
      mesh.count = counts[i]; mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }, [ver, room]);
  return (<group dispose={null}>
    <instancedMesh ref={wallRef} args={[geom, wallMat, 12000]} />
    {placedMats.map((mat, i) => <instancedMesh key={i} ref={(el) => { refs.current[i] = el; }} args={[geom, mat, 400]} />)}
  </group>);
}

function Chest({ def }: { def: ChestDef }) {
  const id = def.id;
  const opened = useGame((s) => s.opened[id]);
  const { woodMat } = useMemo(() => getShared(), []);
  const rot = Math.atan2(def.nx, def.nz);
  return (
    <group position={[def.x, 0, def.z]} rotation-y={rot}>
      <mesh position={[0, 0.3, 0]} material={woodMat} dispose={null}><boxGeometry args={[0.8, 0.6, 0.6]} /></mesh>
      <group position={[0, 0.6, -0.3]} rotation-x={opened ? -1.2 : 0}>
        <mesh position={[0, 0.1, 0.3]} material={woodMat} dispose={null}><boxGeometry args={[0.82, 0.2, 0.62]} /></mesh>
        <mesh position={[0, 0.02, 0.62]}><boxGeometry args={[0.1, 0.16, 0.04]} /><meshLambertMaterial color="#c9c4b8" /></mesh>
      </group>
      {!opened && <mesh position={[0, 0.62, 0]}><boxGeometry args={[0.2, 0.06, 0.2]} /><meshBasicMaterial color="#4fd1a1" /></mesh>}
      <group position={[0, 1.48, -0.47]} rotation-x={0.32}>
        <mesh position={[0, -0.14, -0.02]}><boxGeometry args={[0.12, 0.12, 0.08]} /><meshLambertMaterial color="#4a3a28" /></mesh>
        <mesh><boxGeometry args={[0.08, 0.4, 0.08]} /><meshLambertMaterial color="#6b4a22" /></mesh>
        <mesh position={[0, 0.25, 0]}><boxGeometry args={[0.1, 0.12, 0.1]} /><meshBasicMaterial color="#ffb347" /></mesh>
      </group>
    </group>
  );
}

function Sign({ s }: { s: SignDef }) {
  const id = s.id;
  const tex = useMemo(() => makeSignTexture(s.question, s.choices, id % 6 + 1), [s, id]);
  return (
    <mesh position={[s.x + s.nx * 0.01, 1.6, s.z + s.nz * 0.01]} rotation-y={Math.atan2(s.nx, s.nz)}>
      <planeGeometry args={[1.5, 1.12]} /><meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

function Portal() {
  const c = portalCenter();
  const sockets = useGame((s) => s.sockets);
  const ready = portalLit(sockets.filter(Boolean).length);
  const tex = useMemo(() => makeVoidTexture(), []);
  const eye = useMemo(() => makeEyeTexture(), []);
  const top = useMemo(() => makePortalTexture(true), []);
  const side = useMemo(() => makePortalTexture(false), []);
  useFrame(({ clock }) => { tex.offset.set(clock.elapsedTime * 0.004, clock.elapsedTime * 0.006); });
  return (
    <group position={[c.x, 0, c.z]}>
      {PORTAL_FRAMES.map((f, i) => (
        <group key={i} position={[f.x, 0, f.z]}>
          <mesh position={[0, 0.2, 0]}><boxGeometry args={[0.7, 0.4, 0.7]} /><meshLambertMaterial map={side} /></mesh>
          <mesh position={[0, 0.401, 0]} rotation-x={-Math.PI / 2}><planeGeometry args={[0.7, 0.7]} /><meshLambertMaterial map={top} /></mesh>
          {sockets[i] && <>
            <mesh position={[0, 0.48, 0]}><boxGeometry args={[0.37, 0.16, 0.37]} /><meshLambertMaterial map={side} /></mesh>
            <mesh position={[0, 0.565, 0]} rotation-x={-Math.PI / 2}><planeGeometry args={[0.37, 0.37]} /><meshBasicMaterial map={eye} transparent /></mesh>
          </>}
        </group>
      ))}
      {ready && <mesh position={[0, 0.41, 0]} rotation-x={-Math.PI / 2}><planeGeometry args={[2.1, 2.1]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>}
    </group>
  );
}

function Player() {
  const { camera, gl, scene } = useThree();
  useEffect(() => { scene.add(camera); return () => { scene.remove(camera); }; }, [scene, camera]);
  const body = useRef<Body>({ x: 0, y: 0, z: 0, vy: 0, grounded: false });
  const look = useRef({ yaw: 0, pitch: 0 });
  const hover = useRef<string>("");
  const lastWarn = useRef(0);
  const heldAt = useRef(0);
  const breaking = useRef<BreakState>({ target: null, elapsed: 0 });
  const breakMesh = useRef<THREE.Mesh>(null);
  const { breakGeom, breakMats } = useMemo(() => getShared(), []);
  const round = useGame((s) => s.voxVersion === 0 ? 0 : s.estimates.length);

  useEffect(() => {
    const st = game.layout.start;
    body.current = { x: st.x, y: 0, z: st.z, vy: 0, grounded: true };
    look.current = { yaw: st.yaw, pitch: 0 };
  }, [round]);

  useEffect(() => {
    camera.rotation.order = "YXZ";
    const el = gl.domElement;
    const click = () => { const s = getState(); if (s.phase === "playing" && !s.modal && !document.pointerLockElement && matchMedia("(pointer: fine)").matches) el.requestPointerLock(); };
    // Browsers sometimes report a huge one-off jump in pointer lock; drop those so the view doesn't snap.
    const move = (e: MouseEvent) => {
      if (document.pointerLockElement !== el || Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;
      input.lookDX += e.movementX; input.lookDY += e.movementY;
    };
    const down = (e: MouseEvent) => {
      if (document.pointerLockElement !== el) return;
      const code = `Mouse${e.button}`; input.keys.add(code);
      if (code === binds.place) input.actions.push("place");
      else if (code === binds.breakBlock || code === binds.use) input.actions.push("use");
    };
    const up = (e: MouseEvent) => input.keys.delete(`Mouse${e.button}`);
    const lock = () => {
      const locked = document.pointerLockElement === el, s = getState();
      setState({ locked });
      if (!locked && s.phase === "playing" && !s.modal) openModal({ kind: "menu" }); // Esc opens the menu
    };
    const ctx = (e: Event) => e.preventDefault();
    el.addEventListener("click", click); el.addEventListener("contextmenu", ctx);
    document.addEventListener("mousemove", move); document.addEventListener("mousedown", down); document.addEventListener("mouseup", up); document.addEventListener("pointerlockchange", lock);
    return () => { el.removeEventListener("click", click); el.removeEventListener("contextmenu", ctx); document.removeEventListener("mousemove", move); document.removeEventListener("mousedown", down); document.removeEventListener("mouseup", up); document.removeEventListener("pointerlockchange", lock); };
  }, [camera, gl]);

  useEffect(() => { if (import.meta.env.DEV) (window as unknown as { __game: unknown }).__game = { body, look, input, game, breaking, getState, setState, startRound, openChest, answerSign, guessWord, insertEye, finishRound, sim: (seconds: number) => { for (let t = 0; t < seconds; t += 1 / 60) stepBody(game.vox, body.current, 0, 0, false, 1 / 60, false, game.layout.chests); } }; }, []);
  const fwd = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = getState();
    const active = s.phase === "playing" && !s.modal;
    const beforeX = body.current.x, beforeZ = body.current.z;
    const L = look.current, P = body.current, k = input.keys;
    if (active) {
      L.yaw -= input.lookDX * 0.0025; L.pitch = Math.max(-1.5, Math.min(1.5, L.pitch - input.lookDY * 0.0025));
      const axes = movementAxes(k, binds, getArrowMove());
      let f = axes.forward + input.moveY;
      let r = axes.right + input.moveX;
      const len = Math.hypot(f, r); if (len > 1) { f /= len; r /= len; }
      const sy = Math.sin(L.yaw), cy = Math.cos(L.yaw);
      stepBody(game.vox, P, -sy * f + cy * r, -cy * f - sy * r, k.has(binds.jump) || input.jump, dt, k.has(binds.sprint) || input.sprint, game.layout.chests);
      recordTravel(Math.hypot(P.x - beforeX, P.z - beforeZ), P.x, P.z);
      if (performance.now() - heldAt.current > 160) {
        input.actions.push(...heldActions(k, binds, input));
        heldAt.current = performance.now();
      }
    } else input.actions.length = 0;
    input.lookDX = input.lookDY = 0;
    view.x = P.x; view.z = P.z;
    camera.position.set(P.x, P.y + EYE, P.z);
    camera.rotation.set(L.pitch, L.yaw, 0);
    camera.getWorldDirection(fwd);

    // hover target
    let best = "", bestAim = 0.82;
    const check = (key: string, x: number, y: number, z: number) => {
      const dx = x - camera.position.x, dy = y - camera.position.y, dz = z - camera.position.z, d = Math.hypot(dx, dy, dz);
      const aim = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / d;
      if (d < 2.8 && aim > bestAim) { best = key; bestAim = aim; }
    };
    if (active) {
      game.layout.chests.forEach((c) => !s.opened[c.id] && check(`c${c.id}`, c.x, 0.4, c.z));
      game.layout.signs.forEach((g) => check(`s${g.id}`, g.x, 1.6, g.z));
      const pc = portalCenter();
      if (Math.hypot(P.x - pc.x, P.z - pc.z) < 4) PORTAL_FRAMES.forEach((f, i) => { if (!s.sockets[i]) check(`p${i}`, pc.x + f.x, 0.45, pc.z + f.z); });
    }
    if (best !== hover.current) {
      hover.current = best;
      if (hud.prompt) hud.prompt.textContent = best.startsWith("c") ? "Click / E · open chest" : best.startsWith("s") ? "Click / E · solve sign" : best.startsWith("p") ? "Use · insert eye" : "";
    }

    for (const a of input.actions.splice(0)) {
      if (hover.current.startsWith("p") && (a === "use" || a === "place")) { insertEye(Number(hover.current.slice(1))); continue; }
      if (a === "use" && hover.current) {
        const id = Number(hover.current.slice(1));
        if (hover.current[0] === "c") openChest(id); else openModal({ kind: "sign", id });
        continue;
      }
      // Looking down mid-jump: drop a block straight under your feet to climb.
      if (a === "place" && !P.grounded && L.pitch < -0.35) {
        const st = getState(), c: [number, number, number] = underfootBlock(P);
        if (st.selected === 0 && st.blocks > 0 && canPlaceBlock(game.vox, P, c, game.layout)) {
          recordPlacement(); game.vox.set(...c, 2); setState({ blocks: st.blocks - 1 }); bumpVox(); continue;
        }
      }
      const hit = raycast(game.vox, [camera.position.x, camera.position.y, camera.position.z], [fwd.x, fwd.y, fwd.z], 5);
      if (!hit) continue;
      if (a === "place" && hit.prev) {
        const st = getState();
        if (st.selected !== 0 || st.blocks <= 0) { toast(st.blocks <= 0 ? "No blocks left. Break one to get it back." : "Select slot 1 to place stone"); continue; }
        if (!canPlaceBlock(game.vox, P, hit.prev, game.layout)) continue;
        recordPlacement(); game.vox.set(...hit.prev, 2); setState({ blocks: st.blocks - 1 }); bumpVox();
      }
    }

    // Hold to break blocks over 2 seconds with Minecraft-style crack stages.
    const holdingBreak = active && !hover.current && (k.has(binds.breakBlock) || input.use);
    const breakHit = holdingBreak ? raycast(game.vox, [camera.position.x, camera.position.y, camera.position.z], [fwd.x, fwd.y, fwd.z], 5) : null;
    const breakTarget = breakHit && canBreakBlock(game.vox, breakHit.hit) ? breakHit.hit : null;
    const duration = breakTarget ? breakDuration(game.vox.get(...breakTarget)) : BREAK_TIME;
    const { broken, stage } = stepBreak(breaking.current, breakTarget, holdingBreak, dt, duration);
    if (broken) {
      const prevType = game.vox.get(...broken);
      game.vox.set(...broken, 0);
      if (prevType === 2) setState((st) => ({ blocks: st.blocks + 1 }));
      bumpVox();
    }
    if (breakMesh.current) {
      if (stage >= 0 && breaking.current.target) {
        const [bx, by, bz] = breaking.current.target;
        breakMesh.current.visible = true;
        breakMesh.current.position.set(bx + 0.5, by + 0.5, bz + 0.5);
        breakMesh.current.material = breakMats[stage];
      } else {
        breakMesh.current.visible = false;
      }
    }

    // portal & waypoint
    const pc = portalCenter();
    const pdx = pc.x - P.x, pdz = pc.z - P.z;
    const pd = Math.hypot(pdx, pdz);
    if (active && pd < 0.7 && P.y < 0.6) {
      if (canExit(s.sockets.filter(Boolean).length, s.wordSolved)) finishRound();
      else if (Date.now() - lastWarn.current > 3000) { lastWarn.current = Date.now(); toast(!s.wordSolved ? "Guess the word before escaping." : "Insert all 12 eyes yourself to light the portal."); }
    }
    if (s.wordSolved && hud.arrow && hud.dist) {
      let rel = Math.atan2(-pdx, -pdz) - L.yaw;
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      hud.arrow.style.transform = `rotate(${-rel}rad)`;
      hud.dist.textContent = `${Math.round(pd)} blocks`;
    }
  });
  return <>
    <pointLight color="#ffcf9a" intensity={3} distance={12} decay={1.2} position={[0, 0, 0]} ref={(l) => { if (l) { l.removeFromParent(); camera.add(l); } }} />
    <mesh ref={breakMesh} visible={false} renderOrder={2} geometry={breakGeom} material={breakMats[0]} />
  </>;
}

function Ready() {
  const done = useRef(false);
  useFrame(() => { if (!done.current) { done.current = true; document.getElementById("game-root")?.setAttribute("data-scene-ready", "true"); } });
  return null;
}

function Rooms() {
  const [rooms, setRooms] = useState(() => visibleRooms(0, 0));
  const cell = useRef("");
  useFrame(() => {
    const key = `${Math.floor(view.x / SIZE)},${Math.floor(view.z / SIZE)}`;
    if (cell.current !== key) { cell.current = key; setRooms(visibleRooms(view.x, view.z)); }
  });
  return <>{rooms.map((room) => <group key={`${room.cx},${room.cz}`} position={[room.cx * SIZE, 0, room.cz * SIZE]}>
    <Blocks room={room} />
    {room.layout.chests.map((c) => <Chest key={c.id} def={c} />)}
    {room.layout.signs.map((sign) => <Sign key={sign.id} s={sign} />)}
  </group>)}</>;
}

export function GameCanvas() {
  const epoch = useGame((s) => s.estimates.length);
  useEffect(() => {
    loadBinds();
    const kd = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.code === binds.fullscreen && !e.repeat) {
        e.preventDefault();
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else document.getElementById("game-root")?.requestFullscreen().catch(() => {});
        return;
      }
      if (e.code === "Space" || Object.values(binds).includes(e.code)) e.preventDefault();
      input.keys.add(e.code);
      if (e.repeat) return;
      const s = getState();
      if (s.phase !== "playing") return;
      if (e.code === "Escape") { e.preventDefault(); if (s.modal) closeModal(); else openModal({ kind: "menu" }); return; }
      if (s.modal) return;
      if (e.code === binds.use || e.code === binds.breakBlock) input.actions.push("use");
      if (e.code === binds.place) input.actions.push("place");
      if (/^Digit[1-9]$/.test(e.code)) setState({ selected: Number(e.code.slice(5)) - 1 });
      if (e.code === binds.guess) { e.preventDefault(); openModal({ kind: "guess" }); }
      if (e.code === "Space") e.preventDefault();
    };
    const ku = (e: KeyboardEvent) => input.keys.delete(e.code);
    const wheel = (e: WheelEvent) => { if (getState().phase === "playing") setState((s) => ({ selected: (s.selected + (e.deltaY > 0 ? 1 : 8)) % 9 })); };
    const blur = () => input.keys.clear();
    addEventListener("keydown", kd); addEventListener("keyup", ku); addEventListener("wheel", wheel); addEventListener("blur", blur);
    return () => { removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("wheel", wheel); removeEventListener("blur", blur); };
  }, []);
  return (
    <Canvas camera={{ fov: 75, near: 0.05, far: 32 }} gl={{ antialias: false, powerPreference: "high-performance" }} dpr={1} className="absolute inset-0">
      <color attach="background" args={["#100e0c"]} />
      <fog attach="fog" args={["#100e0c", 8, 30]} />
      <ambientLight intensity={1.3} color="#ffe3c2" />
      <Rooms key={`rooms:${epoch}`} />
      <Portal key={`portal:${epoch}`} />
      <Player />
      <Ready />
    </Canvas>
  );
}
