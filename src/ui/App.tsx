import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Game, DEFAULT_SETTINGS, type Hud, type Paint, type ResultRow, type Settings } from '../game/engine';
import { THEMES, type ThemeId } from '../game/themes';
import { CARS } from '../game/cars';
import { audio } from '../game/audio';
import { input } from '../game/input';

type Screen = 'title' | 'select' | 'settings' | 'loading' | 'race' | 'results';
const fmt = (t: number) => {
  if (!isFinite(t) || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
};
const SWATCH = ['#e8352f', '#ff7a1a', '#f0b21f', '#3ddc84', '#17c3b2', '#2a7bf0', '#7a4dff', '#ff3d8b', '#f4f4f4', '#22262f'];
const DIFF = ['ROOKIE', 'PRO', 'LEGEND'];
const ord = (n: number) => (n === 1 ? 'ST' : n === 2 ? 'ND' : n === 3 ? 'RD' : 'TH');

function load<T>(k: string, d: T): T {
  try { const v = localStorage.getItem(k); return v ? { ...d, ...JSON.parse(v) } : d; } catch { return d; }
}
const isTouch = () => typeof window !== 'undefined' && (navigator.maxTouchPoints > 0 || 'ontouchstart' in window);

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [screen, setScreen] = useState<Screen>('title');
  const [hud, setHud] = useState<Hud | null>(null);
  const [settings, setSettings] = useState<Settings>(() => load('vr.settings2', DEFAULT_SETTINGS));
  const [themeId, setThemeId] = useState<ThemeId>('metro');
  const [carId, setCarId] = useState('apex');
  const [paint, setPaint] = useState<Paint>(() => load('vr.paint', { color: null, accent: null, number: 1 }));
  const [diff, setDiff] = useState<0 | 1 | 2>(1);
  const [results, setResults] = useState<ResultRow[] | null>(null);
  const [paused, setPaused] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [bests, setBests] = useState<Record<string, number>>(() => load('vr.bests', {}));
  const [touch] = useState(isTouch);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const g = new Game(canvasRef.current!);
    gameRef.current = g;
    input.attach();
    (window as unknown as { __audio: unknown }).__audio = audio;
    g.setSettings(settings);
    g.onHud = (h) => {
      setHud(h);
      setPaused(h.mode === 'paused');
    };
    g.onFinish = (rows) => {
      setResults(rows);
      setScreen('results');
      const me = rows.find((r) => r.isPlayer);
      if (me && me.best > 0) {
        setBests((b) => {
          const key = `${g.cfg!.theme}`;
          const nb = { ...b, [key]: Math.min(b[key] ?? 1e9, me.best) };
          localStorage.setItem('vr.bests', JSON.stringify(nb));
          return nb;
        });
      }
    };
    g.start();
    setReady(true);
    const q = new URLSearchParams(location.search);
    if (q.get('auto')) {
      const th = q.get('auto') as ThemeId;
      setThemeId(th); setCarId(q.get('car') ?? 'apex'); setScreen('loading');
      void g.loadRace({ theme: th, car: q.get('car') ?? 'apex', difficulty: 1, laps: 3 }).then(() => {
        setScreen('race');
        if (q.get('warp')) g.debugWarp(+q.get('warp')!, +(q.get('speed') ?? 55), q.get('ap') === '1');
        if (q.get('cam')) g.camMode = +q.get('cam')!;
      });
    }
    const unlock = () => { audio.init(); audio.setVol(settings.master, settings.music, settings.sfx, settings.muted); };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => g.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.code === 'KeyM' && !e.repeat) setSettings((s) => ({ ...s, muted: !s.muted })); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    localStorage.setItem('vr.settings2', JSON.stringify(settings));
    gameRef.current?.setSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (!ready) return;
    const g = gameRef.current!;
    if (screen === 'title') g.setupHero();
    else if (screen === 'select') g.setupShowroom(themeId);
  }, [themeId, ready, screen]); // eslint-disable-line
  useEffect(() => { if (ready) gameRef.current?.setShowCar(carId, paint.color, paint.accent, paint.number); localStorage.setItem('vr.paint', JSON.stringify(paint)); }, [carId, ready, paint]);

  const click = useCallback((n: 'click' | 'select' | 'back' | 'hover' = 'click') => { audio.init(); audio.play(n); }, []);

  const startRace = useCallback(async () => {
    const g = gameRef.current!;
    audio.init();
    click('select');
    setScreen('loading');
    setResults(null);
    await new Promise((r) => setTimeout(r, 60));
    await g.loadRace({ theme: themeId, car: carId, difficulty: diff, laps: settings.laps, paint });
    setScreen('race');
  }, [themeId, carId, diff, settings.laps, paint, click]);

  const toMenu = useCallback(() => {
    click('back');
    gameRef.current?.quitToMenu(themeId);
    setScreen('select'); setPaused(false); setResults(null);
  }, [themeId, click]);

  const theme = useMemo(() => THEMES.find((t) => t.id === themeId)!, [themeId]);

  return (
    <div className="app">
      <canvas ref={canvasRef} className="gl" />
      {screen === 'title' && <Title onStart={() => { click('select'); setScreen('select'); }} onSettings={() => { click(); setShowSettings(true); }} />}
      {screen === 'select' && (
        <Select themeId={themeId} setThemeId={(t) => { click('hover'); setThemeId(t); }} carId={carId} setCarId={(c) => { click('hover'); setCarId(c); }} diff={diff} setDiff={(d) => { click(); setDiff(d); }}
          laps={settings.laps} setLaps={(l) => { click(); setSettings({ ...settings, laps: l }); }} bests={bests} paint={paint} setPaint={setPaint}
          onBack={() => { click('back'); setScreen('title'); }} onGo={startRace} onSettings={() => { click(); setShowSettings(true); }} />
      )}
      {screen === 'loading' && <Loading name={theme.name} />}
      {screen === 'race' && hud && <Hud_ hud={hud} settings={settings} touch={touch} game={gameRef.current!} onPause={() => gameRef.current?.pause(true)} />}
      {screen === 'race' && paused && (
        <Pause onResume={() => { click(); gameRef.current?.pause(false); }} onRestart={() => { click(); setPaused(false); void gameRef.current?.loadRace(gameRef.current.cfg!); }} onSettings={() => { click(); setShowSettings(true); }} onQuit={toMenu} />
      )}
      {screen === 'results' && results && <Results rows={results} onAgain={startRace} onMenu={toMenu} themeName={theme.name} />}
      {showSettings && <SettingsPanel s={settings} set={setSettings} onClose={() => { click('back'); setShowSettings(false); }} touch={touch} />}
      {screen !== 'loading' && (
        <button className={'mute-btn' + (screen === 'race' ? ' in-race' : '')} aria-label={settings.muted ? 'Unmute' : 'Mute'} aria-pressed={settings.muted}
          onClick={() => setSettings((s) => ({ ...s, muted: !s.muted }))}>
          <svg viewBox="0 0 24 24" width="60%" height="60%"><path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor" />{settings.muted ? <path d="M15 9l6 6M21 9l-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /> : <path d="M15.5 8.5a5 5 0 010 7M18 6a8.5 8.5 0 010 12" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />}</svg>
        </button>
      )}
      {settings.showFps && hud && <div className="fps">{hud.perf || `${hud.fps} FPS`}</div>}
    </div>
  );
}

