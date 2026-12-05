import * as THREE from "three";
import { rng } from "./maze";

function finish(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  // Crisp up close, mipmapped far away so distant blocks don't shimmer when turning.
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const g = (v: number) => `rgb(${v},${v},${v})`;

// Grayscale stone faces with a full dark outline; tinted per block via instance colour.
export function makeBlockTextures(n: number) {
  return Array.from({ length: n }, (_, i) => {
    const c = document.createElement("canvas"); c.width = c.height = 32;
    const x = c.getContext("2d"); if (!x) throw new Error("Canvas unavailable"); const r = rng(i * 977 + 13);
    x.fillStyle = g(205 + Math.floor(r() * 20)); x.fillRect(0, 0, 32, 32);
    for (let k = 0; k < 6 + i; k++) {
      x.fillStyle = g(150 + Math.floor(r() * 100));
      x.fillRect(2 + Math.floor(r() * 24), 2 + Math.floor(r() * 26), 3 + Math.floor(r() * 8), 2 + Math.floor(r() * 3));
    }
    const img = x.getImageData(0, 0, 32, 32);
    for (let p = 0; p < img.data.length; p += 4) { const d = (r() - 0.5) * 12; img.data[p] += d; img.data[p + 1] += d; img.data[p + 2] += d; }
    x.putImageData(img, 0, 0);
    x.fillStyle = g(30); x.fillRect(0, 0, 32, 1); x.fillRect(0, 31, 32, 1); x.fillRect(0, 0, 1, 32); x.fillRect(31, 0, 1, 32);
    return finish(c);
  });
}

// The user's brick tile: dark mortar, one wide brick on top, two below, each bevelled (light top-left, dark bottom-right).
export function makeWallTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 16;
  const x = c.getContext("2d"); if (!x) throw new Error("Canvas unavailable");
  x.fillStyle = g(69); x.fillRect(0, 0, 16, 16);
  const brick = (bx: number, by: number, w: number, h: number) => {
    x.fillStyle = g(118); x.fillRect(bx, by, w, h);
    x.fillStyle = g(135); x.fillRect(bx + 1, by + 1, w - 2, h - 2);
    x.fillStyle = g(180); x.fillRect(bx, by, w, 1); x.fillRect(bx, by, 1, h);
  };
  brick(1, 1, 14, 5); brick(1, 7, 6, 8); brick(8, 7, 7, 8);
  return finish(c);
}

// Starry void for the End-style portal; scrolled each frame.
export function makeVoidTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d"); if (!x) throw new Error("Canvas unavailable"); const r = rng(99);
  x.fillStyle = "#030411"; x.fillRect(0, 0, 128, 128);
  const cols = ["#101a30", "#163537", "#243458", "#367077", "#758080"];
  for (let k = 0; k < 3000; k++) { x.fillStyle = cols[Math.floor(r() * cols.length)]; x.globalAlpha = 0.15 + r() * 0.55; x.fillRect(Math.floor(r() * 128), Math.floor(r() * 128), 1, 1); }
  const t = finish(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function makeWoodTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 16;
  const x = c.getContext("2d"); if (!x) throw new Error("Canvas unavailable"); const r = rng(7);
  x.fillStyle = "#a8702a"; x.fillRect(0, 0, 16, 16);
  for (let y = 0; y < 16; y += 4) { x.fillStyle = "#7a4e1c"; x.fillRect(0, y, 16, 1); }
  for (let k = 0; k < 14; k++) { x.fillStyle = r() < 0.5 ? "#c08436" : "#8d5b22"; x.fillRect(Math.floor(r() * 15), Math.floor(r() * 16), 2, 1); }
  x.fillStyle = "#3d260e"; x.fillRect(0, 0, 16, 1); x.fillRect(0, 15, 16, 1); x.fillRect(0, 0, 1, 16); x.fillRect(15, 0, 1, 16);
  return finish(c);
}

