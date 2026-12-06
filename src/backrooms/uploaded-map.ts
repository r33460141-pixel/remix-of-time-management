import { MAP_FLOORS, MAP_TRANSFORM, MAP_WALLS } from "./map-data";
import { PLAYER_H, PLAYER_R, type Voxels } from "@/game/sim";

export const mapPoint = (x: number, z: number) => ({ x: x * MAP_TRANSFORM.scale + MAP_TRANSFORM.position[0], z: z * MAP_TRANSFORM.scale + MAP_TRANSFORM.position[2] });
export const MAP_START = mapPoint(-3, 4.5);
export const MAP_LADDER = mapPoint(-67, 13.8);
export const VENT_FLOOR = 3.05;
export const MAP_EXIT = { x: MAP_LADDER.x, z: MAP_LADDER.z + 8 };
export const PARKOUR_BLOCKS = [[61, 0, 17], [59, 0, 17], [59, 1, 17]] as const;
export function inVent(x: number, z: number) {
  return Math.abs(x - MAP_LADDER.x) < 1.1 && z >= MAP_LADDER.z && z <= MAP_EXIT.z + 1;
}

export function onMapFloor(x: number, z: number) {
  return MAP_FLOORS.some(([ax, az, bx, bz, cx, cz]) => {
    const a = (bx - ax) * (z - az) - (bz - az) * (x - ax);
    const b = (cx - bx) * (z - bz) - (cz - bz) * (x - bx);
    const c = (ax - cx) * (z - cz) - (az - cz) * (x - cx);
    return (a >= -1e-5 && b >= -1e-5 && c >= -1e-5) || (a <= 1e-5 && b <= 1e-5 && c <= 1e-5);
  });
}

// Spatial bins keep the supplied thin walls exact without changing Classic physics.
const bins = new Map<string, number[][]>();
for (const box of MAP_WALLS) {
  for (let x = Math.floor(box[0] / 4); x <= Math.floor(box[3] / 4); x++)
    for (let z = Math.floor(box[2] / 4); z <= Math.floor(box[5] / 4); z++) {
      const key = `${x},${z}`, list = bins.get(key) ?? [];
      list.push(box); bins.set(key, list);
    }
}
export function mapCollision(x: number, y: number, z: number) {
  if (!onMapFloor(x, z) || y < -0.0001 || y + PLAYER_H > 5.32) return true;
  for (let bx = Math.floor((x - PLAYER_R) / 4); bx <= Math.floor((x + PLAYER_R) / 4); bx++)
    for (let bz = Math.floor((z - PLAYER_R) / 4); bz <= Math.floor((z + PLAYER_R) / 4); bz++)
      for (const [x0, y0, z0, x1, y1, z1] of bins.get(`${bx},${bz}`) ?? []) {
        if (x + PLAYER_R > x0 && x - PLAYER_R < x1 && z + PLAYER_R > z0 && z - PLAYER_R < z1 && y + PLAYER_H > y0 && y < y1) return true;
      }
  return false;
}

let cachedData: Uint8Array | undefined;
export function configureUploadedMap(v: Voxels) {
  if (cachedData) v.data = cachedData.slice();
  else {
  for (let z = 0; z < MAP_TRANSFORM.size; z++) for (let x = 0; x < MAP_TRANSFORM.size; x++) {
    const floor = onMapFloor(x + .5, z + .5), wall = mapCollision(x + .5, 0, z + .5);
    v.set(x, -1, z, 1); v.set(x, 5, z, 1);
    if (!floor || wall) for (let y = 0; y < 5; y++) v.set(x, y, z, 1);
  }
  cachedData = v.data.slice();
  }
  v.collisionAt = (x, y, z) => {
    if (inVent(x, z) && y > 2.5) return Math.abs(x - MAP_LADDER.x) + PLAYER_R > 1.1 || y < VENT_FLOOR - 1e-4 || y + PLAYER_H > 5.32;
    if (mapCollision(x, y, z)) return true;
    // User-placed blocks and parkour platforms still use the shared block rules.
    for (let bx = Math.floor(x - PLAYER_R); bx <= Math.floor(x + PLAYER_R - 1e-4); bx++)
      for (let by = Math.floor(y); by <= Math.floor(y + PLAYER_H - 1e-4); by++)
        for (let bz = Math.floor(z - PLAYER_R); bz <= Math.floor(z + PLAYER_R - 1e-4); bz++)
          if (v.get(bx, by, bz) === 2) return true;
    return false;
  };
}