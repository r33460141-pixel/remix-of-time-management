export const EYES_REQUIRED = 12;
export const WRONG_GUESS_PENALTY_MS = 30_000;
export const START_BLOCKS = 64;

export const normalizeGuess = (g: string) => g.trim().toUpperCase();
export const isCorrectGuess = (word: string, guess: string) => normalizeGuess(guess) === word;
export const portalLit = (inserted: number) => inserted >= EYES_REQUIRED;
export const canExit = (inserted: number, wordSolved: boolean) => portalLit(inserted) && wordSolved;
export type LetterResult = "correct" | "present" | "absent";
export function scoreGuess(word: string, guess: string): LetterResult[] {
  const letters = normalizeGuess(guess).split("");
  const remaining = word.split("");
  const result: LetterResult[] = letters.map(() => "absent");
  letters.forEach((l, i) => { if (l === remaining[i]) { result[i] = "correct"; remaining[i] = ""; } });
  letters.forEach((l, i) => {
    if (result[i] === "correct") return;
    const j = remaining.indexOf(l);
    if (j >= 0) { result[i] = "present"; remaining[j] = ""; }
  });
  return result;
}
export const PORTAL_FRAMES = Array.from({ length: 12 }, (_, i) => {
  const side = Math.floor(i / 3), o = (i % 3 - 1) * 0.7;
  return side === 0 ? { x: o, z: -1.4 } : side === 1 ? { x: 1.4, z: o } : side === 2 ? { x: -o, z: 1.4 } : { x: -1.4, z: -o };
});
export const penaltyAfterGuess = (penaltyMs: number, correct: boolean) => (correct ? penaltyMs : penaltyMs + WRONG_GUESS_PENALTY_MS);
export const elapsedMs = (startAt: number, now: number, penaltyMs: number) => Math.max(0, now - startAt) + penaltyMs;
export function formatTime(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
