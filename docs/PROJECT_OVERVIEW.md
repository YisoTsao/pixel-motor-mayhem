# 專案總覽：技術、資料結構、目前功能與未完成項目

更新日期 2026-11-25。依 repo 現況整理（commit `fd6db14`），數據來源見各節引用的檔案。目前版本為**可玩開發版**，不是完整產品；完整產品的範圍與驗收見 [MASTER_PROMPT.md](prompts/MASTER_PROMPT.md) 與 [TASK_BACKLOG.md](planning/TASK_BACKLOG.md)。

---

## 1. 使用的技術

### 1.1 執行環境與建置

| 項目 | 版本或設定 | 用途 |
|---|---|---|
| Node.js | 22.12+（README 要求） | 開發、建置與測試 |
| TypeScript | 5.9 | 主要程式語言，`npm run typecheck` 以 `tsc --noEmit` 檢查 |
| Vite | ^7.3.8 | 開發伺服器與打包；`base: './'` 讓輸出可用相對路徑部署；兩個入口 `index.html`、`inspect.html` |
| Vite 分包 | `manualChunks` | 把 `@dimforge` 拆成 `rapier`、`three` 拆成 `three` |
| 平台建置 | `vite build --mode crazygames` | 輸出到 `dist-crazygames/` |

### 1.2 執行期函式庫（瀏覽器端）

| 套件 | 版本 | 角色 |
|---|---|---|
| `three` | ^0.187.0 | WebGL 3D 渲染：場景、攝影機、材質、Sprite 合併 |
| `@dimforge/rapier3d-compat` | ^0.21.0 | 3D 剛體物理（WASM），車輛唯一積分權威（見 VEHICLE_PHYSICS） |
| `react` / `react-dom` | ^19.3.1 | 只用於設定面板 `src/settings.tsx`；其餘 UI 以 DOM 操作完成 |
| Web Audio API | 瀏覽器內建 | 以程式合成引擎、輪胎、撞擊、倒數、完賽音與 8 小節洗牌配樂（`src/feedback.ts`） |
| CrazyGames SDK v3 | 執行期從 `sdk.crazygames.com` 載入 | 平台的載入、遊玩狀態、靜音、資料儲存與激勵廣告（`src/platform.ts`） |

### 1.3 開發與測試工具

| 工具 | 版本 | 用途 |
|---|---|---|
| `tsx` | ^4.23.15 | 以 `node --test` 執行 `tests/*.test.ts`（28 個 test 區塊） |
| `playwright` | ^1.65.1 | 瀏覽器端 e2e、流程、重播與平台測試；預設使用系統 Chrome，可用 `CHROME_BIN` 指定 |
| ESLint 9 + typescript-eslint 8 | — | `npm run lint`，範圍 `src`、`tests`、`tools` |
| Prettier 3 | ^3.10.1 | 格式：無分號、單引號、尾逗號 all、printWidth 100 |
| `@napi-rs/canvas` | ^1.2.0 | `tools/bake-track.ts` 在 Node 中繪製路牌與賽道貼圖 |
| `@types/three`、`@types/react`、`@types/node` | 與上列對應 | 型別 |

### 1.4 美術與資產管線（離線工具）

| 工具 | 用途 |
|---|---|
| Python 3 + Pillow | `tools/vehicle.py` 生成 V01 體素與圖集；`tools/validate.py` 驗證；`tools/palette.py` 產生色盤 |
| Blender（無頭模式，`--background --factory-startup`） | `tools/blender_asset.py` 匯出 `cherry.glb`；`art/vehicles/cherry-bomb-body.blend` 為可編輯來源 |
| Node 腳本 | `tools/assets.mjs` 串起 `npm run assets` 全流程；`tools/bake-track.ts` 烘焙賽道 |
| FFmpeg（選用） | `tools/lab-film.mjs` 錄影，可用 `FFMPEG_BIN` 指定 |

### 1.5 平台與部署

