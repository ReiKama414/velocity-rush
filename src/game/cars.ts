import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface CarSpec {
  id: string;
  name: string;
  cls: string;
  blurb: string;
  color: string;
  accent: string;
  topSpeed: number; // m/s
  accel: number; // 0-1 rating helper
  grip: number; // 0-1
  nitro: number; // 0-1
  mass: number;
}

export const CARS: CarSpec[] = [
  { id: 'apex', name: 'APEX GT', cls: 'Balanced', blurb: 'Forgiving all-rounder with a planted rear end.', color: '#e8352f', accent: '#f6f6f6', topSpeed: 74, accel: 0.7, grip: 0.72, nitro: 0.6, mass: 1 },
  { id: 'vortex', name: 'VORTEX F1', cls: 'Open wheel', blurb: 'Razor-sharp turn-in. Punishes sloppy lines.', color: '#2a7bf0', accent: '#ffd23a', topSpeed: 79, accel: 0.8, grip: 0.9, nitro: 0.5, mass: 0.8 },
  { id: 'brute', name: 'BRUTE 4x4', cls: 'Heavy', blurb: 'Wins every shoving match. Slides wide in corners.', color: '#f0b21f', accent: '#25272e', topSpeed: 68, accel: 0.62, grip: 0.55, nitro: 0.85, mass: 1.5 },
  { id: 'rally', name: 'RALLY RS', cls: 'Drifter', blurb: 'Loose, playful, and the best nitro on the grid.', color: '#17c3b2', accent: '#ff3d8b', topSpeed: 70, accel: 0.78, grip: 0.62, nitro: 0.95, mass: 0.9 },
  { id: 'phantom', name: 'PHANTOM X', cls: 'Top speed', blurb: 'Hypercar wedge. Fast in a straight line, twitchy otherwise.', color: '#7a4dff', accent: '#2ff0ff', topSpeed: 82, accel: 0.55, grip: 0.66, nitro: 0.55, mass: 1.05 },
  { id: 'muscle', name: 'MUSTANG 66', cls: 'Muscle', blurb: 'Brutal low-end torque and a long, loud hood.', color: '#ff7a1a', accent: '#111319', topSpeed: 72, accel: 0.9, grip: 0.5, nitro: 0.7, mass: 1.25 },
];

const shared = {
  glass: new THREE.MeshStandardMaterial({ color: '#101826', metalness: 0.9, roughness: 0.12, envMapIntensity: 1.6 }),
  tire: new THREE.MeshStandardMaterial({ color: '#15161a', roughness: 0.85, flatShading: true }),
  rim: new THREE.MeshStandardMaterial({ color: '#dfe3ee', metalness: 0.35, roughness: 0.4, emissive: '#3a3d48', emissiveIntensity: 0.6, side: THREE.DoubleSide }),
  dark: new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.6, metalness: 0.3 }),
  head: new THREE.MeshBasicMaterial({ color: '#fff6d8' }),
  tail: new THREE.MeshBasicMaterial({ color: '#ff2a2a' }),
};

let _blob: THREE.CanvasTexture | null = null;
function blobTexture() {
  if (_blob) return _blob;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(0,0,0,0.65)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (_blob = new THREE.CanvasTexture(c));
}
let _cone: THREE.CanvasTexture | null = null;
function coneTexture() {
  if (_cone) return _cone;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 128, 0, 0);
  gr.addColorStop(0, 'rgba(255,245,210,0.55)');
  gr.addColorStop(1, 'rgba(255,245,210,0)');
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(26, 128); g.lineTo(38, 128); g.lineTo(62, 0); g.lineTo(2, 0); g.closePath(); g.fill();
  return (_cone = new THREE.CanvasTexture(c));
}
/** race-number plate: rounded rectangle with a team colour band (no round "clock" roundel) */
function numberTexture(n: number, band: string) {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 128;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const draw = () => {
    const g = c.getContext("2d")!;
    g.clearRect(0, 0, 128, 128);
    const rr = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    rr(10, 14, 108, 100, 16); g.fillStyle = "#f4f5f8"; g.fill();
    g.save(); rr(10, 14, 108, 100, 16); g.clip(); g.fillStyle = band; g.fillRect(0, 14, 128, 20); g.restore();
    rr(10, 14, 108, 100, 16); g.strokeStyle = "#10131c"; g.lineWidth = 6; g.stroke();
    g.fillStyle = "#10131c"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "italic 900 " + (n > 9 ? 54 : 62) + "px Orbitron, Arial Black, sans-serif";
    g.fillText(String(n), 64, 74);
    t.needsUpdate = true;
  };
  draw();
  void document.fonts?.ready.then(draw);
  return t;
}

