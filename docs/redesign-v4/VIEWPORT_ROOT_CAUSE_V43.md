# V4.3 Viewport 根因報告（2026-12-17）

## 結論
iPhone Chrome 橫式的灰色空白與右側裁切，是 **Chrome 給網頁的版面區（web view）本身尺寸錯誤**，不是遊戲 CSS、Canvas 或 UI scale 算錯。遊戲把 Chrome 回報的區域完整填滿了。

證據強度：截圖量測與 Chromium 原始碼吻合，屬高可信推論；尚未在真機以除錯面板確認。

## 證據：截圖量測（844×390 CSS px，比例 2.7986）

| 項目 | 量測 | 對應 |
|---|---|---|
| 遊戲左緣 | 47 px | 瀏海 safe area |
| 遊戲版面寬 | 約 750 px | 844 − 47 − 47 |
| 遊戲版面高 | 約 260 px | 390 − 62（上方工具列）− 68 |
| 下方灰色空白 | 68 px | Chromium `kAppBarHeight = 68` |
| 右側欄寬 | 68 px | 同一條 App Bar，橫式移到側邊 |
| 右側被蓋住 | 約 21 px | 68 − 47 |

## 證據：Chromium 原始碼（main，2026-12-17 讀取）
- `ios/chrome/browser/app_bar/ui/app_bar_constants.mm`：App Bar 直式、橫式厚度都是 68。
- `app_bar_container_view_controller.mm`：位置為 bottom 時回報下方 inset，為 left／right 時回報側邊 68。
- `browser_view_controller.mm`：旋轉時重算 inset，但 `didChangeAppBarPosition` 只更新工具列位置，不重算網頁 inset。若重算早於位置更新，網頁會保留直式的「下方 68、側邊 0」。這個先後順序是推論。
- `crw_web_view_content_view.mm`：web view 的 frame 直接以 inset 縮小，左右至少為 safe area，即使網頁宣告 `viewport-fit=cover`。

## 網頁能做與不能做
- 灰色區在 web view 之外，**網頁無法畫到那裡**，也沒有 API 可要求 Chrome 重算。此項未解決。
- 左側 47 px 灰邊在這個版本的 Chrome 版面正確時也會存在。
- 右側被蓋住可以避開：`hiddenSide()` 認出錯誤形狀（左右留白相等、高度少了兩條工具列）時，`#ui` 兩側各內縮被蓋住的寬度（本例 21 px）。此處以 `CriOS` 作為附加條件，因為 68 是 Chrome 專屬常數；一般版面判斷不使用 UA。

## 修正前後（模擬 750×260、可見右緣 x=729）

| 項目 | 修正前 | 修正後 |
|---|---|---|
| 設定鍵右緣 | 約 740（被切） | ≤ 729（完整） |
| `#ui` 寬 | 750 | 708 |
| 下方灰色空白 | 68 | 68（瀏覽器造成，未變） |

## Repository 檢查結果
- 原本有三處各自量尺寸：`main.ts` 的 resize、`uiDensity.ts`、`comic.ts`。resize 每次事件會重設 renderer 兩次。已整合到 `src/viewport.ts`。
- 雙指放大網頁時，原本會把縮小的 visualViewport 當成版面高度；已改正。
- 沒有固定 16:9 外框、沒有整頁 transform scale、沒有重複扣除 safe area。
- `#world` 比 `#ui` 大是刻意的（Safari 滿版到 safe area），比例由 canvas 的實際框計算。

## 修改的檔案
`src/viewport.ts`（新）、`src/ui/viewportDebug.ts`（新）、`src/uiDensity.ts`、`src/main.ts`、`src/garageViewer.ts`、`src/comic.ts`、`src/fullBleed.ts`（註解）、`src/style.css`、`src/ui/deviceLayout.css`、`tests/viewport.test.ts`（新）、`tools/viewport-check.mjs`（新）、`package.json`。

## 真機確認步驟
1. iPhone Chrome 開 `?menu=1&debugViewport=1`，轉橫式，按 Copy debug information。
2. 預期異常時 `window.inner` 約 750 x 260、`Hidden side` 為 21；正常時約 729 x 328、為 0。
3. 在同一支手機用 Chrome 橫式開其他網站，若也有相同灰帶，即可確定是 Chrome 的問題。
