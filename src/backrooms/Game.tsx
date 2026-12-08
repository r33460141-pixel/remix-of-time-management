import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Expand, Play, RotateCcw, Copy, Check, MessageSquare, LogOut, Backpack, X, KeyRound, Layers, Crosshair, Package, Hand, Scan } from "lucide-react";
import { BackroomsCanvas, type Live } from "./Scene";
import {
  addBlock, applyClaim, applySnapshot, claim, createSession, flashAt, interact, LEVELS, LEVEL_IDS,
  makeNoise, reload, objectiveCount, phaseAt, placeBlock, rungCount, shoot, snapshot, stepSession,
  stunMonster, throwFlash, type GameEvent,
} from "./rules";
import {
  BackroomsRoom, makeRoomCode, normalizeRoomCode, OFFLINE_VIEW, ROOM_CODE_LENGTH,
  type ChatMessage, type NetworkView,
} from "./network";
import { audioLevel, gameSound, unlockAudio } from "./sound";
import { isTypingTarget } from "./input";

const PHASE_NAMES = ["Quiet minute", "Sound tracking", "Scent tracking", "Heightened aggression", "Full pursuit", "Mimic threat"];
const inputClass = "min-w-0 border border-panel-edge bg-hud px-3 py-2 font-mono text-xl text-foreground outline-none placeholder:text-muted-foreground focus:border-primary";
const worldSignature = (s: ReturnType<typeof createSession>) => JSON.stringify([s.collected, s.opened, s.blocks, s.repaired, s.parkour, s.kills, s.complete, s.failed]);

