import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { THEME_BY_ID, type ThemeDef, type ThemeId } from './themes';
import { Track, HALF_W, WALL_D } from './track';
import { CARS, buildCar, type CarModel, type CarSpec } from './cars';
import { buildWorld, buildSky, type World } from './world';
import { ParticlePool } from './particles';
import { audio } from './audio';
import { input } from './input';
import { rng, roadTexture } from './texgen';
import { CityKit } from './city';
import { disposeTree } from './dispose';

export interface Settings {
  quality: 'auto' | 'low' | 'medium' | 'high';
  master: number; music: number; sfx: number; muted: boolean;
  shake: boolean; units: 'kmh' | 'mph'; showFps: boolean; laps: number; touchLayout: 'buttons' | 'wheel';
}
export const DEFAULT_SETTINGS: Settings = { quality: 'auto', master: 0.8, music: 0.5, sfx: 0.8, muted: true, shake: true, units: 'kmh', showFps: false, laps: 3, touchLayout: 'buttons' };

export interface Paint { color: string | null; accent: string | null; number: number; }
export interface RaceConfig { theme: ThemeId; car: string; difficulty: 0 | 1 | 2; laps: number; paint?: Paint; }
export interface Hud {
  mode: 'menu' | 'countdown' | 'racing' | 'finished' | 'paused';
  speed: number; speedFrac: number; perf: string; rank: number; total: number; lap: number; laps: number;
  lapTime: number; bestLap: number; raceTime: number; nitro: number; boosting: boolean; drifting: boolean; draft: boolean;
  countdown: string; gap: string; fps: number; wrongWay: boolean; toast: string; toastId: number; cam: number; themeName: string;
}
export interface ResultRow { name: string; car: string; time: number; best: number; isPlayer: boolean; rank: number; color: string; }

const NAMES = ['RHINO', 'BLAZE', 'VOLT', 'DUKE', 'COBALT', 'BOSS', 'NOVA', 'ECHO', 'KITE', 'FANG', 'ORBIT', 'TORQUE', 'VIPER', 'SABLE', 'JOLT', 'RAVEN'];
const PAINT = ['#e8352f', '#2a7bf0', '#f0b21f', '#17c3b2', '#7a4dff', '#ff7a1a', '#ff3d8b', '#3ddc84', '#f4f4f4', '#22262f'];
const TAU = Math.PI * 2;

class Racer {
  name: string; spec: CarSpec; model: CarModel; isPlayer: boolean;
  s = 0; d = 0; phi = 0; vf = 0; vl = 0; y = 0; vy = 0; air = false;
  steer = 0; steerVis = 0; throttle = 0; brake = 0; drift = false; wantNitro = false;
  nitro = 0.3; boostT = 0; padT = 0; draft = 0; drifting = false; driftT = 0;
  smokeAcc = 0; dustAcc = 0; sparkAcc = 0; popAcc = 0; hits = 0; crossings = 0; lapStart = 0; lapTimes: number[] = []; best = 1e9; finishTime = 0; finished = false;
  skill = 0.9; lane = 0; laneTimer = 0; color: string; roll = 0; pitch = 0; wheelSpin = 0; prevS = 0; rank = 1; ai = true; bumpCd = 0; offAngle = 0;
  constructor(name: string, spec: CarSpec, number: number, color: string, isPlayer: boolean, accent?: string) {
    this.name = name; this.spec = spec; this.isPlayer = isPlayer; this.color = color;
    this.model = buildCar(spec, number, color, accent, isPlayer);
    this.ai = !isPlayer;
  }
  progress(L: number) { return this.crossings * L + this.s; }
}

const Z = new THREE.Vector3();