- **靜態網站**：沒有後端、沒有登入、沒有資料庫。`dist/` 與 `dist-crazygames/` 皆需透過 HTTP 開啟。
- **無外部字體**：使用系統字體 fallback。
- **授權**：`public/licenses/` 內含 three、react、react-dom、rapier 授權檔。
- **未發布**：CrazyGames Preview、真實廣告與上架皆未進行。

### 1.6 規格與 AI 協作規則

- 規格以 `docs/` 為權威（美術、規則、渲染、資產、架構、物理三份）。
- `AGENTS.md` 與 `CLAUDE.md` 是給 AI 協作者的守則。`PROJECT_STATE.md` 是每次任務結束必須更新的狀態檔。

---

## 2. 資料夾結構與各資料夾的內容

```
pixel-motor-mayhem/
├── README.md              入口：啟動、操作、測試、建置指令
├── AGENTS.md              AI 開發守則
├── CLAUDE.md              Claude Code 專案指令
├── PROJECT_STATE.md       目前開發狀態（權威狀態檔）
├── ASSET_MANIFEST.json    資產來源、授權與 visualSignOff 狀態
├── package.json / package-lock.json   依賴與 npm scripts
├── tsconfig.json / vite.config.ts / eslint.config.js / .prettierrc.json
├── index.html             遊戲入口頁
├── inspect.html           資產檢視器入口頁
├── src/                   遊戲原始碼（TypeScript + 一個 TSX）
├── tests/                 自動化測試（node:test + tsx）
├── tools/                 測試、資產、錄影與平台驗證腳本
├── public/               build 時原樣複製的靜態資產
├── art/                   美術來源檔（Blender、色盤）
├── references/concept/    概念圖與其生成提示詞
├── reports/               測試與效能的機器輸出（JSON／log）
├── screenshots/           實際遊戲與資產檢視器截圖
└── docs/                  規格、計畫、報告與提示詞（索引見 docs/README.md）
```

以下 `node_modules/`、`dist/`、`dist-crazygames/` 為產生物，已列入 `.gitignore`。

### 2.1 `src/`：遊戲程式（約 4,000 行）

| 檔案 | 行數 | 內容 |
|---|---:|---|
| `main.ts` | 1,168 | 入口與主迴圈：畫面狀態機（home／grid／race／pause／results）、賽事模式、輸入、鏡頭、結算、HUD |
| `scenery.ts` | 454 | Motorville 場景：道路、建物、路牌、看台、加油站、樹與地標，建立碰撞與批次合併 |
| `physics.ts` | 333 | Rapier 世界、`Car` 類別（四輪懸吊、抓地、漂移、氮氣、能量）、`Clock`（固定步長 1/60 s）、底盤設定 V01–V03 |
| `profile.ts` | 201 | 存檔模型（Profile）、獎勵計算、挑戰、塗裝解鎖與讀寫 |
| `model.ts` | 201 | V01 車身模型、車輪、駕駛艙（cockpit） |
| `race.ts` | 182 | `Entry`：單車進度、圈數、gate、維修道、分支捷徑、零件安裝、重置、Bot 駕駛邏輯 |
| `feedback.ts` | 175 | 合成音效與配樂、粒子池、撞擊回饋 |
| `fixtures.ts` | 154 | 試車場的坡道與跳台，建立碰撞體 |
| `track.ts` | 138 | 賽道中心線（CatmullRom 曲線，300 點）、九個 gate、維修道、分支與土路捷徑、最近點索引 |
| `showroom.ts` | 90 | 車庫轉台與工作室 |
| `platform.ts` | 88 | CrazyGames SDK 封裝；未在平台環境時自動退回 `localStorage` |
| `kitModel.ts` | 108 | V01 的可拆零件模型（引擎蓋、輪組、車底、車尾附件） |
| `inspect.ts` | 115 | `inspect.html` 的資產檢視器邏輯 |
| `checkpoints.ts` | 95 | CP 模式：動態檢查點與計分窗口 |
| `crown.ts` | 98 | CC 模式：王冠持有、碰撞轉移、保護時間、計分 |
| `parts.ts` | 53 | 改裝零件表與數值修正、賽中零件抽選 |
| `telemetry.ts` | 52 | 試車場錄製（最近 5 分鐘，固定 tick）與 JSON 匯出 |
| `baked.ts` | 62 | 讀取烘焙的賽道網格（`motorville.mesh.gz`） |
| `coloredMesh.ts` | 29 | 同材質網格合併，降低 draw calls |
| `landmarks.ts` | 31 | 地標座標（餐廳、看台）與景觀佈局 |
| `preferences.ts` | 35 | 設定（音效、音樂、音效開關、自動油門、畫質）的讀寫 |
| `settings.tsx` | 81 | React 設定面板 |
| `drafting.ts` | 38 | 跟車尾流（drafting）計算 |
| `style.css` | — | 介面樣式與字體 fallback |
| `vite-env.d.ts` | 1 | Vite 型別宣告 |

