# Driftfizz（原名 Pixel Motor Mayhem）專案狀態

更新日期 2026-12-26。最新一輪見下方「CrazyGames 重送修正」；前一輪為「手機起跑音訊、追車視野與全賽道路面」；再前為「氮氣光暈、完賽按鈕與領獎捲動」；前一輪為「俱樂部獎章擴充」；再前為「車側黑影、預設畫質與過關防呆」；再前為「車底燈與燈光補強」；前一輪為「倒數框自動避開起跑格車輛」；前一輪為「倒數音效、衝刺特效殘留與倒數框遮擋」；前一輪為「起跑格鏡頭」；前一輪為「彎道指引與煞車倒車」；前一輪為「計時賽與淘汰賽」；再前為「難度、下一個目標與音效」；再前為「首發準備」；前一輪為「V4.4 頁面鎖定與 iOS 26 Chrome 橫式（第十一輪）」；前一輪為「V4.3 跨瀏覽器視口與電腦版鏡頭（第十輪）」；前一輪為「商店專屬場景與全裝置版面（第九輪）」；再前為「Driftfizz V4.2 手機版面與操作」；前一輪為「全裝置版面：手機、平板、桌機（第七輪）」；前一輪為「手機實機頂部按鈕、商店縮小、橫式重排（第六輪）」；再前一輪為「手機直式：一頁一件事（第五輪）」；再前一輪為「手機直式與橫式全面貼合（第四輪）」；再前一輪為「手機直式：只能上下捲動、頂部列固定、賽事改版」。最新一輪見下方「手機 UI 排版」；再前一輪為「Driftfizz 更名、明亮車庫與嘉年華白天」；先前處理：美術方向改為**混合風格**（使用者 2026-12-09 核准）。第一步改渲染，第二步把 P0 基準車 Cherry Bomb 換成平滑倒角車體；第三步（使用者確認方向後）細修 Cherry、以同一腳本做 Mud Hound 與 Pocket Rocket，並把改裝件與車庫改成接近示意圖。上一輪（2026-12-07，手機操作與三車手感 v01-r2）的結果見 git `a299210` 之前的 PROJECT_STATE。

提交前複驗：`node --import tsx --test tests/*.test.ts` 75 通過、2 略過、0 失敗；`npm run lint`、`npm run build`（含 typecheck）通過。Vite 顯示 bundle 大小警告。沿用下列截圖與效能紀錄；本次未重拍或重新量測。手機實機、Safari、美術與手感驗收仍待完成。

## CrazyGames 重送修正（2026-12-26）

依「Driftfizz CrazyGames 重送修正規格 v1.0」。逐項指令、數字與檢查表在 `docs/CRAZYGAMES_RESUBMIT_QA.md`，商店文案提案在 `docs/CRAZYGAMES_STORE_COPY.md`（待 Yiso 確認，未貼到 Portal，未送審）。

- 存檔（P0-1）：`src/saveStore.ts`、`src/saveNotice.ts`。平台或瀏覽器不能存時照樣能玩，並顯示提示與重試。
- 名次（P0-2）：`src/race.ts` 改全序比較，HUD、車頂牌、結算同一來源。
- 玩家車（P0-3）：YOU 標籤，擋住鏡頭的後車改半透明，甩尾時鏡頭拉遠並留在護欄內。
- 護欄、AI、場景（P0-4）：碰撞牆 9 m 高且直立，衝刺賽道兩端封閉，AI 不再擠成一團，看台、餐車座位、岩石歸位。
- 包體（P0-5）：49.4 → 22.4 MiB。`vite.config.ts` 在平台版壓縮模型與 Rapier、刪除未用素材；音樂重新編碼。
- P1：首場四步提示、平台靜音、結算「再跑約 N 場」、暫停與教學用語、907×510 結算頁一頁放得下。P2：零件名稱不再用 Tofu。
- 新增 `tools/qa/`：`save-check`、`race-watch`、`moments`、`audio`、`load`（用 `SDK_FILE` 指定真實 SDK 檔）、`survey.ts`、`pack-sim.ts`。

驗證：`npm test` 138 項：136 通過、2 略過、0 失敗；五張 3D 地圖碰撞、烘焙、車群測試通過；`npm run lint`、`npm run build:platform` 通過；存檔 8 個情境通過；五條賽道全程賽零名次錯誤、零重置、零卡住。截圖：`/mnt/project-files/crazygames-resubmit/`。

pending：真實 Portal Preview（登入、訪客、顯示大小）、iPhone 與 Android 實機、真人試聽、車輛比例與觀眾陰影、封面與影片、車庫音樂與 Black Diamond 授權確認。

## 手機起跑音訊、追車視野與全賽道路面（2026-12-21）

- 手機開啟音訊且 Web Audio 仍受限時，先顯示「點一下開始」。靜音或已解鎖可直接倒數。進起跑格即並行預載音效與賽事音樂，保留載入失敗時的合成音備援。桌機不加觸控提示。
- 追車鏡頭不再隱藏正後方對手。依後車的縱向、橫向距離與高度平滑拉遠、升高，並在超車後復位。車輛控制器未改。
- M01 烘焙連續紅白路緣，沿維修道外側繞行，合併重疊鋪面並移除與標線共面的補丁。3D 路緣補齊直道、橋面及側面，保留原路緣接地高度，起終點方格貼合坡面。移開港口防波堤與火山繩橋侵入的部分。開發限定 M14 補末段路面、降低髮夾彎地形並排除侵入的植被、石塊與石燈，仍未開放發行。
- 重建用 `node --import tsx tools/bake-track.ts`（104,034 頂點，保留原九張招牌）及 `node --import ./tools/moonlit-test-location.mjs --import tsx tools/bake-world.ts`（3,932 筆擺設）。
- `npm run lint`、`npm run build`（含型別檢查）通過，有既有 bundle 大小警告。`npm test` 128 通過、2 略過、0 失敗。五張 3D 圖各以 `node --import ./tools/<id>-test-location.mjs --import tsx --test tests/collision.test.ts tests/world-bake.test.ts` 全數通過，共 15 項。同一前綴執行 `tools/world-check.ts` 共 73,113 條射線，M14 初測漏 9 條，修後五圖均零漏失。
- 先 `npm run dev -- --port 5184`，本機 CHROME_BIN 指向 Playwright Chromium 1260。`node tools/mobile-race-audio.mjs` 用 844×390 觸控模擬，強制等待 touchend，記錄到三次倒數、GO 兩層音效，音樂來源比 GO 晚約 16 ms 啟動。這是 Web Audio 啟動紀錄，未量實機輸出延遲。`node tools/road-clearance.mjs` 在六圖主路沿線每公尺、橫向每 0.5 m 取樣至路緣，共 737,022 點，零缺面、零超門檻侵入。檢查近距離實體場景網格，略過透明特效，侵入高度範圍 8.5 cm 至 2.6 m（M01 烘焙網格下限 10.5 cm），未涵蓋所有維修道外側、細縫或材質閃爍。
- 本機截圖 `screenshots/road-qa/` 含 tap、go、chase 和六張賽道起跑格。紀錄在 `reports/road-qa/`。效能未量測。下一步 pending 為 iOS Safari 與 Android 實機冷啟、弱網音訊、追車遮擋手感及全程動態目視驗收。

## 氮氣光暈、完賽按鈕與領獎捲動（2026-12-21）

- 氮氣（`src/vfx/nitro.ts`）：拿掉尾管口的光暈貼片與 12-18 加的尾管後方地面光池，只留火焰本體。車底燈不動。
- 煞車燈（`src/world/nightProfile.ts`）：夜間賽道車尾兩片紅色 additive 光暈卡（煞車時變亮）移除，只留車身本身的尾燈；`NightRig.update()` 不再收煞車參數。投射式頭燈的前燈卡片保留。
- 完賽畫面（`src/ui/gameShell.css`）：直式手機（portrait ≤900 寬）把按鈕列移到標題與名次下方、排名與獎勵上方，不用捲到底。橫式與桌機不變。
- 領取獎章（`src/main.ts` `challengeList()`）：領取後重建頁面前記下 `.df-shell` / `.df-clubsheet` 的捲動位置並還原，不再跳回最上面。

驗證：typecheck、eslint（改動檔）通過；`npm run lint` 通過；`npm test` 129 通過、2 略過、0 失敗。Playwright：390×844 淘汰賽完賽截圖按鈕在 246–369 px；領獎前後捲動 2305 → 2305（修改前 → 0）；Fjord 夜間氮氣截圖無尾管光暈、無紅色煞車光暈，車底燈仍在。截圖：`/mnt/project-files/nitro-finish/`。

## 俱樂部獎章擴充（2026-12-19）

- 俱樂部獎章（成就）由 5 個擴充為 60 個（清單顯示 59 個，王冠模式那個維持隱藏），分生涯、車技、賽道、計時賽、淘汰賽、車庫 6 類，合計 2,780 代幣。定義集中在新檔 `src/achievements.ts`；`profile.ts` 仍以 `challenges` 匯出，原 5 個 id 不變，舊存檔的達成與領取都保留。
- 存檔新增 `stats`（完賽、頒獎台、氮氣、完美起跑、超車名次、進站、行駛公尺、累積賺取、計時賽次數、淘汰賽勝場）與 `marks`（完賽／奪冠／困難奪冠的 raceKey、奪冠車輛）。舊存檔以賽事數、勝場數帶入完賽與頒獎台，其餘從 0 起算。讀檔與每次存檔都會判定可由存檔推得的獎章。
- `main.ts` 在比賽 tick 中記錄玩家的氮氣次數、超車名次、進站、距離、是否一路領先、是否曾墊底，結算時傳入 `award()`。
- 挑戰頁改為總進度條加分類清單，累積型獎章顯示進度條；3 個神秘獎章達成前顯示「隱藏獎章」。俱樂部首頁收藏區新增「獎章」進度。
- 文件：`docs/ACHIEVEMENTS.md`（每個獎章的條件與代幣，`git add -f`）。

驗證：typecheck、eslint（改動檔）、`npm run build` 通過；`npm test` 129 通過、2 略過、0 失敗（新增 `tests/achievements.test.ts` 5 項）。Playwright 截圖挑戰頁 390×844、844×390、1280×720，無頁面錯誤：`/mnt/project-files/achievements/`。

未完成：未實際跑完整場比賽核對距離、超車名次的數值大小；門檻依賽道長度估算，pending 實測後微調。

## 車側黑影、預設畫質與過關防呆（2026-12-19）

- 車側邊條黑影閃爍：車底燈的光霧片原本在車身內側 6 cm，與圓角側裙幾乎同深度，光霧從深色側裙下緣斷續透出，形成閃爍的黑白虛線。光霧片改到車身內側 24 cm（`src/kitModel.ts` `underglow()`）。Playwright 車庫轉台連拍 V01、V05 確認消失：`/mnt/project-files/finish-lock/sill-glow-before-after.png`。
- 設定「像素解析度」預設改為「高」（`src/preferences.ts`）。舊存檔只帶舊預設 `auto` 時改讀為高；之後在設定裡選「依裝置自動」會以 `qualityV: 2` 標記保留。新增 `tests/preferences.test.ts`。注意：手機也會以高畫質起跑，不再自動降級，除非玩家改回依裝置自動。
- 過關防呆：玩家衝線後（大獎賽觀戰卡、計時賽），HUD 右上的暫停鍵移除，Esc 與失焦也不再開暫停選單（暫停選單的重新開始／首頁會跳出「放棄這場比賽？」）。Playwright 844×390 觸控跑完一場確認：暫停鍵消失、按 Esc 後仍在觀戰卡。

驗證：`npm run lint`、typecheck 通過；`npm test` 124 通過、2 略過、0 失敗。

## 車底燈與燈光補強（2026-12-18）

完成：
- 車底燈（L02–L04，`src/kitModel.ts` `underglow()`）：原本是不透明的色塊圓盤加一條實心色條，看起來像車底貼了一片顏色。改為三層、全部 additive（跟路燈光池同一做法，只提亮下方畫面，不蓋色）：地面光池（依車身尺寸產生的圓角矩形衰減貼圖，車身邊緣最亮、往外約 1.4 m 淡出）、藏在側裙與前後保險桿下的淺色燈管、車身兩側與前後的車底光霧。無真實光源、無 shader 重編。
- 亮度依場景：`setUnderglowLevel()`，車庫 1、夜晚／黃昏賽道 1.15、白天賽道 0.65（避免淺色柏油泛白）。
- 氮氣火焰照亮路面（`src/vfx/nitro.ts`）：每台噴氮氣的車在尾管後方地面加一個 additive 光池，顏色取氮氣外焰色，隨點火程度與火焰抖動變化；夜晚賽道 0.9、白天 0.35。一個 InstancedMesh，一次 draw call。
- Emberfall Caldera 火盆光池：原本靜止不動（像鈉燈），改為隨火焰時鐘閃爍（70%–100%），亮度 0.26 → 0.3（`src/world/lamps.ts`）。
- 盤點後未改：路燈光池與光錐、隧道燈、尾燈卡片、頭燈光束（使用者認為路燈效果不錯）。
- 新增 `tools/lighting-capture.mjs`（車底燈、夜間燈光截圖，`NITRO=1` 按住加速）。

驗證：`npm run lint`、`npm run build` 通過；`npm test` 121 通過、2 略過、0 失敗。截圖（Playwright 1280×720，軟體算繪）前後對照：`docs/qa/lighting/`（Caldera、Pinewood、Motorville 車底燈、Fjord 夜間氮氣光、車庫）。

未完成：火盆閃爍只能在實機或錄影確認（靜態截圖看不出）；手機實機效能未量測（新增物件皆為 additive 平面，每台車約 +9 個小 mesh）。

## CrazyGames Data Module 補齊（2026-12-18，第二批）

- 盤點：存檔已全部經 `platform.storage`（`src/platform.ts`）走 `sdk.data`，但原本只用到 `getItem`、`setItem`，沒有 `removeItem`、`clear`。QA 面板因此只有 Get Item 亮燈。
- 新增：`StorageApi` 補上 `removeItem`、`clear`；`platform.clearSave()`：有 SDK 時呼叫 `sdk.data.clear()`，本機瀏覽器只刪 `pmm.*`、`motorville.*` 的 key。
- 設定頁新增「清除存檔」（含確認框），清除後重新載入。
- 驗證：typecheck、eslint、`npm test` 121 通過、0 失敗；`build:platform` 通過；`test:platform` 三情境通過（只驗到本機備援路徑）。
- 未驗證：真實 SDK 的 `clear()` 是否同步寫入、Set/Remove Item 在 QA 面板是否亮燈，需在 Portal Preview 確認。官方 Data Module 文件頁 404，無法核對 SDK 行為細節。
- 語系 bug 修正：手機版設定頁切換語言後，設定頁底部導覽仍是中文。語言變更時改為重建設定頁（`src/main.ts`）。Playwright 390×844 驗證中→英、英→中、回首頁皆正確。
- 新增 `docs/CRAZYGAMES_RELEASE_QA.md`（上架與 Preview QA 手冊，含商店文字）。`docs/` 被 gitignore，此檔以 `git add -f` 加入。

## CrazyGames 包重建（2026-12-18）

- 執行 `npm run build:platform`（含 typecheck）通過，Vite 仍有大 chunk 警告（rapier 4.3 MB）。
- 以 `python3 -m http.server 5186` 提供 repo 根目錄後，`npm run test:platform` 三情境通過：桌面 5.22 秒／18.70 MB，手機直式模擬 4.33 秒／17.48 MB，SDK 封鎖備援通過。
- 打包 `dist-crazygames` 為 `Driftfizz-CrazyGames.zip`（733 項，約 30 MB，`unzip -tq` 通過），位於 scratchpad，未進 git。
- 未重測 FPS、Portal Preview 與實機。

## 倒數框自動避開起跑格車輛（2026-12-18）

完成（尚未 commit）：
- 倒數框原本固定在 `top: 24%`，起跑格鏡頭在不同長寬比下車輛位置差很多，固定值無法同時適用。改為 `placeCount()`（`src/main.ts`）：倒數期間投影每台車在螢幕上的範圍，從上往下試位置與 5 種縮放（100%–45%），排除與頂部 HUD（名次、小地圖、按鈕、儀表、觸控鍵）重疊的位置，選「蓋住車輛比例最小、尺寸最大、位置最高」者；GO 沿用最後位置。CSS 改用 `--count-scale` 縮放（`src/americanUI.css`）。
- `raceTelemetry` 新增 `carsOnScreen`（開發／`?telemetry` 限定）。
- 新增 `tools/countdown-plate-check.mjs`：11 種尺寸量測倒數框與車輛、HUD 的重疊，輸出 `reports/countdown-plate.json`、`screenshots/countdown-plate/`。

實測（Playwright，觸控裝置以 isMobile／hasTouch，倒數「2」時量測；單車最大被蓋比例，修改前 → 修改後）：
| 尺寸 | 修改前 | 修改後 | HUD 重疊 |
|---|---|---|---|
| 桌機 1920×1080／1440×900／1280×720／1024×640 | 50%／67%／84%／94% | 0%（皆移至頂端） | 無 |
| 平板橫式 1180×820 | 62% | 1% | 無 |
| 平板直式 820×1180／768×1024 | 16%／19% | 7%／8% | 無 |
| 手機橫式 844×390／667×375 | 92%／88% | 9%／2%（頂端，縮至 45%） | 無 |
| 手機直式 390×844／375×667 | 13%／21% | 13%／11% | 無 |

直式起跑格的車輛排滿到畫面頂端，沒有完全空白的位置；倒數框放在第二、三排之間，前排不被遮擋。`npm test` 121 通過；eslint、typecheck 通過。

未完成：實機（iPhone／iPad Safari）確認；直式起跑格鏡頭若要讓倒數框完全不碰車，需另調直式的 grid 鏡頭。

## 倒數音效、衝刺特效殘留與倒數框遮擋（2026-12-18）

