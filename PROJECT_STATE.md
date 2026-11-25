# Pixel Motor Mayhem 開發狀態

更新日期 2026-11-25。**可玩開發版；完整產品 DoD 尚未達成。** 現在可在 M01 以 V01 遊玩三圈 GP 或限時 CC，領取代幣、購買塗裝並於下次開啟保留。詳 README.md 啟動說明。

## 當前階段

依 MASTER_PROMPT 的 Phase 1–3 製作及驗證渲染、物理與第一場賽事。原始庫為未提交的純規格，沒有既有程式、可用模型或已核准參考圖。原始狀態和文件包也保存在 COMPLETE_SPEC.md。12 車、8 圖、8 模式仍為完整產品目標。

| 已落地 | 可重跑證據 |
|---|---|
| Cherry Bomb 體積、RGBA 圖集、Blender GLB、輪胎、車艙、五視圖及純切片比較 | npm run assets、npm run assets:validate；screenshots/v01-*.png |
| 60 Hz 動態剛體、四輪懸吊、抓地圓、地表、漂移、氮氣、碰撞、試駕調校與遙測 | npm run test:physics；reports/physics/v01-r1/ |
| M01 主環、局部土路、維修三車道、站房、汽水瓶塔、市集、看台、diner 與跳台 | src/track.ts、src/scenery.ts、src/fixtures.ts；screenshots/chase.png |
| 同世界三鏡頭、鍵盤、觸控、暫停、車庫轉台、塗裝與紀錄 | npm run test:e2e；screenshots/{cockpit,isometric,mobile,garage}.png |
| V01 同控制器八車 GP、兩次局內零件選擇、完賽和消費 | reports/pack-20.json、reports/finish-flow.json；20 種子共 160 台次皆完賽，測於 11/24 調校版本 |
| CC 持冠累計、實際接觸移轉、冷卻、同分延長、完賽與獎勵 | reports/crown.json、reports/crown-flow.json、screenshots/crown-results.png |
| CrazyGames HTML5 SDK 本機模式 | reports/platform-local.json：loading/gameplay start/stop、靜音與資料 round trip；crown-flow.json：本機 rewarded callback 後領取代幣 |
| 靜態包與平台候選包 | npm run lint、npm run build、npm run build:platform；reports/build*.log |

## 實測摘要

- P02 平路 0→20 m/s 為 2.35 秒；從該速度煞停為 2.10 秒、20.95 公尺。P05 四輪靜態合力約 9810 N。P11 最大速撞 0.20 m 牆 100 次。
- 2026-11-25 追查全油門持續甩尾：原測試最大側滑約 86°。限制會繼續放大過度轉向的前輪橫向力後，同輸入達 35.26°。兩者沿用同一接地積分及抓地限制，人工手感仍 pending。
- 過往 1280×720、Chrome 無頭軟體渲染、120 frame 取樣：合併車輛材質前 draw calls 237、frame p95 50 ms；合併後 73、33.4 ms。桌機實機 GPU 與手機實機仍 pending。
- 已目視檢查實際遊戲與資產檢視器截圖，修復過首幀載入失敗、GLB 錯色、車庫構圖遮擋、前燈辨識及 Bot 出彎漏 gate。

## 尚未驗收與下一步

1. 核對新版轉向對 Bot 完賽、鏡頭重播、維修通道、跳台及裝置效能的回歸。持續補齊物理矩陣與完整影片。
2. 外部驗收 pending：核准 reference、候選資產 human visual sign-off、真人鍵盤／手機手感、實機效能。自動駕駛採測試時鐘，不能算作真人遊玩。
3. M01 的合法捷徑群組、全區碰撞覆蓋、完整場景資產預算與冠賽 AI 平衡還需工作。V02–V12、M02–M08、六個其餘模式、完整零件與成長、音樂、完整 UI／語系、多人及發行稽核未交付。詳 TASK_BACKLOG.md。
4. 實際平台 Preview、雲端帳號同步和真實廣告未驗證；本專案沒有公開發布。
