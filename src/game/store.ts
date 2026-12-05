import { useSyncExternalStore } from "react";
import { generateLayout, makeProblem, rng, SIZE, SIGN_COUNT, CHEST_COUNT } from "./maze";
import { buildVoxels as newRoomVox } from "./sim";
import { EndlessRooms, type Room } from "./rooms";
import { freshStats, type RunStats, type Activity } from "./stats";
import { input } from "./input";
import { START_BLOCKS, EYES_REQUIRED, canExit, normalizeGuess, isCorrectGuess, penaltyAfterGuess, elapsedMs } from "./rules";

const d = new Date();
export const DAILY_SEED = d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
const layout = generateLayout(DAILY_SEED);
let seed = DAILY_SEED;
export const game = { layout, vox: new EndlessRooms(seed, registerRoom) };
function registerRoom(room: Room) {
  if (room.cx === 0 && room.cz === 0) return;
  const ox = room.cx * SIZE, oz = room.cz * SIZE;
  room.layout.chests.forEach((c) => { c.id = game.layout.chests.length; game.layout.chests.push({ ...c, x: c.x + ox, z: c.z + oz, torch: { x: c.torch.x + ox, z: c.torch.z + oz } }); });
  room.layout.signs.forEach((sign, i) => {
    sign.id = game.layout.signs.length;
    const problem = makeProblem(rng(seed + sign.id * 977), game.layout.word[i]);
    Object.assign(sign, problem);
    game.layout.signs.push({ ...sign, x: sign.x + ox, z: sign.z + oz });
  });
}
export function visibleRooms(x: number, z: number) {
  const cx = Math.floor(x / SIZE), cz = Math.floor(z / SIZE), result: Room[] = [];
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) result.push(game.vox.room(cx + dx, cz + dz));
  return result;
}

export type Modal = null | { kind: "sign"; id: number } | { kind: "guess" } | { kind: "menu" } | { kind: "tutorial" };
export interface S {
  phase: "home" | "intro" | "playing" | "result" | "final";
  round: 1 | 2;
  estimates: number[]; times: number[];
  startAt: number; penaltyMs: number; wrongGuesses: number;
  eyes: number; blocks: number; selected: number;
  opened: boolean[]; letters: (string | null)[]; solvedSigns: Record<number, number>; wordSolved: boolean;
  sockets: boolean[]; guesses: string[];
  pausedAt: number; pausedMs: number; stats: RunStats; reports: RunStats[];
  modal: Modal; locked: boolean; toast: { text: string; at: number } | null; voxVersion: number;
}
let state: S = {
  phase: "home", round: 1, estimates: [], times: [], startAt: 0, penaltyMs: 0, wrongGuesses: 0,
  eyes: 0, blocks: START_BLOCKS, selected: 0, opened: Array(CHEST_COUNT).fill(false), letters: Array(SIGN_COUNT).fill(null),
  solvedSigns: {}, wordSolved: false, modal: null, locked: false, toast: null, voxVersion: 0,
  sockets: Array(EYES_REQUIRED).fill(false), guesses: [],
  pausedAt: 0, pausedMs: 0, stats: freshStats(), reports: [],
};
const listeners = new Set<() => void>();
export const getState = () => state;
export function setState(p: Partial<S> | ((s: S) => Partial<S>)) {
  const patch = typeof p === "function" ? p(state) : p;
  if ("modal" in patch) {
    const now = Date.now(), paused = !!patch.modal;
    if (paused && !state.pausedAt) patch.pausedAt = now;
    if (!paused && state.pausedAt) { patch.pausedMs = state.pausedMs + now - state.pausedAt; patch.pausedAt = 0; }
    flushActivity(now);
    input.keys.clear(); input.actions.length = 0; input.jump = false; input.place = input.use = false; input.moveX = input.moveY = 0;
  }
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
export function useGame<T>(sel: (s: S) => T) { return useSyncExternalStore(subscribe, () => sel(state), () => sel(state)); }

export const toast = (text: string) => setState({ toast: { text, at: Date.now() } });
const unlock = () => { if (typeof document !== "undefined" && document.pointerLockElement) document.exitPointerLock(); };
const LAST_WORD_KEY = "speedrun:lastWord";
function randomSeed() {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) return crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff;
  return Math.floor(Math.random() * 2 ** 31);
}
function readLastWord() { try { return typeof localStorage !== "undefined" ? localStorage.getItem(LAST_WORD_KEY) : null; } catch { return null; } }
function saveLastWord(word: string) { try { if (typeof localStorage !== "undefined") localStorage.setItem(LAST_WORD_KEY, word); } catch {} }