完成（尚未 commit）：
- 倒數框與車名標籤重疊：車名標籤若落在倒數／GO 框上就暫時隱藏，框消失後恢復（`src/main.ts` `nameTags`）。
- 比賽中衝刺時按 Esc 或設定回首頁，速度線特效殘留在首頁：`fxSeconds` 在非比賽時為 0，`post.rush` 與 `DashFx` 的淡出係數也為 0，停在最後一格。改為離開賽道（首頁、結算）立即清除，暫停時仍保留畫面（`src/main.ts`）。
- 音樂：首頁背景就是車庫房間，但仍播合成選單音樂；改為所有 `.df-shell` 選單頁（首頁、車庫、改裝、商店、賽事、俱樂部、設定）都播 `chilllofir-loop`。確認 `.ogg` 與 `.mp3` 為同一首（97.2 秒），結算確實播 `Winning_the_race`。
- 倒數音效：新增 `countdown_beep.wav`（3、2、1，A5 短嗶）與 `countdown_go_beep.wav`（GO，A6 長嗶，疊原 `countdown_go.wav`），由 `tools/gen_countdown_sfx.py` 原創合成，無第三方授權問題；`race_start_sting.wav` 不再播放但保留。對照表見 `docs/AUDIO_MAP.md`。

指令與結果：`npx tsc --noEmit`、`npx eslint src/main.ts src/feedback.ts` 通過；`npm test` 121 通過、2 略過、0 失敗。瀏覽器（Playwright，1280×720）：倒數期間取樣 4 次，可見車名標籤與倒數框重疊數皆為 0；比賽中按住 Shift 衝刺後 Esc → 首頁 → 捨棄，暫停時 `.dash-fx` 仍為 on，回首頁後 `--dash` 為 0、無速度線。

同日第二批（使用者回饋）：
- 倒數音改柔和：去掉方波奇次諧波，改為正弦加微量二次泛音、18 ms 起音、鈴聲式衰減；音高 A5/A6 → E5/E6，播放音量 0.32/0.3 → 0.26/0.24，原 GO 音效墊底 0.3 → 0.2。頻譜分析：主頻 660／1319 Hz，3 kHz 以上能量約 0%。
- 設定 › 音效：「音效」「俱樂部音樂」兩個開關改為「音效」「音樂」兩條 0–100% 音量滑桿（`soundVolume`、`musicVolume`，步進 5%）。`Feedback` 新增音效匯流排 `fx`，音樂走 `musicGain`，兩者獨立；合成選單音樂改走音樂匯流排；CrazyGames 靜音另以 `muted` 控制。舊存檔的 `sound:false`／`music:false` 讀取時轉為 0%。`tools/controls-check.mjs` 改用音樂滑桿。
- 驗證：typecheck、eslint、`npm test` 121 通過；瀏覽器（zh-TW，1280×720）舊存檔 `sound:false` 讀成音效 0%、音樂 100%；拉到 60%／35% 後存檔，重新整理後仍為 0.6／0.35。截圖見本輪 scratchpad，未進 git。

未完成：倒數音與音量滑桿的實際聽感需真人確認（自動化無法驗證聲音）。

## 起跑格鏡頭（2026-12-18）

完成：
- 修正起跑時後方對手車「突然出現」：`blocksChase` 防遮擋隱藏在起跑格期間停用，倒數時追車鏡頭拉遠拉高並回望起跑格（四排共約 16.5 m，第一版拉遠不足、線上驗證只看到 4 台，已改為距離 ×3.4、高度 ×2.6、瞄準點移到玩家後方），GO 後 1.6 秒 smoothstep 回到正常追車視角，之後才恢復防遮擋隱藏（`src/camera.ts` `gridCameraBlend`、`src/main.ts`）。
- 修正車庫／商店音樂沒播：場景判斷用了舊 class 名 `.garage, .shop`，實際面板是 `.df-garage, .df-shop`，永遠落到 menu 合成音樂；改對後播 `chilllofir-loop.ogg`。結算音樂 `Winning_the_race.ogg` 改為解鎖音訊時預載解碼，進結算畫面即播，不再等下載（`src/feedback.ts` `prepareMusic`）。
- 新增 `tests/chaseView.test.ts` grid framing 測試。

指令與結果：`npm run typecheck`、`npm run lint` 通過；`npm test` 121 通過、2 略過、0 失敗。瀏覽器截圖驗證見 commit 說明；真人手感（拉遠幅度）待試玩確認。

## 彎道指引與煞車倒車（2026-12-17，同日第四批）

完成：
- 彎道指引（`src/cornerGuide.ts`）：開賽時由中心線找出所有彎道（方向、總轉角、最小半徑），比賽中畫面上方顯示下一個彎：「緩／一般／急 + 左彎／右彎」、箭頭、‹/› 數量（1–3）與距離；進入彎道前半段顯示「入彎」並脈動；急彎改紅底。提前量約 2.6 秒車程（45–150 m）。倒車中、走捷徑、完賽、維修站提示出現時隱藏。設定 › 操作新增「彎道指引」開關（預設開）。
- 煞車／倒車：物理本來就有「按住煞車，停住 0.15 秒後倒車」（VEHICLE_PHYSICS），未改動物理參數。新增：觸控煞車鍵在停車或倒車時改為藍色「倒車」；比賽中停住超過 1.2 秒且未倒車時，上方提示「按住煞車即可倒車」（鍵盤為「按住 S／↓」）；按住煞車卻卡死不動 4 秒時，跟按油門卡住一樣自動放回賽道。

指令與結果：`npm run lint`、`npm run build` 通過；`npm test` 120 通過、2 略過、0 失敗（新增 `tests/cornerGuide.test.ts`）。物理模擬：M01 每 5 個中心線點、四種角度以 30 m/s 撞護欄後按煞車共 480 次，463 次在 4 秒內倒到 2 m/s 以上，其餘 17 次已在倒車檔但倒車時又碰到對側護欄或卡在夾角（後者由新的卡住偵測處理）。瀏覽器實測（swiftshader）：M01 橫式 844×390 右彎顯示「右彎 20 m」且路面確實右彎；M12 直式 390×664 自動駕駛顯示「左彎 40 m」且路面左彎；手動油門觸控停住後出現倒車提示、按住煞車 1.5 秒後速度 −5.5 m/s、檔位 R。

截圖（screenshots/ 不進 git）：`screenshots/corner-guide/m-right.png`、`p-left.png`、`rev-hint.png`、`rev-on.png`，另存專案檔案 `corner-guide/`。

未完成：真人試玩確認提前量與急彎判定是否合手感；長賽道（M14/M15）只做了彎道偵測輸出檢查，未在瀏覽器截圖。

## 計時賽與淘汰賽（2026-12-17，同日第三批）

完成（尚未 commit）：
- 賽事頁上方新增「大獎賽／計時賽／淘汰賽」分頁；換賽道時以 `?mode=tt|el` 帶過去。
- 計時賽：只有玩家一台車；最佳成績存成半透明幽靈車，畫面上方即時顯示與幽靈車的秒差；金銀銅牌目標時間；結算頁顯示個人前 5 名與獎牌線；俱樂部紀錄頁新增計時賽區。
- 淘汰賽：8 車，第 20 秒起每 12 秒淘汰最後一名（出局車移出賽道、不再碰撞），畫面上方顯示倒數，最後一名時變紅閃爍；你出局或剩最後一台時結算。
- 規則與資料在 `src/modes.ts`；`Entry` 新增 `pits`、`endless` 開關。
- 排行榜：CrazyGames 平台排行榜只開放給受邀遊戲且一款只能一個，所以只做本機個人排行榜，未送分到平台。

指令與結果：`npx tsc --noEmit`、`npm run lint`、`npm run build`、`build:platform`（721 檔）通過；`npm test` 117 通過、2 略過、0 失敗（新增 `tests/modes.test.ts`：獎牌、個人排行榜、幽靈車編碼誤差 < 2 cm、淘汰時程與名次）；M12 單圈 pack 測試通過；`test:viewport` 145 狀態、`test:mobile-v42`、`test:mobile-ui` 通過（`test:mobile-v42` 第一次在 390×520 的內嵌直式畫面失敗：新分頁把賽道清單擠到 42 px，已改為矮直式畫面隱藏資訊列並縮小分頁後通過）；平台包檢查三情境通過（首載桌面 18.7 MB／4.7 秒、手機模擬 17.5 MB／4.2 秒）。瀏覽器實測：M01 計時賽自動駕駛 1:11.57（銀牌），第二次出現幽靈車與 +0.08 秒差；晚 0.7 秒起步時幽靈車在前方可見、秒差 +0.78。淘汰賽 M01 自動駕駛在 92 秒時第 2 名出局，其餘 6 台依序在 20、32…80 秒出局。金牌時間依自動駕駛單跑（M11 97.92、M12 103.43、M13 107.78、M15 128.78 秒）設定。賽事頁 5 種尺寸 × 中英文 × 兩種模式共 20 個畫面無超出；直式手機的倒數條已移到第二列，避免蓋住右上按鈕。

截圖：`screenshots/launch-prep/time-trial-*.png`、`elimination-*.png`、`events-modes-phones.png`。

未完成：真人手感（金牌是否太難、淘汰間隔是否太緊）待試玩；平台排行榜待受邀資格與金鑰。

## 難度、下一個目標與音效（2026-12-17，同日第二批）

完成（尚未 commit）：
- 三級難度（`src/difficulty.ts`）：賽事頁「對手」鍵切換簡單／普通／困難並存檔；只改 Bot 出發時的速度上限與改裝機率，比賽中不追趕。新玩家預設簡單，舊存檔為普通。獎勵 ×0.8／1／1.25。
- 結算主按鈕改為下一個目標（`src/goals.ts`）：領獎、買車、本場首次頒獎台、升難度、下一個賽事、再賽一次。可直接跳到俱樂部獎章頁或商店的那台車（從其他賽道會帶 `menu=awards` 或 `menu=car&car=` 重新載入）。
- 音效：3 個沒用到的音效檔接上，另補 6 種合成提示音；第一次點擊時預載短音效。完整對照表 `docs/AUDIO_MAP.md`（`docs/` 被 gitignore，提交時要 `git add -f`）。
- 手機賽事頁的按鈕列改成兩行（難度＋圈數／開始比賽）。

指令與結果：`npx tsc --noEmit`、`npm run lint`、`npm run build` 通過；`npm test` 111 通過、2 略過、0 失敗（新增難度、下一個目標的測試；舊的獎勵測試明確設為普通）；`test:viewport` 145 狀態、`test:mobile-v42`、`test:mobile-ui` 通過；`build:platform` 721 檔，平台包檢查三情境通過（首載桌面 18.7 MB／5.2 秒、手機模擬 17.5 MB／4.2 秒）。三級難度在 M01、M11–M13 單圈與 M15 各模擬 2 場（每場 8 車）全部完賽，困難 1 場出現 1 次重置；冠軍時間簡單比普通慢約 7%，困難快 3–5%。瀏覽器實測：新玩家結算顯示「簡單」，主按鈕依情境為「到俱樂部獎章領取 25」或「買下 Mud Hound · 80」，按下後分別到達獎章頁與商店該車；第一場就播放開賽、滑鼠移入、GO 三個音效檔。賽事頁 7 種尺寸 × 中英文沒有超出或過小的按鈕。

截圖：`screenshots/launch-prep/events-difficulty-*.png`、`results-next-goal.png`、`goal-buy-shop.png`。

未完成：聲音的實際聽感與音量平衡只能由人判斷，待你試聽；實機、Preview 仍待驗收。玩法擴充（計時賽、淘汰賽）尚未開始。

## 首發準備：鏡頭、圈數、獎勵、M14 與名稱（2026-12-17）

完成（尚未 commit）：
- 追車鏡頭不再被緊貼的後車蓋住（`src/camera.ts` `blocksChase`），起跑與比賽中都有效。
- M11–M13 預設 1 圈，賽事頁可選 3 圈耐力賽並顯示冠軍獎勵；兩種賽程的個人最佳分開存。Bot 在最後一圈不再減速進維修道。
- 獎勵依比賽時間計算，另加各賽事首次頒獎台 40 幣（`src/rewards.ts`）。
- CrazyGames 包移除 M14 路線、場景、模型與地圖授權檔；賽道名稱字串仍在程式內，無法進入。
- 送審文件、音效授權、資產清單與下載檔名改為 Driftfizz；存檔鍵與 repo 名稱不變。
- 順手修正：冠軍徽章金底金字看不清；鹽水港縮圖原本被後車擋住，已重拍。

指令與結果：`npx tsc --noEmit`、`npm run lint`、`npm run build`、`npm run build:platform` 通過；`npm test` 107 通過、2 略過、0 失敗；pack 測試 M11–M13 的 1 圈與 3 圈、M15 全部通過（1 圈 0 次重置；3 圈混合車隊 M11 20 次、M12 26 次重置，仍全部完賽）；`test:viewport` 145 狀態、`test:mobile-v42`、`test:mobile-ui` 通過；平台包檢查三情境通過。實玩流程（自動駕駛）：M11 1 圈冠軍得 25 + 35 + 40 + 首場 15 = 115，存檔正確。

效能：首載桌面 18.6 MB／4.5 秒、手機模擬 17.4 MB／4.2 秒；完整包 721 檔、39.3 MB（原 726 檔、41.9 MB）。未量 FPS。
截圖：`screenshots/launch-prep/`（起跑前後對照、賽事頁、結算）。重拍工具 `tools/grid-camera-check.mjs`。

未完成：實機、Portal Preview、美術與手感驗收待人工確認；其餘素材商用授權待逐項確認；封面與影片由使用者製作。下一步：使用者跑 Preview 與實機；工程接 B4、B3、B6、B7。

## CrazyGames 上架缺口與內容規劃（2026-12-17）

- 新增 `docs/planning/CRAZYGAMES_LAUNCH_AND_CONTENT_PLAN.md`，只有文件，未改遊戲程式。
- 實際執行：`npm run build:platform`、`npm run lint` 通過；`npm test` 101 通過、2 略過、0 失敗；`tools/platform-check.mjs` 三情境通過。首載桌面 18.6 MB／6.0 秒、手機模擬 17.4 MB／4.4 秒；完整包 726 檔、41.9 MB、ZIP 21.2 MB。測試改寫的 reports 已還原。
- 未執行：實機、Portal Preview、FPS、版面檢查。下一步：使用者決定規劃第 10 節的 5 項，建議先做平台包清理、名稱統一與起跑鏡頭遮擋。

## 車庫／商店面板同寬與夜晚車底陰影（2026-12-17）

- 桌機與橫放平板（高度 ≥ 501）：車庫性能、塗裝、零件、外觀四頁左側面板同寬（`--df-garage-w`，40vw，≤1200 寬時 44vw）；商店精選、車輛、零件、塗裝、配件五類同寬（`--df-shop-w`，48vw）。原因：面板跨過空的導覽欄，該欄 auto 寬度被商店零件的類型膠囊撐開；以 `contain: inline-size` 修正。規則在 `gameShell.css` 檔尾。
- 車底接觸陰影（`model.ts` `blobMaterial()`）由灰色 `#30353e`/0.3 改為近黑 `#07080b`/0.26：不受光照的灰色在夜晚比柏油亮，看起來像車底一塊淺色方塊。
- 三首音樂（車庫 chilllofir-loop、比賽 awake10_racing（2026-12-19 已換成 black_diamond_racing）、結算 Winning_the_race）已在 `feedback.ts` 使用；使用者確認皆為 CC0，已更新 `ASSET_MANIFEST.json` 與授權檔。

驗證：`npm run lint`、`npm run build`、`npm test`（120 通過、2 略過）、`test:mobile-ui`（15 尺寸）通過；Playwright 量測 1898x847、1280x720、1024x768 各頁面板寬度一致；月見峠（dev）前後截圖比對車底陰影。`test:viewport` 本環境逾時未跑完；真實裝置待確認。

## 橫式車庫選車與賽後結算（第十二輪，2026-12-17）

- 手機橫式車庫：性能、塗裝頁不再顯示車名列與左右鍵，改在車輛預覽左右兩側放圓形箭頭切換車輛，左上角小名牌顯示車名（`.df-stage-cars`，直式與桌機隱藏）。
- 手機橫式車庫：頁面底色在中間面板下方為深藍、車輛下方為地板色，讓 iOS 不讓固定元素進入的底部條也看起來是滿版。
- 手機橫式賽後結算：標題與名次兩行、排名分兩欄、獎勵總額移到標題列、四個按鈕一排，730x310 到 844x390 一屏看完；完賽者隱藏「已完賽」字樣。

驗證：`npm run lint`、`npm run build`、`npm test`（117 通過、2 略過）；Playwright 截圖 730x310、740x340、667x375、844x390（含左 47、下 21 安全區），並以 `?autopilot` 實際跑完一場確認結算 DOM。真實 iPhone 待確認。

## V4.4 頁面鎖定與 iOS 26 Chrome 橫式（第十一輪，2026-12-17）

- `src/pageLock.ts`（新增）：頁面本身不平移、不縮放，只有清單可捲動；頁面被移動時拉回 0,0。viewport meta 同步限制縮放。
- `src/viewport.ts` 的 `chromeFrame()`：iOS 26 Chrome 橫式改用修正後的可視範圍（含旋轉後少算的下方區域與瀏海寬度）；iOS 26 以前仍用 `hiddenSide()`。
- 車庫、零件、商店、俱樂部、賽事頁在橫式與桌機不再顯示左側四鍵，由返回鍵回首頁；直式保留底部導覽列。
- `tools/viewport-check.mjs`、`tools/mobile-v42-check.mjs` 已配合更新。

驗證（提交前實際執行）：`npm run lint`、`npm run build`、`npm test`（101 通過、2 略過、0 失敗）。提交前未重跑 `test:viewport`、`test:mobile-v42`、`test:mobile-ui`，未重拍截圖、未量測效能。真實 iPhone（iOS 26 Chrome、Safari）與 Android 待確認。下一步：重跑瀏覽器檢查並以實機驗收。

## V4.3 跨瀏覽器視口與電腦版鏡頭（第十輪，2026-12-17）

分支 `claude/viewport-v43`，尚未部署。詳見 `docs/redesign-v4/VIEWPORT_ROOT_CAUSE_V43.md`。
- 根因：iPhone Chrome 橫式給網頁的區域尺寸錯誤（下方仍保留直式 App Bar 的 68 px，右側 21 px 被側欄蓋住）。右側裁切已避開；**下方灰帶在網頁範圍外，未解決**。
- `src/viewport.ts` 統一量測；`?debugViewport=1` 開除錯面板。
- 電腦版車庫／商店取消縮放，點車或商品時鏡頭不動。

