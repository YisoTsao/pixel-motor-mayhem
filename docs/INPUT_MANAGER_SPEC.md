# Input Manager Spec · Mobile Analog Control V5.0

更新：2026-12-07。程式：`src/vehicleInput.ts`、`src/input.ts`、`src/main.ts` `readDriver()`。

## 1. 既有架構分析（改動前）

| 項目 | 改動前 | 結論 |
| --- | --- | --- |
| Input Manager | `readInput(keys, autoGas)` 從一個 `Set<string>` 讀鍵盤；觸控鍵把假鍵碼（`ArrowLeft`…）塞進同一個 Set | 觸控只能是數位 ±1 |
| 轉向模型 | `Car.step()` 每個 60 Hz tick 讀 `input.turn`，`this.steer` 以 `arcade.steerIn` 75 ms / `steerOut` 60 ms 指數趨近目標，前輪角 = `steer × 車型 steering × 零件 steer × lerp(35°, 14°, smooth(v / 極速))` | **已經是「目標轉向角」控制，不是每幀累加角度**；`turn` 可以是連續值 |
| 車身 yaw | Bicycle model 目標 yaw rate，受 `yawLow/yawHigh` 與 1.55 g 側向上限，以 36 ms 時間常數的扭矩衝量追蹤；Rapier 是唯一積分器 | 不需要重寫物理 |
| 甩尾 | `drift` 輸入 + `|steer| ≥ 0.15` + 10 m/s 以上；甩尾時 `steer` 以 45 ms 趨近 | 已有獨立時間常數 |
| 鏡頭 | 只讀車輛狀態 | 不受輸入改動影響 |
| 更新迴圈 | `Clock` 固定 1/60 s；`tick()` 每步讀一次輸入 | 輸入層也以每 tick 一次、dt = 1/60 s 運算 |
| Bot | `Driver.drive()` 直接產生連續 `turn` | 不經過輸入層，行為不變 |

因此本次**不改物理積分**，只把轉向角的速度曲線參數化（數值不變），新增統一輸入層與類比映射。

## 2. VehicleInput

```ts
interface VehicleInput {
  steering: number // -1..+1，+ 為左（沿用物理慣例：A 鍵 = +turn = +yaw）
  throttle: number // 0..1
  brake: number    // 0..1
  drift: boolean
  nitro: boolean
}
```

`toPhysics()` 轉成物理既有的 `Input { turn, gas, brake, drift, boost }`，並 clamp 範圍。

## 3. 輸入來源（InputSource）

每個裝置每 tick 回報一個 `InputSource`：

| 欄位 | 說明 |
| --- | --- |
| `digitalSteer` | -1 / 0 / +1，鍵盤、左右方向鍵、Gamepad 十字鍵 |
| `analogSteer` | `null` 代表沒在碰；否則 -1..+1 原始搖桿值 |
| `throttle` / `brake` | 0..1 |
| `drift` / `nitro` | boolean |

| 來源 | 實作 |
| --- | --- |
| 鍵盤 | `readKeyboard(keys)`，A/D/←/→ 數位轉向，後按的鍵優先（與舊版一致） |
| 觸控搖桿 | `TouchInput.source.analogSteer` |
| 觸控左右鍵（舊版） | `TouchInput.source.digitalSteer` |
| 觸控踏板 | `TouchInput.source.brake / drift / nitro / throttle` |
| Gamepad（擴充介面） | `readGamepad()`：標準配置，左搖桿 X 轉向、RT 油門、LT 煞車、A 甩尾、B/X 氮氣、十字鍵左右數位轉向；維修卡片顯示時 LB／RB（`readPadShoulders()`）依「未選 → A → B → C」循環切換 |
| 虛擬方向盤、陀螺儀 | 後續選配；只要產生一個 `InputSource` 即可接上 |

## 4. 合併規則 `combine()`

1. 任一數位轉向 ≠ 0 → 直接用 ±1，並重設類比濾波（按鍵永遠不會和搖桿互相拉扯）。
2. 否則取第一個有值的類比來源 → `SteerFilter`（死區、曲線、靈敏度、平滑、回正、高速輔助）→ `analogTurn()` 速度映射（見 STEERING_PHYSICS_SPEC）。
3. 油門、煞車取最大值；甩尾、氮氣取 OR。
4. 自動加速開啟時 throttle = 1（只在觸控裝置生效，與舊版相同）。

## 5. 狀態清除

`resetInput()`（main.ts）清空鍵盤 Set、所有觸控手指、類比濾波值。呼叫點：回首頁、開始比賽、試車、暫停、繼續、`pagehide`。另外 `TouchInput.reset()` 會在下列事件觸發（`mountTouchPad` 掛載期間）：`orientationchange`、`screen.orientation change`、`blur`、`fullscreenchange`、`visibilitychange`（隱藏時）；觸控 HUD 被移除（換畫面）時也會清空。`blur` 與隱藏頁面原本就會暫停比賽。

## 6. 測試

- `tests/vehicleInput.test.ts`：死區、曲線、靈敏度、濾波時間、不累加、frame-rate 無關、高速輔助、合併規則、鍵盤路徑、設定讀回 clamp、真實物理下的比例轉向。
- `tools/analog-controls-check.mjs`：在 Chromium 以 CDP 送真實多點觸控（見 MOBILE_CONTROL_QA）。
