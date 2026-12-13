# 08｜技術架構、平台與測試

## 1. 技術選型

Vite + TypeScript + Three.js（直接使用渲染 loop，不需要把每車位置塞進 React）、React + Zustand（選單、設定、低頻 HUD snapshot）、Rapier（碰撞與 raycast）、Howler.js 或 Web Audio（音訊，首互動解鎖）、Zod（設定、存檔及資產 manifest schema）、Vitest + Playwright（單元及瀏覽器測試）。使用 Bun 或 pnpm 擇一，鎖版本與 lockfile，保持 static build 可部署。CrazyGames SDK 透過 PlatformAdapter 隔離，沒有 SDK 的本機仍能運作。第一版不需要 Next.js、Supabase、Vercel Functions、專用伺服器；可用靜態預覽部署，CrazyGames 上架另行提交。多人 P2 再評估 Colyseus。

```text
pixel-motor-mayhem/
├── AGENTS.md / CLAUDE.md / PROJECT_STATE.md
├── docs/                    # 設計及規格
├── references/              # 核准 reference / 實機截圖
├── assets/source/           # 不進 web bundle
├── assets/runtime/          # glb, png, json, audio, svg
├── tools/blender/           # export, voxelize, preview
├── tools/asset-validator/
├── src/
│   ├── app/                 # React menu router, boot, localization
│   ├── ui/                  # design tokens, screens, HUD
│   ├── game/core/           # GameLoop, MatchState, seed, events
│   ├── game/input/          # keyboard/touch/gamepad mapping
│   ├── game/vehicles/       # ArcadeController, Surface, Parts, Boost
│   ├── game/tracks/         # Graph, Checkpoints, Spawn, Interactables
│   ├── game/modes/          # GrandPrix, CrownChase, ModeRule
│   ├── game/bots/           # planner, steering, recovery
│   ├── rendering/           # AssetManager, PixelRenderer, Cameras, VFX
│   ├── physics/             # Rapier adapter, vehicle proxies
│   ├── audio/
│   ├── data/                # validated definitions
│   ├── persistence/         # save migrations
│   ├── platform/            # Local / CrazyGames adapters
│   └── tests/
└── public/                  # only deployable runtime assets as needed
```

## 2. 模組邊界與資料契約

> 2026-12-04 實作現況：src/vehicles.ts（車輛定義）、src/physics.ts（共用控制器）、src/input.ts（鍵盤與觸控）、src/camera.ts（三視角）、src/hud.ts（小地圖）、src/main.ts（遊戲流程與選單）。下方為目標契約。

`InputFrame` = throttle [0,1], brake [0,1], steer [-1,1], drift/boost/ability/reset, sequence；`VehicleDefinition` = id, baseStats, compatibleSockets, visualAsset, collider, cockpitCamera；`PartDefinition` = id, slot, modifiers, sockets, visualAsset；`VehicleState` = pose, velocity, energy, surface, currentParts, lastSafeSpawn；`TrackDefinition` 依 TRACK_DESIGN；`MatchConfig` = seed, mode, track, laps/duration, botCount, difficulty, allowedParts, modifiers；`MatchResult` = matchId, rank, scores, timestamps, rewards, valid；`SaveV1` = version, tokens, unlockedVehicles, paints, collectedParts, personalRecords, challenges, claimedMatchIds, settings。資料經 Zod 或等效檢查；錢幣不得負值、ID 需存在、版本遷移有 fallback、無效存檔不 silently overwrite。

ModeRule interface 至少 `init(config,world)`、`onEvent(event)`、`update(dt)`、`getSnapshot()`、`isFinished()`、`getResult()`。模式不可控制 camera 或直接寫 React state；事件以 type discriminated union：LapCrossed, CheckpointCrossed, UpgradeInstalled, CrownTransferred, CargoDelivered, RaceFinished 等。`GameSession` 管理一局 state machine：loading → ready → countdown → running → paused (offline only) → finishing → results → disposed；退出另有 abort path。只有 MatchResult 可發獎，使用 matchId 防重複領取。

## 3. 物理與賽事

物理正式採 Rapier dynamic rigid body 唯一積分權威，自製四輪 raycast 懸吊、輪胎抓地、引擎與受限 yaw assist；詳細公式及更新順序見 VEHICLE_PHYSICS.md，車型與配件見 VEHICLE_TUNING.md，測試見 PHYSICS_TEST_SPEC.md。禁止雙重積分、每幀 teleport 或硬改速度。Phase 0 可靜態展示，Phase 1 必須完成正式 controller。

檢查點使用有方向性的 trigger/gate 與 ordered group，驗證越過前後位置與行進方向；分支可對應等價 group，但不得跨越未完成 group。排名先圈數、有效段落、段內投影進度與時間，完賽鎖定。重置扣時間（初始 1 秒）或停頓，回最近合法安全點，保留現有已完成 CP，不得瞬移跳過進度。迷你地圖讀同一 graph。單圈時間與速度需實測，不把 map 目標長度當已確認性能。

Render loop：requestAnimationFrame → 讀輸入 → 累積固定 simulation step → physics/collision/賽事事件 → 插值 visual → 更新 active camera → render target → UI 低頻 snapshot（HUD 10–20Hz，必要欄位事件即時）。主迴圈不在每幀建立大量新物件、不在 render 中呼叫 setState 車輛位置；各 screen dispose 與音訊停止。

## 4. CrazyGames 發行規格

截至 2026-11-24 官方文件：Basic Launch 可先以基本實作發布，營利關閉；Full Launch 需要符合完整整合要求（含 SDK），是否升級依遊玩時間、留存、轉換率、CTR 等指標。官方初始下載限制 ≤50 MB，手機首頁資格相關目標 ≤20 MB（依技術規範）；本專案採更嚴格 ≤10 MB 壓縮首載設計目標，不是平台強制 10 MB。初始下載以 SDK gameplayStart 或官方所述測量方式為準。