/* ---------------- screens ---------------- */
function Title({ onStart, onSettings }: { onStart: () => void; onSettings: () => void }) {
  const keys: [string, string][] = [['W A S D', 'DRIVE'], ['SPACE', 'DRIFT'], ['SHIFT', 'NITRO'], ['C', 'CAMERA'], ['M', 'MUTE'], ['ESC', 'PAUSE']];
  return (
    <div className="screen title">
      <div className="title-main">
        <span className="logo-sub"><i />ARCADE GRAND PRIX</span>
        <h1><span>VELOCITY</span><em>RUSH</em></h1>
        <p className="tagline">Five tracks. Six cars. Eight racers. One finish line.</p>
        <div className="menu-col">
          <button className="btn primary xl" onClick={onStart}>START RACE</button>
          <button className="btn" onClick={onSettings}>SETTINGS</button>
        </div>
      </div>
      <div className="keybar">
        {keys.map(([k, v]) => <span key={k}><kbd>{k}</kbd>{v}</span>)}
      </div>
    </div>
  );
}

function Bar({ v, c }: { v: number; c?: string }) {
  return <div className="bar"><i style={{ width: `${Math.round(v * 100)}%`, background: c }} /></div>;
}

function Select(p: {
  themeId: ThemeId; setThemeId: (t: ThemeId) => void; carId: string; setCarId: (c: string) => void; diff: 0 | 1 | 2; setDiff: (d: 0 | 1 | 2) => void;
  paint: Paint; setPaint: (p: Paint) => void;
  laps: number; setLaps: (l: number) => void; bests: Record<string, number>; onBack: () => void; onGo: () => void; onSettings: () => void;
}) {
  const car = CARS.find((c) => c.id === p.carId)!;
  return (
    <div className="screen select">
      <header className="bar-top">
        <button className="btn ghost" onClick={p.onBack}>BACK</button>
        <h2>RACE SETUP</h2>
        <button className="btn ghost" onClick={p.onSettings}>SETTINGS</button>
      </header>
      <div className="cols">
        <section className="panel tracks">
          <h3>TRACK</h3>
          {THEMES.map((t) => (
            <button key={t.id} className={`card track ${t.id === p.themeId ? 'on' : ''}`} onClick={() => p.setThemeId(t.id)}
              style={{ ['--a' as string]: t.road.curbA, ['--b' as string]: t.sky.bottom }}>
              <span className="swatch" style={{ background: `linear-gradient(135deg, ${t.sky.top}, ${t.sky.bottom})` }} />
              <span className="t-name">{t.name}</span>
              <span className="t-tag">{t.tagline}</span>
              <span className="t-meta"><b>{t.difficultyLabel.toUpperCase()}</b><span>BEST {p.bests[t.id] ? fmt(p.bests[t.id]) : '--'}</span></span>
            </button>
          ))}
        </section>
        <section className="panel cars">
          <h3>CAR</h3>
          <div className="car-grid">
            {CARS.map((c) => (
              <button key={c.id} className={`card car ${c.id === p.carId ? 'on' : ''}`} onClick={() => p.setCarId(c.id)} style={{ ['--a' as string]: c.color }}>
                <span className="dot" style={{ background: c.color }} />
                <span className="c-name">{c.name}</span>
                <span className="c-cls">{c.cls}</span>
              </button>
            ))}
          </div>
          <div className="stats">
            <p className="blurb">{car.blurb}</p>
            <label>TOP SPEED<Bar v={(car.topSpeed - 60) / 26} /></label>
            <label>ACCELERATION<Bar v={car.accel} /></label>
            <label>HANDLING<Bar v={car.grip} /></label>
            <label>NITRO<Bar v={car.nitro} /></label>
          <div className="paint">
            <h3>PAINT</h3>
            {([['BODY', 'color', car.color], ['ACCENT', 'accent', car.accent]] as const).map(([label, key, def]) => (
              <div className="paint-row" key={key}>
                <span>{label}</span>
                <div className="swatches">
                  {SWATCH.map((c) => <button key={c} aria-label={`${label} ${c}`} className={(p.paint[key] ?? def).toLowerCase() === c ? 'on' : ''} style={{ background: c }} onClick={() => p.setPaint({ ...p.paint, [key]: c })} />)}
                  <label className="custom" title="Custom colour"><input type="color" value={p.paint[key] ?? def} onChange={(e) => p.setPaint({ ...p.paint, [key]: e.target.value })} /></label>
                </div>
              </div>
            ))}
            <div className="paint-row">
              <span>NUMBER</span>
              <div className="numpick">
                <button aria-label="Number down" onClick={() => p.setPaint({ ...p.paint, number: p.paint.number <= 1 ? 99 : p.paint.number - 1 })}>-</button>
                <b>{p.paint.number}</b>
                <button aria-label="Number up" onClick={() => p.setPaint({ ...p.paint, number: p.paint.number >= 99 ? 1 : p.paint.number + 1 })}>+</button>
                <button className="reset" onClick={() => p.setPaint({ color: null, accent: null, number: p.paint.number })}>RESET COLOURS</button>
              </div>
            </div>
          </div>
          </div>
        </section>
        <section className="panel opts">
          <h3>DIFFICULTY</h3>
          <div className="seg">{DIFF.map((d, i) => <button key={d} className={p.diff === i ? 'on' : ''} onClick={() => p.setDiff(i as 0 | 1 | 2)}>{d}</button>)}</div>
          <h3>LAPS</h3>
          <div className="seg">{[1, 2, 3, 5].map((l) => <button key={l} className={p.laps === l ? 'on' : ''} onClick={() => p.setLaps(l)}>{l}</button>)}</div>
          <button className="btn primary go" onClick={p.onGo}>RACE</button>
        </section>
      </div>
    </div>
  );
}

