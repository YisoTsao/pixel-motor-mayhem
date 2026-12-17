# Visual QA 報告（2026-12-14）

環境：macOS、系統 Chrome（Playwright，`tools/browser.mjs`）、Vite dev server（頁面截圖）或 `vite preview`（版面檢查、效能）。觸控情境以 `hasTouch/isMobile` 模擬，**非實機**。

## 頁面 × 母版

截圖皆在 `references/redesign-v4/review/final/`，檔名 `<page>-<w>x<h>.png`；並排比較 `compare-<母版>-<page>.png`。before 為 `review/before/`。

| 頁面 | viewport | 母版 | before → after | 結果 | 差異及修正 |
|---|---|---|---|---|---|
| Home | 1920×1080、1440×900、1280×720、390×844、844×390 | 001 | `before/home-*` → `final/home-*` | PASS（版面）／差距記錄 | 構圖、Logo、CTA、導覽、目前車輛卡、磚、chip 對齊母版。修正：車輛過近（相機距離 7.1→7.9）、地板過白（地板色倍率）、燈光加暖。剩餘：3D 光暈較母版弱 |
| Garage | 同上 | 002 | `before/garage-*` → `final/garage-*` | PASS／差距記錄 | 修正：舊版 `.garage` 類別造成視角按鈕拉成直條（移除舊類別）、鎖定縮圖過暗、縮圖相機距離。剩餘：無字母評等（刻意不做） |
| Paint | 同上 | 002（塗裝分頁） | → `final/paint-*` | PASS | 塗裝色票與購買流程為原邏輯 |
| Parts | 同上 | 003 | `before/parts-*` → `final/parts-*` | PASS／差距記錄 | 修正：`.df-prow span` 誤中價格與徽章造成文字灰暗、直式購買區半寬壓住比較表、直式主面板被 `max-height` 截斷。剩餘：未選預覽時購買區較空 |
| Looks | 同上 | 003 | → `final/looks-*` | PASS | 與 Parts 同元件 |
| Settings | 同上 | 006 | → `final/settings-*` | PASS／差距記錄 | 重寫為 V4；修正第一組標題被捲動容器裁切。剩餘：母版的音量滑桿不做（無此設定） |
| Events | 同上 | 011（元件） | `before/events-*` → `final/events-*` | PASS | 修正：SVG 以文字插入（`append` 字串）、`.course-facts dl` 舊規則覆蓋（改名 `df-course-*`）、路線圖樣式 |
| Club／Awards／Help | 同上 | 011 | → `final/club-*`、`final/help-*` | PASS | 改為 V4 外殼；舊品牌「MOTORVILLE MOTOR CLUB」改為 Driftfizz Motor Club |
| 比賽 HUD | 1920×1080、390×844、844×390 | — | → `final/race-hud-*` | PASS | HUD 未改版面，搖桿／踏板仍在 |
| 暫停 | 同上 | 011 | → `final/race-pause-*` | PASS | V4 外框與按鈕；品牌字串更新 |
| 結算 | 1024×576 | 011 | → `final/race-results-1024x576.png` | PASS | 修正：米色區塊內文字繼承淺色而看不清 |
| 購買確認 | — | 011 | 未截圖 | NOT CAPTURED | 已套 `df-skin`，需要足夠代幣的存檔才能觸發，本輪未截圖 |
| UI 元件 | 1560 寬 | 011 | → `final/uikit-1560.png` | PASS | `uikit.html` |

## 自動檢查

| 指令 | 結果 |
|---|---|
| `TAG=final PAGES=… SIZES=… node tools/v4-capture.mjs` | 45 張，0 頁面錯誤，0 張橫向溢出（`final/report.json`） |
| `TAG=final SIZES=1920x1080,390x844,844x390 node tools/v4-race-capture.mjs` | 6 張，0 錯誤 |
| `SIZES=390x844,844x390,1280x720,1440x900,1920x1080 node tools/mobile-ui-check.mjs`（已改 V4 選擇器） | 第一次：觸控下「更多」40px 高 ×8 → 修正為 ≥44px；第二次全部 ok、旋轉保留賽道、橫式提示與煞車放開：PASS |
| `node tools/finish-race.mjs`（以 V4 CTA 選擇器的暫時副本） | 跑完一場、取得結算截圖；工具後段找舊版「Garage」文字逾時（工具未完全改版） |