### 2.2 `tests/`：自動化測試（8 個檔案，約 28 個 test 區塊）

| 檔案 | 驗證內容 |
|---|---|
| `physics.test.ts` | 17 個區塊，對應 P01–P20 中可自動化的案例（加減速、煞車、懸吊、斜坡、碰撞、重置、重播） |
| `pack.test.ts` | 2 個區塊，含八車 GP 的整體流程（20 種子、160 台次完賽的資料見 `reports/pack-20.json`） |
| `crown.test.ts` | CC 持冠、轉移、保護與排名 |
| `checkpoints.test.ts` | CP 模式 180 秒的計分窗口 |
| `race.test.ts` | V01 Bot 在車輪物理下完成三圈且順序正確 |
| `track.test.ts` | 維修道表面與共用抽選、空間索引與完整搜尋一致、逆向 gate 與跳過維修道的處理（3 個區塊） |
| `profile.test.ts` | 首次完賽解鎖塗裝並只發一次獎勵、DNF 保留 debut、挑戰獎勵只領一次（2 個區塊） |
| `chassis.test.ts` | P08：前三台底盤在柏油、草地與土路上各自的質量與輪組幾何 |

執行：`npm test`；完整 QA 加 `PMM_FULL_QA=1`。

### 2.3 `tools/`：腳本

| 腳本 | 類型 | 用途 |
|---|---|---|
| `assets.mjs` | Node | `npm run assets` 總入口，串接 Python、Blender 與烘焙 |
| `vehicle.py` | Python | 生成 Cherry Bomb 的體素、24 層 RGBA 圖集、合併外表面 |
| `blender_asset.py` | Blender | 無頭匯出 `cherry.glb` |
| `validate.py` | Python | `npm run assets:validate`，比對圖集與網格覆蓋與繞序 |
| `palette.py` | Python | 產生 `art/materials/palette.*`（14 色族，每族 4 階） |
| `bake-track.ts` | Node | 把 Motorville 烘焙為 `motorville.json` 與 `motorville.mesh.gz` |
| `browser.mjs` | Node | 共用的 Playwright 啟動函式 |
| `drive.mjs` | e2e | `npm run test:e2e`：三鏡頭、暫停、重置、觸控模擬，輸出截圖 |
| `finish-race.mjs` | e2e | `npm run test:finish`：從選賽到結算、購買與重載，不走直接完賽捷徑 |
| `replay-check.mjs` | e2e | 鏡頭切換重播一致性，輸出 `reports/camera-replay.json` |
| `platform-check.mjs` | e2e | `npm run test:platform`，SDK 本機模式事件與資料 round trip |
| `controls-check.mjs` | e2e | 鍵盤與觸控控制檢查 |
| `capture-asset.mjs` | e2e | 擷取資產檢視器畫面 |
| `lab-film.mjs` | e2e | 錄製試車影片（`reports/footage/` 內的 chase、cockpit、isometric 影片），需要 FFmpeg |
| `drift-trace.ts` | Node | 單車甩尾軌跡追蹤（物理除錯） |

### 2.4 `public/`：執行期靜態資產

