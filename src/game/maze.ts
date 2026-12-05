// Pure maze/puzzle generation. No React or three.js here.
export const CELLS = 9;
export const B = 2; // blocks per tile
export const TILES = CELLS * 2 + 1;
export const SIZE = TILES * B;
export const WALL_H = 5;
export const CHEST_COUNT = 14;
export const EXTRA_OPENINGS = 0;
export const SIGN_COUNT = 6;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const WORDS = ["ESCAPE", "MINUTE", "SECOND", "TIMING", "PORTAL", "STONES", "CANDLE", "BRIDGE", "GOLDEN", "TUNNEL", "PLANET", "MARBLE"];
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export interface Choice { letter: string; value: number }
export interface SignDef { id: number; x: number; z: number; nx: number; nz: number; question: string; choices: Choice[]; answer: string }
export interface ChestDef { id: number; x: number; z: number; nx: number; nz: number; torch: { x: number; z: number } }
export interface Layout {
  word: string;
  tiles: Uint8Array; // 1 = wall
  start: { x: number; z: number; yaw: number };
  portal: { x: number; z: number; yaw: number };
  chests: ChestDef[];
  signs: SignDef[];
}

// Wrap a world coordinate into the base copy of the endless maze.
export const wrap = (n: number) => ((n % SIZE) + SIZE) % SIZE;
// Shortest signed distance between two coordinates on the wrapping maze.
export const wrapDelta = (d: number) => d - Math.round(d / SIZE) * SIZE;
export const cellCenter = (c: number) => c * 4 + 3;
const yawFor = (dx: number, dz: number) => Math.atan2(-dx, -dz);

function shuffle<T>(arr: T[], r: () => number) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function makeProblem(r: () => number, letter: string) {
  const op = ["+", "-", "×"][Math.floor(r() * 3)];
  let a: number, b: number, v: number;
  if (op === "+") { a = 10 + Math.floor(r() * 40); b = 5 + Math.floor(r() * 40); v = a + b; }
  else if (op === "-") { a = 30 + Math.floor(r() * 60); b = 5 + Math.floor(r() * 25); v = a - b; }
  else { a = 3 + Math.floor(r() * 9); b = 3 + Math.floor(r() * 9); v = a * b; }
  const values = new Set<number>([v]);
  while (values.size < 4) {
    const d = (1 + Math.floor(r() * 9)) * (r() < 0.5 ? -1 : 1);
    if (v + d > 0) values.add(v + d);
  }
  const letters = new Set<string>([letter]);
  while (letters.size < 4) letters.add(String.fromCharCode(65 + Math.floor(r() * 26)));
  const ls = [...letters].slice(1);
  const choices: Choice[] = [...values].map((value, i) => ({ value, letter: i === 0 ? letter : ls[i - 1] }));
  return { question: `${a} ${op} ${b} = ?`, choices: shuffle(choices, r), answer: letter };
}

