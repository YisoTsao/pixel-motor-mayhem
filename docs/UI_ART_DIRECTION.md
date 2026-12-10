# 05｜全遊戲 Menu、HUD 與 UX 規格

## 1. UI 美術語言

**American Racing Club Poster**：復古汽車俱樂部海報、金屬儀表、賽事車票、棋盤旗。奶油白文字底、午夜藍墨線、紅色主 CTA、湖綠次 CTA、芥末黃獎章。版面使用 2–4 px 深色外框、2–4 px 平移實色陰影、少量圓角（6–10 px），按鈕可帶斜切角／賽車條紋；不要每個元件都用斜角以免閱讀困難。禁止玻璃擬態、漸層膠囊、巨型黑色半透明 web dashboard、全畫面像素字難閱讀。

字體：展示字使用有合法授權的粗斜體／復古展示字（例如 Barlow Condensed 或 Anton；需確認授權與字形），內文使用清晰 sans-serif（Noto Sans TC / system fallback）。數字採 tabular-nums；像素字只用小標及裝飾。UI 不跟著低解析度場景一起 render。字體自託管合法檔，優先載英文字，繁中字型採系統或後載策略，避免初始載入龐大。

設計基準 1280×720；8 px spacing unit；24 px safe padding；標題 48–64 px、次標 24–32、一般正文 16–20、輔助 14–16；主要按鈕約 240×60 px，手機觸控最小 44×44 CSS px（不以設計稿像素硬縮）。320–480px 窄 viewport 以重排而非整屏縮字。手機橫式為主要遊玩方式，直式提供清楚的旋轉提示且選單仍可操作。支援鍵盤焦點、手把焦點（P1）、可見 focus ring、文字/圖示雙重提示，設定可關閉震動、閃光、漂移文字及音效。

UI tokens：`--ink:#263447; --cream:#F5E6C8; --primary:#D94B3D; --secondary:#419E9B; --gold:#E8B84D; --line:3px; --shadow:0 4px 0 #263447; --radius:8px;`。按鈕狀態 default、hover（向上 2px）、pressed（位移回陰影）、focus、disabled（灰＋明確原因）、loading（保留尺寸），過場 150–250 ms；reduce motion 可切換為無移動過場。深底文字與狀態色需實測對比度；紅底小白字若不足，改深底或奶油白底深字。

## 2. 資訊架構（所有介面）

```text
Boot / Loading
  ├─ 首次 → Quick Race → Countdown → Race → Results
  └─ Returning → Home
       ├─ Quick Race → [必要資產載入] → Race
       ├─ Events → Mode Select → Track Select → Vehicle / Setup → Race
       ├─ Garage → Vehicle Collection → Customization → Test Drive
       ├─ Challenges → Detail / Claim
       ├─ Records → Personal Best / Trophy Cabinet
       ├─ Settings → Audio / Controls / Graphics / Accessibility / Language
       └─ How to Play / Credits
Race → Pause → Resume / Restart / Settings / Leave Confirm
Race → Results → Rematch / Next Event / Garage / Home
Future: Multiplayer → Lobby → Ready → Race → Results → Lobby
```

Home 的 Play 為直接比賽（首發預設 GP＋M01＋上次車種），不是打開四層選單。Events 才是自選流程。任何中斷操作必須說明是否遺失本局進度。選單狀態需支援 Esc／返回鍵與明確 Back；進入競賽只載必要資產。

## 3. 各畫面規格與版面

