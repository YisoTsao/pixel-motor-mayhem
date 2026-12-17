# 開發進度

## 2026-12-14

- [x] **Phase 0** Repo audit、基線截圖、功能映射 → `AUDIT.md`、`review/before/`（20 張，0 錯誤）、舊車庫效能基線。
- [x] **Phase 1** 品牌、tokens、共用元件與元件預覽
  - `src/ui/brand.ts`（SVG Logo、BRAND 常數）、`src/ui/driftfizz.css`（tokens UI01、元件、頁面版面、RWD）、`src/ui/dfIcons.ts`（35 個像素圖示）、`uikit.html` + `src/uikit.ts`、`public/favicon.svg`。
  - 字型 Barlow Condensed（OFL）：`src/fonts/`，授權 `public/licenses/barlow-condensed.txt`，製作名單加入連結。
  - 載入畫面與標題改為 Driftfizz；暫停面板、俱樂部會員卡的舊品牌字串改為 Driftfizz Motor Club。
- [x] **Phase 2** Blender／Three.js 車庫
  - `tools/garage_v4/atlas.py`（PIL 圖集）、`tools/garage_v4/build.py`（Blender 5.2.3 實際執行，輸出 GLB、.blend、Cycles 預覽）、`npm run assets:garage-v4`（實測 1 分 11 秒）。
  - `src/garageV4.ts`：材質替換（Lambert／Standard 地板 envMap／Basic 自發光／加法光斑）、燈光、轉盤 pivot。`?legacyGarage` 可切回舊車庫比較。
  - 修正過曝：three r187 的 `scene.environment` 會作用於 Lambert／Basic，改為只給地板 envMap。
- [x] **Phase 3** Home／Garage／Parts／Settings 依 001／002／003／006 重做（`src/main.ts`、`src/settings.tsx`）。
- [x] **Phase 4** Paint／Looks（車庫分頁與零件頁同元件）、Events、Club、Awards、Help、暫停、結算、購買確認（`df-skin`）。HUD 版面未改。
- [x] **Phase 5** RWD：五種尺寸截圖、`mobile-ui-check` 通過；效能量測（桌面）。**手機實機未測。**
- [x] **Phase 6** 驗證：typecheck、lint、`npm test`（96 項：94 通過、2 略過、0 失敗）、`npm run build` 通過；`VISUAL_QA_REPORT.md`。

## 2026-12-14 V4.1 Garage & Shop

- [x] 定位分離：車庫＝管理已擁有車、塗裝、零件（四 tabs，只列已擁有，未擁有以商店連結導流）；商店＝獨立頁 `shop()`，五分類（精選/賽車/性能零件/塗裝/外觀配件），商品網格＋詳細面板＋購買結果對話框。
- [x] 資料：`profile.ts` 新增只購買（buyVehicle/buyPart/unlockPaint）與只裝備（installPart/paintCar）函式；`tests/profile.test.ts` 新增扣款一次、不重複扣款、購買不裝備、不足代幣不變動等斷言。
- [x] 3D：同一場景，`GarageViewer.preset()` 給商店較遠 3/4 相機。
- [x] 導覽瘦身：單層邊框、52px 鍵、金黃選中（僅桌面；手機沿用原規格）。
- [x] RWD：桌面、手機直式（2 欄商品、底部 sheet 詳細）、手機橫式（窄導覽、目錄 54vw）。修正 320px 返回鍵 41px、760×260 車庫操作鍵被擠出畫面、車庫載入時頁面被 `scrollIntoView` 捲動。
- [x] Playwright 實測（1920×1080、1288×659、844×390、390×844 各 17 項全過）：車輛／零件預覽不改存檔；買車扣 80 且不換出賽車；零件扣款一次、購買不安裝、「立即安裝」不再扣款；塗裝扣 30 不自動套用；購買後前往車庫；車庫只列已擁有車＋商店卡；塗裝 tab 已擁有＋連結；零件 tab 列出已購零件；代幣不足時購買鍵停用；試駕正常；無頁面錯誤。另以快速比賽確認正式比賽正常。
- [x] `tools/mobile-ui-check.mjs` 改新流程（車庫零件 tab、商店、商品詳細）：15 種尺寸 0 問題。
- [x] 截圖：改版前 `references/redesign-v4/review/fix2/`，改版後 `references/redesign-v4/review/v41/`（含 flow-* 購買流程）。
- 未做：商店專屬展示架或販售區 3D 物件（以相機預設區分，未新增模型）；手機實機未測。

## 指令

```
npm run assets:garage-v4          # 重建圖集、GLB、.blend、預覽
npm run capture:v4                # TAG／PAGES／SIZES 環境變數
npm run capture:v4-race           # HUD 與暫停
npm run build && npm run perf:v4  # 車庫效能（V4 vs legacy）
npm run build && node tools/mobile-ui-check.mjs
```

## 阻礙與未完成

- 手機實機（iOS Safari、Android Chrome）、CrazyGames iframe 未測。
- 購買確認對話框未截圖（需有足夠代幣的存檔）。
- `tools/finish-race.mjs`、`club-ui-capture.mjs`、`ui-v2-capture.mjs`、`text-wrap-check.mjs`、`compact-metrics.mjs` 仍使用舊選擇器，尚未改版。
- 3D 場景光暈、霓虹與物件密度低於母版（見 `ART_REFERENCE_ANALYSIS.md`）。
- 舊 CSS 檔（`clubUI.css`、`americanUI.css` 等）仍載入：HUD、提示與部分舊元件仍依賴，未刪除。

## 下一步

1. 實機驗收與手感確認。
2. 改版其餘舊截圖工具的選擇器。
3. 車庫加 bloom 或燈暈精靈、把霓虹與街機移入首頁構圖。

## 2026-12-16 V4.2 Mobile Responsive & UX Polish

- [x] 統一 Game Shell：`src/ui/gameShell.css` 取代 `src/ui/phoneLayout.css`（已刪除），並清掉 driftfizz／phoneTidy／deviceLayout 中被取代的手機規則。
- [x] 直式所有主要頁面固定底部導覽；橫式圖示導覽。
- [x] 零件類型底部抽屜、只列變動性能、統一購買列、商店各分類卡片尺寸。
- [x] 三組相機設定與整圈外接框取景；預覽縮放；自動旋轉圖示鍵。
- [x] 修正 `storePurchase` 在車庫與商店頁儲存失敗時找不到錯誤訊息容器而中斷。
- [x] 驗收工具 `npm run test:mobile-v42`、截圖工具 `npm run capture:mobile-v42`、單元測試 `tests/garageCamera.test.ts`。
- [ ] 真實 iPhone Safari、Android Chrome、CrazyGames 正式站：未驗證。
- [ ] 使用者提到的四張手機問題截圖未隨訊息送達；改用自行重現的改版前截圖（`review/mobile-v42/before/`）對照。

## 2026-12-17 V4.3 跨瀏覽器視口

- [x] 根因報告 `VIEWPORT_ROOT_CAUSE_V43.md`；ViewportManager、除錯面板、iPhone Chrome 右側避讓。
- [x] 電腦版車庫／商店：取消縮放，點選車輛或商品時鏡頭固定。
- [x] `npm run test:viewport`（Chrome、WebKit 各 125 個狀態）。
- [ ] iPhone Chrome 下方灰帶：在網頁範圍之外，未解決。
- [ ] iPhone Chrome／Safari、Android 真機。
