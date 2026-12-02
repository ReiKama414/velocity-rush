import type { ThemeDef } from './themes';

export class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode; musicG!: GainNode; sfxG!: GainNode;
  vol = { master: 0.8, music: 0.5, sfx: 0.8 }; muted = false;
  private o1!: OscillatorNode; private o2!: OscillatorNode; private o3!: OscillatorNode;
  private eLP!: BiquadFilterNode; private eG!: GainNode; private tG!: GainNode;
  private windG!: GainNode; private windF!: BiquadFilterNode; private skidG!: GainNode; private boostG!: GainNode;
  private noise!: AudioBuffer;
  private musicTimer = 0; private step = 0; private nextT = 0; private theme: ThemeDef | null = null; private musicOn = false;
  private lastSkid = 0;

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const c = (this.ctx = new Ctx());
    this.master = c.createGain(); this.master.connect(c.destination);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.disconnect(); this.master.connect(comp); comp.connect(c.destination);
    this.musicG = c.createGain(); this.musicG.connect(this.master);
    this.sfxG = c.createGain(); this.sfxG.connect(this.master);
    this.applyVol();
    // noise buffer
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = nb;
    // engine
    this.o1 = c.createOscillator(); this.o1.type = 'sawtooth';
    this.o2 = c.createOscillator(); this.o2.type = 'square';
    this.o3 = c.createOscillator(); this.o3.type = 'sine';
    this.eLP = c.createBiquadFilter(); this.eLP.type = 'lowpass'; this.eLP.Q.value = 2;
    this.eG = c.createGain(); this.eG.gain.value = 0;
    this.tG = c.createGain(); this.tG.gain.value = 0;
    const g1 = c.createGain(); g1.gain.value = 0.5; const g2 = c.createGain(); g2.gain.value = 0.25;
    this.o1.connect(g1).connect(this.eLP); this.o2.connect(g2).connect(this.eLP);
    this.eLP.connect(this.eG).connect(this.sfxG);
    this.o3.connect(this.tG).connect(this.sfxG);
    this.o1.start(); this.o2.start(); this.o3.start();
    // wind
    const wn = c.createBufferSource(); wn.buffer = this.noise; wn.loop = true;
    this.windF = c.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 600; this.windF.Q.value = 0.6;
    this.windG = c.createGain(); this.windG.gain.value = 0;
    wn.connect(this.windF).connect(this.windG).connect(this.sfxG); wn.start();
    // skid
    const sn = c.createBufferSource(); sn.buffer = this.noise; sn.loop = true;
    const sf = c.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 2400; sf.Q.value = 4;
    this.skidG = c.createGain(); this.skidG.gain.value = 0;
    sn.connect(sf).connect(this.skidG).connect(this.sfxG); sn.start();
    // boost whoosh
    const bn = c.createBufferSource(); bn.buffer = this.noise; bn.loop = true;
    const bf = c.createBiquadFilter(); bf.type = 'highpass'; bf.frequency.value = 1500;
    this.boostG = c.createGain(); this.boostG.gain.value = 0;
    bn.connect(bf).connect(this.boostG).connect(this.sfxG); bn.start();
  }

  applyVol() {
    if (!this.ctx) return;
    this.master.gain.value = this.muted ? 0 : this.vol.master;
    this.musicG.gain.value = this.vol.music * 0.55;
    this.sfxG.gain.value = this.vol.sfx;
  }
  setVol(m: number, mu: number, s: number, muted = false) { this.vol = { master: m, music: mu, sfx: s }; this.muted = muted; this.applyVol(); }

  /** speed 0..1 of top, rpm 0..1, throttle 0..1 */
  engine(speed: number, throttle: number, boost: number, on = true) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    const gears = 6, gi = Math.min(gears - 1, Math.floor(speed * gears * 0.98));
    const rpm = 0.22 + 0.78 * Math.min(1, (speed * gears - gi) * 1.05);
    const f = 38 + rpm * 120 + boost * 18;
    this.o1.frequency.setTargetAtTime(f, t, 0.03);
    this.o2.frequency.setTargetAtTime(f * 0.5, t, 0.03);
    this.o3.frequency.setTargetAtTime(900 + rpm * 1800, t, 0.05);
    this.eLP.frequency.setTargetAtTime(300 + rpm * 1500 + throttle * 700, t, 0.05);
    this.eG.gain.setTargetAtTime(on ? 0.1 + throttle * 0.1 : 0, t, 0.05);
    this.tG.gain.setTargetAtTime(on ? Math.max(0, throttle * (speed - 0.2)) * 0.012 + boost * 0.012 : 0, t, 0.08);
    this.windG.gain.setTargetAtTime(on ? speed * speed * 0.22 : 0, t, 0.1);
    this.windF.frequency.setTargetAtTime(400 + speed * 1800, t, 0.1);
    this.boostG.gain.setTargetAtTime(on ? boost * 0.14 : 0, t, 0.08);
  }
  skid(v: number) { if (this.ctx) this.skidG.gain.setTargetAtTime(v * 0.16, this.ctx.currentTime, 0.04); }
  silence() { if (this.ctx) { const t = this.ctx.currentTime; this.eG.gain.setTargetAtTime(0, t, 0.05); this.tG.gain.setTargetAtTime(0, t, 0.05); this.windG.gain.setTargetAtTime(0, t, 0.05); this.skidG.gain.setTargetAtTime(0, t, 0.05); this.boostG.gain.setTargetAtTime(0, t, 0.05); } }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0, dest?: AudioNode) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest ?? this.sfxG); o.start(t); o.stop(t + dur + 0.05);
  }
  private burst(dur: number, freq: number, vol: number, type: BiquadFilterType = 'lowpass', delay = 0, dest?: AudioNode) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest ?? this.sfxG); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  play(name: 'click' | 'hover' | 'back' | 'beep' | 'go' | 'crash' | 'bump' | 'lap' | 'boost' | 'pad' | 'land' | 'finish' | 'select', intensity = 1) {
    if (!this.ctx) return;
    switch (name) {
      case 'click': this.tone(660, 0.09, 'square', 0.12); this.tone(990, 0.07, 'square', 0.08, 0, 0.05); break;
      case 'select': this.tone(520, 0.1, 'triangle', 0.16); this.tone(780, 0.12, 'triangle', 0.14, 0, 0.07); this.tone(1040, 0.2, 'triangle', 0.12, 0, 0.14); break;
      case 'hover': this.tone(420, 0.04, 'sine', 0.06); break;
      case 'back': this.tone(400, 0.12, 'triangle', 0.12, -150); break;
      case 'beep': this.tone(440, 0.22, 'square', 0.18); break;
      case 'go': this.tone(880, 0.6, 'square', 0.2); this.tone(1320, 0.6, 'sawtooth', 0.08); break;
      case 'crash': this.burst(0.35, 900 + 600 * intensity, 0.5 * intensity, 'lowpass'); this.tone(90, 0.25, 'sawtooth', 0.25 * intensity, -50); break;
      case 'bump': this.burst(0.12, 500, 0.25 * intensity); this.tone(120, 0.1, 'square', 0.1 * intensity, -60); break;
      case 'lap': this.tone(660, 0.12, 'square', 0.14); this.tone(880, 0.12, 'square', 0.14, 0, 0.1); this.tone(1320, 0.25, 'square', 0.14, 0, 0.2); break;
      case 'boost': this.burst(0.9, 4000, 0.3, 'highpass'); this.tone(200, 0.7, 'sawtooth', 0.12, 700); break;
      case 'pad': this.burst(0.6, 5000, 0.22, 'highpass'); this.tone(300, 0.4, 'square', 0.1, 600); break;
      case 'land': this.burst(0.25, 400, 0.45 * intensity); this.tone(70, 0.2, 'sine', 0.3 * intensity, -30); break;
      case 'finish': [523, 659, 784, 1047, 1318].forEach((f, i) => this.tone(f, 0.3, 'square', 0.14, 0, i * 0.11)); break;
    }
  }

  /* ----- music: procedural synth-wave ----- */
  startMusic(theme: ThemeDef) {
    if (!this.ctx) return;
    this.stopMusic();
    this.theme = theme; this.musicOn = true; this.step = 0; this.nextT = this.ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.schedule(), 40);
  }
  stopMusic() { this.musicOn = false; if (this.musicTimer) clearInterval(this.musicTimer); this.musicTimer = 0; }
  private schedule() {
    const c = this.ctx; if (!c || !this.theme || !this.musicOn) return;
    const th = this.theme, spb = 60 / th.music.bpm / 4;
    const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
    while (this.nextT < c.currentTime + 0.25) {
      const st = this.step, t = this.nextT, bar = Math.floor(st / 16) % 8, s16 = st % 16;
      const chordRoot = [0, 0, 5, 5, 3, 3, 7, 7][bar];
      const root = th.music.root - 12 + chordRoot;
      const delay = t - c.currentTime;
      // kick
      if (s16 % 4 === 0) { this.toneAt(110, 0.18, 'sine', 0.5, -80, delay); }
      if (s16 === 4 || s16 === 12) this.burstAt(0.14, 1800, 0.22, delay);
      if (s16 % 2 === 0) this.burstAt(0.04, 7000, 0.06, delay, 'highpass');
      // bass
      if (s16 % 2 === 0 || s16 % 8 === 7) this.toneAt(midi(root + (s16 % 8 === 6 ? 12 : 0)), spb * 1.7, 'sawtooth', 0.14, 0, delay, 420);
      // arp
      const mode = th.music.mode;
      const note = th.music.root + 12 + chordRoot + mode[[0, 2, 1, 3, 2, 4, 3, 1][s16 % 8] % mode.length] + (s16 >= 8 ? 12 : 0);
      if (s16 % 2 === 1 || s16 % 4 === 0) this.toneAt(midi(note), spb * 1.4, th.music.lead, 0.05, 0, delay);
      // pad
      if (s16 === 0) for (const iv of [0, mode[2] ?? 4, 7]) this.toneAt(midi(th.music.root + chordRoot + iv), spb * 15, 'triangle', 0.035, 0, delay);
      this.nextT += spb; this.step++;
    }
  }
  private toneAt(freq: number, dur: number, type: OscillatorType, vol: number, slide: number, delay: number, lp = 0) {
    const c = this.ctx!; const t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out: AudioNode = o;
    if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); out = f; }
    out.connect(g).connect(this.musicG); o.start(t); o.stop(t + dur + 0.05);
  }
  private burstAt(dur: number, freq: number, vol: number, delay: number, type: BiquadFilterType = 'bandpass') { this.burst(dur, freq, vol, type, delay, this.musicG); }
}

export const audio = new AudioEngine();
