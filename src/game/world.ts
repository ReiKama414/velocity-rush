import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ThemeDef } from './themes';
import { Track, HALF_W } from './track';
import { CityKit, type KitStyle } from './city';
import { disposeTree } from './dispose';
import { rng, roadTexture, windowTexture, crowdTexture, bannerTexture, checkerTexture, padTexture, lavaTexture, rippleTexture } from './texgen';

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const nz = (x: number, z: number) =>
  Math.sin(x * 0.0041 + 1.3) * Math.cos(z * 0.0049) + 0.55 * Math.sin(x * 0.0113 + z * 0.0087 + 2) + 0.3 * Math.sin(z * 0.021 - x * 0.017);

export interface World {
  group: THREE.Group;
  update(dt: number, cam: THREE.Vector3): void;
  padMeshes: THREE.Mesh[];
  tunnelLights: THREE.InstancedMesh[];
  dispose(): void;
}

/* ---------- geometry helpers ---------- */
type Part = { g: THREE.BufferGeometry; c: string | number; m?: THREE.Matrix4 };
function mergeParts(parts: Part[]) {
  const arr = parts.map((p) => {
    const g = p.g.index ? p.g.toNonIndexed() : p.g.clone();
    if (p.m) g.applyMatrix4(p.m);
    g.deleteAttribute('uv');
    const col = new THREE.Color(p.c as THREE.ColorRepresentation);
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  });
  const out = mergeGeometries(arr, false)!;
  out.computeVertexNormals();
  return out;
}
const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const jitter = (g: THREE.BufferGeometry, amt: number, seed: number) => {
  const r = rng(seed); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + (r() - 0.5) * amt, p.getY(i) + (r() - 0.5) * amt, p.getZ(i) + (r() - 0.5) * amt);
  return g;
};

const geoLib = {
  treeRound() {
    return mergeParts([
      { g: new THREE.CylinderGeometry(0.28, 0.4, 2.6, 6).translate(0, 1.3, 0), c: '#6b4a2e' },
      { g: new THREE.IcosahedronGeometry(2.0, 1).translate(0, 4.0, 0), c: '#ffffff' },
      { g: new THREE.IcosahedronGeometry(1.4, 1).translate(0.9, 5.3, 0.3), c: '#e8ffe0' },
    ]);
  },
  pine() {
    return mergeParts([
      { g: new THREE.CylinderGeometry(0.3, 0.4, 1.6, 6).translate(0, 0.8, 0), c: '#5a3d26' },
      { g: new THREE.ConeGeometry(2.6, 3.4, 7).translate(0, 3.2, 0), c: '#ffffff' },
      { g: new THREE.ConeGeometry(2.0, 3.0, 7).translate(0, 5.2, 0), c: '#e6f2e6' },
      { g: new THREE.ConeGeometry(1.3, 2.6, 7).translate(0, 7.0, 0), c: '#f4fff4' },
    ]);
  },
  palm() {
    const parts: Part[] = [];
    for (let i = 0; i < 6; i++) parts.push({ g: new THREE.CylinderGeometry(0.22 - i * 0.015, 0.26 - i * 0.015, 1.5, 6).translate(0, 0.75, 0), c: '#b58a5a', m: M4(i * 0.12 * 1.0, i * 1.42, 0, 0, 0, -i * 0.07) });
    const top = new THREE.Vector3(0.72, 8.4, 0);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      parts.push({ g: new THREE.ConeGeometry(0.55, 4.2, 4).rotateZ(Math.PI / 2).translate(2.0, 0, 0).scale(1, 0.18, 1), c: k % 2 ? '#2e9e44' : '#43b84f', m: M4(top.x, top.y, top.z, 0, a, -0.45) });
    }
    return mergeParts(parts);
  },
  rock() {
    return mergeParts([{ g: jitter(new THREE.IcosahedronGeometry(1.6, 0), 0.9, 4).scale(1.2, 0.8, 1), c: '#ffffff' }]);
  },
  basalt() {
    const parts: Part[] = [];
    const r = rng(9);
    for (let i = 0; i < 6; i++) {
      const h = 3 + r() * 7;
      parts.push({ g: new THREE.CylinderGeometry(0.9, 1.1, h, 6).translate((r() - 0.5) * 4, h / 2, (r() - 0.5) * 4), c: i % 2 ? '#ffffff' : '#d8d0d0' });
    }
    return mergeParts(parts);
  },
  spire() {
    return mergeParts([{ g: jitter(new THREE.ConeGeometry(4, 22, 5), 1.2, 3).translate(0, 11, 0), c: '#ffffff' }]);
  },
  house() {
    return mergeParts([
      { g: new THREE.BoxGeometry(6, 3.6, 5).translate(0, 1.8, 0), c: '#ffffff' },
      { g: new THREE.ConeGeometry(4.8, 2.4, 4).rotateY(Math.PI / 4).translate(0, 4.8, 0), c: '#d9583a' },
      { g: new THREE.BoxGeometry(1.1, 2.0, 0.2).translate(0, 1.0, 2.55), c: '#7a4a2a' },
      { g: new THREE.BoxGeometry(1.2, 1.0, 0.2).translate(-1.9, 2.2, 2.55), c: '#8fc7ff' },
      { g: new THREE.BoxGeometry(1.2, 1.0, 0.2).translate(1.9, 2.2, 2.55), c: '#8fc7ff' },
    ]);
  },
  lamp() {
    return mergeParts([
      { g: new THREE.CylinderGeometry(0.12, 0.18, 8, 6).translate(0, 4, 0), c: '#8a8f9c' },
      { g: new THREE.BoxGeometry(0.14, 0.14, 2.6).translate(0, 8, 1.2), c: '#8a8f9c' },
    ]);
  },
  lampHead() { return mergeParts([{ g: new THREE.BoxGeometry(0.7, 0.18, 1.1).translate(0, 7.88, 2.4), c: '#ffffff' }]); },
  cloud() {
    const parts: Part[] = [];
    const r = rng(2);
    for (let i = 0; i < 6; i++) parts.push({ g: new THREE.IcosahedronGeometry(8 + r() * 8, 1).translate((i - 3) * 11, r() * 4, (r() - 0.5) * 10).scale(1, 0.55, 1), c: '#ffffff' });
    return mergeParts(parts);
  },
  mountain() { return mergeParts([{ g: jitter(new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), 0.08, 12), c: '#ffffff' }]); },
  balloon() {
    return mergeParts([
      { g: new THREE.IcosahedronGeometry(2.4, 1).scale(1, 1.15, 1).translate(0, 8, 0), c: '#ffffff' },
      { g: new THREE.CylinderGeometry(0.05, 0.05, 6, 4).translate(0, 3.5, 0), c: '#555555' },
      { g: new THREE.BoxGeometry(1.0, 0.8, 1.0).translate(0, 0.4, 0), c: '#8a5a32' },
    ]);
  },
  sail() {
    return mergeParts([
      { g: new THREE.BoxGeometry(2.2, 0.9, 6.5).translate(0, 0.3, 0), c: '#f4f4f4' },
      { g: new THREE.CylinderGeometry(0.08, 0.08, 8, 4).translate(0, 4.5, 0), c: '#aaaaaa' },
      { g: new THREE.ConeGeometry(2.2, 7, 3).rotateZ(Math.PI / 2).scale(0.05, 1, 1).translate(0.1, 4.5, 0.2), c: '#ff5a3a' },
    ]);
  },
};

interface Item { s: number; d: number; sc: number; ry: number; tint: THREE.Color; y?: number; }

