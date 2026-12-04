# Pixel Motor Mayhem 開發狀態

更新日期 2026-12-04。**可玩開發版；完整產品 DoD 尚未達成。** 現在可在 M01 以 V01 遊玩三圈 GP、限時 CC 或 CP，領取代幣、購買塗裝並於下次開啟保留。第二條 Cactus County 山路與第三條 Seabreeze Boardwalk 海港可從 Events 進入三圈 GP。詳 README.md 啟動說明。

## 當前階段

依 MASTER_PROMPT 的 Phase 1–3 製作及驗證渲染、物理與第一場賽事。原始庫為未提交的純規格，沒有既有程式、可用模型或已核准參考圖。原始狀態和文件包也保存在 COMPLETE_SPEC.md。12 車、8 圖、8 模式仍為完整產品目標。

| 已落地 | 可重跑證據 |
|---|---|
| Cherry Bomb 體積、RGBA 圖集、Blender GLB、輪胎、車艙、五視圖及純切片比較 | npm run assets、npm run assets:validate；screenshots/v01-*.png |
| 60 Hz 動態剛體、四輪懸吊、抓地圓、地表、漂移、氮氣、碰撞、試駕調校與遙測 | npm run test:physics；reports/physics/v01-r1/ |
| M01 主環、局部土路、維修三車道、站房、汽水瓶塔、市集、看台、diner 與跳台 | src/track.ts、src/scenery.ts、src/fixtures.ts；screenshots/chase.png |
| 同世界三鏡頭、鍵盤、觸控、暫停、車庫轉台、塗裝與紀錄 | npm run test:e2e；screenshots/{cockpit,isometric,mobile,garage}.png |
| V01 同控制器八車 GP、兩次局內零件選擇、完賽和消費 | reports/pack-20.json、reports/finish-flow.json；20 種子共 160 台次皆完賽，本次以現行控制器重跑 |
| CC 持冠累計、實際接觸移轉、冷卻、同分延長、完賽與獎勵 | reports/crown.json、reports/crown-flow.json、screenshots/crown-results.png |
| CrazyGames HTML5 SDK 本機模式 | reports/platform-local.json：loading/gameplay start/stop、靜音與資料 round trip；crown-flow.json：本機 rewarded callback 後領取代幣 |
| 靜態包與平台候選包 | npm run lint、npm run build、npm run build:platform；reports/build*.log |

## 實測摘要

- P02 平路 0→20 m/s 為 2.35 秒；從該速度煞停為 2.10 秒、20.95 公尺。P05 四輪靜態合力約 9810 N。P11 最大速撞 0.20 m 牆 100 次。
- 2026-11-25 追查全油門持續甩尾：原測試最大側滑約 86°。限制會繼續放大過度轉向的前輪橫向力後，同輸入達 35.26°。兩者沿用同一接地積分及抓地限制，人工手感仍 pending。
- 過往 1280×720、Chrome 無頭軟體渲染、120 frame 取樣：合併車輛材質前 draw calls 237、frame p95 50 ms；合併後 73、33.4 ms。本次桌機 GPU 採樣見下；手機實機仍 pending。
- 已目視檢查實際遊戲與資產檢視器截圖，修復過首幀載入失敗、GLB 錯色、車庫構圖遮擋、前燈辨識及 Bot 出彎漏 gate。

## 2026-11-25 現階段功能與回歸

- 修正 M01 開賽載入。Vite 回應帶有 Content-Encoding: gzip，瀏覽器已解壓；一般靜態伺服器回傳原始 gzip 檔。兩種路徑都通過 Chrome 實際開賽。
- GP、CC、CP 與試車共用翻覆／受困判定。受困 240 ticks 或翻覆 72 ticks 時尋找可容納車身的重置位置，保留合法 gate 與維修紀錄。玩家停車等待時不累積受困時間；CC 重置持冠者會歸還王冠。P13 新測例在 tests/race.test.ts。
- 有效甩尾 36／84／150 ticks 依序顯示黃、橘、湖綠火花；中斷超過 12 ticks 清空段位。試車匯出 combo 時間與段位。甩尾與尾流合計每秒最高 16 能量。
- V01 以約 10 m/s 通過 25／45 m 定圓；穩態最大半徑誤差分別為 0.22／0.13 m 以內，原始數據見 reports/physics/v01-r1/P04-circles.json。
- 現有十二件 MVP 零件全部跑過相同 V01 柏油、boost 與泥地轉彎輸入，數據見 reports/physics/v01-r1/P17.json。原廠馬達柏油 28.46 m/s，Turbo 馬達 31.86 m/s。正式賽道三車平衡仍待驗。
- 命令：`PMM_FULL_QA=1 node --import tsx --test tests/*.test.ts`（reports/tests.tap）、`npm run lint`、`npm run build`、`npm run build:platform`。GP 20 種子共 160 台次完賽；八車 3 × 5 分鐘耐久通過。
- Chrome：開發服 5186 跑 `node tools/replay-check.mjs`、`node tools/controls-check.mjs`。20 次換鏡重播終點差 0 m；橫式手機模擬以多指觸控觸發甩尾，油門、轉向、煞車、甩尾、Turbo 取消後皆釋放。證據見 reports/camera-replay.json、reports/touch-workbench.json 與 screenshots/settings.png、screenshots/workbench.png。
- 靜態包：以 `python3 -m http.server 5187 --bind 127.0.0.1 --directory dist` 啟動，執行 `GAME_URL='http://127.0.0.1:5187/?telemetry' npm run test:e2e`。Chrome 158、Apple M2 Metal、1280×720、重置後 120 幀，frame p95 16.7 ms、physics step p95 0.5 ms，最後一幀 77 draw calls，無 page error。報告 reports/browser.json，畫面 screenshots/{home,chase,isometric,cockpit,mobile}.png。

