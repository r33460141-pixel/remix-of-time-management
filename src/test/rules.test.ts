import { describe, expect, it } from "vitest";
import { penaltyAfterGuess, isCorrectGuess, canExit, portalLit, scoreGuess, PORTAL_FRAMES } from "@/game/rules";
import { generateLayout, WALL_H } from "@/game/maze";

describe("game rules", () => {
  it("adds 30 seconds for a wrong word guess", () => {
    expect(penaltyAfterGuess(0, false)).toBe(30_000);
    expect(penaltyAfterGuess(30_000, true)).toBe(30_000);
  });
  it("needs 12 eyes to exit", () => {
    expect(canExit(11, true)).toBe(false);
    expect(canExit(12, true)).toBe(true);
  });
  it("requires guessing the word before finishing", () => {
    expect(canExit(12, false)).toBe(false);
  });
  it("lights only after 12 inserted eyes", () => {
    expect(portalLit(11)).toBe(false);
    expect(portalLit(12)).toBe(true);
  });
  it("scores Wordle letters without counting duplicate letters twice", () => {
    expect(scoreGuess("CANDLE", "ALAAAA")).toEqual(["present", "present", "absent", "absent", "absent", "absent"]);
    expect(scoreGuess("CANDLE", "CANDLE")).toEqual(Array(6).fill("correct"));
  });
  it("has exactly 12 unique portal sockets", () => {
    expect(new Set(PORTAL_FRAMES.map((f) => `${f.x},${f.z}`)).size).toBe(12);
  });
  it("correct sign answers spell the 6-letter word", () => {
    const l = generateLayout(42);
    expect(l.word).toHaveLength(6);
    expect(l.signs).toHaveLength(6);
    expect(l.chests).toHaveLength(14);
    expect(l.signs.map((s) => s.answer).join("")).toBe(l.word);
    expect(isCorrectGuess(l.word, l.word.toLowerCase())).toBe(true);
  });
});

import { buildVoxels, moveSpeed, SPEED, SPRINT, PATH_BOOST, canPlaceBlock, canBreakBlock, breakDuration, stepBreak, BREAK_TIME, PLACED_BREAK_TIME, underfootBlock, stepBody, type Body, type BreakState } from "@/game/sim";
describe("movement speed", () => {
  const v = buildVoxels(generateLayout(1));
  it("sprinting is 1.3x walking like Minecraft", () => {
    const p: Body = { x: 3, y: 0, z: 3, vy: 0, grounded: true };
    expect(moveSpeed(v, p, true)).toBeCloseTo(SPEED * 1.3);
    expect(SPRINT).toBe(1.3);
  });
  it("sprint-jumping on placed stone adds jump impulse and exceeds ground sprint speed", () => {
    v.set(3, 0, 3, 2);
    const p: Body = { x: 3.5, y: 1, z: 3.5, vy: 0, grounded: true };
    expect(moveSpeed(v, p, true)).toBeCloseTo(SPEED * PATH_BOOST * SPRINT);
    stepBody(v, p, -1, 0, false, 1 / 60, true);
    const groundSpeed = Math.abs(p.vx ?? 0);
    stepBody(v, p, -1, 0, true, 1 / 60, true);
    expect(Math.abs(p.vx ?? 0)).toBeGreaterThan(groundSpeed);
  });
  it("carries horizontal momentum through the jump even after keys are released", () => {
    const v = buildVoxels(generateLayout(1)); v.set(3, 0, 3, 2);
    const p: Body = { x: 3.5, y: 1, z: 3.5, vy: 0, grounded: true };
    stepBody(v, p, -1, 0, true, 1 / 60, true);
    const before = p.x;
    stepBody(v, p, 0, 0, false, 1 / 60, false);
    expect(p.x).toBeLessThan(before);
    expect(p.vx ?? 0).toBeLessThan(-2);
  });
});

