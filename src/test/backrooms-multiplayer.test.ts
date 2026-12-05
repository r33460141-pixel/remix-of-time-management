import { describe, expect, it } from "vitest";
import { makeRoomCode, normalizeRoomCode, ROOM_CODE_LENGTH, playerSchema, snapshotSchema, actionSchema } from "@/backrooms/network";
import { addBlock, applyClaim, applySnapshot, createSession, placeBlock, snapshot, stepWorld, stunMonster } from "@/backrooms/rules";

describe("Backrooms shared rooms", () => {
  it("synchronizes players, monsters and flash throws across the larger supplied map", () => {
    const s = createSession(0);
    expect(s.me.x).toBe(146);
    expect(playerSchema.safeParse(s.me).success).toBe(true);
    s.monster.x = s.monster.tx = 146;
    expect(snapshotSchema.safeParse(snapshot(s)).success).toBe(true);
    expect(actionSchema.safeParse({ kind: "flash", x: 146, z: 21.4 }).success).toBe(true);
    expect(playerSchema.safeParse({ ...s.me, x: 169 }).success).toBe(false);
  });
  it("accepts a typed room code in lowercase and strips spaces and punctuation", () => {
    expect(normalizeRoomCode(" ab-34 cd ")).toBe("AB34CD");
    expect(normalizeRoomCode("abc123456")).toBe("ABC123");
    expect(ROOM_CODE_LENGTH).toBe(6);
  });

  it("creates six-character codes from the unambiguous room alphabet", () => {
    expect(makeRoomCode(() => 0)).toBe("AAAAAA");
    expect(makeRoomCode(() => .999999)).toBe("999999");
  });

  it("applies the host's world snapshot to a guest on the same level and seed", () => {
    const host = createSession(2, 123), guest = createSession(2, 123);
    guest.host = false;
    host.collected.push("item-0"); host.opened.push("barrel-2"); host.repaired = true;
    addBlock(host, "5,0,5"); host.monster.active = true; host.monster.x = 12; host.monster.z = 14;
    expect(applySnapshot(guest, snapshot(host))).toBe(true);
    expect(guest.collected).toContain("item-0");
    expect(guest.opened).toContain("barrel-2");
    expect(guest.blocks).toEqual(["5,0,5"]);
    expect(guest.goal).toEqual({ x: 12, z: 14 });
    expect(guest.monster.active).toBe(true);
    expect(applySnapshot(guest, { ...snapshot(host), sd: 999 })).toBe(false);
  });

  it("merges known guest claims without accepting invented objects", () => {
    const host = createSession(0, 5);
    applyClaim(host, { c: ["item-0", "not-a-real-object"], o: ["barrel-1", "barrel-999"], r: true, pk: true, done: false });
    expect(host.collected).toEqual(["item-0"]);
    expect(host.opened).toEqual(["barrel-1"]);
    expect(host.repaired).toBe(true);
    expect(host.parkour).toBe(true);
  });

  it("allows quiet-minute scares without spawning the character", () => {
    const s = createSession(0, 2);
    s.elapsed = 1; s.scareAt = 0;
    stepWorld(s, [s.me], .05);
    expect(s.events.some((event) => event.type === "scare" || event.type === "noise")).toBe(true);
    expect(s.monster.active).toBe(false);
    expect(s.kills).toEqual([]);
  });

  it("places a real aimed block and spends one from the player's inventory", () => {
    const s = createSession(0, 2);
    const key = placeBlock(s, 0, -0.7);
    expect(key).not.toBeNull();
    expect(s.inv.blocks).toBe(3);
    if (!key) throw new Error("Expected block position");
    addBlock(s, key);
    expect(s.blocks).toContain(key);
  });

  it("replaces an old wander timer with the intended stun duration", () => {
    const s = createSession(0, 2);
    s.monster.active = true; s.monster.state = "wander"; s.monster.timer = 12;
    stunMonster(s, 3);
    expect(s.monster.state).toBe("stun");
    expect(s.monster.timer).toBe(3);
  });
});