export function generateLayout(seed: number): Layout {
  const r = rng(seed);
  const tiles = new Uint8Array(TILES * TILES).fill(1);
  const open = (tx: number, tz: number) => (tiles[tz * TILES + tx] = 0);
  const isOpen = (tx: number, tz: number) => tx >= 0 && tz >= 0 && tx < TILES && tz < TILES && tiles[tz * TILES + tx] === 0;
  const visited = new Uint8Array(CELLS * CELLS);
  const stack: [number, number][] = [[0, 0]];
  visited[0] = 1;
  open(1, 1);
  while (stack.length) {
    const [cx, cz] = stack[stack.length - 1];
    const opts = DIRS.filter(([dx, dz]) => {
      const nx = cx + dx, nz = cz + dz;
      return nx >= 0 && nz >= 0 && nx < CELLS && nz < CELLS && !visited[nz * CELLS + nx];
    });
    if (!opts.length) { stack.pop(); continue; }
    const [dx, dz] = opts[Math.floor(r() * opts.length)];
    const nx = cx + dx, nz = cz + dz;
    visited[nz * CELLS + nx] = 1;
    open(2 * cx + 1 + dx, 2 * cz + 1 + dz);
    open(2 * nx + 1, 2 * nz + 1);
    stack.push([nx, nz]);
  }
  // knock out extra walls so the maze loops into open rooms
  for (let k = 0, tries = 0; k < EXTRA_OPENINGS && tries < 500; tries++) {
    const tx = 1 + Math.floor(r() * (TILES - 2)), tz = 1 + Math.floor(r() * (TILES - 2));
    if (isOpen(tx, tz) || (tx + tz) % 2 === 0) continue;
    if ((tx % 2 === 0 && isOpen(tx - 1, tz) && isOpen(tx + 1, tz)) || (tz % 2 === 0 && isOpen(tx, tz - 1) && isOpen(tx, tz + 1))) { open(tx, tz); k++; }
  }
  // Matching doors connect independently generated neighboring rooms.
  const door = CELLS;
  open(0, door); open(TILES - 1, door); open(door, 0); open(door, TILES - 1);
  const openDirs = (cx: number, cz: number) => DIRS.filter(([dx, dz]) => isOpen(2 * cx + 1 + dx, 2 * cz + 1 + dz));
  const wallDirs = (cx: number, cz: number) => DIRS.filter(([dx, dz]) => !isOpen(2 * cx + 1 + dx, 2 * cz + 1 + dz));

  // BFS from start: portal goes in the farthest cell
  const dist = new Int32Array(CELLS * CELLS).fill(-1);
  dist[0] = 0;
  const q: [number, number][] = [[0, 0]];
  let far: [number, number] = [1, 1];
  while (q.length) {
    const next = q.shift();
    if (!next) break;
    const [cx, cz] = next;
    const interior = cx >= 1 && cx <= CELLS - 2 && cz >= 1 && cz <= CELLS - 2;
    if (interior && dist[cz * CELLS + cx] > dist[far[1] * CELLS + far[0]]) far = [cx, cz];
    for (const [dx, dz] of openDirs(cx, cz)) {
      const i = (cz + dz) * CELLS + cx + dx;
      if (dist[i] < 0) { dist[i] = dist[cz * CELLS + cx] + 1; q.push([cx + dx, cz + dz]); }
    }
  }
  // Carve a full 3x3-tile portal room in an interior cell before placing chests/signs.
  for (let z = far[1] * 2; z <= far[1] * 2 + 2; z++)
    for (let x = far[0] * 2; x <= far[0] * 2 + 2; x++) open(x, z);
  const word = WORDS[Math.floor(r() * WORDS.length)];
  const cells: [number, number][] = [];
  for (let z = 0; z < CELLS; z++) for (let x = 0; x < CELLS; x++)
    if (!(x === 0 && z === 0) && !(x === far[0] && z === far[1])) cells.push([x, z]);
  shuffle(cells, r);
  cells.sort((a, b) => wallDirs(b[0], b[1]).length - wallDirs(a[0], a[1]).length); // dead ends first
  const walledCells = cells.filter(([cx, cz]) => wallDirs(cx, cz).length > 0);
  const chests: ChestDef[] = walledCells.slice(0, CHEST_COUNT).map(([cx, cz], id) => {
    const [dx, dz] = wallDirs(cx, cz)[0];
    const x = cellCenter(cx), z = cellCenter(cz);
    return { id, x: x + dx * 0.5, z: z + dz * 0.5, nx: -dx, nz: -dz, torch: { x: x + dx * 0.95, z: z + dz * 0.95 } };
  });
  const signCells = walledCells.slice(CHEST_COUNT);
  shuffle(signCells, r);
  const signs: SignDef[] = signCells.slice(0, SIGN_COUNT).map(([cx, cz], id) => {
    const wd = wallDirs(cx, cz);
    const [dx, dz] = wd[Math.floor(r() * wd.length)];
    const p = makeProblem(r, word[id]);
    return { id, x: cellCenter(cx) + dx * 0.99, z: cellCenter(cz) + dz * 0.99, nx: -dx, nz: -dz, ...p };
  });
  const sd = openDirs(0, 0)[0];
  const pd = openDirs(far[0], far[1])[0];
  return {
    word, tiles, chests, signs,
    start: { x: 3, z: 3, yaw: yawFor(sd[0], sd[1]) },
    portal: { x: cellCenter(far[0]) - pd[0] * 0.6, z: cellCenter(far[1]) - pd[1] * 0.6, yaw: yawFor(-pd[0], -pd[1]) },
  };
}