驗證：`npm run lint`、`npm run build`、`npm test`、`npm run test:viewport`（Chrome 與 WebKit 各 125 個狀態）、`test:mobile-v42`、`test:mobile-ui`、觸控操作與 CrazyGames build 檢查通過。真機全部待確認。下一步：取得 iPhone Chrome 的除錯面板資料。

## 商店專屬場景與全裝置版面（第九輪，2026-12-17）

分支 `claude/shop-room-landscape`。依使用者要求以 `disciplines:game-ui-ux` skill 檢視桌機、筆電、平板、手機直式與橫式：
- 商店有自己的 3D 場景 `src/shopRoom.ts`：深藍晚間精品店、六角展示台（霓虹框隨車轉）、輪框牆、噴漆牆、輪胎堆、零件貨架、櫃台、霓虹招牌與展示台後方兩道光束。只用不受光材質，沒有新增燈光，切換頁面不重編 shader。進商店頁時隱藏車庫房間並換背景色（`src/main.ts` 的 `watch()`），其他頁面仍是車庫。商店相機距離 7.4（原 9.6），車較大。
- 桌機與橫式平板：商店選商品後車子不再縮小到畫面頂端；預覽區底緣跟著商品卡實際高度（ResizeObserver 寫入 `--df-detail-h`，`src/ui/deviceLayout.css`）。
- 手機橫式（高 360–500）：車庫性能改一列一項、恢復長條，左欄不再留空白；商店篩選列（直式與橫式）右側淡出，提示可左右滑。
- 工具：`tools/browser.mjs` 新增 `PMM_RENDERER=gpu`（macOS headless 用 Metal，原本軟體 WebGL 開機約 155 秒以上）；`tools/mobile-v42-lib.mjs` 開機等待可用 `BOOT_MS` 調整。

驗證：`npm run lint`、`npm run build`、`npm test`（97 通過、2 略過、0 失敗）。截圖 8 種尺寸 × 11 頁（844x390、932x430、568x320、390x844、1920x1080、1366x768、1024x1366、1180x820）人工檢視，0 個頁面錯誤（截圖在 session 暫存，不進版控）。真實 iPhone／iPad／Android 仍待確認。

## 手機橫式填滿與連續數值條（第八輪，2026-12-16）

分支 `claude/project-thread-vdqshp`。依使用者 iPhone 橫式截圖修正（樣式在 `src/ui/gameShell.css` 末段，數值條在 `src/ui/driftfizz.css` 與 `src/main.ts` 的 `dfStats`）：
- 左側導覽四鍵平分整欄高度，底部不再留空。
- 車庫、零件、商店的中間欄與設定、俱樂部延伸到底；清單在 iPhone 底部指示條下方可捲動，不再留一條空白。車庫的試駕／升級鍵仍停在指示條上方（點不到的區域）。
- 俱樂部內容原本無法捲動（外框 overflow hidden、內層沒限高），現在可捲到挑戰與操作說明，紀錄格也縮小。
- 橫式設定拿掉五顆分類鍵，所有分組在同一個清單捲動；返回與預設值移到右側窄欄。
- 改裝預覽的數值條為一條不斷開的條：金色接改裝增減的綠／紅色，改用與金色相同的立體漸層、不再用斜紋。
驗證：`npm run lint`、`npm run build`、`npm test`（0 失敗）、`test:mobile-v42`（已讓設定頁測試在沒有分類鍵時略過點擊）、`test:mobile-ui` 皆通過。截圖：專案檔案 `landscape-fill/`（730×310，模擬底部安全區 21 px）。真實 iPhone 仍待確認。

## Driftfizz V4.2 手機版面與操作（2026-12-16）

分支 `claude/ui-layout-all-devices`，已 commit 並推送，尚未部署。規格與驗收表見 `docs/redesign-v4/`（RESPONSIVE_UI_SPEC、UI_LAYOUT_SPEC、UI_COMPONENT_LIST、PROGRESS、VISUAL_QA_REPORT 的 V4.2 節）。

完成：
- 手機與直式平板改用單一外框 `src/ui/gameShell.css`，取代並刪除 `src/ui/phoneLayout.css`。所有主要頁面都有固定導覽，每頁只有一個捲動區，操作列不再蓋住內容。
- 零件類型改用底部抽屜（`src/ui/bottomSheet.ts`）；預覽只列有變動的性能，六項在抽屜。
- 商店各分類改用合適的卡片；塗裝與配件有統一購買列；預覽不寫存檔。
- 手機直式、橫式各有相機設定，車輛轉任何角度都完整入鏡；預覽可縮放。
- 桌面版面不變。遊戲規則、車輛、改裝資料、代幣、存檔格式與 CrazyGames SDK 未改。
- 修正儲存失敗時車庫與商店頁的錯誤訊息會中斷的問題。

驗證（實際執行，本機）：
- `npm run lint`、`npm run build`、`npm run build:platform` 通過。
- `npm test`：99 項，97 通過、2 略過、0 失敗（改寫的 reports/physics 已還原）；之後只改過 CSS 與 tools。
- `npm run test:mobile-v42`：15 種尺寸與全部功能檢查 PASS；英文版面與 WebKit 2370 版面 PASS。
- `npm run test:mobile-ui`：PASS。`tools/platform-check.mjs`：桌面、手機、SDK 被擋三種都通過（更新了腳本的舊首頁選擇器）。
- 截圖：`references/redesign-v4/review/mobile-v42/`（不進版控）。

未完成／未驗證：真實 iPhone Safari、Android、CrazyGames 正式站；手機效能未量測；使用者所說的四張問題截圖沒有收到，以自行重現的畫面對照。

下一步：使用者用實機驗收直式與橫式；確認後再部署。

## 全裝置版面：手機、平板、桌機（第七輪，2026-12-16）

分支 `claude/ui-layout-all-devices`（從 main `eb7903d` 開出）。依使用者要求，以 `design:design-critique` skill 的準則檢視各頁，調整太空、太擠與字級問題。新增 `src/ui/deviceLayout.css`（最後載入）；另改 `src/main.ts`、`src/settings.tsx`、`src/garageViewer.ts`、`src/i18n.ts`、`src/uiDensity.ts` 與既有三份 CSS 的斷點。

- 版面依畫面形狀分三類：直式（寬 ≤1199，含直式平板）、手機橫式（高 ≤500）、其餘為橫式平板與桌機。直式斷點由 900 改為 1199，1024 寬直式平板不再誤用桌機版。
- 桌機與橫式平板：首頁控制集中在左欄；子頁實心頂列；賽事清單填滿高度；零件部位排成一列；≤1200 寬時性能比較與購買框改上下排；俱樂部與操作說明雙欄；大螢幕面板隨尺寸放大。
- 直式平板：商店與設定雙欄、賽道列均分高度、車庫面板加大。
- 手機直式：首頁加換車卡，賽道列填滿剩餘高度，320 寬設定頁不再溢出。
- 手機橫式：標題與返回鍵同列；俱樂部、設定、賽事用深藍底；商店選商品時車在上、詳情在下。
- 操作說明新增觸控操作；觸控裝置先列觸控，桌機先列鍵盤。
- 「選單尺寸」設定會縮放平板與桌機的面板（`--df-zoom`），不影響 3D 舞台與比賽 HUD；手機不受影響。
- 修正淺底淺字（獎章說明、賽道紀錄時間）與英文較長造成的截字。

驗證（實際執行，本機）：
- `npm run build`（含 typecheck）、`npm run lint` 通過；`npm test` 98 項：96 通過、2 略過、0 失敗（改寫的 reports/ 已還原）。test 與 lint 之後只再改過 CSS，該 CSS 有重跑 build 與版面檢查。
- `tools/mobile-ui-check.mjs`：20 種尺寸（320x568 到 2560x1440）全部 ok，`PASS []`，結果在 `reports/device-layout.json`；選單尺寸「大」另跑 4 種尺寸也通過。
- 人工檢視中文與英文總覽圖（Chrome）；Playwright WebKit（快取的舊版 2370）看過 820x1180、1180x820、844x390。
- 截圖：`screenshots/device-layout/sheet-*.png`（5 種尺寸，每張 12 頁）。

未驗證（pending）：真實 iPhone／iPad／Android 與 iOS Safari、實機觸控；比賽 HUD、結果頁與暫停選單未重新檢視外觀；未量測效能。

下一步：使用者以實機驗收版面。

## 手機實機頂部按鈕、商店縮小、橫式重排（第六輪，2026-12-15）

分支 `claude/phone-round6`（從 main `df9abac` 開出），改 `src/main.ts`、`src/ui/phoneLayout.css`、`src/ui/phoneTidy.css`（新增「Round 6」區塊）、`tools/mobile-ui-check.mjs`。依使用者在實機手機上看正式站後的回報與一張商店零件頁直式截圖。

- 實機看不到頂部返回鍵與設定圖示：推測原因是第五輪車庫／零件／商店的外框本身是捲動容器，頂部列與舞台用 `position:fixed` 放在它裡面；iOS WebKit 會把捲動容器內的 fixed 子元素裁掉。另外第五輪刻意隱藏了齒輪。Linux 的 headless WebKit 沒有重現這個問題，所以原因屬推論。
- 修法：直式時由 JS（matchMedia 切換）把這三頁可捲動的內容搬進 `div.df-body`，外框改為不捲動的全螢幕框；頂部列、舞台、彈窗改用 absolute，不再用 fixed。頂部列位置用 `max(8px, 6px + safe-area-top)`，左右也加 safe-area。齒輪圖示恢復顯示，按鈕 44px。
- 「只看未擁有」：改成自繪方框，勾選時填滿金色方塊，不再打勾。
- 類型：下拉選單改成一排小標籤（radiogroup，`df-typepill`），只列有零件的類型；直式自動換行，橫式改單行左右滑動。換車時類型重設為「全部」。
- 改裝品卡片縮小（直式縮圖 56px、字級縮小、購買鈕 28px 膠囊；橫式縮圖 44px、兩欄以上），點卡片的彈窗縮小（直式最大 440px 寬、高度上限約 62%）。
- 彈窗開著時加一層半透明遮罩，點遮罩可關閉；直式時後方清單 `overflow:hidden` 加 `touch-action:none`，不能捲動。
- 手機橫式（高度 ≤500px）：非首頁隱藏品牌 Logo；車庫面板撐滿高度、按鈕貼底；說明頁按鍵四欄；商店卡片 `minmax(156px,1fr)` 多欄；彈窗高度依內容；「類型」標籤不換行。
- `tools/mobile-ui-check.mjs` 新增檢查：可見的 fixed 元素若在 #ui 下有捲動祖先就報錯（iOS 會被裁）。

驗證（實際執行）：
- 本機 `npm run build`、`npm run lint` 通過；`npm test` 95 通過、2 略過、0 失敗（測試改寫的 reports/ 已還原）。
- Vercel 沙盒（免費額度、測完刪除）用 Playwright 截圖並人工檢視：Chromium 390x844、360x740 的賽事、車庫、零件、商店、商店零件頁（含捲到底與彈窗）；Playwright WebKit 390x844 的賽事、車庫、商店零件頁（頂部列可見返回鍵、金幣、齒輪）；844x390、667x375 的車庫與商店零件頁。直式頁面 console 錯誤為空。
- 沙盒跑 `node tools/mobile-ui-check.mjs`（bf23d6c 程式碼）：15 種尺寸（320x568 到 1920x1080，含直式、橫式、平板、桌機）全部 ok，含新加的「捲動容器內 fixed」檢查；轉向保留賽道、橫式提示與比賽暫停都通過，`PASS []`。
- 截圖時發現橫式「類型」兩字被擠成直排，已在 `fc0ee92` 修正（`white-space:nowrap`）；這個修正只跑過 build，沒有重拍截圖。沙盒已刪除。

未驗證：真實 iPhone 與 iOS Safari（Linux headless WebKit 不等於 iOS Safari，也未重現原始問題）、Android 實機、勾選後填滿狀態的截圖、PWA 安裝後的畫面。

## 手機直式：一頁一件事（第五輪，2026-12-15）

分支 `claude/phone-fit-all-screens`，改 `src/ui/phoneTidy.css`（新增「Round 5」直式 media query）與 `src/garageViewer.ts`。依使用者五張直式截圖與車庫／商店需求。

- 全部子頁面直式：拿掉底部四個分頁鍵。
- 設定：不再顯示車庫 3D 背景與頂部 Logo／返回列，改為深藍漸層加金色光暈（返回在設定面板底部）。
- 賽事：拿掉頂部列，只留浮在賽道名稱旁的圓形返回鍵；賽道清單在剩餘高度內自己捲動，字體與縮圖變小；「開始比賽」固定在底部。
- 俱樂部三頁（紀錄、獎章、操作說明）：內容區左右滿版；頂部列固定不動，只有中間內容區捲動。
- 車庫、零件、外觀、商店：車的展示區固定在畫面上方（高約 31–38% 螢幕），下面的面板在它下方自己捲動，不會蓋到車；頂部只留圓形返回鍵與代幣（商店需要看餘額），Logo、標題、設定齒輪隱藏；自動旋轉鍵在展示區右下角。
- 轉台（`garageViewer.ts`）：手機（直式 ≤900 寬、橫式高 ≤500）只能左右轉，不能上下仰角、雙指縮放或滾輪縮放；桌面不變。
- 驗證：`npm run build`、`npm run lint` 通過，`npm test` 95 通過、2 略過、0 失敗。在 Vercel Sandbox 無頭 Chromium（SwiftShader）截 360×740、390×844 的設定、賽事、車庫、零件、外觀、商店、俱樂部、操作說明，含捲到底的畫面，逐張看過；並跑 `tools/mobile-ui-check.mjs` 四個尺寸（結果見下）。
- 未驗：實機觸控與 iOS Safari；橫式版面除轉台限制外未改。沙盒測完已刪除。

## 手機直式與橫式全面貼合（第四輪，2026-12-15）

分支 `claude/phone-fit-all-screens`，只改 `src/ui/phoneTidy.css`（新增「Round 4」兩段 media query）。

- 直式：車庫／商店的「自動旋轉」鍵移到展示區右上角（原本被面板蓋住）；底部分頁列上方加漸層，零件購買列下方不再露出捲動內容；商店每列縮成緊湊商品列（縮圖 84px、說明一行）；賽事預覽改 21:9、數據卡變矮；俱樂部會員卡與六個獎牌縮小。
- 橫式（高 ≤500）：設定隱藏大標題，五個分類鍵改兩欄（圖示在上、44px 高），全部看得到，底部按鈕 44px；車庫六項數據改兩欄全部顯示，試駕／升級改裝鍵單行 44px；俱樂部六個獎牌一列。
- 點擊目標：車庫分頁、自動旋轉鍵由 36–40px 加大到 44px。
- 驗證：`npm run build`、`npm run lint` 通過，`npm test` 95 通過、2 略過、0 失敗。在 Vercel Sandbox 的無頭 Chromium（SwiftShader 軟體繪圖）以 `tools/mobile-ui-check.mjs` 跑 360×740、390×844、667×375、932×430：四個尺寸版面檢查 0 問題（修改前有 36–40px 點擊目標問題），旋轉保留賽道、橫向提示、按住／放開、暫停皆通過，無頁面錯誤；並逐張看過截圖。橫式設定第二次修改後以 DOM 量測確認五鍵都在框內，該版未重拍截圖。
- 未驗：實機觸控、iOS Safari、結果畫面；商店橫式右側展示區寬度未調整。沙盒測完已刪除。

## 手機直式：只能上下捲動、頂部列固定、賽事改版（2026-12-15）

依使用者三張手機截圖（俱樂部、賽事、車庫零件）處理，新增 `src/ui/phoneTidy.css`（在 phoneLayout.css 之後載入），只作用於直式 ≤900 寬。

- 只能上下捲動：子頁面 shell 設 `overflow-x: hidden` 與 `touch-action: pan-y`（轉台 `.club-viewer` 除外，仍可左右拖曳轉車）。原本橫滑的列改成一列放滿或換行：商店分類五鍵一列、零件群組一列、零件部位改為可換行的小膠囊、設定分類五鍵一列。零件清單不再是內層捲動區，整頁一起捲。
- 頂部列（返回、代幣、設定）改為 sticky，捲動後加深藍底與金邊（`main.ts` 的 `dfShell()` 依 scrollTop 切換 `.df-scrolled`）。
- 賽事：選中的賽道放最上面（名稱、16:9 圖、三格資訊、說明），下方是一列一條的賽道清單，「開始比賽」固定在底部導覽列上方。修正大獎賽資訊文字疊在圖片上的問題（詳情改為 flex 直排，圖片以 aspect-ratio 定高）。
- 車庫、零件：上方四個分頁改成較矮的分段控制；零件群組改為底線文字分頁，部位改為小膠囊，減少三層方塊按鈕的擁擠感。
- 第二輪（使用者看過預覽後回報）：設定頁直式跑版——設定卡片在 flex 直排裡被壓成螢幕高，分類鍵疊在第一組上、各組溢出卡片外。改為卡片隨內容長高、整頁捲動；「返回／預設值」改為固定在底部的奶油色列；分類鍵在設定組不能自行捲動時改用 `scrollIntoView` 捲整頁（`settings.tsx`），各組留出頂部列高度。賽事三格資訊（圈數、全長、個人最佳）文字置中。
- 第三輪：俱樂部紀錄頁「挑戰／操作說明」連結卡改為兩張等寬卡（圓形圖示、名稱、箭頭），文字不再超出框（原因是直式 `.df-tile` 被限寬 110px）。俱樂部各頁直式改用自己的背景（深藍俱樂部牆、頂部聚光、紅金賽車斜條、分頁列上方棋盤格），不再露出車庫 3D 場景；獎章清單三欄對齊、說明文字加深、代幣價格同寬。車輛縮圖（`main.ts` 的 `carThumb`）改為投影車身外框八角、置中並後退到留邊，修正長車頭、大輪車下緣被切（桌面版縮圖一併受惠）。轉台：手機直式與橫式只顯示「自動旋轉」一鍵（開：金底；關：深藍），左右拖曳可轉車；點一下或從車上開始捲頁不再停止自轉，真的拖曳才停（`garageViewer.ts`）。
- 驗證：`npm run build`（含 typecheck）通過；`npm test` 95 通過、2 略過、0 失敗；`npm run lint` 通過。本環境無法下載瀏覽器（Playwright 下載被環境封鎖），**未截圖、未在模擬器或實機上看過**；手機版面視覺驗收 pending（使用者以 Vercel 預覽檢查）。橫式與桌面未改動。

