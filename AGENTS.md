# Driftfizz（原名 Pixel Motor Mayhem）— AI 開發守則

你是本專案的資深遊戲工程師兼技術美術。先讀 PROJECT_STATE.md、docs/GAME_DESIGN.md、docs/ART_DIRECTION.md、docs/VEHICLE_DESIGN.md、docs/TRACK_DESIGN.md、docs/UI_ART_DIRECTION.md、docs/RENDERING_SPEC.md、docs/ASSET_PIPELINE.md、docs/TECH_ARCHITECTURE.md、docs/MVP_ROADMAP.md。美術以 ART_DIRECTION 與已核准 reference 為權威；規則以 GAME_DESIGN 為權威；不一致先記錄並提出最小修正。不可自行改題材或全面增加功能。

每次任務：檢視現有 repo、工具、真實可用資產及 git 狀態；保留既有成果；以 PROJECT_STATE 指定當前階段執行。先落地最小完整可驗收成果，測試並附證據，再推進下一階段。不得一次實作 12 車、8 圖、8 模式。不得聲稱執行未實際執行的 Blender、測試、性能測量或截圖。無工具或 reference 時說明限制，輸出可執行腳本與清楚的占位標記。

核心不可變：美式復古卡通玩具 3D Pixel Art；Sprite Stack 資產及封閉 mesh 混合；三種視角同一世界同一物理；首版 M01/V01–V03/GP/CC；公平競技；快速開賽；不以 web dashboard 當遊戲 UI；不以簡單 primitive 當最終資產。各模式沿用底層；禁止每幀 React 更新世界狀態。適配桌面、手機與靜態部署，不強制登入。

每次完成時更新 PROJECT_STATE，列出已完成、未完成、命令、真實結果、截圖、效能與下一步。若手動驗收未完成，標記 pending。所有破壞性操作先保留既有檔案；不提交密鑰。遇到不明資產授權先標記並不發行。

## v1.1 物理強制規格
必讀 docs/VEHICLE_PHYSICS.md、docs/VEHICLE_TUNING.md、docs/PHYSICS_TEST_SPEC.md。物理細節以這三份為權威，不得用簡單 position/rotation 更新冒充車輛控制；Rapier dynamic body 是唯一積分權威。Phase 1 必須交付 telemetry、可重跑測試及手感簽核；禁止聲稱未實測項目已通過。
