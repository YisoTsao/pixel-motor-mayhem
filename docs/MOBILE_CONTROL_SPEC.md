# Mobile Control Spec · Mobile Analog Control V5.0

更新：2026-12-07。程式：`src/input.ts`（`mountTouchPad`、`mountStick`）、`src/style.css`（`.touch` 區塊）、`src/settings.tsx`（操作設定）、`src/preferences.ts`。

範圍：只改比賽中的觸控操作與操作設定。選單、車庫、賽道選擇與 UI 密度由 Compact Mobile UI V4.0 處理，本次不動。

## 1. 圓形虛擬類比搖桿

| 項目 | 規格 |
| --- | --- |
| 輸出 | 搖桿頭跟隨水平、垂直和斜向拖曳。圓形限幅後的水平分量用於轉向，直上、直下維持方向置中。油門及煞車由踏板負責 |
| 有效半徑 | 底座寬度 × 0.42。拖出圓周時保留拖曳方向，純左右推到圓周時取得最大原始轉向量 |
| 死區 / 曲線 / 靈敏度 / 平滑 / 回正 | 由 `SteerFilter` 處理，見 STEERING_PHYSICS_SPEC |
| 浮動式（預設） | 以拇指落點為操作中心，顯示的底座保持在操作區內；放開回到預設位置 |
| 固定式 | 底座固定在左下；拇指落在操作區任何位置，都以底座中心計算 |
| 手指滑出 | 操作區 `setPointerCapture`，手指滑出區域甚至滑到畫面另一側仍持續轉向，直到抬起 |
| 多點觸控 | 每個控制項只追蹤一個 `pointerId`，第二根手指不會搶走搖桿；右手按鈕各自追蹤自己的手指 |
| 放開 | `pointerup`（同一 pointerId）→ 回正；`pointercancel`、`lostpointercapture` 一律放開 |
| 舊版左右鍵 | 設定「觸控轉向 → 左右方向鍵」，同樣支援滑動換方向與 pointer capture |

## 2. HUD 版面

### 橫式

- 左下：類比搖桿（操作區寬 min(44vw, 3.6 × pad)、高 min(56vh, 2.7 × pad)）。
- 右下：煞車為主要大鍵（1.2 × pad），甩尾在煞車左側，氮氣在煞車上方。
- 手動油門時：油門鍵占右下角，煞車移到油門左側，甩尾、氮氣在上排。
- 上方：排名、小地圖（左上），圈數＋速度與檔位（右側），重置車輛、相機與暫停（右上）。重置車輛沿用鍵盤 R 的復位流程。
- 預設自動加速。

### 直式

- 左下搖桿、右下煞車／甩尾／氮氣，同一套元件；`pad` 由 `min(17vh, 19vw)` 推算，直式自動變小。
- 速度表在直式移到右上（沿用 Mobile UI V3 規則），控制區只占畫面下方約 20%，追車鏡頭的車身仍在中間可見（見截圖）。

### 尺寸與 Safe Area

- `pad = clamp(54px, min(17vh, 19vw), 84px) × 控制器大小`。最小按鍵（甩尾、氮氣）= 0.85 × 54 ≈ 46 px，仍 ≥ 44 px 觸控標準；控制器大小 80% 時最小 37 px 視覺，但搖桿操作區遠大於 44 px。
- 外距 = Safe Area（`--left/--right/--bottom`）+ 10 px。
- 控制器大小與透明度以 CSS 變數 `--touch-scale`、`--touch-opacity` 套在 `.touch`，**與 UI Scale 分開**，不影響 Three.js 解析度、攝影機或物理。

### touch-action

`touch-action: none` 只套在搖桿操作區、左右方向鍵、踏板按鈕。`.touch` 容器本身 `pointer-events: none`，選單沒有被改動，可正常捲動。

## 3. 操作設定（設定 → 操作）

| 設定 | 選項 | 預設 | 存檔鍵 |
| --- | --- | --- | --- |
| 油門 | 自動加速 / 手動油門 | 自動加速 | `autoThrottle` |
| 觸控轉向 | 類比搖桿 / 左右方向鍵 | 類比搖桿 | `touchSteer` |
| 搖桿類型 | 浮動式 / 固定式 | 浮動式 | `stickType` |
| 轉向靈敏度 | 60–160% | 100% | `steerSensitivity` |
| 控制器大小 | 80–130% | 100% | `touchScale` |
| 控制器透明度 | 35–100% | 80% | `touchOpacity` |
| 高速轉向輔助 | 開 / 關 | 開 | `steerAssist` |
| 恢復預設操作 | 只重設上列項目 | — | — |

全部存進既有 `pmm.settings`（`storePrefs`）。讀回時檢查型別並 clamp 範圍（`readControls`）。暫停選單的「自動油門」快捷切換保留（只影響本場）。

注意：舊存檔若已存過 `autoThrottle: false`（舊版預設），會維持手動油門；新玩家與未存過設定的玩家預設自動加速。