| ID／畫面 | 美術與佈局 | 功能與互動 | 優先級 |
|---|---|---|---|
| UI01 Boot/Loading | 奶油底、原創扳手＋方格旗 Logo、跑車沿底部進度條移動 | 真實進度或 indeterminate，不假造百分比；失敗 Retry | MVP |
| UI02 Home | 左 37% 海報式 Logo、Play、Events、Garage；右 63% 實際 3D 微縮車庫展示；右上 Tokens、Settings | Play 一步開賽；背景慢速轉台、勿阻擋交互；首次可略過 | MVP |
| UI03 Mode Select | 三張一列票券（手機橫滑），大插畫/實機截圖、模式名、時間、勝利條件 | 選取、解鎖、Bot/多人標籤；未完成模式不顯示可玩 | MVP 兩種 |
| UI04 Track Select | 左大實際地圖鳥瞰；右資訊卡（路線長度、地表、難度、地標）、下方卡片輪播 | 支援當前模式才可選；同一地圖只載縮圖 | MVP 一張 |
| UI05 Vehicle Select | 中央實時轉台、左側車卡列表、右 5 項性能和用途 | 選車、查看限制與解鎖；鍵盤與拖曳旋轉 | MVP |
| UI06 Garage | 工具牆、工作台、車庫地板與軌道轉台，左導覽、右收藏架 | 車種收藏、代幣、圖鑑、改裝、試駕 | MVP |
| UI07 Customization | 左槽位、中央車、右零件卡與前後差值、底部 Apply/Reset | 掛點高亮、試裝、相容性提示；純外觀與功能分頁；正式競賽限制清楚 | MVP |
| UI08 Paint & Decals | 色票、車號、賽車條紋與車貼，實時預覽 | 套用、還原、鎖定說明，不給戰力 | MVP |
| UI09 Test Drive | 小測試路段、簡化 HUD 及退出按鈕 | 測操控、零件與 3 視角；不發競賽獎勵 | MVP |
| UI10 Race Intro | 鏡頭展示玩家車與一張賽事票；短動畫 | 可略過，已載入才開始；倒數 3-2-1-GO | MVP |
| UI11 Race HUD | 深墨底奶油字，排名、圈數、目標、速度、能量、地圖 | 不阻擋駕駛；不同模式只顯示相關欄位 | MVP |
| UI12 Upgrade Lane | 世界空間門架＋HUD 前瞻 3 個小零件圖示 | 顯示效益／代價與方向；開車選擇，不跳 modal | MVP |
| UI13 Pause | 半遮罩場景、中央金屬銘牌式暫停面板 | Resume、Restart、Settings、Leave；單人暫停物理與音效；多人不可凍結全場 | MVP |
| UI14 Results | 左 1–3 名獎台（可簡化為車庫轉台），右排名表，下方獎勵票券 | Rematch 主 CTA、Next Event、Garage、Home；獎勵可略過動畫 | MVP |
| UI15 Unlock | 小車或零件插畫、獎章、代幣差值 | Close、Equip/Preview；非強制多層彈窗，併入結算 | MVP |
| UI16 Challenges | 復古賽事卡、進度、獎牌 | 任務進度與領取，已領狀態；不假造日更 | MVP 8 項 |
| UI17 Records | 賽道票券、個人最佳圈時、獎盃櫃 | 依模式和車種篩選；清楚標示 Local | MVP |
| UI18 Settings | 左分頁、右設定表單，清楚預覽 | Audio / Controls / Graphics / Camera / Accessibility / Language；保存與恢復預設 | MVP |
| UI19 Help | 三張步驟卡：Drive、Drift、Upgrade | 鍵盤、觸控操作圖、模式規則、返回 | MVP |
| UI20 Error / Offline | 奶油色維修警示牌、短文字、Retry/Home | 資產載入失敗、WebGL 不支援、存檔失敗；提供可行復原 | MVP |
| UI21 Confirm | 小尺寸維修單式對話框 | Restart、Leave、Reset Save，明確後果與取消 | MVP |
| UI22 Credits | 海報底的製作人、授權、版本 | 合法素材與開源授權說明 | MVP |
| UI23 Event Schedule | 週末賽事海報、變異規則 | 每日種子、選擇賽事，不設 FOMO 懲罰 | P2 |
| UI24 Multiplayer Lobby | 8 車位車庫、就緒狀態、邀請房碼 | 連線狀態、Bot 補位、離房、準備 | P2 |
| UI25 Spectator | 小型目標車切換與排名 | 淘汰後觀戰/離場 | P2 |

## 4. 核心 wireframe（1280×720 參考；文字為 UI 英文預設）