function Loading({ name }: { name: string }) {
  return <div className="screen loading"><div className="spinner" /><span>LOADING</span><b>{name}</b></div>;
}

function Hud_({ hud, settings, touch, game, onPause }: { hud: Hud; settings: Settings; touch: boolean; game: Game; onPause: () => void }) {
  const [toast, setToast] = useState('');
  const lastToast = useRef(0);
  useEffect(() => {
    if (hud.toastId !== lastToast.current && hud.toast) {
      lastToast.current = hud.toastId; setToast(hud.toast);
      const t = setTimeout(() => setToast(''), 1400);
      return () => clearTimeout(t);
    }
  }, [hud.toastId, hud.toast]);
  const unit = settings.units === 'kmh' ? 'KM/H' : 'MPH';
  return (
    <div className="hud">
      <div className="hud-tl">
        <div className="pos"><b>{hud.rank}</b><sup>{ord(hud.rank)}</sup><span>/ {hud.total}</span></div>
        <div className="lapbox"><span>LAP</span><b>{hud.lap}</b><span>/ {hud.laps}</span></div>
        <div className="times"><span>TIME <b>{fmt(hud.raceTime)}</b></span><span>LAP <b>{fmt(hud.lapTime)}</b></span><span>BEST <b>{fmt(hud.bestLap)}</b></span></div>
        {hud.gap && <div className="gap">{hud.gap}</div>}
      </div>
      <Minimap game={game} />
      <button className="pause-btn" onPointerDown={(e) => { e.stopPropagation(); onPause(); }} aria-label="Pause"><i /><i /></button>
      <div className="hud-br">
        <div className="speedo">
          <svg viewBox="0 0 200 110" className="arc">
            <path d="M 14 100 A 86 86 0 0 1 186 100" className="arc-bg" />
            <path d="M 14 100 A 86 86 0 0 1 186 100" className={`arc-fg ${hud.boosting ? 'boost' : ''}`} pathLength={100} strokeDasharray={`${hud.speedFrac * 100} 100`} />
          </svg>
          <div className="spd"><b>{Math.round(hud.speed)}</b><span>{unit}</span></div>
        </div>
        <div className="nitro"><span>NITRO</span><div className={`nbar ${hud.boosting ? 'on' : ''}`}><i style={{ width: `${hud.nitro * 100}%` }} /></div></div>
        <div className="badges">{hud.drifting && <em>DRIFT</em>}{hud.draft && <em className="b2">SLIPSTREAM</em>}</div>
      </div>
      {hud.countdown && <div className="count" key={hud.countdown}>{hud.countdown}</div>}
      {toast && <div className="toast" key={hud.toastId}>{toast}</div>}
      {hud.wrongWay && hud.mode === 'racing' && <div className="wrong">WRONG WAY</div>}
      {touch && <TouchControls />}
      {!touch && <div className="keys-hint">C CAMERA  /  R RECOVER  /  ESC PAUSE</div>}
    </div>
  );
}