export class Game {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  composer!: EffectComposer;
  bloom!: UnrealBloomPass; fx!: ShaderPass;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(65, 1, 0.3, 3200);
  settings: Settings = { ...DEFAULT_SETTINGS };
  theme: ThemeDef = THEME_BY_ID.metro;
  track: Track | null = null;
  world: World | null = null;
  sky: THREE.Mesh | null = null;
  envRT: THREE.WebGLRenderTarget | null = null;
  sun = new THREE.DirectionalLight('#ffffff', 3);
  amb = new THREE.AmbientLight('#ffffff', 0.8);
  racers: Racer[] = [];
  player: Racer | null = null;
  mode: Hud['mode'] = 'menu';
  prevMode: Hud['mode'] = 'racing';
  cfg: RaceConfig | null = null;
  time = 0; raceTime = 0; countdown = 0; lastCount = 4;
  camMode = 0; camHeading = 0; camPos = new THREE.Vector3(); camInit = false; shake = 0; fovCur = 65;
  smoke: ParticlePool; spark: ParticlePool; scaleRef = { v: 600 };
  hud: Hud;
  onHud: (h: Hud) => void = () => {};
  onFinish: (rows: ResultRow[]) => void = () => {};
  private hudAcc = 0; private toastId = 0; private toast = '';
  private frames = 0; private fpsAcc = 0; fps = 60; private frameMsAvg = 16; private slowCnt = 0; private fastCnt = 0;
  dynScale = 1; private dpr = 1; private maxDpr = 2;
  /** phones/tablets (or ?profile=mobile for testing): cheaper pipeline */
  readonly mobile: boolean = (() => {
    const q = new URLSearchParams(location.search).get('profile');
    if (q) return q === 'mobile';
    return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && matchMedia('(pointer: coarse)').matches);
  })();
  private cpuMs = 0; private submitMs = 0;
  private showroom = new THREE.Group(); private showCar: CarModel | null = null; showAngle = 0;
  private showCarId = 'apex'; private showColor: string | null = null; private showAccent: string | null = null; private showNumber = 1;
  private running = false; private last = 0; private finishTimer = 0;
  private disposed = false;
  private rnd = rng(99);
  mini: { x: number; z: number; color: string; player: boolean }[] = [];
  private tmpC = new THREE.Color();
  private pos = { x: 0, y: 0, z: 0, hx: 0, hz: 1 };
  private pos2 = { x: 0, y: 0, z: 0, hx: 0, hz: 1 };
  private tunnelBlend = 0;
  private rimLights: { light: THREE.PointLight; side: number; up: number }[] = [];
  private loadId = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxDpr = Math.min(window.devicePixelRatio || 1, this.mobile ? 1.5 : 2);
    this.scene.add(this.sun, this.sun.target, this.amb);
    this.sun.castShadow = true;
    this.camera.position.set(0, 4, -8);
    this.smoke = new ParticlePool(2600, false, this.scaleRef);
    this.spark = new ParticlePool(1800, true, this.scaleRef);
    this.scene.add(this.smoke.points, this.spark.points);
    this.scene.add(this.showroom);
    this.hud = this.blankHud();
    this.initComposer();
    this.applyQuality();
    input.onPause = () => { if (this.mode === 'paused') this.pause(false); else this.pause(true); };
    input.onBlur = () => this.pause(true);
    input.onCamera = () => { this.camMode = (this.camMode + 1) % 3; this.flash(['CHASE CAM', 'FAR CAM', 'BUMPER CAM'][this.camMode]); };
    input.onReset = () => this.resetPlayer();
    window.addEventListener('resize', this.resize);
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement ?? canvas);
    this.resize();
    this.setupShowroom('metro');
    (window as unknown as { __vr: unknown }).__vr = this;
  }

  /* ================= setup ================= */
  private blankHud(): Hud {
    return { mode: 'menu', speed: 0, speedFrac: 0, perf: '', rank: 1, total: 8, lap: 1, laps: 3, lapTime: 0, bestLap: 0, raceTime: 0, nitro: 0, boosting: false, drifting: false, draft: false, countdown: '', gap: '', fps: 60, wrongWay: false, toast: '', toastId: 0, cam: 0, themeName: '' };
  }
  private initComposer() {
    const size = new THREE.Vector2(); this.renderer.getSize(size);
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: this.mobile ? 0 : 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x * (this.mobile ? 0.5 : 1), size.y * (this.mobile ? 0.5 : 1)), 0.3, 0.7, 0.88);
    this.composer.addPass(this.bloom);
    this.fx = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, amount: { value: 0 }, vig: { value: 0.35 }, time: { value: 0 }, flash: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float amount; uniform float vig; uniform float time; uniform float flash; varying vec2 vUv;
        void main(){
          vec2 c = vUv - vec2(0.5, 0.46); float r = length(c);
          vec3 col = texture2D(tDiffuse, vUv).rgb;
          if (amount > 0.002) {
            vec3 acc = col; float wsum = 1.0;
            for (int i = 1; i < 8; i++) { float k = float(i) / 7.0; float w = 1.0 - k * 0.8; vec2 uv = vUv - c * amount * k * 0.22 * smoothstep(0.08, 0.7, r) ; acc += texture2D(tDiffuse, uv).rgb * w; wsum += w; }
            col = acc / wsum;
            float ca = amount * 0.004 * smoothstep(0.1, 0.8, r);
            col.r = mix(col.r, texture2D(tDiffuse, vUv - c * ca * 8.0).r, 0.6);
            col.b = mix(col.b, texture2D(tDiffuse, vUv + c * ca * 8.0).b, 0.6);
          }
          col *= 1.0 - vig * smoothstep(0.35, 0.95, r);
          col += flash * vec3(1.0, 0.6, 0.3) * smoothstep(0.3, 0.9, r);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.composer.addPass(this.fx);
    this.composer.addPass(new OutputPass());
  }
  applyQuality() {
    const q = this.settings.quality;
    const eff = q === 'auto' ? (this.mobile ? 'medium' : 'high') : q;
    const sm = this.mobile ? 0 : eff === 'high' ? 2048 : eff === 'medium' ? 1024 : 0;
    this.renderer.shadowMap.enabled = sm > 0;
    this.sun.castShadow = sm > 0;
    if (sm > 0) { this.sun.shadow.mapSize.set(sm, sm); this.sun.shadow.map?.dispose(); (this.sun.shadow as THREE.LightShadow).map = null; }
    const c = this.sun.shadow.camera; c.left = -60; c.right = 60; c.top = 60; c.bottom = -60; c.near = 1; c.far = 260; c.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.6;
    this.bloom.enabled = eff !== 'low';
    this.dynScale = eff === 'low' ? 0.75 : 1;
    this.resize();
  }
  setSettings(s: Partial<Settings>) {
    const qChanged = s.quality !== undefined && s.quality !== this.settings.quality;
    this.settings = { ...this.settings, ...s };
    audio.setVol(this.settings.master, this.settings.music, this.settings.sfx, this.settings.muted);
    if (qChanged) this.applyQuality();
  }
  resize = () => {
    const parent = this.canvas.parentElement; if (!parent) return;
    const w = Math.max(2, parent.clientWidth), h = Math.max(2, parent.clientHeight);
    this.dpr = Math.min(this.maxDpr, window.devicePixelRatio || 1) * this.dynScale;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.dpr);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.scaleRef.v = (h * this.dpr) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  };

  private applyThemeVisuals(t: ThemeDef) {
    this.theme = t;
    this.scene.background = null;
    this.scene.fog = new THREE.Fog(t.fog.color, t.fog.near, t.fog.far);
    this.sun.color.set(t.light.sun); this.sun.intensity = t.light.sunI;
    this.sun.userData.dir = new THREE.Vector3(...t.light.dir).normalize();
    this.amb.color.set(t.light.amb); this.amb.intensity = t.light.ambI;
    this.renderer.toneMappingExposure = t.exposure;
    this.bloom.strength = t.bloom; this.bloom.radius = 0.6; this.bloom.threshold = t.night ? 0.62 : 0.85;
    if (this.sky) { this.scene.remove(this.sky); disposeTree(this.sky); }
    this.sky = buildSky(t);
    this.scene.add(this.sky);
    // environment from sky
    const pm = new THREE.PMREMGenerator(this.renderer);
    const es = new THREE.Scene(); es.add(buildSky(t));
    this.envRT?.dispose();
    this.envRT = pm.fromScene(es, 0, 1, 3000);
    disposeTree(es);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = t.night ? 0.8 : 0.7;
    pm.dispose();
  }

  /* ================= showroom (menu) ================= */
  /* ---------- title-screen hero scene: neon highway with three cars driving at the camera ---------- */
  stage: 'hero' | 'select' = 'select';
  private heroCars: CarModel[] = []; private heroTex: THREE.Texture | null = null; private heroT = 0;
  setupHero() {
    const t = THEME_BY_ID.neon;
    this.applyThemeVisuals(t);
    disposeTree(this.showroom); this.showroom.clear();
    this.stage = 'hero'; this.heroCars = [];
    const r = rng(21);
    const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; })();
    // wet asphalt: dark, low env reflection; neon reflections are painted as additive streaks below
    const rt = roadTexture(t); rt.wrapT = THREE.RepeatWrapping; rt.repeat.set(1, 60); rt.anisotropy = this.renderer.capabilities.getMaxAnisotropy(); this.heroTex = rt;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(16, 760).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: rt, color: '#8d8da0', roughness: 0.4, metalness: 0.05, envMapIntensity: 0.1 }));
    road.position.set(0, 0, -340); this.showroom.add(road);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#07060f', roughness: 1 }));
    ground.position.y = -0.06; this.showroom.add(ground);
    for (const [x, c] of [[-8.4, '#ff2fa8'], [8.4, '#2ff0ff']] as [number, string][]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 760), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
      curb.position.set(x, 0.11, -340); this.showroom.add(curb);
      const refl = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 760).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: c, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
      refl.position.set(x > 0 ? 6.9 : -6.9, 0.03, -340); this.showroom.add(refl);
    }
    // city made from the tower kit: near rows + distant skyline
    const kitNear = new CityKit(true, 7, 55, 170, 14), kitFar = new CityKit(true, 19, 160, 340, 6, undefined, false);
    const near: { x: number; y: number; z: number; ry: number; tint: THREE.Color }[] = [], far: typeof near = [];
    const pal = ['#9fb0ff', '#ffb0e8', '#a8f4ff', '#ffffff', '#ffd9a0'];
    for (let i = 0; i < 34; i++) for (const side of [-1, 1]) {
      near.push({ x: side * (24 + r() * 14 + (i % 3) * 16), y: -0.5, z: 34 - i * 17 + r() * 6, ry: r() < 0.5 ? 0 : Math.PI, tint: new THREE.Color(pal[Math.floor(r() * pal.length)]) });
    }
    for (let i = 0; i < 22; i++) for (const side of [-1, 1]) {
      far.push({ x: side * (110 + r() * 120), y: -0.5, z: -60 - i * 22 + r() * 10, ry: 0, tint: new THREE.Color(pal[Math.floor(r() * pal.length)]) });
    }
    kitNear.spawn(this.showroom, near); kitFar.spawn(this.showroom, far);
    // street lights with glow sprites + light pools on the road
    const poleG = new THREE.BoxGeometry(0.2, 6.5, 0.2).translate(0, 3.25, 0), headG = new THREE.BoxGeometry(1.4, 0.16, 0.5).translate(0, 6.5, 0);
    const NP = 60;
    const poles = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ color: '#2a2e3c' }), NP);
    const heads = new THREE.InstancedMesh(headG, new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), NP);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < NP; i++) {
      const side = i % 2 ? 1 : -1, z = 5 - Math.floor(i / 2) * 15, c = new THREE.Color(side > 0 ? '#2ff0ff' : '#ff2fa8');
      m4.compose(new THREE.Vector3(side * 9.6, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side > 0 ? 0 : Math.PI, 0)), new THREE.Vector3(1, 1, 1));
      poles.setMatrixAt(i, m4); heads.setMatrixAt(i, m4); heads.setColorAt(i, c);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: c, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
      pool.position.set(side * 5.2, 0.035, z); this.showroom.add(pool);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      spr.scale.set(3.4, 3.4, 1); spr.material.opacity = 0.6; spr.position.set(side * 9.0, 6.5, z); this.showroom.add(spr);
    }
    poles.frustumCulled = false; heads.frustumCulled = false; this.showroom.add(poles, heads);
    // sun with halo
    const sun = new THREE.Mesh(new THREE.CircleGeometry(95, 48), new THREE.MeshBasicMaterial({ color: '#ff5fb0', toneMapped: false, fog: false }));
    sun.position.set(0, 80, -520); this.showroom.add(sun);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ff4aa8', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    halo.scale.set(520, 520, 1); halo.position.set(0, 80, -515); this.showroom.add(halo);
    // coloured key lights so the cars pick up neon rim light
    const pl1 = new THREE.PointLight('#ff2fa8', 90, 34, 1.6); pl1.position.set(-6.5, 3.5, 4); this.showroom.add(pl1);
    const pl2 = new THREE.PointLight('#2ff0ff', 90, 34, 1.6); pl2.position.set(7, 3.5, -2); this.showroom.add(pl2);
    const pl3 = new THREE.PointLight('#ffd9a0', 40, 26, 1.8); pl3.position.set(0.5, 5, 9); this.showroom.add(pl3);
    // cars side by side with staggered depth so they never overlap on screen
    const hero = CARS.find((c) => c.id === this.showCarId) ?? CARS[0];
    const others = CARS.filter((c) => c.id !== hero.id);
    const lineup: [CarSpec, number, number, string | undefined, string | undefined, number][] = [
      [hero, 0.2, 2.2, this.showColor ?? undefined, this.showAccent ?? undefined, this.showNumber],
      [others[1], -4.6, -2.2, undefined, undefined, 9],
      [others[3], 4.8, -4.2, undefined, undefined, 27],
    ];
    for (const [spec, x, z, col, acc, n] of lineup) {
      const car = buildCar(spec, n, col, acc);
      car.root.position.set(x, 0, z); car.root.rotation.y = x > 3 ? -0.18 : x < -3 ? 0.2 : 0.02;
      car.coneMat.opacity = 0;
      (car.underglow.material as THREE.MeshBasicMaterial).opacity = 0.9;
      this.showroom.add(car.root); this.heroCars.push(car);
    }
    this.mode = 'menu'; this.showroom.visible = true;
    if (this.world) this.world.group.visible = false;
    this.racers.forEach((rc) => (rc.model.root.visible = false));
    this.smoke.clear(); this.spark.clear();
    this.sun.userData.dir = new THREE.Vector3(...t.light.dir).normalize();
    this.bloom.strength = 0.5; this.bloom.threshold = 0.72;
  }
  private updateHero(dt: number) {
    this.heroT += dt;
    if (this.heroTex) this.heroTex.offset.y += dt * 1.1;
    const t = this.heroT, asp = this.camera.aspect;
    this.camera.fov = asp < 1 ? 66 : 40; this.camera.updateProjectionMatrix();
    const dist = asp < 1 ? 17 : 15;
    this.camera.position.set(0.6 + Math.sin(t * 0.3) * 0.9, 1.15 + Math.sin(t * 0.5) * 0.08, dist);
    this.camera.lookAt(0.2, asp < 1 ? 3.3 : 1.0, -1);
    this.heroCars.forEach((c, i) => {
      c.wheels.forEach((w) => (w.spin.rotation.x += dt * 26));
      c.root.position.y = Math.sin(t * 7 + i * 2) * 0.012;
      c.body.rotation.z = Math.sin(t * 1.3 + i) * 0.006;
    });
    this.sky!.position.copy(this.camera.position);
    const d = this.sun.userData.dir as THREE.Vector3;
    this.sun.position.set(d.x * 40, d.y * 40, d.z * 40); this.sun.target.position.set(0, 0, 0);
    this.fx.uniforms.amount.value = 0.07; this.fx.uniforms.flash.value = 0;
  }

  setupShowroom(themeId: ThemeId) {
    this.stage = 'select'; this.heroCars = [];
    const t = THEME_BY_ID[themeId];
    this.applyThemeVisuals(t);
    disposeTree(this.showroom); this.showroom.clear();
    const accent = new THREE.Color(t.night ? '#ff2fa8' : t.road.curbA);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.4, 0.5, 48), new THREE.MeshStandardMaterial({ color: '#12141c', metalness: 0.8, roughness: 0.28 }));
    floor.position.y = -0.3; floor.receiveShadow = true; this.showroom.add(floor);
    for (const [r, c] of [[8.6, accent], [7.4, new THREE.Color('#2ff0ff')]] as [number, THREE.Color][]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 6, 96).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
      ring.position.y = r > 8 ? 0 : -0.02; this.showroom.add(ring);
    }
    const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: t.ground.base, roughness: 1 }));
    ground.position.y = -0.55; this.showroom.add(ground);
    // distant towers / spires for depth
    const r = rng(4);
    const towers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, emissive: new THREE.Color(t.night ? '#442266' : '#000000'), emissiveIntensity: t.night ? 0.7 : 0 }), 70);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 70; i++) {
      const a = r() * TAU, rr = 90 + r() * 280, h = 20 + r() * 110, w = 12 + r() * 20;
      m4.compose(new THREE.Vector3(Math.cos(a) * rr, -0.5, Math.sin(a) * rr), new THREE.Quaternion(), new THREE.Vector3(w, h, w));
      towers.setMatrixAt(i, m4);
      towers.setColorAt(i, new THREE.Color().setHSL(t.night ? 0.7 + r() * 0.2 : 0.58 + r() * 0.1, 0.45, t.night ? 0.25 : 0.7));
    }
    this.showroom.add(towers);
    this.mode = 'menu';
    this.showroom.visible = true;
    this.setShowCar(this.showCarId, this.showColor, this.showAccent, this.showNumber);
    if (this.world) this.world.group.visible = false;
    this.racers.forEach((rc) => (rc.model.root.visible = false));
    this.smoke.clear(); this.spark.clear();
    this.sun.userData.dir = new THREE.Vector3(...t.light.dir).normalize();
  }
  setShowCar(id: string, color: string | null = null, accent: string | null = null, num = 1) {
    this.showCarId = id; this.showColor = color; this.showAccent = accent; this.showNumber = num;
    if (this.showCar) { this.showroom.remove(this.showCar.root); disposeTree(this.showCar.root); }
    const spec = CARS.find((c) => c.id === id) ?? CARS[0];
    this.showCar = buildCar(spec, num, color ?? undefined, accent ?? undefined);
    this.showCar.root.position.y = 0;
    this.showCar.coneMat.opacity = 0;
    this.showCar.underglow.material = (this.showCar.underglow.material as THREE.MeshBasicMaterial);
    (this.showCar.underglow.material as THREE.MeshBasicMaterial).opacity = 0.9;
    this.showroom.add(this.showCar.root);
  }

  /* ================= race loading ================= */
  async loadRace(cfg: RaceConfig) {
    const myId = ++this.loadId;
    this.cfg = cfg;
    this.mode = 'menu';
    await new Promise((r) => setTimeout(r, 30));
    if (myId !== this.loadId) return;
    // dispose old
    if (this.world) { this.scene.remove(this.world.group); this.world.dispose(); this.world = null; }
    for (const rc of this.racers) { this.scene.remove(rc.model.root); disposeTree(rc.model.root); }
    this.racers = [];
    const t = THEME_BY_ID[cfg.theme];
    this.applyThemeVisuals(t);
    this.track = new Track(t);
    this.setupRimLights(t);
    const q = this.settings.quality === 'low' ? 0.5 : this.settings.quality === 'medium' ? 0.8 : this.mobile ? 0.6 : 1;
    this.world = buildWorld(this.track, t, q, this.renderer.capabilities.getMaxAnisotropy());
    this.scene.add(this.world.group);
    this.showroom.visible = false;
    const T = this.track;
    // racers
    const spec = CARS.find((c) => c.id === cfg.car) ?? CARS[0];
    const qf = this.settings.quality;
    const total = this.mobile && qf !== 'high' ? (qf === 'low' ? 8 : 10) : qf === 'low' ? 8 : qf === 'medium' ? 11 : 14; // bigger field = tighter pack
    const pn = cfg.paint?.number ?? 1;
    const player = new Racer('YOU', spec, pn, cfg.paint?.color ?? spec.color, true, cfg.paint?.accent ?? undefined);
    this.player = player; this.racers.push(player);
    const used = new Set([cfg.paint?.color ?? spec.color]);
    const skillBase = [0.8, 0.9, 0.975][cfg.difficulty];
    for (let i = 0; i < total - 1; i++) {
      const cs = CARS[(i * 2 + 1) % CARS.length];
      let col = PAINT[(i * 3 + 2) % PAINT.length]; let g = 0; while (used.has(col) && g++ < 6) col = '#' + new THREE.Color(col).offsetHSL(0.07, 0, 0).getHexString();
      used.add(col);
      let an = i + 2; if (an === pn) an = 40 + i;
      const rc = new Racer(NAMES[i], cs, an, col, false);
      rc.skill = skillBase + (this.rnd() - 0.5) * 0.07 - i * 0.0025;
      this.racers.push(rc);
    }
    // grid
    this.racers.forEach((rc, idx) => {
      const po = Math.floor(total * 0.45); // the player starts in the middle of the field
      const order = idx === 0 ? po : idx - 1 < po ? idx - 1 : idx;
      const row = Math.floor((total - 1 - order) / 2);
      rc.s = T.length - 7 - row * 9; rc.d = (order % 2 ? 1 : -1) * 3.6; rc.prevS = rc.s;
      rc.phi = 0; rc.vf = 0; rc.vl = 0; rc.crossings = 0; rc.lapStart = 0; rc.lapTimes = []; rc.best = 1e9; rc.finished = false; rc.finishTime = 0;
      rc.nitro = 0.3; rc.boostT = 0; rc.lane = rc.d; rc.model.root.visible = true; rc.y = T.heightAt(rc.s, rc.d); rc.air = false; rc.vy = 0;
      this.scene.add(rc.model.root);
    });
    // player gets best start slot: swap so player is mid-pack
    player.ai = false;
    this.time = 0; this.raceTime = 0; this.countdown = 4.2; this.lastCount = 5;
    this.camInit = false; this.fovCur = 65; this.shake = 0;
    this.smoke.clear(); this.spark.clear();
    this.mode = 'countdown';
    this.finishTimer = 0;
    this.sun.userData.dir = new THREE.Vector3(...t.light.dir).normalize();
    for (const rc of this.racers) this.updateRacerVisual(rc, 0.016, true);
    audio.init();
    audio.startMusic(t);
    this.updateCamera(0.016, true);
    this.emitHud(true);
  }

  quitToMenu(themeId: ThemeId) {
    this.loadId++;
    audio.silence(); audio.stopMusic();
    if (this.world) { this.scene.remove(this.world.group); this.world.dispose(); this.world = null; }
    for (const rc of this.racers) { this.scene.remove(rc.model.root); disposeTree(rc.model.root); }
    this.racers = []; this.player = null; this.track = null;
    for (const r of this.rimLights) { this.scene.remove(r.light); r.light.dispose(); }
    this.rimLights = [];
    this.setupShowroom(themeId);
    this.emitHud(true);
  }
  pause(on: boolean) {
    if (on && (this.mode === 'racing' || this.mode === 'countdown')) { this.prevMode = this.mode; this.mode = 'paused'; audio.silence(); }
    else if (!on && this.mode === 'paused') { this.mode = this.prevMode; }
    this.emitHud(true);
  }
  restart() { if (this.cfg) void this.loadRace(this.cfg); }

  resetPlayer() {
    const p = this.player, T = this.track;
    if (!p || !T || this.mode !== 'racing') return;
    p.d = 0; p.phi = 0; p.vl = 0; p.vf = Math.min(p.vf, 25); p.air = false; p.vy = 0; p.y = T.heightAt(p.s, 0);
    this.flash('RECOVERED');
  }
  /** test helper: put the player at a track fraction with some speed */
  debugWarp(frac: number, speed = 50, auto = false) {
    const p = this.player, T = this.track; if (!p || !T) return;
    if (this.mode === 'countdown') { this.mode = 'racing'; this.countdown = 0; }
    p.s = T.wrap(frac * T.length); p.prevS = p.s; p.d = 0; p.phi = 0; p.vf = speed; p.vl = 0; p.y = T.heightAt(p.s, 0); p.air = false;
    p.ai = auto; this.camInit = false;
    for (const r of this.racers) if (r !== p) { r.s = T.wrap(p.s + 15 + this.racers.indexOf(r) * 11); r.prevS = r.s; r.vf = speed * 0.95; r.d = (this.racers.indexOf(r) % 2 ? 1 : -1) * 4; }
  }
  /** QA helper: render one frame and POST the canvas to the dev server (saved as qa/<name>.png) */
  async capture(name: string) {
    this.composer.render(0.016);
    const url = this.renderer.domElement.toDataURL('image/png');
    const r = await fetch('/__save?name=' + encodeURIComponent(name), { method: 'POST', body: url });
    return r.ok;
  }
  private flash(t: string) { this.toast = t; this.toastId++; }

  /* ================= main loop ================= */
  start() {
    if (this.running) return;
    this.running = true; this.last = performance.now();
    const loop = (now: number) => {
      if (this.disposed) return;
      requestAnimationFrame(loop);
      const dtRaw = Math.min(0.1, (now - this.last) / 1000); this.last = now;
      this.frame(dtRaw);
    };
    requestAnimationFrame(loop);
  }
  dispose() { this.disposed = true; this.renderer.dispose(); }

  private frame(dt: number) {
    const tCpu = performance.now();
    this.time += dt;
    // perf accounting
    this.frames++; this.fpsAcc += dt;
    this.frameMsAvg += (dt * 1000 - this.frameMsAvg) * 0.05;
    if (this.fpsAcc >= 0.5) { this.fps = Math.round(this.frames / this.fpsAcc); this.frames = 0; this.fpsAcc = 0; }
    if (this.settings.quality === 'auto') this.adaptResolution();

    if (this.mode === 'menu') this.updateShowroom(dt);
    else {
      if (this.mode === 'countdown' || this.mode === 'racing' || this.mode === 'finished') {
        const steps = Math.max(1, Math.ceil(dt / (1 / 90)));
        const h = dt / steps;
        for (let i = 0; i < steps; i++) this.simulate(h);
      }
      this.world?.update(dt, this.camera.position);
      for (const rc of this.racers) this.updateRacerVisual(rc, dt, false);
      this.updateCamera(dt, false);
      this.updateEffects(dt);
      this.updateAudio();
      if (this.mode === 'finished') {
        this.finishTimer += dt;
        if (this.finishTimer > 3.2 && !this.resultsSent) { this.resultsSent = true; this.onFinish(this.buildResults()); }
      }
    }
    this.smoke.update(dt); this.spark.update(dt);
    this.fx.uniforms.time.value = this.time;
    this.cpuMs += (performance.now() - tCpu - this.cpuMs) * 0.1;
    this.renderer.info.reset();
    const tSub = performance.now();
    this.composer.render(dt);
    this.submitMs += (performance.now() - tSub - this.submitMs) * 0.1;
    this.hudAcc += dt;
    if (this.hudAcc > 0.066) { this.hudAcc = 0; this.emitHud(false); }
    const info = this.renderer.info.render;
    (window as unknown as { __perf: unknown }).__perf = { fps: this.fps, ms: +this.frameMsAvg.toFixed(2), calls: info.calls, tris: info.triangles, scale: +this.dynScale.toFixed(2), dpr: +this.dpr.toFixed(2), cpuMs: +this.cpuMs.toFixed(2), submitMs: +this.submitMs.toFixed(2), mobile: this.mobile, geos: this.renderer.info.memory.geometries, tex: this.renderer.info.memory.textures };
  }
  private resultsSent = false;

  private verifyAt = 0; private frames0 = 0; private msBefore = 16; private scaleBefore = 1; private adaptLock = false;
  private adaptResolution() {
    this.frames0++;
    if (this.frameMsAvg > 19.5) { this.slowCnt++; this.fastCnt = 0; } else if (this.frameMsAvg < 12.5) { this.fastCnt++; this.slowCnt = 0; } else { this.slowCnt = 0; this.fastCnt = 0; }
    // verify that a previous downscale actually helped; if not the frame cap is external (vsync / throttled tab) so stop lowering
    if (this.verifyAt && this.frames0 > this.verifyAt) {
      this.verifyAt = 0;
      if (this.frameMsAvg > this.msBefore * 0.92) { this.dynScale = this.scaleBefore; this.adaptLock = true; this.resize(); }
    }
    if (!this.adaptLock && this.slowCnt > 40 && this.dynScale > 0.55 && !this.verifyAt) {
      this.msBefore = this.frameMsAvg; this.scaleBefore = this.dynScale;
      this.dynScale = Math.max(0.55, this.dynScale - 0.15); this.slowCnt = 0; this.resize();
      this.verifyAt = this.frames0 + 70;
    } else if (this.fastCnt > 240 && this.dynScale < 1) { this.dynScale = Math.min(1, this.dynScale + 0.05); this.fastCnt = 0; this.resize(); }
  }

  private updateShowroom(dt: number) {
    if (this.stage === 'hero') { this.updateHero(dt); return; }
    this.showAngle += dt * 0.5;
    const r = 8.5;
    const dz = r * 1.05 * Math.max(1, 1.25 / this.camera.aspect);
    this.camera.position.set(Math.sin(this.showAngle * 0.35) * 3, 3.0 + (dz - r * 1.05) * 0.25, dz);
    this.camera.lookAt(0, -0.7, 0);
    this.camera.fov = 38; this.camera.updateProjectionMatrix();
    if (this.showCar) {
      this.showCar.root.rotation.y = this.showAngle;
      this.showCar.wheels.forEach((w) => (w.spin.rotation.x += dt * 2));
      this.showCar.coneMat.opacity = 0;
    }
    this.sky!.position.copy(this.camera.position);
    const d = this.sun.userData.dir as THREE.Vector3;
    this.sun.position.set(d.x * 40, d.y * 40, d.z * 40);
    this.sun.target.position.set(0, 0, 0);
    this.fx.uniforms.amount.value = 0; this.fx.uniforms.flash.value = 0;
  }

  /* ================= physics ================= */
  private simulate(dt: number) {
    const T = this.track!, L = T.length;
    if (this.mode === 'countdown') {
      this.racers.sort((a, b) => b.progress(L) - a.progress(L));
      this.racers.forEach((r, i) => (r.rank = i + 1));
      this.countdown -= dt;
      const c = Math.ceil(this.countdown - 1);
      if (c !== this.lastCount) {
        this.lastCount = c;
        if (c >= 1 && c <= 3) audio.play('beep');
        if (c <= 0) { audio.play('go'); this.mode = 'racing'; this.raceTime = 0; this.flash('GO!'); }
      }
      if (this.countdown <= 0 && this.mode === 'countdown') { this.mode = 'racing'; }
      // allow revving on grid
      for (const r of this.racers) { r.vf = 0; r.vl = 0; }
      return;
    }
    this.raceTime += dt;
    const ctl = input.read(dt);
    const racers = this.racers;
    racers.sort((a, b) => b.progress(L) - a.progress(L));
    racers.forEach((r, i) => (r.rank = i + 1));
    for (const r of racers) {
      if (r.isPlayer && !r.ai) {
        r.steer = ctl.steer; r.throttle = ctl.throttle; r.brake = ctl.brake; r.drift = ctl.drift; r.wantNitro = ctl.nitro;
      } else this.runAI(r, dt);
      this.stepRacer(r, dt);
    }
    this.resolveCollisions(dt);
    // laps, pads
    for (const r of racers) {
      if (r.prevS > L * 0.75 && r.s < L * 0.25) this.crossLine(r, 1);
      else if (r.prevS < L * 0.25 && r.s > L * 0.75) this.crossLine(r, -1);
      r.prevS = r.s;
      for (const p of T.pads) {
        let ds = r.s - p.s; if (ds > L / 2) ds -= L; if (ds < -L / 2) ds += L;
        if (Math.abs(ds) < 5 && Math.abs(r.d - p.d) < 3.6 && r.padT <= 0) {
          r.padT = 1.6; r.boostT = Math.max(r.boostT, 1.3);
          if (r.isPlayer) { audio.play('pad'); this.flash('SPEED PAD'); this.shake = Math.max(this.shake, 0.25); }
        }
      }
    }
  }

  private crossLine(r: Racer, dir: number) {
    const cfg = this.cfg!;
    r.crossings += dir;
    if (dir > 0) {
      if (r.crossings >= 2) {
        const lt = this.raceTime - r.lapStart; r.lapTimes.push(lt); r.best = Math.min(r.best, lt);
        if (r.isPlayer && r.crossings <= cfg.laps) { audio.play('lap'); this.flash(r.crossings === cfg.laps ? 'FINAL LAP' : `LAP ${r.crossings + 0}`.replace(/LAP \d+/, `LAP ${r.crossings}`)); }
      }
      r.lapStart = this.raceTime;
      if (r.crossings === cfg.laps + 1 && !r.finished) {
        r.finished = true; r.finishTime = this.raceTime;
        if (r.isPlayer) { r.ai = true; this.mode = 'finished'; this.finishTimer = 0; this.resultsSent = false; audio.play('finish'); this.flash('FINISH'); }
      }
    }
  }

  private runAI(r: Racer, dt: number) {
    const T = this.track!, L = T.length, p = this.player!;
    const spec = r.spec;
    const look = Math.max(20, r.vf * 0.9);
    // corner speed limit
    let kmax = 0;
    for (let k = 0; k <= 4; k++) kmax = Math.max(kmax, Math.abs(T.curvAt(r.s + (look * k) / 4)));
    const gripLat = 13 + spec.grip * 20 - (Math.abs(r.d) > 7 ? 5 : 0);
    const vCorner = kmax > 1e-4 ? Math.sqrt(gripLat / kmax) : 999;
    // rubber band relative to player
    let dp = r.progress(L) - p.progress(L);
    let rb = 1;
    if (this.cfg!.difficulty < 2) rb = 1 + THREE.MathUtils.clamp(-dp / 350, -0.06, 0.09);
    else rb = 1 + THREE.MathUtils.clamp(-dp / 500, -0.04, 0.06); // keeps the field bunched around the player
    if (r.finished) rb = 0.7;
    const target = Math.min(spec.topSpeed * r.skill * rb, vCorner * (0.88 + r.skill * 0.14));
    r.throttle = r.vf < target ? 1 : 0;
    r.brake = r.vf > target + 4 ? Math.min(1, (r.vf - target) / 14) : 0;
    r.drift = false;
    r.wantNitro = r.nitro > 0.55 && kmax < 0.002 && r.vf > spec.topSpeed * 0.6 && !r.finished;
    // lane selection: avoid cars ahead
    r.laneTimer -= dt;
    if (r.laneTimer <= 0) {
      r.laneTimer = 0.4 + this.rnd() * 0.5;
      let blocked = false;
      for (const o of this.racers) {
        if (o === r) continue;
        let ds = o.s - r.s; if (ds > L / 2) ds -= L; if (ds < -L / 2) ds += L;
        if (ds > 0 && ds < 22 + r.vf * 0.25 && Math.abs(o.d - r.d) < 3.2 && o.vf < r.vf + 6) { blocked = true; break; }
      }
      if (blocked) {
        const opts = [r.d - 4.5, r.d + 4.5].filter((x) => Math.abs(x) < 8);
        r.lane = opts[Math.floor(this.rnd() * opts.length)] ?? 0;
      } else if (this.rnd() < 0.25) {
        // return to racing line: inside of the next corner
        const kk = T.curvAt(r.s + look);
        r.lane = THREE.MathUtils.clamp(Math.sign(kk) * Math.min(1, Math.abs(kk) * 120) * 5.5, -6, 6) + (this.rnd() - 0.5) * 2;
      }
    }
    const phiDes = THREE.MathUtils.clamp((r.lane - r.d) * 0.07, -0.3, 0.3);
    r.steer = THREE.MathUtils.clamp((phiDes - r.phi) * 3.2, -1, 1);
    // keep cars mostly honest in corners
    if (r.d > 8) r.steer = Math.min(r.steer, -0.3); else if (r.d < -8) r.steer = Math.max(r.steer, 0.3);
  }

  private stepRacer(r: Racer, dt: number) {
    const T = this.track!;
    const spec = r.spec;
    const top = spec.topSpeed * (r.isPlayer ? 1 : 1);
    r.bumpCd -= dt; r.padT -= dt;
    const nitroOn = r.wantNitro && r.nitro > 0.02 && r.vf > 8 && !r.air;
    if (nitroOn) r.nitro = Math.max(0, r.nitro - dt * 0.26);
    r.boostT = Math.max(0, r.boostT - dt);
    const boosting = nitroOn || r.boostT > 0;
    // slipstream
    let draft = 0;
    for (const o of this.racers) {
      if (o === r) continue;
      let ds = o.s - r.s; if (ds > T.length / 2) ds -= T.length; if (ds < -T.length / 2) ds += T.length;
      if (ds > 4 && ds < 30 && Math.abs(o.d - r.d) < 2.4 && o.vf > 25) draft = Math.max(draft, 1 - ds / 30);
    }
    r.draft += (draft - r.draft) * Math.min(1, dt * 4);
    const topNow = top * (1 + (boosting ? 0.3 : 0) + r.draft * 0.06);
    const accelBase = 6.5 + spec.accel * 9;

    if (!r.air) {
      // engine
      if (r.throttle > 0) {
        const f = Math.max(0, 1 - Math.pow(Math.max(0, r.vf) / topNow, 2.2));
        r.vf += (accelBase * (boosting ? 2.3 : 1) * (1 + r.draft * 0.3) * f * r.throttle) * dt;
        if (boosting && r.vf < topNow) r.vf += 10 * dt;
      }
      if (r.brake > 0) r.vf -= (r.vf > 1 ? 38 : 9) * r.brake * dt;
      if (r.vf > topNow) r.vf -= (r.vf - topNow) * 1.6 * dt;
      r.vf -= (0.04 * r.vf + 0.3 * Math.sign(r.vf)) * dt * (r.throttle > 0 ? 0.6 : 1.4);
      if (r.vf < -10) r.vf = -10;
      // steering
      const sp = Math.abs(r.vf);
      const hand = r.drift && sp > 14;
      const slipA = Math.atan2(r.vl, Math.max(1, Math.abs(r.vf)));
      const deepen = r.steer * r.vl < 0 ? Math.max(0.12, 1 - Math.abs(slipA) / 0.7) : 1; // cannot keep winding the car further into a slide
      const steerRate = deepen * (1.9 / (1 + Math.pow(sp / 48, 2))) * Math.min(1, sp / 12) * (hand ? 1.35 : 1) * (0.7 + spec.grip * 0.55);
      const dphi = r.steer * steerRate * Math.sign(r.vf || 1) * dt;
      r.phi += dphi; r.vl -= r.vf * dphi;
      // grip
      const gripRate = ((hand ? 2.0 : 5 + spec.grip * 9) + Math.abs(r.vl) * 0.3) * (boosting ? 0.8 : 1);
      const before = r.vl;
      r.vl *= Math.exp(-gripRate * dt);
      const lost = Math.abs(before) - Math.abs(r.vl);
      r.vf += lost * (hand ? 0.05 : -0.06) * (r.vf > 0 ? 1 : 0);
      // self-aligning of heading toward velocity
      const slipAng = Math.atan2(r.vl, Math.max(1, Math.abs(r.vf)));
      r.phi += slipAng * (hand ? 0.5 : 1.6) * dt * 0;
      // lateral force from steering (turning)
      void slipAng;
      r.drifting = Math.abs(r.vl) > 5.2 && r.vf > 22;
      if (r.drifting) { r.nitro = Math.min(1, r.nitro + dt * 0.1 * (0.5 + spec.nitro)); r.driftT += dt; } else r.driftT = 0;
      if (!boosting && r.draft > 0.2) r.nitro = Math.min(1, r.nitro + dt * 0.03 * r.draft);
    }
    // frame transform
    const c = Math.cos(r.phi), s = Math.sin(r.phi);
    const vs = r.vf * c - r.vl * s;
    const vd = r.vf * s + r.vl * c;
    // the car's heading adds lateral component via vf direction. Convert steering into actual turn:
    const kap = T.curvAt(r.s);
    const dsC = (vs * dt) / Math.max(0.5, 1 - kap * r.d);
    r.s = T.wrap(r.s + dsC);
    r.d += vd * dt;
    r.phi -= kap * dsC;
    if (r.phi > Math.PI) r.phi -= TAU; if (r.phi < -Math.PI) r.phi += TAU;
    // heading drift toward travel direction (tyres realign car): scrub slip into heading when not drifting
    if (!r.air && !r.drift) {
      const dirPhi = Math.atan2(vd, Math.max(0.5, vs));
      const k = Math.min(1, dt * 1.2 * (Math.abs(r.vf) > 8 ? 1 : 0));
      void dirPhi; void k;
    }
    // walls & curbs
    const ad = Math.abs(r.d);
    if (ad > HALF_W && !r.air) { r.vf *= 1 - 0.18 * dt; if (r.isPlayer && ad > HALF_W + 0.3) this.shake = Math.max(this.shake, 0.05); }
    // wall contact uses the car's oriented footprint (half width / half length projected on the lateral axis)
    const ext = 0.95 * Math.abs(Math.cos(r.phi)) + 2.1 * Math.abs(Math.sin(r.phi));
    const limit = WALL_D + 0.5 - ext;
    if (ad > limit) {
      const sg = Math.sign(r.d);
      r.d = sg * limit;
      const vdn = vd * sg;
      if (vdn > 0) {
        const imp = Math.min(1, vdn / 14);
        // reflect lateral velocity in track frame -> recompute car frame components
        const nvd = -vd * 0.35, nvs = vs * (1 - 0.12 * imp);
        r.vf = nvs * c + nvd * s;
        r.vl = -nvs * s + nvd * c;
        if (r.bumpCd <= 0 && imp > 0.15) r.phi *= 0.7; // only a real impact turns the car; light scraping must not fight the steering
        if (r.bumpCd <= 0) {
          r.bumpCd = 0.25; r.hits++;
          this.sparksAt(r, sg, imp);
          if (r.isPlayer) { audio.play(imp > 0.4 ? 'crash' : 'bump', imp); this.shake = Math.max(this.shake, 0.3 + imp * 0.7); }
        }
      }
      // slide along wall
      r.vf *= 1 - 0.3 * dt;
    }
    // vertical
    const gy = T.heightAt(r.s, r.d);
    if (!r.air) {
      const slope = (gy - r.y) / dt;
      if (r.y - gy < 0.0001 && gy - r.y > 0) { /* climbing */ }
      if (gy < r.y - 0.28) { r.air = true; r.vy = Math.max(-2, Math.min(18, T.slopeAt(r.s) * vs + 0)); r.y += r.vy * dt; }
      else { r.y = gy; r.vy = slope; }
    } else {
      r.vy -= 26 * dt;
      r.y += r.vy * dt;
      if (r.y <= gy) {
        const imp = -r.vy;
        r.y = gy; r.air = false;
        if (imp > 5) {
          r.vf *= 1 - Math.min(0.06, imp * 0.003);
          if (r.isPlayer) { audio.play('land', Math.min(1, imp / 16)); this.shake = Math.max(this.shake, Math.min(0.8, imp / 20)); }
          this.dustAt(r, Math.min(1, imp / 14));
        }
        r.vy = 0;
      }
    }
    r.wheelSpin += (r.vf / 0.42) * dt;
  }

  /** oriented-rectangle (SAT) car-vs-car collision in track coordinates with mass-weighted impulse and spin */
  private resolveCollisions(dt: number) {
    const T = this.track!, L = T.length;
    const rs = this.racers;
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      let ds = b.s - a.s; if (ds > L / 2) ds -= L; if (ds < -L / 2) ds += L;
      if (Math.abs(ds) > 6 || Math.abs(b.d - a.d) > 3.2 || Math.abs(a.y - b.y) > 1.5) continue;
      const dd = b.d - a.d;
      const ha = a.model.length * 0.46, hb = b.model.length * 0.46, wa = 0.98, wb = 0.98;
      const axes: [number, number][] = [[Math.cos(a.phi), Math.sin(a.phi)], [-Math.sin(a.phi), Math.cos(a.phi)], [Math.cos(b.phi), Math.sin(b.phi)], [-Math.sin(b.phi), Math.cos(b.phi)]];
      let best = 1e9, nx = 0, ny = 0, hit = true;
      for (const [ax, ay] of axes) {
        const ra = ha * Math.abs(ax * Math.cos(a.phi) + ay * Math.sin(a.phi)) + wa * Math.abs(-ax * Math.sin(a.phi) + ay * Math.cos(a.phi));
        const rb = hb * Math.abs(ax * Math.cos(b.phi) + ay * Math.sin(b.phi)) + wb * Math.abs(-ax * Math.sin(b.phi) + ay * Math.cos(b.phi));
        const dist = ds * ax + dd * ay;
        const ov = ra + rb - Math.abs(dist);
        if (ov <= 0) { hit = false; break; }
        if (ov < best) { best = ov; const sg = dist >= 0 ? 1 : -1; nx = ax * sg; ny = ay * sg; }
      }
      if (!hit) continue;
      const ma = a.spec.mass, mb = b.spec.mass, tot = ma + mb;
      // positional correction
      a.s = T.wrap(a.s - nx * best * (mb / tot)); a.d -= ny * best * (mb / tot);
      b.s = T.wrap(b.s + nx * best * (ma / tot)); b.d += ny * best * (ma / tot);
      // velocities in track frame
      const vas = a.vf * Math.cos(a.phi) - a.vl * Math.sin(a.phi), vad = a.vf * Math.sin(a.phi) + a.vl * Math.cos(a.phi);
      const vbs = b.vf * Math.cos(b.phi) - b.vl * Math.sin(b.phi), vbd = b.vf * Math.sin(b.phi) + b.vl * Math.cos(b.phi);
      const vn = (vbs - vas) * nx + (vbd - vad) * ny;
      if (vn < 0) {
        const jn = (-(1 + 0.28) * vn) / (1 / ma + 1 / mb);
        const nas = vas - (jn / ma) * nx, nad = vad - (jn / ma) * ny;
        const nbs = vbs + (jn / mb) * nx, nbd = vbd + (jn / mb) * ny;
        a.vf = nas * Math.cos(a.phi) + nad * Math.sin(a.phi); a.vl = -nas * Math.sin(a.phi) + nad * Math.cos(a.phi);
        b.vf = nbs * Math.cos(b.phi) + nbd * Math.sin(b.phi); b.vl = -nbs * Math.sin(b.phi) + nbd * Math.cos(b.phi);
        // spin from off-centre contact
        const cross = ds * ny - dd * nx;
        a.phi += THREE.MathUtils.clamp(cross * jn * 0.004 / ma, -0.25, 0.25);
        b.phi += THREE.MathUtils.clamp(cross * jn * 0.004 / mb, -0.25, 0.25);
        const rel = -vn;
        if (rel > 2 && (a.bumpCd <= 0 || b.bumpCd <= 0)) {
          a.bumpCd = b.bumpCd = 0.2;
          this.sparksAt(a, Math.sign(dd) || 1, Math.min(1, rel / 18), b);
          if (a.isPlayer || b.isPlayer) { audio.play(rel > 9 ? 'crash' : 'bump', Math.min(1, rel / 15)); this.shake = Math.max(this.shake, 0.15 + Math.min(0.6, rel / 25)); }
        }
      }
    }
    void dt;
  }
  private resolveCollisionsLegacy(dt: number) {
    const T = this.track!, L = T.length;
    const rs = this.racers;
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      let ds = b.s - a.s; if (ds > L / 2) ds -= L; if (ds < -L / 2) ds += L;
      const dd = b.d - a.d;
      const ox = 4.5 - Math.abs(ds), oy = 2.05 - Math.abs(dd);
      if (ox <= 0 || oy <= 0 || Math.abs(a.y - b.y) > 1.5) continue;
      const ma = a.spec.mass, mb = b.spec.mass, tot = ma + mb;
      const rel = Math.abs(a.vf - b.vf) + Math.abs(a.vl - b.vl);
      if (oy < ox * 0.7) {
        const sg = dd >= 0 ? 1 : -1;
        a.d -= sg * oy * (mb / tot); b.d += sg * oy * (ma / tot);
        const rv = (b.vl - a.vl) * 0.5;
        a.vl += (-sg * 2.2 - rv * 0) * (mb / tot) * 0.6; b.vl += (sg * 2.2) * (ma / tot) * 0.6;
        a.phi += sg * 0.04 * (mb / tot); b.phi -= sg * 0.04 * (ma / tot);
      } else {
        const sg = ds >= 0 ? 1 : -1; // b ahead if sg>0
        const back = sg > 0 ? a : b, front = sg > 0 ? b : a;
        back.s = T.wrap(back.s - ox * 0.5); front.s = T.wrap(front.s + ox * 0.5);
        const vAvg = (back.vf * (back.spec.mass) + front.vf * front.spec.mass) / tot;
        back.vf = Math.min(back.vf, vAvg * 0.99 + 1) * 0.985; front.vf = Math.max(front.vf, vAvg * 1.0 + 2.0 * (back.spec.mass / tot));
      }
      if (rel > 3 && (a.bumpCd <= 0 || b.bumpCd <= 0)) {
        a.bumpCd = b.bumpCd = 0.2;
        this.sparksAt(a, Math.sign(dd) || 1, Math.min(1, rel / 20), b);
        if (a.isPlayer || b.isPlayer) { audio.play('bump', Math.min(1, rel / 15)); this.shake = Math.max(this.shake, 0.2 + Math.min(0.5, rel / 30)); }
      }
    }
    void dt;
  }

  /* ================= visuals ================= */
  private updateRacerVisual(r: Racer, dt: number, snap: boolean) {
    const T = this.track!, m = r.model, pos = this.pos;
    T.place(r.s, r.d, pos);
    const th = Math.atan2(pos.hx, pos.hz);
    m.root.position.set(pos.x, r.y, pos.z);
    const slopeAng = Math.atan(T.slopeAt(r.s));
    const k = snap ? 1 : 1 - Math.exp(-dt * 10);
    // pitch: slope + accel squat; in the air follow velocity
    let pitchT = -slopeAng;
    if (r.air) pitchT = -Math.atan2(r.vy, Math.max(10, r.vf)) * 0.85;
    pitchT += -(r.throttle - r.brake * 1.2) * 0.012 * 3;
    r.pitch += (pitchT - r.pitch) * k;
    const bankT = r.air ? 0 : -T.bank[Math.floor(T.wrap(r.s) / T.ds) % T.n] * 0.0;
    const rollT = (-r.steer * Math.min(1, Math.abs(r.vf) / 40) * 0.05 + (-r.vl) * 0.012) + bankT;
    r.roll += (rollT - r.roll) * k;
    m.root.rotation.order = 'YXZ';
    m.root.rotation.set(r.pitch, th - r.phi, 0);
    m.body.rotation.z = r.roll;
    m.body.rotation.x = -(r.throttle - r.brake) * 0.01;
    const sv = (r.steer * 0.42 - r.phi * 0.0);
    r.steerVis += (sv - r.steerVis) * (snap ? 1 : 1 - Math.exp(-dt * 14));
    for (const w of m.wheels) { if (w.front) w.pivot.rotation.y = -r.steerVis; w.spin.rotation.x = r.wheelSpin; }
    // lights
    const night = this.theme.night || this.tunnelBlend > 0.4;
    m.coneMat.opacity = (night ? 0.55 : 0.18) * (r.finished && !r.isPlayer ? 0.5 : 1);
    const boosting = r.boostT > 0 || (r.wantNitro && r.nitro > 0.02 && r.vf > 8);
    for (const f of m.flames) {
      f.visible = boosting;
      if (boosting) { const s = 0.8 + Math.random() * 0.5; f.scale.set(s, s, 0.8 + Math.random() * 1.1); }
    }
    (m.underglow.material as THREE.MeshBasicMaterial).opacity = this.theme.night ? 0.55 + (boosting ? 0.3 : 0) : boosting ? 0.4 : 0;
    // effects tied to racer
    if (!snap && this.mode !== 'paused') this.racerEffects(r, dt, th);
  }

  /** emits `rate` particles per second using a per-racer accumulator so low frame rates do not thin the effect */
  private take(acc: 'smokeAcc' | 'dustAcc' | 'sparkAcc' | 'popAcc', r: Racer, rate: number, dt: number) {
    r[acc] += rate * dt;
    const n = Math.floor(r[acc]);
    r[acc] -= n;
    return Math.min(n, 6);
  }

  private racerEffects(r: Racer, dt: number, th: number) {
    const m = r.model;
    const heading = th - r.phi;
    const sx = Math.sin(heading), cz = Math.cos(heading);
    const rx = cz, rz = -sx; // car right vector
    const dist = this.player ? Math.abs(r.s - this.player.s) : 0;
    const wrapDist = Math.min(dist, this.track!.length - dist);
    if (!r.isPlayer && wrapDist > 170) return;
    const lod = r.isPlayer ? 1 : wrapDist < 60 ? 1 : 0.5;
    const ox = m.root.position.x, oy = m.root.position.y, oz = m.root.position.z;
    const top = r.spec.topSpeed;
    const sf = THREE.MathUtils.clamp(r.vf / top, 0, 1.25);
    const slip = Math.abs(r.vl);
    const lava = this.theme.id === 'lava';
    const smokeCol = lava ? '#7a6560' : this.theme.night ? '#6a72a8' : '#f2f2f8';
    const grounded = !r.air;
    const burnout = this.raceTime < 3 && r.vf < 32 && r.throttle > 0.5;
    // ---- tyre smoke (rear wheels) ----
    let smokeRate = 0, alpha = 0.22, size1 = 3.2;
    if (grounded) {
      smokeRate += 16 * sf * sf * (r.throttle > 0.3 ? 1 : 0.4); // light rubber / road dust at speed
      smokeRate += 46 * THREE.MathUtils.clamp(slip / 6, 0, 1.6) * (r.vf > 18 ? 1 : 0); // cornering load
      if (r.drifting) { smokeRate += 85; alpha = 0.45; size1 = 3.9; }
      if (r.brake > 0.5 && r.vf > 22) { smokeRate += 95 * r.brake; alpha = 0.5; size1 = 4.2; }
      if (burnout) { smokeRate += 120; alpha = 0.6; size1 = 5; }
    }
    const ns = this.take('smokeAcc', r, smokeRate * lod, dt);
    for (let i = 0; i < ns; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const back = 1.4 + Math.random() * 0.3;
      const px = ox - sx * back + rx * side * 0.95, pz = oz - cz * back + rz * side * 0.95;
      const spread = r.drifting ? 3 : 1.4;
      this.smoke.emit(px, oy + 0.18, pz, (Math.random() - 0.5) * spread - sx * 3 + rx * side * 0.6, 0.6 + Math.random() * 1.1, (Math.random() - 0.5) * spread - cz * 3 + rz * side * 0.6,
        0.8 + Math.random() * 0.8, 0.7, size1, this.tmpC.set(smokeCol), alpha, this.tmpC.set(smokeCol), 0, -0.25, 0.97);
    }
    // ---- dust off the kerb / off-line ----
    if (grounded && Math.abs(r.d) > HALF_W - 0.4 && r.vf > 12) {
      const nd = this.take('dustAcc', r, 70 * lod, dt);
      for (let i = 0; i < nd; i++) this.smoke.emit(ox + (Math.random() - 0.5) * 2, oy + 0.15, oz + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3 - sx * 2, 1.2 + Math.random(), (Math.random() - 0.5) * 3 - cz * 2, 0.7, 0.6, 2.6, this.tmpC.set(lava ? '#6a3a28' : '#c4b08a'), 0.45, this.tmpC.set('#c4b08a'), 0, 0, 0.96);
    }
    // ---- sparks ----
    const boosting = r.boostT > 0 || (r.wantNitro && r.nitro > 0.02 && r.vf > 8);
    let sparkRate = 0;
    if (boosting) sparkRate += 150;
    const limit = WALL_D + 0.5 - (0.95 * Math.abs(Math.cos(r.phi)) + 2.1 * Math.abs(Math.sin(r.phi)));
    const scraping = grounded && Math.abs(r.d) > limit - 0.2 && r.vf > 8;
    if (scraping) sparkRate += 140 * Math.min(1, r.vf / 45);
    const nsp = this.take('sparkAcc', r, sparkRate * lod, dt);
    for (let i = 0; i < nsp; i++) {
      if (scraping && !boosting || (scraping && Math.random() < 0.5)) {
        const sg = Math.sign(r.d) || 1;
        const wx = ox + rx * sg * 1.0, wz = oz + rz * sg * 1.0;
        this.spark.emit(wx, oy + 0.35 + Math.random() * 0.5, wz, -sx * (3 + Math.random() * 7) + (Math.random() - 0.5) * 3, 1 + Math.random() * 4, -cz * (3 + Math.random() * 7) + (Math.random() - 0.5) * 3, 0.3 + Math.random() * 0.3, 0.16, 0.04, this.tmpC.set('#fff0a0'), 1, this.tmpC.set('#ff6a1a'), 0, 16, 0.96);
      } else {
        this.spark.emit(ox - sx * 2.3 + (Math.random() - 0.5) * 0.5, oy + 0.5, oz - cz * 2.3 + (Math.random() - 0.5) * 0.5, -sx * (8 + Math.random() * 6) + (Math.random() - 0.5) * 4, (Math.random() - 0.3) * 2.5, -cz * (8 + Math.random() * 6) + (Math.random() - 0.5) * 4, 0.35 + Math.random() * 0.2, 0.22, 0.05, this.tmpC.set('#9fe8ff'), 0.95, this.tmpC.set('#3a7bff'), 0, 0, 0.94);
      }
    }
    // ---- exhaust pops when lifting off at speed ----
    if (grounded && r.throttle < 0.2 && r.vf > 40 && Math.random() < dt * 5 * lod) {
      for (let k = 0; k < 5; k++) this.spark.emit(ox - sx * 2.3 + rx * (k % 2 ? 0.5 : -0.5), oy + 0.5, oz - cz * 2.3 + rz * (k % 2 ? 0.5 : -0.5), -sx * (5 + Math.random() * 5) + (Math.random() - 0.5) * 3, Math.random() * 2, -cz * (5 + Math.random() * 5) + (Math.random() - 0.5) * 3, 0.25, 0.16, 0.04, this.tmpC.set("#ffd27a"), 1, this.tmpC.set('#ff5a1a'), 0, 5, 0.94);
    }
  }

  private sparksAt(r: Racer, side: number, imp: number, other?: Racer) {
    const m = r.model.root.position;
    const T = this.track!;
    T.place(r.s, r.d, this.pos2);
    const th = Math.atan2(this.pos2.hx, this.pos2.hz);
    const rx = -Math.cos(th), rz = Math.sin(th);
    const px = other ? (m.x + other.model.root.position.x) / 2 : m.x + rx * side * 1.0, pz = other ? (m.z + other.model.root.position.z) / 2 : m.z + rz * side * 1.0;
    const n = Math.floor(10 + imp * 26);
    for (let i = 0; i < n; i++) {
      const sp = 4 + Math.random() * 10;
      this.spark.emit(px, m.y + 0.5 + Math.random() * 0.4, pz, -Math.sin(th) * -r.vf * 0.2 + (Math.random() - 0.5) * sp, Math.random() * 6, Math.cos(th) * r.vf * -0.0 + (Math.random() - 0.5) * sp + Math.cos(th) * r.vf * 0.35, 0.35 + Math.random() * 0.4, 0.16, 0.04, this.tmpC.set('#fff0a0'), 1, this.tmpC.set('#ff6a1a'), 0, 18, 0.97);
    }
  }
  private dustAt(r: Racer, k: number) {
    const m = r.model.root.position;
    for (let i = 0; i < 14 * k + 4; i++) this.smoke.emit(m.x + (Math.random() - 0.5) * 2, m.y + 0.3, m.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 8, 1 + Math.random() * 2, (Math.random() - 0.5) * 8, 0.9, 1, 4.5, this.tmpC.set('#d8d2c4'), 0.5, this.tmpC.set('#d8d2c4'), 0, 0, 0.95);
  }

  /** coloured lights that travel with the player so cars pick up the world's glow (lava underglow, neon rim light) */
  private setupRimLights(t: ThemeDef) {
    for (const r of this.rimLights) { this.scene.remove(r.light); r.light.dispose(); }
    this.rimLights = [];
    const defs: [string, number, number, number, number][] =
      t.id === 'lava' ? [['#ff5a1a', 70, 24, 0, 0.6], ['#ff8a2a', 40, 20, 1, 1.5], ['#ff3a10', 40, 20, -1, 1.5]]
        : t.id === 'neon' ? [['#ff2fa8', 70, 26, -1, 2.5], ['#2ff0ff', 70, 26, 1, 2.5]]
          : t.id === 'coast' ? [['#ffd9a0', 18, 24, 1, 3]] : [];
    for (const [c, i, d, side, up] of defs) {
      const l = new THREE.PointLight(c, i, d, 1.6);
      this.scene.add(l);
      this.rimLights.push({ light: l, side, up });
    }
  }
  private updateRimLights() {
    const p = this.player; if (!p) return;
    const pos = p.model.root.position, th = p.model.root.rotation.y;
    const rx = Math.cos(th), rz = -Math.sin(th);
    for (const r of this.rimLights) r.light.position.set(pos.x + rx * r.side * 5, pos.y + r.up, pos.z + rz * r.side * 5);
  }

  private updateEffects(dt: number) {
    this.updateRimLights();
    const p = this.player; if (!p) return;
    const topNow = p.spec.topSpeed * 1.3;
    const sf = THREE.MathUtils.clamp(p.vf / p.spec.topSpeed, 0, 1.3);
    const boosting = p.boostT > 0 || (p.wantNitro && p.nitro > 0.02 && p.vf > 8);
    void topNow;
    const target = Math.max(0, sf - 0.45) * 0.7 + (boosting ? 0.5 : 0);
    const cur = this.fx.uniforms.amount.value as number;
    this.fx.uniforms.amount.value = cur + (target - cur) * Math.min(1, dt * 5);
    this.fx.uniforms.vig.value = 0.3 + sf * 0.2;
    this.fx.uniforms.flash.value = Math.max(0, (this.fx.uniforms.flash.value as number) - dt * 2);
    // lava embers / ambient drifting dust
    if (this.theme.id === 'lava' && Math.random() < dt * 60) {
      const c = this.camera.position;
      this.spark.emit(c.x + (Math.random() - 0.5) * 80, c.y - 3 + Math.random() * 6, c.z + (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 2, 3 + Math.random() * 3, (Math.random() - 0.5) * 2, 3, 0.35, 0.1, this.tmpC.set('#ffb040'), 1, this.tmpC.set('#ff4a14'), 0, 0, 0.995);
    }
    if (this.theme.id === 'neon' && Math.random() < dt * 80) {
      const c = this.camera.position;
      this.smoke.emit(c.x + (Math.random() - 0.5) * 50, c.y + 18, c.z + (Math.random() - 0.5) * 50, 0, -38, 0, 0.7, 0.18, 0.18, this.tmpC.set('#9ab8ff'), 0.45, this.tmpC.set('#9ab8ff'), 0.2, 0, 1);
    }
    this.sky!.position.copy(this.camera.position);
    // light follows player, tunnel dimming
    const T = this.track!;
    const inT = T.inTunnel(p.s) ? 1 : 0;
    this.tunnelBlend += (inT - this.tunnelBlend) * Math.min(1, dt * 6);
    const d = this.sun.userData.dir as THREE.Vector3;
    const pp = p.model.root.position;
    this.sun.position.set(pp.x + d.x * 100, pp.y + d.y * 100, pp.z + d.z * 100);
    this.sun.target.position.copy(pp);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.set(this.theme.fog.color).lerp(this.tmpC.set(this.theme.night ? '#0a0618' : '#15171f'), this.tunnelBlend);
    fog.near = this.theme.fog.near * (1 - this.tunnelBlend * 0.7); fog.far = this.theme.fog.far * (1 - this.tunnelBlend * 0.6);
    this.sun.intensity = this.theme.light.sunI * (1 - this.tunnelBlend * 0.9);
    this.amb.intensity = this.theme.light.ambI * (1 - this.tunnelBlend * 0.35);
    this.scene.environmentIntensity = (this.theme.night ? 0.8 : 0.7) * (1 - this.tunnelBlend * 0.6);
    this.bloom.strength = this.theme.bloom * (1 + this.tunnelBlend * 0.6) * (1 + (boosting ? 0.35 : 0));
  }

  private updateCamera(dt: number, snap: boolean) {
    const p = this.player; if (!p) return;
    const m = p.model.root;
    const th = m.rotation.y;
    const T = this.track!;
    const speedF = THREE.MathUtils.clamp(p.vf / p.spec.topSpeed, 0, 1.3);
    // chase heading follows car heading blended with track heading
    T.place(p.s + 6, 0, this.pos2);
    const trackTh = Math.atan2(this.pos2.hx, this.pos2.hz);
    let dir = th;
    // blend with velocity direction for a dynamic drift view
    const velAng = th + (p.vf > 5 ? Math.atan2(p.vl, p.vf) : 0) * 0.5;
    dir = velAng;
    let diff = dir - this.camHeading; while (diff > Math.PI) diff -= TAU; while (diff < -Math.PI) diff += TAU;
    const hk = snap ? 1 : 1 - Math.exp(-dt * (3.2 + speedF * 3));
    this.camHeading += diff * hk;
    void trackTh;
    const mode = this.camMode;
    const dist = mode === 0 ? 8.2 : mode === 1 ? 12.5 : 0.2;
    const height = mode === 0 ? 3.1 : mode === 1 ? 5.4 : 1.25;
    const sx = Math.sin(this.camHeading), cz = Math.cos(this.camHeading);
    const boostPull = (p.boostT > 0 || (p.wantNitro && p.nitro > 0.02)) ? 1.8 : 0;
    const d = dist + (this.camera.aspect < 1 ? (1 - this.camera.aspect) * 3.5 : 0) + boostPull * (mode === 2 ? 0 : 1) + (1 - speedF) * 0.0;
    const desired = Z.set(m.position.x - sx * d, m.position.y + height, m.position.z - cz * d);
    if (mode === 2) desired.set(m.position.x + sx * 0.6, m.position.y + height, m.position.z + cz * 0.6);
    if (snap || !this.camInit) { this.camPos.copy(desired); this.camInit = true; }
    else {
      const k = 1 - Math.exp(-dt * (mode === 2 ? 40 : 9));
      this.camPos.lerp(desired, k);
    }
    // keep a minimum height above local ground
    const gy = T.heightAt(p.s, p.d);
    this.camPos.y = Math.max(this.camPos.y, gy + 0.9);
    this.camera.position.copy(this.camPos);
    // shake
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const sk = this.settings.shake ? this.shake * 0.35 + speedF * speedF * 0.02 : 0;
    this.camera.position.x += (Math.random() - 0.5) * sk; this.camera.position.y += (Math.random() - 0.5) * sk; this.camera.position.z += (Math.random() - 0.5) * sk;
    const look = Z.set(m.position.x + sx * (mode === 2 ? 12 : 7), m.position.y + (mode === 2 ? 1.2 : 1.3), m.position.z + cz * (mode === 2 ? 12 : 7));
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(look);
    // roll into corners
    const rollT = p.air ? 0 : THREE.MathUtils.clamp(-p.steer * speedF * 0.04 - diff * 0.12, -0.12, 0.12);
    this.camera.rotateZ(rollT);
    const boosting = p.boostT > 0 || (p.wantNitro && p.nitro > 0.02 && p.vf > 8);
    const asp = this.camera.aspect;
    const fovT = Math.min(105, (60 + speedF * 15 + (boosting ? 12 : 0) + (mode === 2 ? 8 : 0)) * (asp < 1 ? 1 + (1 - asp) * 0.6 : 1));
    this.fovCur += (fovT - this.fovCur) * Math.min(1, dt * 4);
    if (Math.abs(this.camera.fov - this.fovCur) > 0.05) { this.camera.fov = this.fovCur; this.camera.updateProjectionMatrix(); }
    m.visible = true;
  }

  private updateAudio() {
    const p = this.player; if (!p) return;
    const on = this.mode !== 'paused';
    const boosting = p.boostT > 0 || (p.wantNitro && p.nitro > 0.02 && p.vf > 8);
    audio.engine(THREE.MathUtils.clamp(p.vf / (p.spec.topSpeed * 1.1), 0, 1), p.throttle, boosting ? 1 : 0, on);
    audio.skid(p.drifting || (p.brake > 0.6 && p.vf > 25) ? Math.min(1, Math.abs(p.vl) / 9 + 0.3) : 0);
    // boost start sfx
    if (boosting && !this.wasBoost) audio.play('boost');
    this.wasBoost = boosting;
  }
  private wasBoost = false;

  /* ================= HUD / results ================= */
  private emitHud(force: boolean) {
    void force;
    const p = this.player, cfg = this.cfg;
    const h = this.hud;
    const inf = this.renderer.info.render;
    h.perf = `${this.fps} FPS  ${inf.calls} calls  ${Math.round(inf.triangles / 1000)}k tris  ${this.dpr.toFixed(2)}x  ${this.mobile ? 'mobile' : 'desktop'}`;
    h.mode = this.mode; h.fps = this.fps; h.cam = this.camMode; h.toast = this.toast; h.toastId = this.toastId;
    h.themeName = this.theme.name;
    if (p && cfg && this.track) {
      const L = this.track.length;
      h.speed = Math.max(0, p.vf) * (this.settings.units === 'kmh' ? 3.6 : 2.237);
      h.speedFrac = THREE.MathUtils.clamp(p.vf / (p.spec.topSpeed * 1.3), 0, 1);
      h.rank = p.rank; h.total = this.racers.length;
      h.lap = Math.min(cfg.laps, Math.max(1, p.crossings)); h.laps = cfg.laps;
      h.lapTime = this.mode === 'countdown' ? 0 : this.raceTime - p.lapStart;
      h.bestLap = p.best < 1e8 ? p.best : 0;
      h.raceTime = this.raceTime;
      h.nitro = p.nitro; h.boosting = p.boostT > 0 || (p.wantNitro && p.nitro > 0.02 && p.vf > 8);
      h.drifting = p.drifting; h.draft = p.draft > 0.25;
      h.wrongWay = Math.abs(p.phi) > 1.9 && p.vf > -5 || (p.vf < -3);
      const c = this.countdown;
      h.countdown = this.mode === 'countdown' ? (c > 3 ? '' : c > 2 ? '3' : c > 1 ? '2' : '1') : '';
      // gap to car ahead / behind
      const rs = [...this.racers].sort((a, b) => b.progress(L) - a.progress(L));
      const idx = rs.indexOf(p);
      let gap = '';
      if (idx > 0) { const dp = rs[idx - 1].progress(L) - p.progress(L); gap = `+${(dp / Math.max(20, p.vf)).toFixed(1)}s`; }
      h.gap = gap;
      this.mini = this.racers.map((r) => ({ x: this.track!.px[Math.floor(r.s / this.track!.ds) % this.track!.n], z: this.track!.pz[Math.floor(r.s / this.track!.ds) % this.track!.n], color: r.color, player: r.isPlayer }));
    } else { h.countdown = ''; }
    this.onHud({ ...h });
  }

  buildResults(): ResultRow[] {
    const T = this.track!, L = T.length, cfg = this.cfg!;
    const rs = [...this.racers];
    const est = (r: Racer) => (r.finished ? r.finishTime : this.raceTime + ((cfg.laps + 1) * L - r.progress(L)) / Math.max(30, r.spec.topSpeed * 0.8));
    rs.sort((a, b) => est(a) - est(b));
    return rs.map((r, i) => ({ name: r.name, car: r.spec.name, time: est(r), best: r.best < 1e8 ? r.best : 0, isPlayer: r.isPlayer, rank: i + 1, color: r.color }));
  }
  trackPoints() {
    const T = this.track; if (!T) return null;
    const pts: [number, number][] = [];
    for (let i = 0; i < T.n; i += 4) pts.push([T.px[i], T.pz[i]]);
    return pts;
  }
}

/** headless balance test: runs the whole field as AI faster than real time */
export function simulateRace(g: Game, maxSeconds = 600) {
  const p = g.player!; p.ai = true;
  if (g.mode === 'countdown') { g.mode = 'racing'; (g as unknown as { countdown: number }).countdown = 0; }
  const sim = (g as unknown as { simulate(dt: number): void });
  let t = 0;
  while (t < maxSeconds && g.racers.some((r) => !r.finished)) { sim.simulate(1 / 90); t += 1 / 90; }
  return g.racers.map((r) => ({ name: r.name, car: r.spec.id, fin: r.finished, time: +r.finishTime.toFixed(1), best: +(r.best < 1e8 ? r.best : 0).toFixed(1), hits: r.hits, rank: r.rank }));
}