### Home
```text
┌───────────────────────────────────────────────────────────────┐
│ MOTOR CLUB / SEASON 01                    [◎ 120]  [⚙]       │
│                                                               │
│ PIXEL                  實際遊戲 3D 車庫背景                     │
│ MOTOR MAYHEM          Cherry Bomb + Mud Hound + Pocket Rocket │
│ BUILD IT. RACE IT.      汽水招牌、工具牆、方格旗、暖光             │
│ ┌────────────────┐                                            │
│ │    ▶ PLAY      │       [車輛慢速轉台／非影片]                 │
│ └────────────────┘                                            │
│ [EVENTS]  [GARAGE]                                             │
│ [CHALLENGES] [RECORDS]                                         │
│ HOW TO PLAY                                      v1.0  CREDITS│
└───────────────────────────────────────────────────────────────┘
```
Logo 是斜體大字、棋盤旗尾端及扳手負空間，紅字奶油邊。Play 不可被裝飾卡住。首屏背景只用一個已載場景，不另載大影片。

### Garage / Customization
```text
┌───────────────────────────────────────────────────────────────┐
│ ← HOME     MOTOR CLUB GARAGE                  [◎ 120] [⚙]     │
│ ┌────────┐ ┌────────────────────────────┐ ┌────────────────┐ │
│ │BODY    │ │       3D TURNTABLE          │ │ CHERRY BOMB    │ │
│ │ENGINE  │ │      [可旋轉像素車]         │ │ Speed    ████  │ │
│ │TIRES   │ │      [掛點高亮]             │ │ Grip     ███   │ │
│ │SUSP.   │ │                            │ │ +12% / -5%     │ │
│ │REAR KIT│ │ [↶] [VIEW] [↷]             │ │ [PART CARDS]   │ │
│ │PAINT   │ └────────────────────────────┘ │ [APPLY]        │ │
│ └────────┘  [車種輪播：01 / 12]            └────────────────┘ │
│ [RESET]                    [TEST DRIVE]        [RACE ▶]      │
└───────────────────────────────────────────────────────────────┘
```
車種切換、零件選擇有清楚狀態。正式競賽與試駕的配置差異以固定小標說明，禁止誤導解鎖即增加競技戰力。

### GP HUD（高角/低角）
```text
┌───────────────────────────────────────────────────────────────┐
│ POS  3/8                  LAP 2/3            ┌──────────────┐ │
│ GAP +1.2 s              01:24.08             │  MINI MAP    │ │
│                                               └──────────────┘ │
│                          前方賽道                              │
│                    [下一個彎／分岔指示]                        │
│              [TURBO]   [GRIP]   [DIRT]（接近才出現）             │
│                                                               │
│                      [ 玩家車輛 ]                             │
│                      DRIFT +12（短暫）                         │
│  98 km/h               [C VIEW]                BOOST ████░░   │
└───────────────────────────────────────────────────────────────┘
```
速度左下、能量右下，手機將操作區放兩側及能量上方，避免按鈕覆蓋 HUD。迷你地圖只顯示真正道路、自己（三角）及對手（圓點）、重要目標（金色圖示）；不需全景 3D 每幀再 render。第一人稱速度／能量可縮減但保留外部可讀 HUD（儀表不強迫玩家低頭）；王冠模式左上持冠秒數/排名、上中央時間、右上 minimap 王冠、畫面外方位箭頭。CG 顯示載貨數與交付價值；CP 顯示目標與倒數；ST 顯示 combo 及分數；LS 顯示存活數與安全區提示。

### Results
```text
┌───────────────────────────────────────────────────────────────┐
│                    CHECKERED FINISH                           │
│   ┌───────────────────────┐    ┌──────────────────────────┐  │
│   │  #1    02:43.51       │    │ 1  YOU           02:43  │  │
│   │  [玩家車與獎盃]         │    │ 2  MUD HOUND     +1.2   │  │
│   │  NEW PERSONAL BEST!   │    │ 3  POCKET ROCKET +2.0   │  │
│   │  +50 TOKENS / BADGE   │    │ ... 8  ...              │  │
│   └───────────────────────┘    └──────────────────────────┘  │
│  [GARAGE]            [REMATCH ▶]            [NEXT EVENT]     │
│                                                    [HOME]     │
└───────────────────────────────────────────────────────────────┘
```
Rematch 可直接重新比賽，不必回首頁。首次解鎖以獎勵票券呈現，不顯示虛構排名或獎勵。

