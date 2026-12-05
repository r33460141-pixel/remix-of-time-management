export type Activity = "exploring" | "math" | "word" | "returning";
export interface RunStats {
  duration: Record<Activity, number>;
  mathErrors: number; wordErrors: number; chests: number; blocksPlaced: number;
  distance: number; rooms: number;
}
export const freshStats = (): RunStats => ({ duration: { exploring: 0, math: 0, word: 0, returning: 0 }, mathErrors: 0, wordErrors: 0, chests: 0, blocksPlaced: 0, distance: 0, rooms: 1 });
export function struggles(s: RunStats) {
  const parts = [
    { name: "Finding eyes and clues", ms: s.duration.exploring, tip: "Mark junctions and finish nearby chests and signs before moving into another room." },
    { name: "Math problems", ms: s.duration.math, tip: s.mathErrors ? "Work out the answer before choosing a letter; recheck subtraction and multiplication." : "Budget a short, focused stop for each sign, then continue collecting." },
    { name: "Guessing the word", ms: s.duration.word + s.wordErrors * 30_000, tip: "Use the clue letters and green/yellow feedback before submitting another guess." },
    { name: "Returning to the portal", ms: s.duration.returning, tip: "Follow the waypoint back to the original portal instead of exploring more rooms once you have enough eyes." },
  ];
  return parts.filter((p) => p.ms > 0).sort((a, b) => b.ms - a.ms).slice(0, 2);
}