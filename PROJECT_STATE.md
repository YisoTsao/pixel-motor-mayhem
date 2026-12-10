# Pixel Motor Mayhem 專案狀態

更新日期 2026-12-10。最新一輪見下方「本輪」；先前處理：美術方向改為**混合風格**（使用者 2026-12-09 核准）。第一步改渲染，第二步把 P0 基準車 Cherry Bomb 換成平滑倒角車體；第三步（使用者確認方向後）細修 Cherry、以同一腳本做 Mud Hound 與 Pocket Rocket，並把改裝件與車庫改成接近示意圖。上一輪（2026-12-07，手機操作與三車手感 v01-r2）的結果見 git `a299210` 之前的 PROJECT_STATE。

## 本輪（2026-12-10 下午）：車庫修正與 M14 月見峠

- **塗裝色塊無顏色**：`americanUI.css` 的琺瑯按鈕底色蓋掉 `--swatch`，改為 `.shell .finishes button` 保留色塊；第 0 個色塊（原廠色，`paints[0]` 為 undefined）改顯示該車原廠車身色（`paintMaterials[1]`）。
- **性能與零件改裝改用單一連續進度條**（取代十格／五格）：`segStats(rows, next?)`；零件預覽時增加段為金色、減少段為紅色斜紋，數字為預覽後數值並以綠／紅標示；`pipStats` 與 `.pip-stats` 樣式移除。各列以 subgrid 對齊，手機與桌面條起點一致。
- **車庫移除「快速比賽」**：它只是用目前載入的賽道（預設 M01 嘉年華）開 GP；比賽從賽事頁或首頁卡片開始，車庫只留試駕。首頁的快速比賽保留（核心「快速開賽」）。
- **M14 Moonlit Pass／月見峠**（新 3D 賽道，夜間山路）：見 `docs/TRACK_DESIGN.md` M14。3.43 km、落差 76.5 m、最大坡度 7.6%、橋 57 m、隧道 68 m。
  - Blender 套件 `tools/blender_moonlit.py`（`npm run assets:moonlit`）46 件全數水密、11,986 三角形：杉木三種＋赤松、楓、竹（皆有遠 LOD）、町家兩款、三層溫泉旅館、錢湯（煙囪與蒸氣）、山頂茶屋、湖畔船屋、神社、茅草民家、湖中鳥居與跨路鳥居、石燈籠、路燈、燈籠柱、自動販賣機、轉角鏡、電線桿、地藏、朱紅拱橋、混凝土隧道口、遠山。
  - 像素圖集擴為 10×10（800 px），新增 9 個圖塊（杉葉、杉皮、亮紙窗、紅燈籠、燒杉板、販賣機、格框擋土牆、朱漆、暖簾）；因格位改變，M11–M13 套件以同一腳本重建（各資產報告與先前相同），四張世界重新烘焙。
  - 夜間：`SiteDef.night`（月光、半球光、自發光圖塊、頭燈強度）；`atlas.ts` 的 `pwGlow` 讓指定圖塊自發光；`setpieces.lightPools` 路燈／燈籠下的加色光暈（貼路面、遇切坡隱沒）；玩家車 SpotLight＋路面光束貼片（卡通分階會吃掉掠射角光線）；後製天空夜間版（星、月、暗雲）；夜間水面變暗。
  - 加入賽事選單（`trackIds`）、中文名、課程卡 `public/assets/courses/moonlit.webp`、背景遠景（夜山與平原城市燈火）、Visual Lab 預設鏡頭、`test:worlds`／`test:tracks`／`test:packs`／`bake:worlds`／`capture:worlds`。

### 本輪實測