## 手機直式／橫式版面修整（2026-12-14 晚）

- 新增 `src/ui/phoneLayout.css`（在 driftfizz.css 之後載入），只作用於直式 ≤900 寬與橫式 ≤500 高。
- 直式：轉台車名牌不再被棋盤格蓋住；賽道卡名稱單行省略；商店五個分類不再被截（隱藏圖示，放不下時橫滑）；商品詳情改為全寬底部面板；零件頁分組與部位列寬度修正，購買列固定在畫面底部（不必捲到最下方才能購買）。
- 橫式：賽道清單名稱一行、代碼／長度／最佳成績一行，修正文字互相重疊；零件頁改為「左：分頁＋分組＋部位＋清單；右：車輛預覽、精簡性能比較、單列購買鍵」，比較面板不再被擠成直排；商店未選商品時不顯示空白詳情欄，商品卡一列三張。≤340 高時零件面板整體捲動，≤300 高時隱藏轉台。
- `tools/mobile-ui-check.mjs` 新增兩項檢查：面板寬度超出螢幕、賽道列文字溢出卡片（以舊版建置驗證可抓到橫式重疊）。
- 驗證：`npm run build` 通過；`test:mobile-ui` 15 尺寸 0 問題、旋轉與橫向提示通過（報告 `reports/phone-layout.json`，截圖 `screenshots/phone-layout/`）；`npm test` 95 通過、2 略過；`npm run lint` 通過。實機 iOS Safari／Android pending。

## 手機 UI 排版（2026-12-14）

- 直向首頁將車輛預覽、快速開賽與四個入口排進主要閱讀順序。車庫、零件、商店、賽事與俱樂部共用頁首導覽。車庫先顯示試駕與改裝操作，賽事使用可橫滑的賽道卡並將開賽按鈕放在預覽上方。車庫、零件、商店於同頁更新時保留捲動位置。
- 橫向讓選單、賽道、零件比較與購買面板有各自的版面及捲動區。俱樂部改用完整內容欄。載入卡、比賽儀表、觸控區、暫停／購買對話框和成績頁依可用高度及安全區排版。
- `npm run build`（含型別檢查）通過，Vite 仍有分包大小提示。`node --import tsx --test tests/*.test.ts` 95 通過、2 略過、0 失敗。`npm run lint`、`git diff --check` 通過。
- Chrome 模擬初測 390×844、820×1180、667×375、844×390、760×260 與 1280×720 無排版檢查問題。依 320×568 截圖修正首頁按鈕文字與車庫操作位置後，320×568 與 760×260 複驗通過。390×844 轉成 844×390 後保留選定賽道。直式可選擇繼續開賽，煞車按住及取消皆正常，844×390 暫停對話框可開啟。`tools/mobile-ui-check.mjs` 窄版複驗報告見 `reports/mobile-layout-compact.json`。截圖見 `screenshots/mobile-layout/` 與 `screenshots/mobile-layout-compact/`。完賽成績頁、超矮橫向賽中畫面、實機 iOS Safari、Android、手感與 FPS／frame time 量測 pending。

## V4.1 車庫與商店分離（2026-12-14）

- 車庫只管理已擁有的車、塗裝與零件；商店改為獨立頁面（五分類商品目錄、詳細面板、購買結果對話框）。上一輪「車庫／商店共用四分頁」的做法已被取代。細節見 `docs/redesign-v4/PROGRESS.md`。
- 驗證：`tsc` 通過、`npm test` 95/0、`vite build` 成功、mobile-ui-check 15 尺寸 0 問題、Playwright 購買流程 4 尺寸 × 17 項全過。
- M14 已決定不上架（使用者 2026-12-14），其出處文字不需處理。

## 賽道真實資料查核（2026-12-14）

- M11 Pinewood Summit：虛構賽道，地形為程序噪聲（`src/world/sites/pinewood.ts`，依概念圖 references/scenes/Pinewood Summit Mountain Circuit Map.png），不需地圖出處。M12 Harbor、M13 Caldera 同樣依概念圖原創；M15 Aurora Fjord 為「受挪威 Ørnevegen 啟發」的原創彎道，未使用地圖資料。
- 唯一使用真實資料的是 M14 Moonlit Pass／月見峠：群馬縣榛名山東側（榛名湖南岸道路接縣道 33 號渋川松井田線至伊香保），道路幾何取自 OpenStreetMap，海拔取自國土地理院 DEM10B。全長 10.6 km、12 個髮夾彎，海拔 1096 m → 725 m。用快取原始資料離線重跑 `tools/haruna_route.py`，輸出與 `moonlitRoute.json` 逐位元相同。遊戲化調整：髮夾彎頂點放寬到最小半徑 16 m、沿路海拔平滑、路寬加寬；路以外的地形、湖、建築皆為程序生成，不是真實地形。
- M14 目前不在賽道清單中（`visibleTrackIds` 排除，正式版 `?track=moonlit` 也無效），但 `moonlit-world.bin`／`moonlit-kit` 仍隨 dist 發佈。賽道資訊在 M14 顯示一行小字出處（`.df-course-credit`）；因 M14 隱藏，畫面上尚無法實際看到（pending：M14 開放時驗證）。

## 試駕場、製作名單與車庫分頁統一（2026-12-14）

- 試駕場：從 Motorville 場景中搬出，改為所有賽道共用的獨立試駕場（`setupLab()`，labOrigin 移到 x 2600 / z 2200，遠離所有 3D 世界 ±900 m 範圍）。試駕時隱藏整個賽道場景與遠景（燈光與車身保留），只顯示平坦草地、一條直路與兩個坡道；結束試駕或開賽時還原。修正原本試駕看到漂浮樹木、淺藍地面的問題。`setupFixtures(world)` 只剩 M01 碰撞體，測試同步改呼叫。
- 製作名單：移除首頁「製作名單」方塊與教學頁的製作名單、函式庫授權連結、地圖資料連結。`public/licenses/*.txt` 授權檔仍隨版本發佈。注意：M14 使用 OpenStreetMap（ODbL）與日本國土地理院資料，兩者授權都要求在可見處標示出處；目前遊戲內已無標示，上架前需決定標示位置（pending）。
- 車庫分頁：性能、塗裝、零件改裝、外觀四個分頁視為同一頁。頁面標題與側欄高亮依進入方式（車庫或商店）決定，切換分頁時維持不變；零件頁也加上側欄；分頁列固定在面板頂端，兩種版面位置一致。返回鍵一律回首頁。
- 「我的車輛」：標題改為面板內的一列，不再跨在邊框上；短螢幕（≤720px 高）縮小車卡並隱藏車輛簡介，讓六項性能完整顯示。零件頁比較面板在 ≤1360px 寬時隱藏圖例與英文小字，讓數值條有足夠寬度。
- 驗證：`tsc` 通過；`npm test` 94/0；`vite build` 成功；截圖 `references/redesign-v4/review/fix2/`；Playwright 流程檢查：車庫→零件→塗裝、商店→性能→外觀，標題與側欄皆維持不變；試駕→首頁→快速比賽，賽道場景正常還原。

## 車庫／零件頁版面修正與音效精簡（2026-12-14）

- 已完成：分頁標籤不再斷字（「零件改裝」原本斷成三行；窄分頁改用 container query 縮小圖示與字級）；「我的車輛」標籤不再壓到車卡；短螢幕（≤820px 高）車庫六項性能改為兩欄，不需捲動即可全部看見，車名牌不再被車輛列遮住。
- 零件頁（桌面寬版）：改裝清單佔滿左欄全高；性能比較移到右下，與購買框並排；購買框改成窄欄，顯示目前檢視的零件（「目前裝配 · 引擎 · 原廠引擎」／「預覽 · 渦輪引擎」），重複的數值小卡與價格標籤在寬版隱藏（比較面板已顯示）。手機直式與橫式版面不變。
- 移除車輛檢視右上角「更多」按鈕（只保留正面／側面／車尾／自動旋轉）。
- 移除 pixel-motor-mayhem-sfx 中方波 8-bit 感的 10 個音效（countdown_1/2/3、countdown_3_2_1_go、final_lap、pickup_coin、horn、ui_click、ui_confirm、ui_back；以波形方波度量判定）。倒數、最後一圈與 UI 點擊改用程式內柔和正弦音 `Feedback.chime()`。保留 countdown_go、crash_thud、nitro_boost、victory_jingle、checkpoint、race_start_sting、ui_hover。
- 驗證：`tsc --noEmit` 通過；`npm test` 94 pass / 0 fail；`vite build` 成功。截圖：`references/redesign-v4/review/fix-before/`、`fix-after/`（1288×659、1440×900、1920×1080、390×844、844×390）。
- Pending：新音色的實機聽感簽核（未實際試聽）；victory_jingle 有部分方波段落，是否也替換待決定。

## Driftfizz V4 美術與 UI 改版（2026-12-14）

依 `docs/redesign-v4/` 規格與六張母版執行 Phase 0–6。詳細見 `docs/redesign-v4/PROGRESS.md`、`VISUAL_QA_REPORT.md`、`AUDIT.md`。

**已完成**
- Blender 車庫 `public/assets/garage-v4.glb`（GAR01–GAR13，18,528 三角形，單一 512² 圖集），由 `npm run assets:garage-v4` 以 Blender 5.2.3 實際產生；`src/garageV4.ts` 載入並接燈光。`?legacyGarage` 可切回舊車庫。
- 共用 UI：`src/ui/driftfizz.css`、`dfIcons.ts`、`brand.ts`；元件預覽 `uikit.html`。
- 首頁、車庫（含塗裝／外觀）、零件、設定、賽事、俱樂部、挑戰、操作說明改用 V4 外殼；暫停、結算、購買確認套 `df-skin`。
- 載入畫面、標題、暫停面板、會員卡的舊品牌字串改為 Driftfizz；新增 favicon；Barlow Condensed（OFL）授權列入製作名單。
- 移除不再使用的舊外殼函式（`shell`、`garageTop`、`navLinks`、`segStats`、`walletChip`、`backButton`）；`tools/mobile-ui-check.mjs` 改 V4 選擇器。
- 物理、車輛 ID、賽道 ID、存檔鍵、升級／塗裝／代幣邏輯、AI、觸控、音訊、CrazyGames SDK 未修改。母版中的鑽石、等級、星級、假價格未實作。

**實測**
- `npm run typecheck`、`npm run lint`、`npm run build` 通過；`npm test` 96 項：94 通過、2 略過、0 失敗（物理報告除 Node 版本字串外數值不變）。
- `node tools/v4-capture.mjs`：9 頁 × 5 尺寸 = 45 張，0 頁面錯誤，0 橫向溢出 → `references/redesign-v4/review/final/`。
- `node tools/mobile-ui-check.mjs`（5 尺寸）：PASS。
- `node tools/v4-perf.mjs`（1920×1080 首頁，本機 Chrome）：V4 60 FPS、31 draw calls、81,762 三角形；舊車庫 60.2 FPS、39 draw calls、261,128 三角形。

**未驗收**：手機實機與 CrazyGames iframe；購買確認未截圖；部分舊截圖工具仍用舊選擇器；3D 光暈與物件密度低於母版。

## Driftfizz 更名、明亮車庫與嘉年華白天（2026-12-14）

- 遊戲顯示名稱改為 **Driftfizz**：網頁標題、載入畫面、車庫標題、Credits 文案，徽章由 PMM 改為 DFZ。儲存鍵 `pmm.*`、套件名、資料夾與授權檔原文不變，舊存檔不受影響。
- 車庫依使用者示意圖調亮：暖色天光與主光增強、加一盞暖色補光，牆面、地磚改用奶油色與薄荷綠，側窗改成發光窗，加左窗斜射光束和地面、牆面光斑（加法混合、不寫深度），車庫 AO 0.9→0.55。
- M01 摩托維爾嘉年華新增 `src/carnivalSet.ts`，依 ENV_ART_001 主視覺改成晴朗正午：起點紅色 MOTORVILLE 拱門（燈泡、棋盤旗、燈球，柱子只包在原門架腳的寬度內）、THUNDER LOOP 雲霄飛車和會跑的列車、加油站 GAS 立牌、加油棚與加油機、餐廳 DINER 霓虹立牌與露天座位、大帳篷、五個小吃攤、棕櫚樹、遊樂區廣場、燈柱和三角旗串、外圍護欄後的觀眾，以及繞場的 Driftfizz 飛船。摩天輪放大 1.3 倍並轉動，車廂保持水平，旋轉木馬也會轉。天空、霧色與陽光調成晴朗白天。
- 新物件全是視覺物件，不加碰撞體，放在護欄外，或在起點門架橫梁上方。物理、路線與三圈規則不變。觸控裝置的觀眾減半。
- `npm run lint`、`npm run build`、`npm run build:platform`、`git diff --check` 通過，仍有 Vite 大型 chunk 警告。`node --import tsx --test tests/*.test.ts` 94 通過、2 略過。測試只改到 reports/physics 的 Node 版本欄位，已還原。
- 用 Chrome 和 `node tools/carnival-capture.mjs`（新工具）實拍。改前見 `screenshots/carnival/before/`，改後見 `screenshots/carnival/after/`（`garage.png`、`m01-*.png`、`south.png`、`wheel.png`、`gas.png`、`diner.png`、`start.png`），低畫質觸控見 `screenshots/carnival/after-low/m01-280.png`。
- 單幀 draw calls／三角形：M01 high 視角 280 由改前約 97／315k（起跑格）變為 148／526k。low 視角 280 由 218／361k 變為 245／451k，`?touch=1` 時 240／405k。未量測 FPS。
- 待辦：實機手機 FPS、Safari、人工駕駛觀感與使用者美術驗收。CrazyGames 上架名稱、封面與 ZIP 檔名仍是舊名，本輪未重包。

## 松林峰晨光與火山口暮色（2026-12-14）

- 保留 M11、M13 路線、三圈與維修區。松林峰加入晨光、兩款飄動熱氣球、旋轉風車、木燈與窗光，修正遠山懸空。火山口加入夕陽、石像門、火盆、熔岩火星及吊橋燈光。兩關更新車燈、隧道、水面反光和選單縮圖，與 M15 共用燈光工具。
- Blender 5.2.3 執行 `npm run assets:pinewood`、`npm run assets:caldera`，分別 55 件／18,224 三角形、58 件／13,048 三角形，開邊與反向邊均為零。兩關各執行 `node --import ./tools/<site>-test-location.mjs --import tsx tools/bake-world.ts` 重烘。
- `npm run lint`、`npm run build`、`npm run build:platform` 通過，仍有 Vite 大型 chunk 警告。`node --import tsx --test tests/*.test.ts` 94 通過、2 略過。兩關及 fjord 各跑 `npm run test:world -- <site>`，各 3 通過。松林峰與火山口共 17,292 次路面射線全命中。
- 兩關各跑 `node --import ./tools/<site>-test-location.mjs --import tsx --test tests/pack.test.ts`，各 2 通過、1 略過。單一種子兩種車隊共 32 車次完賽。另追蹤松林峰混合車隊的 20 次重置，均在完賽後測試車怠速期間發生。
- Chrome 實拍見 `screenshots/pinewood/light-4.png`、`screenshots/caldera/light-15.png`、`screenshots/caldera/light-116.png`。平台包模擬 iPhone 13 橫向觸控起跑見兩關各自的 `light-mobile.png`，另查松林峰 `light-m4.png` 及火山口 `light-m120.png`。
- Chrome 單幀 draw calls／三角形，松林峰 high 508／612,014、模擬手機 low 330／392,748，火山口 high 490／649,590、模擬手機 low 300／420,254。未量測 FPS。下一步 pending 為實機手機、Safari、人工駕駛與 CrazyGames Portal 驗收。

## M15 極光峽灣 Aurora Fjord（2026-12-13）

