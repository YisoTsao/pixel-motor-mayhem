# Pixel Motor Mayhem 專案狀態

更新日期 2026-12-07。工作基準為 `c0202b5` 的可玩版本。本次處理現有比賽的手機操作與三車手感。

## 已完成

- 浮動式和固定式虛擬搖桿都可沿圓形範圍移動。左右分量控制轉向，放手回到中心。比賽右上角加上重置車輛，與鍵盤 R 共用合法復位流程。
- v01-r2 調校降低三車起步推力與柏油極速，加入五段自動換檔。HUD 顯示目前檔位，引擎聲隨檔位內 RPM 變化。
- 抓地時降低最大前輪轉角和 yaw 上限，延長轉入與回正。Rapier 每步依輪胎力與扭矩推進。加入連續換檔和重置回一檔的回歸測試。

## 實測

Rapier 0.21.0、固定 60 Hz、macOS arm64、Node v22.22.2。每車先靜置 5 秒，再於平坦柏油全油門 30 秒。

| 車種 | 0–100 km/h 調整前 → 後 | 30 秒車速調整前 → 後 |
| --- | ---: | ---: |
| V01 Cherry Bomb | 3.05 → 3.75 秒 | 194 → 151 km/h |
| V02 Mud Hound | 2.93 → 3.67 秒 | 169 → 133 km/h |
| V03 Pocket Rocket | 2.77 → 3.30 秒 | 180 → 144 km/h |

- V01 以相同 35 m/s 入彎、滿舵 0.25 秒後，前輪角由 17.74° 降到 11.19°，車身 yaw 率由 43.27°/s 降到 39.90°/s。[對照遙測](reports/driving-r2/rapier-comparison.json)
- `npm run build` 通過。Vite 回報既有大檔分包提示。
- `node --import tsx --test tests/*.test.ts`（`npm test` 同等命令）67 項通過、2 項依測試條件略過、0 失敗。涵蓋引擎、轉向、甩尾、氮氣、煞車、接地、碰撞和賽事回歸。
- `PMM_FULL_QA=1 node --import tsx --test tests/pack.test.ts` 通過 3 項。M01 的全 V01 與混合車種各跑 20 個種子，八車均完成三圈，另通過八車各 5 分鐘的三場耐久測試。
- `npm run test:packs` 的 M11／M12／M13 同等命令通過 6 項，各賽道完成單種子的全 V01 與混合車種比賽。測試輸出在暫存工作目錄，保留既有報告。
- `SHOTS=screenshots/driving-r2 REPORTS=reports/driving-r2 node tools/analog-controls-check.mjs` 的 Chromium 手機模擬通過 18 項，無頁面錯誤。在 844×390 橫式畫面驗證直向與斜向搖桿、放手回正、煞車／甩尾／氮氣多指輸入，以及重置後保留圈數與檢查點。在 390×844 直式畫面驗證固定搖桿和手動油門可同時操作，另驗證方向鍵模式、鍵盤與暫停恢復。橫式低畫質軟體渲染單幀樣本為 33.3 ms、物理步 0.70 ms、46 draw calls。[觸控報告](reports/driving-r2/mobile-controls.json)・[橫式截圖](screenshots/driving-r2/landscape-diagonal-reset.png)・[直式截圖](screenshots/driving-r2/portrait-steer-gas-390x844.png)
- macOS arm64 的八車柏油直線 headless 物理基準，暖機 300 ticks 後取樣 1,200 ticks。每步中位數 0.13 ms，p95 為 0.41 ms。量測範圍為車輛控制與 Rapier 步進。[效能報告](reports/driving-r2/headless-perf.json)

## 尚待驗收

- iOS Safari、Android Chrome 實機操作、效能與真人駕駛手感簽核 pending。下一步在實機完成一圈，確認拇指在斜推時的轉向幅度和高速彎的修正幅度。