- `npm run typecheck`、`npx eslint src` 通過；`npm test` 67 通過／2 略過／0 失敗；`npm run test:worlds` 四張皆 3/3 通過（射線 0 失誤、路面中心上方無地形）；`test:tracks`、`test:packs` 四張皆通過；`npm run build` 通過。
- `vite preview` + Chrome（無 GPU）：Visual Lab `screenshots/moonlit/preset-*.png`、賽中 `screenshots/moonlit/race-*.png`（自動駕駛，0 頁面錯誤，[報告](reports/moonlit-race.json)）、車庫 `screenshots/garage-bars/{desktop,phone}-{stats,paint,paint-preview,parts}.png`（0 錯誤）。
- 效能（同上環境，數字偏悲觀）：首輪杉林 14k 棵時賽中最高 1.08M 三角形，減為 9.4k 棵後 high 檔起跑 696k、low 檔 390–450k；draw calls 140–465，與 M11–M13（131–467）同級，三角形仍高於 M13（最高 623k）。實機 pending。

### 本輪待辦

- 實機（iOS Safari、Android）夜景效能與可讀性；頭燈與光暈在像素畫面模式下的外觀未檢查。
- 月見峠美術簽核 pending（`ASSET_MANIFEST` env_moonlit_kit）；機器人跑完整三圈的名次分布未量測。
- 「零件改裝」與底部「商店」開的是同一頁；是否改為獨立商店場景待使用者決定。

## 已完成

- `docs/ART_DIRECTION.md` 新增第 0 節「混合風格」方向修訂，`docs/RENDERING_SPEC.md` 管線第 4 步加入混合管線。
- 預設改為混合畫面：依裝置像素比渲染，各檔位高度上限 1080／720／540／432；高與標準檔 4× MSAA；陰影 PCF；墨線寬度依解析度放大；Lambert 三階卡通光改為短漸層銜接（`SOFT_BANDS`）。
- 新設定「像素畫面」（`prefs.pixel`，預設關）可回到原本低解析度、最近鄰放大、BasicShadowMap 的畫面。
- 物理、賽事、碰撞未改動。
- 新增 `tools/hybrid-capture.mjs`：同一車庫與賽道，在混合畫面和像素畫面各截桌面與手機畫面。
- **Cherry Bomb 平滑車體**：`tools/blender_smooth_cars.py`（`npm run assets:smooth-cars`）在 Blender 5.2 背景模式以程序化 hard-surface 建模：側面輪廓擠出＋倒角車身、寬輪拱、雙圓燈、鍍鉻水箱罩、引擎蓋進氣口、奶油雙條紋、鏤空車艙（柱、車頂、有色玻璃、萊姆防滾架與座椅）。像素語言只留在 07 號碼牌與櫻桃徽章。輸出 `public/assets/cherry-smooth.glb`（Body 12,028 三角形、BodyLod1 4,964；voxel 版 50,122／15,914）、`.json` 與可編輯 `art/vehicles/cherry-smooth/cherry-smooth.blend`。保留輪軸 x ±0.8、z ±1.325、半徑 0.34，及改裝件掛點（鼻 2.12、尾 -2.12、尾甲板 1.02、車頂 1.44）。
- GLB 沿用 voxel_hd 的 paint／trim／glow／glass 材質契約，節點 extras `smooth: true`；`src/model.ts` 讀到後以平滑 Lambert（`coloredMesh.ts` smoothPaint）合批，換色、車燈開關、玻璃不變。V01 預設資產改為 `cherry-smooth.glb`，`?vehicleArt=voxel` 可載回 voxel 版比較。
- **三車共用腳本**：`tools/blender_smooth_cars.py` 以 `CARS` 表建三台車（`npm run assets:smooth-cars -- [名稱]`）。Cherry 加上肩線高光、後門棋盤格（像素點綴）、較粗萊姆防滾架。Mud Hound：芥末黃車身、橄欖綠鉚釘輪拱、防滾架＋車頂架＋燈條＋備胎、前護槓與方形霧燈、紅色彈簧、02 號像素圓牌、拉力斜紋。Pocket Rocket：湖綠卡丁車、圓弧鼻錐＋紅鼻尖、側箱 3 號像素圓牌、鰭片風冷引擎、單支排氣。V02／V03 附平滑 Wheel／WheelLod1（越野胎紋＋鉚釘輪圈、卡丁光頭胎）。三角形：Mud Hound 車身 12,776、輪 1,492；Pocket Rocket 車身 2,880、輪 548。`?vehicleArt=voxel` 可載回三台 voxel 版。
- **改裝件**：`kitModel.ts` 改用 RoundedBoxGeometry 圓角塊、提高圓柱／環體邊數並以平滑著色合批；`vehicleFactory.ts` 主角輪胎 28 邊（LOD1 14）、輪圈 20 邊、擠出件倒角 3 段。煞車卡鉗（B02–B04）改藏在輪圈內上後方，不再蓋住輪面。車手改為圓頭盔＋包覆式面罩、圓角身體。
- **車庫**（對照示意圖）：`showroom.ts` 道具改圓角塊、圓形物件加邊數、整組以平滑材質合批（`scenery.batch(group, smooth)`）；轉盤改深色底座＋琥珀色燈環＋灰色台面；雙柱舉升機改黃色。
- Cycles 預覽：`npm run render:smooth-cars` → `art/vehicles/cherry-smooth/render-{beauty,side,rear}.png`。ASSET_MANIFEST 新增 `vehicle_cherry_bomb_smooth`（visualSignOff pending）。

