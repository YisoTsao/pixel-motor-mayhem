# Environment Art V7.1 — Progress

Spec: Environment Art V7.0 + V7.1 (M14 night addendum), art masters `docs/environment/ENV_ART_001–012.png`.
Five official maps only: M01 Motorville (0.67 km), M11 Pinewood (2.56 km), M12 Saltwater (2.98 km), M13 Emberfall (3.22 km), M14 Moonlit (3.44 km).
Rule from the spec: quality lab and M01 first, then one map at a time; fix assets before moving on.

Last update: 2026-12-10（第二輪：M01 接材質庫）。

## Status by phase

| Phase | Status | What exists / what is missing |
| --- | --- | --- |
| 0 Masters, analysis, before shots, inventory | **done** | All 12 masters read. In-race "before" stills (4 s / 25 s / 50 s, autopilot) + renderer stats for all five maps: `screenshots/env-before/<map>/`. Inventory: [ASSET_INVENTORY.md](ASSET_INVENTORY.md) (`node tools/env-inventory.mjs`). |
| 1 Blender Asset Factory | **partial** | `tools/env_factory.py` + `art/environment/factory/assets.json`: 6 generators (layered conifer, broadleaf, chiselled boulder, grass/flower clump, shrub, retaining wall), 25 assets, fixed seeds, JSON config, near + far LOD, per-asset GLB, Cycles preview per asset, contact sheet, manifest, editable `factory.blend`. Executed: 25/25 watertight. **Missing:** modular buildings, guardrails, signs, road props, palms, bamboo, all M14 Japanese props as factory generators (the kits still have their pixel-era versions). |
| 2 Stylized material library | **done (v1)** | `tools/env_texlib.py`, `tools/env_recipes.py`, `tools/env_materials.py`, config `art/environment/materials/materials.json`. 100 materials × {basecolor, normal, roughness, ao, height} at 512 px, seamless, 4 m per tile, built from shapes (stones, bricks, boards, blades, leaves, facets) not noise. All 16 required families exist: Asphalt, Concrete, Cobblestone, Grass, DryGrass, Dirt, Gravel, Brick, Plaster, StoneWall, Wood, Granite, CoastalRock, Basalt, RoofTile, PaintedMetal (+ night asphalt, moss, leaf litter, cedar bark, lava…). 34 signage/stripe tiles (windows, signs, kerb, checker, containers…) are the hand-drawn pixel tiles re-rendered at 512 px with a bevel normal, **not repainted**. Cycles board: `art/environment/materials/board.png`. |
| 2 runtime | **done** | Atlases `public/assets/env-atlas-{hi,lo}.json` + WebP (hi colour 2880 px 1.75 MB, lo 1440 px 0.53 MB, shared 7-bit lossless normal/height pack 1.83 MB). `src/world/atlas.ts`: derivative-TBN normal mapping on kit meshes, terrain height-blend of the top-2 materials, smooth flat/steep projection cross-fade, smooth grass A/B split, two-scale macro tone variation, distance fade sized to the atlas. `?envArt=legacy` and the "Pixel picture" setting keep the old pixel atlas. Cel bands soften on normal-mapped materials (`PW_DETAIL` in `src/comic.ts`). |
| 3 Environment Quality Lab | **done (v1)** | `envlab.html` / `src/lab/envLab.ts`: test plot with every terrain zone (grass, dirt verge, gravel shoulder, rock bank, leaf litter, sand), asphalt + kerbs, factory walls/trees/rocks/shrubs, 700 instanced clumps, kit buildings, real V01 car; game renderer settings (hybrid picture, 4× MSAA, PCF shadows, soft cel bands, ink pass, day rig). `node tools/env-lab-capture.mjs` (ATLAS=legacy for before) → `screenshots/env-lab/`. Fixes made from lab review: dirt "polka dots", gravel contrast, wall pillow creases, moss saturation, shrubs floating, broadleaf faceting. |
| 4 M01 Motorville | **done（第一版，2026-12-10 第三輪）** | 材質庫地面（`src/world/libraryGround.ts`）、工廠植被改為依鏡頭距離切換 LOD 的 InstancedMesh（`ProximityScatter`）、白色尖頭木柵欄（全外圈）、紅白藍旗飾、花壇、三段石砌擋土牆＋抬高草坪、摩天輪、旋轉木馬、平滑森林丘陵環（取代 voxel 階梯丘）、平滑背景山稜（`Backdrop(track, smooth)`），全部在 `src/fairgroundArt.ts`。像素畫面保留舊版。**未做：** 看台、餐館、加油站等建築重製（仍為程式方塊）、實機測試、美術簽核。 |
| 5 M11 Pinewood | **partial** | Materials upgraded; 13 kit assets replaced by factory versions (5 pines, oak, maple, 4 rocks, 2 shrubs). Missing: waterfall, retaining-wall placement along the road, valley dressing, ground-cover placement. |
| 6 M12 Saltwater | **materials only** | Library applied; no geometry work yet. |
| 7 M13 Emberfall | **materials only** | Basalt / lava crust / black sand / ash from the library; no geometry work yet. |
| M14 Moonlit (V7.1) | **partial（夜間渲染與驗收截圖完成）** | Night Environment Rendering Profile（`src/world/nightProfile.ts`，desktop／mobile 兩檔）：頭燈照射下的回歸反光（路面標線、路緣、警示箭頭、護欄反光片）、最近路燈的固定數量點光源（桌面 2、手機 0）、尾燈／煞車燈光暈、夜間半透明甩尾煙、手機加濃距離霧、柔和頭燈光束、遠方城市燈火可見。10 張驗收截圖已用實際遊戲拍攝（`screenshots/env-after/moonlit-acceptance/`）。**未做：** 竹林、苔蘚石牆擺放、凸面鏡與日式標誌的工廠化、道路幾何分析、神社區域加強。 |
| 8 Performance & regression | **partial** | M01 改用 ProximityScatter 後三角形低於改前；M14 夜間項目幾乎無額外成本。實機測試 pending。見下表。 |
| 9 Delivery | **partial** | Delivered: generators, configs, material maps, runtime atlases, factory GLBs, `.blend`, previews, manifest, inventory, before/after stills (M11–M14). Missing: M01 after, biome configs, new course cards, mobile device tests. |