export function buildWorld(track: Track, theme: ThemeDef, density: number, maxAniso = 8): World {
  const group = new THREE.Group();
  const r = rng(theme.id.length * 977 + 13);
  const T = track;
  const n = T.n;
  const L = T.length;
  const anim: ((dt: number, cam: THREE.Vector3) => void)[] = [];
  const disposables: { dispose(): void }[] = [];
  const pos = { x: 0, y: 0, z: 0, hx: 0, hz: 1 };
  const SC = theme.shape.R * 1.0;

  /* ----- terrain function ----- */
  const bridgeIdx = T.bridgeIdx;
  const inBridgeSpan = (i: number) => bridgeIdx && i > bridgeIdx[0] - n * 0.04 && i < bridgeIdx[1] + n * 0.04;
  const terrainY = (x: number, z: number, dist: number, idx: number) => {
    const hf = smooth(75, 230, dist);
    let y = 0;
    const nn = nz(x, z);
    switch (theme.id) {
      case 'metro': y = hf * Math.max(0, nn + 0.15) * 22; break;
      case 'coast': {
        y = hf * Math.max(0, nn) * 9;
        const e = Math.hypot(x / theme.shape.sx, z / theme.shape.sz) / SC;
        y = THREE.MathUtils.lerp(y, -4.5, smooth(1.36, 1.5, e));
        if (inBridgeSpan(idx)) y = Math.min(y, -4.5 + 4.5 * smooth(60, 110, dist));
        break;
      }
      case 'pass': y = hf * (Math.max(0, nn + 0.1) * 70 + 4); break;
      case 'lava': {
        const v = Math.sin(x * 0.011) * Math.cos(z * 0.009) + 0.5 * Math.sin(x * 0.027 + z * 0.021);
        y = hf * Math.max(0, nn + 0.4) * 55 + 1.5;
        if (v > 0.2 && dist > 60) y = THREE.MathUtils.lerp(y, -3.5, smooth(0.2, 0.55, v));
        if (bridgeIdx && idx > bridgeIdx[0] - 20 && idx < bridgeIdx[1] + 20) y = Math.min(y, -3.5 + 5 * smooth(40, 90, dist));
        break;
      }
      case 'neon': y = hf * Math.max(0, nn - 0.3) * 8; break;
    }
    return y;
  };
  const baseY = (dist: number) => 0 * dist;
  void baseY;

  /* ----- terrain mesh ----- */
  {
    const SIZE = 3600, SEG = Math.round(110 * Math.sqrt(density));
    const g = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    const cols = new Float32Array(p.count * 3);
    const c1 = new THREE.Color(theme.ground.base), c2 = new THREE.Color(theme.ground.accent);
    const sand = new THREE.Color('#e8d9a0'), snow = new THREE.Color('#f4f6fb'), rock = new THREE.Color('#7b7f8a');
    const tmp = new THREE.Color();
    const step = Math.max(1, Math.floor(n / 600));
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const [dist, idx] = T.nearest(x, z, step);
      const y = terrainY(x, z, dist, idx);
      p.setY(i, y);
      const k = (nz(x * 2.1, z * 2.1) + 1.2) / 2.4;
      tmp.copy(c1).lerp(c2, Math.min(1, Math.max(0, k)));
      if (theme.id === 'coast' && y < 1.2) tmp.lerp(sand, smooth(1.2, -1.2, y));
      if (theme.id === 'pass') { if (y > 28) tmp.lerp(rock, smooth(28, 40, y)); if (y > 48) tmp.lerp(snow, smooth(48, 56, y)); }
      if (theme.id === 'metro' && y > 10) tmp.lerp(rock, smooth(10, 22, y) * 0.5);
      if (theme.id === 'lava') tmp.lerp(new THREE.Color('#5a1e12'), smooth(8, 40, y) * 0.8);
      cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const gn = g.toNonIndexed(); gn.computeVertexNormals();
    const m = new THREE.Mesh(gn, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 }));
    m.receiveShadow = true;
    group.add(m);
    disposables.push(gn, m.material as THREE.Material);
  }

  /* ----- water / lava ----- */
  if (theme.water) {
    const bump = rippleTexture(); bump.repeat.set(220, 220);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: theme.water, roughness: 0.18, metalness: 0.15, bumpMap: bump, bumpScale: 1.4, envMapIntensity: 1.3 }));
    w.position.y = -1.2;
    group.add(w);
    anim.push((dt, cam) => { bump.offset.x += dt * 0.004; bump.offset.y += dt * 0.0025; w.position.x = cam.x; w.position.z = cam.z; bump.offset.x -= 0; });
    // keep bump anchored to world while following camera
    anim.push((_dt, cam) => { bump.offset.x = (bump.offset.x + 0); void cam; });
  }
  if (theme.lava) {
    const lt = lavaTexture(); lt.repeat.set(70, 70);
    const lm = new THREE.MeshBasicMaterial({ map: lt, toneMapped: false, color: '#ffb080' });
    const l = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), lm);
    l.position.y = -0.8;
    group.add(l);
    anim.push((dt) => { lt.offset.x += dt * 0.003; lt.offset.y += dt * 0.0045; });
  }

  /* ----- road ----- */
  const roadTex = roadTexture(theme);
  roadTex.anisotropy = maxAniso;
  {
    const roadPos: number[] = [], roadUv: number[] = [], roadIdx: number[] = [];
    const curbPos: number[] = [], curbCol: number[] = [], curbIdx: number[] = [];
    const embPos: number[] = [], embCol: number[] = [], embIdx: number[] = [];
    const wallPos: number[] = [], wallCol: number[] = [], wallIdx: number[] = [];
    const glowPos: number[] = [], glowCol: number[] = [], glowIdx: number[] = [];
    const girPos: number[] = [], girCol: number[] = [], girIdx: number[] = [];
    const cA = new THREE.Color(theme.road.curbA), cB = new THREE.Color(theme.road.curbB);
    const gc = new THREE.Color(theme.ground.base).multiplyScalar(0.8);
    const girC = new THREE.Color(theme.id === 'lava' ? '#2c2326' : '#d7dde8');
    const gA = new THREE.Color(theme.road.glow ?? theme.road.curbA), gB = new THREE.Color(theme.road.curbB);
    const CURB = HALF_W + 1.5;
    const quadPush = (idx: number[], base: number, a: number, b: number, c: number, d: number, flip = false) => {
      if (flip) idx.push(base + a, base + c, base + b, base + b, base + c, base + d);
      else idx.push(base + a, base + b, base + c, base + b, base + d, base + c);
    };
    const P = (arr: number[], x: number, y: number, z: number) => arr.push(x, y, z);
    const at = (i: number, d: number, dy = 0) => {
      const k = i % n;
      return [T.px[k] + T.rx[k] * d, T.py[k] + T.bank[k] * d + dy, T.pz[k] + T.rz[k] * d] as const;
    };
    const isBridge = (i: number) => (T.bridgeIdx ? i >= T.bridgeIdx[0] - 3 && i <= T.bridgeIdx[1] + 3 : false);
    for (let i = 0; i <= n; i++) {
      const k = i % n;
      // road two verts
      for (const d of [-HALF_W, HALF_W]) { const v = at(i, d); P(roadPos, v[0], v[1], v[2]); }
      const dv = (i * T.ds) / 12;
      roadUv.push(0, dv, 1, dv);
      // curbs: inner edge to outer edge on both sides (4 verts)
      for (const d of [-CURB, -HALF_W, HALF_W, CURB]) { const v = at(i, d, 0.12); P(curbPos, v[0], v[1], v[2]); const c = Math.floor(i / 3) % 2 ? cA : cB; curbCol.push(c.r, c.g, c.b); }
      // embankment 4 verts (per side two) or girder
      const yb = T.py[k];
      const bridge = isBridge(i);
      for (const sg of [-1, 1]) {
        const run = Math.max(6, yb * 2.0);
        const inner = at(i, sg * CURB, 0.05);
        const outer = at(i, sg * (CURB + run));
        const ty = bridge ? yb - 2.4 : Math.max(-0.2, terrainY(outer[0], outer[2], CURB + run, k));
        P(embPos, inner[0], inner[1], inner[2]); embCol.push(gc.r, gc.g, gc.b);
        P(embPos, outer[0], bridge ? inner[1] - 2.4 : ty, outer[2]); embCol.push(gc.r * 0.85, gc.g * 0.85, gc.b * 0.85);
      }
      // wall (post-curb): 4 verts per side
      for (const sg of [-1, 1]) {
        const d0 = sg * (CURB + 0.1), d1 = sg * (CURB + 0.7);
        const c = Math.floor(i / 4) % 2 ? cA : cB;
        for (const [d, dy] of [[d0, 0.0], [d0, 1.0], [d1, 1.0], [d1, 0.0]] as const) { const v = at(i, d, dy); P(wallPos, v[0], v[1], v[2]); wallCol.push(c.r, c.g, c.b); }
        for (const [d, dy] of [[d0, 1.0], [d1, 1.0]] as const) { const v = at(i, d, dy + 0.02); P(glowPos, v[0], v[1], v[2]); const gcI = Math.floor(i / 6) % 2 ? gA : gB; glowCol.push(gcI.r, gcI.g, gcI.b); }
      }
      // girder (bridge underside) 4 verts
      for (const [d, dy] of [[-CURB, 0], [-CURB + 1, -2.4], [CURB - 1, -2.4], [CURB, 0]] as const) { const v = at(i, d, dy); P(girPos, v[0], v[1], v[2]); girCol.push(girC.r, girC.g, girC.b); }
    }
    for (let i = 0; i < n; i++) {
      const stepQ = T.stepAt.has(i);
      const bridge = isBridge(i);
      if (!stepQ) {
        quadPush(roadIdx, i * 2, 0, 2, 1, 3, true);
        for (const q of [0, 2]) quadPush(curbIdx, i * 4 + q, 0, 4, 1, 5, true);
        if (!bridge) {
          for (let sg = 0; sg < 2; sg++) quadPush(embIdx, i * 4 + sg * 2, 0, 4, 1, 5, sg === 0);
        } else {
          for (let q = 0; q < 3; q++) quadPush(girIdx, i * 4 + q, 0, 4, 1, 5, q !== 1 ? true : false);
        }
      } else {
        // vertical lip face
        const a = at(i, 0), b = at(i + 1, 0);
        void a; void b;
      }
      for (let sg = 0; sg < 2; sg++) for (let q = 0; q < 3; q++) quadPush(wallIdx, i * 8 + sg * 4 + q, 0, 8, 1, 9, true);
      for (let sg = 0; sg < 2; sg++) quadPush(glowIdx, i * 4 + sg * 2, 0, 4, 1, 5, true);
    }
    const mk = (pos: number[], idx: number[], col?: number[], uv?: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const gn = g.toNonIndexed(); gn.computeVertexNormals();
      disposables.push(gn, g);
      return gn;
    };
    const road = new THREE.Mesh(mk(roadPos, roadIdx, undefined, roadUv), new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.78, metalness: 0.05, side: THREE.DoubleSide, envMapIntensity: 0.5 }));
    road.receiveShadow = true; group.add(road);
    // fix uv after non-indexed: we rebuilt through toNonIndexed which keeps uv. fine.
    const mat = (o?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, side: THREE.DoubleSide, ...o });
    const curb = new THREE.Mesh(mk(curbPos, curbIdx, curbCol), mat()); curb.receiveShadow = true; group.add(curb);
    group.add(new THREE.Mesh(mk(embPos, embIdx, embCol), mat({ roughness: 1 })));
    const wall = new THREE.Mesh(mk(wallPos, wallIdx, wallCol), mat({ roughness: 0.55 })); wall.castShadow = true; group.add(wall);
    group.add(new THREE.Mesh(mk(glowPos, glowIdx, glowCol), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide })));
    if (T.bridgeIdx) group.add(new THREE.Mesh(mk(girPos, girIdx, girCol), mat({ metalness: 0.4, roughness: 0.5 })));
    // road step faces (jump lips)
    const lip: Part[] = [];
    for (const e of T.stepAt) {
      const a = at(e, 0), b = at(e + 1, 0);
      const hgt = a[1] - b[1];
      const [fx, fz] = [T.fx[e % n], T.fz[e % n]];
      lip.push({ g: new THREE.BoxGeometry(HALF_W * 2 + 3, hgt + 0.3, 0.5), c: theme.road.curbA, m: M4(a[0] + fx * 1.6, (a[1] + b[1]) / 2 - 0.1, a[2] + fz * 1.6, 0, Math.atan2(fx, fz), 0) });
    }
    if (lip.length) { const lm = new THREE.Mesh(mergeParts(lip), mat()); lm.castShadow = true; group.add(lm); }
  }

  /* ----- instancing helper ----- */
  const excl = (i: number, extra = 0) => {
    for (const [a, b] of T.tunnelIdx) if (i >= a - 8 - extra && i <= b + 8 + extra) return true;
    return false;
  };
  const startZone = (s: number) => s < 120 || s > L - 150;
  // grandstand s-ranges (unwrapped); scenery is kept out of them so nothing grows in front of the crowd
  const standRanges: [number, number][] = [[L - 170, L + 130]];
  // extra grandstand sections spread around the lap (skipping tunnels, bridges, jumps and the start zone)
  const standSections: number[] = [];
  for (const u0 of [0.17, 0.33, 0.5, 0.66, 0.83]) {
    for (let k = 0; k < 4; k++) {
      const i = Math.floor(((u0 + k * 0.025) % 1) * n);
      const bad = excl(i, 16) || excl(i + 55, 16) || (T.bridgeIdx && i > T.bridgeIdx[0] - 30 && i < T.bridgeIdx[1] + 30) || [...T.stepAt].some((st) => Math.abs(st - i) < 70) || i > n * 0.9 || i < n * 0.08;
      if (!bad) { standSections.push(i); break; }
    }
  }
  for (const i of standSections) standRanges.push([i * T.ds - 14, i * T.ds + 140]);
  const inStand = (s: number) => standRanges.some(([a, b]) => (s >= a && s <= b) || (s + L >= a && s + L <= b));
  function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, items: Item[], chunks = 12, cast = false) {
    const bins: Item[][] = Array.from({ length: chunks }, () => []);
    for (const it of items) bins[Math.min(chunks - 1, Math.floor((it.s / L) * chunks))].push(it);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const b of bins) {
      if (!b.length) continue;
      const im = new THREE.InstancedMesh(geo, mat, b.length);
      b.forEach((it, k) => {
        T.place(it.s, it.d, pos);
        const yy = it.y ?? terrainY(pos.x, pos.z, Math.abs(it.d), Math.floor(it.s / T.ds) % n);
        e.set(0, it.ry, 0); q.setFromEuler(e);
        v.set(pos.x, yy, pos.z); sc.set(it.sc, it.sc, it.sc);
        m4.compose(v, q, sc);
        im.setMatrixAt(k, m4);
        im.setColorAt(k, it.tint);
      });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.castShadow = cast;
      im.matrixAutoUpdate = false;
      group.add(im);
    }
    disposables.push(geo);
  }
  const hsl = (h: number, s: number, l: number) => new THREE.Color().setHSL(h, s, l);
  const scatter = (spacing: number, dMin: number, dMax: number, make: (s: number, side: number) => Item | null) => {
    const items: Item[] = [];
    const sp = spacing / Math.sqrt(density);
    for (let s = 0; s < L; s += sp) {
      for (const side of [-1, 1]) {
        const i = Math.floor(s / T.ds);
        if (excl(i)) continue;
        if (T.bridgeIdx && i > T.bridgeIdx[0] - 6 && i < T.bridgeIdx[1] + 6) continue;
        const it = make(T.wrap(s + (r() - 0.5) * sp * 0.7), side);
        if (it && !inStand(it.s)) { it.d = side * (dMin + r() * (dMax - dMin)); items.push(it); }
      }
    }
    return items;
  };
  const stdMat = (o?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, ...o });

  /* ----- stands (grandstands) ----- */
  const crowd = crowdTexture();
  const people: { x: number; y: number; z: number; ry: number }[] = [];
  const bobU = { value: 0 };
  const standStrip = (i0: number, i1: number, sg: number, dense = true) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const wp: number[] = [], wc: number[] = [], wi: number[] = [];
    const count = i1 - i0;
    for (let j = 0; j <= count; j++) {
      const i = (i0 + j) % n;
      const base = T.py[i];
      const pts: [number, number][] = [[17.2, 0.4], [27, 9.5]];
      pts.forEach(([d, y], k) => {
        const px = T.px[i] + T.rx[i] * d * sg, pz = T.pz[i] + T.rz[i] * d * sg;
        pos.push(px, base + y, pz);
        uv.push((j * T.ds) / 8, k * 1.7);
      });
      // back wall + base skirt (solid)
      for (const [d, y] of [[17.2, -base - 1], [17.2, 0.4], [27, 9.5], [27, -base - 1]] as const) {
        wp.push(T.px[i] + T.rx[i] * d * sg, base + y, T.pz[i] + T.rz[i] * d * sg);
        wc.push(0.2, 0.22, 0.3);
      }
    }
    for (let j = 0; j < count; j++) { const b = j * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    for (let j = 0; j < count; j++) for (const q of [0, 2]) { const b = j * 4 + q; wi.push(b, b + 4, b + 1, b + 1, b + 4, b + 5); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const gn = g.toNonIndexed(); gn.computeVertexNormals();
    const m = new THREE.Mesh(gn, new THREE.MeshStandardMaterial({ map: crowd, side: THREE.DoubleSide, roughness: 1, emissiveMap: crowd, emissive: new THREE.Color(theme.night ? '#ffffff' : '#555555'), emissiveIntensity: theme.night ? 0.9 : 0.35 }));
    group.add(m);
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
    wg.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3));
    wg.setIndex(wi);
    const wgn = wg.toNonIndexed(); wgn.computeVertexNormals();
    group.add(new THREE.Mesh(wgn, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 })));
    // 3D spectators on three rows of the slope
    for (let j = 0; j < count; j += dense ? 1 : 2) {
      const i = (i0 + j) % n;
      for (let row = 0; row < (dense ? 3 : 2); row++) {
        const d = 18.4 + row * 2.6 + (r() - 0.5) * 0.5;
        const yy = T.py[i] + 0.4 + ((d - 17.2) / 9.8) * 9.1;
        const jit = (r() - 0.5) * 0.8;
        people.push({ x: T.px[i] + T.rx[i] * d * sg + T.fx[i] * jit, y: yy, z: T.pz[i] + T.rz[i] * d * sg + T.fz[i] * jit, ry: Math.atan2(T.fx[i], T.fz[i]) + (sg > 0 ? Math.PI / 2 : -Math.PI / 2) + (r() - 0.5) * 0.4 });
      }
    }
    // ad boards along the front
    const ads: Part[] = [];
    const roofs: Part[] = [];
    const flags: Part[] = [];
    for (let j = 0; j < count; j += 6) {
      const i = (i0 + j) % n;
      const ry = Math.atan2(T.fx[i], T.fz[i]);
      const d = 16.2 * sg;
      const col = ['#ff3d3d', '#ffd23a', '#3aa0ff', '#3ddc84', '#ff7ad0'][(j / 6) % 5];
      ads.push({ g: new THREE.BoxGeometry(0.3, 1.1, 14.4), c: col, m: M4(T.px[i] + T.rx[i] * d, T.py[i] + 0.6, T.pz[i] + T.rz[i] * d, 0, ry, 0) });
      const rd = 22 * sg;
      roofs.push({ g: new THREE.BoxGeometry(15, 0.4, 15), c: '#e8eaf2', m: M4(T.px[i] + T.rx[i] * rd, T.py[i] + 15.5, T.pz[i] + T.rz[i] * rd, 0, ry, 0) });
      for (const dz of [-6, 6]) {
        const pd = 27.5 * sg;
        roofs.push({ g: new THREE.BoxGeometry(0.5, 15, 0.5), c: '#b9bdca', m: M4(T.px[i] + T.rx[i] * pd + T.fx[i] * dz, T.py[i] + 8, T.pz[i] + T.rz[i] * pd + T.fz[i] * dz, 0, 0, 0) });
      }
      const fc = ['#ff3d3d', '#ffd23a', '#3aa0ff', '#3ddc84', '#ff7ad0', '#ffffff'][(j / 6 + 2) % 6];
      flags.push({ g: new THREE.BoxGeometry(0.1, 2.4, 1.4), c: fc, m: M4(T.px[i] + T.rx[i] * 18 * sg, T.py[i] + 11.5, T.pz[i] + T.rz[i] * 18 * sg, 0, ry, 0) });
    }
    if (ads.length) {
      group.add(new THREE.Mesh(mergeParts(ads), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: '#222', emissiveIntensity: 0.5 })));
      const rm = new THREE.Mesh(mergeParts(roofs), stdMat({ roughness: 0.6 })); rm.castShadow = true; group.add(rm);
      group.add(new THREE.Mesh(mergeParts(flags), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    }
  };
  {
    const startI = n - Math.floor(150 / T.ds), len = Math.floor(260 / T.ds);
    for (const sg of [-1, 1]) standStrip(startI, startI + len, sg);
    // second stands on a corner mid-lap
    const mid = Math.floor(n * 0.5);
    void mid;
    for (const i of standSections) for (const sg of [-1, 1]) standStrip(i, i + Math.floor(125 / T.ds), sg, false);
    // instanced cheering crowd (bodies + heads), bobbing in the vertex shader
    if (people.length) {
      const bodyG = mergeParts([
        { g: new THREE.BoxGeometry(0.5, 0.75, 0.32), c: '#ffffff', m: M4(0, 0.45, 0) },
      ]);
      const headG = mergeParts([{ g: new THREE.IcosahedronGeometry(0.17, 0), c: '#ffffff', m: M4(0, 1.05, 0) }]);
      const bob = (m: THREE.MeshStandardMaterial) => {
        m.onBeforeCompile = (sh) => {
          sh.uniforms.uT = bobU;
          sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float ph = instanceMatrix[3].x*0.37 + instanceMatrix[3].z*0.53; transformed.y += max(0.0, sin(uT*7.0+ph)) * 0.3 * (0.4 + 0.6*sin(ph*3.1));');
        };
        m.customProgramCacheKey = () => 'crowdbob';
        return m;
      };
      const shirts = ['#ff3b30', '#ffd60a', '#2f8bff', '#ffffff', '#30d158', '#ff5ec8', '#ff9500', '#a56bff', '#00e0d0'];
      const skins = ['#f3c9a0', '#d9a074', '#8d5a3a', '#f8d8b8'];
      const bodies = new THREE.InstancedMesh(bodyG, bob(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true })), people.length);
      const heads = new THREE.InstancedMesh(headG, bob(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true })), people.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(1.15, 1.15, 1.15);
      people.forEach((p, k) => {
        e.set(0, p.ry, 0); q.setFromEuler(e); v.set(p.x, p.y, p.z);
        m4.compose(v, q, sc); bodies.setMatrixAt(k, m4); heads.setMatrixAt(k, m4);
        bodies.setColorAt(k, new THREE.Color(shirts[Math.floor(r() * shirts.length)]));
        heads.setColorAt(k, new THREE.Color(skins[Math.floor(r() * skins.length)]));
      });
      bodies.frustumCulled = false; heads.frustumCulled = false;
      group.add(bodies, heads);
      anim.push(() => { bobU.value = performance.now() / 1000; });
    }
  }

  /* ----- gantries / banners ----- */
  {
    const names: [string, string, string][] = [
      ['TURBO MAX', '#e62b2b', '#ff8a1f'], ['APEX ENERGY', '#16a34a', '#a3e635'], ['NITRO', '#2563eb', '#22d3ee'],
      ['HYPERDRIVE', '#c026d3', '#6366f1'], ['SPARK', '#f59e0b', '#ef4444'], ['VOLT', '#0ea5e9', '#6366f1'],
    ];
    const pillars: Part[] = [];
    const count = 9;
    for (let k = 0; k < count; k++) {
      const s = ((k + 0.5) / count) * L;
      const i = Math.floor(s / T.ds);
      if (excl(i, 6) || (T.bridgeIdx && i > T.bridgeIdx[0] - 10 && i < T.bridgeIdx[1] + 10) || startZone(s)) continue;
      if (T.stepAt.size && [...T.stepAt].some((e) => Math.abs(e - i) < 25)) continue;
      T.place(s, 0, pos);
      const ry = Math.atan2(pos.hx, pos.hz);
      const nm = names[k % names.length];
      const bt = bannerTexture(nm[0], nm[1], nm[2], 'OFFICIAL PARTNER');
      const bm = new THREE.Mesh(new THREE.PlaneGeometry(24, 4.5), new THREE.MeshBasicMaterial({ map: bt, side: THREE.DoubleSide, toneMapped: false }));
      bm.position.set(pos.x, pos.y + 11.2, pos.z); bm.rotation.y = ry + Math.PI; group.add(bm);
      for (const sg of [-1, 1]) {
        T.place(s, sg * 13.4, pos);
        pillars.push({ g: new THREE.BoxGeometry(1, 12.5, 1), c: '#2a2e3c', m: M4(pos.x, pos.y + 5.5, pos.z, 0, ry, 0) });
      }
      T.place(s, 0, pos);
      pillars.push({ g: new THREE.BoxGeometry(27, 0.8, 1.2), c: nm[1], m: M4(pos.x, pos.y + 8.7, pos.z, 0, ry, 0) });
      pillars.push({ g: new THREE.BoxGeometry(27, 0.5, 1.2), c: '#20232f', m: M4(pos.x, pos.y + 13.7, pos.z, 0, ry, 0) });
    }
    if (pillars.length) group.add(new THREE.Mesh(mergeParts(pillars), stdMat({ roughness: 0.5 })));
    // start / finish
    T.place(0, 0, pos);
    const ry0 = Math.atan2(pos.hx, pos.hz);
    const sf = new THREE.Mesh(new THREE.PlaneGeometry(30, 6), new THREE.MeshBasicMaterial({ map: bannerTexture('START / FINISH', '#111827', '#374151', 'VELOCITY RUSH GRAND PRIX'), side: THREE.DoubleSide, toneMapped: false }));
    sf.position.set(pos.x, pos.y + 12, pos.z); sf.rotation.y = ry0 + Math.PI; group.add(sf);
    const gp: Part[] = [];
    for (const sg of [-1, 1]) { T.place(0, sg * 14.6, pos); gp.push({ g: new THREE.BoxGeometry(1.6, 15, 1.6), c: '#e8eaf2', m: M4(pos.x, pos.y + 6.5, pos.z, 0, ry0, 0) }); }
    T.place(0, 0, pos);
    gp.push({ g: new THREE.BoxGeometry(32, 1.2, 1.8), c: '#e62b2b', m: M4(pos.x, pos.y + 15.4, pos.z, 0, ry0, 0) });
    gp.push({ g: new THREE.BoxGeometry(32, 0.6, 1.8), c: '#20232f', m: M4(pos.x, pos.y + 8.7, pos.z, 0, ry0, 0) });
    group.add(new THREE.Mesh(mergeParts(gp), stdMat({ roughness: 0.4 })));
    const ct = checkerTexture(); ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.repeat.set(1, 1);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2, 2.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ct, transparent: true, opacity: 0.95 }));
    line.position.set(pos.x, pos.y + 0.04, pos.z); line.rotation.y = ry0 + Math.PI / 2 * 0; line.rotation.set(0, ry0, 0);
    line.geometry.rotateY(Math.PI / 2);
    group.add(line);
  }

  /* ----- boost pads ----- */
  const padMeshes: THREE.Mesh[] = [];
  {
    const pt = padTexture(theme.night ? '#2ff0ff' : '#ffd23a');
    for (const pd of T.pads) {
      const [a, b, f] = T.idx(pd.s);
      void a; void b; void f;
      T.place(pd.s, pd.d, pos);
      const ry = Math.atan2(pos.hx, pos.hz);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: pt, transparent: true, toneMapped: false, depthWrite: false }));
      m.position.set(pos.x, pos.y + 0.06, pos.z);
      // tilt with slope
      const sl = Math.atan(T.slopeAt(pd.s));
      m.rotation.order = 'YXZ'; m.rotation.y = ry; m.rotation.x = -sl;
      m.renderOrder = 3;
      group.add(m); padMeshes.push(m);
    }
    anim.push(() => {
      const t = performance.now() / 1000;
      for (const m of padMeshes) (m.material as THREE.MeshBasicMaterial).opacity = 0.7 + 0.3 * Math.sin(t * 6);
    });
  }

  /* ----- bridge structures ----- */
  if (T.bridgeIdx) {
    const [a, b] = T.bridgeIdx;
    const piers: Item[] = [];
    const arcs: Part[] = [];
    for (let i = a; i <= b; i += 9) {
      T.place(i * T.ds, 0, pos);
      const ry = Math.atan2(pos.hx, pos.hz);
      piers.push({ s: i * T.ds, d: 0, sc: 1, ry, tint: new THREE.Color('#ffffff'), y: -4 });
      piers[piers.length - 1].sc = pos.y + 4 - 2.4;
    }
    const pg = new THREE.BoxGeometry(16, 1, 2.6).translate(0, 0.5, 0);
    const pgm = mergeParts([{ g: pg, c: theme.id === 'lava' ? '#3a2a2e' : '#cfd6e2' }]);
    // per-instance Y scaling needs custom compose
    const im = new THREE.InstancedMesh(pgm, stdMat({ roughness: 0.6 }), piers.length);
    const m4 = new THREE.Matrix4();
    piers.forEach((it, k) => { T.place(it.s, 0, pos); m4.compose(new THREE.Vector3(pos.x, -4, pos.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, it.ry, 0)), new THREE.Vector3(1, it.sc, 1)); im.setMatrixAt(k, m4); im.setColorAt(k, it.tint); });
    im.computeBoundingSphere(); group.add(im);
    const arcCol = theme.id === 'lava' ? '#ff6a1a' : '#e8383d';
    for (let i = a + 4; i <= b - 4; i += 14) {
      T.place(i * T.ds, 0, pos);
      const ry = Math.atan2(pos.hx, pos.hz);
      arcs.push({ g: new THREE.TorusGeometry(HALF_W + 2.4, 0.4, 5, 14, Math.PI), c: arcCol, m: M4(pos.x, pos.y, pos.z, 0, ry, 0) });
    }
    if (arcs.length) group.add(new THREE.Mesh(mergeParts(arcs), stdMat({ roughness: 0.4, metalness: 0.3 })));
  }

  /* ----- tunnels ----- */
  const tunnelLights: THREE.InstancedMesh[] = [];
  for (const [ta, tb] of T.tunnelIdx) {
    const SEG = 14, HW = 12.4, HH = 8.4;
    const make = (scale: number, inward: boolean, colA: THREE.Color, colB: THREE.Color) => {
      const pos2: number[] = [], col: number[] = [], idx: number[] = [];
      for (let i = ta; i <= tb; i++) {
        const k = i % n;
        for (let s = 0; s <= SEG; s++) {
          const ang = (s / SEG) * Math.PI;
          const d = -Math.cos(ang) * HW * scale, y = Math.sin(ang) * HH * scale;
          pos2.push(T.px[k] + T.rx[k] * d, T.py[k] + y + (s === 0 || s === SEG ? -1.5 : 0), T.pz[k] + T.rz[k] * d);
          const c = (Math.floor(i / 4) % 2 ? colA : colB);
          col.push(c.r, c.g, c.b);
        }
      }
      const rowN = SEG + 1;
      for (let i = 0; i < tb - ta; i++) for (let s = 0; s < SEG; s++) {
        const a0 = i * rowN + s, b0 = a0 + 1, c0 = a0 + rowN, d0 = c0 + 1;
        if (inward) idx.push(a0, b0, c0, b0, d0, c0); else idx.push(a0, c0, b0, b0, c0, d0);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos2, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      const gn = g.toNonIndexed(); gn.computeVertexNormals(); return gn;
    };
    const inCol = theme.night ? ['#2a2540', '#1c1830'] : ['#8c92a0', '#777d8c'];
    group.add(new THREE.Mesh(make(1, true, new THREE.Color(inCol[0]), new THREE.Color(inCol[1])), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide, emissive: new THREE.Color(theme.night ? '#18103a' : '#2a2c36'), emissiveIntensity: 0.6 })));
    const outCol = theme.id === 'pass' ? ['#7d8570', '#6c7462'] : ['#555a68', '#4a4f5c'];
    const ext = new THREE.Mesh(make(1.28, false, new THREE.Color(outCol[0]), new THREE.Color(outCol[1])), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, side: THREE.DoubleSide }));
    ext.castShadow = false; group.add(ext);
    // ceiling lights + wall strips
    const strips: Part[] = [];
    for (let i = ta + 2; i < tb; i += 4) {
      const k = i % n, ry = Math.atan2(T.fx[k], T.fz[k]);
      strips.push({ g: new THREE.BoxGeometry(7, 0.18, 1.2), c: '#ffffff', m: M4(T.px[k], T.py[k] + HH - 0.5, T.pz[k], 0, ry, 0) });
    }
    const lm = new THREE.Mesh(mergeParts(strips), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: theme.night ? '#ff4fd0' : '#fff2c4' }));
    group.add(lm);
    const side: Part[] = [];
    for (let i = ta + 1; i < tb; i += 2) {
      const k = i % n;
      for (const sg of [-1, 1]) {
        side.push({ g: new THREE.BoxGeometry(0.2, 0.3, 2.0), c: '#ffffff', m: M4(T.px[k] + T.rx[k] * sg * (HW - 0.6), T.py[k] + 2.4, T.pz[k] + T.rz[k] * sg * (HW - 0.6), 0, Math.atan2(T.fx[k], T.fz[k]), 0) });
      }
    }
    const sm = new THREE.Mesh(mergeParts(side), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: theme.night ? '#2ff0ff' : '#ffb347' }));
    group.add(sm);
    // portal frames
    for (const i of [ta, tb]) {
      const k = i % n, ry = Math.atan2(T.fx[k], T.fz[k]);
      const portal = new THREE.Mesh(new THREE.TorusGeometry(HW + 0.5, 0.9, 6, 20, Math.PI), new THREE.MeshStandardMaterial({ color: theme.road.curbA, emissive: theme.road.curbA, emissiveIntensity: theme.night ? 1.2 : 0.3, roughness: 0.5 }));
      portal.position.set(T.px[k], T.py[k] - 0.5, T.pz[k]); portal.rotation.y = ry; group.add(portal);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 2), new THREE.MeshBasicMaterial({ map: bannerTexture(theme.id === 'neon' ? 'NEON TUNNEL' : 'HEADLIGHTS ON', '#0f172a', theme.road.curbA), side: THREE.DoubleSide, toneMapped: false }));
      sign.position.set(T.px[k], T.py[k] + HH + 1.8, T.pz[k]); sign.rotation.y = ry + Math.PI; group.add(sign);
    }
  }

  /* ----- theme scenery ----- */
  const tint = (c: THREE.Color | string) => new THREE.Color(c as THREE.ColorRepresentation);
  const rYaw = () => r() * Math.PI * 2;
  const crowdSp = (s: number) => startZone(s);
  const winMats: THREE.MeshStandardMaterial[] = [];
  const buildingBatch = (items: { w: number; h: number; dep: number }[], nightBoost: number, base: string, seed: number) => {
    void items; void nightBoost; void base; void seed;
  };
  void buildingBatch;
  const cityKits = new Map<string, CityKit>();
  function addBuildings(sMin: number, sMax: number, dMin: number, dMax: number, hMin: number, hMax: number, spacing: number, palette: string[], far = false, style: KitStyle = 'city') {
    void sMin; void sMax;
    const key = `${style}-${hMin}-${hMax}`;
    let kit = cityKits.get(key);
    if (!kit) { kit = new CityKit(theme.night, 31 + Math.floor(hMin) + style.length, hMin, hMax, far ? 6 : style === 'city' ? 10 : 8, undefined, !far, style); cityKits.set(key, kit); }
    const items: { x: number; y: number; z: number; ry: number; tint: THREE.Color; kind?: number }[] = [];
    const sp = (spacing * 1.15) / Math.sqrt(density);
    for (let s = r() * sp; s < L; s += sp) for (const side of [-1, 1]) {
      const i = Math.floor(s / T.ds);
      if (excl(i, 6) || (!far && (startZone(s) || inStand(s)))) continue;
      if (T.bridgeIdx && i > T.bridgeIdx[0] - 6 && i < T.bridgeIdx[1] + 6) continue;
      const d = side * (dMin + 14 + r() * (dMax - dMin));
      T.place(s, d, pos);
      const ry = Math.atan2(pos.hx, pos.hz) + (r() < 0.5 ? 0 : Math.PI);
      items.push({ x: pos.x, y: terrainY(pos.x, pos.z, Math.abs(d), i % n) - 0.5, z: pos.z, ry, tint: tint(palette[Math.floor(r() * palette.length)]), kind: Math.floor(r() * 64) });
    }
    kit.spawn(group, items);
  }

  const palettes = {
    bright: ['#ffe0d8', '#fff2cc', '#d8efff', '#dcfae6', '#ffffff', '#fbe0f4'],
    night: ['#8a7aff', '#ff6ad0', '#6af4ff', '#ffffff', '#ffb347'],
    grey: ['#c7ccd8', '#e8ebf2', '#aeb6c8', '#d5dae6'],
  };
  const lampGeo = geoLib.lamp();
  const lampHeadGeo = geoLib.lampHead();
  const addLamps = (color: string, spacing: number) => {
    const items = scatter(spacing, 12.6, 12.8, (s, side) => (startZone(s) ? null : { s, d: 0, sc: 1, ry: 0, tint: tint('#ffffff'), y: undefined }));
    // lamps need a heading and per-side facing: build custom
    const heads: Part[] = [], poles: Part[] = [];
    for (const it of items) {
      T.place(it.s, it.d, pos);
      const side = Math.sign(it.d);
      const ry = Math.atan2(pos.hx, pos.hz) + (side > 0 ? Math.PI / 2 : -Math.PI / 2) * 1 + Math.PI * 0;
      const yy = pos.y;
      poles.push({ g: lampGeo, c: '#ffffff', m: M4(pos.x, yy, pos.z, 0, ry, 0) });
      heads.push({ g: lampHeadGeo, c: '#ffffff', m: M4(pos.x, yy, pos.z, 0, ry, 0) });
    }
    if (!poles.length) return;
    // merge in chunks to keep geometry reasonable
    const chunk = 80;
    for (let i = 0; i < poles.length; i += chunk) {
      group.add(new THREE.Mesh(mergeParts(poles.slice(i, i + chunk)), stdMat({ roughness: 0.5, metalness: 0.4 })));
      group.add(new THREE.Mesh(mergeParts(heads.slice(i, i + chunk)), new THREE.MeshBasicMaterial({ vertexColors: true, color, toneMapped: false })));
    }
  };

  const treeTint = (palette: string[]) => () => tint(palette[Math.floor(r() * palette.length)]);

  switch (theme.id) {
    case 'metro': {
      addBuildings(0, L, 26, 90, 40, 140, 30, palettes.bright);
      addBuildings(0, L, 120, 260, 80, 220, 55, palettes.grey, true);
      const tt = treeTint(['#58c04a', '#7ed957', '#ff7ab6', '#3fa34d', '#ffd24a', '#8fe06a']);
      instanced(geoLib.treeRound(), stdMat({ roughness: 0.9 }), scatter(26, 15, 40, (s) => ({ s, d: 0, sc: 0.9 + r() * 0.9, ry: rYaw(), tint: tt() })), 12, false);
      addLamps('#fff2c4', 60);
      instanced(geoLib.balloon(), stdMat({ roughness: 0.6 }), scatter(260, 30, 70, (s) => ({ s, d: 0, sc: 1.4, ry: rYaw(), tint: hsl(r(), 0.85, 0.55), y: 14 + r() * 8 })), 8);
      break;
    }
    case 'coast': {
      const tt = treeTint(['#ffffff', '#e8ffe0']);
      void tt;
      instanced(geoLib.palm(), stdMat({ roughness: 0.9 }), scatter(22, 15, 38, (s) => ({ s, d: 0, sc: 0.9 + r() * 0.6, ry: rYaw(), tint: tint('#ffffff') })), 12);
      instanced(geoLib.treeRound(), stdMat({ roughness: 0.9 }), scatter(45, 20, 60, (s) => ({ s, d: 0, sc: 1 + r(), ry: rYaw(), tint: tint(['#58c04a', '#7ed957', '#4fb06a'][Math.floor(r() * 3)]) })), 12);
      instanced(geoLib.house(), stdMat({ roughness: 0.8 }), scatter(60, 26, 70, (s) => ({ s, d: 0, sc: 1.2 + r() * 0.8, ry: rYaw(), tint: tint(['#ffffff', '#ffe8c8', '#d8f0ff', '#ffd0d0'][Math.floor(r() * 4)]) })), 12);
      instanced(geoLib.rock(), stdMat({ roughness: 1 }), scatter(50, 14, 30, (s) => ({ s, d: 0, sc: 0.8 + r() * 1.2, ry: rYaw(), tint: tint('#a8a49a') })), 12);
      addLamps('#fff6dc', 70);
      // sailboats on the open sea
      const boats: Item[] = [];
      for (let k = 0; k < 28; k++) {
        const a = r() * Math.PI * 2, rr = SC * (1.6 + r() * 1.2);
        boats.push({ s: 0, d: 0, sc: 1.6 + r(), ry: rYaw(), tint: tint(['#ffffff', '#ffe08a', '#bfe0ff'][k % 3]), y: -1.1 });
        (boats[k] as Item & { wx: number; wz: number }).wx = Math.cos(a) * rr * theme.shape.sx;
        (boats[k] as Item & { wx: number; wz: number }).wz = Math.sin(a) * rr * theme.shape.sz;
      }
      const sailG = geoLib.sail();
      const sm = new THREE.InstancedMesh(sailG, stdMat({ roughness: 0.6 }), boats.length);
      const m4 = new THREE.Matrix4();
      boats.forEach((b, k) => {
        const bb = b as Item & { wx: number; wz: number };
        m4.compose(new THREE.Vector3(bb.wx, -1.1, bb.wz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, bb.ry, 0)), new THREE.Vector3(b.sc, b.sc, b.sc));
        sm.setMatrixAt(k, m4); sm.setColorAt(k, b.tint);
      });
      sm.computeBoundingSphere(); group.add(sm);
      addBuildings(0, L, 120, 200, 18, 40, 90, palettes.bright, true);
      // seaside town close to the road: pastel houses with terracotta roofs, awnings, and a few hotels
      addBuildings(0, L, 16, 52, 0, 0, 34, ['#ffffff', '#fff2e0', '#e8f4ff', '#ffe8e8'], false, 'coast');
      break;
    }
    case 'pass': {
      instanced(geoLib.pine(), stdMat({ roughness: 0.9 }), scatter(14, 14, 55, (s) => ({ s, d: 0, sc: 0.8 + r() * 1.1, ry: rYaw(), tint: tint(['#3f7a44', '#2f6a3c', '#4a8a4c', '#5a9a52'][Math.floor(r() * 4)]) })), 12);
      instanced(geoLib.rock(), stdMat({ roughness: 1 }), scatter(26, 13.5, 30, (s) => ({ s, d: 0, sc: 0.8 + r() * 1.8, ry: rYaw(), tint: tint(['#8a8a90', '#7a7a80', '#9a948a'][Math.floor(r() * 3)]) })), 12);
      addLamps('#ffd8a0', 90);
      // alpine chalets and lodges with snow-capped roofs and lit windows
      addBuildings(0, L, 18, 70, 0, 0, 50, ['#ffffff'], false, 'alpine');
      break;
    }
    case 'lava': {
      instanced(geoLib.basalt(), stdMat({ roughness: 1 }), scatter(26, 15, 50, (s) => ({ s, d: 0, sc: 0.8 + r() * 1.3, ry: rYaw(), tint: tint(['#4a3a3a', '#3a2c2c', '#5a4040'][Math.floor(r() * 3)]) })), 12);
      instanced(geoLib.spire(), stdMat({ roughness: 1 }), scatter(60, 40, 140, (s) => ({ s, d: 0, sc: 0.8 + r() * 1.8, ry: rYaw(), tint: tint(['#3a2220', '#2a1a1a', '#4a2a24'][Math.floor(r() * 3)]) })), 12);
      instanced(geoLib.rock(), stdMat({ roughness: 1 }), scatter(22, 13.5, 28, (s) => ({ s, d: 0, sc: 0.6 + r() * 1.4, ry: rYaw(), tint: tint('#4a2c28') })), 12);
      // fire pillars glow
      // volcanic forge complexes: dark furnace halls, glowing mouths, tall stacks with fire
      addBuildings(0, L, 14, 70, 0, 0, 64, ['#ffffff'], false, 'forge');
      instanced(new THREE.ConeGeometry(1.2, 6, 5).translate(0, 3, 0), new THREE.MeshBasicMaterial({ color: '#ff8a2a', toneMapped: false }), scatter(90, 16, 30, (s) => ({ s, d: 0, sc: 0.8 + r(), ry: 0, tint: tint('#ffb060') })), 12);
      break;
    }
    case 'neon': {
      addBuildings(0, L, 24, 80, 60, 180, 26, palettes.night);
      addBuildings(0, L, 110, 260, 120, 300, 40, palettes.night, true);
      addLamps('#ff4fd0', 40);
      // neon arches
      const arcs: Part[] = [];
      for (let s = 140; s < L - 160; s += 170) {
        const i = Math.floor(s / T.ds);
        if (excl(i, 10)) continue;
        T.place(s, 0, pos);
        const ry = Math.atan2(pos.hx, pos.hz);
        arcs.push({ g: new THREE.TorusGeometry(HALF_W + 3, 0.35, 5, 16, Math.PI), c: Math.floor(s / 170) % 2 ? '#ff2fa8' : '#2ff0ff', m: M4(pos.x, pos.y, pos.z, 0, ry, 0) });
      }
      if (arcs.length) group.add(new THREE.Mesh(mergeParts(arcs), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
      // billboards
      const nm: [string, string, string][] = [['NEON CITY', '#ff2fa8', '#6a2fff'], ['CYBER', '#2ff0ff', '#2f6aff'], ['SAKURA', '#ff6ad0', '#ffb347']];
      nm.forEach((n3, k) => {
        const bt = bannerTexture(n3[0], n3[1], n3[2]);
        for (let s = 220 + k * 240; s < L - 200; s += 760) {
          const i = Math.floor(s / T.ds);
          if (excl(i, 12)) continue;
          T.place(s, -(30 + k * 4), pos);
          const bm = new THREE.Mesh(new THREE.PlaneGeometry(26, 5), new THREE.MeshBasicMaterial({ map: bt, side: THREE.DoubleSide, toneMapped: false }));
          bm.position.set(pos.x, pos.y + 20, pos.z); bm.rotation.y = Math.atan2(pos.hx, pos.hz) + 0.9; group.add(bm);
        }
      });
      break;
    }
  }

  /* ----- clouds & backdrop ----- */
  if (!theme.night) {
    const cl = scatter(1, 0, 0, () => null);
    void cl;
    const cg = geoLib.cloud();
    const cm = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ vertexColors: true, color: theme.id === 'lava' ? '#5a2018' : '#ffffff', transparent: true, opacity: theme.id === 'lava' ? 0.55 : 0.92, fog: false }), 26);
    const m4 = new THREE.Matrix4();
    for (let k = 0; k < 26; k++) {
      const a = r() * Math.PI * 2, rr = 500 + r() * 1400;
      m4.compose(new THREE.Vector3(Math.cos(a) * rr, 140 + r() * 120, Math.sin(a) * rr), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6, 0)), new THREE.Vector3(1.4, 1.4, 1.4));
      cm.setMatrixAt(k, m4);
    }
    cm.frustumCulled = false;
    const cloudG = new THREE.Group(); cloudG.add(cm); group.add(cloudG);
    anim.push((dt) => { cloudG.rotation.y += dt * 0.004; });
  }
  {
    // mountain ring
    const mg = geoLib.mountain();
    const cnt = 42;
    const mm = new THREE.InstancedMesh(mg, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }), cnt);
    const cols: Record<string, string[]> = {
      metro: ['#8fa4c8', '#7e96c0', '#a4b4d0'], coast: ['#9fb6d8', '#8fa8cc'], pass: ['#8a93a6', '#a3adc0', '#e8eef8'], lava: ['#3a1210', '#4a1a14', '#2a0c0c'], neon: ['#2a1a5a', '#3a1a6a', '#1a1040'],
    };
    const palette = cols[theme.id];
    const m4 = new THREE.Matrix4();
    for (let k = 0; k < cnt; k++) {
      const a = (k / cnt) * Math.PI * 2 + r() * 0.1, rr = 1500 + r() * 300;
      const h = (theme.id === 'pass' ? 340 : 200) * (0.5 + r()), w = h * (1.4 + r());
      m4.compose(new THREE.Vector3(Math.cos(a) * rr, -10, Math.sin(a) * rr), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6, 0)), new THREE.Vector3(w, h, w));
      mm.setMatrixAt(k, m4); mm.setColorAt(k, tint(palette[k % palette.length]));
    }
    mm.frustumCulled = false; group.add(mm);
    if (theme.id === 'lava') {
      const v = new THREE.Mesh(new THREE.ConeGeometry(120, 210, 8, 1, true), new THREE.MeshBasicMaterial({ color: '#ff7a2a', toneMapped: false, fog: false }));
      v.position.set(900, 90, -1000); group.add(v);
      const vl = new THREE.Mesh(new THREE.SphereGeometry(44, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd27a', toneMapped: false, fog: false }));
      vl.position.set(900, 192, -1000); group.add(vl);
    }
  }
  void anim; void crowdSp; void winMats;

  return {
    group,
    padMeshes,
    tunnelLights,
    update(dt, cam) { for (const f of anim) f(dt, cam); },
    dispose() {
      disposeTree(group);
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function buildSky(theme: ThemeDef) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(theme.sky.top) }, mid: { value: new THREE.Color(theme.sky.mid) }, bot: { value: new THREE.Color(theme.sky.bottom) },
      sunDir: { value: new THREE.Vector3(...theme.light.dir).normalize() }, sunCol: { value: new THREE.Color(theme.sky.sun ?? '#ffffff') }, night: { value: theme.night ? 1 : 0 },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 sunDir; uniform vec3 sunCol; uniform float night;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      void main(){
        float y = vP.y;
        vec3 c = y > 0.0 ? mix(mid, top, pow(clamp(y,0.0,1.0), 0.6)) : mix(mid, bot, clamp(-y*3.0,0.0,1.0));
        c = mix(bot, c, smoothstep(-0.05, 0.35, y));
        float sd = max(dot(normalize(vP), sunDir), 0.0);
        c += sunCol * (pow(sd, 600.0) * 3.0 + pow(sd, 18.0) * 0.35);
        if (night > 0.5) { vec2 g = floor(vP.xz / max(0.05, y+0.2) * 90.0); float s = step(0.9965, h(g)) * smoothstep(0.1, 0.5, y); c += vec3(s); }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 16), mat);
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}
