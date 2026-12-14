# Driftfizz

遊戲名稱 2026-12-14 起改為 Driftfizz（原名 Pixel Motor Mayhem）。程式內部的儲存鍵 `pmm.*`、套件名與資料夾名維持不變，以保留玩家存檔。

Motorville 開發版。首次進入會在起跑格開始三秒倒數。可駕駛 Cherry Bomb，與七個使用相同 Rapier 車輛控制器的 Bot 進行三圈 Grand Prix，或從 Events 選擇 150 秒的 Crown Chase。本機保留完賽代幣、塗裝與最佳 GP 時間。完整產品的驗收進度在 PROJECT_STATE.md。

## 啟動

需要 Node 22.12+ 與 npm。遊玩已匯出的資產無需 Blender。

```sh
npm ci
npm run dev -- --port 5184
```

開啟 http://127.0.0.1:5184/ 。首次要先看首頁可開啟 `/?menu`。資產檢視器在 `/inspect.html`，支援正、側、後、頂、低角、四分之三視圖、拖曳轉台、純切片、爆炸圖和封閉表面比較。

第二條賽道在 Events → Cactus County · Mountain GP。也可開啟 `/?track=cactus` 直接開賽。獨立山路計時、三圈、七名 Bot、維修道與三種鏡頭均可用。第三條海港賽道在 Events → Seabreeze Boardwalk · GP，或 `/?track=seabreeze`。海港有定時升起的開合橋（3 秒預告，旁邊的沙灘捷徑永遠開放，掉進海裡會重置），山路峽谷有舊鐵路平交道與砂地捷徑。

M11 Pinewood Summit（2026-12-06）在 Events → Pinewood Summit · Mountain GP，或 `/?track=pinewood`：第一張真正三維的山路（上下坡、傾角、跨谷拱橋、瀑布、隧道、山頂觀景台）。美術測試場在 `/lab.html?track=pinewood`（PixelEnvironmentLab：四種渲染模式、Retro/Pixel Comic/HD、七個參數、機位與試駕）。資產以 `npm run assets:pinewood`（Blender）重建，`npm run test:pinewood` 量測幾何，`node tools/world-capture.mjs` 輸出比較截圖。文件見 docs/PIXEL_ART_DIRECTION.md 等六份。

M12 Saltwater Harbor（`/?track=harbor`）與 M13 Emberfall Caldera（`/?track=caldera`）依 `references/scenes/` 的兩張海報重做，沿用同一套 3D 世界系統（`src/world/`）：港口有起點小鎮與魚餐廳、黃色起重機碼頭、HARBOR 倉庫與水塔的工業區、跨港口的紅色桁架橋、燈塔岬角、懸崖彎道與消波塊防波堤；火山島有海灘村起點、瀑布海崖、熔岩原、熔岩峽谷木吊橋、火山口環道、神殿遺跡、石拱熔岩隧道與海岸衝刺。樹木共 21 種 low-poly 實心樹種。美術測試場 `/lab.html?track=harbor|caldera`。資產：`npm run assets:worlds`（Blender 三套 kit + 預烘世界）；驗證：`npm run test:worlds`。

## 駕駛

- 街機轉向：左右鍵在下一個物理步就轉動前輪，放開立即回正。持續給油並打滿方向約一秒會小幅收油。左右鍵交疊時後按的方向優先，放開後回到仍按住的方向。
- W／↑ 加速，S／↓ 煞車；停穩後持續按住可倒車。A、D 或方向鍵轉向。
- Space 甩尾，Shift 氮氣。C 循環追車、正交俯視和車內視角。R 回到最近合法檢查點，Esc 暫停。失焦會暫停。
- 手機：左下兩個方向鍵（按住或滑動切換左右），右下圓形油門、煞車，上方為甩尾與氮氣。預設手動油門，可在 Settings 開啟自動油門。開發時可用 `?touch=1` 強制顯示觸控鍵。透過 Pause → Home → Discard 離開賽事。
- 畫面：Settings 的 Driving effects 控制胎痕、煙塵、尾焰與火花，Ink outlines 控制描邊與調色後製。Pixel resolution 選 Device default 時會依幀時間自動降級（high／standard 有即時陰影）。`node tools/fx-cost.mjs` 可在靜態包上比較效果開關的幀時間。
- 語言：Settings 的 Language 可選自動、English 或繁體中文。自動時瀏覽器語言為中文，或 CrazyGames 回報的國家為台灣、香港、澳門，就顯示繁體中文。
- GP 依序通過九個 gate。前兩圈在最後一段可進入彩色維修道，穿過 A／B／C 門安裝該局共用抽選的零件。
- CC 從中央廣場取得王冠，持有秒數最高者勝。達到撞擊門檻才能搶冠，轉移後有兩秒保護。
- Garage → Test drive 提供長直線與左右坡道。Tune 可在暫停時調整試駕參數；Export 匯出最近五分鐘固定 tick 的輸入、姿態、輪荷重、滑移、能量和速度。正式賽事會恢復基準調校。
- Garage 可用 ◀ ▶ 選 V01 Cherry Bomb、V02 Mud Hound、V03 Pocket Rocket（tokens 購買），各車塗裝獨立；Performance 可購買引擎、輪胎、懸吊、尾翼零件並帶進所有比賽。新車模型由 `python3 tools/voxel_cars.py` 產生。
- F3 切換除錯遙測。塗裝不影響性能。中途離開不發完賽代幣。

## 重跑驗證與打包

```sh
npm run typecheck
npm run lint
npm test
PMM_FULL_QA=1 npm test
npm run build
npm run build:platform
```

靜態包在 dist/，CrazyGames 候選包在 dist-crazygames/。兩者須經 HTTP 啟動。瀏覽器驗證使用 Playwright，macOS 預設系統 Chrome，其他環境可透過 CHROME_BIN 指定瀏覽器，或先執行 npx playwright install chromium。

```sh
python3 -m http.server 5186 --bind 127.0.0.1 --directory dist
# 在另一個終端執行
GAME_URL='http://127.0.0.1:5186/?telemetry' npm run test:e2e
npm run test:finish
node tools/replay-check.mjs
npm run test:platform
GAME_URL='http://127.0.0.1:5186/?menu&telemetry&platform=crazygames' node tools/finish-race.mjs --crown
ASSET_URL=http://127.0.0.1:5186/inspect.html node tools/capture-asset.mjs
```

## 重製美術

`npm run assets` 會跑 Python 切片、Blender 無頭 GLB 匯出、逐面比對和 TypeScript 賽道烘焙。需要 Python 3、Pillow 與 Blender；非預設安裝位置可指定 BLENDER_BIN。最終 3D 車身和檢視器都使用 public/assets 中的專案資產。光影、駕駛艙、輪組、旗幟、場景和引擎音效的程式在 src/。來源與授權狀態在 ASSET_MANIFEST.json。

## 規格及證據

所有文件的分類與說明見 [docs/README.md](docs/README.md)。完整產品規格在 docs/ 的 01–12 號文件；完整版 12 車、8 圖、8 模式的目標定義於 docs/prompts/MASTER_PROMPT.md。全範圍驗收順序見 docs/planning/MASTER_PLAN.md，實作與驗證狀態見 docs/planning/TASK_BACKLOG.md。reports/ 保存機器結果，screenshots/ 保存實際遊戲和資產檢視器畫面。專案總覽（技術、資料結構、功能與未完成項目）見 docs/PROJECT_OVERVIEW.md。
