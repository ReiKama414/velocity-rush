import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './texgen';

/* A small kit of procedurally modelled towers: podium + setback shafts, glass curtain wall with real window grid,
   roof plant, antenna and neon crown. Walls use a world-aligned window atlas so every storey lines up. */

const CELL_W = 4, CELL_H = 3.6, GRID = 8;
const TILE_W = CELL_W * GRID, TILE_H = CELL_H * GRID;

export function windowMaps(night: boolean, seed: number) {
  const S = 512, cell = S / GRID;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return [c, c.getContext('2d')!] as const; };
  const [bc, b] = mk(), [ec, e] = mk();
  const r = rng(seed);
  b.fillStyle = night ? '#0b0d1c' : '#8f9ab0'; b.fillRect(0, 0, S, S);
  e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
  const warm = ['#ffd58a', '#ffbe6a', '#fff0c8', '#ffe2a8'], cool = ['#8fe8ff', '#b8c8ff', '#d8f4ff'], neon = ['#ff6ad0', '#6af4ff', '#b48cff'];
  for (let y = 0; y < GRID; y++) {
    const rowP = night ? [0.12, 0.35, 0.6, 0.85][Math.floor(r() * 4)] : 0;
    const tone = r() < 0.7 ? warm : r() < 0.7 ? cool : neon;
    for (let x = 0; x < GRID; x++) {
      const px = x * cell, py = y * cell, g = 5;
      // glass: vertical gradient so each pane reflects sky
      const gr = b.createLinearGradient(0, py, 0, py + cell);
      if (night) { gr.addColorStop(0, '#1b2140'); gr.addColorStop(1, '#0a0c1a'); } else { gr.addColorStop(0, '#c4e0fa'); gr.addColorStop(0.55, '#8db4e0'); gr.addColorStop(1, '#6a90c0'); }
      b.fillStyle = gr; b.fillRect(px + g, py + g, cell - g * 2, cell - g * 2 - 4);
      // frame highlight
      b.fillStyle = night ? 'rgba(120,140,200,0.18)' : 'rgba(255,255,255,0.35)'; b.fillRect(px + g, py + g, cell - g * 2, 2);
      // mullion
      b.fillStyle = 'rgba(0,0,0,0.35)'; b.fillRect(px + cell / 2 - 1, py + g, 2, cell - g * 2 - 4);
      if (night && r() < rowP) {
        const col = tone[Math.floor(r() * tone.length)];
        const gl = e.createLinearGradient(0, py, 0, py + cell);
        gl.addColorStop(0, col); gl.addColorStop(1, 'rgba(255,200,120,0.55)');
        e.fillStyle = gl; e.fillRect(px + g, py + g, cell - g * 2, cell - g * 2 - 4);
        if (r() < 0.45) { e.fillStyle = 'rgba(0,0,0,0.45)'; for (let k = 0; k < 4; k++) e.fillRect(px + g, py + g + 6 + k * 12, cell - g * 2, 3); } // blinds
        e.fillStyle = 'rgba(0,0,0,0.6)'; e.fillRect(px + cell / 2 - 1, py + g, 2, cell - g * 2 - 4);
      }
    }
    // spandrel band at every storey
    b.fillStyle = night ? '#141830' : '#e4e9f2'; b.fillRect(0, y * cell + cell - 5, S, 5);
  }
  const mkT = (c: HTMLCanvasElement, srgb: boolean) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: mkT(bc, true), emissive: mkT(ec, true) };
}

export interface Tower { wall: THREE.BufferGeometry; roof: THREE.BufferGeometry; neon: THREE.BufferGeometry; }