| 檔案 | 大小（約） | 內容 |
|---|---:|---|
| `assets/cherry.glb` | 99 KB | V01 車身模型（Blender 匯出，外表面合併） |
| `assets/cherry.json` | 81 KB | V01 元資料：schemaVersion、voxelSize 1/16 m、slices、quads、sockets（掛點）、collider、palette、bounds |
| `assets/cherry-stack.png` | 3 KB | V01 的 24 層 RGBA 圖集（純切片展示用） |
| `assets/motorville.json` | 1 KB | 烘焙賽道的描述檔：`vertices`（頂點總數）與 `groups`（每組的 start、count、texture） |
| `assets/motorville.mesh.gz` | 283 KB | 烘焙賽道的頂點資料（gzip），與 `motorville.json` 配對 |
| `assets/motorville-sign-0..7.png` | 6–12 KB 各 | Motorville 的 8 張路牌與招牌貼圖 |
| `licenses/*.txt` | — | 第三方授權：three、react、react-dom、rapier |

### 2.5 `art/` 與 `references/`

| 路徑 | 內容 |
|---|---|
| `art/vehicles/cherry-bomb-body.blend` | V01 車身的 Blender 來源檔（可編輯） |
| `art/materials/palette.json` | 14 個色族（race-red、teal、mustard、cream、ink、asphalt、caramel、grass、sky、rubber、metal、plum、shadow、warning） |
| `art/materials/palette.png` | 色盤預覽 |
| `references/concept/v01-cherry-bomb-candidate.png` | V01 概念圖（candidate，**尚未核准**） |
| `references/concept/V01.md` | 概念圖生成提示詞與狀態 |

### 2.6 `reports/`：機器輸出（約 2 MB）

| 檔案或目錄 | 內容 |
|---|---|
| `physics/v01-r1/*.json` | P02、P04、P05、P06、P08、P09–P12、P19 的原始物理數據 |
| `pack.json`、`pack-20.json`、`bot-gp.json` | 八車 GP 結果；`pack-20.json` 為 20 種子、160 台次完賽資料 |
| `crown.json`、`crown-flow.json` | CC 持冠計分與瀏覽器結算流程 |
| `checkpoints.json`、`checkpoint-flow.json` | CP 計分窗口與流程 |
| `finish-flow.json` | 完賽、領幣、買塗裝、重載的端到端紀錄 |
| `camera-replay.json` | 鏡頭切換重播的終點差 |
| `browser.json`、`browser-before-batching.json`、`browser-software.json` | 效能取樣（合併前後與 SwiftShader） |
| `platform-local.json`、`build-platform.log` | CrazyGames 本機 SDK 事件與平台建置紀錄 |
| `build.log`、`assets.log`、`tests.tap` | 建置、資產與測試的文字輸出 |
| `footage/*.mp4`、`inputs.json`、`summary.json` | 試車影片（chase、cockpit、isometric）與輸入與摘要 |

### 2.7 `screenshots/`：截圖（32 張）

- 遊戲畫面：`home.png`、`garage.png`、`chase.png`、`isometric.png`、`cockpit.png`、`mobile.png`、`crown-chase.png`、`crown-results.png`、`checkpoint-rush.png`、`checkpoint-results.png`、`results.png`、`drift.png`、`jump.png`、`landing.png`、`turbo.png`、`tuning.png`
- V01 資產：`v01-front`、`v01-side`、`v01-rear`、`v01-top`、`v01-low`、`v01-quarter`、`v01-stack`、`v01-exploded`
- 站房（Motorville 加油站）：`station-front`、`station-side`、`station-rear`、`station-low`、`station-quarter`
- 前版比較：`home-before-material-fix.png`

---

## 3. 資料結構與儲存

### 3.1 瀏覽器端持久化資料

本專案沒有伺服器。持久化資料只存在玩家瀏覽器中，所有讀寫都包在 `try/catch`。當 CrazyGames SDK 可用時，`platform.storage` 會改用 SDK 的 `data` API，否則使用 `localStorage`（見 `src/platform.ts`）。

| 鍵名 | 來源 | 內容 |
|---|---|---|
| `motorville.profile.1` | `src/profile.ts` | 玩家存檔（JSON，見 3.2） |
| `pmm.settings` | `src/preferences.ts` | 設定（JSON，見 3.3） |
| `pmm.v1.best` | `src/profile.ts` | 舊版最佳時間。只在 `motorville.profile.1` 不存在時讀取一次，用於遷移 |

