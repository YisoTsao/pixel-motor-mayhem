# 響應式與操作規格
| 模式 | 驗收 viewport CSS px | 版面 |
|---|---|---|
| Desktop | 1920×1080、1440×900、1280×720 | 左操作、右車、面板內捲動 |
| Portrait | 390×844、320×568 | 車上方、底部操作或 bottom sheet；設定全寬 |
| Landscape | 844×390、667×375 | 緊湊雙欄，底部操作不遮車 |
依 orientation 和可用尺寸判斷，不以 UA 硬切；可用 768/1024 作初始 breakpoint。CSS dvh 與 safe-area-inset，保留 fallback。觸控至少 44×44，競速按鍵 56–72；鍵盤焦點、aria-label、reduced motion。畫面旋轉須保留設定、預覽、選車及比賽狀態。Pointer Events 處理 pointercancel、失焦與多指；避免 stuck throttle。3D render scale 與 DOM UI 分離。手機直式可簡化背景，不能刪功能；不要把桌面整頁縮小。實機 Safari/Android 驗證，模擬 viewport 不等於真機測試。

## V4.2 手機版（2026-12-16，與前文衝突時以本節為準）

實作：`src/ui/gameShell.css`（最後載入）、`src/ui/bottomSheet.ts`、`src/garageViewer.ts` 的 `phonePresets`。

| 模式 | 條件 | 骨架 |
|---|---|---|
| 直式 Portrait | `orientation: portrait` 且寬 ≤1199 | 頂列 → 車輛預覽 → 分類 → 捲動清單 → 操作列 → 底部導覽 |
| 手機橫式 Landscape Compact | `orientation: landscape` 且高 ≤500 | 頂列；左 54px 圖示導覽、中間分類＋捲動清單、右側整台車＋操作列 |
| 桌面 Desktop | 其餘 | 沿用 `deviceLayout.css`，外觀不變 |

高度規則
- `#ui` 高度為 `100dvh`，外框自己不捲動；瀏覽器工具列與 iframe 的高度變化由 CSS 吸收，不讀初始 `window.innerHeight`。
- 每頁只有一個垂直捲動區（`min-height: 0`）。頂列、分類、操作列、導覽各佔一列，不用 fixed／sticky，所以不會蓋住清單最後一項。
- 預覽高度用 `svh`：直式一般為 `clamp(132px, 24svh, 210px)`，可縮小（88px）或放大（上限 42svh，且一定留下選擇列、一列清單與操作列）。高度 <560 的直式框縮到 84–110px。
- safe area 由 `--df-sa-*` 處理；觸控鍵至少 44×44。

相機
- Desktop 公式不變。Portrait 為距離 10.5、俯角 0.17；Landscape Compact 為距離 10.5、俯角 0.24。
- `frameFocal()` 用車輛旋轉一圈的外接圓柱算焦距，所以轉到任何角度都完整入鏡。每幀讀預覽區大小，旋轉螢幕不重建 renderer。

觸控
- 清單 `pan-y`；車輛區左右拖曳轉車，不帶動清單。不在整個外框停用觸控捲動。

## V4.3 視口管理與電腦版鏡頭（2026-12-17）

- 尺寸只由 `src/viewport.ts` 的 `ViewportManager` 量測。來源為 `#ui` 與 `#world` 的實際框；事件以 requestAnimationFrame 合併，旋轉與返回頁面後最多補量 4 次，尺寸沒變就不重設 renderer。
- `layoutMode`（`<html data-layout>`）：landscape-compact（高 ≤350）、landscape（≤500）、portrait（寬 <600）、tablet、desktop；另有 `embedded`。CSS 版面仍由既有 media query 決定，iframe 內即為 iframe 尺寸。
- 除錯面板：`?debugViewport=1`，預設不載入。
- 電腦版車庫與商店：只能旋轉與小幅俯仰，沒有縮放（滾輪、雙指、＋／－ 皆移除）。鏡頭距離與瞄準高度由頁面決定，換車、換零件、換商品都不移動鏡頭。
- 商店預覽區固定，不再隨商品卡高度改變；下方預留最高的商品卡。
