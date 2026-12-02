export type ThemeId = 'metro' | 'coast' | 'pass' | 'lava' | 'neon';

export interface ThemeDef {
  id: ThemeId;
  name: string;
  tagline: string;
  difficultyLabel: string;
  night: boolean;
  sky: { top: string; mid: string; bottom: string; sun?: string };
  fog: { color: string; near: number; far: number };
  light: { sun: string; sunI: number; amb: string; ambI: number; dir: [number, number, number] };
  ground: { base: string; accent: string };
  road: { color: string; line: string; curbA: string; curbB: string; glow?: string };
  shape: { R: number; sx: number; sz: number; h: [number, number, number][]; rot: number };
  height: { base: number; amp: number; f1: number; f2: number; p: number };
  tunnels: [number, number][];
  bridge: [number, number] | null;
  jumps: number[];
  boosts: number[];
  bloom: number;
  music: { bpm: number; root: number; mode: number[]; lead: OscillatorType };
  water?: string;
  lava?: boolean;
  exposure: number;
}

export const THEMES: ThemeDef[] = [
  {
    id: 'metro', name: 'Metro Sprint', tagline: 'Downtown circuit at golden hour', difficultyLabel: 'Easy',
    night: false,
    sky: { top: '#3f7fe0', mid: '#9cc8ff', bottom: '#ffd9a8', sun: '#fff2c4' },
    fog: { color: '#c8defa', near: 160, far: 900 },
    light: { sun: '#fff0cf', sunI: 3.1, amb: '#8fb0e0', ambI: 0.9, dir: [-0.5, 0.75, 0.4] },
    ground: { base: '#6fae4b', accent: '#9bc86a' },
    road: { color: '#3b3f4c', line: '#f2f4f8', curbA: '#e8383d', curbB: '#f6f6f6' },
    shape: { R: 330, sx: 1.35, sz: 0.95, h: [[2, 0.12, 0.4], [3, 0.1, 1.7], [5, 0.06, 2.9]], rot: 0.2 },
    height: { base: 1.4, amp: 2.2, f1: 2, f2: 5, p: 0.7 },
    tunnels: [], bridge: null, jumps: [0.46], boosts: [0.12, 0.33, 0.62, 0.84],
    bloom: 0.18, music: { bpm: 126, root: 57, mode: [0, 2, 4, 7, 9], lead: 'square' }, exposure: 1.0,
  },
  {
    id: 'coast', name: 'Azure Coast', tagline: 'Seaside run across the grand bridge', difficultyLabel: 'Medium',
    night: false,
    sky: { top: '#2a86e8', mid: '#8fd0ff', bottom: '#f7efd8', sun: '#fffbe8' },
    fog: { color: '#bfe0f8', near: 260, far: 1500 },
    light: { sun: '#ffeccc', sunI: 3.9, amb: '#8fbbf0', ambI: 0.62, dir: [0.6, 0.55, -0.3] },
    ground: { base: '#83bb55', accent: '#e8d9a0' },
    road: { color: '#454957', line: '#ffffff', curbA: '#1f7fd6', curbB: '#fafafa' },
    shape: { R: 350, sx: 1.5, sz: 0.85, h: [[2, 0.1, 2.2], [3, 0.12, 0.3], [4, 0.07, 4.1]], rot: 0.9 },
    height: { base: 1.6, amp: 1.6, f1: 3, f2: 6, p: 2.1 },
    tunnels: [], bridge: [0.52, 0.72], jumps: [0.2], boosts: [0.08, 0.4, 0.88],
    bloom: 0.2, music: { bpm: 118, root: 62, mode: [0, 2, 4, 5, 7, 9, 11], lead: 'triangle' }, water: '#1f8fd8', exposure: 0.8,
  },
  {
    id: 'pass', name: 'Granite Pass', tagline: 'Alpine tunnels and high-speed sweepers', difficultyLabel: 'Medium',
    night: false,
    sky: { top: '#3d6cae', mid: '#a4c4e8', bottom: '#f4e6d0', sun: '#fff0d0' },
    fog: { color: '#c3d2e8', near: 240, far: 1300 },
    light: { sun: '#ffe6bc', sunI: 3.6, amb: '#9db4d8', ambI: 0.6, dir: [0.3, 0.5, 0.6] },
    ground: { base: '#6a8a52', accent: '#8e9a7a' },
    road: { color: '#3a3d45', line: '#ffd23a', curbA: '#ff8a1f', curbB: '#f2f2f2' },
    shape: { R: 340, sx: 1.2, sz: 1.1, h: [[2, 0.14, 1.1], [3, 0.12, 2.4], [4, 0.09, 0.6]], rot: 1.7 },
    height: { base: 2.5, amp: 3.8, f1: 2, f2: 4, p: 0.2 },
    tunnels: [[0.14, 0.27], [0.6, 0.72]], bridge: null, jumps: [0.44], boosts: [0.06, 0.34, 0.5, 0.86],
    bloom: 0.2, music: { bpm: 112, root: 55, mode: [0, 3, 5, 7, 10], lead: 'sawtooth' }, exposure: 0.85,
  },
  {
    id: 'lava', name: 'Lava Canyon', tagline: 'Molten rivers under a burning sky', difficultyLabel: 'Hard',
    night: false,
    sky: { top: '#3a0c10', mid: '#c0391a', bottom: '#ff9a3a', sun: '#ffd27a' },
    fog: { color: '#a8381c', near: 90, far: 620 },
    light: { sun: '#ffb070', sunI: 2.3, amb: '#ff7a40', ambI: 0.85, dir: [-0.4, 0.5, -0.5] },
    ground: { base: '#2a1210', accent: '#ff5a14' },
    road: { color: '#2b2a30', line: '#ffb43a', curbA: '#ff4a14', curbB: '#2a2a2a', glow: '#ff6a1a' },
    shape: { R: 320, sx: 1.4, sz: 1.0, h: [[2, 0.16, 2.6], [3, 0.13, 0.9], [5, 0.08, 3.3]], rot: 2.5 },
    height: { base: 2.0, amp: 3.0, f1: 3, f2: 5, p: 1.3 },
    tunnels: [], bridge: [0.3, 0.42], jumps: [0.66, 0.9], boosts: [0.1, 0.5, 0.78],
    bloom: 0.45, music: { bpm: 138, root: 52, mode: [0, 1, 4, 5, 7, 8], lead: 'sawtooth' }, lava: true, exposure: 1.05,
  },
  {
    id: 'neon', name: 'Neon Nights', tagline: 'Rain-lit megacity after dark', difficultyLabel: 'Expert',
    night: true,
    sky: { top: '#050818', mid: '#2a1060', bottom: '#d0307a', sun: '#ff7ad0' },
    fog: { color: '#1c0b3d', near: 90, far: 700 },
    light: { sun: '#9a7aff', sunI: 1.1, amb: '#5a48c0', ambI: 0.9, dir: [0.3, 0.8, -0.4] },
    ground: { base: '#0b0a1c', accent: '#1a1240' },
    road: { color: '#16161f', line: '#6af4ff', curbA: '#ff2fa8', curbB: '#2ff0ff', glow: '#ff2fa8' },
    shape: { R: 340, sx: 1.3, sz: 1.0, h: [[2, 0.13, 0.2], [3, 0.12, 2.0], [4, 0.1, 1.0]], rot: 3.4 },
    height: { base: 1.6, amp: 2.4, f1: 2, f2: 5, p: 2.8 },
    tunnels: [[0.7, 0.8]], bridge: null, jumps: [0.28], boosts: [0.08, 0.42, 0.56, 0.9],
    bloom: 0.75, music: { bpm: 132, root: 57, mode: [0, 3, 5, 7, 10], lead: 'sawtooth' }, exposure: 1.1,
  },
];

export const THEME_BY_ID = Object.fromEntries(THEMES.map((t) => [t.id, t])) as Record<ThemeId, ThemeDef>;