PlatformAdapter：init、loadingStart/Stop（依當前 SDK 實際 API）、gameplayStart/Stop、happyTime（如適用）、storage、requestAd（Full Launch 才啟用）。不要假設所有 API 一定可用；核對 SDK 版本。GameplayStart 在玩家真正可控的跑局開始時，不假造事件降低載入數據；暫停、結算、回選單正確停止。Basic Launch 不請求廣告；Full Launch 如有廣告僅 SDK 支援、合理結算間隔，首局不強迫，廣告期間暫停單人狀態及音訊，失敗或取消可恢復；獎勵僅純外觀或代幣且不影響競技平衡。不用外部廣告或導流。首局需適齡、易理解、畫面可讀、無強制登入。依 SDK locale fallback English；不收集不必要的個人資料。平台條文上架前重新確認。

來源（官方，查閱 2026-11-24）：[Technical](https://docs.crazygames.com/requirements/technical/)、[Introduction](https://docs.crazygames.com/requirements/intro/)、[Gameplay](https://docs.crazygames.com/requirements/gameplay/)、[Quality](https://docs.crazygames.com/requirements/quality/)、[Advertisement](https://docs.crazygames.com/requirements/ads/)、[SDK](https://docs.crazygames.com/sdk/intro/)、[Basic Launch Metrics](https://docs.crazygames.com/resources/basic-launch-metrics/)、[First Frame](https://docs.crazygames.com/resources/getting-to-the-first-frame/)。

### Developer Portal 送審（2026-12-13）

1. 在 [Developer Portal](https://developer.crazygames.com/) 建立 HTML5 遊戲，英文遊戲名稱填 **Pixel Motor Mayhem**。用 `npm run build:platform` 產生 `dist-crazygames/`，上傳該目錄的內容，入口為根層 `index.html`。若使用 ZIP，在該目錄內打包，讓入口維持在 ZIP 根層。預設建置對應 Basic Launch，獎勵廣告關閉。
2. 在 Progress Save 選擇使用 CrazyGames SDK 的 Data Module。到 Preview 驗證平台設定與同一瀏覽器的存檔重載。真實跨瀏覽器雲端同步需在使用實際帳號與雲端存檔的 CrazyGames 遊戲頁驗證。訪客首進會直接進 Motorville 起跑格，倒數後可操控，完成進入操控狀態後重進會回主選單。驗證暫停與恢復的 SDK 事件、靜音、完賽與重賽、改裝後重新載入。檢查桌面 iframe 的鍵盤焦點與手機直橫式。手機與 Safari 以實機驗收後再依結果選支援裝置。確認 M14 的 OpenStreetMap 與 GSI 資料使用條件，以及新增車型與參考素材的發行權利。[SDK Data](https://docs.crazygames.com/sdk/data/) · [OSMF 署名指南](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines) · [GSI 條款](https://www.gsi.go.jp/kikakuchousei/kikakuchousei40182.html)
3. 準備三張同主視覺的封面（1920×1080、800×1200、800×800）與兩種畫幅的無聲實機預覽影片（16:9、2:3，15–20 秒，每支 ≤50 MB）。確認影片中的遊戲畫面與實際發行包相符。[官方封面與影片規格](https://docs.crazygames.com/requirements/game-covers/)
4. 在 Preview 驗收後提交 Basic Launch。上線後查看首局轉換、平均遊玩時間、留存與 CTR。獲邀 Full Launch 後，先依當時規格驗證完整整合，再單獨評估是否啟用獎勵廣告。[官方上架流程](https://docs.crazygames.com/) · [Basic Launch 指標](https://docs.crazygames.com/resources/basic-launch-metrics/)

**English description**

Race across carnival fairgrounds, a coastal harbor, and mountain roads in a field of eight toy-style cars. Drift through bends to charge nitro, slip past rivals, and build your garage with new cars and upgrades. Switch between chase and cockpit views while you race.

**Controls**

- Desktop — WASD or arrow keys to drive, Space to drift, Shift to use nitro, C to switch camera, and R to recover. Use the pause button to pause.
- Mobile — Steer with the on-screen stick. Auto-accelerate is on by default. Use the on-screen brake, drift, and nitro controls.

## 5. 測試與遙測

單元：車速上下限、甩尾蓄能不重複、加速耗能、零件組合與相容、checkpoint 正反向及分支、排名、王冠轉移保護、存檔遷移、獎勵 idempotence。整合：Bot 完賽、碰撞/坡道/重置、車輛切換、資產 loader、失焦、錯誤回復。Playwright：首次開賽、方向輸入、C 三視角循環不中斷、pause/resume、結果及重賽、車庫改裝、英文／繁中、手機 touch、無 SDK fallback。視覺：固定種子與固定相機截圖對照 reference，人工檢查像素、遮擋、材質、HUD、實際路線。渲染 CI 可用 headless WebGL 能力時測；不能時須記錄本機實機證據，不虛構測試。

本機 debug overlay（發行關閉）：FPS、frame p95、draw calls、triangles、render target size、physics steps、速度、slip angle、surface、lap/CP、Bot nav target、camera mode。事件（隱私友好，不含個資）：boot、first_control、race_start、race_finish、rematch、mode_select、camera_change、garage_open、upgrade_choice、asset_error。先用本機或平台允許的指標；不要自行注入追蹤服務而違規。產品實驗：第一局 GP 完賽率、重賽率、視角使用率、選路/改裝分布；未收集數據不填虛構百分比。