describe("block placement", () => {
  it("allows a block directly below the player during a sprint jump", () => {
    const l = generateLayout(1), v = buildVoxels(l);
    const p = { x: 3.5, y: 1.1, z: 3.5, vy: 1, grounded: false };
    expect(underfootBlock(p)).toEqual([3, 0, 3]);
    expect(canPlaceBlock(v, p, underfootBlock(p), l)).toBe(true);
  });
  it("a real sprint jump rises high enough to place a full cube underneath", () => {
    const l = generateLayout(1), v = buildVoxels(l);
    const p = { x: 3.5, y: 0, z: 3.5, vy: 0, grounded: true };
    stepBody(v, p, 0, 0, true, 1 / 60, true);
    let possible = false;
    for (let i = 0; i < 30; i++) { stepBody(v, p, 0, 0, false, 1 / 60, true); possible ||= canPlaceBlock(v, p, underfootBlock(p), l); }
    expect(possible).toBe(true);
  });
  it("lets the player drop onto their stack after jumping against the ceiling", () => {
    const l = generateLayout(1), v = buildVoxels(l);
    const p: Body = { x: 3.5, y: 0, z: 3.5, vy: 0, grounded: true };
    for (let i = 0; i < 240; i++) {
      stepBody(v, p, 0, 0, true, 1 / 60, false, l.chests);
      if (!p.grounded && i % 10 === 0) {
        const c = underfootBlock(p);
        if (canPlaceBlock(v, p, c, l)) v.set(...c, 2);
      }
    }
    expect(p.y).toBeLessThan(3.31);
    for (let i = 0; i < 180; i++) stepBody(v, p, 0, 0, false, 1 / 60, false, l.chests);
    expect(p.y).toBeCloseTo(3, 3);
    expect(p.grounded).toBe(true);
  });
  it("rejects blocks inside chests", () => {
    const l = generateLayout(1), v = buildVoxels(l), ch = l.chests[0];
    const p = { x: 3, y: 0, z: 3, vy: 0, grounded: true };
    expect(canPlaceBlock(v, p, [Math.floor(ch.x), 0, Math.floor(ch.z)], l)).toBe(false);
  });
  it("rejects blocks on top of or next to the portal", () => {
    const l = generateLayout(1), v = buildVoxels(l);
    const px = Math.round((l.portal.x - 3) / 4) * 4 + 3;
    const pz = Math.round((l.portal.z - 3) / 4) * 4 + 3;
    const p = { x: 3, y: 0, z: 3, vy: 0, grounded: true };
    expect(canPlaceBlock(v, p, [px, 0, pz], l)).toBe(false);
    expect(canPlaceBlock(v, p, [px, 1, pz], l)).toBe(false);
    expect(canPlaceBlock(v, p, [px + 2, 0, pz], l)).toBe(false);
    expect(canPlaceBlock(v, p, [px - 3, 0, pz], l)).toBe(false);
  });
  it("allows nearby placement but never intersects the player's body", () => {
    const l = generateLayout(1), v = buildVoxels(l);
    const p = { x: 3.5, y: 0, z: 3.5, vy: 0, grounded: true };
    expect(canPlaceBlock(v, p, [2, 0, 3], l)).toBe(true);
    expect(canPlaceBlock(v, p, [3, 0, 3], l)).toBe(false);
  });
  it("does not automatically step onto blocks", () => {
    const v = buildVoxels(generateLayout(1)); v.set(3, 0, 3, 2);
    const p = { x: 2.65, y: 0, z: 3.5, vy: 0, grounded: true };
    stepBody(v, p, 1, 0, false, 0.05);
    expect(p.x).toBeLessThan(2.701); expect(p.y).toBeCloseTo(0, 5);
  });
});

describe("never-ending maze", () => {
  it("has open edges leading to the next copy", () => {
    const l = generateLayout(5);
    let edge = 0;
    for (let i = 0; i < 19; i++) if (!l.tiles[i * 19]) edge++;
    expect(edge).toBeGreaterThan(0);
  });
});

describe("block breaking", () => {
  it("breaks a block after 2 seconds with 10 crack stages", () => {
    const state: BreakState = { target: null, elapsed: 0 };
    const target: [number, number, number] = [2, 1, 2];
    expect(BREAK_TIME).toBe(2);
    const early = stepBreak(state, target, true, 0.25);
    expect(early.broken).toBeNull();
    expect(early.stage).toBe(1);
    const late = stepBreak(state, target, true, 1.65);
    expect(late.broken).toBeNull();
    expect(late.stage).toBe(9);
    const done = stepBreak(state, target, true, 0.15);
    expect(done.broken).toEqual(target);
    expect(done.stage).toBe(-1);
  });

  it("breaks placed stone in 0.5 seconds while walls stay at 2 seconds", () => {
    expect(breakDuration(2)).toBe(0.5);
    expect(PLACED_BREAK_TIME).toBe(0.5);
    expect(breakDuration(1)).toBe(2);
    const state: BreakState = { target: null, elapsed: 0 };
    const target: [number, number, number] = [3, 0, 3];
    const mid = stepBreak(state, target, true, 0.25, breakDuration(2));
    expect(mid.broken).toBeNull();
    expect(mid.stage).toBe(5);
    const done = stepBreak(state, target, true, 0.26, breakDuration(2));
    expect(done.broken).toEqual(target);
  });

  it("resets break progress when releasing or switching blocks", () => {
    const state: BreakState = { target: null, elapsed: 0 };
    stepBreak(state, [2, 1, 2], true, 1.2);
    expect(state.elapsed).toBeCloseTo(1.2, 5);
    stepBreak(state, [3, 1, 2], true, 0.2);
    expect(state.elapsed).toBeCloseTo(0.2, 5);
    const released = stepBreak(state, [3, 1, 2], false, 0.1);
    expect(released.stage).toBe(-1);
    expect(state.elapsed).toBe(0);
  });

  it("allows breaking walls and placed blocks, but never floor, ceiling, or air", () => {
    const v = buildVoxels(generateLayout(1));
    v.set(3, 0, 3, 2);
    v.set(3, 1, 3, 1);
    v.set(3, 2, 3, 0);
    expect(canBreakBlock(v, [3, 0, 3])).toBe(true);
    expect(canBreakBlock(v, [3, 1, 3])).toBe(true);
    expect(canBreakBlock(v, [3, 2, 3])).toBe(false);
    expect(canBreakBlock(v, [3, -1, 3])).toBe(false);
    expect(canBreakBlock(v, [3, WALL_H, 3])).toBe(false);
  });
});
