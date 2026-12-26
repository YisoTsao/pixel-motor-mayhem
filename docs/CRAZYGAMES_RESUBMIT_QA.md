# Driftfizz CrazyGames 重送驗收紀錄

日期 2026-12-26。規格：Driftfizz CrazyGames 重送修正規格 v1.0。基準 commit `9e28a4f`（與遠端 main 一致）。環境：雲端 Chromium（Playwright、SwiftShader 軟體算繪），真實 CrazyGames SDK v3.8.4，Portal 端以 `tools/qa/portal.mjs` 模擬。**真實 Portal Preview、實機、真人聽音都是 pending。**

截圖在專案資料夾 `crazygames-resubmit/`。

## 重送前檢查表

| 項目 | 狀態 | 證據 |
|---|---|---|
| P0-1 登入、訪客、SDK 被擋、localStorage 被擋 | ✅ 本機；Preview pending | `save-check`：8 個情境 `ok:true`，金幣 95 與音量 0.4 重新載入後都在 |
| P0-2 名次唯一 1–8 | ✅ | 五條賽道 25,111 幀零重複、車頂牌與 HUD 一致；`tests/race.test.ts` |
| P0-3 五個情境看得到玩家車 | ✅ | 倒數、GO、第一彎、被超車、撞護欄截圖，三種 C 視角 |
| P0-4 五條賽道跑完 | ✅ | 零重置、零卡住、零掉出護欄；衝撞測試零穿出 |
| P0-5 包體 | ✅ 本機；Preview 顯示大小 pending | 51,830,877 → 23,474,383 bytes；進選單 9.0 秒 |
| P0-6 文案與勾選 | ⏳ 待 Yiso 確認 | [CRAZYGAMES_STORE_COPY.md](CRAZYGAMES_STORE_COPY.md) |
| P1-1 首場提示 | ✅ | 加速、轉向、甩尾、氮氣四步，做到才換下一步；舊存檔不出現 |
| P1-2 音量與靜音 | ✅ 量測；真人試聽 pending | 見下方 |
| 完整 3 圈 → 結算 → 下一場 | ✅ | `moments sizes`：`nextRaceStarts: true`（800×450、907×510） |
| 手機實機 | ⏳ pending | 只測過模擬觸控，因此建議先不勾 Mobile |
| PROJECT_STATE.md | ✅ | 2026-12-26 一節 |

## P0-1 存檔

`driftfizz-save-v1` 與「Reload game to enable progress save」在 repo 所有 commit、分支、建置檔、Vercel 正式版與真實 SDK 都找不到。實際 key 是 `motorville.profile.1` 與 `pmm.*`，讀寫集中在 `src/platform.ts`、`src/profile.ts`、`src/preferences.ts`。那句訊息可能來自 Portal 介面，這是推測。

重現：基準版在「Portal 未啟用 Data Module」與「瀏覽器完全不能存」兩種情況會遺失進度；登入、SDK 逾時、只擋 localStorage 三種原本就正常。

修正：`src/saveStore.ts` 依序試 Data Module、localStorage、分頁儲存、記憶體；存不進去時 `src/saveNotice.ts` 顯示提示與重試。

指令：`SDK_FILE=<sdk.js> node tools/qa/save-check.mjs dist-crazygames`

## P0-2、P0-3、P0-4 全程賽

指令：`node tools/qa/race-watch.mjs dist-crazygames motorville pinewood harbor caldera fjord`（每條 3 圈，極光峽灣為單程，自動駕駛，逐幀檢查）

| 賽道 | 玩家完賽 | 幀數 | 名次重複或與 HUD 不符 | 重置 | 卡住或掉到護欄外 | AI 互碰累計 |
|---|---|---|---|---|---|---|
| 嘉年華 | 71.6 秒 | 1920 | 0 | 0 | 0 | 12.7 秒 |
| 松林峰 | 287.55 秒 | 6421 | 0 | 0 | 0 | 18.7 秒 |
| 鹽水港 | 304.34 秒 | 6757 | 0 | 0 | 0 | 15.8 秒 |
| 餘燼火山口 | 317.94 秒 | 6932 | 0 | 0 | 0 | 16.2 秒 |
| 極光峽灣 | 128.33 秒 | 3081 | 0 | 0 | 0 | 30.8 秒 |

