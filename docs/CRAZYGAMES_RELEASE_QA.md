# Driftfizz CrazyGames 上架與 Preview QA 手冊

> 2026-12-26 重送版：商店頁文字以 [CRAZYGAMES_STORE_COPY.md](CRAZYGAMES_STORE_COPY.md) 為準，驗收結果見 [CRAZYGAMES_RESUBMIT_QA.md](CRAZYGAMES_RESUBMIT_QA.md)。本文件的包體大小與商店文字為舊資料。

更新日期 2026-12-18。對象：Driftfizz（repo 名 pixel-motor-mayhem），Basic Launch。

本文件整理：Data Module 串接方式、Preview QA 要怎麼跑、商店頁要填的文字，以及目前的缺口。標示「未驗證」的內容，是程式碼或官方文件無法直接確認的部分，需要在 Portal Preview 實測。

---

## 1. Data Module：要不要登入或填 App Key？

**不需要。** 依目前程式與 CrazyGames 的 SDK 流程：

- 遊戲在 `index.html` 之外，不需要寫任何金鑰或 app ID。程式在執行時載入 `https://sdk.crazygames.com/crazygames-sdk-v3.js`，再呼叫 `CrazyGames.SDK.init()`（`src/platform.ts`）。
- 遊戲是哪一款，由你上傳 ZIP 到 CrazyGames Developer Portal 時決定，平台會把 SDK 綁定到該遊戲。
- 你的 CrazyGames 帳號只用於登入 Developer Portal 上傳與設定，**遊戲本身的程式碼不含任何帳號資訊**。
- 唯一可能需要你在後台操作的，是提交表單裡與存檔相關的設定（例如是否開啟進度儲存）。這部分需要在 Portal 後台確認，我無法代勞。

**程式現況**
- 所有存檔（設定、車輛、金幣、最佳成績、幽靈車）都透過 `platform.storage` 讀寫（`src/platform.ts`）。
- 有 SDK 時使用 `sdk.data`（Data Module）；沒有 SDK（例如直接開本機網頁）時退回瀏覽器的 `localStorage`。
- Data Module 方法：`getItem`、`setItem`、`removeItem`、`clear`。摘要說它的設計對應 `localStorage`，寫入會延遲約 1 秒（最長可到 30 秒）。
- **未驗證**：官方 Data Module 文件頁（`docs.crazygames.com/sdk/html5-v3/data`）回 404，無法核對原文；以上細節來自搜尋摘要。

**已完成的串接（2026-12-18）**
- `removeItem`、`clear` 加入 `StorageApi`。
- `platform.clearSave()`：有 SDK 時呼叫 `sdk.data.clear()`；沒有 SDK 時只刪 `pmm.*` 與 `motorville.*` 的 key。
- 設定頁新增「清除存檔」按鈕，按下會跳確認框（`src/settings.tsx`）。

---

## 2. Preview QA 要怎麼做

### 2.1 上傳與開啟
1. 打包 `dist-crazygames/`（`npm run build:platform`）成 ZIP。目前包約 30 MB、733 項，`unzip -t` 通過。
2. 在 Developer Portal 上傳到 Preview。
3. 開啟後，右側 Requirements 面板會顯示每個 SDK 呼叫是否已觸發。

### 2.2 Requirements 面板對照

| 項目 | 目前狀態 | 怎麼觸發 / 確認 |
|---|---|---|
| Loading Start / Stop | 已亮 | 開啟即觸發，不用動 |
| Get Item | 已亮 | 開啟時讀取存檔 |
| Set Item | 待確認 | 在設定改任一選項 |
| Clear | 待確認 | 設定頁按「清除存檔」→ 確定 |
| Remove Item | **遊戲目前不呼叫** | 若 QA 要求，需另加明確的刪除路徑（未硬加） |
| Gameplay Start / Stop | 待確認 | 進入比賽、暫停、回首頁 |
| Mute audio support | 已實作 | 在面板開靜音，音樂與音效都要停（`platform.muted`） |
| Game completion reported | **未實作** | 遊戲為無限競速，沒有通關點；若 QA 判為必要，需先定義進度里程碑 |
| Invite / Multiplayer / Auth / Leaderboard / Xsolla | 不適用 | Basic Launch 不需要，保持未亮即可 |