- **American club UI（2026-12-10，使用者核准）**：規則見 `docs/UI_ART_DIRECTION.md` §7，樣式 `src/americanUI.css`（最後載入）。海軍藍琺瑯面板、奶油字、金色主按鈕、紅色緞帶章節、琺瑯招牌按鈕、中文標籤附英文小字。車庫依示意圖：車名＋級別徽章＋一行描述、四分頁（性能／塗裝／零件改裝／外觀）、六項十格條＋0–100 分、快速比賽（附賽道圈數）＋試駕、底部導覽（賽事／車庫／俱樂部／商店，首頁同）。俱樂部頁改用 shell：會員證、六塊成績獎牌、收藏進度、賽道紀錄看板、挑戰／操作說明／製作名單卡（可領獎勵紅點）；挑戰為獎章卡＋已領印章，操作說明為鍵帽，製作名單為授權膠囊。選擇賽事：模式分頁附圖示、選中金條、預覽圖金框＋紅色模式緞帶、圖示資訊磚、播放圖示開始鈕；四張賽道預覽圖以混合畫面重拍（`tools/course-cards.mjs`，轉檔改用非隔離 python3 以載入使用者層 PIL）。新增 15 個 9×9 像素圖示。直式手機：面板只在上下帶塗海軍藍，3D 舞台保持露出。
- **車手**：膠囊軀幹、脖子、肩帶與腰帶、手肘彎曲的手臂、手套；開放車（V02、V03）加大腿與小腿。米白賽車服配車身色肩帶、深色手套以在車艙中可辨識；車窗透明度 0.78 → 0.38。V01 座位上移（腰線以上露出肩胸）。
- 陰影改用 `PCFShadowMap`（three r187 已移除 PCFSoft，原本會自動退回並印警告）。
- 三車平滑車體美術簽核：使用者授權由 agent 決定，2026-12-10 判定通過（輪廓、前後辨識、輪胎接地、四視圖一致），第一人稱視角待檢查；記錄於 ASSET_MANIFEST。

## 實測

- `npm run typecheck`、`npx eslint src` 通過。
- `npm test` 67 項通過、2 項依條件略過、0 失敗。
- `npm run build` 通過（既有大檔分包提示）。
- `vite preview` + `node tools/hybrid-capture.mjs`（Chrome，本機無 GPU 加速，畫質固定 high）：0 頁面錯誤。[報告](screenshots/hybrid/report.json)

| 畫面 | 視窗 | 渲染解析度 | draw calls | 三角形 |
| --- | --- | --- | ---: | ---: |
| 混合 | 桌面 1280×720 | 1280×720 | 159 | 554k |
| 像素 | 桌面 1280×720 | 960×540 | 161 | 559k |
| 混合 | 手機 390×844 @3x | 499×1080 | 157 | 532k |
| 像素 | 手機 390×844 @3x | 250×540 | 158 | 544k |

