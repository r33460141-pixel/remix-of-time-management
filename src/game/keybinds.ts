// Rebindable controls, saved on this device. Mouse buttons are stored as "Mouse0" / "Mouse2".
export type Action = "forward" | "back" | "left" | "right" | "jump" | "sprint" | "use" | "breakBlock" | "place" | "guess" | "fullscreen";
export const ACTIONS: { id: Action; label: string }[] = [
  { id: "forward", label: "Move forward" }, { id: "back", label: "Move back" },
  { id: "left", label: "Move left" }, { id: "right", label: "Move right" },
  { id: "jump", label: "Jump" }, { id: "sprint", label: "Sprint" },
  { id: "use", label: "Open / use" }, { id: "breakBlock", label: "Break block / use" },
  { id: "place", label: "Place block" }, { id: "guess", label: "Guess word" }, { id: "fullscreen", label: "Fullscreen" },
];
export const DEFAULT_BINDS: Record<Action, string> = {
  forward: "KeyW", back: "KeyS", left: "KeyA", right: "KeyD", jump: "Space", sprint: "ShiftLeft",
  use: "KeyE", breakBlock: "Mouse0", place: "Mouse2", guess: "KeyG", fullscreen: "KeyF",
};
const KEY = "block-escape-binds";
const ARROW_KEY = "block-escape-arrows";
export const binds: Record<Action, string> = { ...DEFAULT_BINDS };
let arrowMove = true;
export const getArrowMove = () => arrowMove;
export function setArrowMove(v: boolean) {
  arrowMove = v;
  try { localStorage.setItem(ARROW_KEY, v ? "1" : "0"); } catch { /* ignore */ }
}
export function loadBinds() {
  try { Object.assign(binds, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch { /* ignore */ }
  try { const a = localStorage.getItem(ARROW_KEY); if (a !== null) arrowMove = a === "1"; } catch { /* ignore */ }
}
export function setBind(a: Action, code: string) {
  for (const k of Object.keys(binds) as Action[]) if (k !== a && binds[k] === code) binds[k] = binds[a]; // swap
  binds[a] = code;
  localStorage.setItem(KEY, JSON.stringify(binds));
}
export function resetBinds() { Object.assign(binds, DEFAULT_BINDS); arrowMove = true; localStorage.removeItem(KEY); localStorage.removeItem(ARROW_KEY); }
export function keyName(code: string) {
  if (code === "Mouse0") return "Left click";
  if (code === "Mouse1") return "Middle click";
  if (code === "Mouse2") return "Right click";
  return code.replace(/^Key/, "").replace(/^Digit/, "").replace(/(Left|Right)$/, " $1").trim();
}