## 2026-11-25 轉向手感調校

- V01 一般轉向平滑時間常數由 100 ms 改為 70 ms，反向輸入初段 45 ms，氮氣全效時一般轉向 50 ms。氮氣急轉逐步降低前輪推進請求，讓前輪在同一抓地圓內保留轉向空間。Bot 在土路 gate 前沿進入方向對準檢查點，頂速目標降至 12 m/s，以通過現有 gate 寬度。
- 固定步長重跑 `node --import tsx tools/handling-check.ts /private/tmp/pmm-handling-after.json`。普通 S 彎換向 167→133 ms，氮氣 S 彎 150→117 ms，氮氣單彎轉向反應 67→50 ms。氮氣單彎出彎 30.95→29.48 m/s，同速起始的無氮氣組約 24.93 m/s。計時以車身 yaw rate 達到 0.15 rad/s 為準。前後原始摘要、軌跡取樣與瀏覽器遙測見 reports/physics/v01-r1/P04-P07-handling.json。
- Chrome 桌面以鍵盤事件重播試車場的 W、Shift、A→D，加速中左右兩段皆保持四輪接地，第二段 104 km/h。畫面見 screenshots/handling-boost-s.png。20 次鏡頭切換重播終點差 0 m。`npm run test:finish` 的鍵盤事件重播完成 M01 三圈，123.58 s，並通過獎勵及存檔流程，見 reports/finish-flow.json。本次沿用桌面瀏覽器，未另跑效能取樣或實機手機測試。
- `PMM_FULL_QA=1 node --import tsx --test tests/*.test.ts` 通過 31 項，GP 20 種子共 160 台次完賽，八車 3 × 5 分鐘耐久通過。`npm run lint`、`npm run build`、`npm run build:platform` 通過。真人手感評分 pending。
- 依追車、駕駛艙、俯視與車庫截圖審查，美術下一個驗收切片是 M01 彎道可讀性。優先做入彎方向牌、彎心路緣和出彎地標，再驗證車艙方向盤加儀表對路面視野的遮擋。V01 現有車身造型、雙條紋和白邊胎延續作為視覺基準候選。

## 2026-11-25 M01 場景指示與車艙

- 西側 S 彎加入四座金色方向牌、兩側交替紅白彎心及 Moonpie 直立招牌。維修道與跳台加入提前指示，跳台坡面與落地側有奶油色線標。降低 V01 的方向盤與儀表台，橫式觸控收起會與按鍵相疊的裝飾儀表。模型及字圖為專案生成，外部參考來源記錄於 docs/qa/ART_REVIEW.md。新增小型告示目前作視覺指示，主道路線、抓地與碰撞體沿用原有配置。
- `node --import tsx tools/bake-track.ts` 烘焙出 104,592 頂點、11 張招牌貼圖，場景壓縮包 289,428 bytes。靜態包與 CrazyGames 候選包均通過 build，lint 通過。完整回歸 `PMM_FULL_QA=1 node --import tsx --test tests/*.test.ts` 31 項通過，包含 GP 20 種子 160 台次完賽與八車耐久。
- 從靜態包執行 `node tools/capture-track-markers.mjs` 與 `node tools/capture-track-markers.mjs --mobile`，透過正式鍵盤輸入重播到西側彎、跳台與維修入口。畫面見 screenshots/west-bends-*.png、screenshots/jump-approach-chase.png、screenshots/pit-approach-chase.png。另以 `GAME_URL='http://127.0.0.1:5187/?telemetry' npm run test:e2e` 驗證桌面和橫式觸控。Chrome 158、Apple M2 Metal、1280×720、120 幀，frame p95 16.8 ms、physics step p95 0.5 ms、末幀 80 draw calls，無 page error，見 reports/browser.json。
- 西側轉向、招牌和主 HUD 在 844×390 Chrome 橫式模擬可讀。真人高速判讀、實機手機與參考圖簽核 pending。後續 M01 仍需全區碰撞與完整路段簽核。

