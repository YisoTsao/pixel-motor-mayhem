# Driftfizz（原名 Pixel Motor Mayhem）交付狀態

2026-11-25 · 開發候選版本。完整產品 Definition of Done 尚未達成。

玩家可在 Motorville Fairgrounds 選 Cherry Bomb 參加三圈大獎賽、王冠追逐及動態檢查點，可完賽、領取代幣、購買塗裝、重開後續用。車庫的自由試駕可實裝十二件零件的不同配置，正式 GP 開始時恢復公平配備。三鏡頭共用場景、車身、懸吊和剛體，支援鍵盤及觸控。另有六個生涯挑戰、十種塗裝、車庫紀錄、原創合成音樂與音效。

## 啟動與重建

`npm ci` 後執行 `npm run dev -- --port 5184`。開啟 http://127.0.0.1:5184/ 可快速開賽；/?menu 開啟首頁，/inspect.html 可比對切片與封閉車身。圖集、模型與烘焙賽道隨專案提供。執行 `npm run build` 或 `npm run build:platform` 分別產生 dist/ 和 dist-crazygames/。請透過 HTTP 開啟輸出內容。README.md 有測試、重建資產與本機平台的命令。

## 交付證據

- 完賽、計分、存檔、Bot、碰撞及控制的驗證項目見 QA_REPORT.md、PHYSICS_TEST_REPORT.md 與 reports/。
- 車輛及場景的審查、修正前後、資產來源與概念圖見 ART_REVIEW.md、ASSET_MANIFEST.json 與 screenshots/。
- 目前桌面幀時間尾端仍超預算；裝置、量測方法與幀時間見 PERFORMANCE_REPORT.md。
- CrazyGames SDK 已在官方 local 模式驗證。平台 Preview、正式廣告、發行與上架審核 pending，詳 PLATFORM_REPORT.md。

## 對完整範圍的內部評估

以下為開發者自評，各項以完整產品為分母。實際驗收仍以測試與人工簽核為準。

| 項目 | 分數／權重 | 證據或缺口 |
|---|---:|---|
| 美術 | 8/20 | V01 候選五視圖與 M01 實機；缺已核准基準與其餘場景 |
| 物理操作 | 12/20 | 固定步長、回放、斜坡、CCD 與遙測；缺其他車、真人評測 |
| 可玩性 | 7/15 | 三種八車賽事；其餘五種及完整生涯待作 |
| 車輛與改裝 | 3/10 | 一台可駕車、十二件可測件；完整目標 12 車及 60 件 |
| 地圖 | 3/10 | 一個賽場、分支及維修道；其餘七圖待作 |
| UI/UX | 4/10 | 觸控、首頁至結算；完整語系、全套 UI 仍缺 |
| 音效與回饋 | 2/5 | 原創合成配樂、輪胎音、粒子；各地圖聲景與完整特效待作 |
| 效能 | 2/5 | 有 GPU 實測；目標 p95 與手機驗收未達成 |
| 穩定性 | 3/5 | 回歸與物理耐久；長時瀏覽器、平台及實機矩陣不足 |

合計 44/100，完整發行目標為 90。真人視覺／手感需要外部參與。其他未完成的工程及內容工作列在 docs/planning/TASK_BACKLOG.md，全部完成且通過 docs/qa/RELEASE_CHECKLIST.md 之後才能標記正式發行。