## Commands

```
npm run env:materials   # Blender: 100 materials + atlases + board, then WebP pack (tools/env_pack.py)
npm run env:factory     # Blender: factory assets, GLBs, previews, manifest, public/assets/env-factory-kit.glb
npm run assets:pinewood # (and :moonlit) rebuild site kits; factory overrides applied in tools/pixel_kit.py run()
node tools/env-inventory.mjs
node tools/env-lab-capture.mjs                       # needs vite preview on :5191
OUT=screenshots/env-after/<map> TRACK=<map> SHOTS=4,25,50 GAME_URL=http://127.0.0.1:5191 node tools/world-race-capture.mjs
```

## Measured results (this session)

Environment: MacBook M2, Chrome via Playwright, **no GPU acceleration**, 1280×720, quality high. Frame times are not meaningful here; triangles and draw calls are.

- `npm run typecheck`, `npm run lint`: pass. `npm test`: 67 pass / 2 skipped / 0 fail (same as before V7).
- `npm run test:worlds`: M11–M14 each 3/3 (road and pit lanes free of colliders, shortcut free, bake matches live build).
- Kits rebuilt watertight: pinewood 50 assets 16,048 tris; moonlit 49 assets 14,400 tris (kit totals, one copy each).
- Factory: 25 assets, near 120–628 tris, far LOD 20–132 tris, 0 open edges.
- Env lab (hi atlas): 46–64 draw calls, 272–295k triangles. Sugi reduced to 6 sides (244/220/172 tris) after the M14 measurement.

See the performance table at the end for in-race numbers.

## Known gaps / risks

- Download: hi atlas set 3.6 MB vs. the old 0.1 MB pixel atlas (lazy-loaded per course, not in the first-play bundle). KTX2/Basis would cut GPU memory; no encoder in the toolchain yet.
- Library maps are 70 MB of PNG under `art/environment/materials/*/`; reproducible from seeds — decide whether to commit them or only the configs + runtime atlases.
- Signage tiles are upscaled pixel art; they need real repaints to match ENV_ART_011.
- Real-device (iOS Safari / Android) performance and readability: **pending**.
- Art sign-off against ENV_ART masters: **pending** (agent review only).

