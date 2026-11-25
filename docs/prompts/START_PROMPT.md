# 給 Claude Code / Codex 的第一個 Prompt

請將文件包解壓縮至 repo 根目錄（如果 repo 已存在，保留原有程式及檔案），再貼以下指令。若附上實際美術 reference，放入 `references/concept/` 並指定其核准狀態；沒有則標記 candidate，不能自行當作核准。

---

你現在是《Pixel Motor Mayhem》的遊戲技術總監與技術美術。請先閱讀 AGENTS.md、CLAUDE.md、PROJECT_STATE.md 和 docs 下所有規格，特別是 ART_DIRECTION、VEHICLE_DESIGN、TRACK_DESIGN、UI_ART_DIRECTION、RENDERING_SPEC、ASSET_PIPELINE。檢查現有 repo、工具、Blender 是否可執行及所有 reference。不要任意更換框架或美術風格。

本次只執行 Phase 0：Art & Render Spike。不要生成所有車輛、地圖、模式及完整 UI。目標是建立可重現的美術生產流程與三視角畫面基準，而不是製作一個陽春方塊賽車頁面。

1. 建立最小 Vite + TypeScript + Three.js + React 專案（如已有適合基礎，沿用）；建立低解析度 pixel render target、UI 高解析度獨立層、資產 loader 與基準配色。
2. 依 V01 Cherry Bomb 的美術規格，建立或使用已核准 Blender canonical model。輪拱、輪胎、車窗、格柵、車燈、條紋、排氣與比例都需有實際幾何/像素細節。先產生一個有品質的候選模型及五視圖，不用立刻做其他車。
3. 編寫可重跑的 Blender 切片與 occupancy exporter、封閉表面 voxel/pixel mesh 輸出及 validator；保留輪胎/內裝可動 mesh。比較純切片和封閉 mesh。JSON schema 及掛點需符合規格，驗證前後方向、接地、無破洞。
4. 建立 Motorville 的單一精緻樣板：一個起跑直道、首彎、復古湖綠加油站與巨型汽水瓶塔、路緣、木欄、樹及最少裝飾。不要生成整個地圖。以同一場景建立高角追車、低角追車、第一人稱 cockpit，按 C 切換。若 Phase 0 尚無物理，允許測試車架沿預定軌跡或固定展示，明確標記不是可玩競速；不得用不同場景假裝三視角。
5. 實作最小 UI 樣板（Logo / Play 樣式及 HUD），不做所有選單。輸出固定參數的截圖：V01 五視圖/切片爆炸圖/低角與高角比較、M01 三視角、Home/HUD 樣板。只有實際工具支援時才執行截圖，否則提供命令及待辦。列出渲染 draw calls、三角形數與實測 FPS（若有實機測試，附設備／條件）。
6. 執行實際可用的 build、typecheck、validator 及測試；修復 blocker。不得虛構測試、效能或已通過的美術。將真正完成的檔案、命令、截圖、驗收結果、問題與下一階段寫回 PROJECT_STATE.md。

完成後給出：可執行方式、實際修改清單、三視角結果、資產比較、仍需人工確認的美術項目，以及是否達到 Phase 0 gate。不要在美術基準未核准時自行大量量產資產。若 Phase 0 可驗收完成，下一輪才執行 Phase 1 駕駛原型。

---

# 第二次 Prompt（Phase 0 審核後才下）

閱讀 PROJECT_STATE 與最新已核准的 reference，保留 Phase 0 美術與資產格式。執行 Phase 1 Driving Playground：自製 Arcade Vehicle Controller + Rapier 代理、WASD/方向鍵、甩尾、氮氣、坡道、碰撞、重置、手機控制、三視角不中斷切換與最小音效。使用一台 V01、一個既有精緻測試場，不生成其他車、地圖或模式。依 MVP_ROADMAP gate 進行單元與瀏覽器測試，附實際可玩證據，更新 PROJECT_STATE。畫面偏差或手感不佳先修正，不要新增大量功能掩蓋問題。

Phase 1 補充強制要求：先讀三份新增物理文件，依指定公式實作四輪 raycast + dynamic Rapier controller、資料化 tuning、固定步進及測試；輸出 P01–P17 適用項目及單車耐久測試、觸控測試、telemetry 和人工審核清單。不得先做更多車或地圖以掩蓋手感問題。