## 5. 介面資產與元件

Logo 1（橫版、方版、純圖標）；按鈕 3 類＋狀態；板件 4 種（票券、金屬牌、資訊卡、對話框）；棋盤旗分隔 2；徽章 6（金銀銅、甩尾、越野、收藏）；圖示 40 個：Play、Back、Home、Settings、Audio、Music、Graphics、Camera、Keyboard、Touch、Gamepad、Restart、Pause、Lock、Check、Garage、Engine、Tire、Suspension、Wing、Bumper、Booster、Shield、Paint、Decal、Tokens、Trophy、Flag、Crown、Cargo、Clock、Checkpoint、Drift、Speed、Grip、Weight、Dirt、Warning、Help、Close。圖示 24/32/48 px 基準，使用同一 2 px 墨線或原創像素 icon 家族；不混用 emoji 或各種商用 icon 風格。車輛縮圖 12、零件 60、地圖 8、模式 8（依進度載入）。背景使用實際資產 screenshot / runtime scene，而非生成概念圖假裝實機。所有文案走 locale key，英文預設與繁中；長文字換行，避免圖上直接烘焙可翻譯字。

## 6. UX 驗收

1280×720、960×540、800×450、手機橫式及窄 iframe 實測；HUD 無互相遮擋；觸控最小 44 CSS px；所有選單可鍵盤操作、返回、清晰焦點；網頁失焦單人自動暫停、輸入清空、音效合理；重新開始不重複發獎。首局不被選單卡住、完賽可一步重賽。測試色覺提示、減少動態效果、語系換行、靜音、低畫質、重置確認與讀檔錯誤。禁止 UI 依靠未實作的按鈕或假資料營造成品感。

## 7. American club UI（2026-12-09，使用者核准）

依使用者的車庫示意圖改版，取代 SIMPLE_UI_SPEC 中「五格條、不顯示數字」與「三分頁」兩條。樣式在 `src/americanUI.css`（最後載入），版面沿用 mobileUI／density。

- **材質**：深海軍藍琺瑯面板（`--navy` #1c2a3b）、奶油色字（`--cream-text`）、外圈金線；按鈕是有上亮下暗內陰影的琺瑯招牌；每頁仍只有一顆金色主按鈕。
- **標題**：Georgia 斜體奶油字加紅色投影；中文標籤下方附英文小字（`bilingual()`，英文語系只顯示一次，英文小字 `aria-hidden`）。章節用紅色緞帶（`.club-banner`）。
- **車庫**：車名左側金條、級別徽章（全能型 / ALL-ROUNDER）、一行描述；四分頁 性能／塗裝／零件改裝／外觀（外觀開商店的外觀類）；六項能力用十格條＋0–100 分（`segStats()`，同一組 0–1 範圍，原廠約 40–80）；快速比賽（金色，附賽道與圈數）＋試駕；底部導覽 賽事／車庫／俱樂部／商店。
- **俱樂部**：會員證、六塊成績獎牌（出賽、勝場、勝率、大獎賽最佳、最快單圈、王冠持有）、收藏進度條、賽道紀錄看板、挑戰／操作說明／製作名單三張卡（可領獎勵數紅點）。挑戰頁為獎章卡（可領、已領印章、代幣）、操作說明為鍵帽、製作名單為授權連結膠囊。
- **選擇賽事**：模式分頁附像素圖示；清單選中項金色左條；預覽圖加金框與紅色模式緞帶；資訊改為圖示資訊磚；開始比賽附播放圖示。
- 像素只做點綴：9×9 像素圖示、號碼牌、棋盤格。文字主要尺寸不小於 14 px，數字用等寬，對比奶油字對海軍藍約 10:1。
