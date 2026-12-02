import * as THREE from 'three';
import type { ThemeDef } from './themes';

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
}
function tex(c: HTMLCanvasElement, repeat = false, srgb = true, nearest = false) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (nearest) { t.magFilter = THREE.NearestFilter; }
  t.anisotropy = 8;
  return t;
}

/** v runs along the track, tiled every 12 m */
export function roadTexture(t: ThemeDef) {
  const [c, g] = canvas(256, 512);
  const r = rng(7);
  g.fillStyle = t.road.color; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 5000; i++) {
    const v = Math.floor(r() * 40);
    g.fillStyle = `rgba(${v > 20 ? 255 : 0},${v > 20 ? 255 : 0},${v > 20 ? 255 : 0},${0.02 + r() * 0.05})`;
    g.fillRect(r() * 256, r() * 512, 1 + r() * 2, 1 + r() * 2);
  }
  // tyre marks darker band in racing line
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(48, 0, 34, 512); g.fillRect(172, 0, 34, 512);
  g.fillStyle = t.road.line;
  g.fillRect(8, 0, 6, 512); g.fillRect(242, 0, 6, 512);
  g.fillStyle = t.night ? 'rgba(106,244,255,0.9)' : 'rgba(255,255,255,0.9)';
  for (const x of [85, 171]) { g.fillRect(x - 3, 40, 6, 170); g.fillRect(x - 3, 296, 6, 170); }
  if (t.road.glow) {
    g.fillStyle = t.road.glow; g.globalAlpha = 0.35; g.fillRect(14, 0, 3, 512); g.fillRect(239, 0, 3, 512); g.globalAlpha = 1;
  }
  const tx = tex(c, true);
  tx.wrapS = THREE.ClampToEdgeWrapping;
  return tx;
}

export function windowTexture(night: boolean, base: string, seed = 1) {
  const [c, g] = canvas(128, 256);
  const r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, 128, 256);
  const cols = 6, rows = 16;
  const lit = night ? ['#ffd37a', '#7af0ff', '#ff6ad0', '#ffffff', '#ffb347'] : ['#a8d4ff', '#8fc0f0', '#c6e4ff'];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const on = night ? r() > 0.45 : true;
    g.fillStyle = on ? lit[Math.floor(r() * lit.length)] : night ? '#14122a' : '#6f94c4';
    g.fillRect(x * 21 + 4, y * 16 + 3, 14, 10);
  }
  return tex(c, true, true, true);
}

export function crowdTexture(seed = 3) {
  const [c, g] = canvas(128, 128);
  const r = rng(seed);
  g.fillStyle = '#4a4f66'; g.fillRect(0, 0, 128, 128);
  const cols = ['#ff3b30', '#ffd60a', '#2f8bff', '#ffffff', '#30d158', '#ff5ec8', '#ff9500', '#a56bff', '#00e0d0'];
  const skin = ['#f3c9a0', '#d9a074', '#8d5a3a', '#f8d8b8'];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const px = x * 16, py = y * 16;
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(px, py + 13, 16, 3);
    g.fillStyle = cols[Math.floor(r() * cols.length)];
    g.fillRect(px + 3, py + 7, 10, 8);
    g.fillStyle = skin[Math.floor(r() * skin.length)];
    g.fillRect(px + 5, py + 1, 6, 6);
    if (r() > 0.6) { g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(px + 5, py, 6, 2); }
    if (r() > 0.85) { g.fillStyle = '#fff'; g.fillRect(px + 12, py - 0, 2, 8); }
  }
  return tex(c, true, true, false);
}

export function bannerTexture(text: string, c1: string, c2: string, sub = '') {
  const [c, g] = canvas(1024, 192);
  const gr = g.createLinearGradient(0, 0, 1024, 0);
  gr.addColorStop(0, c1); gr.addColorStop(1, c2);
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 192);
  g.fillStyle = 'rgba(255,255,255,0.12)';
  for (let i = -2; i < 14; i++) { g.beginPath(); g.moveTo(i * 90, 0); g.lineTo(i * 90 + 40, 0); g.lineTo(i * 90 - 20, 192); g.lineTo(i * 90 - 60, 192); g.fill(); }
  g.fillStyle = '#ffffff'; g.font = 'italic 900 112px Orbitron, Arial Black, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 512, sub ? 84 : 98);
  if (sub) { g.font = '700 34px Rajdhani, Arial'; g.fillText(sub, 512, 160); }
  g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.strokeRect(4, 4, 1016, 184);
  return tex(c);
}

export function checkerTexture() {
  const [c, g] = canvas(128, 64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 8, y * 8, 8, 8); }
  const t = tex(c); t.magFilter = THREE.NearestFilter; return t;
}

export function padTexture(color: string) {
  const [c, g] = canvas(128, 256);
  g.clearRect(0, 0, 128, 256);
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, 128, 256);
  g.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    const y = 30 + i * 70;
    g.beginPath(); g.moveTo(14, y + 50); g.lineTo(64, y); g.lineTo(114, y + 50); g.lineTo(114, y + 78); g.lineTo(64, y + 28); g.lineTo(14, y + 78); g.closePath(); g.fill();
  }
  g.strokeStyle = color; g.lineWidth = 6; g.strokeRect(3, 3, 122, 250);
  return tex(c);
}

export function lavaTexture() {
  const [c, g] = canvas(256, 256);
  const r = rng(11);
  g.fillStyle = '#c4300a'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const x = r() * 256, y = r() * 256, s = 10 + r() * 38;
    const gr = g.createRadialGradient(x, y, 0, x, y, s);
    gr.addColorStop(0, r() > 0.5 ? 'rgba(255,220,90,0.9)' : 'rgba(255,130,30,0.85)');
    gr.addColorStop(1, 'rgba(255,60,10,0)');
    g.fillStyle = gr;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { g.beginPath(); g.arc(x + ox, y + oy, s, 0, 7); g.fill(); }
  }
  for (let i = 0; i < 70; i++) {
    const x = r() * 256, y = r() * 256, s = 6 + r() * 22;
    g.fillStyle = 'rgba(40,10,8,0.8)';
    g.beginPath(); g.ellipse(x, y, s, s * 0.5, r() * 3, 0, 7); g.fill();
  }
  return tex(c, true);
}

export function rippleTexture() {
  const [c, g] = canvas(256, 256);
  const r = rng(5);
  g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    const x = r() * 256, y = r() * 256, s = 4 + r() * 14;
    g.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.3)'; g.lineWidth = 1.5;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { g.beginPath(); g.ellipse(x + ox, y + oy, s, s * 0.35, 0, 0, 7); g.stroke(); }
  }
  return tex(c, true, false);
}

export function gradientMap() {
  return null;
}