### 3.2 存檔 Profile（version 1）

```ts
interface Profile {
  version: 1               // 目前唯一版本；不是 1 時會忽略並回到新存檔
  completed: AwardId[]     // 已達成的挑戰
  claimed: AwardId[]       // 已領取獎勵的挑戰
  driftSeconds: number     // 歷次完賽累計漂移秒數
  crownBest: number        // 單場 CC 持冠最長秒數
  lapBest: number          // 最佳單圈時間（秒）
  tokens: number           // 代幣（車庫貨幣）
  wins: number             // 勝場數
  races: number           // 完賽或中途離開的場次數
  best: number             // GP 最佳總時間（秒）
  unlocked: number[]       // 已解鎖的塗裝索引；0 永遠解鎖
  paint: number            // 目前裝備的塗裝索引
  lastEvent: string        // 最後一場賽事識別，用於防止同一場重複獎勵
}
```

**讀取時的容錯規則**：數值欄位需為有限的非負數；陣列欄位只保留已知 ID；`unlocked` 只保留合法索引；`paint` 必須在 `unlocked` 內；若舊存檔沒有 `completed` 但已有完賽紀錄，自動補上 `debut`。

### 3.3 設定 Preferences

```ts
interface Preferences {
  sound: boolean          // 總音效
  music: boolean          // 配樂
  effects: boolean        // 特效與提示音
  autoThrottle: boolean   // 觸控自動油門，預設 true
  quality: 'auto' | 'low' | 'standard' | 'high'
}
```

畫質提供 480×270、640×360、960×540 三個渲染解析度上限（見 PERFORMANCE_REPORT）。`auto` 使用裝置預設。

### 3.4 靜態遊戲資料（寫在程式中）

| 資料 | 位置 | 內容 |
|---|---|---|
| 零件表 `parts` | `src/parts.ts` | 12 個零件（4 個原廠件 E01、T01、S01、R01，8 個可抽選件 E02、E03、T02、T03、S02、S03、R02、R03），分為 engine、tires、suspension、rear 四槽 |
| 零件數值 `modifiers` | `src/parts.ts` | 每個零件對速度、加速、轉向、抓地、能量、氮氣、偏航等的係數 |
| 抽選規則 `drawParts(seed, lap)` | `src/parts.ts` | 以種子與圈數做確定性洗牌，取 3 張給 A／B／C 三條維修道 |
| 塗裝 `paints` | `src/profile.ts` | 10 種顏色（第 0 項為原廠色，其餘為 hex） |
| 塗裝名稱 `finishes` | `src/profile.ts` | 10 個名稱，例如 Club red、Seafoam、Midnight |
| 挑戰 `challenges` | `src/profile.ts` | 6 項：Club debut（15）、Sideways club（20）、Back in contention（30）、Dirt scout（20）、Clean run（25）、Fairground royalty（25），括號為代幣獎勵 |
| 賽道 gate | `src/track.ts` | 九個 gate 座標，依序檢查進度 |
| 維修道 | `src/track.ts` | pitEntry = 261，三條車道（A／B／C） |
| 分支捷徑 | `src/track.ts` | 兩個 branch gate 與 `shortcut` 折線 |
| 王冠起點 | `src/crown.ts` | `crownStart = (0, 0, -32)`；網格 `crownGrid(i)` |
| 試車場 | `src/fixtures.ts` | `labOrigin = (420, -180)` 與坡道、跳台參數 |
| 色盤 | `art/materials/palette.json` | 14 個色族，每族 4 階 |

### 3.5 執行期資料（記憶體中，不持久化）

