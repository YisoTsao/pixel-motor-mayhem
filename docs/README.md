# 文件索引

本目錄收納 Driftfizz（原名 Pixel Motor Mayhem）的所有規格、計畫、驗收報告與提示詞。根目錄只保留會被工具或協作規則直接讀取的檔案：

| 根目錄檔案 | 用途 |
|---|---|
| [README.md](../README.md) | 啟動、操作、測試與建置指令，入口文件 |
| [AGENTS.md](../AGENTS.md) | AI 開發守則（共用工程與美術規則） |
| [CLAUDE.md](../CLAUDE.md) | Claude Code 專案指令，指向 AGENTS 與 PROJECT_STATE |
| [PROJECT_STATE.md](../PROJECT_STATE.md) | **目前開發狀態**：已完成、實測結果、未驗收項目與下一步。每次任務結束要更新 |

> 根目錄的 AGENTS.md、CLAUDE.md、PROJECT_STATE.md 必須留在原位，因為 CLAUDE.md 與 AGENTS.md 以根目錄路徑連結它們。

專案總覽（技術、資料夾與資料結構、目前功能、未完成功能）請見 [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md)。

## 1. 產品規格（docs/ 根目錄，01–12 編號）

這組是完整產品的權威規格，編號對應原始規格彙編的章節。

| 檔案 | 內容 | 何時閱讀 |
|---|---|---|
| [GAME_DESIGN.md](GAME_DESIGN.md) | 01 遊戲設計：產品定義、遊戲循環、駕駛與能量、改裝公平性、八種模式、經濟與 Bot | 改任何玩法規則前 |
| [ART_DIRECTION.md](ART_DIRECTION.md) | 02 美術總監手冊：Art Bible、色盤、像素尺度、光照、驗收板 | 美術決策的最高優先依據 |
| [VEHICLE_DESIGN.md](VEHICLE_DESIGN.md) | 03 十二車造型、性能初調、模組化零件、資產交付標準 | 製作或調整車輛時 |
| [TRACK_DESIGN.md](TRACK_DESIGN.md) | 04 八張地圖規格，M01 Motorville 的空間規劃與預算 | 製作或修改賽道時 |
| [UI_ART_DIRECTION.md](UI_ART_DIRECTION.md) | 05 Menu、HUD 與 UX 規格、各畫面 wireframe | 製作介面時 |
| [RENDERING_SPEC.md](RENDERING_SPEC.md) | 06 Hybrid Sprite Stack 渲染、三視角與效能預算 | 渲染管線與鏡頭相關工作 |
| [ASSET_PIPELINE.md](ASSET_PIPELINE.md) | 07 資產生產流程、清單、命名與生成提示詞 | 產生或交付資產時 |
| [TECH_ARCHITECTURE.md](TECH_ARCHITECTURE.md) | 08 技術選型、模組邊界、CrazyGames 規格、測試與遙測 | 架構與平台工作 |
| [MVP_ROADMAP.md](MVP_ROADMAP.md) | 09 階段開發、各階段驗收與 DoD | 判斷某階段能否結案 |
| [VEHICLE_PHYSICS.md](VEHICLE_PHYSICS.md) | 10 車輛物理與駕駛控制 v1.1（物理權威之一） | 改物理前必讀 |
| [VEHICLE_TUNING.md](VEHICLE_TUNING.md) | 11 十二車物理參數與調校流程（物理權威之一） | 調整手感或車型參數時 |
| [PHYSICS_TEST_SPEC.md](PHYSICS_TEST_SPEC.md) | 12 物理測試場、自動化矩陣與人工駕駛驗收（物理權威之一） | 寫物理測試或做手感簽核時 |

## 2. 計畫與追蹤（docs/planning/）