比賽頁曾出現一次 404 console 錯誤，以 `page.on('response')` 重跑兩次無法重現。

## 效能（`node tools/v4-perf.mjs`，vite preview，1920×1080 首頁，本機 Chrome，5 秒樣本）

| 車庫 | FPS | draw calls／幀 | 三角形／幀 |
|---|---:|---:|---:|
| V4（Blender GLB） | 60.0 | 31 | 81,762 |
| 舊版（`?legacyGarage`） | 60.2 | 39 | 261,128 |

GLB 1,312,924 bytes，18,528 三角形，單一 512² 圖集。**手機實機 FPS 未測。**

## V4.2 手機驗收（2026-12-16）

環境：macOS、系統 Chrome 與 Playwright WebKit 2370（Safari 同源引擎，**不是** iOS Safari），`vite preview` 的正式 build，觸控為模擬。截圖在 `references/redesign-v4/review/mobile-v42/`（`before/`、`after/`、`desktop/`、`extra/`；該資料夾被 `.gitignore` 排除，只存在本機）。結果 JSON：`reports/mobile-v42.json`、`reports/mobile-v42-webkit.json`（同樣不進版控）。

| 項目 | 結果 |
|---|---|
| 版面：15 種尺寸 × 14 個以上頁面狀態，含橫式高 300、280 | PASS（Chrome 繁中、英文；WebKit 繁中） |
| 選單尺寸 小／大 | PASS（Chrome 繁中） |
| 檢查內容：導覽四鍵可見、按鍵未被遮住且 ≥44px、車輛區無遮擋、單一垂直捲動、最後一項可到達、數字與文字未截斷 | PASS |
| 觸控：清單滑動、拖曳轉車、滑桿、類型列、導覽（390×844、844×390） | PASS |
| 旋轉螢幕：零件預覽、選中商品、canvas 保留 | PASS |
| 預覽不寫存檔；安裝已擁有零件不扣代幣；購買只扣一次 | PASS |
| 工具列高度變化 844→745→664→745，導覽貼齊底部 | PASS（改視窗高度模擬） |
| Safe area 直式與橫式 | PASS（Chrome 模擬值） |
| iframe 390×640、390×520、800×450、667×340、1000×620 | PASS（本機頁面嵌入） |
| CrazyGames build 與 SDK（桌面、手機、SDK 被擋） | PASS（`tools/platform-check.mjs`，本機） |
| 桌面 1024×768、1440×900 與改版前並排 | 人工比對，未見差異；1920×1080 只跑自動檢查與截圖 |
| 真實 iPhone Safari、Android、CrazyGames 正式站 iframe | **未驗證** |
| 手機 FPS 與記憶體 | **未量測** |

測試註記：Playwright `setViewportSize` 不會更新螢幕方向，Chrome 會因此漏掉靠近邊緣的滑動；驗收腳本改用 CDP 的完整裝置旋轉參數。

## V4.3 視口驗收（2026-12-17）

截圖在 `references/redesign-v4/review/viewport-v43/`（`user/` 為使用者真機截圖，`chrome/`、`webkit/` 為自動截圖；不進版控）。

| 項目 | 結果 |
|---|---|
| 14 種尺寸 × 8 個選單頁、比賽 HUD、iframe 3 種尺寸 | PASS（本機 Chrome、Playwright WebKit 27.2，各 125 個狀態） |
| 填滿、無溢出、頂列按鍵完整、buffer 與 camera 比例、canvas 不重建 | PASS |
| 尺寸未變時收到旋轉／返回事件不重設 | PASS（模擬事件） |
| iPhone Chrome 錯誤尺寸 750×260：代幣與設定鍵在可見範圍 | PASS（模擬，不是真機） |
| 電腦版商店／車庫預覽區在換商品、換車時不變；滾輪與按鍵不縮放 | PASS |
| 既有 `test:mobile-v42`、`test:mobile-ui`、觸控操作、CrazyGames build | PASS |
| iPhone Chrome／Safari、Android Chrome 真機、桌面 Safari 本體、CrazyGames 正式站 | **未驗證** |
| 結算頁的多尺寸檢查、真實全螢幕進出、瀏覽器工具列收合 | **未驗證** |
