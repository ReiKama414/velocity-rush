import type { ThemeDef } from './themes';

export const HALF_W = 10;
export const WALL_D = 11.0; // collision wall distance from centreline

export interface Pad { s: number; d: number; }

const TAU = Math.PI * 2;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Track {
  theme: ThemeDef;
  n = 0;
  length = 0;
  ds = 0;
  px!: Float32Array; pz!: Float32Array; py!: Float32Array;
  fx!: Float32Array; fz!: Float32Array; // forward (unit, xz)
  rx!: Float32Array; rz!: Float32Array; // right (unit, xz)
  curv!: Float32Array; // signed, positive = turning right (rad/m)
  bank!: Float32Array; // dy per metre of lateral offset
  stepAt: Set<number> = new Set(); // quad index i -> i+1 is a vertical drop
  tunnelIdx: [number, number][] = [];
  bridgeIdx: [number, number] | null = null;
  jumpIdx: number[] = [];
  pads: Pad[] = [];
  minRadius = 1e9;

  constructor(theme: ThemeDef) {
    this.theme = theme;
    this.build();
  }

  private build() {
    const t = this.theme;
    const M = 8000;
    const dx: number[] = [], dz: number[] = [];
    for (let i = 0; i < M; i++) {
      const th = (i / M) * TAU;
      let r = 1;
      for (const [k, a, p] of t.shape.h) r += a * Math.cos(k * th + p + t.shape.rot);
      r *= t.shape.R;
      dx.push(Math.cos(th) * r * t.shape.sx);
      dz.push(Math.sin(th) * r * t.shape.sz);
    }
    const cum = [0];
    for (let i = 1; i <= M; i++) {
      const a = (i - 1) % M, b = i % M;
      cum.push(cum[i - 1] + Math.hypot(dx[b] - dx[a], dz[b] - dz[a]));
    }
    this.length = cum[M];
    const n = Math.round(this.length / 2.4);
    this.n = n;
    this.ds = this.length / n;
    const px = (this.px = new Float32Array(n)), pz = (this.pz = new Float32Array(n));
    let j = 0;
    for (let i = 0; i < n; i++) {
      const target = i * this.ds;
      while (cum[j + 1] < target) j++;
      const f = (target - cum[j]) / (cum[j + 1] - cum[j]);
      const a = j % M, b = (j + 1) % M;
      px[i] = dx[a] + (dx[b] - dx[a]) * f;
      pz[i] = dz[a] + (dz[b] - dz[a]) * f;
    }
    // light smoothing to remove resample noise
    for (let it = 0; it < 3; it++) {
      const tx = px.slice(), tz = pz.slice();
      for (let i = 0; i < n; i++) {
        const a = (i + n - 1) % n, b = (i + 1) % n;
        px[i] = (tx[a] + tx[i] * 2 + tx[b]) / 4;
        pz[i] = (tz[a] + tz[i] * 2 + tz[b]) / 4;
      }
    }
    this.fx = new Float32Array(n); this.fz = new Float32Array(n);
    this.rx = new Float32Array(n); this.rz = new Float32Array(n);
    this.curv = new Float32Array(n); this.bank = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n, b = (i + 1) % n;
      let x = px[b] - px[a], z = pz[b] - pz[a];
      const l = Math.hypot(x, z);
      x /= l; z /= l;
      this.fx[i] = x; this.fz[i] = z;
      this.rx[i] = -z; this.rz[i] = x;
    }
    for (let i = 0; i < n; i++) {
      const b = (i + 1) % n;
      const cross = this.fx[b] * this.rx[i] + this.fz[b] * this.rz[i];
      this.curv[i] = Math.asin(Math.max(-1, Math.min(1, cross))) / this.ds;
    }
    // smooth curvature
    for (let it = 0; it < 4; it++) {
      const c = this.curv.slice();
      for (let i = 0; i < n; i++) this.curv[i] = (c[(i + n - 1) % n] + 2 * c[i] + c[(i + 1) % n]) / 4;
    }
    for (let i = 0; i < n; i++) {
      const k = Math.abs(this.curv[i]);
      if (k > 1e-5) this.minRadius = Math.min(this.minRadius, 1 / k);
      this.bank[i] = -Math.max(-0.07, Math.min(0.07, this.curv[i] * 12));
    }
    this.buildHeights();
  }

  private buildHeights() {
    const t = this.theme, n = this.n;
    const y = (this.py = new Float32Array(n));
    const H = t.height;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      let h = H.base + H.amp * (0.6 * Math.sin(TAU * H.f1 * u + H.p) + 0.4 * Math.sin(TAU * H.f2 * u + H.p * 2.3) + 0.5);
      // flatten around the start grid so racing starts level
      const dStart = Math.min(u, 1 - u);
      h = H.base + (h - H.base) * smooth(0.0, 0.07, dStart);
      y[i] = h;
    }
    if (t.bridge) {
      const a = Math.floor(t.bridge[0] * n), b = Math.floor(t.bridge[1] * n);
      this.bridgeIdx = [a, b];
      const ramp = Math.floor((b - a) * 0.28);
      for (let i = a - ramp; i <= b + ramp; i++) {
        const k = (i + n) % n;
        const w = smooth(a - ramp, a + ramp * 0.6, i) * (1 - smooth(b - ramp * 0.6, b + ramp, i));
        y[k] += 6.5 * w;
      }
    }
    for (const [ta, tb] of t.tunnels) this.tunnelIdx.push([Math.floor(ta * n), Math.floor(tb * n)]);
    // jumps: ramp of 13 samples rising 4.2 m, then a vertical step down
    const rampN = 13;
    for (const ju of t.jumps) {
      const e = Math.floor(ju * n);
      this.jumpIdx.push(e);
      for (let k = 0; k <= rampN; k++) {
        const i = (e - rampN + k + n) % n;
        const f = k / rampN;
        y[i] += 5.6 * f * f * (1.3 - 0.3 * f);
      }
      this.stepAt.add(e % n);
    }
    // 3-pass smoothing except at steps
    for (let it = 0; it < 2; it++) {
      const c = y.slice();
      for (let i = 0; i < n; i++) {
        if (this.stepAt.has(i) || this.stepAt.has((i + n - 1) % n)) continue;
        let near = false;
        for (const e of this.jumpIdx) { const d = (e - i + n) % n; if (d <= rampN) near = true; }
        if (near) continue;
        y[i] = (c[(i + n - 1) % n] + 2 * c[i] + c[(i + 1) % n]) / 4;
      }
    }
    // boost pads
    for (let k = 0; k < t.boosts.length; k++) {
      this.pads.push({ s: t.boosts[k] * this.length, d: k % 2 ? 4.2 : -3.6 });
    }
  }

  wrap(s: number) {
    s %= this.length;
    return s < 0 ? s + this.length : s;
  }

  idx(s: number): [number, number, number] {
    const f = this.wrap(s) / this.ds;
    const i = Math.floor(f);
    return [i % this.n, (i + 1) % this.n, f - i];
  }

  curvAt(s: number) {
    const [a, b, f] = this.idx(s);
    return this.curv[a] + (this.curv[b] - this.curv[a]) * f;
  }

  /** ground height at centreline (with lateral bank) */
  heightAt(s: number, d = 0) {
    const [a, b, f] = this.idx(s);
    if (this.stepAt.has(a)) {
      // vertical drop: height falls over the whole quad
      return this.py[a] + (this.py[b] - this.py[a]) * Math.min(1, f * 2.2) + this.bank[a] * d;
    }
    return this.py[a] + (this.py[b] - this.py[a]) * f + (this.bank[a] + (this.bank[b] - this.bank[a]) * f) * d;
  }

  slopeAt(s: number) {
    const h = 1.2;
    return (this.heightAt(s + h) - this.heightAt(s - h)) / (2 * h);
  }

  /** world position for lane coordinates */
  place(s: number, d: number, out: { x: number; y: number; z: number; hx: number; hz: number }) {
    const [a, b, f] = this.idx(s);
    const cx = this.px[a] + (this.px[b] - this.px[a]) * f;
    const cz = this.pz[a] + (this.pz[b] - this.pz[a]) * f;
    let fx = this.fx[a] + (this.fx[b] - this.fx[a]) * f;
    let fz = this.fz[a] + (this.fz[b] - this.fz[a]) * f;
    const l = Math.hypot(fx, fz) || 1;
    fx /= l; fz /= l;
    out.x = cx + -fz * d;
    out.z = cz + fx * d;
    out.y = this.heightAt(s, d);
    out.hx = fx; out.hz = fz;
    return out;
  }

  inTunnel(s: number) {
    const i = Math.floor(this.wrap(s) / this.ds);
    for (const [a, b] of this.tunnelIdx) if (i >= a && i <= b) return true;
    return false;
  }

  onBridge(s: number) {
    if (!this.bridgeIdx) return false;
    const i = Math.floor(this.wrap(s) / this.ds);
    return i >= this.bridgeIdx[0] && i <= this.bridgeIdx[1];
  }

  /** nearest centreline distance + sample for world point (used for terrain) */
  nearest(x: number, z: number, step = 1): [number, number] {
    let best = 1e18, bi = 0;
    for (let i = 0; i < this.n; i += step) {
      const dx = this.px[i] - x, dz = this.pz[i] - z;
      const d = dx * dx + dz * dz;
      if (d < best) { best = d; bi = i; }
    }
    return [Math.sqrt(best), bi];
  }
}
