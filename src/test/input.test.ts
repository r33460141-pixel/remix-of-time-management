import { expect, it } from "vitest";
import { heldActions, movementAxes } from "@/game/input";
import { DEFAULT_BINDS } from "@/game/keybinds";

it("repeats place and use while held, then stops on release", () => {
  const keys = new Set(["Mouse2", "KeyE"]), touch = { place: false, use: false };
  expect(heldActions(keys, DEFAULT_BINDS, touch)).toEqual(["place", "use"]);
  expect(heldActions(keys, DEFAULT_BINDS, touch)).toEqual(["place", "use"]);
  keys.clear(); expect(heldActions(keys, DEFAULT_BINDS, touch)).toEqual([]);
});
it("repeats held touch buttons using the same action path", () => {
  expect(heldActions(new Set(), DEFAULT_BINDS, { place: true, use: true })).toEqual(["place", "use"]);
});
it("supports WASD and arrow movement without doubling speed when both are held", () => {
  expect(movementAxes(new Set(["KeyW", "KeyD"]), DEFAULT_BINDS, true)).toEqual({ forward: 1, right: 1 });
  expect(movementAxes(new Set(["ArrowUp", "ArrowRight"]), DEFAULT_BINDS, true)).toEqual({ forward: 1, right: 1 });
  expect(movementAxes(new Set(["KeyW", "ArrowUp"]), DEFAULT_BINDS, true).forward).toBe(1);
});
it("disables arrow movement when the option is off", () => {
  expect(movementAxes(new Set(["ArrowDown", "ArrowLeft"]), DEFAULT_BINDS, false)).toEqual({ forward: 0, right: 0 });
});
it("defaults fullscreen to F", () => {
  expect(DEFAULT_BINDS.fullscreen).toBe("KeyF");
});