function paint(g: THREE.BufferGeometry, c: THREE.Color) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
function plain(g: THREE.BufferGeometry, col: string, x = 0, y = 0, z = 0) {
  const o = g.index ? g.toNonIndexed() : g.clone();
  o.translate(x, y, z); o.deleteAttribute('uv');
  return paint(o, new THREE.Color(col));
}
function wallBox(w: number, h: number, d: number, x: number, y0: number, z: number) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.translate(x, y0 + h / 2, z);
  const p = g.attributes.position, nrm = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i));
    if (ny > 0.5) { uv.setXY(i, 0.5, 0.01); continue; }
    const u = (nx > 0.5 ? p.getZ(i) : p.getX(i)) / TILE_W, v = p.getY(i) / TILE_H;
    uv.setXY(i, u, v);
  }
  return g;
}

export function makeTower(r: () => number, w: number, d: number, h: number, accent: string, night: boolean, detail = true): Tower {
  const walls: THREE.BufferGeometry[] = [], roofs: THREE.BufferGeometry[] = [], neons: THREE.BufferGeometry[] = [];
  const style = r();
  const tiers: { w: number; d: number; y0: number; h: number; ox: number; oz: number }[] = [];
  if (style < 0.3) tiers.push({ w, d, y0: 0, h, ox: 0, oz: 0 });
  else if (style < 0.75) {
    tiers.push({ w, d, y0: 0, h: h * 0.55, ox: 0, oz: 0 });
    tiers.push({ w: w * 0.78, d: d * 0.8, y0: h * 0.55, h: h * 0.28, ox: (r() - 0.5) * w * 0.12, oz: 0 });
    tiers.push({ w: w * 0.5, d: d * 0.55, y0: h * 0.83, h: h * 0.17, ox: 0, oz: (r() - 0.5) * d * 0.1 });
  } else {
    const pod = 12 + r() * 6;
    tiers.push({ w: w * 1.3, d: d * 1.3, y0: 0, h: pod, ox: 0, oz: 0 });
    tiers.push({ w: w * 0.85, d: d * 0.85, y0: pod, h: h - pod, ox: 0, oz: 0 });
  }
  const cdark = night ? '#1c202c' : '#7d8496';
  tiers.forEach((t, i) => {
    walls.push(wallBox(t.w, t.h, t.d, t.ox, t.y0, t.oz));
    const top = t.y0 + t.h;
    roofs.push(plain(new THREE.BoxGeometry(t.w + 0.7, 0.7, t.d + 0.7), cdark, t.ox, top + 0.35, t.oz));
    // corner pilasters
    if (detail) for (const sx of [-1, 1]) for (const sz of [-1, 1]) roofs.push(plain(new THREE.BoxGeometry(0.9, t.h, 0.9), (night ? '#2a2f3e' : '#a9b0c2'), t.ox + sx * (t.w / 2 + 0.1), t.y0 + t.h / 2, t.oz + sz * (t.d / 2 + 0.1)));
    // neon crown ring on every tier top
    neons.push(paint(new THREE.BoxGeometry(t.w + 0.9, 0.35, 0.3).translate(t.ox, top + 0.9, t.oz + t.d / 2 + 0.2), new THREE.Color(accent)));
    if (detail) {
      neons.push(paint(new THREE.BoxGeometry(t.w + 0.9, 0.35, 0.3).translate(t.ox, top + 0.9, t.oz - t.d / 2 - 0.2), new THREE.Color(accent)));
      neons.push(paint(new THREE.BoxGeometry(0.3, 0.35, t.d + 0.9).translate(t.ox + t.w / 2 + 0.2, top + 0.9, t.oz), new THREE.Color(accent)));
      neons.push(paint(new THREE.BoxGeometry(0.3, 0.35, t.d + 0.9).translate(t.ox - t.w / 2 - 0.2, top + 0.9, t.oz), new THREE.Color(accent)));
    }
    if (i === tiers.length - 1) {
      // rooftop plant
      for (let k = 0; k < (detail ? 3 : 1); k++) roofs.push(plain(new THREE.BoxGeometry(1.8 + r() * 2.4, 1.2 + r() * 1.4, 1.8 + r() * 2.4), '#343a4c', t.ox + (r() - 0.5) * t.w * 0.6, top + 1.3, t.oz + (r() - 0.5) * t.d * 0.6));
      if (r() < 0.8) {
        const ah = 8 + r() * 18;
        roofs.push(plain(new THREE.CylinderGeometry(0.18, 0.3, ah, 5), '#8a90a2', t.ox, top + ah / 2, t.oz));
        neons.push(paint(new THREE.SphereGeometry(0.55, 6, 4).translate(t.ox, top + ah, t.oz), new THREE.Color('#ff3030')));
      }
    }
  });
  // podium shopfront neon band (low storey)
  const t0 = tiers[0];
  const bandH = Math.min(5, t0.h * 0.35);
  neons.push(paint(new THREE.BoxGeometry(t0.w + 0.2, 0.5, 0.2).translate(t0.ox, bandH, t0.oz + t0.d / 2 + 0.15), new THREE.Color(night ? '#ff9a3a' : '#ffffff')));
  if (night && r() < 0.7) for (const sx of [-1, 1]) neons.push(paint(new THREE.BoxGeometry(0.35, t0.h * 0.9, 0.35).translate(t0.ox + sx * (t0.w / 2 + 0.25), t0.h * 0.5, t0.oz + t0.d / 2 + 0.25), new THREE.Color(accent)));
  const m = (a: THREE.BufferGeometry[]) => { const o = mergeGeometries(a, false)!; return o; };
  return { wall: m(walls), roof: m(roofs), neon: m(neons) };
}