| 結構 | 檔案 | 內容 |
|---|---|---|
| `Car` | `physics.ts` | Rapier 剛體、四輪的負荷與壓縮、滑移、能量、接觸、漂移與氮氣狀態、零件 |
| `Input` | `physics.ts` | 每 tick 的控制輸入：`gas`、`brake`、`turn`、`drift`、`boost` |
| `Entry` | `race.ts` | 單車賽況：`lap`、`next`（下一個 gate）、`finish`、`bestLap`、`resets`、`pitLap`、`pitChoice`、分支狀態、`seed` |
| `Crown` | `crown.ts` | 王冠持有者 `holder`、各車 `scores`、剩餘時間、保護時間、加時 |
| `CheckpointRush` | `checkpoints.ts` | 180 秒總時、12 秒窗口、`scores`、`achievedAt`、目前檢查點索引 |
| `RunStats` | `profile.ts` | 一場結束時的統計：漂移秒數、是否逆轉、走捷徑、無重置完賽、持冠秒數、最佳圈 |
| `LabRecording` | `telemetry.ts` | 試車錄製的環形緩衝，最多 18,000 筆（5 分鐘 × 60 Hz），每筆含位置、旋轉、速度、滑移、能量、輪荷重與壓縮量 |

### 3.6 美術與資產資料

- **V01 體素模型**：1/16 m 體素，`cherry.json` 中的 `slices` 與 `quads` 是合併後的外表面四邊形；`sockets` 為零件掛點；`collider` 為碰撞盒。
- **Motorville 烘焙網格**：`motorville.json` 記錄頂點總數與各群組（start、count、texture），`motorville.mesh.gz` 為對應的頂點資料，由 `tools/bake-track.ts` 產生。
- **資產授權狀態**：`ASSET_MANIFEST.json` 內每項有 `origin`（原創來源）與 `visualSignOff`（目前皆為 pending）。`approvedReferences` 目前為空陣列。

### 3.7 報告與證據資料

`reports/` 與 `screenshots/` 是某一時點的快照，數字以 JSON 為準。PROJECT_STATE 的實測摘要與 PHYSICS_TEST_REPORT 都引用這些檔案。

---

## 4. 目前已實作的功能

### 4.1 畫面與流程

- **首頁**（`/` 首次進入會直接開賽；`/?menu` 開啟首頁）：Events、Garage、Settings。
- **Events**：選 GP、CC 或 CP 模式。
- **賽前**：三秒倒數。
- **比賽中暫停**（Esc、失焦自動暫停）：Resume、Settings、Discard。Discard 會放棄本局，不發完賽代幣。
- **結算頁**：排名、時間、獲得代幣與挑戰達成。
- **車庫**：3D 轉台展示車輛、塗裝購買與裝備、紀錄、Test drive。
- **試車場**（Test drive）：長直線與左右坡道；Tune 可在暫停時調參數；Export 匯出最近五分鐘的遙測 JSON。正式賽事會恢復基準調校。
- **設定**：畫質（auto／low／standard／high）、音效、音樂、特效、自動油門、預設值。儲存失敗時會顯示提示，但設定仍在本次工作階段生效。

### 4.2 駕駛

- W／↑ 加速，S／↓ 煞車；停穩後持續按住可倒車，A／D 或方向鍵轉向。
- Space 甩尾，Shift 氮氣（有能量限制，持續使用會耗能）。
- C 循環三種鏡頭：追車、正交俯視、車內。
- R 回到最近合法檢查點，Esc 暫停。
- 觸控：預設自動油門，可在設定改為手動。
- 同一世界、同一物理，三種鏡頭切換不影響結果（鏡頭重播測試）。

### 4.3 GP 大獎賽（核心模式）

- 三圈、九個 gate、八車（玩家 + 七台 Bot）。Bot 使用與玩家相同的車輛控制器。
- 前兩圈在最後一段可進入維修道，穿過 A／B／C 門安裝該局共用抽選的零件。
- 有一條土路捷徑（分支 gate 1、2）。
- 按 R 會回到最近合法的 gate 位置（`Entry.reset()`），並累計 `resets`。完賽獎勵的「無重置」挑戰依此判斷。
- 完賽獎勵：基礎 20 代幣，前三名另加 30／20／10，首次完賽另加 15。
- 同一場賽事的獎勵只領一次（`lastEvent` 防重複）。

