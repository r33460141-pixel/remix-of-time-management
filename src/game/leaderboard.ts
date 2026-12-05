export interface Entry { name: string; timeMs: number; estimateMs: number; at: number }
const KEY = "block-escape-leaderboard";
export function loadBoard(): Entry[] {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; }
}
export function saveEntry(e: Entry) {
  const list = [...loadBoard(), e].sort((a, b) => a.timeMs - b.timeMs).slice(0, 20);
  localStorage.setItem(KEY, JSON.stringify(list));
  return list;
}