export class CityKit {
  towers: Tower[] = [];
  wallMat: THREE.MeshStandardMaterial; roofMat: THREE.MeshStandardMaterial; neonMat: THREE.MeshBasicMaterial;
  constructor(public night: boolean, seed: number, hMin: number, hMax: number, count = 12, palette = ['#ff2fa8', '#2ff0ff', '#b48cff', '#ffb347'], detail = true, style: KitStyle = 'city') {
    const r = rng(seed);
    const maps = windowMaps(night, seed);
    this.wallMat = new THREE.MeshStandardMaterial({ map: maps.map, emissiveMap: maps.emissive, emissive: new THREE.Color('#ffffff'), emissiveIntensity: night ? 0.7 : 0, roughness: 0.28, metalness: 0.55, envMapIntensity: night ? 0.7 : 1.0 });
    this.roofMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
    this.neonMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    for (let i = 0; i < count; i++) {
      if (style === 'coast') { this.towers.push(makeCoastal(r)); continue; }
      if (style === 'alpine') { this.towers.push(makeChalet(r)); continue; }
      if (style === 'forge') { this.towers.push(makeForge(r)); continue; }
      const h = hMin + ((i + r() * 0.8) / count) * (hMax - hMin);
      const w = 16 + r() * 16, d = 16 + r() * 16;
      this.towers.push(makeTower(r, w, d, h, night ? palette[Math.floor(r() * palette.length)] : '#ffffff', night, detail));
    }
  }
  /** place towers; `tint` multiplies the glass colour per instance */
  spawn(parent: THREE.Object3D, items: { x: number; y: number; z: number; ry: number; tint: THREE.Color; kind?: number }[], chunkOf?: (i: number) => number, chunks = 1) {
    const byKind: Record<number, typeof items> = {};
    items.forEach((it, i) => { const k = (it.kind ?? i) % this.towers.length; (byKind[k] ||= []).push(it); });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
    void chunkOf; void chunks;
    for (const [k, list] of Object.entries(byKind)) {
      const t = this.towers[+k];
      const wall = new THREE.InstancedMesh(t.wall, this.wallMat, list.length);
      const roof = new THREE.InstancedMesh(t.roof, this.roofMat, list.length);
      const neon = new THREE.InstancedMesh(t.neon, this.neonMat, list.length);
      const real = [t.wall, t.roof, t.neon].map((g) => g.attributes.position.count > 12);
      list.forEach((it, j) => {
        e.set(0, it.ry, 0); q.setFromEuler(e); v.set(it.x, it.y, it.z); m4.compose(v, q, s);
        wall.setMatrixAt(j, m4); roof.setMatrixAt(j, m4); neon.setMatrixAt(j, m4);
        wall.setColorAt(j, it.tint);
      });
      [wall, roof, neon].forEach((im, q) => { if (!real[q]) return; im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; parent.add(im); });
    }
  }
}

