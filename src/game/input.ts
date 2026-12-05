export const input = {
  keys: new Set<string>(), lookDX: 0, lookDY: 0, moveX: 0, moveY: 0, jump: false, sprint: false, place: false, use: false,
  actions: [] as ("use" | "place")[],
};
export const hud = { prompt: null as HTMLDivElement | null, arrow: null as HTMLDivElement | null, dist: null as HTMLDivElement | null };
export function movementAxes(keys: Set<string>, controls: { forward: string; back: string; left: string; right: string }, arrows: boolean) {
  return {
    forward: Number(keys.has(controls.forward) || (arrows && keys.has("ArrowUp"))) - Number(keys.has(controls.back) || (arrows && keys.has("ArrowDown"))),
    right: Number(keys.has(controls.right) || (arrows && keys.has("ArrowRight"))) - Number(keys.has(controls.left) || (arrows && keys.has("ArrowLeft"))),
  };
}
export function heldActions(keys: Set<string>, controls: { place: string; use: string; breakBlock: string }, touch: { place: boolean; use: boolean }) {
  const actions: ("place" | "use")[] = [];
  if (keys.has(controls.place) || touch.place) actions.push("place");
  if (keys.has(controls.use) || keys.has(controls.breakBlock) || touch.use) actions.push("use");
  return actions;
}