### 4.4 CC 王冠追逐

- 150 秒，王冠起點在中央廣場。
- 持冠秒數累積計分，最高者勝；同分會加時。
- 撞擊達門檻才能搶冠，轉移後有兩秒保護。
- 挑戰「Fairground royalty」需單場持冠 20 秒以上。

### 4.5 CP 動態檢查點

- 180 秒，每個 12 秒窗口會在賽道中心線上生成新的檢查點（以種子決定位置）。
- 窗口內前三名依序得 5／3／1 分。
- 有 `CheckpointRush` 的測試覆蓋。

### 4.6 改裝與公平性

- 四個槽位：引擎、輪胎、懸吊、車尾，每槽有原廠件與可抽選件。
- 賽中零件只在維修道安裝，正式 GP 以原廠件起跑，確保公平。
- 車庫試車可自由配置，會同步更新車身的引擎蓋、輪組、車底與車尾附件。

### 4.7 成長系統

- **代幣**：完賽與挑戰獎勵取得；購買塗裝每件 30 代幣。
- **塗裝**：10 種，可購買與裝備，不影響性能。
- **挑戰**：6 項生涯挑戰，達成後可領取代幣（每項 15–30）。
- **紀錄**：GP 最佳時間、最佳單圈、漂移累計秒數、CC 最長持冠、勝場與場次數。

### 4.8 物理與車輛

- V01 Cherry Bomb 完整可駕駛，使用 Rapier 動態剛體，四輪懸吊、抓地圓、漂移與能量。
- 固定步長 1/60 秒，單一積分權威。
- 合法重置會清除剛體速度；車車碰撞有保護。
- V02、V03 底盤僅存在於物理實驗室，沒有完整的車身與駕駛艙。

### 4.9 聲音與回饋

- 以 Web Audio 程式合成：引擎、輪胎、撞擊、倒數、完賽提示音。
- 八小節洗牌配樂，可由設定關閉。
- 粒子池：煞車與煙塵。
- 平台靜音設定會被優先服從。

### 4.10 渲染與效能

- 車身材質合併，draw calls 從 237 降到 73（SwiftShader 取樣，見 PERFORMANCE_REPORT）。
- 外表面合併、場景 gzip 離線、路牌並行載入、賽道最近點空間索引。
- Apple M1 Pro／Chrome 無頭取樣：frame median 16.7 ms，p95 66.6 ms（未達 60 FPS 目標）。

### 4.11 平台與除錯

- **CrazyGames SDK v3**：loading、gameplay start／stop、靜音、`data` 儲存、激勵廣告（結算後可選，廣告錯誤時保留原獎勵）。已在官方 local 模式驗證，並非真實廣告。
- **除錯**：F3 切換遙測覆蓋層；`?telemetry` 參數啟用。
- **資產檢視器**：`/inspect.html` 支援正、側、後、頂、低角、四分之三視圖、拖曳轉台、純切片、爆炸圖與封閉表面比較。

### 4.12 自動化驗證

- 28 個單元與整合測試區塊（`npm test`）。
- 瀏覽器 e2e：三鏡頭、觸控、暫停、重置、完賽流程、平台 SDK、鏡頭重播。
- 資產驗證：圖集與外表面覆蓋、繞序與 GLB 色盤比對。

---

## 5. 未完成的功能與待驗收項目

對照 [MASTER_PROMPT.md](prompts/MASTER_PROMPT.md) 的完整產品目標與 [TASK_BACKLOG.md](planning/TASK_BACKLOG.md)。

### 5.1 內容數量（完整版目標與目前數量）

| 項目 | 目標 | 目前 | 狀態 |
|---|---:|---:|---|
| 車輛 | 12 | 1 可駕駛（V01）；V02、V03 僅在物理實驗室 | V02–V12 未交付（B09 NOT_STARTED） |
| 地圖 | 8 | 1（M01 Motorville Fairgrounds） | M02–M08 未開始（B10 NOT_STARTED） |
| 競賽模式 | 8 | 3（GP、CC、CP） | CG、TT、LS、ST、RB 未開始（B11） |
| 功能零件 | 60 | 12 個零件（含 4 個原廠件） | 缺大部分（B09） |
| 塗裝 | 30 | 10 | 缺 20 種 |
| 生涯挑戰 | 完整 | 6 | 完整挑戰與收藏未完成 |
| UI 畫面 | UI01–UI25 | 首頁、選賽、車庫、試車、暫停、設定、結算、紀錄 | 其餘畫面與完整介面未完成（B12） |
| 語系 | 兩種 | 英文 | 第二語系未做 |