/* ================= themed structure styles: seaside town, alpine chalets, volcanic forge ================= */
export type KitStyle = 'city' | 'coast' | 'alpine' | 'forge';

function tiny(): THREE.BufferGeometry { return paint(new THREE.BoxGeometry(0.01, 0.01, 0.01).translate(0, -60, 0), new THREE.Color('#000000')); }
function gable(w: number, d: number, h: number, over: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 - over, 0); s.lineTo(w / 2 + over, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d + over * 2, bevelEnabled: false });
  g.translate(0, 0, -(d + over * 2) / 2);
  return g;
}
const bx = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** dark glazing panes on all four faces of a box-shaped body */
function panes(out: THREE.BufferGeometry[], w: number, h: number, d: number, floors: number, color: string, shutter?: string) {
  const fh = h / floors;
  for (let f = 0; f < floors; f++) {
    const y = f * fh + fh * 0.58;
    for (const [fx, fz, face] of [[0, 1, w], [0, -1, w], [1, 0, d], [-1, 0, d]] as [number, number, number][]) {
      const n = Math.max(1, Math.floor(face / 3.6));
      for (let k = 0; k < n; k++) {
        const u = ((k + 0.5) / n - 0.5) * face;
        const px = fx ? fx * (w / 2 + 0.04) : u, pz = fz ? fz * (d / 2 + 0.04) : u;
        const ry = fx ? Math.PI / 2 : 0;
        out.push(plain(bx(1.3, fh * 0.45, 0.1).rotateY(ry), color, px, y, pz));
        if (shutter) for (const s of [-1, 1]) out.push(plain(bx(0.35, fh * 0.5, 0.1).rotateY(ry), shutter, px + (fx ? 0 : s * 0.95), y, pz + (fx ? s * 0.95 : 0)));
      }
    }
  }
}

