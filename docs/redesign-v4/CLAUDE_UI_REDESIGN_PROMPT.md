# DRIFTFIZZ — COMPLETE ART & UI REDESIGN V4.0
你是 Game Art Director、UI/UX Designer、Technical Artist、Blender Python、Three.js、前端與 QA 工程師。直接在現有 repo 實作，不另起 demo。完整讀取本目錄所有規格和六張 reference/redesign-v4/master/ 圖片；逐圖分析，不可只讀檔名。優先順序：001 品牌/亮度，011 元件，012 場景，002/003/006 各頁構圖。現有程式碼決定真實功能、價格、數值及資料；不新增示意鑽石、星級、等級或付費。衝突以此 V4 規格為準。
## 保護既有遊戲
先檢查 git status、框架、路由、UI、renderer、材質、車輛、物理、甩尾、氮氣、VFX、音訊、AI、賽道、改裝、SDK、存檔、i18n。保留使用者未提交修改；不重寫引擎、不更改車輛/賽道 ID、存檔 key 或經濟。更新公開品牌但不盲目替換內部識別。
## 執行階段
1. Phase 0：盤點頁面、功能、元件與實際檔案；逐圖更新 ART_REFERENCE_ANALYSIS；建立 AUDIT.md；收集 baseline 截圖與可測效能。
2. Phase 1：依 BRAND_IDENTITY、DESIGN_TOKENS、UI_COMPONENT_LIST 建立集中品牌與共用 Arcade Design System；CSS/SVG/9-slice；獨立文字、真實資料、可操作狀態；元件預覽頁供驗收。
3. Phase 2：依 GARAGE_ENVIRONMENT_SPEC 製作明亮車庫。先重用既有資產，缺件用 Blender Python 實際生成 .blend/GLB/預覽/manifest，Three.js 組裝並調整相機、材質與光影。禁止完整母版背景、粗糙方塊冒充資產、只提高 exposure。Blender 不直接理解圖片，先轉成幾何與 placement 規格。無 Blender 權限則記錄並繼續可執行工作。
4. Phase 3：依 UI_LAYOUT_SPEC 完成首頁、車庫、改裝、設定。實際截圖對照各母版，先通過明亮車庫與共用元件 gate 再擴展。保留相機操作、試駕、真實資料及預覽取消。
5. Phase 4：延伸至塗裝、外觀、賽事、俱樂部、商店、HUD、完賽、彈窗及所有既有頁面。無獨立母版者使用 011 延伸，不擅自加遊戲機制。
6. Phase 5：依 RESPONSIVE_UI_SPEC 完成桌面及手機直橫式；優化資產載入、renderer 重用、LOD、材質共用、資源 dispose；測試廣告/暫停/失焦音訊和觸控。
7. Phase 6：依 VISUAL_QA_CHECKLIST 執行 build/lint/typecheck/既有測試、Playwright、真機（可取得時），保存 review 截圖及 VISUAL_QA_REPORT。未測項列明，不虛構結果。
## 交付條件
維護 PROGRESS.md；每階段實際執行、截圖、比對、修正。可自主完成所有階段，不必逐頁詢問；遇到阻礙記錄原因、已試方法、替代方案。交付實際程式碼、模型、材質、manifest、測試證據。不得以靜態圖片、placeholder、空控制、假數據、未執行腳本冒充完成。初始效能目標桌面60/手機30 FPS，依實測調整。現在開始 Phase 0。