## 2026-11-25 持續轉向、俱樂部賽道與山路 GP

- 全油門長按左右各十秒，再直接反打七秒；另測反打期間持續氮氣。以長彎最後兩秒路程除以累積車頭角度估計半徑，普通組 77.5→26.5 m，氮氣組 76.2→26.9 m，最大側滑 18.8° 以內，四輪持續接地。收油輔助在一般駕駛滿舵約 0.9 秒後漸進介入。鍵盤方向重疊時新按的方向優先，放開後仍按住的方向立即接手。真人鍵盤和觸控手感 pending。
- M01 增加鋪裝路肩、八個起跑格、六段帶碰撞的紅白護牆與三間捲門車房。賽道內保留維修道分流線。畫面 screenshots/chase.png、screenshots/pit-approach-chase.png。
- 第二條山路採用規格 M02 Cactus County 的砂岩夕照題材。實作 837 m 閉環、約 15.75 m 落差、折返彎、三路維修與獨立最佳時間。巨型甜甜圈餐廳、青綠仙人掌、分層砂岩、岩拱與遠山為原創模型。由 Events 或 `/?track=cactus` 開賽。山路交付範圍為 GP；規格另列的沙地捷徑、鐵路機關、特技模式仍待開發。
- 重跑 `node --import tsx tools/held-turn.ts`、`node tools/steering-input.mjs`、`PMM_FULL_QA=1 node --import tsx --test tests/*.test.ts`（31/31）、`PMM_FULL_QA=1 node --import ./tools/cactus-test-location.mjs --import tsx --test --test-name-pattern 'seeded pit choices' tests/pack.test.ts`。兩圖各 20 種子、各 160 台次完成三圈。數據 reports/held-turn.json、reports/cactus-pack-20.json。
- 靜態包 `node tools/finish-race.mjs --mountain` 經選賽、三圈、領獎與存檔重開，鍵盤自駕 182.77 s，正式 30 秒完賽窗口內 7/8 完賽。三視角實際畫面 screenshots/cactus-{mountain,isometric,arch}.png，結算 reports/cactus-flow.json。Chrome 158 桌面 1280×720、120 幀，山路起跑後 frame p95 16.7 ms、單步物理 p95 0.4 ms。M01 瀏覽器及觸控模擬回歸通過，山路實機手機、真人試駕與美術簽核 pending。lint、靜態 build 和平台 build 均通過。

## 2026-11-25 街機反打

- 一般向前行駛時，滿舵反打在下一個 60 Hz 物理步立即切換前輪方向，並以最多六步的有限轉向衝量幫車頭進入新彎。接地、撞擊冷卻與甩尾狀態決定是否介入。控制器仍由 Rapier 積分。
- `node --import tsx tools/held-turn.ts` 實測全油門打滿十秒再反打。左右對稱，普通組車頭達到反向 0.15 rad/s 從 167 ms 降至 50 ms，氮氣組從 183 ms 降至 67 ms。四輪持續接地。另跑 `node --import tsx tools/handling-check.ts`，一般及氮氣 S 彎反打均為 33 ms。原始前後數字在 reports/arcade-countersteer.json。
- `GAME_URL='http://127.0.0.1:5187/?telemetry&menu' node tools/steering-input.mjs` 以瀏覽器鍵盤事件驗證按住油門和左鍵時能加氮氣反打右鍵，放右時左鍵於下一步接手，放完方向後回正。畫面在 screenshots/arcade-countersteer.png。真人手感和手機實機 pending。
- lint、靜態與平台 build 通過。完整測試 31/31，M01 與 M02 各 20 種子、各 160 台次完賽。靜態包 `npm run test:e2e` 桌面與觸控模擬通過。Chrome 158、Apple M2、1280×720、120 幀 p95 16.7 ms，單步物理 p95 0.8 ms，末幀 81 draw calls，見 reports/browser.json。

## 2026-11-25 Vercel 部署

