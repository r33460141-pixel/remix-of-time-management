import { describe, expect, it } from "vitest";
import {
  DESK_SURVIVAL, LURES, PEEK_SECONDS, PHASES, PHASE_SECONDS, START_BLOCKS,
  addBlock, barrelLoot, canLeave, createSession, flashAt, interact, lightState,
  phaseAt, shoot, stepSession, stepWorld, throwFlash, type Player,
} from "@/backrooms/rules";

const IDLE = { forward: 0, strafe: 0, yaw: 0, sprint: false, jump: false, crouch: false };
const player = (id: string, x: number, z: number, over: Partial<Player> = {}): Player =>
  ({ id, name: id, x, y: 0, z, yaw: 0, alive: true, hide: null, moving: false, sprint: false, crouch: false, ...over });
const has = (s: { events: { type: string }[] }, type: string) => s.events.some((e) => e.type === type);

describe("Backrooms hiding, loot and hunt rules", () => {
  it("advances one phase per minute and stops at the mimic", () => {
    expect(PHASE_SECONDS).toBe(60);
    expect(PHASES).toHaveLength(6);
    expect(phaseAt(0)).toBe(0);
    expect(phaseAt(59.99)).toBe(0);
    expect(phaseAt(60)).toBe(1);
    expect(phaseAt(299.99)).toBe(4);
    expect(phaseAt(300)).toBe(5);
    expect(phaseAt(10_000)).toBe(5);
  });

  it("flickers the lights before they go out and never goes dark in the quiet minute", () => {
    expect(lightState(0)).toBe("on");
    expect(lightState(15)).toBe("flicker");
    expect(lightState(30)).toBe("on");
    expect(lightState(57.4)).toBe("on");
    expect(lightState(58)).toBe("flicker");
    expect(lightState(61)).toBe("dark");
    expect(lightState(64)).toBe("on");
  });

  it("only lets the character arrive while the lights are out", () => {
    const s = createSession(0);
    expect(s.monster.active).toBe(false);
    s.elapsed = 70; // phase 1, but the lights are back on
    stepWorld(s, [s.me], 0.05);
    expect(s.monster.active).toBe(false);
    expect(has(s, "spawn")).toBe(false);
    s.elapsed = 61; // phase 1 with the lights out
    stepWorld(s, [s.me], 0.05);
    expect(s.monster.active).toBe(true);
    expect(has(s, "spawn")).toBe(true);
  });

  it("hides you in a locker and lets you step back out", () => {
    const s = createSession(0);
    const l = s.lockers[1];
    s.body.x = l.x; s.body.z = l.z;
    expect(interact(s)).toBe("Hidden in the locker. It cannot find you here");
    expect(s.hide).toBe("locker:1");
    expect(interact(s)).toBe("You step out of the locker");
    expect(s.hide).toBeNull();
  });

  it("never finds a player inside a locker, even with the character on top of them", () => {
    const s = createSession(0);
    const l = s.lockers[0];
    s.me.hide = "locker:0"; s.me.x = l.x; s.me.z = l.z;
    s.monster.active = true; s.monster.state = "hunt"; s.monster.memory = 200;
    s.monster.x = l.x; s.monster.z = l.z; s.monster.tx = l.x + 0.5; s.monster.tz = l.z + 0.5;
    for (let i = 0; i < 60; i++) stepWorld(s, [s.me], 0.05);
    expect(s.me.alive).toBe(true);
    expect(s.kills).toEqual([]);
    expect(has(s, "kill")).toBe(false);
  });

  it("gives a desk a 75% chance to be missed and grabs the rest after a slow look down", () => {
    expect(DESK_SURVIVAL).toBe(0.75);
    expect(PEEK_SECONDS).toBe(3);
    const s = createSession(0);
    const d = s.desks[0];
    const atTheDesk = () => {
      s.me.hide = "desk:0"; s.me.x = d.x; s.me.z = d.z;
      s.monster.active = true; s.monster.state = "hunt"; s.monster.memory = 200;
      s.monster.x = d.x; s.monster.z = d.z + 0.5; s.monster.tx = 5; s.monster.tz = 30;
      s.kills.length = 0; s.events.length = 0; s.monster.passed.length = 0;
    };
    atTheDesk(); s.rand = () => 0.74;
    stepWorld(s, [s.me], 0.05);
    expect(has(s, "missed")).toBe(true);
    expect(s.monster.state).toBe("wander");
    expect(s.me.alive).toBe(true);
    atTheDesk(); s.rand = () => 0.75;
    stepWorld(s, [s.me], 0.05);
    expect(has(s, "found")).toBe(true);
    expect(s.monster.state).toBe("peek");
    for (let i = 0; i < 80 && s.me.alive; i++) stepWorld(s, [s.me], 0.05);
    expect(s.me.alive).toBe(false);
    expect(s.kills).toEqual(["local"]);
  });

  it("takes the shape of a player it kills and only talks while nobody can compare notes", () => {
    const s = createSession(0);
    const a = player("a", 8, 8), b = player("b", 30, 30);
    s.monster.active = true; s.monster.state = "hunt"; s.monster.memory = 200;
    s.monster.x = a.x; s.monster.z = a.z; s.monster.tx = a.x + 0.2; s.monster.tz = a.z;
    stepWorld(s, [a, b], 0.05);
    expect(s.kills).toEqual(["a"]);
    expect(s.monster.disguise).toBe("a");
    s.elapsed = 100; s.monster.chatAt = 0; s.events.length = 0;
    stepWorld(s, [a, b], 0.05);
    const chat = s.events.find((e) => e.type === "chat");
    expect(chat && chat.type === "chat" ? chat.name : null).toBe("a");
    expect(chat && chat.type === "chat" ? LURES.includes(chat.text) : false).toBe(true);
    s.monster.chatAt = 0; s.events.length = 0;
    stepWorld(s, [player("c", 8, 8), player("d", 12, 8)], 0.05);
    expect(has(s, "chat")).toBe(false);
  });

  it("puts a pistol, extra rounds or a flash grenade in each barrel", () => {
    const s = createSession(0);
    expect(barrelLoot(s, 2)).toBe("gun");
    expect(barrelLoot(s, 0)).toBe("ammo");
    expect(barrelLoot(s, 1)).toBe("flash");
    expect(s.inv).toEqual({ gun: false, ammo: 0, flash: 0, blocks: START_BLOCKS });
    const gun = s.barrels[2];
    s.body.x = gun.x; s.body.z = gun.z;
    expect(interact(s)).toBe("Found a pistol with 4 rounds");
    expect(s.inv).toEqual({ gun: true, ammo: 4, flash: 0, blocks: START_BLOCKS });
    expect(interact(s)).toBe("This barrel is empty");
    const ammo = s.barrels[0];
    s.body.x = ammo.x; s.body.z = ammo.z;
    expect(interact(s)).toBe("Found 6 rounds");
    const flash = s.barrels[1];
    s.body.x = flash.x; s.body.z = flash.z;
    expect(interact(s)).toBe("Found a flash grenade");
    expect(s.inv).toEqual({ gun: true, ammo: 10, flash: 1, blocks: START_BLOCKS });
  });

  it("stuns with the pistol and the flash grenade instead of killing", () => {
    const s = createSession(1);
    s.inv.gun = true; s.inv.ammo = 4; s.inv.flash = 1;
    s.monster.active = true; s.monster.x = 9; s.monster.z = 4;
    s.body.x = 7; s.body.z = 4; s.body.y = 0;
    expect(shoot(s, -Math.PI / 2, 0)).toEqual({ fired: true, hit: true });
    expect(s.inv.ammo).toBe(3);
    expect(s.monster.active).toBe(true);
    expect(s.kills).toEqual([]);
    const at = throwFlash(s, -Math.PI / 2);
    expect(at).not.toBeNull();
    if (!at) throw new Error("Expected flash position");
    flashAt(s, at.x, at.z);
    expect(s.monster.state).toBe("stun");
    expect(s.monster.timer).toBe(6);
    s.hide = "locker:0";
    expect(shoot(s, -Math.PI / 2, 0)).toEqual({ fired: false, hit: false });
  });

  it("only accepts whole blocks in the lower rows, on empty cells, once", () => {
    const s = createSession(1);
    addBlock(s, "5,0,5");
    expect(s.vox.get(5, 0, 5)).toBe(2);
    expect(s.blocks).toEqual(["5,0,5"]);
    addBlock(s, "5,3,5");
    addBlock(s, "0,0,0");
    addBlock(s, "5,0,5");
    addBlock(s, "x,0,5");
    expect(s.blocks).toEqual(["5,0,5"]);
  });

  it("makes the character tear down a block that seals the only gap", () => {
    const s = createSession(1);
    for (let x = 5; x <= 11; x++) addBlock(s, `${x},0,10`);
    const me = player("me", 4, 8, { hide: "locker:0" });
    s.monster.active = true; s.monster.state = "hunt"; s.monster.memory = 400;
    s.monster.x = 5.5; s.monster.z = 9.5; s.monster.tx = 5; s.monster.tz = 11;
    for (let i = 0; i < 60; i++) stepWorld(s, [me], 0.05);
    expect(has(s, "break")).toBe(true);
    expect(s.blocks).not.toContain("5,0,10");
    expect(s.vox.get(5, 0, 10)).toBe(0);
  });

  it("lets the last level be a pure run with the character already hunting", () => {
    const s = createSession(7);
    expect(canLeave(s)).toBe(true);
    expect(s.monster.active).toBe(true);
    s.body.z = 36;
    stepSession(s, IDLE, 0.05);
    expect(s.complete).toBe(true);
  });
});
