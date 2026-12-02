# Velocity Rush

**English** · [繁體中文](./README.zh-TW.md)

> A **browser arcade racer**: five themed circuits, six cars, drift and nitro, AI pack racing in WebGL

**This project is released under the MIT License**, an explicit exception to an all-rights-reserved default. Full text: [LICENSE](./LICENSE).

<p align="center">
  <img src="qa/01_title_hero.png" alt="Velocity Rush title scene with neon city cars under a pink sun" width="880" />
</p>

<p align="center">
  <a href="https://reikama414.github.io/velocity-rush/">Play</a>
  ·
  <a href="https://github.com/ReiKama414/velocity-rush">Star</a>
  ·
  <a href="https://reikama414.vercel.app/">Portfolio</a>
  ·
  <a href="#quick-start">Quick start</a>
  ·
  <a href="#license--rights">License</a>
</p>

---

## Why

Arcade racing should load in a tab and feel fast on the first lap. Velocity Rush keeps the whole grid, tracks, and audio procedural so you can race without asset packs or a backend.

---

## Highlights

- **Five circuits** — Metro Sprint, Azure Coast, Granite Pass, Lava Canyon, Neon Nights, each with its own lighting and scenery
- **Six cars** — APEX GT, VORTEX F1, BRUTE 4x4, RALLY RS, PHANTOM X, MUSTANG 66, plus a paint editor saved in localStorage
- **Arcade physics** — grip, drift, nitro, slipstream, jumps, car-to-car SAT collisions, oriented wall contact
- **AI field** — seven rivals across Rookie / Pro / Legend, tuned with headless race simulation
- **Presentation** — title hero, race setup, HUD, pause, results, settings, mute (`M`), touch pads, portrait layout
- **Look and sound** — particles, bloom, radial blur, dynamic resolution, procedural engine / skid / wind / SFX / music

---

## Tech stack

| Layer | Choice |
| --- | --- |
| App | React · TypeScript · Vite |
| 3D | Three.js · EffectComposer bloom |
| Audio | Web Audio API (procedural) |
| Fonts | Orbitron · Rajdhani (bundled) |
| Runtime | Node.js 20+ · modern browser with WebGL |

---

## Quick start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (usually [localhost:5173](http://localhost:5173/)).

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Typecheck and production build |
| `npm run preview` | Preview the build |

> **Note:** Audio starts muted. Press `M` or use Settings after the first click / key to unlock audio.

---

## Controls

| Input | Action |
| --- | --- |
| `W` / `↑` | Throttle |
| `S` / `↓` | Brake |
| `A` `D` / `←` `→` | Steer |
| `Space` | Drift |
| `Shift` / `N` | Nitro |
| `C` | Cycle camera |
| `R` | Recover |
| `Esc` / `P` | Pause |
| `M` | Mute toggle |
| Touch pads | Steer · brake · drift · nitro (throttle auto on touch) |
| Gamepad | Left stick steer · triggers throttle / brake · face buttons drift / nitro |

---

## Tracks and cars

| Track | Mood |
| --- | --- |
| Metro Sprint | Downtown golden-hour circuit |
| Azure Coast | Seaside town and grand bridge |
| Granite Pass | Alpine tunnels and sweepers |
| Lava Canyon | Forge stacks over molten rivers |
| Neon Nights | Rain-lit megacity after dark |

| Car | Class |
| --- | --- |
| APEX GT | Balanced |
| VORTEX F1 | Open wheel |
| BRUTE 4x4 | Heavy |
| RALLY RS | Drifter |
| PHANTOM X | Top speed |
| MUSTANG 66 | Muscle |

---

## Project structure

```
velocity-rush/
├── src/
│   ├── game/           # Engine, track, cars, world, particles, audio, input
│   ├── ui/             # App shell, HUD, menus, styles
│   └── main.tsx
├── qa/                 # Screenshot evidence
├── public/
├── LICENSE
├── README.md
└── README.zh-TW.md
```

---

## Screenshots

<p align="center">
  <img src="qa/02_metro_start.png" alt="Metro Sprint grid start" width="420" />
  <img src="qa/05_coast_bridge.png" alt="Azure Coast bridge" width="420" />
</p>
<p align="center">
  <img src="qa/08_lava_forge.png" alt="Lava Canyon forge" width="420" />
  <img src="qa/09_neon_city.png" alt="Neon Nights city" width="420" />
</p>

---

## Third-party notes

| Item | Note |
| --- | --- |
| React · Three.js · Vite · TypeScript · Fontsource Orbitron / Rajdhani | Upstream licenses apply to those packages only |

Code, copy, and layout in this repository stay under the MIT grant below. A dependency license does **not** license the rest of the repo.

---

## Links

| | |
| --- | --- |
| Play | [GitHub Pages demo](https://reikama414.github.io/velocity-rush/) |
| Repository | [velocity-rush](https://github.com/ReiKama414/velocity-rush) |
| Author | [ReiKama414](https://github.com/ReiKama414) |
| Portfolio | [Personal site](https://reikama414.vercel.app/) |
| Full license text | [LICENSE](./LICENSE) |

---

## License / Rights

**This project is released under the MIT License**, an explicit exception to an all-rights-reserved default.

Copyright (c) 2026 ReiKama414.

- [GitHub](https://github.com/ReiKama414/velocity-rush)
- [Portfolio](https://reikama414.vercel.app/)
- [Full license text](./LICENSE)

---

<sub>Velocity Rush · arcade WebGL racer · ReiKama414 · MIT License</sub>