export function makeCoastal(r: () => number): Tower {
  const walls: THREE.BufferGeometry[] = [], roofs: THREE.BufferGeometry[] = [], neons: THREE.BufferGeometry[] = [];
  const hotel = r() < 0.22;
  const plaster = ['#fff4e0', '#ffe2c0', '#ffd0c0', '#e0f0ff', '#f0f4d8', '#ffffff'];
  if (hotel) {
    const w = 18 + r() * 8, d = 14 + r() * 6, floors = 7 + Math.floor(r() * 5), h = floors * 3.4;
    walls.push(wallBox(w, h, d, 0, 0, 0));
    walls.push(wallBox(w * 0.55, 3.6, d * 0.6, 0, h + 0.8, 0));
    roofs.push(plain(bx(w + 0.8, 0.8, d + 0.8), '#e8ecf2', 0, h + 0.4, 0));
    roofs.push(plain(bx(w * 0.55 + 0.6, 0.6, d * 0.6 + 0.6), '#e8ecf2', 0, h + 4.7, 0));
    for (let k = 0; k < floors; k++) roofs.push(plain(bx(w + 0.5, 0.18, 1.8), '#f4f6fa', 0, k * 3.4 + 0.1, d / 2 + 0.7)); // balconies
    for (let k = 0; k < floors; k += 2) roofs.push(plain(bx(w + 0.5, 0.18, 1.8), '#f4f6fa', 0, k * 3.4 + 0.1, -d / 2 - 0.7));
    neons.push(paint(bx(w * 0.7, 1.3, 0.3).translate(0, h + 2.6, d * 0.3 + 0.2), new THREE.Color('#ff7a3a')));
    roofs.push(plain(new THREE.CylinderGeometry(0.15, 0.2, 9, 5), '#9aa0b0', w * 0.15, h + 9, 0));
  } else {
    const w = 9 + r() * 7, d = 8 + r() * 6, floors = 2 + Math.floor(r() * 3), h = floors * 3.3;
    const col = plaster[Math.floor(r() * plaster.length)];
    roofs.push(plain(bx(w, h, d), col, 0, h / 2, 0));
    panes(roofs, w, h, d, floors, '#35567e', '#4aa0a8');
    if (r() < 0.8) roofs.push(plain(gable(w, d, 3 + r() * 1.5, 0.9), '#c9573a', 0, h, 0));
    else { roofs.push(plain(bx(w + 0.8, 0.5, d + 0.8), '#d8d2c6', 0, h + 0.25, 0)); roofs.push(plain(bx(2.6, 2.2, 2.6), col, w * 0.25, h + 1.6, 0)); }
    roofs.push(plain(bx(1.1, 2.6, 1.1), '#8a7a6a', w * 0.3, h + 2.4, d * 0.15));
    // striped awning on the ground floor
    const stripes = Math.max(3, Math.floor(w / 1.6));
    for (let k = 0; k < stripes; k++) roofs.push(plain(bx(w / stripes, 0.12, 1.5).rotateX(0.3), k % 2 ? '#ffffff' : (r() < 0.5 ? '#e0384a' : '#2a7be0'), ((k + 0.5) / stripes - 0.5) * w, 2.5, d / 2 + 0.7));
    roofs.push(plain(bx(1.2, 2.2, 0.15), '#6a4a32', 0, 1.1, d / 2 + 0.05));
  }
  return { wall: walls.length ? mergeGeometries(walls, false)! : tiny(), roof: mergeGeometries(roofs, false)!, neon: neons.length ? mergeGeometries(neons, false)! : tiny() };
}

export function makeChalet(r: () => number): Tower {
  const roofs: THREE.BufferGeometry[] = [], neons: THREE.BufferGeometry[] = [];
  const lodge = r() < 0.25;
  const w = lodge ? 18 + r() * 6 : 8 + r() * 5, d = lodge ? 10 + r() * 3 : 7 + r() * 3, h = 4.6 + r() * 1.4;
  const wood = ['#8a5a3a', '#9a6a44', '#7a4e32', '#a87850'][Math.floor(r() * 4)];
  roofs.push(plain(bx(w, h, d), wood, 0, h / 2, 0));
  roofs.push(plain(bx(w + 0.4, 0.5, d + 0.4), '#5a3d2a', 0, 0.25, 0)); // stone base course
  const rh = 3.6 + r() * 1.6;
  roofs.push(plain(gable(w, d, rh, 1.2), '#4a3426', 0, h, 0));
  roofs.push(plain(gable(w * 0.98, d, rh * 0.92, 1.0).scale(1, 1, 1.0), '#f3f7ff', 0, h + 0.3, 0)); // snow
  roofs.push(plain(bx(1.1, 3, 1.1), '#7a7068', w * 0.28, h + rh * 0.55, 0));
  roofs.push(plain(bx(1.4, 0.3, 1.4), '#f3f7ff', w * 0.28, h + rh * 0.55 + 1.6, 0));
  roofs.push(plain(bx(w * 0.55, 0.22, 1.8), '#6a4a32', 0, 2.6, d / 2 + 0.9)); // deck
  for (const s of [-1, 1]) roofs.push(plain(bx(0.2, 2.6, 0.2), '#6a4a32', s * w * 0.27, 1.3, d / 2 + 1.7));
  roofs.push(plain(bx(1.2, 2.2, 0.15), '#3a2a20', 0, 1.1, d / 2 + 0.06));
  const wc = lodge ? 5 : 2;
  for (let k = 0; k < wc; k++) {
    const x = ((k + 0.5) / wc - 0.5) * w * 0.8;
    for (const z of [d / 2 + 0.06, -d / 2 - 0.06]) neons.push(paint(bx(1.2, 1.3, 0.1).translate(x, h * 0.55, z), new THREE.Color('#ffcf7a')));
    roofs.push(plain(bx(1.5, 0.15, 0.2), '#4a3426', x, h * 0.55 - 0.75, d / 2 + 0.12));
  }
  if (lodge) { roofs.push(plain(bx(w * 0.4, h * 0.8, d * 0.9), wood, -w * 0.3, h * 0.4, -d * 0.7)); roofs.push(plain(gable(w * 0.4, d * 0.9, rh * 0.8, 1.0), '#4a3426', -w * 0.3, h * 0.8, -d * 0.7)); }
  return { wall: tiny(), roof: mergeGeometries(roofs, false)!, neon: mergeGeometries(neons, false)! };
}

