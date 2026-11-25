# Backlog

| 狀態 | 任務 | 依賴及驗收 |
|---|---|---|
| VERIFIED | B01 專案、依賴、Blender、GLB、Three.js 啟動 | npm ci、typecheck、lint、build、實際瀏覽器 |
| VERIFIED | B02 車身圖集與封閉外表面 | 逐格重建，法線方向、重疊、缺面及 GLB 色盤比對 |
| IMPLEMENTED | B03 V01 美術基準 | 五視圖、三種遊戲鏡頭與切片對照已產出。輪胎、輪拱、格柵、方向盤、低角可讀性待真人簽核 |
| IN_PROGRESS | B04 V01 物理與試車場 | PHYSICS_TEST_REPORT.md；完成所有適用門檻與鍵盤／觸控手感簽核 |
| IN_PROGRESS | B05 M01 | 外環、內部土路、維修道、跳台與地標。已有土路等效 CP；待完成分支耗時與場景碰撞稽核、資產變體與所有路段的視覺驗收 |
| IMPLEMENTED | B06 改裝 GP 與 CC | 兩種模式已可選。已有重置保留維修鎖及占位檢查；待完成 Bot 避障、CC 平衡與 DNF／同分邊界案例 |
| VERIFIED | B07 存檔與塗裝基本循環 | 完賽、領幣、購買、重開後保留，reports/finish-flow.json |
| BLOCKED | B08 鎖定量產美術基準與真人手感評分 | docs/ASSET_PIPELINE.md 的 human visual sign-off、PHYSICS_TEST_SPEC.md 真人鍵盤與觸控評測 |
| IN_PROGRESS | B09 V02/V03 → V12、專屬座艙與 60 件零件 | V02/V03 已有實驗底盤。正式資產依賴 B03、B04、B08；每車七視角、掛點、平衡與零件 A/B |
| NOT_STARTED | B10 M02 → M08 | B05、B08；每張原創路網、策略、機關與 20 組 Bot 完賽 |
| IN_PROGRESS | B11 CP/CG/TT/LS/ST/RB | CP 已有可玩流程、Bot、積分與結算。其餘五種依賴 B06、相容場地；計分、勝負、Bot、HUD、結算 |
| IN_PROGRESS | B12 完整 UI、收藏、挑戰、語系 | 已有首頁、選賽、車庫、試車、暫停、設定、結果和本機紀錄。完整介面見 UI01–UI25 |
| IN_PROGRESS | B13 音效與效能 | 已有引擎、輪胎、碰撞與提示音；已有程式合成配樂；待驗收聲畫、動畫、低階實機與資源釋放測試 |
| NOT_STARTED | B14 八人多人 | 完整單人達驗收後，本機權威房間、重連、補位與同步 |
| IN_PROGRESS | B15 平台驗證 | 本機 SDK 事件、存檔與廣告，實際 Preview、手機實機與正式授權待補 |
| NOT_STARTED | B16 完整發行 | 全產品 QA、授權與平台檢核；詳 RELEASE_CHECKLIST.md |
