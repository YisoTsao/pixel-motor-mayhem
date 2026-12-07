# Steering Physics Spec · Mobile Analog Control V5.0

更新：2026-12-07。程式：`src/physics.ts` `arcade`、`Car.analogRange()`；`src/vehicleInput.ts` `SteerFilter`、`analogTurn()`。

## 1. 原則

- Rapier dynamic body 仍是唯一積分器；輸入只決定**目標**轉向值，不每幀累加角度。
- 街機手感優先（Yiso 2026-12-04：不要擬真、左右要立即反應）。所有平滑都很短，並以 deltaTime 計算。
- 鍵盤與左右方向鍵維持數位 ±1，物理路徑與數值完全不變；Bot 不經輸入層。
- 參數全部集中、可調；預設值以既有測試驗證過的數值為準，新數值附量測。

## 2. 物理層：速度相關轉向角（參數化，數值不變）

`angle = steer × 車型 steering × 零件 steer × lockDeg(v) × driftLock`

| 參數 | 預設 | 說明 |
| --- | --- | --- |
| `arcade.steerLowDeg` | 35° | 靜止時滿舵前輪角（低速可過髮夾彎） |
| `arcade.steerHighDeg` | 14° | 極速時滿舵前輪角（高速降低最大轉角） |
| 混合 | `smooth(|v| / 極速)` | 與原本 `35 − 21·smooth()` 相同 |
| `arcade.driftSteerTau` | 0.045 s | 甩尾中 steer 趨近時間常數（原本寫死，現獨立參數） |
| `arcade.driftLockScale` | 1 | 甩尾中滿舵倍率，依 `car.drift` 混合 |
| `arcade.steerIn / steerOut` | 0.075 / 0.06 s | 抓地時轉入、回正時間常數（2026-12-05 既有） |

車型 `steering` 與輪胎／懸吊零件 `steer`、`yaw` 修正全部保留，所以改裝效果照常生效。`npm test` 的 P04/P06 物理報告在改動前後逐位元相同（同一組測試在 main 與本分支輸出相同 JSON）。

## 3. 輸入層：類比搖桿

### 3.1 形狀（每 tick，dt = 1/60 s）

| 參數 | 預設 | 範圍 / 說明 |
| --- | --- | --- |
| `deadZone` | 0.10 | 規格要求 8–12% |
| `curve` | 1.35 | 非線性曲線；1 = 線性，>1 中心更細 |
| `sensitivity` | 1.0 | 設定頁 60–160%，>1 未推到底就滿舵 |
| `steerTau` | 0.02 s | 往外打的平滑，約 1 tick；90% 在 ≤ 4 tick 內到達 |
| `returnTau` | 0.02 s | 回中／放開；≤ 8 tick（實測 5 tick ≈ 83 ms）回到 0，剩 2% 以下直接歸零 |
| `highSpeedAssist` | 0.15 | 高速轉向輔助：極速時最多減 15% 類比舵量，45% 極速以下為 0；設定可關 |

`SteerFilter.step(raw, dt, speedRatio)` 以 `exp(-dt/τ)` 計算，與幀率無關（測試：6×1/60 與 3×1/30 結果相同）。

### 3.2 速度映射 `analogTurn()`

問題：街機 yaw 上限讓鍵盤滿舵在中高速時遠超過抓地上限。實測 15 m/s 時 33% 舵量就碰到上限、30 m/s 時約 10%，若把搖桿線性對到舵量，半推與全推在高速完全一樣，無法微調。

解法：`Car.analogRange(margin)`（唯讀，使用與 `step()` 相同公式）回傳「此速度下剛好達到 yaw 上限的舵量比例」。搖桿值 `m` 映射為：

`turn = m × r + (1 − r) × m^tail`，`r = analogRange(1.3)`，`tail = 3`

- 低速 `r = 1`：完全線性，滿舵可過髮夾彎。
- 高速：前段線性落在可用範圍內（半推 ≈ 一半轉彎），尾段陡升，**推到底 = 鍵盤滿舵**，搖桿玩家不吃虧。
- 甩尾中 `r` 依 `car.drift` 混合回 1（甩尾使用獨立、完整的轉向範圍）。

### 3.3 量測（`npx tsx tools/analog-steer-sweep.ts`，V01、平路、維持速度 2 s 平均 yaw rate，°/s）

| 速度 | 鍵盤滿舵 | 搖桿 100% | 50% | 15% | 範圍 r |
| --- | --- | --- | --- | --- | --- |
| 8 m/s | 96.6 | 96.6 | 47.7 | 14.5 | 1.00 |
| 15 m/s | 57.6 | 57.6 | 44.1 | 10.4 | 0.47 |
| 30 m/s | 34.6 | 34.6 | 27.0 | 5.3 | 0.16 |
| 45 m/s | 27.7 | 27.7 | 18.2 | 3.6 | 0.11 |

（表中搖桿值是經過死區與曲線後的值。）最大側滑角全部 ≤ 2.5°。

## 4. 驗收對應

| 規格 | 證據 |
| --- | --- |
| 微幅轉向 | 15% 輸入 45 m/s 時 3.6°/s、側滑 < 6°（`high-speed micro-correction is stable`） |
| 長按不累加 | 持續 0.6 輸入 10 s，值收斂到固定目標且從不超過；瀏覽器實測滿舵 1.5 s 物理 steer 穩定在 -1 |
| 放開回正 | ≤ 8 tick 回 0（單元測試）；瀏覽器實測 turn 歸零 |
| 低速髮夾彎 | 8 m/s 滿舵轉彎半徑 < 10 m（測試） |
| 改裝生效 | 角度仍乘上零件 `steer`、yaw 追蹤仍乘 `yaw`；P17 零件測試通過 |