- 以 `npm run build` 產出 Vite 靜態包並上傳至既有 Vercel 專案。正式部署 `dpl_9PyhPDz3AX4iyTXGXisZsuNndy21` 已達 READY。[正式遊戲](https://pixel-motor-mayhem.vercel.app/) · [Vercel 部署紀錄](https://vercel.com/yisotsaos-projects/pixel-motor-mayhem/9PyhPDz3AX4iyTXGXisZsuNndy21)
- Chrome 以兩個新分頁驗證 Motorville 與 Cactus County。兩個入口均回傳 HTTP 200，完成倒數並以鍵盤加速至 4 m/s 以上，無 page error。本次為線上開賽驗證，沿用前次回歸的截圖與效能報告。真人與手機實機驗收 pending。

## 2026-12-04 遠景視差、輪胎牆與完美起跑

- 遠景（src/backdrop.ts）：三層階梯狀剪影環（遠山 440 m、中景 390 m、樹林 340 m），各自以 1／0.93／0.86 的比例跟隨鏡頭，開車時三層相對滑動；平塗不受霧影響、無碰撞、俯視角隱藏。三條賽道各自配色（M01 藍綠山脈、M02 平頂台地、M03 海岸丘陵）。多 3 個 draw call。
- M01 六處彎道紅白牆前加兩層輪胎堆（白色色帶），有對應碰撞；重新烘焙 public/assets/motorville.mesh.gz。`npm test` 的 M01 Bot 完賽時間與改動前相同，碰撞稽核三圖通過。
- 完美起跑：倒數最後 0.5 秒內才踩油門並踩住到起跑，得到 1.2 秒免費加速（不耗氮氣，只有玩家，自動油門不適用），畫面顯示「完美起跑！」。物理在 `Car.launch`，新測試確認不耗能量且 1.5 秒後比一般起跑快。
- HUD：甩尾或尾流正在累積氮氣時，氮氣條發光並標示「甩尾集氣」或「尾流集氣」（集氣規則本身原本就有，未改）。
- 修正 PR #10 的回歸：倒數數字的樣式被誤刪，變成左上角小字；已補回並加上完美起跑的長字樣式。
- 驗證：`npm test` 49 通過、`npm run test:tracks`、lint、build、build:platform；controls-check、`npm run test:e2e`、finish-race 玩家完賽 M01 119.10 s、`--mountain` 176.78 s、`--seabreeze` 159.95 s。畫面 screenshots/{chase,cockpit,cactus-mountain,seabreeze-start,perfect-start,tyre-wall}.png。
- 尚未做：M02／M03 路邊護欄美化、音效改善、iOS／Android 實機效能。

## 2026-12-04 視野、鏡頭與賽中 HUD

- 第一人稱：使用者回報引擎蓋與儀表板佔掉下半畫面、看不到前方。三台車的視點提高（V01 1.31→1.62 m、V02 1.5→1.72 m、V03 0.98→1.2 m），視線下壓 4–8°，地平線由畫面約 50% 高度提到約 42%；V01 儀表板加深，補上引擎蓋後緣的縫。
- 追車鏡頭：由 7.7 m 後、3.55 m 高改為 6.9 m 後、2.75 m 高，瞄準點由車前 5 m 拉到 9 m；FOV 由 55° 隨速度增加，全速約 64°、超速最多約 68°（Motion effects 關閉時只加 3–4°），氮氣再加 6°。甩尾時鏡頭往行進方向偏，能看到車身側面；過彎時瞄準點提前轉向彎內；撞擊時短暫震動（只影響畫面）。螢幕比 16:10 以下自動加寬垂直 FOV（上限 100°），直式螢幕鏡頭再拉高、下壓，避免一半畫面是天空。
- HUD：左上名次（大字）與小地圖，上方中央圈數、速度、氮氣條，右上視角與暫停改成像素圖示按鈕（src/icons.ts，9×9 點陣 SVG，不用 emoji）。所有位置走 safe-area inset，#ui 使用 100dvh。鍵盤提示 8 秒後淡出。試駕不再預設開啟除錯資訊框，F3 仍可切換。
- 手機觸控：改成常見虛擬手把，左下兩個方向鍵，右下圓形油門（最大）、煞車、甩尾、氮氣，尺寸依 min(17vh, 19vw) 縮放，不再擋住賽道。手機預設仍是手動油門（Yiso 先前要求油門與煞車按鍵），自動油門維持在設定中。多點觸控沿用 pointer capture；旋轉裝置或頁面失焦時放開所有按鍵。
- 驗證（雲端 Linux、Chromium 軟體渲染）：`npm test` 48 通過、lint、build、build:platform；controls-check（觸控油門、方向、煞車、滑動換向、三指同按、觸控取消）、`npm run test:e2e`、finish-race 玩家完賽 M01 118.35 s、`--mountain` 175.28 s、`--seabreeze` 161.20 s。畫面 screenshots/{chase,cockpit,mobile,hud-landscape,hud-landscape-cockpit,hud-portrait}.png。
- 尚未做（下一批）：遠景多層視差、路肩／輪胎牆／護欄美化、完美起跑、甩尾集氣與尾流的畫面提示、音效改善；iOS Safari／Android 實機與 60 FPS 實測需真機。

## 2026-12-04 完賽畫面、獎勵明細與繁體中文

- 原因：過去要等全部車完賽，或第一位完賽後 30 秒，才進結算，玩家衝線後畫面沒有任何回饋。現在玩家一過線就出現「FINISHED／完賽！」橫幅（名次、時間、查看結算按鈕、倒數），6 秒後自動進結算，也可立即按鈕進入；其他車仍照常跑完。
- 結算畫面：名次與時間、新最佳紀錄提示、獎勵明細（完賽 20、第 1/2/3 名 30/20/10、首次完成賽事 15，重複賽事顯示不再發獎）、總計與餘額、本場完成的挑戰、下一個目標（最便宜的未擁有車或下一個塗裝）。名次表標示玩家，尚未完賽的車在玩家完賽後顯示「仍在比賽」。廣告加倍會一起更新總計。
- 繁體中文（src/i18n.ts）：以英文原文為鍵的字典，涵蓋主選單、車庫、零件、塗裝、賽事、挑戰、俱樂部紀錄、HUD、維修道、機關提示、暫停、調校、結算與設定。Settings 新增 Language（自動／English／繁體中文）。自動時依瀏覽器語言（zh*）或 CrazyGames `user.systemInfo.countryCode`（TW/HK/MO）判斷。車名、賽道名稱等專有名詞保留英文。
- 驗證（雲端 Linux、Chromium 軟體渲染）：`npm test` 48 通過（新增 tests/i18n.test.ts：所有 `t('…')` 字串都有中文、佔位字元、語言判斷、獎勵明細與重複賽事）、lint、build、build:platform。finish-race 玩家完賽 M01 118.40 s、`--mountain` 176.90 s、`--seabreeze` 162.27 s；controls-check、`npm run test:e2e` 通過。`npm run test:platform` 在此雲端環境無法連到 sdk.crazygames.com（proxy 拒絕），未重跑，reports/platform-local.json 維持前次結果。畫面 screenshots/zh-{home,race,finish,results,settings}.png、results-en.png、finish-banner-en.png。
- 尚未做：真人中文用語審稿、其他語系。

## 2026-12-04 Phase 4（第二批）：開合橋、平交道、捷徑、落水重置與碰撞稽核

- 共用機關（src/crossing.ts）：主線上一段可封閉路段，週期為開放 → 3 秒預告（燈號閃爍、HUD 提示、欄杆放下）→ 欄杆下方沒有車才變成實體 → 路段淨空後才動作 → 欄杆升起。旁路永遠開放，主線永遠可達；檢查點不會落在旁路的分岔與合流之間。依 60 Hz 物理步推進，Bot 與測試看到同一個時序。
- M03：賽道放大到 850 m（規格長度，單圈約 53 s），最小彎半徑約 25 m。港口水道上加開合橋（24 s 開放、3 s 預告、橋面升起 2 s、停 4 s、放下 2 s），旁邊是沙灘捷徑，經沙洲涉水越過水道口；海面、水道與內港為落水重置區（車身中心進水即回到上個檢查點）。小地圖改為依賽道範圍自動縮放。
- M02：峽谷髮夾彎頂端加舊貨運鐵路平交道（22 s 開放、3 s 預告、火車 8 s 通過），旁路為砂地峽谷捷徑，兩側低矮砂岩牆有碰撞。另加鐵軌、車擋、廢棄車站與三節貨運列車。M02 單圈已約 57 s（規格上限 60 s），因此依 TRACK_DESIGN「長度以實測圈時調整」不再拉長到 1,100 m。
- Bot：在分岔前估計到達時間，若到達時路段會關閉就改走旁路；越野胎或特定種子也會主動走捷徑。被欄杆擋在主線上時煞停等候，必要時走正常的卡住重置。
- 碰撞稽核：新增 tests/collision.test.ts，以車體大小的探測方塊掃過主線（±5.5 m）、維修三車道、M01 泥地捷徑與 M02/M03 旁路，確認沒有任何固定碰撞體擋路；並確認欄杆只擋住封閉路段、旁路在封閉時仍暢通。`npm test` 跑 M01，`npm run test:tracks` 跑 M02、M03，三張圖全數通過。
- 驗證（雲端 Linux、Chromium 軟體渲染）：`npm test` 43 通過 2 跳過、lint、build、build:platform。20 種子（V01 與混合車陣各 160 台次）全完賽：M03 V01 161.4 s、混合 V01 160.1／V02 161.4／V03 160.0 s，每台都至少走過一次沙灘捷徑，0 次重置；M02 V01 168.9 s、混合 166.0／168.8／166.5 s，旁路共 254 次，1 次重置；M01 20 種子結果與改動前相同。靜態包 controls-check、`npm run test:e2e`、finish-race（M01 120.97 s、`--mountain` 175.50 s、`--seabreeze` 160.70 s）通過。畫面 screenshots/seabreeze-{chase,iso,cockpit,bridge,start,lighthouse,results}.png、cactus-{mountain,isometric,arch,train,results}.png。
- 尚未做：M03 貨箱交付點（CG 模式用）、M02 峽谷跳台，CG／TT／ST 等模式本身還沒有。美術簽核、真人試駕、手機實機 pending。

## 2026-12-04 Phase 4（第一批）：賽道資料化與 M03 Seabreeze Boardwalk

- 賽道切換：src/track.ts 以 `TrackId`（motorville／cactus／seabreeze）與 `tracks` 表記錄代號、名稱、賽事名，`?track=` 選圖；`motorville`、`mountain`、`seabreeze`、`touring` 旗標取代原本只有 `mountain` 的二分判斷。M01 專屬的分岔捷徑與烘焙場地只在 M01 啟用，Bot 彎道限速套用到所有非 M01 賽道。
- M03 Seabreeze Boardwalk 海風木棧港（src/seabreeze.ts）：749 m 平面閉環（規格 850 m，先以 11 個節點做出可完賽版本），最小彎半徑約 18.7 m。北側沿海岸，外側有木棧道、欄杆與救生圈（有碰撞），海面、白浪線、沙灘；地標為紅白條紋燈塔與礁石，另有碼頭、三艘小船、沙灘椅與陽傘、冰淇淋車、魚市場、26 棟藍白木屋與南側倉庫、貨櫃堆、路燈、遠方岬角，全部為原創程式幾何。維修道在內側。Events → Seabreeze Boardwalk · GP 或 `/?track=seabreeze` 開賽，最佳成績另存 `seabreezeBest`，Club log 與結算顯示。
- 驗證（雲端 Linux、Chromium 軟體渲染）：`PMM_FULL_QA=1 node --import ./tools/seabreeze-test-location.mjs --import tsx --test --test-name-pattern 'seeded pit choices' tests/pack.test.ts` V01 與混合車陣各 20 種子、各 160 台次完賽，V01 平均 138.8 s、V02 140.8 s、V03 139.2 s（reports/seabreeze-pack-20.json、seabreeze-mixed-pack.json）。`npm test` 41 通過 1 跳過、Cactus pack、lint、build、build:platform 通過。靜態包 controls-check、`npm run test:e2e`、finish-race（M01）、`--mountain`、新增 `--seabreeze`（經 Events 選圖、三圈 138.73 s、第 4 名、最佳成績存檔，reports/seabreeze-flow.json）通過。三視角 screenshots/seabreeze-{chase,iso,cockpit}.png，另有 seabreeze-start／lighthouse／results.png。
- 尚未做（M03 規格項目）：沙灘捷徑、開合橋機關、落水重置區、貨箱交付點，長度未達 850 m；M01、M02 的捷徑／機關／碰撞稽核補完仍待下一批。（第二批已補上前述除貨箱交付點以外的項目。）美術簽核、真人試駕、手機實機 pending。

## 2026-12-04 Phase 3（第二批）：路面材質、陰影、自動畫質、選單風格

- 路面：柏油顆粒與淺色碎石、草地雙尺度草叢、土路小石，程式產生不下載貼圖（src/surface.ts），M01 與 Cactus 都適用。
- 陰影：standard／high 有太陽硬邊陰影（src/main.ts `applyShadows`、`followSun`），low 以下關閉。
- 自動畫質：Device default 時依幀時間自動降級，不回升（src/quality.ts）；遙測 `tier`、`autoQuality`、`shadows`。`?autoBudget=2` 可強制觸發，實測 standard→low→minimal。
- 選單：統一標題、標籤、下拉選單、勾選框與捲動（src/style.css 末段）。
- 驗證（雲端 Linux、Chromium 軟體渲染）：`npm test` 41/41（新增 tests/quality.test.ts）、lint、build；靜態包 controls-check、`npm run test:e2e`、finish-race（118.47 s）通過。`node tools/fx-cost.mjs phase3b`：low 13–14 ms、standard（含陰影）24–29 ms、high 61 ms median；軟體渲染以 CPU 算陰影與像素，數字只供相對比較，所以本環境的 Device default 會自動降到 low。真機 GPU 效能 pending。畫面 screenshots/shadows-iso.png、road-grain-chase.png、cactus-grain.png、ui-settings.png、ui-settings-phone.png、ui-performance.png。

## 2026-12-04 Phase 3（第一批）：胎痕、粒子、描邊後製

- 胎痕：甩尾、重煞或打滑時後輪在路面留下深色胎痕，土路與草地為土色，14 秒淡出，所有 70 m 內的車都會留下（src/effects.ts `SkidMarks`）。
- 粒子：甩尾白煙、越野揚土、Turbo 尾焰、甩尾集氣火花（依段數變色）、撞擊火花，全部為方塊體素並套用到 Bot（src/effects.ts `DrivingEffects`）。
- 後製：深度描邊與輕度調色（src/post.ts），Settings 新增 Ink outlines 開關。
- 驗證（雲端 Linux、Chromium 軟體渲染）：`npm test` 37/37（新增 tests/effects.test.ts）、lint、build；靜態包 controls-check、`npm run test:e2e`、finish-race 通過。`node tools/fx-cost.mjs phase3` 關閉垂直同步量 240 幀，軟體渲染下效果全開比全關 median 多約 4–5 ms（low 9.7→14.0 ms、standard 14.7→19.2 ms），draw calls 28–29。SwiftShader 以 CPU 算像素，全螢幕 pass 成本被高估；手機實機 30 fps 驗收 pending。畫面 screenshots/skidmarks-iso.png、drift-smoke.png、outlines-compare.png、race-iso-fx.png。

## 2026-12-04 Phase 2：新車型、選車畫面、改裝系統

- 新車：V02 Mud Hound（芥末黃越野沙灘車，防滾架、車頂備胎、保險桿霧燈、粗紋大輪）與 V03 Pocket Rocket（藍綠單座小賽車，尖鼻、側箱號碼牌、後置引擎）。原創體素造型，由 tools/voxel_cars.py 產生 public/assets/{mudhound,pocketrocket}.{glb,json,-stack.png}，兩車改為 ready。輪胎寬、塗裝材質、駕駛艙視點與方向盤、引擎蓋裁切及零件掛點都依車設定（src/vehicles.ts、src/kitModel.ts）。
- 車庫：◀ ▶ 選車、車型介紹、五項能力條（極速、加速、操控、越野、重量）、購車（80／120 tokens）、「Race this car」切換，塗裝每台車各自記住。存檔向下相容並驗證擁有權。
- 改裝：Performance 商店四個零件槽，非原廠零件 40 tokens，買過即所有車共用；顯示極速、加速、氮氣倍率。零件帶進所有比賽，維修道可再換；Bot 隨機改裝。比賽中 Bot 輪流開三台車。
- 平衡：底盤數值未改。混合車陣 20 種子：M01 平均完賽 V01 120.3 s、V02 122.0 s、V03 120.5 s；Cactus V01 171.5 s、V02 172.8 s、V03 170.7 s，全數完賽。報告 reports/mixed-pack.json、reports/cactus-mixed-pack.json。
- 驗證（雲端 Linux、Chromium 軟體渲染）：`npm test` 35/35、`PMM_FULL_QA=1` 36/36（含 V01 與混合車陣各 20 種子）、lint、build、build:platform。靜態包 `node tools/controls-check.mjs`（改為買 E02/R02 並確認帶進 Quick race）、`npm run test:e2e`、`node tools/finish-race.mjs` 鍵盤三圈 120.22 s 完賽。`tools/platform-check.mjs` 在此環境因 sdk.crazygames.com 被網路代理擋下而逾時，main 分支同樣失敗，未驗證。畫面 screenshots/garage-v0{1,2,3}.png、performance.png、race-mixed.png、cockpit-v02.png、cockpit-v03.png。
- 2026-12-04 修正：V02 的 R03 尾翼縮為高 0.28 m、長 0.42 m 並抬到車斗上緣（src/kitModel.ts `fin`，V01/V03 不變），畫面 screenshots/v02-r03.png；V03 方向盤移到 y 0.74、z 0.05 並減少後傾，第一人稱可見，畫面 screenshots/cockpit-v03.png。
- Pending：V02/V03 美術簽核、真人三車手感、手機實機。

## 2026-12-04 Phase 1：拆分程式與車輛資料化

- 新增 src/vehicles.ts：V01–V03 以 `VehicleDefinition` 描述底盤 SI 數值、模型資產、駕駛艙視點與方向盤、可裝配件槽及狀態（ready／lab）。物理 `Car` 記住 `vehicleId`，每局重置時回到該車自己的底盤值，不再固定套 V01。渲染的車身離地、輪半徑與轉速表改讀該車資料。目前只有 V01 為 ready，V02/V03 仍只在物理實驗室使用。
- 新增 src/input.ts（鍵盤 key set → InputFrame、觸控方向條與踏板）、src/camera.ts（`CameraRig`：追車避牆、正交俯視、第一人稱）、src/hud.ts（小地圖）。main.ts 1,226→1,122 行，遊戲流程與選單仍在 main.ts，待 Phase 2 加選車畫面時再拆。
- 新增 tests/vehicles.test.ts：車輛定義完整性、每台車底盤獨立複本、方向鍵後按優先與自動油門。
- 驗證（雲端 Linux、Chromium 軟體渲染）：`PMM_FULL_QA=1` 34/34（含 GP 20 種子 160 台次與八車耐久）、M02 20 種子 pack、lint、build、build:platform。`tools/arcade-response.ts` 數字與 Phase 0 完全相同。靜態包 controls-check、`npm run test:e2e`、`tools/finish-race.mjs` 鍵盤三圈 119.98 s 完賽並存檔。

## 2026-12-04 Phase 0：街機轉向、手機踏板、第一人稱

方向調整：依使用者決定改為不擬真的街機手感並以 CrazyGames 上架為目標，路線圖見 Claude Doc「Pixel Motor Mayhem：CrazyGames 上架路線圖」，決策記錄於 docs/planning/DECISION_LOG.md。

- 轉向：輸入在下一個物理步直接成為前輪角度，抓地時以 50 ms 有限扭矩衝量追蹤目標轉向率，側向抓地與剛性提高，甩尾時漸退回原模型。Rapier 仍是唯一積分器。`node --import tsx tools/arcade-response.ts` 全油門約 99 km/h 打滿：轉入（yaw 達 0.15 rad/s）67→33 ms，放開回正 267→67 ms，反打 100→33 ms，滿舵出彎速度 55→74 km/h，半徑 39→34 m，最大側滑 14°，四輪持續接地。前後數據 reports/physics/v01-r1/arcade-response{-before,}.json。
- 手機：左下方向條（按住或滑動切換）、右下大型油門／煞車踏板、上方甩尾與 Turbo，支援多指與安全區域。改用 CrazyGames SDK `user.systemInfo.device.type` 判斷，非平台退回 pointer:coarse，`?touch=1/0` 可強制。觸控預設手動油門。畫面 screenshots/mobile-pedals.png、screenshots/cockpit-mobile.png。
- 第一人稱：視線看向彎心、FOV 隨速度 64→約 74°、煞車前傾、側向傾斜與高速細微震動（Settings 的 effects 關閉時只保留看向彎心），眼點提高、方向盤縮小並下移，移除覆蓋畫面的 HTML 儀表。畫面 screenshots/cockpit.png、screenshots/cockpit-turn.png。
- 平台：body 加 user-select: none 與 touch-callout 關閉；iOS 音訊在每次手勢（含 touchend／click）嘗試 resume 直到成功。
- 驗證（雲端 Linux、Chromium 軟體渲染 SwiftShader）：`PMM_FULL_QA=1` 測試 31/31（M01 GP 20 種子 160 台次完賽與八車耐久），M02 20 種子 pack 通過，`npm run lint`、`npm run build`。靜態包上 `node tools/controls-check.mjs`（新增滑動切換方向檢查）、`npm run test:e2e`（觸控以油門踏板起步）、`node tools/finish-race.mjs` 鍵盤三圈完賽 119.05 s 並領獎存檔。reports/browser.json 本次為軟體渲染數據，不能與先前 M2 GPU 數字比較。P06 測試改為甩尾 3 秒內可達第 2 或第 3 段火花。
- Pending：真人鍵盤與手機實機手感、iOS Safari 實機音訊、800×450 iframe 實際平台 Preview、144 Hz 螢幕實機。

## 尚未驗收與下一步

1. Phase 1 人工驗收 pending：參考圖與 V01 美術簽核、真人鍵盤／手機駕駛及手機實機效能。試車入口 Garage → Test drive；三視角既有影片在 reports/footage/。人工評分項目見 docs/PHYSICS_TEST_SPEC.md 第 4 節。
2. M01 已有土路等效 gate 和維修升級。仍需驗收各區碰撞覆蓋、捷徑及維修道耗時、完整路段美術與 CC 平衡。
3. V01–V03 三車可選可買，零件可買並帶進比賽（Phase 2）。三車美術簽核與真人手感 pending。配樂已有程式合成版本。繁中 UI 已完成（用語待真人審稿）。車型相關挑戰、後續車／圖、其餘五種模式、完整產品成長及多人仍待完成。
4. 實際平台 Preview、雲端帳號同步和真實廣告未驗證；CrazyGames 尚未公開發布。
