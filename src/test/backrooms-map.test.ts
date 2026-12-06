import { describe, expect, it } from "vitest";
import { createSession, stepSession } from "@/backrooms/rules";
import { MAP_START, mapPoint, mapCollision, onMapFloor } from "@/backrooms/uploaded-map";
import { collides } from "@/game/sim";

describe("supplied Backrooms map", () => {
  it("starts on the supplied floor and can walk down its entrance corridor", () => {
    const s = createSession();
    expect(s.body.x).toBe(MAP_START.x);
    expect(collides(s.vox, s.body.x, 0, s.body.z)).toBe(false);
    for (let t = 0; t < 40; t++) stepSession(s, { forward: 1, strafe: 0, yaw: Math.PI / 2, sprint: false, jump: false, crouch: false }, .05);
    expect(s.body.x).toBeLessThan(MAP_START.x - 5);
    expect(s.body.y).toBeCloseTo(0, 3);
  });
  it("matches the real corridor walls rather than the old voxel walls", () => {
    const floor = mapPoint(-10, 4.5), wall = mapPoint(-10, 3.1);
    expect(onMapFloor(floor.x, floor.z)).toBe(true);
    expect(mapCollision(floor.x, 0, floor.z)).toBe(false);
    expect(mapCollision(wall.x, 0, wall.z)).toBe(true);
  });
  it("places every objective and hiding spot on the supplied floor", () => {
    const s = createSession();
    for (const p of [...s.props.filter((p) => p.kind !== "exit"), ...s.lockers, ...s.desks, ...s.barrels]) {
      expect(onMapFloor(p.x, p.z), JSON.stringify(p)).toBe(true);
      expect(mapCollision(p.x, 0, p.z), JSON.stringify(p)).toBe(false);
    }
  });
  it("connects the entrance to every objective through real corridors", () => {
    const s = createSession(), width = 336, height = 84, open = new Uint8Array(width * height);
    for (let z = 0; z < height; z++) for (let x = 0; x < width; x++) open[z * width + x] = Number(!mapCollision(x * .5 + .25, 0, z * .5 + .25));
    const start = Math.floor(s.body.z * 2) * width + Math.floor(s.body.x * 2), reached = new Set([start]), queue = [start];
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i], x = cell % width, z = Math.floor(cell / width);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz, next = nz * width + nx;
        if (nx < 0 || nz < 0 || nx >= width || nz >= height || !open[next] || reached.has(next)) continue;
        reached.add(next); queue.push(next);
      }
    }
    for (const p of s.props.filter((p) => p.kind !== "exit")) expect(reached.has(Math.floor(p.z * 2) * width + Math.floor(p.x * 2)), p.id).toBe(true);
  });
});