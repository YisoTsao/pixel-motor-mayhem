# Phase 0 Repo Audit（2026-12-14）

## 技術棧與 UI 架構

- Vite + TypeScript + Three.js r187 + Rapier（物理，固定步進）+ React（僅設定頁 `src/settings.tsx`）。
- UI 為 DOM，在 `src/main.ts` 的 `boot()` 閉包內組裝；`button()` 包裝處理 iOS 第二指點擊。車庫 3D 為獨立 `garageScene`，經 `PixelPost`（AO、描邊、漫畫色階）輸出；`GarageViewer` 以 region rect + `setViewOffset` 將車輛框在面板外的空間。
- 舊版 UI 樣式分散於 `style.css`、`clubUI.css`、`americanUI.css`、`mobileUI.css`、`density.css`、`simpleUI.css`（多為未分 scope 的類別名稱，例如 `.course-facts dl`、`.club-viewer > b`）。V4 新元件一律以 `df-` 前綴並在 `.df-shell` 內作用，避免互相污染。

## 功能映射（必須保留）

| 功能 | 位置 | V4 處理 |
|---|---|---|
| 車輛模型與 ID（V01…） | `src/showroom.ts`、`vehicles` | 不變；縮圖改由同一模型即時渲染 |
| 賽道 ID（motorville、pinewood…） | `src/track.ts` | 不變；賽事頁沿用 `coursePreview`、`courseImage` |
| 物理、甩尾、氮氣、AI | `src/car*.ts`、Rapier | 未修改（`npm test` 物理報告數值與基準相同） |
| 升級、塗裝、外觀 | `profile`、`kitFor`、`finishes` | 沿用原函式；V4 只改呈現 |
| 代幣與購買紀錄 | `profile.tokens`、`confirmPurchase` | 沿用；對話框改 V4 外觀 |
| 存檔 | `pmm.*`、`motorville.profile.1` | 未改鍵名 |
| 手機搖桿／觸控 | `touch` 控制 | 未改；HUD 截圖確認仍在 |
| 音樂／音效、CrazyGames SDK | `platform` | 未改 |

## 母版元素不轉成新機制（依規格）

鑽石貨幣、車輛等級（Lv.2）、星級評等、示意價格、「Club Lv.5 解鎖」、未接線的音量滑桿、「一般」分類：**均未實作**。畫面只顯示真實資料（代幣、真實價格、真實解鎖狀態）。

## 基線

- 截圖：`references/redesign-v4/review/before/{home,garage,parts,events}-{1920x1080,1440x900,1280x720,390x844,844x390}.png`（0 頁面錯誤）。
- 舊車庫效能（`node tools/v4-perf.mjs`，`?legacyGarage`，1920×1080 首頁，本機 Chrome）：60.2 FPS、每幀 39 draw calls、261,128 三角形。
