import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Expand, Pause, Play, RotateCcw, ChevronRight } from "lucide-react";
import { BackroomsCanvas, type Live } from "./Scene";
import { createSession, interact, LEVELS, LEVEL_IDS, objectiveCount, rungCount, phaseAt, stepSession } from "./rules";

const PHASE_NAMES = ["Quiet minute", "Sound tracking", "Scent tracking", "Heightened aggression", "Full pursuit", "Mimic threat"];
export function BackroomsGame() {
  const seed = useRef(Math.floor(Math.random()*1000000));
  const live = useRef<Live>({ session: createSession(0,seed.current), controls: { forward:0, strafe:0, yaw:Math.PI, sprint:false, jump:false, crouch:false }, pitch:0, paused:true, use:false, touchX:0, touchY:0 });
  const root = useRef<HTMLDivElement>(null), keys = useRef(new Set<string>());
  const [revision, bump] = useState(0), [screen, setScreen] = useState<"brief"|"playing"|"paused"|"dead"|"escaped"|"finished">("brief");
  const [snapshot, setSnapshot] = useState({elapsed:0,phase:0}), [message,setMessage] = useState("");
  const s = live.current.session, level = LEVELS[s.index];
  const release = () => { live.current.paused=true; keys.current.clear(); live.current.controls.forward=live.current.controls.strafe=0; if(document.pointerLockElement) document.exitPointerLock(); };
  const start = () => { live.current.paused=false; setScreen("playing"); root.current?.querySelector("canvas")?.requestPointerLock(); };
  const loadLevel = (index: number) => {
    release(); live.current.session=createSession(index,++seed.current); live.current.controls.yaw=Math.PI; live.current.pitch=0;
    setSnapshot({elapsed:0,phase:0}); setMessage(""); bump((n)=>n+1); setScreen("brief");
  };
  const use = () => { const text = interact(live.current.session); if(text) {setMessage(text); bump((n)=>n+1);} };
  const end = () => { release(); setScreen(live.current.session.dead ? "dead" : live.current.session.index===7 ? "finished" : "escaped"); bump((n)=>n+1); };
  const endRef = useRef(end); endRef.current=end;
  useEffect(()=>{
    const full = () => { if(document.fullscreenElement) void document.exitFullscreen(); else void root.current?.requestFullscreen(); };
    const kd = (e: KeyboardEvent) => {
      if (["Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","KeyC"].includes(e.code)) e.preventDefault();
      if(e.code==="KeyF" && !e.repeat) {full(); return;}
      if(e.code==="Escape" && !live.current.paused) { release(); setScreen("paused"); return; }
      keys.current.add(e.code);
      if(e.code==="KeyE" && !e.repeat && !live.current.paused) live.current.use=true;
    };
    const ku = (e:KeyboardEvent)=>keys.current.delete(e.code);
    const mm = (e:MouseEvent)=>{ if(document.pointerLockElement && !live.current.paused) { live.current.controls.yaw-=e.movementX*.002; live.current.pitch=Math.max(-1.4,Math.min(1.4,live.current.pitch-e.movementY*.002)); } };
    const lock=()=>{if(!document.pointerLockElement && !live.current.paused){live.current.paused=true;setScreen("paused");}};
    const blur=()=>{if(!live.current.paused){release();setScreen("paused");}};
    addEventListener("keydown",kd);addEventListener("keyup",ku);addEventListener("mousemove",mm);addEventListener("blur",blur);document.addEventListener("pointerlockchange",lock);
    const timer=setInterval(()=>{
      const c=live.current.controls, k=keys.current;
      c.forward=Number(k.has("KeyW")||k.has("ArrowUp"))-Number(k.has("KeyS")||k.has("ArrowDown"))+live.current.touchY;
      c.strafe=Number(k.has("KeyD")||k.has("ArrowRight"))-Number(k.has("KeyA")||k.has("ArrowLeft"))+live.current.touchX;
      c.sprint=k.has("ShiftLeft")||k.has("ShiftRight"); c.jump=k.has("Space"); c.crouch=k.has("KeyC");
      setSnapshot({elapsed:live.current.session.elapsed,phase:phaseAt(live.current.session.elapsed)});
    },80);
    if(import.meta.env.DEV) {
      const debug = { get session(){return live.current.session;}, interact:()=>{const text=interact(live.current.session);setMessage(text);bump(n=>n+1);if(live.current.session.complete)endRef.current();return text;},
        goToLevel:loadLevel, sim:(seconds:number)=>{for(let t=0;t<seconds;t+=.05)stepSession(live.current.session,live.current.controls,.05);bump(n=>n+1);if(live.current.session.dead||live.current.session.complete)endRef.current();} };
      Object.assign(window,{__backrooms:debug});
      const index=LEVEL_IDS.indexOf(new URLSearchParams(location.search).get("level") as typeof LEVEL_IDS[number]); if(index>0)loadLevel(index);
    }
    return()=>{clearInterval(timer);removeEventListener("keydown",kd);removeEventListener("keyup",ku);removeEventListener("mousemove",mm);removeEventListener("blur",blur);document.removeEventListener("pointerlockchange",lock);if(import.meta.env.DEV)delete (window as unknown as Record<string,unknown>)["__backrooms"];};
  },[]);
  const t=Math.floor(snapshot.elapsed), mm=String(Math.floor(t/60)).padStart(2,"0"), ss=String(t%60).padStart(2,"0");
  const touchStart=useRef<{x:number;y:number}|null>(null);
  return <div ref={root} className="backrooms fixed inset-0 overflow-hidden bg-hud text-foreground">
    <BackroomsCanvas live={live.current} revision={revision} onInteraction={use} onEnd={end}/>
    <div className="pointer-events-none absolute inset-0 select-none font-mono">
      <header className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 sm:p-5">
        <div className="bg-hud/80 px-3 py-2"><div className="font-pixel text-xs text-primary">LEVEL {level.id}</div><div className="text-xl">{level.name}</div><div className="text-muted-foreground">{mm}:{ss}</div></div>
        <div className="border-t-2 border-primary bg-hud/80 px-3 py-2 text-center"><div className="font-pixel text-xs">PHASE {snapshot.phase}</div><div className="text-lg text-primary">{PHASE_NAMES[snapshot.phase]}</div>{snapshot.phase===0 && <div className="text-muted-foreground">{Math.max(0,60-t)}s</div>}</div>
        <Button aria-label="Pause" variant="secondary" size="icon" className="pointer-events-auto" onClick={()=>{release();setScreen("paused");}}><Pause/></Button>
      </header>
      {screen==="playing" && <>
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-2xl">+</div>
        <div id="backrooms-prompt" className="absolute inset-x-0 top-[57%] text-center text-xl"/>
        <div className="absolute inset-x-0 bottom-5 px-4 text-center"><p className="text-xl text-primary">{message}</p><div className="mx-auto mt-2 inline-flex flex-wrap justify-center gap-x-5 bg-hud/80 px-4 py-2 text-lg">
          {level.required>0 ? <span>{level.item}s · {objectiveCount(s)}/{level.required}</span> : <span>EXIT AHEAD</span>}
          {s.index===0 && <><span>Rungs · {rungCount(s)}/3</span><span>{s.repaired?"Ladder fixed":"Ladder broken"}</span></>}
        </div></div>
        <div className="backrooms-touch pointer-events-auto absolute bottom-24 left-3 flex gap-2">
          <Button aria-label="Move left" variant="secondary" onPointerDown={()=>live.current.touchX=-1} onPointerUp={()=>live.current.touchX=0} onPointerCancel={()=>live.current.touchX=0}>←</Button>
          <Button aria-label="Move forward" variant="secondary" onPointerDown={()=>live.current.touchY=1} onPointerUp={()=>live.current.touchY=0} onPointerCancel={()=>live.current.touchY=0}>↑</Button>
          <Button aria-label="Move right" variant="secondary" onPointerDown={()=>live.current.touchX=1} onPointerUp={()=>live.current.touchX=0} onPointerCancel={()=>live.current.touchX=0}>→</Button>
          <Button variant="secondary" onClick={use}>Use</Button>
        </div>
      </>}
    </div>
    {screen!=="playing" && <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-hud/75 p-4">
      <section className="my-auto w-full max-w-lg border-l-4 border-primary bg-panel p-5 sm:p-7">
        <p className="font-pixel text-xs text-primary">SPEEDRUN / THE BACKROOMS</p>
        <h1 className="mt-3 font-pixel text-2xl">{screen==="brief"?`Level ${level.id}`:screen==="paused"?"Paused":screen==="dead"?"You were found":screen==="finished"?"Reality restored":"Level escaped"}</h1>
        <h2 className="mt-1 font-mono text-2xl text-primary">{level.name}</h2>
        {screen==="brief" && <>
          <p className="mt-3 font-mono text-xl">{level.task}</p>
          <p className="mt-3 font-mono text-lg text-muted-foreground">WASD / arrows · Mouse look · Shift sprint · Space jump · E use · C crouch · Esc pause · F fullscreen</p>
          <p className="mt-2 font-mono text-lg text-muted-foreground">{s.index===7?"The chase starts immediately.":"One quiet minute. Then the hunt begins."}</p>
        </>}
        {screen==="dead" && <p className="mt-3 font-mono text-xl">Keep moving when the lights fail. Sprint between corridors and plan your escape route.</p>}
        {screen==="escaped" && <p className="mt-3 font-mono text-xl">{s.index===0?"You repaired the ladder and slipped through the wall.":"The exit leads deeper into the Backrooms."} Next: Level {LEVELS[s.index+1]?.id}.</p>}
        {screen==="finished" && <p className="mt-3 font-mono text-xl">All eight levels escaped. You made it out.</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          {(screen==="brief"||screen==="paused")&&<Button onClick={start}><Play/> {screen==="paused"?"Resume":"Enter level"}</Button>}
          {screen==="dead"&&<Button onClick={()=>loadLevel(s.index)}><RotateCcw/>Retry level</Button>}
          {screen==="escaped"&&<Button onClick={()=>loadLevel(s.index+1)}><ChevronRight/>Next level</Button>}
          {screen==="paused"&&<Button variant="outline" onClick={()=>{release();setScreen("dead");}}>Give up</Button>}
          <Button asChild variant="secondary"><Link to="/"><ArrowLeft/>Home</Link></Button>
          <Button aria-label="Fullscreen" title="Fullscreen" size="icon" variant="secondary" onClick={()=>{if(document.fullscreenElement)void document.exitFullscreen();else void root.current?.requestFullscreen();}}><Expand/></Button>
        </div>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-panel-edge pt-3 font-mono text-lg text-muted-foreground">{LEVEL_IDS.map((id,i)=><span key={id} className={i===s.index?"text-primary":""}>{id}{i<7?" →":""}</span>)}</div>
      </section>
    </div>}
  </div>;
}