export function BackroomsGame() {
  const seed = useRef(Math.floor(Math.random() * 1000000));
  const [initialLive] = useState<Live>(() => ({ session: createSession(0, seed.current), controls: { forward: 0, strafe: 0, yaw: Math.PI / 2, sprint: false, jump: false, crouch: false }, pitch: 0, paused: true, use: false, touchX: 0, touchY: 0 }));
  const live = useRef(initialLive);
  const root = useRef<HTMLDivElement>(null), keys = useRef(new Set<string>());
  const roomRef = useRef<BackroomsRoom | null>(null), screenRef = useRef("brief"), chatOpenRef = useRef(false), playerNameRef = useRef("Explorer");
  const scareTimer = useRef<ReturnType<typeof setTimeout> | null>(null), claimTick = useRef(0), lastWorld = useRef("");
  const [revision, bump] = useState(0), [screen, setScreen] = useState<"brief" | "playing" | "paused" | "dead" | "escaped" | "finished">("brief");
  const [snapshotState, setSnapshotState] = useState({ elapsed: 0, phase: 0 }), [message, setMessage] = useState("");
  const [netView, setNetView] = useState<NetworkView>({ ...OFFLINE_VIEW });
  const netViewRef = useRef(netView); netViewRef.current = netView; screenRef.current = screen;
  const [playerName, setPlayerName] = useState("Explorer"), [joinCode, setJoinCode] = useState("");
  playerNameRef.current = playerName;
  const [chatOpen, setChatOpen] = useState(false), [chatInput, setChatInput] = useState(""), [chat, setChat] = useState<ChatMessage[]>([]);
  chatOpenRef.current = chatOpen;
  const [scare, setScare] = useState(false), [copied, setCopied] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const inventoryRef = useRef(false); inventoryRef.current = inventoryOpen;
  const fullscreenTransition = useRef(0);
  const s = live.current.session, level = LEVELS[s.index];
  const networked = netView.status === "host" || netView.status === "guest";
  const isHost = netView.status === "host";
  const isNetworked = () => netViewRef.current.status === "host" || netViewRef.current.status === "guest";
  const addChat = (item: ChatMessage) => setChat((old) => [...old.slice(-39), item]);

  const release = () => {
    live.current.paused = !isNetworked(); keys.current.clear();
    live.current.controls.forward = live.current.controls.strafe = 0;
    live.current.controls.sprint = live.current.controls.jump = false;
    if (document.pointerLockElement) document.exitPointerLock();
  };
  const requestLock = () => {
    const canvas = root.current?.querySelector("canvas");
    if (!canvas || document.pointerLockElement === canvas) return;
    try { const result = canvas.requestPointerLock(); if (result) void result.catch(() => setMessage("Click the scene to capture the mouse")); } catch { setMessage("Click the scene to capture the mouse"); }
  };
  const toggleFullscreen = async () => {
    const resume = screenRef.current === "playing";
    fullscreenTransition.current = Date.now() + 1500;
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await root.current?.requestFullscreen(); } catch { setMessage("Fullscreen is unavailable in this browser"); }
    if (resume) { live.current.paused = false; setScreen("playing"); screenRef.current = "playing"; requestLock(); }
  };
  const start = () => {
    if (netViewRef.current.status === "guest" && !netViewRef.current.hostFound) return;
    setInventoryOpen(false); inventoryRef.current = false;
    setChatOpen(false); chatOpenRef.current = false;
    live.current.paused = false; setScreen("playing"); screenRef.current = "playing";
    unlockAudio(); requestLock();
  };
  const resetSession = (index: number, nextSeed: number, host: boolean, automatic = false) => {
    if (!automatic) release();
    keys.current.clear(); setScare(false); live.current.unarmed = false; live.current.aiming = false;
    const next = createSession(index, nextSeed); next.host = host;
    next.me.id = roomRef.current?.id ?? "local"; next.me.name = host && !roomRef.current ? "You" : playerNameRef.current;
    live.current.session = next; live.current.controls.yaw = index === 0 ? Math.PI / 2 : Math.PI; live.current.pitch = 0; live.current.paused = !automatic;
    lastWorld.current = worldSignature(next);
    setSnapshotState({ elapsed: 0, phase: 0 }); setMessage(""); setChat([]); bump((n) => n + 1);
    setScreen(automatic ? "playing" : "brief"); screenRef.current = automatic ? "playing" : "brief";
    if (automatic) gameSound("vent");
  };
  const loadLevel = (index: number, automatic = false) => {
    const nextSeed = Math.floor(Math.random() * 1000000), host = netViewRef.current.status === "host";
    if (host) roomRef.current?.sendLevel(index, nextSeed);
    resetSession(index, nextSeed, host || !isNetworked(), automatic);
  };
  const leaveRoom = () => {
    roomRef.current?.leave(); netViewRef.current = { ...OFFLINE_VIEW }; setNetView({ ...OFFLINE_VIEW });
    resetSession(live.current.session.index, Math.floor(Math.random() * 1000000), true);
  };
  const use = () => {
    const current = live.current.session, text = interact(current);
    if (text) {
      gameSound(text.includes("ladder") || text.includes("vent") ? "vent" : current.hide ? "search" : "pickup");
      setMessage(text); if (!current.host) roomRef.current?.sendClaim(claim(current)); bump((n) => n + 1);
    }
  };
  const end = () => {
    const current = live.current.session;
    if (!current.dead && !current.complete && !current.failed) return;
    if (current.complete && !current.dead && current.index < 7) {
      if (current.host) loadLevel(current.index + 1, true);
      else { roomRef.current?.sendClaim(claim(current)); setMessage("Entering the next level…"); }
      return;
    }
    if (isNetworked()) {
      keys.current.clear(); live.current.controls.forward = live.current.controls.strafe = 0; live.current.paused = false;
      if (document.pointerLockElement) document.exitPointerLock();
    } else release();
    if (current.dead) {
      setScare(true); gameSound("scare");
      if (scareTimer.current) clearTimeout(scareTimer.current);
      scareTimer.current = setTimeout(() => setScare(false), 2200);
    }
    const next = current.dead ? "dead" : current.index === 7 ? "finished" : "escaped";
    setScreen(next); screenRef.current = next; bump((n) => n + 1);
  };
  const endRef = useRef(end); endRef.current = end;

  const handleEvent = (event: GameEvent, broadcast: boolean) => {
    const current = live.current.session, room = roomRef.current;
    if (event.type === "chat") {
      const item = broadcast && room ? room.sendChat(event.text, true, event.name) : {
        id: `local-${Date.now()}-${Math.random()}`, playerId: "mimic", name: event.name, text: event.text, at: Date.now(), mimic: true,
      };
      addChat(item); return;
    }
    if (broadcast) room?.sendEffect(event);
    if (event.type === "noise") { gameSound("noise"); setMessage("Something scrapes beyond the walls"); }
    if (event.type === "scare") {
      if (current.dead) return;
      gameSound("scare"); setScare(true); setMessage("A shape vanishes at the corner");
      if (scareTimer.current) clearTimeout(scareTimer.current);
      scareTimer.current = setTimeout(() => setScare(false), 420);
    }
    if (event.type === "spawn") { gameSound("spawn"); setMessage("The lights have let something in"); }
    if (event.type === "break") { gameSound("break"); setMessage("The character tore through a block"); }
    if (event.type === "found" && event.id === current.me.id) setMessage("It found you. Watch it look down…");
    if (event.type === "missed" && event.id === current.me.id) setMessage("It passed your desk. Stay crouched");
    if (event.type === "kill") {
      const who = current.me.id === event.id ? "You were" : `${current.others.find((p) => p.id === event.id)?.name ?? "Someone"} was`;
      setMessage(`${who} taken`); gameSound("scare");
    }
  };

  const fire = () => {
    const current = live.current.session;
    if (live.current.paused || screenRef.current !== "playing") return;
    if (!current.inv.gun || live.current.unarmed) { live.current.punch = (live.current.punch ?? 0) + 1; gameSound("search"); return; }
    const result = shoot(current, live.current.controls.yaw, live.current.pitch);
    if (!result.fired) { gameSound("empty"); setMessage(current.hide ? "You cannot fire while hidden" : current.inv.gun ? current.inv.ammo ? "Reload your pistol" : "No rounds left" : "Find a pistol in a loot barrel"); return; }
    live.current.shot = (live.current.shot ?? 0) + 1;
    gameSound("shot"); makeNoise(current, current.body.x, current.body.z, 24);
    if (result.hit) {
      if (current.host) stunMonster(current, 3); else roomRef.current?.sendAction({ kind: "stun", seconds: 3 });
      setMessage("Hit. The character is stunned");
    } else setMessage(`Shot fired · ${current.inv.loaded} rounds left`);
    bump((n) => n + 1);
  };
  const reloadGun = () => {
    if (screenRef.current !== "playing" || live.current.paused || live.current.unarmed) return;
    if (reload(live.current.session)) { gameSound("search"); setMessage("Reloading…"); bump(n => n + 1); }
  };
  const inspectHands = () => { live.current.inspect = (live.current.inspect ?? 0) + 1; };
  const toggleInventory = () => {
    const next = !inventoryRef.current; inventoryRef.current = next; setInventoryOpen(next);
    keys.current.clear(); live.current.controls.forward = live.current.controls.strafe = 0;
    if (next) { if (document.pointerLockElement) document.exitPointerLock(); } else requestLock();
  };
  const flash = () => {
    const current = live.current.session; if (live.current.paused || screenRef.current !== "playing") return;
    const at = throwFlash(current, live.current.controls.yaw);
    if (!at) { setMessage(current.inv.flash ? "You cannot throw while hidden" : "No flash grenades"); return; }
    gameSound("flash");
    if (current.host) flashAt(current, at.x, at.z); else roomRef.current?.sendAction({ kind: "flash", ...at });
    setMessage(`Flash thrown · ${current.inv.flash} left`); bump((n) => n + 1);
  };
  const block = () => {
    const current = live.current.session; if (live.current.paused || screenRef.current !== "playing") return;
    const key = placeBlock(current, live.current.controls.yaw, live.current.pitch);
    if (!key) { setMessage(current.inv.blocks ? "Aim at a nearby empty block space" : "No blocks left"); return; }
    if (current.host) addBlock(current, key); else roomRef.current?.sendAction({ kind: "block", key });
    setMessage(`Block placed · ${current.inv.blocks} left`); bump((n) => n + 1);
  };
  const syncControls = () => {
    const c = live.current.controls, k = keys.current, typing = inventoryRef.current || chatOpenRef.current || isTypingTarget(document.activeElement) || screenRef.current !== "playing";
    c.forward = typing ? 0 : Number(k.has("KeyW") || k.has("ArrowUp")) - Number(k.has("KeyS") || k.has("ArrowDown")) + live.current.touchY;
    c.strafe = typing ? 0 : Number(k.has("KeyD") || k.has("ArrowRight")) - Number(k.has("KeyA") || k.has("ArrowLeft")) + live.current.touchX;
    c.sprint = !typing && (k.has("ShiftLeft") || k.has("ShiftRight")); c.jump = !typing && k.has("Space"); c.crouch = !typing && k.has("KeyC");
  };
  const openChat = () => {
    if (!isNetworked() || screenRef.current !== "playing") return;
    keys.current.clear(); live.current.controls.forward = live.current.controls.strafe = 0;
    setChatOpen(true); chatOpenRef.current = true;
    if (document.pointerLockElement) document.exitPointerLock();
  };
  const sendChat = () => {
    const room = roomRef.current, text = chatInput.trim(); if (!room || !text) return;
    addChat(room.sendChat(text)); setChatInput(""); setChatOpen(false); chatOpenRef.current = false; start();
  };
  const hostRoom = async () => {
    const room = roomRef.current; if (!room) return;
    const current = live.current.session, code = makeRoomCode();
    await room.host(code, playerName, current.index, current.seed);
    current.host = true; current.me.id = room.id; current.me.name = playerNameRef.current;
    start();
  };
  const joinRoom = async () => {
    const room = roomRef.current, code = normalizeRoomCode(joinCode); if (!room || code.length !== ROOM_CODE_LENGTH) return;
    setJoinCode(code); await room.join(code, playerName);
  };

  useEffect(() => {
    const room = new BackroomsRoom({
      onView: (view) => { netViewRef.current = view; setNetView(view); },
      onPlayers: (players) => { live.current.session.others = players; },
      onHost: ({ index, seed: hostSeed }) => {
        const current = live.current.session;
        if (current.index !== index || current.seed !== hostSeed || current.host) resetSession(index, hostSeed, false, current.index !== index && ["playing", "escaped", "paused", "dead"].includes(screenRef.current));
        setMessage("Room found. Enter when you are ready");
      },
      onHostGone: () => { live.current.paused = true; setScreen("brief"); screenRef.current = "brief"; },
      onSnapshot: (value) => {
        const current = live.current.session; if (current.host || !applySnapshot(current, value)) return;
        setSnapshotState({ elapsed: current.elapsed, phase: phaseAt(current.elapsed) });
        const signature = worldSignature(current);
        if (signature !== lastWorld.current) { lastWorld.current = signature; bump((n) => n + 1); }
      },
      onClaim: (value) => {
        const current = live.current.session; if (!current.host) return;
        applyClaim(current, value); bump((n) => n + 1);
        if (current.complete) endRef.current();
      },
      onChat: addChat,
      onLevel: (index, levelSeed) => {
        const current = live.current.session;
        if (current.index !== index || current.seed !== levelSeed) resetSession(index, levelSeed, false, ["playing", "escaped", "paused", "dead"].includes(screenRef.current));
      },
      onAction: (action) => {
        const current = live.current.session; if (!current.host) return;
        if (action.kind === "stun") stunMonster(current, action.seconds);
        if (action.kind === "flash") flashAt(current, action.x, action.z);
        if (action.kind === "block") addBlock(current, action.key);
        bump((n) => n + 1);
      },
      onEffect: (event) => handleEvent(event, false),
    });
    roomRef.current = room;
    return () => {
      room.leave(); roomRef.current = null;
      if (scareTimer.current) clearTimeout(scareTimer.current);
    };
  }, []);

  useEffect(() => {
    const full = () => { void toggleFullscreen(); };
    const kd = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) { keys.current.clear(); syncControls(); return; }
      if (chatOpenRef.current) { if (event.code === "Escape") { setChatOpen(false); chatOpenRef.current = false; start(); } return; }
      if (screenRef.current !== "playing") return;
      if (event.code === "KeyI" && !event.repeat) { event.preventDefault(); toggleInventory(); return; }
      if (inventoryRef.current) { if (event.code === "Escape") toggleInventory(); return; }
      if (event.code === "KeyR" && !event.repeat) { reloadGun(); return; }
      if (event.code === "KeyV" && !event.repeat) { inspectHands(); return; }
      if (event.code === "Digit1") { live.current.unarmed = true; return; }
      if (event.code === "Digit2") { live.current.unarmed = false; return; }
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyC"].includes(event.code)) event.preventDefault();
      if (event.code === "KeyF" && !event.repeat) { full(); return; }
      if ((event.code === "KeyT" || event.code === "Enter") && !event.repeat) { openChat(); return; }
      if (event.code === "Escape" && screenRef.current === "playing") { release(); setScreen("paused"); return; }
      if (event.code === "KeyQ" && !event.repeat) { flash(); return; }
      if (event.code === "KeyB" && !event.repeat) { block(); return; }
      keys.current.add(event.code); syncControls();
      if (event.code === "KeyE" && !event.repeat && !live.current.paused) live.current.use = true;
    };
    const ku = (event: KeyboardEvent) => { keys.current.delete(event.code); if (isTypingTarget(event.target)) keys.current.clear(); syncControls(); };
    const mm = (event: MouseEvent) => {
      if (document.pointerLockElement && !live.current.paused) {
        live.current.controls.yaw -= event.movementX * .002;
        live.current.pitch = Math.max(-1.4, Math.min(1.4, live.current.pitch - event.movementY * .002));
      }
    };
    const md = (event: MouseEvent) => {
      if (inventoryRef.current) return;
      if (event.button === 2 && event.target instanceof HTMLCanvasElement && screenRef.current === "playing") { live.current.aiming = true; return; }
      if (event.button !== 0 || !(event.target instanceof HTMLCanvasElement) || screenRef.current !== "playing") return;
      if (document.pointerLockElement) fire(); else { live.current.paused = false; requestLock(); }
    };
    const lock = () => {
      if (Date.now() < fullscreenTransition.current) return;
      if (!document.pointerLockElement && screenRef.current === "playing" && !chatOpenRef.current && !inventoryRef.current) {
        keys.current.clear(); live.current.controls.forward = live.current.controls.strafe = 0;
        live.current.paused = !isNetworked(); setScreen("paused"); screenRef.current = "paused";
      }
    };
    const blur = () => { if (Date.now() < fullscreenTransition.current) return; if (screenRef.current === "playing") { release(); setScreen("paused"); } };
    const mu = () => { live.current.aiming = false; };
    const contextMenu = (e: MouseEvent) => { if (e.target instanceof HTMLCanvasElement) e.preventDefault(); };
    addEventListener("mouseup", mu); addEventListener("contextmenu", contextMenu);
    addEventListener("keydown", kd); addEventListener("keyup", ku); addEventListener("mousemove", mm); addEventListener("mousedown", md);
    addEventListener("blur", blur); document.addEventListener("pointerlockchange", lock);
    const timer = setInterval(() => {
      const current = live.current.session;
      syncControls();
      setSnapshotState({ elapsed: current.elapsed, phase: phaseAt(current.elapsed) });
      if (current.events.length) for (const event of current.events.splice(0)) handleEvent(event, current.host && isNetworked());
      const room = roomRef.current;
      if (room && isNetworked() && netViewRef.current.status !== "connecting") {
        room.sendPlayer(current.me);
        if (current.host) room.sendSnapshot(snapshot(current));
        else if (++claimTick.current % 5 === 0) room.sendClaim(claim(current));
      }
    }, 100);
    if (import.meta.env.DEV) {
      const debug = {
        get session() { return live.current.session; }, get room() { return roomRef.current; },
        get controls() { return live.current.controls; }, get paused() { return live.current.paused; }, get screen() { return screenRef.current; }, get keys() { return [...keys.current]; },
        get pitch() { return live.current.pitch; }, set pitch(value: number) { live.current.pitch = Math.max(-1.4, Math.min(1.4, value)); },
        audio: audioLevel, fire, reload: reloadGun, inspect: inspectHands,
        get animation() { return { punch: live.current.punch, inspect: live.current.inspect, aiming: live.current.aiming }; },
        interact: () => { const current = live.current.session, text = interact(current); if (!current.host) roomRef.current?.sendClaim(claim(current)); setMessage(text); bump((n) => n + 1); if (current.complete) endRef.current(); return text; },
        goToLevel: loadLevel,
        sim: (seconds: number) => { for (let t = 0; t < seconds; t += .05) stepSession(live.current.session, live.current.controls, .05); bump((n) => n + 1); if (live.current.session.dead || live.current.session.complete) endRef.current(); },
      };
      Object.assign(window, { __backrooms: debug });
      const index = LEVEL_IDS.indexOf(new URLSearchParams(location.search).get("level") as typeof LEVEL_IDS[number]); if (index > 0) loadLevel(index);
    }
    return () => {
      removeEventListener("mouseup", mu); removeEventListener("contextmenu", contextMenu);
      clearInterval(timer); removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("mousemove", mm);
      removeEventListener("mousedown", md); removeEventListener("blur", blur); document.removeEventListener("pointerlockchange", lock);
      if (import.meta.env.DEV) delete (window as unknown as Record<string, unknown>)["__backrooms"];
    };
  }, []);

  const t = Math.floor(snapshotState.elapsed), minutes = String(Math.floor(t / 60)).padStart(2, "0"), seconds = String(t % 60).padStart(2, "0");
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const copyCode = async () => {
    let success = false;
    try { await navigator.clipboard.writeText(netView.code); success = true; } catch {
      const input = document.createElement("textarea"); input.value = netView.code;
      input.className = "sr-only"; root.current?.append(input); input.select();
      success = document.execCommand("copy"); input.remove();
    }
    setCopied(success); setMessage(success ? "Room code copied" : `Room code: ${netView.code}`);
    if (success) { gameSound("ui"); setTimeout(() => setCopied(false), 2000); }
  };
  const leaveForHome = () => { roomRef.current?.leave(); };

  return <div ref={root} className="backrooms fixed inset-0 overflow-hidden bg-hud text-foreground">
    <BackroomsCanvas live={live.current} revision={revision} onInteraction={use} onEnd={end} />
    {scare && <div className="pointer-events-none absolute inset-0 z-40 bg-destructive/40" />}
    <div className="pointer-events-none absolute inset-0 select-none font-mono">
      <header className="absolute inset-x-0 top-3 z-10 px-4">
        <div className="mx-auto flex min-h-8 w-full max-w-2xl flex-wrap items-center justify-center gap-x-5 gap-y-1 border-t border-primary py-1 text-sm uppercase">
          <span>PHASE {snapshotState.phase}</span><span className="text-primary">{PHASE_NAMES[snapshotState.phase]}</span><span>{minutes}:{seconds}</span>
        </div>
      </header>
      {screen === "playing" && <>
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-2xl">+</div>
        <div id="backrooms-prompt" className="absolute inset-x-0 top-[57%] text-center text-xl" />
        {s.hide && <div className="absolute inset-x-0 top-[62%] text-center text-lg text-primary">{s.hide.startsWith("locker") ? "HIDDEN · LOCKER · E TO STEP OUT" : "CROUCHED · 75% CHANCE TO BE MISSED"}</div>}
        <div className="absolute inset-x-0 bottom-5 px-4 text-center"><p className="text-xl text-primary" aria-live="polite">{message}</p><div className="mx-auto mt-2 inline-flex max-w-full flex-wrap justify-center gap-x-5 px-4 py-2 text-sm">
          {level.required > 0 ? <span>{level.item}s · {objectiveCount(s)}/{level.required}</span> : <span>EXIT AHEAD</span>}
          {s.index === 0 && <><span>Rungs · {rungCount(s)}/3</span><span>{s.repaired ? "Ladder fixed" : "Ladder broken"}</span></>}
          <span>{s.inv.gun ? `Pistol · ${s.inv.loaded} / ${s.inv.ammo}` : "No pistol"}</span><span>Flash · {s.inv.flash}</span><span>Blocks · {s.inv.blocks}</span>
        </div></div>
        <div className="backrooms-touch pointer-events-auto absolute bottom-24 left-3 flex flex-wrap gap-2">
          <Button aria-label="Move left" variant="secondary" onPointerDown={() => live.current.touchX = -1} onPointerUp={() => live.current.touchX = 0} onPointerCancel={() => live.current.touchX = 0}>←</Button>
          <Button aria-label="Move forward" variant="secondary" onPointerDown={() => live.current.touchY = 1} onPointerUp={() => live.current.touchY = 0} onPointerCancel={() => live.current.touchY = 0}>↑</Button>
          <Button aria-label="Move right" variant="secondary" onPointerDown={() => live.current.touchX = 1} onPointerUp={() => live.current.touchX = 0} onPointerCancel={() => live.current.touchX = 0}>→</Button>
          <Button variant="secondary" onClick={use}>Use</Button><Button variant="secondary" onClick={fire}>Fire</Button><Button variant="secondary" onClick={reloadGun}>Reload</Button><Button variant="secondary" onClick={inspectHands}>Inspect</Button><Button variant="secondary" onClick={flash}>Flash</Button><Button variant="secondary" onClick={block}>Block</Button>
        </div>
      </>}
    </div>

    {networked && <Button variant="ghost" size="sm" title="Copy room code" aria-label="Copy room code" onClick={() => void copyCode()} className="absolute bottom-20 right-3 z-30 font-mono">{copied ? <Check /> : <Copy />}{copied ? "Copied" : netView.code}</Button>}
    {networked && screen === "playing" && <div className="absolute bottom-24 left-3 z-30 w-80 max-w-[calc(100%-1.5rem)] font-mono">
      {!chatOpen && <div className="pointer-events-none mb-2 space-y-1 text-lg" aria-live="polite">{chat.slice(-4).map((item) => <p key={item.id} className="px-2 py-1"><span className="text-primary">{item.name}:</span> {item.text}</p>)}</div>}
      {chatOpen ? <form onSubmit={(event) => { event.preventDefault(); sendChat(); }} className="pointer-events-auto bg-panel p-2">
        <div className="mb-2 max-h-36 space-y-1 overflow-y-auto text-lg">{chat.slice(-8).map((item) => <p key={item.id}><span className="text-primary">{item.name}:</span> {item.text}</p>)}</div>
        <div className="flex gap-2"><input autoFocus aria-label="Chat message" className={`${inputClass} flex-1`} value={chatInput} maxLength={160} onChange={(event) => setChatInput(event.target.value)} placeholder="Message the room…" /><Button type="submit">Send</Button></div>
      </form> : <Button variant="secondary" size="sm" className="pointer-events-auto" onClick={openChat}><MessageSquare /> Chat <span className="text-muted-foreground">T</span></Button>}
    </div>}

    {screen === "playing" && <Button variant="ghost" size="icon" title="Inventory" aria-label="Inventory" onClick={toggleInventory} className="absolute right-3 top-16 z-30"><Backpack /></Button>}
    {inventoryOpen && screen === "playing" && <div className="absolute inset-0 z-30 flex items-center justify-center bg-hud/75 p-4">
      <section role="dialog" aria-label="Inventory" className="w-full max-w-lg border border-panel-edge bg-panel p-5 font-mono">
        <div className="flex items-center justify-between"><h2 className="text-2xl">Inventory</h2><Button variant="ghost" size="icon" aria-label="Close inventory" onClick={toggleInventory}><X /></Button></div>
        <div className="mt-4 grid grid-cols-2 gap-4 text-lg">
          <div><KeyRound className="mb-2 text-primary" />{level.item || "Objectives"} · {objectiveCount(s)}</div><div><Layers className="mb-2 text-primary" />Ladder rungs · {rungCount(s)}</div>
          <div><Crosshair className="mb-2 text-primary" />Pistol · {s.inv.gun ? "1" : "0"}<p className="text-muted-foreground">Loaded · {s.inv.loaded}</p></div><div><Package className="mb-2 text-primary" />Reserve rounds · {s.inv.ammo}</div>
          <div><Scan className="mb-2 text-primary" />Flash grenades · {s.inv.flash}</div><div><Layers className="mb-2 text-primary" />Blocks · {s.inv.blocks}</div>
        </div>
        <div className="mt-5 flex gap-2"><Button variant="secondary" onClick={() => { live.current.unarmed = true; toggleInventory(); }}><Hand />Fists</Button><Button disabled={!s.inv.gun} variant="secondary" onClick={() => { live.current.unarmed = false; toggleInventory(); }}><Crosshair />Pistol</Button></div>
      </section>
    </div>}
    {screen !== "playing" && !(screen === "dead" && scare) && <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-hud/75 p-4">
      <section className="my-auto w-full max-w-xl border-l-4 border-primary p-5 sm:p-7">
        <p className="font-mono text-xs text-primary">SPEEDRUN / THE BACKROOMS</p>
        <h1 className="mt-3 font-mono text-2xl">{screen === "brief" ? `Level ${level.id}` : screen === "paused" ? networked ? "Game menu" : "Paused" : screen === "dead" ? "You were found" : screen === "finished" ? "Reality restored" : "Level escaped"}</h1>
        <h2 className="mt-1 font-mono text-2xl text-primary">{level.name}</h2>
        {screen === "brief" && <>
          <p className="mt-3 font-mono text-xl">{level.task}</p>
          <p className="mt-3 font-mono text-lg text-muted-foreground">WASD / arrows · Mouse look · Shift sprint · Space jump · E use · C crouch · Click fire · Q flash · B block · T chat</p>
          <p className="mt-2 font-mono text-lg text-muted-foreground">{s.index === 7 ? "The chase starts immediately." : "One quiet minute. Then the hunt begins."}{networked ? " Shared games never pause." : ""}</p>
        </>}
        {screen === "dead" && <p className="mt-3 font-mono text-xl">{networked && !isHost ? "The host can restart the level. Watch the room or leave while you wait." : "Keep moving when the lights fail. Sprint between corridors and plan your escape route."}</p>}
        {screen === "escaped" && <p className="mt-3 font-mono text-xl">{s.index === 0 ? "You repaired the ladder and slipped through the wall." : "The exit leads deeper into the Backrooms."} {networked && !isHost ? "Waiting for the host to open the next level." : `Next: Level ${LEVELS[s.index + 1]?.id}.`}</p>}
        {screen === "finished" && <p className="mt-3 font-mono text-xl">All eight levels escaped. You made it out.</p>}

        {screen === "brief" && <div className="mt-5 border-y border-panel-edge py-4">
          <label className="font-mono text-lg text-muted-foreground" htmlFor="explorer-name">Display name · no account needed</label>
          <input id="explorer-name" className={`${inputClass} mt-1 w-full`} value={playerName} maxLength={14} disabled={networked || netView.status === "connecting"} onChange={(event) => setPlayerName(event.target.value)} />
          {!networked && netView.status !== "connecting" && <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Button type="button" variant="secondary" onClick={() => void hostRoom()}>Open to LAN <span className="text-xs text-muted-foreground">create code</span></Button>
            <div className="flex gap-2"><input aria-label="Room code" className={`${inputClass} w-full uppercase`} value={joinCode} maxLength={ROOM_CODE_LENGTH} placeholder="ROOM CODE" onChange={(event) => setJoinCode(normalizeRoomCode(event.target.value))} /><Button type="button" variant="outline" disabled={joinCode.length !== ROOM_CODE_LENGTH} onClick={() => void joinRoom()}>Join</Button></div>
          </div>}
          {netView.status === "connecting" && <p className="mt-3 font-mono text-xl text-primary">Finding room {netView.code}…</p>}
          {networked && <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-lg"><Button type="button" variant="ghost" onClick={() => void copyCode()}>{copied ? <Check /> : <Copy />} {copied ? "Copied" : `Room ${netView.code}`}</Button><span className="text-muted-foreground">{netView.roster.map((p) => p.name).join(", ") || "Connecting…"}</span></div>}
          {netView.error && <p className="mt-2 font-mono text-lg text-destructive" role="alert">{netView.error}</p>}
        </div>}

        <div className="mt-5 flex flex-wrap gap-2">
          {(screen === "brief" || screen === "paused") && <Button onClick={start} disabled={netView.status === "connecting" || (netView.status === "guest" && !netView.hostFound)}><Play /> {screen === "paused" ? "Resume" : networked ? "Enter shared level" : "Enter alone"}</Button>}
          {screen === "dead" && (!networked || isHost) && <Button onClick={() => loadLevel(s.index)}><RotateCcw />Retry level</Button>}
          {screen === "paused" && !networked && <Button variant="outline" onClick={() => { s.dead = true; release(); setScreen("dead"); }}>Give up</Button>}
          {networked && <Button variant="outline" onClick={leaveRoom}><LogOut />Leave room</Button>}
          <Button asChild variant="secondary"><Link to="/" onClick={leaveForHome}><ArrowLeft />Home</Link></Button>
          <Button aria-label="Fullscreen" title="Fullscreen" size="icon" variant="secondary" onClick={() => void toggleFullscreen()}><Expand /></Button>
        </div>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-panel-edge pt-3 font-mono text-lg text-muted-foreground">{LEVEL_IDS.map((id, i) => <span key={id} className={i === s.index ? "text-primary" : ""}>{id}{i < 7 ? " →" : ""}</span>)}</div>
      </section>
    </div>}
  </div>;
}