峽灣在倒數前的鏡頭切換有兩幀玩家車只露出約四成；開賽後都在畫面內。

- 名次重複已在基準版重現。改為全序比較後，HUD、車頂牌、結算同一來源。
- 後車擋住玩家車已在基準版重現。擋住時改為半透明，玩家車頭上有 YOU 標籤。
- 護欄衝撞測試 `ONLY=ram node --import tsx tools/qa/pack-sim.ts`：松林峰基準版會飛出護欄外 2.9 m；修正後五條賽道、兩台車、四種角度全部零穿出（峽灣每車 1,712 次，其餘 800 次）。
- 場景：看台轉向賽道、餐車座位退到護欄後、岩石與灌木貼地。

## P0-5 包體

| | 修正前 | 修正後 |
|---|---|---|
| 總大小 | 51,830,877 bytes（49.4 MiB） | 23,474,383 bytes（22.4 MiB） |
| 檔案數 | 725 | 708 |
| 首次進場下載（到起跑格） | 未量 | 9.76 MB／36 檔 |

載入時間（限速 20 Mbps、延遲 40 ms、軟體算繪）：新玩家 7.7 秒看到起跑格；舊玩家 9.0 秒看到選單。軟體算繪的開賽秒數不代表實機，pending 實機量測。

最大 20 個檔案：

| 檔案 | bytes |
|---|---|
| assets/music/black_diamond_racing.mp3 | 2,821,119 |
| assets/music/Winning_the_race.mp3 | 1,947,428 |
| assets/env-atlas-normal.webp | 1,829,832 |
| assets/env-atlas-hi-color.webp | 1,752,752 |
| assets/music/chilllofir-loop.mp3 | 1,361,919 |
| assets/rapier.wasm-ZhRzqMhN.gz | 1,175,669 |
| assets/three-BG_dqCK6.js | 681,341 |
| assets/game-CsBKHVTo.js | 658,207 |
| assets/pinewood-kit.glb.gz | 556,767 |
| assets/caldera-world.bin | 539,522 |
| assets/pinewood-world.bin | 527,572 |
| assets/env-atlas-lo-color.webp | 527,310 |
| assets/env-factory-kit.glb.gz | 422,459 |
| assets/harbor-world.bin | 413,336 |
| assets/fjord-world.bin | 372,217 |
| assets/caldera-kit.glb.gz | 326,177 |
| assets/harbor-kit.glb.gz | 322,135 |
| assets/vehicles/sugar-rush.glb.gz | 299,165 |
| assets/vehicles/alpine-fox.glb.gz | 298,294 |
| assets/music/driftfizz-sfx/victory_jingle.wav | 295,514 |

## P1-2 音量

| 音樂檔 | 修正前 | 修正後 |
|---|---|---|
| 車庫 | −15.5 LUFS、+0.2 dBTP | −16.4 LUFS、−2.0 dBTP |
| 比賽 | −14.0 LUFS、+0.4 dBTP | −14.4 LUFS、−1.7 dBTP |
| 結算 | −6.5 LUFS、+1.3 dBTP | −13.4 LUFS、−4.7 dBTP |

遊戲最終輸出 RMS（`tools/qa/audio.mjs`）：選單 −36.5、車庫 −37.5、比賽 −35.1、結算 −35.9 dBFS，差距 2.4 dB。平台靜音（開場前設定、比賽中切換）四個畫面都是數位無聲，取消後恢復。整體輸出偏小聲，沿用原本的混音比例，是否調大待真人試聽決定。

## P1-5 小視窗

選單、車庫、HUD、結算在 800×450、907×510 最小字都是 11 px。907×510 結算頁原本把按鈕擠到畫面外，已改成一頁放得下。

## 測試

- `npm test`：138 項：136 通過、2 略過、0 失敗
- 五張 3D 地圖 `tests/collision.test.ts`、`tests/world-bake.test.ts`：全部通過；`tests/pack.test.ts`：全部通過
- `npm run lint`、`npm run build:platform`（含 typecheck）：通過

## 未做與 pending

- 真實 Portal Preview：登入與訪客存檔、平台顯示的包體大小
- iPhone、Android 實機
- 真人試聽
- P2：車輛比例與觀眾陰影未改；封面與影片由 Yiso 製作
- 車庫音樂與 Black Diamond 的授權在 `ASSET_MANIFEST.json` 仍標未確認
