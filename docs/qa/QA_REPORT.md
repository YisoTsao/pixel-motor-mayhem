# Motorville 開發版 QA

測試範圍是 V01 與 Motorville。開發環境為 macOS、Node 22.22.2、Chrome 158、Playwright 和 Rapier 0.21.0。測試時鐘只用於可重跑的輸入及錄影，自動測試與真人驗收分開記錄。

| 問題或流程 | 命令與檢查依據 |
|---|---|
| 三圈 GP、合法 CP、維修道與排名 | `PMM_FULL_QA=1 npm test`，20 種子、160 台次結果在 reports/pack-20.json。另測逆向 gate、捷徑、重置、同圈重複領件 |
| CC 結算及轉移 | tests/crown.test.ts 透過剛體接觸持冠、轉移、排名；reports/crown-flow.json 保存瀏覽器結算與買漆 |
| CP 動態檢查點 | tests/checkpoints.test.ts 在實際 M01 碰撞場跑 180 秒，逐窗檢查前三名的 5／3／1 分及截止條件；reports/checkpoints.json |
| 物理及長時 | reports/physics/v01-r1/、PHYSICS_TEST_REPORT.md；P19 八車每局 18,000 ticks，共三局 |
| 鏡頭公平 | node tools/replay-check.mjs；固定視角與 20 次切換的同輸入重播，reports/camera-replay.json |
| 玩家操作到持久化 | npm run test:finish；從選賽、鍵盤輸入到結算、購買與 reload。未使用直接指定完賽的測試捷徑 |
| 裝置與渲染 | npm run test:e2e；桌面三鏡頭、暫停、重置、844×390 觸控模擬。數值及設定見 PERFORMANCE_REPORT.md |
| 官方 SDK 本機驗證 | npm run test:platform；reports/platform-local.json 和 PLATFORM_REPORT.md |
| 資產錯誤 | npm run assets:validate；由 atlas 重建外表面網格覆蓋及繞序，比對 GLB 材質，其他部件仍需目視 |
| 發行包 | npm run lint、npm run build、npm run build:platform。兩種輸出都使用相對路徑 |

## 已處理的回歸

- 車身在實際 WebGL 呈灰白。修正 Blender 的 Principled BSDF 顏色，逐材質檢查 GLB。
- 甩尾會旋轉到接近側向停車。透過前軸需求調節將同輸入的最大側滑降至 35.26°。
- 車庫及比賽的功能件曾只改動數值。現在在同一模型的引擎蓋、輪組、車底與車尾更新對應附件。正式 GP 重新以原廠件起跑。
- 餐廳舊址距離路中心 4.26 m。移至外側並加入實體端牆，看台與樹幹沿用渲染座標生成碰撞。
- 無法使用系統 FFmpeg 匯出影片。錄製工具現支援 FFMPEG_BIN，會在擷取前先執行編碼器自檢。

## 尚待驗收

低階手機與 Safari／Firefox、手感簽核、正式平台、真人網路多人、全產品裝置矩陣、長時間音訊／GPU 記憶體、各車型及其餘地圖與模式。CP 場景測試中領先車有連續取得高分的優勢，正式平衡仍待多人次遊玩。