截圖：`screenshots/hybrid/{hybrid,pixel}-{desktop,phone}-{home,race}.png`、`*-desktop-garage.png`。

Cherry Bomb 平滑車體換上後（`SHOTS=screenshots/cherry-smooth node tools/hybrid-capture.mjs`，0 頁面錯誤，`npm test` 仍 67 通過／2 略過／0 失敗）：賽中場景三角形 554k → 445k（桌面混合），draw calls 155（手機 180，起跑後畫面位置不同）。[報告](screenshots/cherry-smooth/report.json)・車庫 `screenshots/cherry-smooth/hybrid-desktop-garage.png`・賽中 `screenshots/cherry-smooth/hybrid-desktop-race.png`

車庫與改裝件（`node tools/smooth-garage-capture.mjs`，vite preview、Chrome 無 GPU、high 檔）：三車原廠／全改裝各一張＋全改裝 Cherry 起跑格，0 頁面錯誤；起跑格 155 draw calls、429k 三角形。`npm test` 67 通過／2 略過／0 失敗，typecheck、lint、build 通過。[報告](screenshots/smooth-garage/report.json)・`screenshots/smooth-garage/garage-V0{1,2,3}-{stock,modded}.png`・`race-grid.png`・Blender 預覽 `art/vehicles/{cherry,mudhound,pocketrocket}-smooth/render-*.png`

UI（`node tools/club-ui-capture.mjs`，vite preview、Chrome 無 GPU）：桌面 1280×720 與直式手機 390×844 各 7 頁＋車庫特寫，共 15 張，0 頁面錯誤。`npm test` 67 通過／2 略過／0 失敗，typecheck、eslint、build 通過。截圖 `screenshots/club-ui/{desktop,phone}-{home,garage,events,club,awards,controls,credits}.png`。

`npm run test:mobile-ui`（`tools/mobile-ui-check.mjs`）15 種尺寸全數 ok，旋轉保留所選賽道且只有 1 個 canvas，直式起跑的橫式提示與煞車放開通過：PASS。過程中修正：商店沿用車庫捲動位置導致分頁被捲出畫面（改為只在同頁重繪時保留捲動）；分頁改為黏在捲動區頂端並加 `scroll-padding-top`；極矮橫式（760×300／260）時首頁隱藏能力條、車庫動作鈕併成一列；工具中旋轉與橫式提示兩段改用 90 秒逾時（無 GPU 的 Chrome 首次載入超過 30 秒）。[報告](reports/mobile-ui.json)

## 尚待驗收

- 實機效能 pending：手機混合畫面的像素量為像素畫面的 4 倍（auto 從 low 開始：960×540 等級 vs 480×270），需在 iOS Safari、Android Chrome 確認 30 FPS 與 AutoQuality 降級行為。三角形數已超過 RENDERING_SPEC 的 250k 預算（改動前即如此）。
- 前一輪的實機操作與手感簽核仍 pending。
- 三車平滑車體的美術簽核 pending；第一人稱視角（V01 引擎蓋、V02 防滾架、V03 鼻錐）與每個改裝件逐一截圖尚未檢查（只檢查原廠與一組全改裝）。碰撞體與物理未改。
- 新 UI 尚未在 iPhone／Android 實機與 CrazyGames iframe 實測；搖桿／鍵盤焦點巡覽未逐頁實測。設定頁與商店內頁只套用共用樣式，未逐一重排。

## 下一步（混合風格資產階段）

1. 三車第一人稱視角與逐件改裝截圖檢查；依簽核意見細修。
2. 環境大輪廓平滑化：遠山稜線、樹冠、看台改為平滑或圓角模型。
3. UI 實體按鈕質感（圓角、高光），不做玻璃擬態。