### 2.3 手動測試步驟
1. 新玩家首次進入：程式會自動開一場開場比賽（`src/main.ts` 的 `firstVisit`），之後才進首頁。確認這段流程正常，並確認 Gameplay Start 有觸發。
2. 玩一場比賽，暫停、回首頁、再進入，確認 Gameplay Start / Stop 觸發。
3. 改設定（語言、音量、操作），重新整理，確認設定保留。
4. 按「清除存檔」→ 重新整理，確認金幣、車輛回到初始狀態。
5. 靜音測試：在面板開靜音，確認音樂、音效都停止。
6. 語系：中文切英文，確認底部導覽、設定頁都變英文（見第 4 節）。
7. 瀏覽器：Chrome 與 Edge 必測；Safari 不正常會被停用。
8. 手機：Preview 的模擬器不能取代實機，iPhone 與 Android 都要實際玩一場。

---

## 3. 商店頁文字（英文，可直接貼）

CrazyGames 要求英文內容。以下文字已依程式與 PROJECT_STATE 核對。

**Title**
Driftfizz

**Short description**
Drift through a retro toy-style American town in fast, arcade-style races.

**Description**
Driftfizz is a fast, arcade-style racer with a retro toy-car look. Pick a car, tune its parts and paint, then take it onto five courses against AI rivals. Choose Easy, Normal or Hard, and race a full Grand Prix, a time trial with a ghost car to beat, or an elimination race where the last car out loses. Every win pays out coins for new cars and upgrades. Works on desktop with keyboard and on phones and tablets with on-screen controls.

**Controls / Instructions**
Desktop:
- W / ↑: accelerate
- S / ↓: brake and reverse
- A / D or ← / →: steer
- Space: drift
- Shift: boost
- R: reset car

Mobile and tablet: use the on-screen steering, gas, brake, drift and boost buttons. You can resize them and change their opacity in Settings.

Tip: hold brake to reverse out of a wall or a corner.

**Tags**（請從 Portal 的標籤清單中選，名稱以清單為準）
Racing, Driving, Drifting, Cars, Arcade, 3D, Pixel art, Retro

**注意**
- 操作按鍵來自 `src/input.ts`，R 鍵來自 `src/main.ts`。
- 數字（五條賽道、三級難度、九台車）來自 PROJECT_STATE；上架前請再核對。

---

## 4. 已修正：中文切英文後底部導覽仍是中文

**現象**：手機版在設定頁把語言從中文切到英文，設定頁底部的 賽事／車庫／俱樂部／商店 仍是中文。

**原因**：導覽列在畫面建立時用 `t()` 決定文字。語言在設定頁切換時，只更新了全域語系，沒有重建目前的設定頁，所以設定頁的導覽列（與標題列）還是舊語系。回首頁時畫面會重建，所以正常。

**修正**：`src/main.ts` 的設定 `onChange` 偵測到語言變更時，於下一個 tick 重建設定頁（`settings(back)`）。

**驗證**（Playwright，390×844，zh-TW，Chromium）：
- 中文 → 英文：設定頁導覽列由「賽事EVENTS…」變為「Events / Garage / Club / Shop」。
- 英文 → 中文：導覽列回到中文。
- 回首頁：英文正常。
- 截圖：英文設定頁版面正常（截圖存於 scratchpad，未進 repo）。

---

## 5. 缺口與待辦

| 項目 | 狀態 |
|---|---|
| Game completion reported | 未實作，需先決定里程碑 |
| Remove Item 呼叫 | 遊戲未呼叫；若 QA 要求需補 |
| Data Module 實際行為（同步、寫入延遲） | 未驗證，需 Preview 實測 |
| 官方 Data / Game / User 文件原文 | 404，無法核對 |
| 實機（iPhone、Android） | 未測 |
| Safari | 未測 |
| iOS 音訊 resume | 技術頁要求在使用者點擊時呼叫 `resume()`；未確認實作 |
| 封面與影片 | 使用者已完成 |
| 商店文字 | 本文件第 3 節，需貼到 Portal |
| 標籤 | 需從 Portal 清單選 |

---

## 6. 參考來源

- CrazyGames 技術需求：`https://docs.crazygames.com/requirements/technical/`
- CrazyGames 需求總覽：`https://docs.crazygames.com/requirements/intro/`
- CrazyGames 品質指南（optional）：`https://docs.crazygames.com/requirements/quality/`
- Data Module：`https://docs.crazygames.com/sdk/html5-v3/data` 回 404（2026-12-18 查證），內容來自搜尋摘要，未核對原文。
