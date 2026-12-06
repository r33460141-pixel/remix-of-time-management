import { describe, expect, it } from "vitest";
import { LEVEL_IDS, LEVELS, createSession, canLeave, interact, movement, phaseAt, stepSession } from "@/backrooms/rules";
import { MAP_LADDER, MAP_EXIT } from "@/backrooms/uploaded-map";

describe("Backrooms campaign", () => {
  it("contains the requested levels in order", () => {
    expect(LEVEL_IDS).toEqual(["0", "1", "2", "3", "4.2", "37", "94", "!"]);
    expect(LEVELS.map((l) => l.id)).toEqual(LEVEL_IDS);
  });
  it("requires the keys, parkour and a repaired and climbed ladder before leaving level 0", () => {
    const s = createSession();
    expect(canLeave(s)).toBe(false);
    s.collected = ["item-0", "item-1", "item-2", "rung-0", "rung-1", "rung-2"];
    Object.assign(s.body, MAP_LADDER);
    interact(s); expect(s.repaired).toBe(false);
    s.parkour = true; interact(s); expect(s.repaired).toBe(true);
    expect(canLeave(s)).toBe(false);
    interact(s); expect(s.climbed).toBe(true); expect(canLeave(s)).toBe(true);
  });
  it("no-clips through the elevated wall only after the ladder objectives", () => {
    const s = createSession(); s.collected = ["item-0", "item-1", "item-2"];
    s.repaired = s.parkour = s.climbed = true; s.body.x = MAP_EXIT.x; s.body.z = MAP_EXIT.z - .36; s.body.y = 3.05;
    stepSession(s, { forward: 1, strafe: 0, yaw: Math.PI, sprint: false, jump: false, crouch: false }, .05);
    for (let i = 0; i < 10; i++) stepSession(s, { forward: 1, strafe: 0, yaw: Math.PI, sprint: false, jump: false, crouch: false }, .05);
    expect(s.complete).toBe(true);
  });
  it("starts with one minute without a character", () => {
    expect(phaseAt(0)).toBe(0); expect(phaseAt(59.99)).toBe(0); expect(phaseAt(60)).toBe(1);
    const s = createSession(); const original = {...s.monster};
    stepSession(s, {forward:0, strafe:0, yaw:0, sprint:false, jump:false, crouch:false}, .05);
    expect(s.monster).toEqual(original);
  });
  it("uses the second reference on the second level", () => {
    expect(LEVELS[0].entity).toBe("Entity 3"); expect(LEVELS[1].entity).toBe("Captain Clark-inspired");
  });
  it("moves forward in the direction the camera faces", () => {
    const m = movement({forward:1, strafe:0, yaw:Math.PI/2, sprint:false, jump:false, crouch:false});
    expect(m.x).toBeCloseTo(-1); expect(m.z).toBeCloseTo(0);
  });
  it("recovers from a failed parkour jump instead of trapping the player", () => {
    const s = createSession(); s.body.y = -4;
    stepSession(s, {forward:0, strafe:0, yaw:0, sprint:false, jump:false, crouch:false}, .05);
    expect(s.body.y).toBe(0); expect(s.dead).toBe(false);
  });
  it("does not wrap the campaign map", () => { const s = createSession(); expect(s.vox.get(-1,0,5)).toBe(1); expect(s.vox.get(s.vox.size,0,5)).toBe(1); });
  it("cannot accidentally collect the parkour key from below and lock progression", () => {
    const s=createSession(); const key=s.props.find(p=>p.id==="item-1"); if(!key)throw new Error("Missing parkour key"); s.body.x=key.x;s.body.z=key.z;s.body.y=0;
    interact(s); expect(s.collected).not.toContain("item-1");
    s.body.y=2;interact(s);expect(s.collected).toContain("item-1");expect(s.parkour).toBe(true);
  });
  it("gates each subsequent exit on its own objectives", () => {
    for(let index=1;index<7;index++) {
      const s=createSession(index);expect(canLeave(s)).toBe(false);
      for(const p of s.props.filter(p=>p.kind==="objective")){s.body.x=p.x;s.body.z=p.z;s.body.y=0;interact(s);}
      expect(canLeave(s)).toBe(true);
      const exit=s.props.find(p=>p.kind==="exit");if(!exit)throw new Error("Missing exit");
      s.body.x=exit.x;s.body.z=exit.z;interact(s);expect(s.complete).toBe(true);
    }
  });
});