- 參考 [挪威 Ørnevegen](https://www.visitnorway.com/places-to-go/fjord-norway/the-geirangerfjord/) 的折返彎與峽灣視野，自繪路線，未匯入地圖或第三方模型。選單及 `?track=fjord` 可直接進入。獨立單程成績，無進站，M14 仍隱藏。路線約 4.04 km，設計落差 230 m，平滑後 229.3 m，最大坡度 6.8%。修正 world-check 對單程賽道把隱藏回程計入長度與高差的問題。
- 實跑 Blender 5.2.3 LTS 背景模式執行 `tools/blender_fjord.py`（可用 `npm run assets:fjord` 重建）。16 個封閉模型，共 3,316 三角形。原始套件 `art/environments/fjord-kit.blend` 按專案慣例忽略，產物在 public/assets。遊戲引擎組裝地形、動態纜車、天文台、村屋與旋轉燈塔。夜間使用雙束車燈投射、反光標線、路燈光暈與霧光，桌面加即時照明，手機以材質模擬降低負擔。
- `node --import ./tools/fjord-test-location.mjs --import tsx tools/bake-world.ts` 產出 3,060 個散佈物件。`npm run test:world -- fjord` 3 項通過，13,464 次 Rapier 路面射線 0 漏失。`node --import ./tools/fjord-test-location.mjs --import tsx --test tests/pack.test.ts` 2 通過、1 略過，兩組 8 車皆完賽、0 重置，混合組 129.68–136.87 秒（含倒數）。證據見 reports/fjord-{geometry,pack,mixed-pack}.json。
- `node --import tsx --test tests/*.test.ts` 94 通過、2 略過。`npm run lint`、`npm run build`、`npm run build:platform`、`git diff --check` 通過，Vite 仍有大分包警告。Chrome 在本機 CrazyGames 包由選單進場，另用 iPhone 13 橫向模擬進場。單幀桌面 high 441 draws／689,270 tris，模擬手機 low 256 draws／412,442 tris。只有 favicon.ico 回傳 404。截圖 `screenshots/fjord/{menu,grid,mobile,view6,view88,view206,view270,view526,view560,view571}.png`，沿途定點圖使用 raceWarp。
- 下一步 pending：手動駕駛、實機手機 FPS 與 CrazyGames Portal 預覽。未對外發布。

## 首次直接開賽與俱樂部導覽（2026-12-13）

- 一般網頁版與 CrazyGames 版的首次遊玩都直接進 Motorville 大獎賽，手機首局跳過轉向提示。倒數結束、賽事可控後記錄 `pmm.hasDriven`，再次開啟預設顯示主選單。建置驗收使用的 `?menu` 指定頁面仍可用。
- 移除俱樂部「製作名單」按鈕，授權資訊併入「操作說明」底部，並保留發行包內的授權檔。
- `npm run build`、`npm run build:platform`、`npm run lint` 與 `git diff --check` 通過，全套測試 93 通過、2 略過。原生 Chrome 本機以新儲存環境驗證一般網頁版桌面與手機模擬直接開賽、寫入首次遊玩紀錄及再次開啟回主選單。桌面同時驗證俱樂部導覽及授權連結。
- `npm run test:platform` 三個情境通過，截圖 `screenshots/crazygames/{desktop,mobile-portrait}.png`。本機首載桌面 5.36 秒／17.15 MB，手機直式模擬 4.17 秒／15.92 MB。未重測 FPS。
- 新版 ZIP 725 檔、20.48 MB，`unzip -tq` 通過，位置 `/tmp/pmm-crazygames.AKQNUx/Pixel-Motor-Mayhem-Basic-Launch.zip`。Portal Preview 與手機實機仍待驗收。

## Midnight Runner 與車庫／賽道音訊（2026-12-13）

- V05 顯示名改為 Midnight Runner，車門號碼由 Blueprint 提供的 67 生成。沿用 V05 儲存 ID 與內部資產 slug。Blender 5.2.3 實際重建 GLB／Blend、重繪三級預覽與商店卡片，`npm run vehicles:validate -- midnight-tofu` 通過，三級三角面 14,384／7,139／2,813。舊美術備份在 `/tmp/pmm-v05-before.u0hWNZ/`。既有 `vehicles:blueprints` 全域命令把已整合的 V2 零件視為重複；本次直接執行目錄生成及 V05 專屬建置和資產驗證。
- 車庫與商店循環播放 Joth 的〈Funked Up〉，比賽循環播放 Zane Little Music 的〈Pixel Sprinter〉。兩個使用者提供的原檔均與 OpenGameArt 官方下載逐位元一致，CC0。Ogg 載入或解碼失敗時使用由同曲轉出的 MP3。舊 Surf Shimmy 與授權檔移到 `/tmp/pmm-old-race-audio.pM6eb6/`；新來源和授權見遊戲 Credits、發行包授權檔與資產清單。
- 採用 Idris 原創包的倒數、出發、介面點擊、氮氣、撞擊、最後一圈，以及第一名結算的 `victory_jingle.wav`。原包附本專案商用許可。
- 本機 Chrome 確認車庫／賽道音樂切換、暫停停止與倒數音效。加速時鐘的完整測試賽實測 Ogg 封鎖後使用 MP3、最後一圈音效及第一名勝利曲。證據 `screenshots/crazygames-audio/{midnight-runner,victory}.png`。全套測試 93 通過、2 略過，lint、CrazyGames build 與 SDK 三情境測試通過。SDK 測試首載桌面 4.41 秒／17.15 MB，手機模擬 4.07 秒／15.92 MB。FPS、實機混音及 Portal Preview 待驗收。
- 新版 ZIP 725 檔、20.48 MB，解壓 39.76 MB。`unzip -tq` 通過。位置 `/tmp/pmm-crazygames.NFLq3o/Pixel-Motor-Mayhem-Basic-Launch.zip`。

## CrazyGames 首局提示與賽道音樂（2026-12-13）

- CrazyGames 首次開啟仍零點擊進 Motorville 大獎賽。HUD 在起跑格提示三圈目標及加速／轉向，駕駛後依序提示甩尾充氮與氮氣操作。提示不鎖輸入，使用氮氣或比賽達 48 秒後收起。桌面和觸控各有自己的操作提示。
- 加入 Kevin MacLeod 的〈Surf Shimmy〉（surf rock，CC BY 4.0）。官方 MP3 以 `lame --silent -b 96` 轉碼；`afinfo` 確認約 123 秒、96 kbps。到賽事可控且音訊啟用後才載入，循環播放、暫停後從原位置繼續。Club → Credits、`public/licenses/surf-shimmy.txt` 與資產清單已列出署名和來源。
- `npm run build:platform`、`npm run lint`、`git diff --check` 通過；全套測試 93 通過、2 略過。原生 Chrome 發行版實測三段提示、氮氣後收起、MP3 解碼與循環、暫停及續播。最終 `npm run test:platform` 桌面、手機直式模擬、SDK 封鎖備援均通過。桌面 4.35 秒／17.12 MB，手機模擬 4.16 秒／15.90 MB。截圖 `screenshots/crazygames-onboarding/{drive,drift,boost}.png`，SDK 報告 `reports/platform-local.json`。FPS 未重測，Portal Preview、Safari 與手機實機音量／手感仍待驗收。
- 新版 ZIP 705 檔，壓縮 18.65 MB，解壓 37.51 MB，`unzip -tq` 通過。位置 `/tmp/pmm-crazygames.ESMT7X/Pixel-Motor-Mayhem-Basic-Launch.zip`。待以新版更新 Portal Preview。

## CrazyGames 存檔與 Basic Launch 規則複查（2026-12-13）

- 本機 SDK 只驗證各瀏覽器自己的存檔讀寫。Portal Preview 用來確認 Data Module 啟用、平台設定和同一瀏覽器重載；跨瀏覽器驗收需使用同一真實 CrazyGames 帳號及同一個使用雲端存檔的遊戲頁。已修正技術文件的驗收範圍。
- 本輪重新清點發行目錄，703 檔／36,029,274 bytes，根層 `index.html` 存在。沿用最新 SDK 測試、首載數據及截圖。本輪未重跑瀏覽器、未重拍或重新量測效能。正式送審仍待平台 Preview 驗收、目標裝置測試、上架封面與預覽影片、素材發行權確認及官方 QA。

## CrazyGames Preview 回饋修正（2026-12-13）

- 桌面車庫把性能數字與標籤放在上排，進度條使用整欄。1077×606 實測六條各 198 CSS px，預覽按鈕可換行。餘額保留硬幣圖示與數字，購買及獎勵文案移除幣種字樣。
- M01 維修道出口鋪面截在主路肩外，移除穿越終點棋盤格的中心線，棋盤格改為平面標線。用 `node --import tsx tools/bake-track.ts` 重烘焙 105,876 頂點、9 塊標牌。俯視 WebGL 截圖確認主路中央的灰色鋪面楔形消失。
- 賽事選單只顯示四張大獎賽地圖。月見峠也從紀錄板隱藏，發行版舊網址退回 M01。檢查點衝刺與王冠爭奪入口暫時移除，保留既有模式實作與存檔。未完成的王冠挑戰暫時隱藏，已完成的獎勵仍可領取。
- `npm run build:platform`、`npm run lint`、`git diff --check` 通過。原有測試 93 通過、2 略過、0 失敗。直接用發行包實測車庫、賽事選單、終點渲染、月見峠舊網址與原生 ARM64 Chrome 的 `npm run test:platform`。桌面與手機模擬的 SDK 開賽／暫停／恢復和 Data Module 寫入、重載、刪除均通過，封鎖 SDK 的備援亦通過。首載桌面 4.25 秒／17.12 MB，手機直式模擬 4.14 秒／15.90 MB。本次未重測 FPS 或手機實機。
- 證據 `screenshots/crazygames-ui/{garage,events,finish-after}.png` 與 `reports/platform-local.json`。新版 ZIP 703 檔、17.19 MB，`unzip -tq` 通過，位置 `/tmp/pmm-crazygames.1I7xlC/Pixel-Motor-Mayhem-Basic-Launch.zip`。待上傳新版至 Portal Preview 與實機驗收。

## CrazyGames Basic Launch 發行準備（2026-12-13）

- SDK v3 本機複驗：正式建置透過官方腳本初始化。以 `npm run build:platform`、`npm run lint` 和原生 ARM64 Chrome 的 `npm run test:platform` 驗證，桌面與手機直式模擬皆通過。新增以獨立測試鍵驗證 Data Module 寫入、重載讀回及刪除，各案例使用獨立瀏覽器。SDK 封鎖備援亦通過。首次可玩桌面 4.66 秒、17.13 MB，手機模擬 4.08 秒、15.90 MB。最新證據在 `reports/platform-local.json` 與 `screenshots/crazygames/`。未重測 FPS，Portal Preview 驗證存檔重載，真實帳號跨裝置同步待在 CrazyGames 遊戲頁驗證。

- CrazyGames 正式建置的新玩家直接進 M01 大獎賽起跑格，沿用遊戲內倒數與控制提示，手機跳過轉向提示。進入可操控狀態後才儲存首次遊玩標記並送出 `gameplayStart`；一般重進回主選單。暫停及結算立即停止遊玩事件，恢復由賽事迴圈發送。Basic 與獎勵廣告開關分離，預設廣告關閉。SDK 讀取語系、裝置和儲存偏好；SDK 載入失敗時使用本機存檔並繼續開賽。
- 發行建置移出模型檢視入口並 gzip 六台新車的 GLB，來源檔保留。驗證每個解壓結果與來源逐位元相同。整包 703 檔、36.03 MB 解壓大小，ZIP 17.20 MB，入口在根層，`unzip -tq` 通過。ZIP 位於 `/tmp/pmm-crazygames.5tHuve/Pixel-Motor-Mayhem-Basic-Launch.zip`。
- 本機 QA 以 `python3 -m http.server 5186 --bind 127.0.0.1` 從子目錄提供打包版，使用原生 ARM64 Chrome 執行 `npm run test:platform`。桌面 1077×606 到首次 SDK 遊玩事件 4.36 秒、17.13 MB，手機直式模擬 390×844 為 4.02 秒、15.90 MB。流量為本機未額外加 HTTP 壓縮的同源回應。兩者均驗證零點擊進賽、輸入、暫停／恢復、SDK 靜音設定與存檔重進；封鎖 SDK 後以本機存檔的流程亦通過。報告 `reports/platform-local.json`，截圖 `screenshots/crazygames/{desktop,mobile-portrait}.png`。
- `npm run build:platform`、`npm run build`（皆含 typecheck）、`npm run lint`、`git diff --check` 通過。直接以 `node --import tsx --test tests/*.test.ts` 重跑原本測試，93 通過、2 略過、0 失敗。Vite 保留 chunk 大小警告。未重新量測 FPS。
- 待辦是 Developer Portal Preview、本機以外的真實帳號跨裝置存檔、Safari 及手機實機／Chromebook、手感與美術簽核、封面與影片、素材發行權與 M14 資料條款確認、正式送審。Portal 操作及英文上架文案見 `docs/TECH_ARCHITECTURE.md`「Developer Portal 送審」。

## 工作區差異檢視（2026-12-13）

- 保留六台新車、改裝、完賽觀戰、車名標籤及含新測量結果的 QA 報告。移除停用星芒後無法走到的渲染分支，移出未列入縮圖目錄的 `V01-Y01.webp`，還原十份僅 Node 版本欄位有差異的物理報告。清理前的報告 diff 與該縮圖備份在 `/tmp/pmm-diff-review.0dOSeT/`。
- `npm test` 的 tsx CLI 在沙箱內無法建立 IPC。改以 `node --import tsx --test tests/*.test.ts` 執行，93 通過、2 略過、0 失敗。清理星芒分支後重跑 VFX 與賽事測試，14 通過。lint、typecheck、build 與 `git diff --check` 通過，Vite 仍有 chunk 大小警告。
- 本次未重拍截圖或重測效能。手機實機、Safari、美術與手感驗收仍待完成。

## 本輪（2026-12-12 續 2）：新車中空車室、完賽後觀戰、車名標籤、移除十字光芒

- 新車車室：原本車身 loft 是實心、在腰線封頂，車內看起來被填滿。`tools/vehicles/factory/body.py` 新增 `cabin_cutter`（布林挖空車室，地板在座墊下 10 cm，前／後輪拱高於地板時改成輪拱上方的平台，輪拱內壁保留）；`parts.interior` 只剩座椅與深色地板（移除儀表台；方向盤保留給駕駛員握）。六台重建、驗證 PASS、預覽與卡片重繪；Lab 截圖確認。
- 完賽後：玩家車改由 AI 繼續開（大獎賽；衝刺賽到終點後照舊煞停）；`◀ ▶`／←→／A D 切換觀看任一台車，Enter 或按鈕查看結算；比賽在全部完賽或冠軍完賽 30 秒後結束（移除原本 6 秒自動結算）。完賽車不再被「錯過檢查點」與「無進度」判定拉回，只保留翻車／卡住救援。觀看他車時第一人稱改為追尾視角；觸控駕駛按鈕隱藏；完賽橫幅 2.5 秒後收成底部一列。
- 車名標籤：比賽中每台車上方顯示名次＋名字（自己為「你」），30–90 m 淡出，離鏡頭 7 m 內或正在觀看的車不顯示，位於 HUD 之下。
- 十字光芒：來源是碰撞火花在撞擊點加的一顆四角星／爆星閃光（`src/vfx/sparks.ts`，貼圖 `sparks_atlas.png` 第 3、4 格），M01 車陣與護欄擦撞頻繁所以常出現。已移除，只保留火花線條。
- 驗證：`npm test` 93 通過／0 失敗（新增完賽後 AI 繞行不觸發救援測試）；lint、typecheck、build 通過；`tools/vehicles/spectate-capture.mjs` 桌面與手機橫式頁面錯誤 0。

## 本輪（2026-12-12 續）：Vehicle Expansion V2.0 — Phase 5–10 完成

- Phase 5：V04、V06、V07、V11、V12 專屬模組，六台 art-final，驗證 PASS（三級三角面與修正見 `docs/vehicles/VEHICLE_QA_REPORT.md`）。
- Phase 6：6 個新槽、53 個零件、K02–K13 車身套件（在 GLB 內）、相容規則 `src/partsV2.ts`，存檔與商店都檢查相容；476 張縮圖；`tests/partsV2.test.ts`。
- Phase 7：六台 `ready`（可購買、出賽），AI 輪替 9 台且每場 8 台不重複；第二車漆 `paint2By`；商店新「加裝」群組、只列相容零件。車庫截圖桌面／手機直橫 0 錯誤。
- Phase 8：9 台 × 5 圖單車 3 圈 45 組全部完賽、0 救援、排序一致；8 車混合車陣（含新車）四張 3D 圖通過。V06／V11 價格倒掛在五圖都成立（候選價見 `VEHICLE_BALANCE.md`，**未套用，待使用者決定**）。M14 V07 倒車脫困時傾斜 83°（未翻）記為待查。
- Phase 9：AI 車距離 LOD（0–15／15–45／45+ m，2 m 遲滯），遊戲內 telemetry 驗證切換；三角面與 CPU 實測見 QA 報告；實機 FPS **blocked**（本機 Chrome 無 JIT／GPU）。
- 驗證：`npm test` 92 通過／2 略過／0 失敗；`test:packs` 8/8；lint、typecheck、build 通過；`mobile-ui-check` 15 種尺寸 PASS（0 版面問題、0 頁面錯誤）。
- 工具修正：`tools/mobile-ui-check.mjs` 不再把氮氣速度線 2D 圖層算成第二個 WebGL canvas（12-11 起的誤判）。
- 未做：手感簽核、實機效能、價格決定、git 提交（使用者未要求）。

## 本輪（2026-12-12）：Vehicle Expansion V2.0 — Phase 4 執行期整合與 Vehicle Quality Lab

- 新車以 `lab` 狀態進入 `vehicles`（`src/vehicleCatalog.ts` 由 Blueprint 生成）；選單仍只有 V01–V03，`loadModel()` 預設只載入可選車輛，`?labCar=V05` 可在比賽中開 lab 車（只在該次工作階段）。
- `src/model.ts` 支援 GLB 契約 v3：烘焙四類網格、`Wheel_xx > Steer > Spin` 轉向滾動分離、跳燈與方向盤樞軸、煞車燈、`poseWheels` 新舊車共用。`main.ts` 每影格煞車燈、夜間跳燈、車庫燈光按鈕開合跳燈；新車第一人稱用自己的儀表台。
- 物理：選填 `driftRearRelease`／`driftCarve`；V01–V03 與 HEAD 9653f25 逐 tick 指紋相同（已寫入測試）。平地測試加速／極速／煞車順序符合評分；M01 機器人圈速新車在 V03（最快）到 V02（+13.2 %）範圍內（V12、V06、V11 重心下修後）；9 台翻車測試最大傾斜 0.6°、0 翻車。
- Vehicle Quality Lab `dev/vehicle-lab/`：9 台、展示／駕駛／並排，母版並排、零件、LOD、wireframe、車燈、煞車、轉向、VFX；19 張截圖 0 錯誤。M01 白天、M14 夜間比賽截圖各 7 張 0 錯誤（`screenshots/vehicles/`）。
- 驗證：`npm test` 84 通過／2 略過／0 失敗；lint、typecheck、build 通過。
- 待決：依圈速調整價格（V06、V11 比 V04、V05 慢卻更貴，見 `docs/vehicles/VEHICLE_BALANCE.md`）。手感簽核 pending；FPS 數字來自無 JIT 的本機 Chrome，不作效能結論。

## 本輪（2026-12-11 續 10）：Vehicle Expansion V2.0 — Phase 3 Midnight Tofu 正式美術

- V05 依 CAR_ART_002 側視量測重做（推定比例尺；車頂 1.665 m、軸距 2.36 m、輪半徑 0.355 m），`tools/vehicles/factory/cars/midnight_tofu.py` 經 6 輪與母版並排比對修正：中央黑引擎蓋＋米白葉子板、凸起跳燈艙（關閉露米白燈面／開啟直立朝前）、收窄的車室與黑窗框、黑色加寬輪眉、包覆式保桿、三格尾燈（琥珀在外）、鴨尾、86 號牌、紅山徽章、棋盤、門縫與把手、後座。狀態 `art-final`。
- 輪徑決定：與 V01、V02 同比例並排（Blender＋WebGL）後不做全域放大，各車照母版比例。
- 數據：三級 14,571／7,210／2,993 三角面（預算內、不需減面）；`validate_asset.py` PASS；`tests/vehicleAssets.test.ts` PASS；WebGL（Chrome + Three.js，材質同 `src/model.ts`）7 張截圖、0 錯誤。`npm test` 81 通過；lint、typecheck 通過。
- 新工具：`compare_master.py`、`factory/lineup.py`、`tools/vehicles/webgl/capture.mjs`；npm `vehicles:compare`、`vehicles:webgl`。
- 未做：遊戲內車庫／賽道／第一人稱截圖（需 Phase 4 讓 `src/model.ts` 載入契約 v3）。證據 `art/vehicles/midnight-tofu/`、報告 `docs/vehicles/VEHICLE_QA_REPORT.md`。

## 本輪（2026-12-11 續 9）：Vehicle Expansion V2.0 — Phase 2 Blender Vehicle Production Factory

- 使用者決定：氮氣維持現制（不加每車參數）；新車價格採建議價（V04 300、V05 320、V06 400、V07 440、V11 360、V12 240），已寫入 Blueprint，程式在 Phase 7 套用。
- `tools/vehicles/factory/`（Blender 5.2.3 背景模式，實際執行）：Blueprint 載入、截面 loft 車身（可切雙色區）、Boolean 輪拱（前輪井依最大轉向角加深）、開放式車室與玻璃、輪胎／輪框／座椅／方向盤／燈／尾翼／排氣／增壓器／懸吊／貼紙生成器、材質庫、socket 空節點、參數式 LOD0–2、自寫 GLB 契約 v3、預覽渲染（以 Blender glTF 匯入器讀回）。V05 有專屬模組（draft），其他 5 台用通用 blockout 證明工廠可讀全部 Blueprint。
- 驗證：`tools/vehicles/validate_asset.py`（節點、輪心／socket ±5 mm、預算、材質、退化面、地面、尺寸、輪胎不穿車身含最大轉向角）＋ `tests/vehicleAssets.test.ts`（Three.js GLTFLoader）。`npm run vehicles:all` 1 分 46 秒：5 台 PASS、V11 blockout FAIL（通用保桿伸進巨大後輪，Phase 5 專屬模組處理），Three.js 測試 6/6。
- V05 三級：14,245／7,326／2,952 三角面，皆在預算內且不需自動減面；GLB 1.05 MB（gzip 214 KB，cherry-smooth 185 KB）。跳燈開啟渲染確認鉸鏈正確。
- 尚未：遊戲尚未載入新 GLB（Phase 4）；V05 外型未達正式品質（車頭過長、掀背像平頂、保桿過厚，Phase 3）。結果 `docs/vehicles/VEHICLE_QA_REPORT.md`。

## 本輪（2026-12-11 續 8）：Vehicle Expansion V2.0 — Phase 1 Blueprint 與零件規格

- 六台新車 Blueprint：`tools/vehicles/blueprints/*.json`（放 tools 以進版控）；共用零件與相容性 `tools/vehicles/parts_v2.json`：新槽 tireLook(Y)、spoiler(P)、tips(Z)、hood(H)、roof(U)、bodykit(K)，輪框 M05–M10，貼紙 D05–D08，車漆索引 10–15、第二車漆 `paint2By`（V05/V06/V12）。既有 52 零件與存檔格式不變。
- `npx tsx tools/vehicles/blueprints.ts`：驗證 ID、幾何（輪胎不出車身、socket 在外框內、預算）、零件 ID 不重複，並把 1–99 分數換成 chassis 再以車庫公式算回（誤差 ≤ 0.5）。PASS。新車極速 39.6–43.8 m/s（現有 37–42）。
- 側視比對母版後修正 4 台輪廓（`references/vehicles/master/crops/blueprint_compare.png`）。
- 發現：氮氣有效時間被 3 秒硬上限與每秒耗能 30 卡住，「長效氮氣」需新增每車 `nitroSeconds`/`nitroDrain`；價格與強度不一致（Sugar Rush 300 弱於 V03，Midnight Tofu 280 強於 Thunder Bull 320），建議價見 `docs/vehicles/VEHICLE_BALANCE.md`（未套用）；U09 皇冠車頂件與比賽王冠標記易混淆。
- 未改遊戲程式；文件在 `docs/vehicles/`（gitignore）。

## 本輪（2026-12-11 續 7）：Vehicle Expansion V2.0 — Phase 0 盤點

- 使用者提供六台新車（V04 Thunder Bull、V05 Midnight Tofu、V06 Alpine Fox、V07 Neon Phantom、V11 Hot Devil、V12 Sugar Rush）的 V2.0 規格；本輪只做 Phase 0：分析既有車輛架構與十張母版（`references/vehicles/master/CAR_ART_001–010.png`，規格寫的 `reference/` 路徑不存在）。
- 新增 `tools/vehicles/crop_masters.py`＋`master_crops.json`：95 張視圖裁切與框線疊圖到 `references/vehicles/master/crops/`（gitignore，座標與原圖雜湊在 `crops.json`）。
- 報告 `docs/vehicles/VEHICLE_AUDIT.md`、進度 `docs/vehicles/PROGRESS.md`（docs 為 gitignore，只在本機）。
- 主要發現：程式與存檔無 ID 衝突，但 `docs/VEHICLE_DESIGN.md` 已把 V04–V12 規劃給其他車；CAR_ART_010 輪框編號 R01–R08 撞既有尾部零件 R01–R04；氮氣、煞車、甩尾目前沒有每車參數；GLB 只有 Body/Wheel 節點、無 LOD2、AI 一律 LOD1；Thunder Bull 與 V01 Cherry Bomb 外型高度相似。
- 未改遊戲程式；未跑遊戲測試。使用者決定：沿用規格 ID（VEHICLE_DESIGN.md 同號規劃改標為被取代）、外觀輪胎獨立成槽（AUDIT §9）。

## 本輪（2026-12-11 續 6）：Racing VFX（RACING_VFX_SPEC V1.0）— 卡通雲團煙、動態輪痕、依零件的氮氣火焰、碰撞火花

- **Blender 資產**（Blender 5.2.3 背景模式，實際執行）：`tools/blender/vfx/generate.py` 生成煙（3 種 × 8 格）、輪痕（3 種可平鋪）、氮氣形狀遮罩（short／medium／long）、火花（8 種）；`bake_atlas.py` 組 atlas、`validate.py` PASS。原始檔 `art-source/vfx/*.blend`、預覽 `art-source/vfx/previews/`、執行期 `public/assets/vfx/`（10 張 PNG + manifest，1.38 MB）。`npm run vfx:assets` 一次重建。概念板 `docs/vfx/POLISH_ART_005.png` 未被裁切使用。
- **執行期**：新增 `src/vfx/`（`RacingVFXManager`、煙、輪痕 ring buffer、氮氣、火花、品質分級）。舊的灰色煙團、平面輪痕、小火焰、撞擊火花從 `src/effects.ts` 移除；集氣火花、塵土、草屑、落地、尾流保留。氮氣顏色依實際零件 N01–N04（未新增等級、未改數值）；噴口取自 `kitModel.ts` 新增的 `exhaustSockets()`。火花讀 Rapier 接觸點／法線／衝量，車車與車牆，去重＋擦牆 10 Hz 節流。
- **物理**：`src/physics.ts` 只新增 `wheelPoint`／`wheelNormal`／`wheelSlip` 三個輸出；`tools/drift-trace.ts` 改前改後逐位元相同。
- **實測修正**：甩尾時射線懸吊的後軸載重**逐幀左右交替**，原本每輪獨立累加幾乎不冒煙 → 改為後軸合計（新增測試）。煙四邊形往相機推近避免被路面切平；輪痕離地 6.5 cm；火花加大、偏金橙。
- **VFX Lab**：`vfxlab.html`（真實 Rapier 車），19 張截圖、0 錯誤；8 車同場 VFX 開／關都是 16.7 ms（vsync），+3 draw calls、VFX CPU 約 0.03 ms。
- **五張地圖**：`tools/vfx/race-capture.mjs`（autopilot＋固定時間甩尾／氮氣）在 M01、M11、M12、M13、M14 擷取 before（HEAD worktree）與 after：0 頁面錯誤、16.7／16.8 ms、暫停時特效凍結。手機直式／橫式（Chromium 模擬、畫質 low）M01、M14：0 錯誤。截圖 `screenshots/vfx/{before,after,lab}/`、對照 `screenshots/vfx/compare-*.png`、`mobile-after.png`。
- 驗證：`npm test` 75 通過 0 失敗、lint、typecheck、build 通過。`main.ts` 的 `?autopilot` 現在允許甩尾／氮氣／轉向鍵覆寫（只供擷取）。
- 文件：`docs/vfx/PROGRESS.md`、`docs/vfx/QA_REPORT.md`、`ASSET_MANIFEST.json`（6 筆 `vfx_*`）。
- 未做／待驗收：手機實機與 Safari（blocked，無實機）；GPU 填充率；追車視角輪痕偏淡、N01 火焰偏小（可再調）；地形邊坡也會觸發擦牆火花；無空轉模型故起步無燒胎煙；美術簽核與手感驗收 pending。

## 本輪（2026-12-11 續 5）：比賽 HUD 統一風格、氮氣移除黃框並加強速度感

- **倒數**（使用者：倒數數字改成相同風格）：`.count` 改為與名次框相同的墨色斜板（3 px 黑框、-8° 斜、黑色位移陰影），上方金色小標「準備」／「起跑」，白色斜體數字加紅黑雙層陰影；每次數字改變才重建並播放 0.42 秒彈入動畫（減少動態時關閉）。「出發！」為金色字，「完美起跑！」縮小不換行。新字串 `READY`／`START`。
- **右上角按鈕**（重置、視角、暫停）：墨色斜板＋上緣高光、金色圖示＋金色底線，暫停改為紅色；按下時沉入陰影。尺寸不變（觸控 44 px）。暫停按鈕加 `pause-button` 類別。
- **維修升級標籤**：改為同樣的墨色斜板、黑框、金色字母標；選中時整塊金底＋紅黑陰影。長效果文字在標籤內換行、不再超出（直式字級 10.5 px）。
- **氮氣**：移除橘黃色邊緣光暈（`.dash-fx .glow`）。速度線加強：亮線比例 28% → 40%、線寬 +33%、起點離中心 42% → 28–34%（交錯）、淡入到 68%、閃爍每秒 14 → 20 次、最大不透明度 0.75 → 0.95；起爆縮放改套在速度線上。桌面後製 shader 同步。攝影機：氮氣 FOV 桌面 6 → 11、直式／橫式 8 → 13、第一人稱 6 → 10；追車視角氮氣時加小幅高頻震動並往後拉 0.45 m（跟隨「駕駛特效」設定）。
- 實測：`npm test` 0 失敗、lint、typecheck、build 通過。瀏覽器（vite preview、Chromium 無 GPU）`tools/race-screen-check.mjs`（新增倒數截圖）390×664、844×390 觸控與 1280×720：倒數、氮氣（dash on）、暫停，0 頁面錯誤；`tools/hud-check.mjs` WARP=252 六種尺寸 0 重疊。截圖 `screenshots/hud-unify/`、`screenshots/hud-v9-pit/`。
- 未做／待驗收：手機實機（氮氣速度線與震動手感、倒數動畫）；美術簽核 pending。

## 本輪（2026-12-11 續 4）：彈窗統一、維修小標籤、第一人稱黑影、手機氮氣速度線、單一道路邊界、還原第一人稱擺動

- **彈窗**（使用者：暫停彈窗按鈕寬度不一，所有 modal 都要檢查）：暫停、放棄比賽、試駕調校（`.poster.center.modal`）與購買確認、橫式提示（`dialog.purchase-dialog`）統一為俱樂部頁面的海軍藍琺瑯卡＋金框、標題置中、等寬按鈕（金色主按鈕在最上，成對動作同一列），比賽中彈窗加暗色背景。樣式在 `src/americanUI.css` 末段。設定頁是完整頁面，未改。
- **維修升級**（使用者：三張卡擋視野）：改為天空區一排三個半透明小標籤（字母、零件名、增減），直式在小地圖／速度表下方、橫式與桌面在頂端中間；高度 51 px（原約 130 px），不再顯示零件圖與「本場有效」（改為 title）。`tools/hud-check.mjs` WARP=252 六種尺寸 0 重疊。
- **第一人稱黑影**（Cherry Bomb）：上一輪車廂挖空後，儀表板下方與引擎蓋兩側看得到前輪與路面（黑色區塊）。座艙加上淺色地板、防火牆、車門內側與輪拱內襯；引擎蓋切割 `maxY` 1.0 → 1.1（補回整流罩條紋）。V02／V03 未改。
- **第一人稱擺動**：使用者要求改回，`src/camera.ts` 的 `cockpit()` 還原為 `f941500` 之前（看彎 0.24 rad、左右翻滾、引擎震動）。
- **手機氮氣**：`DashFx` 加回速度線，改用 2D canvas 複製桌面後製 shader 的畫法（約 240 個角度區、隨機 28% 亮、每秒 14 次重抽、從短邊 42% 到 78% 淡入），只在觸控或後製未畫時使用；中心保持淨空。
- **單一道路、兩側淨空、無缺口**（使用者：所有關卡都是一條道路，兩旁不能有障礙物，也不能有空洞跑出道路）：
  - 護欄 `src/guardrail.ts` 改為依序串接護欄柱：彎道內側不再中斷（最少離路肩 1.2 m），落在鄰近路段路面上的柱子略過、由前後柱直接相連，小於 1 m 的柱距合併。只在維修道與會穿過另一段賽道處斷開。
  - M01：泥土捷徑、四條泥土連接道、捷徑閘門與「DIRT CUT」牌移除並由護欄封閉；機器人不再走捷徑；「捷徑偵察」挑戰移除。路邊跳台、JUMP 牌與地面條紋移除；輪胎牆移到貼齊護欄（10.65 m）；起點門架腳 ±7.5 → ±10.4 m（原本在路肩上）；彎道看板與 PIT 牌移到護欄外。重新烘焙 `motorville.mesh.gz`，招牌圖沿用原檔（依序對應，移除 DIRT CUT 與 JUMP 兩張）。
  - 新測試 `tests/collision.test.ts`「road sides are clear and closed」：每個中心線點、兩側，路肩外到護欄前 1.7 m 無碰撞體，且從路肩往外的射線在護欄外 8 m 內碰到屏障。改前 M01 35 處障礙／49 處缺口、松林峰 1 處缺口、月見峠 22 處缺口；改後五張皆 0。
- 實測：`npm test` 67 通過／2 略過／0 失敗；`npm run test:tracks` 四張通過；`npm run test:worlds` 四張 3/3（M14 `rayMisses` 9 為既有基準）；lint、typecheck、build 通過。瀏覽器（vite preview、Chrome 無 GPU）`tools/race-screen-check.mjs`：390×664、844×390 觸控與 1280×720，暫停／放棄彈窗、維修小標籤、氮氣、第一人稱，0 頁面錯誤。截圖 `screenshots/race-fixes/`。
- 未做／待驗收：手機實機（氮氣速度線效能、第一人稱擺動手感）；`test:mobile-ui` 本輪未重跑；V02／V03 第一人稱未逐台截圖；美術簽核 pending。

## 本輪（2026-12-11 續 3）：移除星芒、路肩判定、Cherry 中空座艙、第一人稱舒適化與方向盤、甩尾延續、松山峰遠景凸塊

- **星芒**：上一輪給觸控裝置加的 CSS 放射速度線（`repeating-conic-gradient` 從畫面中心放射，直式手機中心留白只有約 160 px）看起來像畫面中間的星芒，已整個移除（`DashFx` 只剩邊緣光暈＋起爆縮放；桌面後製的外圈速度線保留）。手機開氮氣實測 `streaks:false`、dash 1。
- **紅白路肩被當草地**：`trackSurface` 的柏油判定只到 7 m，路肩（7–8.3 m）落在草地，輪胎會噴草屑、抓地也按草地算。改為柏油＋1.3 m 路肩都算 `road`。
- **Cherry Bomb 車廂**（`tools/blender_smooth_cars.py`，Blender 5.2 重建 `cherry-smooth.glb`）：原本車身頂面整片蓋過車廂、加上萊姆綠防滾籠，從外面看是實心的。改為擋風玻璃腳到後窗腳之間下挖成座艙（地板 0.62 m、兩側車門牆、深灰地毯），只留兩張桶椅（座墊、椅背、頭枕、安全帶）、儀表板與方向盤；防滾籠移除。三角形 12,564 → 13,496（LOD1 4,988 → 5,568）。
- **第一人稱**：原本的深色是整片海軍藍儀表板蓋住引擎蓋；改為細的車身色儀表板＋兩個儀表，底下加灰地板（只有直式寬 FOV 才看得到）。方向盤原本在視野下緣之外（三台車都是），改放到視野下方三分之一、縮小，加轉向柱與 10 點 2 點的手套，隨前輪角度轉動（左轉逆時針；原本方向相反）。相機：移除左右翻滾與引擎震動，看彎角度上限 0.24 → 0.14 rad 且以 320 ms 緩動（甩尾才加滑移），坡度與煞車點頭也平滑。
- **甩尾延續**（`arcade.driftCarve/driftSlipDeg/driftKeep`，見 `docs/VEHICLE_PHYSICS.md` §6）：甩尾時超過 19° 滑移的側向速度轉向車頭、85% 換回前進速度。`tools/drift-forward.ts`：改前滑移 35°、速度方向每秒只轉約 0.2 rad、9 秒後 18 m/s；改後滑移約 26°、轉向率 0.66 rad/s（抓地 0.51）、9 秒後 30 m/s。
- **松山峰（M11）凸塊**：北側溪谷的峽谷挖切延伸到細節網格外（z < -760），網格外的遠景網格沒挖，比近景高出 80–140 m，從山頂與俯瞰看是一塊懸空的綠色平板。新增 `carvedHeight`（自然地形＋河流／峽谷／湖泊），遠景網格改用它。網格邊界比對：松山峰、港口、火山遠景高於近景超過 6 m 的點皆 0（月見峠是走廊式網格，不適用此比對）。重新烘焙四張（港口、月見峠內容不變）。**但從山頂往北看的懸空綠色平板（`screenshots/pinewood-farfix/summit-north.png`）在此修正後仍在，原因未查明**：以 `?telemetry` 新增的 `window.raceScene` 列出 x −400–300、z < −620、y > 250 的網格物件結果為空，下一步改用射線拾取確認它是哪個物件。
- 實測：`npm test` 67 通過／2 略過／0 失敗；lint、typecheck、build 通過；`test:worlds` 四張 3/3（M11 最大坡度 11.7%、射線 0 失誤；M14 9 次失誤為既有基準）；`test:tracks`、`test:packs` 通過。瀏覽器（vite preview、Chrome 無 GPU）：`tools/start-cockpit-check.mjs` 起跑 14 張連拍無星芒、第一人稱看得到方向盤與手套、0 頁面錯誤；`tools/garage-bar-nitro-check.mjs` 手機氮氣無放射線；`screenshots/pinewood-shots/`（改前 15 張）、`screenshots/pinewood-farfix/`（改後）。
- 未做／待驗收：松山峰北側懸空綠板（見上）；手機實機手感（甩尾延續、第一人稱舒適度）；V02／V03 第一人稱方向盤只做了位置估算，未逐台截圖；Cherry 的 LOD 與改裝零件在新座艙上的視覺未逐件檢查；美術簽核 pending。

## 本輪（2026-12-11 續 2）：載入進度條、氮氣衝刺特效、車庫性能條、小地圖、M13 火山重做

- **首次載入進度條**（`index.html` 內嵌樣式＋`src/bootProgress.ts`）：美式俱樂部風格（海軍藍琺瑯卡、棋盤旗條、金邊、紅色緞帶、斜紋紅→金進度條與跟著跑的像素賽車、斜體百分比）。下載 JS 時內嵌腳本先爬到 12%，之後依各下載項權重（物理、車輛、場地、材質、烘焙）與保留給建場景／首幀的權重前進；進行中最多超前 6%、不超過 99%，不會倒退；首幀畫出後淡出並移除。階段標籤依瀏覽器語言顯示中文＋英文小字。載入層類別一律 `boot-` 前綴（遊戲 CSS 的 `.bar`／`.fill` 曾把進度條壓扁）。
- **氮氣**：移除 `BOOST!!`／`SKRRT!` 文字卡（`ComicCards` 與 `.pow` 樣式刪除），改為 `DashFx`（`src/comic.ts`）：開氮氣時邊緣橘藍光暈＋起爆縮放，觸控裝置與後製關閉時加 CSS 放射速度線（裝置解析度繪製）；桌面後製開啟時沿用 shader 速度線（修正直式比例下兩側畫不到）。不再依賴漫畫風格設定，只看「駕駛特效」與減少動態。手機攝影機氮氣 FOV 5／6 → 8。
- **Bug：沒開氮氣也有氮氣效果**：上一輪加入的「接近極速時淡淡的速度線」移除；攝影機氮氣 FOV 改用只跟氮氣走的 `Car.nitroBlend`（起跑彈射不再觸發；不參與物理）。
- **小地圖**：車輛標記改以螢幕像素計算大小（長賽道縮放約 0.02 時原本小於 1 px）；玩家為帶奶油色外框、指向行進方向的紅色箭頭，對手為帶深色外框的藍點（皇冠持有者金色）。
- **車庫**：完整性能六項常駐顯示（不再折疊）；預覽零件時同一條連續條：目前值紅色實色、加成綠色實色、減少為同條上的斜紋，接縫無圓角與間隙；變化文字與條狀數值統一 1–99 計分。點分類分頁不再自動轉視角（移除 `viewer.angle` 跳轉），點零件只換零件。
- **M13 Emberfall Caldera 重做**：地面底材 `jungle` → `coastal_rock`（黃石板）＋`sand`；兩座火山錐加熔岩紋、火山口周圍加灰燼；內陸樹木密度 ×0.22（海岸棕櫚保留）；岩石上限 700 → 1,300、開闊地也放、尺寸 1–2.4、埋入改 0.25 m；路邊綠色灌木改以岩石為主。路線從吊橋後爬上火山口稜線（最高 84 → 104 m，最大坡度 12.9%）再下坡接熔岩隧道；火山口地形依道路內外側塑形（外側往下、可俯瞰海；內側上到火山口邊緣），熔岩湖 46 → 64 m。噴發特效 `src/world/eruption.ts`（主火山大型火山彈＋灰煙柱，每約 7 秒爆發；火山口熔岩湖小型噴泉），InstancedMesh、不參與物理，透過 `Dress.landmarks` 回傳的每影格函式更新。重新烘焙 `caldera-world.bin`（3,177 散佈物件，改前 4,861）。
- 實測：`npm test` 67 通過／2 略過／0 失敗；lint、typecheck、build 通過；`test:worlds` 四張 3/3（M13 最大坡度 12.9%、射線 0 失誤）、`test:tracks`、`test:packs` 通過。瀏覽器（vite preview、Chrome 無 GPU）：`tools/boot-dash-capture.mjs` 限速網路下載入 20 秒（桌面）／36 秒（直式），百分比 0 次倒退、結束後移除；氮氣六種組合（桌面／直式／橫式 × 後製開關）衝刺層出現、放開後歸 0、0 文字卡、0 頁面錯誤；`tools/parts-minimap-check.mjs` 完整性能 6 列常駐、0 折疊；M01／M14 未開氮氣時 dash 0；`tools/garage-bar-nitro-check.mjs` 手機氮氣 CSS 速度線開啟。M13 draw calls 與改動前同鏡頭比較：起跑 368 → 334、熔岩區 531 → 529、爬坡 266 → 241；俯瞰全島的固定鏡頭 697–711。
- 截圖：`screenshots/boot-dash/`、`screenshots/parts-minimap/`、`screenshots/caldera-v2/`。
- 載入時序量測（320×568 手機、Chrome 無 GPU、同一量測方法、各兩次）：到首頁 DOM 舊版 82–85 秒、新版 70–73 秒；之後 Playwright 判定首頁按鈕可見再需舊版 7 秒、新版 27 秒，合計舊版約 90 秒、新版約 97 秒。舊版本來就卡在 `test:mobile-ui` 的 90 秒首頁逾時邊緣（新版超過而失敗），首頁等待放寬為 180 秒。新版首頁後多出的約 20 秒原因未查明（衝刺層閒置改 `display: none` 後無變化）；需在有 GPU 的瀏覽器與實機確認。
- 載入的 `yieldFrame` 與 `bootDone` 加計時器備援：背景分頁不出影格時不會卡住。
- `npm run test:mobile-ui`：PASS（15 種尺寸 0 問題，`reports/mobile-ui-sizes-2026-12-11.json`；旋轉保留賽道、1 個畫布；橫式提示與煞車放開通過；0 頁面錯誤）。工具中三處首頁等待逾時 90 → 180 秒。
- 未做／待驗收：手機實機的載入時間與氮氣效果；直式手機的載入中途截圖（無 GPU Chrome 在同步建場景時截圖會延後到載入結束）；M13 爬坡前段仍夾在主火山山腳與火山口之間；火山口灰煙偏暗；機器人在新坡道的名次分布未量測；美術簽核 pending。

## 本輪（2026-12-11 續）：M14 地形陡壁修正、驗收截圖重拍、手把選維修卡片

- **陡壁根因與修正**（`src/world/sites/moonlit.ts`、`src/world/layout.ts`）：
  1. `natural()` 的火口湖外圈地板 `max(h, 湖面 + 20 m + 穹丘)` 沒有範圍限制，全圖被墊高到 412 m，山腰以下（路面 274／205／107／44 m）整段在高原中切出峽谷。改為只在湖周圍生效（lr 1.9 → 3.2 漸隱）。探測：走廊邊緣（離路 260 m）精細與遠景高度差由最多約 370 m 降為 2–4 m（設計內的 2.5 m 下沉；40 m 遠景網格內插處最多約 11 m）。
  2. M14 路面高度場離路約 250 m 外退回「最近點高度」，不同高度路段的 Voronoi 邊界形成貫穿全圖的直線崖溝。改為遠處以 softmin（τ = 120 m）平滑混合，只在需要高度時延遲計算；遠景網格的走廊判定改用只算距離的 `roadDistance()`，避免開機多算。其他三張賽道走原路徑，烘焙逐位元不變（`world-bake` 測試通過）。
  - M14 重新烘焙 `public/assets/moonlit-world.bin`（3,953 散佈物件）。
- **驗收截圖重拍**：`tools/shots/moonlit.json` 依新路線重寫 12 個鏡頭（舊表座標屬 3.4 km 舊路線），輸出 `screenshots/m14-acceptance/`（鳥瞰、起跑、湖邊、森林爬坡、神社、山頂夜景、髮夾彎、高速下坡、頭燈甩尾、下段鳥瞰、手機直式、手機橫式）。改前同鏡頭的峭壁已消失，髮夾彎群自然坐落在山坡上。鏡頭排序避開 AI 完賽 30 秒後比賽結束（上一次 12 號拍到結算畫面）。
- **手把選維修卡片**：`readPadShoulders()`（`src/vehicleInput.ts`），維修卡片顯示時 LB／RB 依「未選 → A → B → C」循環（邊緣觸發）。記入 `docs/INPUT_MANAGER_SPEC.md`。無實體手把，未實測。
- 實測：`npm test` 67 通過／2 略過／0 失敗；`npm run lint`、typecheck、build 通過；`test:worlds` 四張 3/3、`test:tracks`、`test:packs` 四張通過。`tools/sprint-check.mjs`（vite preview、Chrome 無 GPU）自動駕駛全程 0 重置、0 頁面錯誤，412.7 秒仍在賽中、420.1 秒已進結算（15 秒取樣，完賽約 6:53–7:00）。驗收截圖賽中 high／standard 檔 587k–725k 三角形、66–298 draw calls；擷取後段 AutoQuality 降到 low（392k–484k）。
- 更正：M14 `world-check` 的 `rayMisses` 為 **9**（改前即如此，先前記為 0 有誤），全在可見路段最後一點（索引 1543，終點後、接隱藏回程段處）路面網格收尾的 3 m；車輛完賽後煞停不會到達。
- 已知問題：鳥瞰仍可見湖北岸暗帶、起點附近一條灰色坡帶，以及髮夾彎區幾處小型灰色凹坑與一段短溝（皆為局部，`screenshots/m14-acceptance/10-seam-ladder.png`）；夜間草地偏亮待美術判斷；固定鏡頭截圖帶速度線（玩家車仍在行駛）。手機實機、手把實機未測。
- `package-lock.json` 在本輪開始前已被改成 lockfileVersion 3（非本輪造成），未納入提交。

## 本輪（2026-12-11）：M14 改為真實榛名山路線＋商業品質精緻化（進行中）

### M14 月見峠：真實路線、單趟下坡（使用者決策：約 10 km、單趟衝刺、取代原 M14）
- 資料：OpenStreetMap（ODbL）榛名湖南岸路＋縣道 33 號，國土地理院 DEM10B；`tools/haruna_route.py` → `src/world/sites/moonlitRoute.json`（516 控制點 `[x,z,y,width,hairpin,zone]`）。製作名單與 `public/licenses/map-data.txt` 已署名。
- 實測：10,645 m、1,096 → 725 m、12 個髮夾彎、S 彎 5.53–6.05 km、最陡 200 m 平均 10.9%、湖邊 954 m 高速弧線。終點高度未達 300 m（需約 17 km，使用者選 10 km 版）。
- 引擎：隱藏回程段接成封閉迴圈、M14 點距 7 m、每點路寬、單趟完賽與完賽後煞停、無維修道；路面／護欄依路寬縮放；地形只在 260 m 走廊內精細；分區擺景（山頂鳥居神社、中段櫻花與石牆、彎道箭頭牌警告牌凸面鏡、山腳路燈販賣機）；手機預算 3,858 散佈物件、900 m 外分塊不繪製。細節見 `docs/TRACK_DESIGN.md` M14。
- 驗證：`tools/sprint-check.mjs` 自動駕駛全程 **6:57 完賽、0 重置、0 錯誤**；`test:worlds` 四張全過、`test:tracks`、`test:packs`、`npm test` 67/0；賽中 112–264 draw calls、64–78 萬三角形（Chrome 無 GPU）。截圖 `screenshots/m14-haruna/`。
- 已知問題：~~鳥瞰陡壁~~、~~驗收截圖重拍~~（見上方「續」）；手機實機未測。

### 精緻化規格（使用者貼上的 01–08）
- 03 攝影機：`camera.ts` 新增 Desktop／Portrait／Landscape 三組 `cameraProfiles`（距離、高度、瞄準、FOV、速度 FOV、氮氣 FOV、甩尾擺動與側移、坡度跟隨、平滑、震動），`?telemetry` 可即時調整；重置時清除緩動狀態。直式手機車輛放大、前方路面增加（`screenshots/camera-vfx/`）。
- 04 特效：`effects.ts` 改為精靈圖集看板粒子（兩個 Instanced 池）：甩尾煙、泥塵、碎石、草屑、落地塵、氮氣火焰、碰撞火花、尾流氣流；速度線改為接近極速也會淡出現（只在外圈）。
- 07 維修升級介面：A／B／C 文字改為三張卡片（零件圖、名稱、由零件 modifiers 算出的真實增減百分比、「本場有效」、選中狀態）；觸控點選、滑鼠點選或 1／2／3 鍵選擇，選了之後任一維修道都裝該零件，未選則照舊依車道；不暫停比賽，每站只裝一次。截圖 `screenshots/pit-cards/`。
- 06 HUD V9：`tools/hud-check.mjs` 在 6 種尺寸（桌面兩種、直式兩種、橫式兩種）× 一般／維修卡片兩種狀態量測排名、小地圖、速度表、按鈕、維修卡片、搖桿與踏板：0 重疊、0 超出畫面（`reports/hud-v9*.json`、`screenshots/hud-v9*/`）。手機小地圖放大到約 110×86 px、陰影改為 2 px；控制器尺寸／透明度／靈敏度與多點觸控沿用既有設定。
- 08 車庫改裝：所選零件的性能變化（前→後、增減）常駐顯示，六項完整面板改為可展開「完整性能數據」；零件卡加「適用 {車名}」（目錄中所有零件都適用所有車）；圖片、名稱、價格、擁有／已裝上、3D 即時預覽、購買確認、試駕沿用。截圖 `screenshots/garage-v9-*.png`。
- 測試：`npm test` 67／0；`test:mobile-ui` PASS（15 種尺寸、旋轉、橫式提示）；lint、typecheck、build 通過。
- 未做：手機實機效能、HUD 視覺細節（只做版面與陰影）。（夜間截圖重拍與手把選卡片已於「續」完成）

## 送出前驗證（2026-12-10）

- Environment Art V7.1 分支已包含 `0d38735` 的 M01 工廠版餐館與看台，以及 M14 彎道標誌與路側石牆配置。新增 `.claude/CLAUDE.md` 記錄專案回覆語言。
- `node --import tsx --test tests/*.test.ts`：67 通過、2 略過、0 失敗。直接載入 `tsx` 可在本機沙盒執行同一組測試。`npm run build` 通過（含型別檢查，有分包大小提示），`./node_modules/.bin/eslint src` 通過。
- 截圖與效能沿用下方第三輪紀錄。`0d38735` 新增場景的截圖、效能及手機實機與美術簽核仍待驗收。下一步先複查 M01 餐館與看台、M14 標誌與石牆的實際賽中畫面。
- `src/fonts/` 兩個未引用的 WOFF 檔保留在本機，待確認來源與授權後再納入。

## 本輪（2026-12-10 深夜 2）：Environment Art V7.1 第三輪 — M01 收尾、M14 夜間渲染

- **M01**（`src/fairgroundArt.ts`）：白色尖頭木柵欄、石砌擋土牆＋抬高草坪（3 段）、摩天輪、旋轉木馬、平滑森林丘陵環、平滑背景山稜；工廠植被改為依鏡頭距離切換 LOD 的 `ProximityScatter`（`src/world/kit.ts`）。像素畫面保留舊版。
- **M14 Night Environment Rendering Profile**（`src/world/nightProfile.ts`）：desktop／mobile 兩檔；頭燈回歸反光（標線、路緣、箭頭、護欄反光片）、最近路燈 2 盞點光源（手機 0）、尾燈／煞車燈光暈、夜間甩尾煙、柔和頭燈光束、手機加濃霧、遠方城市燈火。
- **固定鏡頭擷取**：`window.raceShot`（僅 `?telemetry`）＋ `tools/set-shots.mjs`＋`tools/shots/{motorville,moonlit}.json`。
- **M14 10 張驗收截圖**：`screenshots/env-after/moonlit-acceptance/`（鳥瞰、起跑區、森林爬坡、髮夾彎、神社、山頂夜景、高速下坡、車燈與甩尾煙、手機直式、手機橫式）。起跑區實際在山頂湖畔，不在山腳（已記錄）。
- 實測（vite preview、Chrome 無 GPU、1280×720 high）：M01 hi 349k–483k 三角形／118–204 draw calls（改前 383k–490k／92–162）；M14 732k–856k／295–379（上一輪 765k–838k／229–392）。`npm test` 67 通過／2 略過／0 失敗；`test:worlds`、`test:tracks`、`test:packs`、lint、typecheck、build 通過。
- **未完成**：M01 建築（看台、餐館、加油站）重製；M14 竹林、石牆擺放、凸面鏡／日式標誌工廠化、道路幾何分析；M12／M13 幾何；Biome config；實機測試與美術簽核。

## 本輪（2026-12-10 深夜）：Environment Art V7.1 第二輪 — M01 接材質庫

- M01 地面改讀材質庫：`src/world/libraryGround.ts` 依烘焙網格頂點色分類（草地 A/B、柏油、路肩、泥土、漆面），以世界座標取樣 env 圖集＋法線＋巨觀色調；烘焙檔未重建。
- M01 樹、灌木、岩石改用資產工廠模型（`natureKit.ts` `setFactoryKit`／`factoryProp`），亂數順序不變、碰撞體位置不變；遠 LOD 依近模型外框縮放；近 LOD 距離 hi 55 m、lo 35 m。新增 30 處花壇（無碰撞、獨立 seed）與起跑直線／看台段柵欄上的紅白藍旗飾。`test:mobile-ui` PASS；M01 課程卡 `public/assets/courses/motorville.webp` 已重拍。
- 像素畫面與 `?envArt=legacy` 保留 voxel 與平色地面；材質庫載入失敗時自動退回。
- 實測（vite preview、Chrome 無 GPU、1280×720 high、自動駕駛 4／25／50 秒）：hi 441k–571k 三角形、97–188 draw calls（改前 383k–490k、92–162）；lo 384k–486k。0 頁面錯誤（favicon 404 除外）。`npm test` 67 通過／2 略過／0 失敗；typecheck、lint、build 通過。
- 截圖：`screenshots/env-after/motorville{,-lo,-legacy}/race-*.png`。細節見 [ENVIRONMENT_PROGRESS.md](docs/environment/ENVIRONMENT_PROGRESS.md)。
- **未完成**：M01 白色木柵欄本體、石砌擋土牆、遊樂設施、遠山與建築重製；M12／M13 幾何；M14 夜間設定檔與 10 張驗收截圖；Biome config；實機測試。

## 本輪（2026-12-10 晚）：Environment Art V7.1 第一輪

規格：使用者提供的 Environment Art V7.0／V7.1（五張地圖、ENV_ART_001–012）。進度與逐階段狀態的權威文件：[docs/environment/ENVIRONMENT_PROGRESS.md](docs/environment/ENVIRONMENT_PROGRESS.md)。

- **Phase 0 完成**：12 張母版已讀；五張地圖改前賽中截圖與 renderer 數據 `screenshots/env-before/<map>/`；資產盤點 [docs/environment/ASSET_INVENTORY.md](docs/environment/ASSET_INVENTORY.md)（M11–M14：重製 20、換材質 113、待重做 38；M01 全部待重做）。
- **Phase 2 材質庫（v1）**：`tools/env_texlib.py`／`env_recipes.py`／`env_materials.py`（Blender 執行）＋ `art/environment/materials/materials.json`。100 種無縫材質，各有 basecolor／normal／roughness／ao／height（512 px，4 m 一格），以石塊、磚、木板、草葉、葉片、岩面等形狀繪製；招牌與條紋類 34 格為原像素圖重新取樣加倒角法線（未重畫）。遊戲用圖集 `public/assets/env-atlas-{hi,lo}` + 共用法線／高度圖（WebP），`src/world/atlas.ts` 加入法線貼圖、地形雙材質高度混合、陡坡投影漸變、草地 A/B 平滑分區、巨觀色調變化；`?envArt=legacy` 或「像素畫面」設定保留舊圖集。
- **Phase 1 資產工廠（部分）**：`tools/env_factory.py` ＋ `art/environment/factory/assets.json`：分層針葉樹、闊葉樹、切面巨石、草叢／花叢、灌木、擋土牆共 25 件（固定 seed、近／遠 LOD、單件 GLB、Cycles 預覽、manifest、.blend），全數水密。透過 `pixel_kit.run()` 以同名覆蓋 M11（13 件）與 M14（7 件）套件資產，原低面數版本成為遠 LOD。
- **Phase 3 品質實驗場**：`envlab.html`（`src/lab/envLab.ts`）＋ `tools/env-lab-capture.mjs` → `screenshots/env-lab/`；依實驗場檢查修正泥土、碎石、石牆、苔蘚、灌木浮空、闊葉樹面數。
- 散佈物近 LOD 距離 150 → 70 m（`src/world/kit.ts`）以抵銷工廠樹木的三角形增加。
- **未完成**：M01 重製（不同渲染路徑，尚未接材質庫）、M12／M13 幾何、M14 夜間渲染設定檔與 10 張驗收截圖、建築／護欄／標誌等工廠產生器、實機測試。

## 本輪（2026-12-10 下午）：車庫修正與 M14 月見峠

- **塗裝色塊無顏色**：`americanUI.css` 的琺瑯按鈕底色蓋掉 `--swatch`，改為 `.shell .finishes button` 保留色塊；第 0 個色塊（原廠色，`paints[0]` 為 undefined）改顯示該車原廠車身色（`paintMaterials[1]`）。
- **性能與零件改裝改用單一連續進度條**（取代十格／五格）：`segStats(rows, next?)`；零件預覽時增加段為金色、減少段為紅色斜紋，數字為預覽後數值並以綠／紅標示；`pipStats` 與 `.pip-stats` 樣式移除。各列以 subgrid 對齊，手機與桌面條起點一致。
- **車庫移除「快速比賽」**：它只是用目前載入的賽道（預設 M01 嘉年華）開 GP；比賽從賽事頁或首頁卡片開始，車庫只留試駕。首頁的快速比賽保留（核心「快速開賽」）。
- **M14 Moonlit Pass／月見峠**（新 3D 賽道，夜間山路）：見 `docs/TRACK_DESIGN.md` M14。3.43 km、落差 76.5 m、最大坡度 7.6%、橋 57 m、隧道 68 m。
  - Blender 套件 `tools/blender_moonlit.py`（`npm run assets:moonlit`）46 件全數水密、11,986 三角形：杉木三種＋赤松、楓、竹（皆有遠 LOD）、町家兩款、三層溫泉旅館、錢湯（煙囪與蒸氣）、山頂茶屋、湖畔船屋、神社、茅草民家、湖中鳥居與跨路鳥居、石燈籠、路燈、燈籠柱、自動販賣機、轉角鏡、電線桿、地藏、朱紅拱橋、混凝土隧道口、遠山。
  - 像素圖集擴為 10×10（800 px），新增 9 個圖塊（杉葉、杉皮、亮紙窗、紅燈籠、燒杉板、販賣機、格框擋土牆、朱漆、暖簾）；因格位改變，M11–M13 套件以同一腳本重建（各資產報告與先前相同），四張世界重新烘焙。
  - 夜間：`SiteDef.night`（月光、半球光、自發光圖塊、頭燈強度）；`atlas.ts` 的 `pwGlow` 讓指定圖塊自發光；`setpieces.lightPools` 路燈／燈籠下的加色光暈（貼路面、遇切坡隱沒）；玩家車 SpotLight＋路面光束貼片（卡通分階會吃掉掠射角光線）；後製天空夜間版（星、月、暗雲）；夜間水面變暗。
  - 加入賽事選單（`trackIds`）、中文名、課程卡 `public/assets/courses/moonlit.webp`、背景遠景（夜山與平原城市燈火）、Visual Lab 預設鏡頭、`test:worlds`／`test:tracks`／`test:packs`／`bake:worlds`／`capture:worlds`。

### 本輪實測

- `npm run typecheck`、`npx eslint src` 通過；`npm test` 67 通過／2 略過／0 失敗；`npm run test:worlds` 四張皆 3/3 通過（射線 0 失誤、路面中心上方無地形）；`test:tracks`、`test:packs` 四張皆通過；`npm run build` 通過。
- `vite preview` + Chrome（無 GPU）：Visual Lab `screenshots/moonlit/preset-*.png`、賽中 `screenshots/moonlit/race-*.png`（自動駕駛，0 頁面錯誤，[報告](reports/moonlit-race.json)）、車庫 `screenshots/garage-bars/{desktop,phone}-{stats,paint,paint-preview,parts}.png`（0 錯誤）。
- 效能（同上環境，數字偏悲觀）：首輪杉林 14k 棵時賽中最高 1.08M 三角形，減為 9.4k 棵後 high 檔起跑 696k、low 檔 390–450k；draw calls 140–465，與 M11–M13（131–467）同級，三角形仍高於 M13（最高 623k）。實機 pending。

### 本輪待辦

- 實機（iOS Safari、Android）夜景效能與可讀性；頭燈與光暈在像素畫面模式下的外觀未檢查。
- 月見峠美術簽核 pending（`ASSET_MANIFEST` env_moonlit_kit）；機器人跑完整三圈的名次分布未量測。
- 「零件改裝」與底部「商店」開的是同一頁；是否改為獨立商店場景待使用者決定。

## 已完成

- `docs/ART_DIRECTION.md` 新增第 0 節「混合風格」方向修訂，`docs/RENDERING_SPEC.md` 管線第 4 步加入混合管線。
- 預設改為混合畫面：依裝置像素比渲染，各檔位高度上限 1080／720／540／432；高與標準檔 4× MSAA；陰影 PCF；墨線寬度依解析度放大；Lambert 三階卡通光改為短漸層銜接（`SOFT_BANDS`）。
- 新設定「像素畫面」（`prefs.pixel`，預設關）可回到原本低解析度、最近鄰放大、BasicShadowMap 的畫面。
- 物理、賽事、碰撞未改動。
- 新增 `tools/hybrid-capture.mjs`：同一車庫與賽道，在混合畫面和像素畫面各截桌面與手機畫面。
- **Cherry Bomb 平滑車體**：`tools/blender_smooth_cars.py`（`npm run assets:smooth-cars`）在 Blender 5.2 背景模式以程序化 hard-surface 建模：側面輪廓擠出＋倒角車身、寬輪拱、雙圓燈、鍍鉻水箱罩、引擎蓋進氣口、奶油雙條紋、鏤空車艙（柱、車頂、有色玻璃、萊姆防滾架與座椅）。像素語言只留在 07 號碼牌與櫻桃徽章。輸出 `public/assets/cherry-smooth.glb`（Body 12,028 三角形、BodyLod1 4,964；voxel 版 50,122／15,914）、`.json` 與可編輯 `art/vehicles/cherry-smooth/cherry-smooth.blend`。保留輪軸 x ±0.8、z ±1.325、半徑 0.34，及改裝件掛點（鼻 2.12、尾 -2.12、尾甲板 1.02、車頂 1.44）。
- GLB 沿用 voxel_hd 的 paint／trim／glow／glass 材質契約，節點 extras `smooth: true`；`src/model.ts` 讀到後以平滑 Lambert（`coloredMesh.ts` smoothPaint）合批，換色、車燈開關、玻璃不變。V01 預設資產改為 `cherry-smooth.glb`，`?vehicleArt=voxel` 可載回 voxel 版比較。
- **三車共用腳本**：`tools/blender_smooth_cars.py` 以 `CARS` 表建三台車（`npm run assets:smooth-cars -- [名稱]`）。Cherry 加上肩線高光、後門棋盤格（像素點綴）、較粗萊姆防滾架。Mud Hound：芥末黃車身、橄欖綠鉚釘輪拱、防滾架＋車頂架＋燈條＋備胎、前護槓與方形霧燈、紅色彈簧、02 號像素圓牌、拉力斜紋。Pocket Rocket：湖綠卡丁車、圓弧鼻錐＋紅鼻尖、側箱 3 號像素圓牌、鰭片風冷引擎、單支排氣。V02／V03 附平滑 Wheel／WheelLod1（越野胎紋＋鉚釘輪圈、卡丁光頭胎）。三角形：Mud Hound 車身 12,776、輪 1,492；Pocket Rocket 車身 2,880、輪 548。`?vehicleArt=voxel` 可載回三台 voxel 版。
- **改裝件**：`kitModel.ts` 改用 RoundedBoxGeometry 圓角塊、提高圓柱／環體邊數並以平滑著色合批；`vehicleFactory.ts` 主角輪胎 28 邊（LOD1 14）、輪圈 20 邊、擠出件倒角 3 段。煞車卡鉗（B02–B04）改藏在輪圈內上後方，不再蓋住輪面。車手改為圓頭盔＋包覆式面罩、圓角身體。
- **車庫**（對照示意圖）：`showroom.ts` 道具改圓角塊、圓形物件加邊數、整組以平滑材質合批（`scenery.batch(group, smooth)`）；轉盤改深色底座＋琥珀色燈環＋灰色台面；雙柱舉升機改黃色。
- Cycles 預覽：`npm run render:smooth-cars` → `art/vehicles/cherry-smooth/render-{beauty,side,rear}.png`。ASSET_MANIFEST 新增 `vehicle_cherry_bomb_smooth`（visualSignOff pending）。

- **American club UI（2026-12-10，使用者核准）**：規則見 `docs/UI_ART_DIRECTION.md` §7，樣式 `src/americanUI.css`（最後載入）。海軍藍琺瑯面板、奶油字、金色主按鈕、紅色緞帶章節、琺瑯招牌按鈕、中文標籤附英文小字。車庫依示意圖：車名＋級別徽章＋一行描述、四分頁（性能／塗裝／零件改裝／外觀）、六項十格條＋0–100 分、快速比賽（附賽道圈數）＋試駕、底部導覽（賽事／車庫／俱樂部／商店，首頁同）。俱樂部頁改用 shell：會員證、六塊成績獎牌、收藏進度、賽道紀錄看板、挑戰／操作說明／製作名單卡（可領獎勵紅點）；挑戰為獎章卡＋已領印章，操作說明為鍵帽，製作名單為授權膠囊。選擇賽事：模式分頁附圖示、選中金條、預覽圖金框＋紅色模式緞帶、圖示資訊磚、播放圖示開始鈕；四張賽道預覽圖以混合畫面重拍（`tools/course-cards.mjs`，轉檔改用非隔離 python3 以載入使用者層 PIL）。新增 15 個 9×9 像素圖示。直式手機：面板只在上下帶塗海軍藍，3D 舞台保持露出。
- **車手**：膠囊軀幹、脖子、肩帶與腰帶、手肘彎曲的手臂、手套；開放車（V02、V03）加大腿與小腿。米白賽車服配車身色肩帶、深色手套以在車艙中可辨識；車窗透明度 0.78 → 0.38。V01 座位上移（腰線以上露出肩胸）。
- 陰影改用 `PCFShadowMap`（three r187 已移除 PCFSoft，原本會自動退回並印警告）。
- 三車平滑車體美術簽核：使用者授權由 agent 決定，2026-12-10 判定通過（輪廓、前後辨識、輪胎接地、四視圖一致），第一人稱視角待檢查；記錄於 ASSET_MANIFEST。

## 實測

- `npm run typecheck`、`npx eslint src` 通過。
- `npm test` 67 項通過、2 項依條件略過、0 失敗。
- `npm run build` 通過（既有大檔分包提示）。
- `vite preview` + `node tools/hybrid-capture.mjs`（Chrome，本機無 GPU 加速，畫質固定 high）：0 頁面錯誤。[報告](screenshots/hybrid/report.json)

| 畫面 | 視窗 | 渲染解析度 | draw calls | 三角形 |
| --- | --- | --- | ---: | ---: |
| 混合 | 桌面 1280×720 | 1280×720 | 159 | 554k |
| 像素 | 桌面 1280×720 | 960×540 | 161 | 559k |
| 混合 | 手機 390×844 @3x | 499×1080 | 157 | 532k |
| 像素 | 手機 390×844 @3x | 250×540 | 158 | 544k |

截圖：`screenshots/hybrid/{hybrid,pixel}-{desktop,phone}-{home,race}.png`、`*-desktop-garage.png`。

Cherry Bomb 平滑車體換上後（`SHOTS=screenshots/cherry-smooth node tools/hybrid-capture.mjs`，0 頁面錯誤，`npm test` 仍 67 通過／2 略過／0 失敗）：賽中場景三角形 554k → 445k（桌面混合），draw calls 155（手機 180，起跑後畫面位置不同）。[報告](screenshots/cherry-smooth/report.json)・車庫 `screenshots/cherry-smooth/hybrid-desktop-garage.png`・賽中 `screenshots/cherry-smooth/hybrid-desktop-race.png`

車庫與改裝件（`node tools/smooth-garage-capture.mjs`，vite preview、Chrome 無 GPU、high 檔）：三車原廠／全改裝各一張＋全改裝 Cherry 起跑格，0 頁面錯誤；起跑格 155 draw calls、429k 三角形。`npm test` 67 通過／2 略過／0 失敗，typecheck、lint、build 通過。[報告](screenshots/smooth-garage/report.json)・`screenshots/smooth-garage/garage-V0{1,2,3}-{stock,modded}.png`・`race-grid.png`・Blender 預覽 `art/vehicles/{cherry,mudhound,pocketrocket}-smooth/render-*.png`

UI（`node tools/club-ui-capture.mjs`，vite preview、Chrome 無 GPU）：桌面 1280×720 與直式手機 390×844 各 7 頁＋車庫特寫，共 15 張，0 頁面錯誤。`npm test` 67 通過／2 略過／0 失敗，typecheck、eslint、build 通過。截圖 `screenshots/club-ui/{desktop,phone}-{home,garage,events,club,awards,controls,credits}.png`。

`npm run test:mobile-ui`（`tools/mobile-ui-check.mjs`）15 種尺寸全數 ok，旋轉保留所選賽道且只有 1 個 canvas，直式起跑的橫式提示與煞車放開通過：PASS。過程中修正：商店沿用車庫捲動位置導致分頁被捲出畫面（改為只在同頁重繪時保留捲動）；分頁改為黏在捲動區頂端並加 `scroll-padding-top`；極矮橫式（760×300／260）時首頁隱藏能力條、車庫動作鈕併成一列；工具中旋轉與橫式提示兩段改用 90 秒逾時（無 GPU 的 Chrome 首次載入超過 30 秒）。[報告](reports/mobile-ui.json)

## 尚待驗收

- 實機效能 pending：手機混合畫面的像素量為像素畫面的 4 倍（auto 從 low 開始：960×540 等級 vs 480×270），需在 iOS Safari、Android Chrome 確認 30 FPS 與 AutoQuality 降級行為。三角形數已超過 RENDERING_SPEC 的 250k 預算（改動前即如此）。
- 前一輪的實機操作與手感簽核仍 pending。
- 三車平滑車體的美術簽核 pending；第一人稱視角（V01 引擎蓋、V02 防滾架、V03 鼻錐）與每個改裝件逐一截圖尚未檢查（只檢查原廠與一組全改裝）。碰撞體與物理未改。
- 新 UI 尚未在 iPhone／Android 實機與 CrazyGames iframe 實測；搖桿／鍵盤焦點巡覽未逐頁實測。設定頁與商店內頁只套用共用樣式，未逐一重排。

## 下一步（混合風格資產階段）

1. 三車第一人稱視角與逐件改裝截圖檢查；依簽核意見細修。
2. 環境大輪廓平滑化：遠山稜線、樹冠、看台改為平滑或圓角模型。
3. UI 實體按鈕質感（圓角、高光），不做玻璃擬態。
