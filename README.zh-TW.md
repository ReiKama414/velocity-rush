# Velocity Rush

[English](./README.md) · **繁體中文**

> **瀏覽器街機賽車**：五條主題賽道、六輛車、甩尾與氮氣、AI 車隊在 WebGL 裡競速

**This project is released under the MIT License** — 本專案以 MIT 授權釋出，是全權保留預設之外的明確例外，全文見 [LICENSE](./LICENSE)

<p align="center">
  <img src="qa/01_title_hero.png" alt="Velocity Rush 標題畫面：霓虹城夜間車隊與粉紅太陽" width="880" />
</p>

<p align="center">
  <a href="https://reikama414.github.io/velocity-rush/">遊玩</a>
  ·
  <a href="https://github.com/ReiKama414/velocity-rush">Star</a>
  ·
  <a href="https://reikama414.vercel.app/">個人網站</a>
  ·
  <a href="#快速開始">快速開始</a>
  ·
  <a href="#license--權限">授權</a>
</p>

---

## 為什麼做

街機賽車應該開分頁就能跑，第一圈就要有速度感。Velocity Rush 把賽道、車隊與音效都做成程序化內容，不必打包素材、也不需要後端

---

## 亮點

- **五條賽道** — Metro Sprint、Azure Coast、Granite Pass、Lava Canyon、Neon Nights，各有燈光與場景
- **六輛車** — APEX GT、VORTEX F1、BRUTE 4x4、RALLY RS、PHANTOM X、MUSTANG 66，另有塗裝編輯並存進 localStorage
- **街機物理** — 抓地、甩尾、氮氣、尾流、跳躍、車對車 SAT 碰撞、有向牆面接觸
- **AI 車隊** — 七名對手，難度 Rookie / Pro / Legend，用無頭模擬調過節奏
- **流程介面** — 標題、賽前設定、HUD、暫停、成績、設定、靜音（`M`）、觸控墊、直式版面
- **畫面與聲音** — 粒子、bloom、徑向模糊、動態解析度，以及程序化引擎／胎噪／風切／音效／音樂

---

## 技術棧

| 層級 | 選用 |
| --- | --- |
| 應用 | React · TypeScript · Vite |
| 3D | Three.js · EffectComposer bloom |
| 音訊 | Web Audio API（程序化） |
| 字型 | Orbitron · Rajdhani（專案內建） |
| 執行環境 | Node.js 20+ · 支援 WebGL 的現代瀏覽器 |

---

## 快速開始

```bash
npm install
npm run dev
```

開啟 Vite 印出的本機網址（通常是 [localhost:5173](http://localhost:5173/)）

| 指令 | 用途 |
| --- | --- |
| `npm run dev` | 開發伺服器 |
| `npm run build` | 型別檢查與正式建置 |
| `npm run preview` | 預覽建置結果 |

> **提醒：** 音訊預設靜音。第一次點擊或按鍵解鎖後，按 `M` 或進設定開啟聲音

---

## 操作

| 輸入 | 行為 |
| --- | --- |
| `W` / `↑` | 油門 |
| `S` / `↓` | 煞車 |
| `A` `D` / `←` `→` | 轉向 |
| `Space` | 甩尾 |
| `Shift` / `N` | 氮氣 |
| `C` | 切換鏡頭 |
| `R` | 重置車身 |
| `Esc` / `P` | 暫停 |
| `M` | 靜音切換 |
| 觸控墊 | 轉向 · 煞車 · 甩尾 · 氮氣（觸控模式油門自動） |
| 手把 | 左搖桿轉向 · 板機油門／煞車 · 按鍵甩尾／氮氣 |

---

## 賽道與車輛

| 賽道 | 氛圍 |
| --- | --- |
| Metro Sprint | 黃金時刻的都會賽道 |
| Azure Coast | 海邊小鎮與大橋 |
| Granite Pass | 高山隧道與高速彎 |
| Lava Canyon | 鍛造塔與熔岩河 |
| Neon Nights | 雨夜霓虹巨城 |

| 車輛 | 類型 |
| --- | --- |
| APEX GT | 均衡 |
| VORTEX F1 | 開輪 |
| BRUTE 4x4 | 重車 |
| RALLY RS | 甩尾 |
| PHANTOM X | 極速 |
| MUSTANG 66 | 肌肉車 |

---

## 專案結構

```
velocity-rush/
├── src/
│   ├── game/           # 引擎、賽道、車輛、世界、粒子、音訊、輸入
│   ├── ui/             # App 殼層、HUD、選單、樣式
│   └── main.tsx
├── qa/                 # 截圖佐證
├── public/
├── LICENSE
├── README.md
└── README.zh-TW.md
```

---

## 截圖

<p align="center">
  <img src="qa/02_metro_start.png" alt="Metro Sprint 起跑格" width="420" />
  <img src="qa/05_coast_bridge.png" alt="Azure Coast 大橋" width="420" />
</p>
<p align="center">
  <img src="qa/08_lava_forge.png" alt="Lava Canyon 鍛造場景" width="420" />
  <img src="qa/09_neon_city.png" alt="Neon Nights 夜城" width="420" />
</p>

---

## 第三方說明

| 項目 | 說明 |
| --- | --- |
| React · Three.js · Vite · TypeScript · Fontsource Orbitron / Rajdhani | 僅套用各套件本身授權 |

本倉庫的程式、文案與版面仍依下方 MIT。依賴套件授權**不會**一併授權整個專案

---

## 連結

| | |
| --- | --- |
| 遊玩 | [GitHub Pages 示範](https://reikama414.github.io/velocity-rush/) |
| 倉庫 | [velocity-rush](https://github.com/ReiKama414/velocity-rush) |
| 作者 | [ReiKama414](https://github.com/ReiKama414) |
| 作品集 | [個人網站](https://reikama414.vercel.app/) |
| 授權全文 | [LICENSE](./LICENSE) |

---

## License / 權限

**This project is released under the MIT License** — 本專案以 MIT 授權釋出，是全權保留預設之外的明確例外

Copyright (c) 2026 ReiKama414

- [GitHub](https://github.com/ReiKama414/velocity-rush)
- [個人網站](https://reikama414.vercel.app/)
- [授權全文](./LICENSE)

---

<sub>Velocity Rush · 瀏覽器街機賽車 · ReiKama414 · MIT License</sub>