| 檔案 | 內容 | 與其他文件的關係 |
|---|---|---|
| [MASTER_PLAN.md](planning/MASTER_PLAN.md) | 全產品交付順序（階段 0–12）與每階段要交的證據 | 與 `MVP_ROADMAP.md` 的階段劃分相近，本檔側重全範圍排程 |
| [TASK_BACKLOG.md](planning/TASK_BACKLOG.md) | 任務狀態表（VERIFIED / IMPLEMENTED / IN_PROGRESS / BLOCKED / NOT_STARTED） | **任務狀態的權威來源**。目前 B11 仍寫 CP 未開始，與程式現況不符，待更新 |
| [CRAZYGAMES_LAUNCH_AND_CONTENT_PLAN.md](planning/CRAZYGAMES_LAUNCH_AND_CONTENT_PLAN.md) | CrazyGames 上架缺口（P0–P2）、送審順序、內容擴展與更新規劃（2026-12-17） | 上架與後續內容排程的依據；提案經使用者決定後再寫入 DECISION_LOG |
| [AUDIO_MAP.md](AUDIO_MAP.md) | 每個音樂與音效的來源、觸發時機與程式位置（2026-12-17） | 新增或調整音效時先查此表並同步更新 |
| [DECISION_LOG.md](planning/DECISION_LOG.md) | 關鍵技術決策（座標系、輸入映射、V01 體素化方法） | 記錄「為何這樣做」，新決策應追加於此 |

## 3. 驗收與報告（docs/qa/）

這些是某一時點的實測結果。數字以 `reports/` 內的原始 JSON 為準，報告只做摘要。

| 檔案 | 內容 |
|---|---|
| [QA_REPORT.md](qa/QA_REPORT.md) | 測試範圍、各流程對應的命令、已修復的回歸與尚待驗收項目 |
| [PHYSICS_TEST_REPORT.md](qa/PHYSICS_TEST_REPORT.md) | V01 的 P01–P20 物理測試實測範圍與 pending 項目 |
| [PERFORMANCE_REPORT.md](qa/PERFORMANCE_REPORT.md) | 效能取樣（Apple M1 Pro／Chrome 無頭）與未達成的幀時間目標 |
| [PLATFORM_REPORT.md](qa/PLATFORM_REPORT.md) | CrazyGames SDK 本機模式驗證與尚未進行的 Preview、廣告、上架 |
| [ART_REVIEW.md](qa/ART_REVIEW.md) | V01 與 Motorville 的美術審查紀錄，狀態 candidate，真人簽核 pending |
| [FINAL_DELIVERY_REPORT.md](qa/FINAL_DELIVERY_REPORT.md) | 開發候選版的交付摘要與開發者自評（44/100） |
| [RELEASE_CHECKLIST.md](qa/RELEASE_CHECKLIST.md) | 正式發行的核對清單，目前大部分未勾選 |

## 4. 提示詞（docs/prompts/）

| 檔案 | 內容 |
|---|---|
| [START_PROMPT.md](prompts/START_PROMPT.md) | 給 Claude Code／Codex 的第一個提示詞（Phase 0 與 Phase 1 的指令） |
| [MASTER_PROMPT.md](prompts/MASTER_PROMPT.md) | 完整版自主開發提示詞，定義全範圍目標（12 車、8 圖、8 模式）與 Phase 0–12 |

## 5. 歸檔（docs/archive/）

| 檔案 | 內容 | 說明 |
|---|---|---|
| [COMPLETE_SPEC.md](archive/COMPLETE_SPEC.md) | 原始規格彙編，把 docs/ 的 01–12 文件、AGENTS、CLAUDE、PROJECT_STATE、START_PROMPT 串成一份 | **內容與上述個別檔案重複**，只作歷史存檔。日常查閱請用個別檔案，確認無需要後可刪除 |

## 6. 其他位置的文件

| 路徑 | 內容 |
|---|---|
| [references/concept/V01.md](../references/concept/V01.md) | V01 Cherry Bomb 概念圖的生成提示詞與狀態說明（概念圖尚未核准） |
| [ASSET_MANIFEST.json](../ASSET_MANIFEST.json) | 資產來源、授權狀態與 `visualSignOff` 欄位（機器可讀） |
| [reports/](../reports/) | 測試與效能的原始 JSON／log 輸出 |
| [screenshots/](../screenshots/) | 實際遊戲與資產檢視器的截圖 |

## 重複與待整理項目

- `COMPLETE_SPEC.md` 與 `docs/` 個別檔案內容重複，已歸檔。
- `MASTER_PLAN.md` 與 `docs/MVP_ROADMAP.md` 都是階段計畫，前者偏全範圍排程，後者偏各階段 gate。兩者目前並存。
- `PROJECT_STATE.md` 的「未驗收」與 `TASK_BACKLOG.md` 有重疊。兩者需保持一致，以 TASK_BACKLOG 作為任務狀態來源。
- `TASK_BACKLOG.md` 的 B11 與程式現況不一致：`src/checkpoints.ts` 已實作 CP 模式，但該表仍標為未開始。
