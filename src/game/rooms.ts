import { generateLayout, SIZE, type Layout } from "./maze";
import { buildVoxels, Voxels } from "./sim";

export interface Room { cx: number; cz: number; layout: Layout; vox: Voxels }
// Stable coordinate seeds keep visited rooms unchanged, without repeating a template.
export class EndlessRooms extends Voxels {
  rooms = new Map<string, Room>();
  constructor(public seed: number, public register: (room: Room) => void) { super(); }
  room(cx: number, cz: number) {
    const key = `${cx},${cz}`;
    const cached = this.rooms.get(key);
    if (cached) return cached;
    const layout = generateLayout((this.seed ^ Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663)) >>> 0);
    const room = { cx, cz, layout, vox: buildVoxels(layout) };
    this.rooms.set(key, room);
    this.register(room);
    return room;
  }
  override get(x: number, y: number, z: number): number {
    const cx = Math.floor(x / SIZE), cz = Math.floor(z / SIZE);
    return this.room(cx, cz).vox.get(x - cx * SIZE, y, z - cz * SIZE);
  }
  override set(x: number, y: number, z: number, value: number) {
    const cx = Math.floor(x / SIZE), cz = Math.floor(z / SIZE);
    this.room(cx, cz).vox.set(x - cx * SIZE, y, z - cz * SIZE, value);
  }
  override empty(x: number, y: number, z: number) { return this.inside(x, y, z) && this.get(x, y, z) === 0; }
}