/** replace each polygon corner by a small quadratic arc so silhouettes flow instead of being boxy */
function roundPoly(pts: [number, number][], rad: number, steps = 4) {
  const out: [number, number][] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const r = Math.min(rad, la * 0.45, lb * 0.45);
    const p1: [number, number] = [p[0] + ((a[0] - p[0]) / la) * r, p[1] + ((a[1] - p[1]) / la) * r];
    const p2: [number, number] = [p[0] + ((b[0] - p[0]) / lb) * r, p[1] + ((b[1] - p[1]) / lb) * r];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, u = 1 - t;
      out.push([u * u * p1[0] + 2 * u * t * p[0] + t * t * p2[0], u * u * p1[1] + 2 * u * t * p[1] + t * t * p2[1]]);
    }
  }
  return out;
}

/* ---------- team logos and flank livery (procedural canvas decals) ---------- */
const BRAND: Record<string, { word: string; sub: string }> = {
  apex: { word: 'APEX', sub: 'MOTORSPORT' },
  vortex: { word: 'VORTEX', sub: 'RACING' },
  brute: { word: 'BRUTE', sub: 'OFF-ROAD' },
  rally: { word: 'RS', sub: 'RALLY TEAM' },
  phantom: { word: 'PHANTOM', sub: 'HYPERCARS' },
  muscle: { word: 'MUSTANG', sub: 'SINCE 1966' },
};
function drawEmblem(g: CanvasRenderingContext2D, id: string, cx: number, cy: number, s: number, c1: string, c2: string) {
  g.save(); g.translate(cx, cy); g.scale(s, s);
  g.fillStyle = c1; g.strokeStyle = c2; g.lineWidth = 7; g.lineJoin = 'round';
  g.beginPath();
  switch (id) {
    case 'apex': g.moveTo(-34, 30); g.lineTo(0, -34); g.lineTo(34, 30); g.lineTo(16, 30); g.lineTo(0, -2); g.lineTo(-16, 30); g.closePath(); g.fill(); g.fillStyle = c2; g.fillRect(-12, 14, 24, 8); break;
    case 'vortex': g.arc(0, 0, 32, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(-20, -18); g.lineTo(0, 20); g.lineTo(20, -18); g.lineWidth = 9; g.strokeStyle = c1; g.stroke(); break;
    case 'brute': g.moveTo(-34, -22); g.quadraticCurveTo(-30, 4, -14, 6); g.lineTo(-14, 30); g.lineTo(14, 30); g.lineTo(14, 6); g.quadraticCurveTo(30, 4, 34, -22); g.quadraticCurveTo(20, -10, 0, -10); g.quadraticCurveTo(-20, -10, -34, -22); g.closePath(); g.fill(); g.stroke(); break;
    case 'rally': g.moveTo(0, -36); g.lineTo(34, 0); g.lineTo(0, 36); g.lineTo(-34, 0); g.closePath(); g.fill(); g.fillStyle = c2; g.beginPath(); g.moveTo(-22, 6); g.lineTo(22, -10); g.lineTo(22, 0); g.lineTo(-22, 16); g.closePath(); g.fill(); break;
    case 'phantom': g.arc(0, 0, 34, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(-22, -22); g.lineTo(22, 22); g.moveTo(22, -22); g.lineTo(-22, 22); g.lineWidth = 10; g.strokeStyle = c1; g.stroke(); break;
    default: { for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 16 : 36; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); break; }
  }
  g.restore();
}
function logoTexture(spec: CarSpec) {
  const c = document.createElement('canvas');
  c.width = 384; c.height = 128;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const draw = () => {
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, 384, 128);
    g.fillStyle = 'rgba(12,14,24,0.92)';
    g.beginPath(); g.moveTo(14, 4); g.lineTo(380, 4); g.lineTo(370, 124); g.lineTo(4, 124); g.closePath(); g.fill();
    g.strokeStyle = spec.color; g.lineWidth = 6; g.stroke();
    drawEmblem(g, spec.id, 72, 64, 0.95, spec.color, spec.accent);
    const b = BRAND[spec.id];
    g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    let fs = 62;
    g.font = `italic 900 ${fs}px Orbitron, Arial Black, sans-serif`;
    while (g.measureText(b.word).width > 236 && fs > 20) { fs -= 2; g.font = `italic 900 ${fs}px Orbitron, Arial Black, sans-serif`; }
    g.fillText(b.word, 128, 74);
    g.fillStyle = spec.accent; g.font = '700 22px Rajdhani, Arial, sans-serif';
    g.fillText(b.sub, 130, 104);
    t.needsUpdate = true;
  };
  draw();
  void document.fonts?.ready.then(draw);
  return t;
}
function flankTexture(spec: CarSpec) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 64;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 512, 64);
  const a = spec.accent, b = spec.color;
  switch (spec.id) {
    case 'apex': g.fillStyle = a; g.fillRect(0, 10, 512, 10); g.fillRect(0, 28, 512, 5); break;
    case 'brute': for (let x = -64; x < 512; x += 48) { g.fillStyle = '#ffd60a'; g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 24, 64); g.lineTo(x + 48, 0); g.lineTo(x + 24, 0); g.fill(); } g.fillStyle = '#15161a'; g.fillRect(0, 0, 512, 6); g.fillRect(0, 58, 512, 6); break;
    case 'rally': for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? a : '#ffffff'; g.fillRect(i * 16, 8 + j * 12, 16, 12); } break;
    case 'phantom': g.fillStyle = a; for (let x = 0; x < 512; x += 60) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 40, 64); g.lineTo(x + 70, 0); g.lineTo(x + 30, 0); g.fill(); } break;
    case 'muscle': g.fillStyle = a; g.fillRect(0, 14, 512, 26); g.fillStyle = b; g.fillRect(0, 22, 512, 10); break;
    default: break;
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function extrudeProfile(raw: [number, number][], width: number, bevel = 0.07) {
  const pts = roundPoly(raw, 0.3);
  const shape = new THREE.Shape();
  pts.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, width - bevel * 2), bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 1,
  });
  g.rotateY(-Math.PI / 2);
  g.translate(width / 2 - bevel, 0, 0);
  g.computeVertexNormals();
  return g;
}