## In-race performance (before → after, triangles / draw calls)

Autopilot GP, stills at 4 / 25 / 50 s, 1280×720 high, Chrome without GPU (`renderer.info`). The cars are not at the same spot in both runs (autopilot timing varies), so compare ranges, not single frames. 0 page errors besides the missing favicon.

| Map | Before (tris) | After (tris) | Draw calls before → after | Change |
| --- | --- | --- | --- | --- |
| M11 Pinewood | 491k–557k | 606k–663k (LOD 70 m) | 219–362 → 268–371 | factory trees/rocks; +~20% |
| M12 Saltwater | 391k–608k | 405k–576k | 189–362 → 193–354 | materials only; unchanged |
| M13 Emberfall | 647k–703k | 562k–682k | 337–571 → 328–553 | materials only; unchanged |
| M14 Moonlit | 603k–677k | 765k–838k (LOD 70 m, 6-sided sugi)；夜間設定檔後 732k–856k | 233–345 → 229–392 | sugi ×9.4k; **+~20–25%, open** |
| M01 Motorville | 383k–490k | hi 349k–483k／lo 328k–474k（第三輪，ProximityScatter 近 LOD：hi 60 m、lo 36 m 鏡頭距離） | 92–162 → 118–204 | 地面、植被、柵欄、擋土牆、遊樂設施、丘陵；三角形低於改前，draw calls 增加（每種工廠資產近／遠各 1） |

Mitigations already applied: near LOD 150 → 70 m (M11 688k → 663k peak); sugi 412 → 244 tris (M14 1.02M → 838k peak). Still over RENDERING_SPEC's 250k desktop target, as the courses were before V7. Next: a mid LOD for factory conifers, finer scatter chunks near the road, and on-device measurement.

Stills: `screenshots/env-before/<map>/race-*.png`, `screenshots/env-after/<map>/race-*.png` (`-lod70` = final M11/M14), lab `screenshots/env-lab/{hi,legacy}-*.png`.

## 第二輪（2026-12-10）：M01 摩托維爾

- **地面**：M01 是烘焙的頂點色網格（`tools/bake-track.ts` → `public/assets/motorville.mesh.gz`），沒有地形權重，因此以顏色分類取代 `surface.ts` 的程序化顆粒：`src/world/libraryGround.ts` 只處理朝上的面，草地用 grass／grass2 兩片區平滑切換（保留 50% 原色調），柏油用 asphalt，較淺的路肩保留原灰色並套柏油細節，泥土捷徑用 dirt，路緣與標線維持原漆色並疊 concrete 細節（較弱的法線）。烘焙檔未重建。
- **植被**：`natureKit.ts` 新增 `setFactoryKit`／`factoryProp`；`props.ts` 的 `tree`／`bush`／`rock` 與 `scenery.ts` 的 `fairgroundNature` 在工廠資產可用時改放 broadleaf_round／oak／maple、conifer_mid／young、shrub_*、boulder_*，縮放對齊原 voxel 尺寸。亂數抽取順序不變，所以碰撞體位置與改前完全相同。遠 LOD 依近模型外框縮放（工廠遠 LOD 原本較窄／較高）。
- **花壇**：`flowerbeds()` 在柵欄外 12.8–15.2 m 放 30 組（開花灌木或杜鵑＋9 叢花草），獨立 seed 9011、最後放置、無碰撞。
- **旗飾**：`bunting()` 在起跑直線（±28 點）與看台段（8–36 點）柵欄柱間掛紅白藍三色垂幅，約 2k 三角形，無碰撞。
- **課程卡**：`node tools/course-cards.mjs motorville` 重拍。`npm run test:mobile-ui` PASS。
- **載入**：M01 啟動時並行載入 env 圖集與 `env-factory-kit.glb`（1.09 MB）；失敗或像素畫面時退回 voxel。`batch()` 以 `material.userData.cellBatch` 讓工廠資產按 200 m 分格合批。
- **截圖**：`screenshots/env-after/motorville/race-*.png`（hi）、`motorville-lo/`、`motorville-legacy/`（`QUERY=envArt=lo|legacy`，`tools/world-race-capture.mjs` 新增 `QUERY` 參數）。
- **測試**：typecheck、lint 通過；`npm test` 67 通過／2 略過／0 失敗。