export function makeSignTexture(question: string, choices: { letter: string; value: number }[], n: number) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 192;
  const x = c.getContext("2d"); if (!x) throw new Error("Canvas unavailable");
  x.fillStyle = "#141516"; x.fillRect(0, 0, 256, 192);
  x.strokeStyle = "#3a3c3e"; x.lineWidth = 8; x.strokeRect(4, 4, 248, 184);
  x.fillStyle = "#6b6e70"; x.font = "16px monospace"; x.fillText(`#${n}`, 14, 26);
  x.fillStyle = "#e8e2d4"; x.font = "bold 34px monospace"; x.textAlign = "center"; x.fillText(question, 128, 58);
  x.textAlign = "left"; x.font = "bold 26px monospace";
  choices.forEach((ch, i) => {
    const bx = 14 + (i % 2) * 118, by = 78 + Math.floor(i / 2) * 52;
    x.fillStyle = "#24262a"; x.fillRect(bx, by, 110, 44);
    x.fillStyle = "#ffb347"; x.fillText(ch.letter, bx + 10, by + 31);
    x.fillStyle = "#e8e2d4"; x.fillText(String(ch.value), bx + 44, by + 31);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}


export function makePortalTexture(top: boolean) {
  const c = document.createElement("canvas"); c.width = c.height = 32;
  const x = c.getContext("2d"); if (!x) throw new Error("Canvas unavailable");
  const r = rng(top ? 32 : 14);
  x.fillStyle = "#163b3a"; x.fillRect(0, 0, 32, 32);
  for (let i = 0; i < 90; i++) { x.fillStyle = r() < 0.5 ? "#39715a" : "#092c30"; x.fillRect(Math.floor(r()*16)*2, Math.floor(r()*16)*2, 2, 2); }
  if (top) {
    x.fillStyle = "#b8ba79"; x.fillRect(4,4,24,24);
    x.fillStyle = "#f1ecaa"; x.fillRect(6,6,20,20);
    x.fillStyle = "#082727"; x.fillRect(9,9,14,14);
    x.fillStyle = "#607557"; x.fillRect(10,10,12,12);
    x.fillStyle = "#122c28"; x.fillRect(12,12,8,8);
  } else {
    x.fillStyle = "#b8ba79"; x.fillRect(3, 8, 26, 3); x.fillRect(6, 20, 20, 2);
  }
  return finish(c);
}
export function makeEyeTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 16;
  const x = c.getContext("2d"); if (!x) throw new Error("Canvas unavailable");
  x.fillStyle = "#0e3033"; x.fillRect(2,2,12,12);
  x.fillStyle = "#75b2a1"; x.fillRect(3,4,10,8); x.fillRect(5,2,6,12);
  x.fillStyle = "#b3e0c8"; x.fillRect(4,4,4,2);
  x.fillStyle = "#679743"; x.fillRect(6,5,5,7);
  x.fillStyle = "#132919"; x.fillRect(7,6,3,5);
  return finish(c);
}

// 10-stage Minecraft-style pixel crack overlays for block breaking.
export function makeBreakTextures(stages = 10) {
  const branches = [
    [[8, 8], [7, 7], [6, 6], [5, 5], [4, 4], [3, 3], [2, 2], [1, 1]],
    [[8, 8], [9, 7], [10, 6], [11, 5], [12, 4], [13, 3], [14, 2], [15, 1]],
    [[8, 8], [7, 9], [6, 10], [5, 11], [4, 12], [3, 13], [2, 14], [1, 15]],
    [[8, 8], [9, 9], [10, 10], [11, 11], [12, 12], [13, 13], [14, 14], [15, 15]],
    [[8, 8], [8, 6], [7, 4], [8, 2], [7, 0]],
    [[8, 8], [8, 10], [9, 12], [8, 14], [9, 15]],
    [[8, 8], [6, 8], [4, 7], [2, 8], [0, 7]],
    [[8, 8], [10, 8], [12, 9], [14, 8], [15, 9]],
    [[5, 5], [5, 7], [4, 9], [3, 10]],
    [[11, 5], [12, 7], [11, 9], [13, 11]],
    [[5, 11], [7, 12], [9, 11], [11, 13]],
    [[11, 11], [9, 13], [7, 14], [5, 13]],
  ];
  return Array.from({ length: stages }, (_, stage) => {
    const c = document.createElement("canvas"); c.width = c.height = 16;
    const x = c.getContext("2d"); if (!x) throw new Error("Canvas unavailable");
    const progress = (stage + 1) / stages;
    const activeBranches = Math.min(branches.length, 2 + Math.floor(progress * branches.length));
    for (let b = 0; b < activeBranches; b++) {
      const pts = branches[b];
      const count = Math.max(1, Math.ceil(pts.length * progress));
      for (let i = 0; i < count; i++) {
        const [px, py] = pts[i];
        x.fillStyle = "rgba(12, 10, 8, 0.85)";
        x.fillRect(px, py, 1, 1);
        if (stage >= 4 && i < count - 1) {
          x.fillStyle = "rgba(12, 10, 8, 0.45)";
          x.fillRect(Math.min(15, px + 1), py, 1, 1);
        }
        if (stage >= 7) {
          x.fillStyle = "rgba(0, 0, 0, 0.55)";
          x.fillRect(px, Math.min(15, py + 1), 1, 1);
        }
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}