/** merge all static child meshes of a group into one mesh per material (cuts draw calls from ~140 to ~35 per car) */
const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.45, envMapIntensity: 0.9 });
function bakeByMaterial(group: THREE.Object3D, keep: Set<THREE.Object3D>, flatten = false) {
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const remove: THREE.Object3D[] = [];
  for (const ch of group.children) {
    const m = ch as THREE.Mesh;
    if (!m.isMesh || keep.has(ch)) continue;
    remove.push(ch);
    if (!m.visible) continue;
    ch.updateMatrix();
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(ch.matrix);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.clearGroups();
    let mat = m.material as THREE.Material;
    if (flatten && (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial && !(mat as THREE.MeshStandardMaterial).map) {
      // far-away AI cars: bake the material colour into vertices so the whole body is one draw call
      const col = (mat as THREE.MeshStandardMaterial).color;
      const n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) { a[k * 3] = col.r; a[k * 3 + 1] = col.g; a[k * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      mat = vcMat;
    }
    const list = buckets.get(mat);
    if (list) list.push(g); else buckets.set(mat, [g]);
  }
  remove.forEach((r) => group.remove(r));
  for (const [mat, gs] of buckets) {
    const merged = mergeGeometries(gs, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    group.add(mesh);
  }
}

export interface WheelRig { pivot: THREE.Group; spin: THREE.Group; front: boolean; }
export interface CarModel {
  root: THREE.Group;
  body: THREE.Group;
  wheels: WheelRig[];
  flames: THREE.Mesh[];
  coneMat: THREE.MeshBasicMaterial;
  tailMat: THREE.MeshBasicMaterial;
  underglow: THREE.Mesh;
  spec: CarSpec;
  paint: THREE.MeshStandardMaterial;
  height: number;
  length: number;
}

interface Dim { L: number; W: number; wr: number; ww: number; wf: number; wb: number; track: number; }

export function buildCar(base: CarSpec, number: number, color?: string, accentColor?: string, detail = true): CarModel {
  const spec: CarSpec = { ...base, color: color ?? base.color, accent: accentColor ?? base.accent };
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = new THREE.MeshStandardMaterial({ color: color ?? spec.color, metalness: 0.55, roughness: 0.28, envMapIntensity: 1.2 });
  const accent = new THREE.MeshStandardMaterial({ color: spec.accent, metalness: 0.4, roughness: 0.4 });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const me = new THREE.Mesh(g, m);
    me.position.set(x, y, z);
    me.castShadow = true;
    body.add(me);
    return me;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

  let dim: Dim;
  let height = 1.2;
  switch (spec.id) {
    case 'vortex': {
      dim = { L: 4.6, W: 2.0, wr: 0.38, ww: 0.42, wf: 1.45, wb: -1.45, track: 0.95 };
      add(extrudeProfile([[-1.9, 0.3], [2.0, 0.3], [2.3, 0.42], [2.0, 0.55], [0.6, 0.72], [-0.1, 0.9], [-0.7, 0.85], [-1.9, 0.75]], 0.62), paint);
      add(extrudeProfile([[-1.0, 0.3], [0.6, 0.3], [0.7, 0.62], [-0.3, 0.68], [-1.0, 0.7]], 1.38, 0.1), paint);
      add(new THREE.SphereGeometry(0.22, 8, 6), accent, 0, 0.95, -0.15);
      add(box(2.0, 0.07, 0.5), accent, 0, 0.22, 2.35);
      add(box(0.08, 0.3, 0.5), accent, 0.98, 0.34, 2.35); add(box(0.08, 0.3, 0.5), accent, -0.98, 0.34, 2.35);
      add(box(1.6, 0.09, 0.55), accent, 0, 1.1, -1.95);
      add(box(0.08, 0.5, 0.55), accent, 0.8, 0.85, -1.95); add(box(0.08, 0.5, 0.55), accent, -0.8, 0.85, -1.95);
      add(box(0.1, 0.08, 1.4), shared.dark, 0.5, 0.45, 0); add(box(0.1, 0.08, 1.4), shared.dark, -0.5, 0.45, 0);
      add(box(0.18, 0.16, 0.06), shared.tail, 0, 0.7, -2.25);
      height = 1.1; break;
    }
    case 'brute': {
      dim = { L: 4.9, W: 2.2, wr: 0.62, ww: 0.55, wf: 1.65, wb: -1.55, track: 1.12 };
      add(extrudeProfile([[-2.45, 0.55], [2.45, 0.55], [2.5, 1.05], [2.1, 1.2], [1.0, 1.25], [-2.45, 1.25]], 2.1), paint);
      add(extrudeProfile([[-0.2, 1.2], [0.15, 1.95], [1.1, 1.95], [1.4, 1.2]], 1.9), paint);
      add(extrudeProfile([[-0.1, 1.28], [0.2, 1.85], [1.0, 1.85], [1.25, 1.28]], 1.96, 0.02), shared.glass);
      add(box(2.0, 0.12, 2.0), shared.dark, 0, 1.3, -1.4);
      add(box(2.05, 0.1, 0.3), accent, 0, 1.4, 2.42);
      add(box(2.2, 0.16, 0.2), shared.dark, 0, 0.62, 2.55);
      add(box(2.1, 0.12, 0.3), accent, 0, 1.52, -2.4);
      for (const x of [-0.6, 0.6]) add(box(0.25, 0.12, 0.2), shared.head, x * 1.2, 1.0, 2.52);
      height = 2.0; break;
    }
    case 'phantom': {
      dim = { L: 4.7, W: 2.05, wr: 0.4, ww: 0.5, wf: 1.45, wb: -1.4, track: 1.0 };
      add(extrudeProfile([[-2.35, 0.3], [2.35, 0.3], [2.4, 0.5], [1.4, 0.7], [0.4, 0.88], [-1.6, 0.9], [-2.35, 0.82]], 1.95, 0.09), paint);
      add(extrudeProfile([[-1.0, 0.82], [-0.2, 1.22], [0.5, 1.2], [1.2, 0.76]], 1.5, 0.08), shared.glass);
      add(box(1.9, 0.08, 0.5), accent, 0, 0.32, 2.5);
      add(box(2.0, 0.07, 0.55), accent, 0, 1.28, -2.3);
      add(box(0.08, 0.4, 0.5), accent, 0.9, 1.08, -2.3); add(box(0.08, 0.4, 0.5), accent, -0.9, 1.08, -2.3);
      add(box(0.9, 0.04, 2.2), accent, 0, 0.9, 0.1);
      add(box(0.9, 0.12, 0.05), shared.tail, 0, 0.85, -2.37);
      height = 1.25; break;
    }
    case 'rally': {
      dim = { L: 3.9, W: 1.95, wr: 0.44, ww: 0.42, wf: 1.2, wb: -1.15, track: 0.95 };
      add(extrudeProfile([[-1.95, 0.35], [1.95, 0.35], [2.0, 0.7], [1.5, 0.92], [0.7, 1.0], [-1.95, 1.05]], 1.9), paint);
      add(extrudeProfile([[-1.4, 1.0], [-1.1, 1.55], [0.2, 1.55], [0.85, 1.0]], 1.6), shared.glass);
      add(extrudeProfile([[-1.35, 1.52], [0.15, 1.52], [0.2, 1.58], [-1.4, 1.58]], 1.62, 0.03), accent);
      add(box(1.8, 0.08, 0.5), accent, 0, 1.55, -2.0);
      add(box(0.08, 0.45, 0.45), accent, 0.8, 1.3, -2.0); add(box(0.08, 0.45, 0.45), accent, -0.8, 1.3, -2.0);
      add(box(1.9, 0.14, 0.25), shared.dark, 0, 0.42, 2.0);
      add(box(0.4, 0.08, 1.2), accent, 0, 1.06, 0.7);
      height = 1.6; break;
    }
    case 'muscle': {
      dim = { L: 4.9, W: 1.95, wr: 0.46, ww: 0.46, wf: 1.5, wb: -1.5, track: 0.95 };
      add(extrudeProfile([[-2.45, 0.35], [2.45, 0.35], [2.5, 0.78], [2.0, 0.96], [0.5, 1.0], [-2.45, 1.05]], 1.9), paint);
      add(extrudeProfile([[-1.6, 1.0], [-1.0, 1.52], [-0.15, 1.52], [0.35, 1.0]], 1.62), shared.glass);
      add(box(0.5, 0.14, 1.2), shared.dark, 0, 1.06, 1.35);
      add(box(0.1, 0.02, 4.7), accent, 0.28, 1.05, 0); add(box(0.1, 0.02, 4.7), accent, -0.28, 1.05, 0);
      add(box(1.95, 0.18, 0.22), shared.rim, 0, 0.5, 2.55);
      for (const x of [-0.7, 0.7]) add(new THREE.CylinderGeometry(0.2, 0.2, 0.15, 10).rotateX(Math.PI / 2), shared.head, x, 0.72, 2.5);
      height = 1.55; break;
    }
    default: {
      dim = { L: 4.4, W: 1.95, wr: 0.42, ww: 0.42, wf: 1.35, wb: -1.35, track: 0.95 };
      add(extrudeProfile([[-2.2, 0.32], [2.2, 0.32], [2.25, 0.6], [1.7, 0.82], [0.8, 0.9], [-1.9, 0.95], [-2.25, 0.75]], 1.9), paint);
      add(extrudeProfile([[-0.95, 0.9], [-0.55, 1.34], [0.5, 1.34], [1.1, 0.88]], 1.55, 0.08), shared.glass);
      add(extrudeProfile([[-0.7, 1.3], [0.45, 1.3], [0.5, 1.36], [-0.75, 1.36]], 1.5, 0.02), accent);
      add(box(1.7, 0.07, 0.45), accent, 0, 1.12, -2.05);
      add(box(0.08, 0.32, 0.4), accent, 0.75, 0.95, -2.05); add(box(0.08, 0.32, 0.4), accent, -0.75, 0.95, -2.05);
      add(box(1.9, 0.1, 0.35), shared.dark, 0, 0.34, 2.2);
      add(box(0.32, 0.03, 4.0), accent, 0, 0.93, 0.0);
      height = 1.4;
    }
  }
  const { L, W, wr, ww, wf, wb, track } = dim;
  if (spec.id === 'brute') body.position.y = 0.28; // lifted 4x4 stance
  // lights
  for (const sx of [-1, 1]) {
    if (spec.id === 'vortex') add(box(0.22, 0.1, 0.06), shared.head, sx * 0.2, 0.47, L / 2 - 0.08); else add(box(0.42, 0.14, 0.06), shared.head, sx * (W / 2 - 0.45), spec.id === 'brute' ? 1.0 : 0.62, L / 2 + 0.1);
    add(box(0.46, 0.13, 0.06), spec.id === 'vortex' ? shared.dark : shared.tail, sx * (W / 2 - 0.4), spec.id === 'brute' ? 1.0 : 0.72, -L / 2 - 0.1);
  }
  // detailing: grille, skirts, exhaust tips, mirrors, wheel arches
  const chrome = shared.rim;
  const open = spec.id === 'vortex';
  if (!open) {
    add(box(W * 0.5, 0.16, 0.06), shared.dark, 0, spec.id === 'brute' ? 0.85 : 0.5, L / 2 + 0.1);
    for (const sx of [-1, 1]) {
      add(box(0.08, 0.14, L * 0.42), shared.dark, sx * (W / 2 - 0.02), 0.3, 0);
      add(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 8).rotateX(Math.PI / 2), chrome, sx * 0.45, spec.id === 'brute' ? 0.74 : 0.46, -L / 2 - 0.02);
      add(box(0.14, 0.1, 0.22), paint, sx * (W / 2 + 0.05), height * 0.6, 0.55);
      add(box(0.04, 0.12, 0.3), shared.dark, sx * (W / 2 - 0.02), height * 0.5, 0.2);
    }
  }
  // number decals
  const nt = numberTexture(number, spec.color);
  const dm = new THREE.MeshBasicMaterial({ map: nt, transparent: true, color: '#c8c8c8', polygonOffset: true, polygonOffsetFactor: -4 });
  const sideY = ({ apex: 0.62, vortex: 0.5, brute: 0.92, rally: 0.68, phantom: 0.6, muscle: 0.64 } as Record<string, number>)[spec.id] ?? 0.62;
  const sideX = spec.id === 'vortex' ? 0.7 : W / 2 + 0.006;
  const logo = logoTexture(spec);
  const logoMat = new THREE.MeshBasicMaterial({ map: logo, transparent: true, color: '#d8d8d8', polygonOffset: true, polygonOffsetFactor: -2 });
  const flank = flankTexture(spec);
  const flankMat = new THREE.MeshBasicMaterial({ map: flank, transparent: true, color: '#d0d0d0', polygonOffset: true, polygonOffsetFactor: -1 });
  const decal = (m: THREE.Material, w: number, h: number, x: number, y: number, z: number, rx: number, ry: number) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    p.position.set(x, y, z); p.rotation.set(rx, ry, 0); p.renderOrder = m === dm ? 3 : 2; body.add(p); return p;
  };
  for (const sx of [-1, 1]) {
    const zr = wb + wr + 0.06, zf = wf - wr - 0.06, free = zf - zr;
    const lw = Math.min(1.05, free - 0.72);
    decal(dm, 0.54, 0.54, sx * sideX, sideY + 0.07, zf - 0.3, 0, sx * Math.PI / 2);
    decal(logoMat, lw, lw / 3, sx * sideX, sideY, zr + lw / 2, 0, sx * Math.PI / 2);
    if (spec.id !== "vortex") decal(flankMat, free, 0.26, sx * sideX, sideY - 0.4, (zr + zf) / 2, 0, sx * Math.PI / 2);
  }
  // hood / trunk logos
  const hood: Record<string, [number, number, number, number]> = { apex: [0.88, 1.15, 0.9, 0.3], vortex: [0.6, 1.4, 0.4, 0.18], brute: [1.27, 1.65, 1.1, 0.37], rally: [0.97, 1.2, 0.9, 0.3], phantom: [0.8, 1.35, 0.9, 0.3], muscle: [1.01, -1.65, 0.9, 0.3] };
  const hd = hood[spec.id];
  if (hd) decal(logoMat, hd[2], hd[3], 0, hd[0] + 0.02, hd[1], -Math.PI / 2, 0).rotation.z = spec.id === 'muscle' ? 0 : Math.PI;
  /* ---- per-car signature details ---- */
  const glow = (c: string) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
  const y0 = spec.id === 'brute' ? 0.78 : 0.42;
  switch (spec.id) {
    case 'apex': {
      add(box(0.06, 0.28, 0.5), accent, 0, 1.45, -0.55); // shark fin
      add(box(W * 0.8, 0.08, 0.05), glow('#ff2a2a'), 0, 0.78, -L / 2 - 0.1); // full-width tail bar
      for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 14).rotateX(Math.PI / 2), shared.head, sx * 0.62, 0.64, L / 2 + 0.1);
      break;
    }
    case 'vortex': {
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 14, Math.PI), shared.dark);
      halo.rotation.set(0, Math.PI / 2, 0); halo.position.set(0, 0.98, -0.2); body.add(halo);
      for (const sx of [-1, 1]) { add(box(0.1, 0.24, 0.5), shared.dark, sx * 0.72, 0.56, 0.35); add(box(0.06, 0.4, 0.5), accent, sx * 0.55, 0.52, -1.9); }
      add(box(0.12, 0.35, 0.9), accent, 0, 0.9, -1.1); // shark-fin engine cover
      break;
    }
    case 'brute': {
      for (let k = -2; k <= 2; k++) add(box(0.26, 0.14, 0.18), glow('#fff6c8'), k * 0.32, 2.05, 0.35); // roof light bar
      add(box(2.3, 0.08, 0.1), shared.dark, 0, 0.9, 2.62); add(box(0.1, 0.55, 0.1), shared.dark, -0.7, 0.9, 2.6); add(box(0.1, 0.55, 0.1), shared.dark, 0.7, 0.9, 2.6); // bull bar
      add(box(1.7, 0.08, 0.08), shared.dark, 0, 1.78, -0.45); add(box(0.08, 0.5, 0.08), shared.dark, 0.8, 1.55, -0.45); add(box(0.08, 0.5, 0.08), shared.dark, -0.8, 1.55, -0.45); // roll bar
      for (const sx of [-1, 1]) { add(box(0.12, 0.1, 1.0), shared.dark, sx * 1.12, 0.9, 1.65); add(box(0.12, 0.1, 1.0), shared.dark, sx * 1.12, 0.9, -1.55); }
      break;
    }
    case 'rally': {
      add(box(0.5, 0.14, 0.4), shared.dark, 0, 1.64, 0.0); // roof scoop
      for (const sx of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 12).rotateX(Math.PI / 2), shared.head, sx * 0.55, 0.78, L / 2 + 0.1);
        add(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 10).rotateX(Math.PI / 2), glow('#ffd60a'), sx * 0.8, 0.52, L / 2 + 0.1);
        add(box(0.05, 0.3, 0.28), shared.dark, sx * 0.97, 0.3, -1.4);
      }
      break;
    }
    case 'phantom': {
      add(box(W * 0.75, 0.05, 0.05), glow('#9ff4ff'), 0, 0.62, L / 2 + 0.1); // LED strip headlight
      add(box(W * 0.85, 0.07, 0.05), glow('#ff2a2a'), 0, 0.8, -L / 2 - 0.1);
      for (const sx of [-1, 1]) { add(box(0.05, 0.16, 0.7), shared.dark, sx * (W / 2 - 0.02), 0.56, -0.9); add(box(0.05, 0.16, 0.7), shared.dark, sx * (W / 2 - 0.02), 0.56, -1.35); }
      add(box(0.06, 0.2, 1.8), accent, 0, 0.98, -0.1);
      break;
    }
    case 'muscle': {
      add(new THREE.CylinderGeometry(0.22, 0.26, 0.3, 12), shared.rim, 0, 1.2, 1.35); // supercharger
      add(box(0.22, 0.04, 0.5), shared.dark, 0, 1.38, 1.38);
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) add(box(0.22, 0.12, 0.05), glow('#ff2a2a'), sx * (0.4 + k * 0.28), 0.76, -L / 2 - 0.1);
      add(box(1.9, 0.14, 0.2), shared.rim, 0, 0.45, -L / 2 - 0.05);
      break;
    }
  }
  void y0;
  /* ---- aero kit: splitter, canards, floor, diffuser with fins ---- */
  const aero = spec.id !== 'brute';
  if (aero) {
    const fl = spec.id === 'vortex' ? 0.62 : W - 0.1;
    add(box(fl, 0.035, 0.07), shared.dark, 0, 0.27, -L / 2 - 0.03).visible = false;
    add(box(W * 0.78, 0.04, 0.35), shared.dark, 0, 0.26, -L / 2 + 0.12).rotation.x = 0.28; // diffuser plate
    for (let k = -2; k <= 2; k++) add(box(0.03, 0.14, 0.38), shared.dark, k * 0.3, 0.34, -L / 2 + 0.14);
    if (spec.id !== 'vortex') for (const sx of [-1, 1]) { const c = add(box(0.3, 0.025, 0.2), accent, sx * (W / 2 - 0.12), 0.34, L / 2 - 0.2); c.rotation.z = sx * 0.25; }
    add(box(W - 0.2, 0.025, 0.1), shared.dark, 0, 0.255, spec.id === 'vortex' ? 0 : L / 2 - 0.05).visible = spec.id !== 'vortex';
    add(box(0.25, 0.06, L * 0.78), shared.dark, 0, 0.26, 0).visible = spec.id === 'vortex'; // floor plank
  }
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => {
    const d = b.clone().sub(a); const len = d.length();
    const me = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), m);
    me.position.copy(a).add(b).multiplyScalar(0.5);
    me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    root.add(me);
  };
  const compound = ({ apex: '#e11d2e', vortex: '#ffd60a', brute: '#f4f4f4', rally: '#ffd60a', phantom: '#e11d2e', muscle: '#f4f4f4' } as Record<string, string>)[spec.id];
  const stripeMat = new THREE.MeshBasicMaterial({ color: compound });
  // wheels
  const wheels: WheelRig[] = [];
  // wheel = tyre (rounded lathe profile) + rim barrel + lip + recessed dish + hub + lug nuts + spokes + brake disc + caliper
  const tireProfile: THREE.Vector2[] = [];
  {
    const hw = ww / 2, ri = wr * 0.6, ro = wr, k = Math.min(0.09, ww * 0.25);
    tireProfile.push(new THREE.Vector2(ri, -hw), new THREE.Vector2(ro - k * 1.6, -hw), new THREE.Vector2(ro - k * 0.4, -hw + k * 0.35), new THREE.Vector2(ro, -hw + k * 1.2),
      new THREE.Vector2(ro, hw - k * 1.2), new THREE.Vector2(ro - k * 0.4, hw - k * 0.35), new THREE.Vector2(ro - k * 1.6, hw), new THREE.Vector2(ri, hw));
  }
  const tireG = new THREE.LatheGeometry(tireProfile, detail ? 26 : 14).rotateZ(Math.PI / 2);
  const barrelG = new THREE.CylinderGeometry(wr * 0.64, wr * 0.64, ww * 0.86, detail ? 24 : 12, 1, true).rotateZ(Math.PI / 2);
  const lipG = new THREE.TorusGeometry(wr * 0.66, wr * 0.045, 6, 24).rotateY(Math.PI / 2);
  const dishG = new THREE.CylinderGeometry(wr * 0.6, wr * 0.6, 0.03, 24).rotateZ(Math.PI / 2);
  const hubG = new THREE.CylinderGeometry(wr * 0.2, wr * 0.22, 0.1, 14).rotateZ(Math.PI / 2);
  const capG = new THREE.CylinderGeometry(wr * 0.1, wr * 0.1, 0.12, 10).rotateZ(Math.PI / 2);
  const lugG = new THREE.CylinderGeometry(wr * 0.035, wr * 0.035, 0.07, 6).rotateZ(Math.PI / 2);
  const spokeG = new THREE.BoxGeometry(0.06, wr * 0.5, wr * 0.11);
  const discG = new THREE.CylinderGeometry(wr * 0.5, wr * 0.5, 0.035, 22).rotateZ(Math.PI / 2);
  const caliperG = new THREE.BoxGeometry(0.1, wr * 0.32, wr * 0.22);
  const nSpokes = spec.id === 'brute' ? 6 : spec.id === 'phantom' ? 10 : 5;
  const hubMat = new THREE.MeshStandardMaterial({ color: '#8a8f9c', metalness: 0.7, roughness: 0.35 });
  const discMat = new THREE.MeshStandardMaterial({ color: '#4b4f5a', metalness: 0.8, roughness: 0.45 });
  const calMat = new THREE.MeshStandardMaterial({ color: spec.id === 'muscle' ? '#ffd60a' : '#e11d2e', roughness: 0.4 });
  const spokeMat = spec.id === 'phantom' || spec.id === 'vortex' ? new THREE.MeshStandardMaterial({ color: spec.accent, metalness: 0.6, roughness: 0.3 }) : shared.rim;
  for (const [z, front] of [[wf, true], [wb, false]] as [number, boolean][]) {
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * (track + (spec.id === 'vortex' ? 0.1 : 0)), wr, z);
      const spin = new THREE.Group();
      const t = new THREE.Mesh(tireG, shared.tire); t.castShadow = true; spin.add(t);
      // compound colour ring on the outer sidewall (soft / medium / hard)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(wr * 0.84, 0.012, 4, 28).rotateY(Math.PI / 2), stripeMat);
      ring.position.x = sx * (ww / 2 + 0.004); spin.add(ring);
      if (open) {
        // double wishbone + pushrod, visible on the open-wheel car
        const hubX = sx * (track + 0.1 - ww / 2), bx = sx * 0.34;
        rod(new THREE.Vector3(bx, wr + 0.22, z + 0.35), new THREE.Vector3(hubX, wr + 0.12, z), 0.018, shared.dark);
        rod(new THREE.Vector3(bx, wr + 0.22, z - 0.35), new THREE.Vector3(hubX, wr + 0.12, z), 0.018, shared.dark);
        rod(new THREE.Vector3(bx, wr - 0.1, z + 0.4), new THREE.Vector3(hubX, wr - 0.1, z), 0.022, shared.dark);
        rod(new THREE.Vector3(bx, wr - 0.1, z - 0.4), new THREE.Vector3(hubX, wr - 0.1, z), 0.022, shared.dark);
        rod(new THREE.Vector3(hubX, wr + 0.16, z), new THREE.Vector3(sx * 0.2, wr + 0.5, z + (front ? -0.05 : 0.05)), 0.02, accent);
      }
      const barrel = new THREE.Mesh(barrelG, shared.rim); barrel.material = shared.rim; spin.add(barrel);
      const outer = sx * (ww / 2 - 0.02);
      const lip = new THREE.Mesh(lipG, shared.rim); lip.position.x = outer; spin.add(lip);
      const dish = new THREE.Mesh(dishG, shared.dark); dish.position.x = sx * (ww / 2 - 0.1); spin.add(dish);
      const hub = new THREE.Mesh(hubG, hubMat); hub.position.x = sx * (ww / 2 - 0.06); spin.add(hub);
      const cap = new THREE.Mesh(capG, shared.rim); cap.position.x = sx * (ww / 2 - 0.02); spin.add(cap);
      if (detail) for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const lug = new THREE.Mesh(lugG, shared.rim);
        lug.position.set(sx * (ww / 2 - 0.05), Math.sin(a) * wr * 0.15, Math.cos(a) * wr * 0.15);
        spin.add(lug);
      }
      for (let k = 0; k < nSpokes; k++) {
        const a = (k / nSpokes) * Math.PI * 2;
        const s = new THREE.Mesh(spokeG, spokeMat);
        s.position.set(sx * (ww / 2 - 0.07), Math.cos(a) * wr * 0.4, Math.sin(a) * wr * 0.4);
        s.rotation.x = a;
        spin.add(s);
      }
      pivot.add(spin);
      // brake disc turns with the wheel, caliper stays with the hub
      if (detail) { const disc = new THREE.Mesh(discG, discMat); disc.position.x = sx * (ww / 2 - 0.16); spin.add(disc); }
      if (detail) { const cal = new THREE.Mesh(caliperG, calMat); cal.position.set(sx * (ww / 2 - 0.16), wr * 0.38, front ? wr * 0.18 : -wr * 0.18); pivot.add(cal); }
      root.add(pivot);
      wheels.push({ pivot, spin, front });
    }
  }
  // flames
  const flames: THREE.Mesh[] = [];
  const fm = new THREE.MeshBasicMaterial({ color: '#7fd8ff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const sx of [-0.5, 0.5]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.8, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.9), fm);
    f.position.set(sx * (W / 2 - 0.5), 0.5, -L / 2 - 0.05);
    f.visible = false;
    body.add(f);
    flames.push(f);
  }
  // headlight pool
  const coneMat = new THREE.MeshBasicMaterial({ map: coneTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 });
  const cone = new THREE.Mesh(new THREE.PlaneGeometry(7, 18).rotateX(-Math.PI / 2).translate(0, 0.05, 11), coneMat);
  cone.renderOrder = 2;
  root.add(cone);
  // contact shadow
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(W + 1.2, L + 1.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }));
  sh.position.y = 0.06;
  sh.renderOrder = 1;
  root.add(sh);
  // underglow
  const ug = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 1.6, L + 1.6).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: spec.accent, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, map: blobTexture() }),
  );
  ug.position.y = 0.08; ug.renderOrder = 2;
  root.add(ug);
  bakeByMaterial(body, new Set<THREE.Object3D>(flames), !detail);
  for (const w of wheels) bakeByMaterial(w.spin, new Set(), !detail);
  bakeByMaterial(root, new Set<THREE.Object3D>([cone, sh, ug]), !detail);
  return { root, body, wheels, flames, coneMat, tailMat: shared.tail, underglow: ug, spec, paint, height, length: L };
}