### 5.2 尚未實作的功能

- **V02–V12 車輛**：每車需要獨立輪廓、掛點、駕駛艙與同條件調校。
- **M02–M08 地圖**：每張需要原創路網、策略、機關與 20 組 Bot 完賽驗證。
- **CG、TT、LS、ST、RB 五個模式**：各需計分、勝負、Bot、HUD 與結算。
- **完整零件與成長**：60 件功能件、30 種塗裝、完整收藏與挑戰；存檔遷移機制目前只有版本 1。
- **完整 UI**：UI01–UI25 中多數畫面與完整語系。
- **正式配樂與完整音效**：目前為程式合成的單一配樂與基本音效，缺各地圖聲景與完整特效。
- **多人連線**：本機權威房間、八人、斷線重連、預測校正與 Bot 補位，皆未開始（B14）。
- **低動態設定與無障礙**：設定面板目前只有畫質、音效、音樂、特效、控制選項，沒有低動態或無障礙選項（MASTER_PLAN 階段 8 要求的低動態設定尚未出現在程式中）。

### 5.3 已實作但尚未通過驗收的功能

| 項目 | 缺口 |
|---|---|
| 美術基準 | V01 與 Motorville 狀態為 candidate，`approvedReferences` 為空，`visualSignOff` 皆 pending（B08 BLOCKED） |
| 真人手感 | 鍵盤與觸控手感簽核未完成；自動駕駛採測試時鐘，不算真人遊玩 |
| 物理測試 P01–P20 | 大部分已實測，但 P03–04 的完整穩態側向加速度、P06 反打與碰撞後手感、P13 全部翻覆情境、P18 三種車型 5% 平衡、P19 真實瀏覽器長時壓力、P20 實機觸控仍 pending（見 PHYSICS_TEST_REPORT） |
| M01 場景 | 合法捷徑群組、全區碰撞覆蓋、完整場景資產預算、區段視覺驗收未完成（B05 IN_PROGRESS） |
| 冠賽與 GP 平衡 | Bot 出彎與避障、CC 平衡、DNF 與同分邊界案例需補（B06） |
| 效能 | 桌機 p95 66.6 ms 高於 60 FPS 預算；手機實機、溫度、耗電與長時記憶體未測（B13） |
| 平台 | CrazyGames Preview、真實廣告填充、上架審核、雲端帳號同步未進行（B15） |
| 授權與商標 | 字體、素材與依賴授權完整審核、商標檢索未完成（RELEASE_CHECKLIST） |
| 發行 | 公開上架需外部權限；目前沒有公開發布（B16 NOT_STARTED） |

### 5.4 文件之間需要統一的地方

- **CP 模式狀態不一致**：`TASK_BACKLOG.md` 的 B11 把 CP 列為 NOT_STARTED，但 `src/checkpoints.ts` 已實作且有測試。建議把 B11 改為 CP 已實作、其餘五個模式未開始。
- **PROJECT_STATE 與 TASK_BACKLOG 的未完成清單重疊**：建議以 TASK_BACKLOG 為任務狀態來源，PROJECT_STATE 只保留當次實測摘要。
- **音樂**：FINAL_DELIVERY_REPORT 寫「原創合成配樂」已完成，PROJECT_STATE 則把「音樂」列為未交付。兩者描述的是不同完成度，建議在文件中寫明「單一合成配樂已完成，完整配樂未完成」。
- **零件數量**：FINAL_DELIVERY_REPORT 寫「十二件可測件」，實際零件表有 12 項，其中 4 項為原廠件，可抽選件只有 8 項。
