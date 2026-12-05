import { describe, expect, it } from "vitest";
import { EndlessRooms } from "@/game/rooms";
import { SIZE, TILES, generateLayout } from "@/game/maze";
import { buildVoxels, stepBody, collides } from "@/game/sim";
import { PORTAL_FRAMES } from "@/game/rules";
import { game, startRound, openChest, getState, answerSign } from "@/game/store";
import { freshStats, struggles } from "@/game/stats";

describe("unique endless rooms", () => {
  it("generates different layouts rather than wrapping the original", () => {
    const v = new EndlessRooms(42, () => {});
    const a = v.room(0, 0), b = v.room(1, 0), c = v.room(-1, 1);
    expect([...a.layout.tiles]).not.toEqual([...b.layout.tiles]);
    expect([...b.layout.tiles]).not.toEqual([...c.layout.tiles]);
    expect(v.room(1, 0)).toBe(b);
  });
  it("joins neighboring rooms through matching walkable doors", () => {
    const v = new EndlessRooms(42, () => {});
    expect(v.get(SIZE - 1, 0, 18)).toBe(0);
    expect(v.get(SIZE, 0, 18)).toBe(0);
    expect(v.room(1, 0).layout.tiles[9 * TILES]).toBe(0);
  });
  it("does not copy placed blocks into other rooms", () => {
    const v = new EndlessRooms(42, () => {});
    v.set(3, 0, 3, 2);
    expect(v.get(3, 0, 3)).toBe(2);
    expect(v.get(SIZE + 3, 0, 3)).toBe(0);
  });
  it("new rooms contain independently collectible eyes and fresh math clues", () => {
    startRound(300_000);
    const room = game.vox.room(1, 0), chest = room.layout.chests[0], sign = room.layout.signs[0];
    expect(chest.id).toBeGreaterThanOrEqual(14);
    openChest(chest.id); expect(getState().eyes).toBe(1);
    expect(sign.question).not.toBe(game.layout.signs[0].question);
    answerSign(sign.id, sign.answer);
    expect(getState().letters[sign.id % 6]).toBe(game.layout.word[sign.id % 6]);
  });
  it("ranks the measured time sinks, including wrong-word penalties", () => {
    const stats = freshStats(); stats.duration.math = 60_000; stats.duration.exploring = 10_000; stats.wordErrors = 3;
    expect(struggles(stats).map((p) => p.name)).toEqual(["Guessing the word", "Math problems"]);
  });
  it("never generates the End Portal clipped into a wall across many seeds", () => {
    for (let s = 1; s <= 50; s++) {
      const layout = generateLayout(s * 1337);
      const vox = buildVoxels(layout);
      const cx = Math.round((layout.portal.x - 3) / 4) * 4 + 3;
      const cz = Math.round((layout.portal.z - 3) / 4) * 4 + 3;
      for (const f of PORTAL_FRAMES) {
        for (const ox of [-0.35, 0.35]) for (const oz of [-0.35, 0.35]) {
          expect(vox.get(Math.floor(cx + f.x + ox), 0, Math.floor(cz + f.z + oz))).toBe(0);
        }
      }
    }
  });
  it("gives every torch a supporting wall after carving the portal room", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const layout = generateLayout(seed * 1337), vox = buildVoxels(layout);
      for (const ch of layout.chests) {
        expect(vox.get(Math.floor(ch.torch.x - ch.nx * 0.15), 1, Math.floor(ch.torch.z - ch.nz * 0.15))).toBe(1);
      }
    }
  });
  it("blocks the player from phasing through chests", () => {
    const layout = generateLayout(42);
    const vox = buildVoxels(layout);
    const ch = layout.chests[0];
    // Start just in front of the chest and walk straight toward it.
    const body = { x: ch.x + ch.nx * 1.1, y: 0, z: ch.z + ch.nz * 1.1, vy: 0, grounded: true };
    expect(collides(vox, body.x, body.y, body.z, layout.chests)).toBe(false);
    for (let i = 0; i < 60; i++) stepBody(vox, body, -ch.nx, -ch.nz, false, 1 / 60, false, layout.chests);
    expect(collides(vox, body.x, body.y, body.z, layout.chests)).toBe(false);
    expect(Math.hypot(body.x - ch.x, body.z - ch.z)).toBeGreaterThan(0.55);
  });
});