export function makeForge(r: () => number): Tower {
  const roofs: THREE.BufferGeometry[] = [], neons: THREE.BufferGeometry[] = [];
  const w = 14 + r() * 12, d = 12 + r() * 10, h = 12 + r() * 14;
  roofs.push(plain(bx(w, h, d), '#2c2428', 0, h / 2, 0));
  roofs.push(plain(bx(w + 1, 1, d + 1), '#4a3a3a', 0, h + 0.5, 0));
  for (let k = 0; k < 4; k++) roofs.push(plain(bx(0.8, h, 0.8), '#3c2f32', ((k % 2) - 0.5) * (w + 0.4), h / 2, (Math.floor(k / 2) - 0.5) * (d + 0.4)));
  // buttresses and a gantry crane
  roofs.push(plain(bx(w * 0.9, 0.6, 1.2), '#443838', 0, h * 0.62, d / 2 + 0.8));
  const stacks = 1 + Math.floor(r() * 3);
  for (let k = 0; k < stacks; k++) {
    const rad = 1.5 + r() * 1.5, sh = h + 18 + r() * 40, x = (k - (stacks - 1) / 2) * (rad * 3.2 + 2), z = -d * 0.15;
    roofs.push(plain(new THREE.CylinderGeometry(rad * 0.78, rad, sh, 8), '#3a3032', x, sh / 2, z));
    roofs.push(plain(new THREE.CylinderGeometry(rad * 0.9, rad * 0.9, 0.7, 8), '#241c1e', x, sh - 0.3, z));
    neons.push(paint(new THREE.CylinderGeometry(rad * 0.68, rad * 0.68, 0.5, 8).translate(x, sh + 0.05, z), new THREE.Color('#ff6a1a')));
    neons.push(paint(new THREE.ConeGeometry(rad * 0.6, 5 + r() * 4, 7).translate(x, sh + 3, z), new THREE.Color('#ff9a3a')));
    roofs.push(plain(new THREE.CylinderGeometry(0.35, 0.35, d * 0.6, 6).rotateX(Math.PI / 2), '#5a4a48', x, h * 0.78, z + d * 0.3));
  }
  // glowing furnace mouths and vents
  const rows = 2, cols = 3 + Math.floor(r() * 2);
  for (let y = 0; y < rows; y++) for (let c = 0; c < cols; c++) {
    const x = ((c + 0.5) / cols - 0.5) * w * 0.85;
    neons.push(paint(bx(w / cols * 0.5, 1.7, 0.25).translate(x, h * (0.28 + y * 0.28), d / 2 + 0.12), new THREE.Color(y ? '#ff8a2a' : '#ffb04a')));
    neons.push(paint(bx(w / cols * 0.5, 1.7, 0.25).translate(x, h * (0.28 + y * 0.28), -d / 2 - 0.12), new THREE.Color('#ff7a2a')));
  }
  neons.push(paint(bx(w * 0.9, 0.35, 0.3).translate(0, h + 1.1, d / 2 + 0.2), new THREE.Color('#ff4a14')));
  return { wall: tiny(), roof: mergeGeometries(roofs, false)!, neon: mergeGeometries(neons, false)! };
}
