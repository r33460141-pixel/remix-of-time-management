import { describe, expect, it } from "vitest";
import { isTypingTarget } from "@/backrooms/input";
import { canLeave, createSession, interact, stepSession } from "@/backrooms/rules";
import { MAP_EXIT, MAP_LADDER, VENT_FLOOR } from "@/backrooms/uploaded-map";
import { collides } from "@/game/sim";

describe("Backrooms requested controls and escape", () => {
  it("isolates room code and chat typing from game keybinds", () => {
    expect(isTypingTarget(document.createElement("input"))).toBe(true);
    expect(isTypingTarget(document.createElement("textarea"))).toBe(true);
    expect(isTypingTarget(document.createElement("canvas"))).toBe(false);
  });
  it("walks the raised vent to the next-level exit without a manual exit action", () => {
    const s = createSession();
    s.collected = ["item-0", "item-1", "item-2", "rung-0", "rung-1", "rung-2"];
    s.parkour = true; Object.assign(s.body, MAP_LADDER);
    interact(s); interact(s);
    expect(s.body.y).toBe(VENT_FLOOR);
    expect(canLeave(s)).toBe(true);
    expect(collides(s.vox, MAP_LADDER.x, VENT_FLOOR, MAP_LADDER.z + 2)).toBe(false);
    expect(collides(s.vox, MAP_LADDER.x + 1, VENT_FLOOR, MAP_LADDER.z + 2)).toBe(true);
    for (let t = 0; t < 200 && !s.complete; t++) stepSession(s, { forward: 1, strafe: 0, yaw: Math.PI, sprint: false, jump: false, crouch: false }, .05);
    expect(s.body.z).toBeGreaterThan(MAP_EXIT.z - .35);
    expect(s.complete).toBe(true);
  });
  it("escapes later levels by walking out once the objectives are complete", () => {
    const s = createSession(1), exit = s.props.find((p) => p.kind === "exit");
    if (!exit) throw new Error("Missing exit");
    Object.assign(s.body, { x: exit.x, z: exit.z, y: 0 });
    stepSession(s, { forward: 0, strafe: 0, yaw: 0, sprint: false, jump: false, crouch: false }, .05);
    expect(s.complete).toBe(false);
    s.collected = ["item-0", "item-1", "item-2"];
    stepSession(s, { forward: 0, strafe: 0, yaw: 0, sprint: false, jump: false, crouch: false }, .05);
    expect(s.complete).toBe(true);
  });
  it("provides a jumpable two-tier parkour route to the raised key", () => {
    const s = createSession();
    Object.assign(s.body, { x: 61.9, y: 1, z: 17.5, grounded: true });
    const controls = { forward: 1, strafe: 0, yaw: Math.PI / 2, sprint: true, jump: false, crouch: false };
    for (let t = 0; t < 2; t++) stepSession(s, controls, .05);
    controls.jump = true;
    let highest = 1;
    for (let t = 0; t < 7; t++) { stepSession(s, controls, .05); highest = Math.max(highest, s.body.y); }
    expect(highest).toBeGreaterThan(2);
    expect(s.body.x).toBeLessThan(60.5);
    controls.forward = 0; controls.jump = false;
    for (let t = 0; t < 30; t++) stepSession(s, controls, .05);
    expect(s.body.y).toBeCloseTo(2, 3);
    interact(s);
    expect(s.collected).toContain("item-1");
  });
});