## 第三輪（2026-12-10）：M01 收尾與 M14 夜間渲染

### M01
- `src/fairgroundArt.ts`（只在混合畫面＋工廠資產載入時建立）：
  - **白色尖頭木柵欄**：外圈柵欄柱（烘焙，每 4 點）之間的雙面尖頭板與兩道橫木。
  - **石砌擋土牆＋抬高草坪**：以 `d.free` 搜尋 10 點長的空地（最多 4 段，實際放 3 段：46–56、102–112、256–266），牆面 13.9 m、草坪 1.6 m 高，兩端漸降；牆為工廠 `wall_stone` 依長度與高度縮放；草坪用材質庫地面著色器；坪上放花草。
  - **摩天輪**（23 m，16 輻條、12 車廂）與**旋轉木馬**（條紋頂篷、12 匹馬）：4 m 網格搜尋距賽道 30–80 m 的空位，面向起跑直線；實際位置 (-56,126)、(28,130)。平滑著色合批。
  - **森林丘陵環**：250–350 m 的平滑丘陵網格（材質庫草地、陡坡岩色）＋230 棵遠 LOD 針葉／闊葉樹＋18 塊岩；取代 voxel 階梯丘；250 m 外的既有道具抬到坡面上。
  - **背景山稜**：`Backdrop(track, smooth)` 去除像素階梯、兩倍解析度、樹線改為圓冠、稜線上亮下暗。
- **ProximityScatter**（`src/world/kit.ts`）：M01 太小，無法用 160 m 分塊 LOD；每種工廠資產建近／遠兩個 InstancedMesh，鏡頭每移動 3 m 依距離重新分配實例。三角形從第二輪的 44–57 萬降到 35–48 萬。
- **固定鏡頭擷取**：`window.raceShot({eye,target,fov,backdrop,fog})`（僅 `?telemetry`）＋ `tools/set-shots.mjs`＋鏡頭清單 `tools/shots/<track>.json`。M01 截圖 `screenshots/env-after/motorville-shots/`（摩天輪、擋土牆、起跑柵欄、丘陵、手機直式）。

### M14 Night Environment Rendering Profile
- `src/world/nightProfile.ts`：`nightProfile()` 依圖集檔位選 desktop（hi）或 mobile（lo／觸控／低畫質），`?night=desktop|mobile` 可強制。

| 項目 | desktop | mobile |
| --- | --- | --- |
| 玩家頭燈 SpotLight | 有 | 無（只有光束貼花） |
| 跟隨最近路燈的點光源 | 2 | 0 |
| 頭燈回歸反光（標線、路緣、箭頭、護欄反光片） | 有 | 有 |
| 尾燈／煞車燈光暈 | 有 | 有 |
| 夜間甩尾煙（半透明、微自發光） | 有 | 有 |
| 距離霧密度倍率 | 1.0 | 1.25 |

- 動態光源固定數量（不因路燈切換重編 shader）；其餘路燈、燈籠、窗戶維持自發光圖塊＋加色光暈。
- 反光：atlas shader 新增 `pwBeamPos／pwBeamDir／pwBeamOn／pwReflect`，只在頭燈錐內（約 85 m）讓指定圖塊自發光；護欄柱上新增琥珀色反光片（InstancedMesh）。
- 頭燈路面光束改為柔和扇形（近保險桿較暗、邊緣羽化、寬度約等於路寬），不再在車頂上方形成亮方塊、也不溢到護欄外。
- 遠方城市燈火：背景城市層窗燈放大 5 倍並抬到遠景地形之上，山頂可見。
- **10 張驗收截圖**（實際遊戲、`node tools/set-shots.mjs`，TRACK=moonlit）：`screenshots/env-after/moonlit-acceptance/01-overview … 10-phone-landscape.png`。注意：月見峠的起跑區在山頂湖畔（index 0，海拔 100 m），不是山腳；「02 起跑區」拍的是實際起跑門。山腳是溫泉町（index 173）。
- 測試：`npm test` 67／2 略過／0 失敗；`test:worlds` 四張 3/3；`test:tracks`、`test:packs` 全過；lint、typecheck、build 通過。