function Minimap({ game }: { game: Game }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0; let pts = game.trackPoints(); let b: number[] | null = null;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const c = ref.current; if (!c) return;
      if (!pts) pts = game.trackPoints();
      if (!pts) return;
      if (!b) { const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]); b = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]; }
      const g = c.getContext('2d')!; const W = c.width, H = c.height; const pad = 14;
      const sc = Math.min((W - pad * 2) / (b[1] - b[0]), (H - pad * 2) / (b[3] - b[2]));
      const ox = (W - (b[1] - b[0]) * sc) / 2, oy = (H - (b[3] - b[2]) * sc) / 2;
      const P = (x: number, z: number): [number, number] => [ox + (x - b![0]) * sc, oy + (z - b![2]) * sc];
      g.clearRect(0, 0, W, H);
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.beginPath(); pts.forEach((p, i) => { const [x, y] = P(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
      g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 9; g.stroke();
      g.strokeStyle = '#d8def0'; g.lineWidth = 5; g.stroke();
      const s0 = P(pts[0][0], pts[0][1]); g.fillStyle = '#fff'; g.fillRect(s0[0] - 4, s0[1] - 1.5, 8, 3);
      for (const m of game.mini) { if (m.player) continue; const [x, y] = P(m.x, m.z); g.fillStyle = m.color; g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill(); }
      for (const m of game.mini) { if (!m.player) continue; const [x, y] = P(m.x, m.z); g.fillStyle = '#ff6a2b'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill(); g.stroke(); }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [game]);
  return <canvas ref={ref} className="minimap" width={220} height={220} />;
}

function TouchControls() {
  const hold = (key: 'left' | 'right' | 'brake' | 'drift' | 'nitro') => ({
    onPointerDown: (e: React.PointerEvent) => { input.touch[key] = true; input.touch.active = true; try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* pointer already gone: state is set, keep going */ } },
    onPointerUp: () => { input.touch[key] = false; },
    onPointerCancel: () => { input.touch[key] = false; },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  useEffect(() => { input.touch.active = true; input.touch.gas = true; return () => { input.touch.active = false; input.touch.left = input.touch.right = input.touch.brake = input.touch.drift = input.touch.nitro = false; }; }, []);
  return (
    <div className="touch">
      <div className="t-left"><button className="tb" {...hold('left')}><i className="ar l" /></button><button className="tb" {...hold('right')}><i className="ar r" /></button></div>
      <div className="t-right">
        <button className="tb sm" {...hold('brake')}>BRAKE</button>
        <button className="tb sm" {...hold('drift')}>DRIFT</button>
        <button className="tb big" {...hold('nitro')}>NITRO</button>
      </div>
    </div>
  );
}

function Pause({ onResume, onRestart, onSettings, onQuit }: { onResume: () => void; onRestart: () => void; onSettings: () => void; onQuit: () => void }) {
  return (
    <div className="screen pause">
      <div className="dialog">
        <h2>PAUSED</h2>
        <button className="btn primary" onClick={onResume}>RESUME</button>
        <button className="btn" onClick={onRestart}>RESTART</button>
        <button className="btn" onClick={onSettings}>SETTINGS</button>
        <button className="btn" onClick={onQuit}>QUIT TO MENU</button>
      </div>
    </div>
  );
}

function Results({ rows, onAgain, onMenu, themeName }: { rows: ResultRow[]; onAgain: () => void; onMenu: () => void; themeName: string }) {
  const me = rows.find((r) => r.isPlayer)!;
  return (
    <div className="screen results">
      <div className="dialog wide">
        <span className="sub">{themeName.toUpperCase()}</span>
        <h2>{me.rank === 1 ? 'VICTORY' : me.rank <= 3 ? 'PODIUM' : 'RACE COMPLETE'}</h2>
        <div className="finish-pos"><b>{me.rank}</b><sup>{ord(me.rank)}</sup></div>
        <table>
          <thead><tr><th>POS</th><th>DRIVER</th><th>BEST LAP</th><th>TIME</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className={r.isPlayer ? 'me' : ''}>
                <td>{r.rank}</td><td><i style={{ background: r.color }} />{r.name}</td><td>{fmt(r.best)}</td><td>{fmt(r.time)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row"><button className="btn primary" onClick={onAgain}>RACE AGAIN</button><button className="btn" onClick={onMenu}>MENU</button></div>
      </div>
    </div>
  );
}

function SettingsPanel({ s, set, onClose, touch }: { s: Settings; set: (s: Settings) => void; onClose: () => void; touch: boolean }) {
  const slider = (label: string, k: 'master' | 'music' | 'sfx') => (
    <label className="row-set">{label}<input type="range" min={0} max={1} step={0.05} value={s[k]} onChange={(e) => set({ ...s, [k]: +e.target.value })} /><b>{Math.round(s[k] * 100)}</b></label>
  );
  const seg = <K extends keyof Settings>(label: string, k: K, opts: [Settings[K], string][]) => (
    <div className="row-set">{label}<div className="seg">{opts.map(([v, n]) => <button key={n} className={s[k] === v ? 'on' : ''} onClick={() => set({ ...s, [k]: v })}>{n}</button>)}</div></div>
  );
  return (
    <div className="screen modal">
      <div className="dialog wide">
        <h2>SETTINGS</h2>
        <div className="set-grid">
          <div>
            <h3>GRAPHICS</h3>
            {seg('QUALITY', 'quality', [['auto', 'AUTO'], ['low', 'LOW'], ['medium', 'MED'], ['high', 'HIGH']])}
            {seg('SHOW FPS', 'showFps', [[false, 'OFF'], [true, 'ON']])}
            {seg('CAMERA SHAKE', 'shake', [[false, 'OFF'], [true, 'ON']])}
          </div>
          <div>
            <h3>AUDIO</h3>
            {seg('MUTE ALL', 'muted', [[false, 'OFF'], [true, 'ON']])}
            {slider('MASTER', 'master')}{slider('MUSIC', 'music')}{slider('SFX', 'sfx')}
          </div>
          <div>
            <h3>GAMEPLAY</h3>
            {seg('UNITS', 'units', [['kmh', 'KM/H'], ['mph', 'MPH']])}
            {seg('LAPS', 'laps', [[1, '1'], [2, '2'], [3, '3'], [5, '5']])}
            {touch && <p className="note">Touch: steer with the left pads. Throttle is automatic.</p>}
          </div>
        </div>
        <button className="btn primary" onClick={onClose}>DONE</button>
      </div>
    </div>
  );
}