export function startRound(estimateMs: number) {
  {
    const avoid = new Set([game.layout.word, readLastWord()].filter(Boolean));
    seed = randomSeed();
    let next = generateLayout(seed);
    while (avoid.has(next.word)) next = generateLayout(++seed);
    game.layout = next;
    saveLastWord(next.word);
  }
  game.vox = new EndlessRooms(seed, registerRoom);
  game.vox.rooms.set("0,0", { cx: 0, cz: 0, layout: { ...game.layout, chests: [...game.layout.chests], signs: [...game.layout.signs] }, vox: newRoomVox(game.layout) });
  setState((s) => ({
    phase: "playing", estimates: [...s.estimates, estimateMs], startAt: Date.now(), penaltyMs: 0, wrongGuesses: 0,
    eyes: 0, blocks: START_BLOCKS, selected: 0, opened: Array(CHEST_COUNT).fill(false), letters: Array(SIGN_COUNT).fill(null),
    solvedSigns: {}, wordSolved: false, modal: null, toast: null, voxVersion: s.voxVersion + 1,
    sockets: Array(EYES_REQUIRED).fill(false), guesses: [], pausedAt: 0, pausedMs: 0, stats: freshStats(),
  }));
  activityAt = Date.now(); visitedRooms.clear(); visitedRooms.add("0,0");
}
export function openChest(id: number) {
  if (state.opened[id] || !game.layout.chests[id]) return;
  state.stats.chests++;
  const opened = [...state.opened]; opened[id] = true;
  setState({ opened, eyes: state.eyes + 1 });
  toast("+1 eye");
}
export function openModal(m: Modal) { setState({ modal: m }); unlock(); }
export function closeModal() {
  setState({ modal: null });
  if (state.phase === "playing" && typeof document !== "undefined" && matchMedia("(pointer: fine)").matches) {
    const canvas = document.querySelector("canvas");
    if (canvas && !document.pointerLockElement) {
      const request = canvas.requestPointerLock();
      request?.catch(() => {});
    }
  }
}
export function insertEye(id: number) {
  if (state.phase !== "playing" || state.selected !== 1 || state.eyes <= 0 || id < 0 || id >= EYES_REQUIRED || state.sockets[id]) return false;
  const sockets = [...state.sockets]; sockets[id] = true;
  setState({ sockets, eyes: state.eyes - 1 });
  toast(sockets.every(Boolean) ? "The portal is lit!" : "Eye inserted");
  return true;
}
export function answerSign(id: number, letter: string) {
  const sign = game.layout.signs[id];
  if (!sign || state.solvedSigns[id] !== undefined) return false;
  if (letter !== sign.answer) { state.stats.mathErrors++; toast("Not right. Try again."); return false; }
  const preferred = id % SIGN_COUNT;
  const slot = state.letters[preferred] === null ? preferred : state.letters.findIndex((l) => l === null);
  if (slot < 0) { closeModal(); toast("All 6 letters already found!"); return true; }
  const revealed = game.layout.word[slot];
  const letters = [...state.letters]; letters[slot] = revealed;
  const solvedSigns = { ...state.solvedSigns, [id]: slot };
  const allFound = letters.every(Boolean);
  setState({ letters, solvedSigns, wordSolved: state.wordSolved || allFound }); closeModal();
  toast(allFound ? "All 6 letters found! Follow the purple waypoint to the portal." : `Letter ${slot + 1} of 6: ${revealed}`);
  return true;
}
export function guessWord(g: string) {
  g = normalizeGuess(g);
  if (state.wordSolved || !/^[A-Z]{6}$/.test(g)) return false;
  flushActivity();
  const ok = isCorrectGuess(game.layout.word, g);
  setState((s) => ({ guesses: [...s.guesses, g], penaltyMs: penaltyAfterGuess(s.penaltyMs, ok), wrongGuesses: s.wrongGuesses + (ok ? 0 : 1), wordSolved: s.wordSolved || ok }));
  toast(ok ? "Correct! Follow the purple waypoint to the portal." : "Wrong word: +30 seconds");
  return ok;
}
export function finishRound() {
  if (!canExit(state.sockets.filter(Boolean).length, state.wordSolved)) return;
  flushActivity();
  const t = currentElapsed();
  state.stats.wordErrors = state.wrongGuesses;
  state.stats.rooms = visitedRooms.size;
  unlock();
  setState((s) => ({ reports: [...s.reports, structuredClone(s.stats)], times: [...s.times, t], phase: s.round === 1 ? "result" : "final", modal: null }));
}
export const nextRound = () => setState({ round: 2, phase: "intro" });
export const startNewGame = () => setState({ round: 1, phase: "intro", estimates: [], times: [], reports: [], modal: null });
export function giveUp() { unlock(); setState({ phase: "home", modal: null }); }
export const bumpVox = () => setState((s) => ({ voxVersion: s.voxVersion + 1 }));

let activityAt = Date.now();
const visitedRooms = new Set<string>(["0,0"]);
function currentActivity(): Activity {
  if (state.modal?.kind === "sign") return "math";
  if (state.modal?.kind === "guess") return "word";
  return state.wordSolved && state.eyes + state.sockets.filter(Boolean).length >= EYES_REQUIRED ? "returning" : "exploring";
}
export function flushActivity(now = Date.now()) {
  if (state?.phase === "playing" && state.modal?.kind !== "menu") state.stats.duration[currentActivity()] += Math.max(0, now - activityAt);
  activityAt = now;
}
export function currentElapsed(now = Date.now()) {
  return elapsedMs(state.startAt, state.pausedAt || now, state.penaltyMs) - state.pausedMs;
}
export function recordTravel(distance: number, x = 0, z = 0) { if (state.phase === "playing" && !state.modal) { state.stats.distance += distance; visitedRooms.add(`${Math.floor(x / SIZE)},${Math.floor(z / SIZE)}`); } }
export function recordPlacement() { state.stats.blocksPlaced++; }
