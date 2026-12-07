# Mobile Control QA · Mobile Analog Control V5.0

更新：2026-12-07。環境：雲端 Chromium + SwiftShader、Playwright 行動裝置模擬（`isMobile`、`hasTouch`），觸控以 Chrome DevTools `Input.dispatchTouchEvent` 送出真實多點觸控（瀏覽器產生 Pointer Events）。

## 如何執行

```
npm test                                   # 含 tests/vehicleInput.test.ts（13 項）
npm run build
node tools/analog-controls-check.mjs       # 瀏覽器觸控檢查 → reports/mobile-controls.json
node tools/settings-controls-check.mjs     # 操作設定存檔／恢復預設
LABEL=after node tools/race-controls-capture.mjs   # 比賽截圖；SIZES=390x844,844x390
npx tsx tools/analog-steer-sweep.ts        # 類比轉向量測表
npm run test:mobile-ui                     # V3 版面檢查（已改為按住煞車測 pointercancel）
```

雲端需設 `CHROME_BIN=/opt/pw-browsers/chromium`（Playwright 內建也可）。

## 結果

| 驗收項目 | 方法 | 結果 |
| --- | --- | --- |
| 左右可微幅轉向 | 瀏覽器：搖桿右推 30% → turn ≈ -0.04（約 100 km/h）；單元：15% 輸入 45 m/s 時 3.6°/s | 通過 |
| 長按不無限累加 | 瀏覽器：滿舵持續 1.5 s，物理 `steer` 穩定在 -0.99～-1.00；單元：持續 10 s 收斂到固定值 | 通過 |
| 放開回正 | 瀏覽器：抬起後 turn 回到 0；單元：≤ 8 tick（實際 5 tick ≈ 83 ms） | 通過 |
| 高速微調穩定 | 單元：45 m/s、12% 輸入，最大側滑 < 6°，yaw < 20°/s | 通過 |
| 低速過髮夾彎 | 單元：8 m/s 滿舵半徑 < 10 m | 通過 |
| 甩尾 + 轉向同時 | 瀏覽器：左手滿舵、右手按甩尾 → `turn=-1, drift=true` | 通過 |
| 氮氣 + 轉向同時 | 瀏覽器：`turn=-1, boost=true`（截圖 landscape-steer-nitro） | 通過 |
| 煞車 + 轉向同時 | 瀏覽器：`turn=-1, brake=1` | 通過 |
| 手指滑出搖桿區 | 瀏覽器：拇指移到搖桿區外右上 420 px，仍 `turn=-1` | 通過 |
| 旋轉後無殘留 | 兩指按住（搖桿+煞車）送 `orientationchange` → turn 0、brake 0 | 通過 |
| 全螢幕切換無殘留 | 按住搖桿送 `fullscreenchange` → turn 0 | 通過 |
| 暫停／繼續無殘留 | 按住方向鍵按 Esc 暫停、放開、繼續 → turn 0 | 通過 |
| pointercancel | `test:mobile-ui`：按住煞車送 `pointercancel` → 放開 | 通過 |
| 垂直位移不影響 | 瀏覽器：左推 60% 同時下移 40 px，只改 turn，油門／煞車不變 | 通過 |
| 舊版左右鍵 | 瀏覽器：設定改左右方向鍵，左、滑到右、放開 → 1 / -1 / 0 | 通過 |
| 鍵盤 | 瀏覽器：觸控 HUD 下按 A → turn 1；單元：A/D 後按優先 | 通過 |
| 固定式搖桿 + 手動油門（直式） | 瀏覽器 390×844：油門 + 搖桿同時 → `gas=1, turn>0.2` | 通過 |
| 設定存檔 | 改為左右方向鍵、靈敏度 130%，重新整理後保留；恢復預設操作 → 類比搖桿 100% | 通過 |
| 改裝與物理數值 | `npm test` 64 項全過；P02/P04/P06/P10/P11/P12/P17/P19 報告與 main 逐位元相同；Bot GP 報告相同 | 通過 |
| AI 與既有模式 | Bot 不經輸入層；`tests/race.test.ts`、`crown`、`checkpoints` 通過 | 通過 |
| Mobile UI V3 版面 | `npm run test:mobile-ui` 九種尺寸全過 | 通過 |
| iOS Safari 實機 | — | **pending**（雲端無實機；請用 PR 的 Vercel 預覽網址測） |
| Android Chrome 實機 | — | **pending**（同上） |

另：`tools/controls-check.mjs`（舊版觸控檢查）已改為在設定中選手動油門＋左右方向鍵；它在後段點「車庫」時因 Mobile UI V3 出現兩個同名按鈕而失敗，這是 V3 之前就有的問題，不在本次範圍。

## 截圖（screenshots/mobile-controls/）

| 檔案 | 內容 |
| --- | --- |
| before-390x844.png / after-390x844.png | 直式比賽，改動前（左右鍵＋手動油門）／後（搖桿＋煞車主鍵） |
| before-844x390.png / after-844x390.png | 橫式比賽，同上 |
| before-760x300.png / after-760x300.png | 低高度橫式 |
| after-375x667.png、after-667x375.png、after-932x430.png | 其他尺寸 |
| landscape-steer-nitro-844x390.png | 搖桿滿舵右＋氮氣同時按住 |
| portrait-steer-gas-390x844.png | 直式固定搖桿左推＋手動油門 |
| settings-controls-390x844.png | 設定 → 操作 |
