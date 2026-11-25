# PIXEL MOTOR MAYHEM — 像素極速嘉年華

## 完整遊戲開發暨美術規格書 v1.1

2026-11-24｜設計基準｜CrazyGames Web 優先

本書是完整產品規劃與技術、美術、UI 實作規格。完整內容是設計目標，不代表已經生成模型或完成遊戲。所有數值為原型初調，需實測。開發請先完成 Phase 0，核准美術後再推進。

**目錄**
1. GAME_DESIGN.md
2. ART_DIRECTION.md
3. VEHICLE_DESIGN.md
4. TRACK_DESIGN.md
5. UI_ART_DIRECTION.md
6. RENDERING_SPEC.md
7. ASSET_PIPELINE.md
8. TECH_ARCHITECTURE.md
9. MVP_ROADMAP.md
10. VEHICLE_PHYSICS.md
11. VEHICLE_TUNING.md
12. PHYSICS_TEST_SPEC.md
13. AI 開發守則、專案狀態與啟動 Prompt

---

# 01｜遊戲設計與產品規格

版本 v1.0 · 2026-11-24 · 設計基準（未實測）

## 1. 產品定義

**Pixel Motor Mayhem／像素極速嘉年華**：在復古美式卡通微縮世界中，駕駛個性鮮明的玩具載具，靠甩尾、路線選擇及局內改裝贏得短局競賽。首版 CrazyGames Web，後續可移植桌面與多人對戰。主標語 **BUILD IT. RACE IT. WRECK THE RULES.**（組裝你的車，跑出你的規則）。此名稱暫定，上架前查商標與名稱衝突。

玩家不是擬真賽車手，而是嘉年華改裝俱樂部的參賽者。場景取材 1950–1960 年代美式公路文化，加入誇張但友善的機械喜劇。沒有真實品牌、槍械、血腥、劇情負擔；載具不是有眼睛的擬人車，而是靠形體、貼紙、聲音及動作傳達個性。

核心樂趣優先序：① 開車本身好玩；② 車種與地形、路線形成策略；③ 改裝在賽中真的改變性能與外觀；④ 短局重玩與收藏。競速是主體，派對模式為延伸，不做一堆互不相干的小遊戲。

| 範圍 | MVP | 完整產品設計目標 |
|---|---|---|
| 載具 | 3：Cherry Bomb、Mud Hound、Pocket Rocket | 12 種 |
| 場景 | 1：Motorville Fairgrounds | 8 張 |
| 模式 | Grand Prix；Crown Chase 為第二模式 | 8 種 |
| 比賽 | 1 人 + 7 Bots | 8 人；可開私人房、Bot 補位 |
| 改裝 | 12 個功能件（含基礎件），4 個槽 | 60 個功能件，7 個槽 |
| 視角 | 高角追車、低角追車、共用駕駛艙原型 | 3 視角；12 種專屬駕駛艙 |
| 成長 | 車庫、紀錄、8 項挑戰、10 塗裝 | 收藏、獎盃、每日挑戰、30 塗裝以上 |
| 發行 | 英文預設、繁中，桌面及橫式手機 | 多語系、手把、多人、桌面版評估 |

不做：開放世界、真實授權車、完整車體軟體變形、懸吊模擬器、角色下車、付費戰力、強制登入、賽中停下看廣告、全地圖動態破壞。上述限制不得因 AI 自由發揮而自行解除。

## 2. 遊戲循環與首局

局外：快速比賽／選車與調校 → 比賽 → 結算獎章、代幣與解鎖 → 改裝／立即重賽。局內：起跑 → 甩尾、尾流、超車 → 判斷主路／捷徑 → 維修車道選擇改裝 → 終點衝刺。第一局不強迫看車庫、註冊或長教學。

第一次開啟：載入首圖必要資產 → 直接進入可操作的起跑格（上方顯示左右轉向、甩尾、加速提示）→ 3 秒倒數 → 第一場 3 圈比賽。第一個彎前顯示甩尾提示；第一圈維修區前顯示三個路線圖示；結算提供重賽、車庫、下一賽事。主選單從第二次或手動回到首頁時出現。目標為可互動首幀後 10 秒內開始有效駕駛（需量測下載、初始化與倒數各時間）。

## 3. 駕駛與能量

Arcade Controller 而非真實汽車模擬。固定步長 60 Hz；可視輪轉動、車身傾斜與懸吊獨立於碰撞代理。基準速度 26 m/s（顯示約 94 km/h），加速 9 m/s²、煞車 14 m/s²、倒車上限 6 m/s。車輛大致 3.2–4.8 m 長；轉向速率低速 105°/s、高速 55°/s 為初調值。速度上限依車型係數調整，UI 顯示實際速度 × 3.6。障礙撞擊減速上限、短暫重置保護，不做長時間暈眩。

操作：W/↑ 加速，S/↓ 煞車／倒車，A/D 或左右方向鍵轉向，Space 甩尾，Shift 氮氣，E 特殊設備（首版不需要），C 切換視角，R 重置，Esc 暫停。手機橫式預設自動加速、左右轉向、煞車、甩尾、加速及視角小按鈕；提供手動油門設定。手把左搖桿、RT/LT、A 甩尾、B 加速、Y 視角、Start 暫停，後續驗證。轉向語意始終相對車頭。

甩尾：速度 ≥ 10 m/s 且有轉向輸入，按住甩尾進入可控側滑；依速度、滑移角（約 12–45°）及有效時間累積能量。基礎 12 點/秒，上限 100；直線打轉、原地燒胎與碰撞期間不給分。連續甩尾 0.6/1.4/2.5 秒用奶油黃、橘、湖綠火花表示階段。鬆開按鍵平順回復抓地；不自動強制加速。

氮氣：最少 25 點可啟動，約每秒 30 點，最多連續 3 秒，極速 ×1.22、加速 ×1.35、短暫 FOV 增加；能量耗完或鬆鍵停止。尾流：距離前車 3–10 m、角度在 20° 內、持續 0.8 秒後每秒 +4 能量，與甩尾合計每秒上限 16。無碰撞前提下保持車速能追回差距，不做瞬移作弊。P1 增加可切換的超級抓地、越野衝刺、防撞及急速回正設備；使用同一能量池，避免新增資源 HUD。

| 地表 | 基準抓地 | 基準速度乘數 | 提示 |
|---|---:|---:|---|
| 柏油 | 1.0 | 1.0 | 短黑胎痕 |
| 泥地 | 0.72 | 0.76 | 棕色塵塊 |
| 草地 | 0.80 | 0.70 | 草屑 |
| 砂地 | 0.65 | 0.72 | 黃褐塵尾 |
| 冰面 | 0.42 | 0.86 | 淡藍滑痕 |
| 濕柏油 | 0.82 | 0.94 | 水花 |

零件依地面係數修正，最終速度與抓地上限需 clamp；首版只柏油、泥地、草地。所有數值均是可調初值，必須經路線跑時與玩家測試，不視為最終平衡。

## 4. 局內改裝與公平性

每圈有三個平行維修通道，加上不改裝的主線。所有候選零件在開賽時由種子決定，所有車手同一圈看到相同選項。第一圈通過維修分岔安裝第一件，第二圈可安裝／替換第二件；第三圈不再生成選擇。首版不在高速行駛中顯示暫停式三選一，也不用滑鼠點選。預告牌提前約 3 秒顯示零件圖示、效果、取捨，通過感應區即安裝；同一分岔只能生效一次。主線較快，改裝道基準多耗 0.6–1.2 秒，收益需於剩餘圈數回收。碰撞與車輛重置不能重複領取。

局外車庫先選同級基礎配置與外觀；正式 Grand Prix 公平規則將功能件限制在可用池與賽內取得，玩家解鎖不提供永久性能加成。自由練習／休閒自訂可自由裝配，標示不計正式排名。Crown Chase 預設賽前同級選配，無維修道升級，以免分散主目標。

## 5. 八種競賽模式（完整規劃）

| ID／模式 | 規則與勝利 | 地圖與特殊約束 | 排程 |
|---|---|---|---|
| GP 改裝大獎賽 | 3 圈，依完賽時間排名；最後完賽窗口 30 秒，未完賽以進度排 | 依序通過每段檢查點，兩次改裝；逆向不計圈 | MVP 核心 |
| CC 王冠追逐 | 150 秒，累計持冠秒數最高；同分延長 15 秒，仍同分並列 | 王冠開局中央，接觸達一定相對速度才轉移，轉移後保護 2 秒；持冠車極速 ×0.93 | MVP 第二模式 |
| CP 動態檢查點 | 180 秒、每點首三名 5/3/1 分，12 秒或三人達成後換點 | 下一點在切換前 2 秒提示，距離與可達性檢查；不得原地刷點 | P1 |
| CG 貨物爭奪 | 180 秒，送貨價值最高；小箱 10、大箱 25 分 | 貨物只在交付區計分；高能碰撞掉 1 箱，2 秒拾取保護；車型載重差異 | P1 |
| TT 地形改造 | 2 圈，最快完賽 | 地圖機關開關、橋、工廠門；每次啟動冷卻 10 秒，保留必通主線 | P1 |
| LS 最後倖存 | 120 秒或剩一人，最後存活勝 | 區域分階段崩塌，提前 3 秒紅白閃燈；淘汰者觀戰或退出 | P2 |
| ST 特技積分 | 120 秒，甩尾、跳躍、連跳及精準落地積分最高 | 同一動作短時間重複收益衰減；碰撞中斷 combo | P2 |
| RB 瘋狂改裝盃 | 2 圈，每人同一種子抽取初始奇怪配置，再於首圈改裝 | 同一組件池、公平起跑；過度失控配置經合法性過濾 | P2 |

同分一般依有效目標完成時間，再依實際進度；特殊模式按上表。沒有倒數時停在結果等待。所有模式沿用同一 Vehicle Controller、碰撞、輸入、攝影機及資產，ModeRule 只決定目標、分數、出生與結束。正式競速不混入隨機不公平天氣；休閒賽事變異有暴雨、反向、巨輪日、無煞車、超級氮氣、機關加速、重裝限定、夜賽、精準駕駛、零件狂歡；每次最多一項，預告在賽前。

## 6. 經濟、收藏、賽事

單一遊戲幣 Garage Tokens：完成 20、第一名額外 30、第二 20、第三 10、首次挑戰 15–50。退出不給獎勵；結算需 idempotent。首局獎勵足以解鎖一個基礎塗裝（30）。車種可用挑戰或代幣解鎖（80–180），但競技模式提供同級選擇／輪替試駕，不做付費優勢。功能零件圖鑑主要解鎖自由練習及外觀展示，不能增加賽內抽取機率。無寶箱機率、無付費抽卡、無每日登入懲罰。

8 項 MVP 挑戰：完成首賽、有效甩尾累積 5 秒、從第 7/8 名超到前三、首次使用越野捷徑、無重置完賽、用 Mud Hound 完賽前三、首次王冠持有 20 秒（CC 開放後）、三車試駕。完整版本再擴增貨運、特技、各場地金銀銅徽章。每日挑戰 P2 使用日期種子，不依賴外部服務；線上排行榜需可信伺服器驗證，首版只做本機紀錄，不能標示全球排名。

## 7. Bot 與多人

Bot 跟隨賽道中心線／分岔 graph，使用速度目標、前視轉向、彎角煞車、可預測避讓、障礙及車種地表成本選路。3 難度以反應時間、路線誤差、加速使用率、選路判斷區分，不用穿牆、瞬移或超物理速度。Bot 也受同一改裝、能量、計圈、王冠規則約束。Crown Bot 行為：持冠逃跑、未持冠預測截擊、避讓卡死，超過 4 秒卡住依統一重置流程。

多人 P2：評估 Colyseus 等房間服務；權威伺服器驗證輸入、車輛、計圈、拾取、分數，預測／校正玩家、插值遠端車；共享模式狀態機、序列化事件及固定步長設計，勿把本機 Zustand 當權威伺服器。目標 8 人、可邀請私人房、Bot 補位；斷線有回房窗口與結算規則。即使沒有多人亦是完整單人產品。

## v1.1 駕駛細節
本文件的玩法與原始基準值保留；具體物理公式、空中 boost 限制、輪胎抓地及測試以 VEHICLE_PHYSICS、VEHICLE_TUNING、PHYSICS_TEST_SPEC 為準。


---

# 02｜美術總監手冊（最高視覺優先級）

## 1. Art Bible

正式風格名：**Retro American Cartoon Toy Racing / 3D Pixel Art**。取材復古美式公路廣告、手繪卡通色塊、老式遊樂園、金屬玩具車與微縮鐵道模型。不是照搬任何既有 IP。用 3D 真實空間承載 Sprite Stack 外觀，方格像素是表面語言，而非每個物件都由粗大立方體組成。

三個視覺支柱：
- **玩具雕塑感**：短厚車身、外擴輪拱、輪胎突出、清楚的前後輪與車窗；建築圓角、誇張屋簷、可辨識的門窗與材質分區。
- **印刷卡通感**：大塊主色、少量深色描邊與奶油色高光、復古條紋、棋盤格、兩到三階陰影；不要 PBR 寫實反光、鏡面汽車漆、髒污噪聲。
- **手工像素感**：輪廓有意識的階梯、局部材質像素叢集（pixel clusters），每個車種靠 silhouette 辨識，而非換色；環境細節有節奏，留白清晰，不全場高頻像素。

禁止：Minecraft 大立方體、無輪拱的矩形車、用方塊替代全部美術、照片紋理、全面黑粗輪廓、過曝 Bloom、整屏描邊、任意生成的 AI 圖案、玻璃擬態、SaaS dashboard、過密 icon 與無意義英文。不得為了好看而用不同視角各做一套不一致的世界。

## 2. 色盤與材質

| Token | HEX | 用途 |
|---|---|---|
| race-red | #D94B3D | 主 CTA、賽車、警示（搭配文字） |
| teal | #419E9B | 次級 CTA、車庫、加速 |
| mustard | #E8B84D | 獎勵、王冠、重要拾取 |
| cream | #F5E6C8 | 文字底、車頂、復古招牌 |
| ink | #263447 | 深色描邊、HUD、字體 |
| asphalt | #525A65 | 路面及機械 |
| caramel | #BF7449 | 砂土、磚、皮革 |
| grass | #789B60 | 草地、植被 |
| sky | #A8D7DD | 天空、玻璃高光 |
| rubber | #30353E | 輪胎 |
| metal | #A8B1B0 | 鍍鉻、鋼鐵（非鏡面） |
| plum | #735A87 | 夜景、特殊車款 |
| shadow | #465366 | 冷調陰影 |
| warning | #F39A50 | 預警、倒數 |

全域母色盤先固定 48–64 色：上表為錨點，再各自延伸陰影、中間色及高光，製作 `palette.png` 與 `palette.json`；每張地圖可追加不超過 12 色，車輛單一材質 3–4 階色帶。任何 AI 資產要做色盤映射、視覺 QA。不要用完全黑色填整台車，近黑只用孔洞。柏油明度與車輛、路緣至少清楚分離；道路可駛區不使用與危險標記相同的紋理。色覺模式不能只改顏色，要加圖形與文字。

## 3. 像素尺度、光照、構圖

世界單位 1 m；材質基準 16 texels/m（車輛切片可 16 texels/m；小細節可局部提高密度，需同屏校驗）。一般車寬約 2 m、長 4 m，切片 canvas 起始 48×80；大車用 64×96；水平每 voxel 1/16 m，垂直相同，約 18–40 層。這是資產取樣格而非畫面解析度。切片數依實際高度算，不硬套每車相同層數。保留車輛原點、輪軸、方向與掛點。

畫面基準 640×360（效能 480×270、高品質 960×540）；UI 使用 CSS/向量高解析度層。整數縮放優先，任意 iframe 尺寸以等比、最小黑邊或自適應顯示處理，不拉伸畫面。移動相機避免量化世界座標造成抖動，優先測試時域穩定；遠景 mipmap 或 LOD 抑制閃爍。畫面不疊整屏 CRT 濾鏡；使用者可選弱化像素、震動與動態 FOV。

日光預設：暖米色主光自左上方斜照，冷藍環境填光，柔和但清楚的短接觸陰影。材質只留 3–4 個主要明暗階，不加寫實金屬反射。車底有椭圓／實際投影陰影；樹影可烘焙；路面不能陰影太黑看不清。夜景以暖色窗燈、車頭燈、少量霓虹點亮路徑，不做全場紫色。

玩家車在高角追車畫面位於 x=50%、y=68%，高度約佔 13–19% 畫面；前方留 55–65% 有效預判空間。低角追車可增至 22–28% 畫面高度。第一人稱地平線約在 y=42–48%，儀表板只占底部 20–28%，道路中心不可被方向盤遮蔽。大型建築、樹木不能遮車：高角模式採遮擋檢測及局部淡出／cutout，低角模式使用道路視距與相機避障。

## 4. 造型與環境密度

每個場景有 1 個大型地標、3 個中型記憶點、至少 5 種可重用的小道具群。道路旁每 10–20 m 可有一組主題道具，但轉彎外側及分岔視線走廊保持乾淨。路面約 60–70% 中性低頻，指示與護欄約 20%，高飽和焦點不超過 10%。路緣紅白條紋、黃色箭頭、藍綠維修道、金色目標有固定語義。非競賽裝飾不能比賽道目標更亮。

建築模組：底座、牆、屋簷、窗門、招牌、屋頂設備、細節。路邊房屋用 2–3 種基礎體量、三色組合和可更換招牌；要有屋簷厚度、側面窗、背面、門把，低視角不可只是一張正面 billboard。樹木用剪影與 3 層葉團，不做單顆球；圍欄有實際間隔、合理高度。道路接縫不得有裂洞，跳台上坡與落地區均有可讀標誌。

角色非 MVP：可使用小型戴頭盔的卡通車手（無需下車），只露簡化頭盔與手套，避免每台車都製作人體 rig。觀眾遠景為合批的 2–3 幀像素動畫，不需要 AI 或碰撞。

## 5. 動畫、VFX 與音畫統一

| 事件 | 視覺 | 聲音 |
|---|---|---|
| 加速 | 車尾 2–3 條短像素速度線、輕微車頭抬起 | 引擎升頻 |
| 甩尾 | 粒子為 2–5 px 不規則方塊群、三階火花、胎痕 | 輪胎摩擦分層 |
| 氮氣 | 湖綠／奶油黃尾焰、短拉遠 | 短推進音 |
| 撞擊 | 4–8 個卡通碎片、輕震、短促 `BONK!`（可關） | 機械碰撞 |
| 跳躍 | 陰影距離、懸吊伸縮、落地煙塊 | 起跳、落地兩段 |
| 改裝 | 零件卡入、扳手圖標、0.4 秒安裝閃光 | 金屬扣合 |
| 王冠 | 浮空金冠及地面圈，位置標示 | 短號角 |
| 結算 | 棋盤旗滑入、獎盃彈出、彩紙（可略過） | 3 秒復古銅管 |

音樂方向：原創／合法授權的 rockabilly、surf rock、輕爵士銅管與機械打擊，鼓點短循環。引擎至少低／高兩層可依 RPM 混音，三類車音色不同；不需真實車型採樣。介面音清楚且短；音樂、音效、引擎獨立音量。禁止未授權歌曲、真實品牌標誌。

## 6. 美術驗收板與優先製作

必須先建立一組可比較的 reference，而非以 AI 概念圖當已可用資產。固定測試場同一光照、同一車、同一地標，輸出：高角追車、低角追車、第一人稱、車庫四視圖、切片爆炸圖、場景俯視路網、Menu、HUD、結算。每張標註視角及使用版本。

P0 基準車 Cherry Bomb，P0 基準地標 Motorville 的汽水瓶塔加油站；P0 基準 UI 首頁與 HUD。這三者先確定顏色、像素尺度與形體，再批次製作其它車和地圖。接受標準：一眼辨識車頭／車尾／車種；低角無切片空隙；四視圖比例一致；道路標識清楚；在 640×360 原生畫面可讀；10 秒內無明顯抖動、過量特效；與既定 reference 的輪廓、色調、構圖一致。不合格需修正幾何或貼圖，不能只提高解析度或加 Bloom。


---

# 03｜完整載具圖鑑、造型、改裝規格

12 種載具是完整產品設計目標；MVP 先 V01–V03。每輛都可共用駕駛、輪軸、引擎音、掛點與物理代理，不為每輛寫獨立 Controller。三個首發車型以相同賽事條件平衡，不追求一台全能。

## 1. 十二種車的造型設定（資產製作依據）

| ID／名稱／定位 | 外部輪廓與材質細節 | 塗裝／駕駛艙 | 操作特色 |
|---|---|---|---|
| V01 Cherry Bomb 櫻桃肌肉車（MVP） | 4.2×2.05×1.45 m；長引擎蓋、雙圓燈、水平鍍鉻格柵、短車尾、外擴後輪、車頂小白條，前低後高；雙排氣管、細尾翼 | 賽車紅／奶油雙條／午夜藍窗；圓形雙錶、奶油白三幅方向盤、紅皮革儀表台 | 極速及尾流優勢，泥地弱 |
| V02 Mud Hound 泥地獵犬（MVP） | 3.75×2.12×1.85 m；短鼻越野 buggy、可見防滾架、粗胎、外露彈簧、車頂小備胎、前護槓與雙方形霧燈 | 芥末黃／橄欖綠／黑輪胎；外露儀表管、橘指針、開放式擋風架 | 越野、跳台、高容錯；直路極速較低 |
| V03 Pocket Rocket 口袋火箭（MVP） | 2.8×1.70×1.10 m；小型開放 kart、短尖鼻、獨立四輪、側面圓號碼板、誇張後置風冷引擎、單支短排氣 | 湖綠／奶油白／紅號碼；小方向盤、單錶、露前輪 | 加速、轉向優秀；怕碰撞 |
| V04 Sidewinder 響尾甩尾車 | 4.0×2.0×1.35 m；楔形小跑車、低鼻、寬後輪、彈出式風格方燈、鴨尾、側裙與輪拱開口 | 梅紫／奶油閃電／橘線；水平轉速表、深紫內裝 | 甩尾蓄能及連續彎 |
| V05 Big Iron 大鐵牛 | 4.8×2.35×2.20 m；短貨車式車頭、雙層保險桿、巨輪、可見粗底盤、鉚釘護板、豎排煙管 | 焦糖橘／深藍／金屬；高坐姿、粗方向盤、機械大錶 | 高重量、搶冠、撞擊穩定；煞車距離長 |
| V06 Cargo King 貨運之王 | 4.6×2.1×1.8 m；圓鼻復古 pickup、木板貨斗、貨斗可見裝載、後擋泥板與側踏板 | 奶油白／湖綠車門／木褐；雙座簡化內裝、矩形速度表 | 最高載重，速度中低 |
| V07 Dust Devil 沙塵惡魔 | 3.9×2.15×1.70 m；沙地長鼻 buggy、左右不對稱備胎、裸露管架、頂部旗桿、窄前寬後胎 | 沙黃／賽車紅／黑；防塵玻璃、小型羅盤造型錶 | 沙地與長跳優勢 |
| V08 Soda Pop 汽水配送車 | 3.6×1.9×2.15 m；圓頂配送 van、側面汽水瓶原創圖案、短小輪拱、後部對開門、車頂瓶蓋型裝飾 | 湖綠／奶油／紅；寬窗、雙圓錶、瓶蓋旋鈕 | 中型貨運、穩定轉彎 |
| V09 Road Hog 公路霸主 | 4.5×2.2×1.45 m；誇張美式 hot rod、外露巨大 V 型引擎、細前輪粗後輪、三道進氣槽、短排氣組 | Midnight 藍／火焰橘／奶油；極簡金屬儀表、黑握把 | 強爆發、尾流與短距離衝刺；轉向弱 |
| V10 Frost Cruiser 冰原巡航者 | 4.1×2.05×1.55 m；圓弧 wagon 車頂、白邊輪胎、車頂行李架、前霧燈與防雪護板 | 冰藍／奶油／深藍；暖棕內裝、暖色儀表 | 冰面抓地、穩定性 |
| V11 Couch Comet 沙發彗星 | 3.15×1.85×1.55 m；真正沙發輪廓固定在玩具底盤，兩側扶手、後方雙推進管、底盤四輪與安全框架，不需角色模型 | 赭紅坐墊／湖綠底盤／黃色火箭；小型方向盤、固定簡易儀表 | 娛樂模式的推進與轉向取捨 |
| V12 Wrench Wagon 扳手工程車 | 4.4×2.25×2.25 m；短軸工程拖車、外露液壓管、後拖鉤裝飾、前推板、車頂警示燈，不做獨立怪手控制 | 芥末黃／午夜藍／紅白警示紋；高坐姿、兩個機械表與操作桿裝飾 | 機關與碰撞優勢，低極速 |

製作尺寸為擬定世界尺度，含輪胎但不含短暫特效；可在灰盒驗證後微調。車種輪廓不可僅透過重新上色區別。無真實車廠格柵標誌、品牌名稱或直接仿製特定車款。

## 2. 車輛性能初調表（相對係數，以 1.0 為基準）

| 車型 | 極速 | 加速 | 轉向 | 重量 | 越野速度修正 | 載貨箱 |
|---|---:|---:|---:|---:|---:|---:|
| V01 | 1.10 | 1.00 | 0.90 | 1.00 | 0.90 | 1 |
| V02 | 0.95 | 1.03 | 1.05 | 1.10 | 1.22 | 2 |
| V03 | 1.00 | 1.16 | 1.18 | 0.65 | 0.92 | 1 |
| V04 | 1.04 | 1.02 | 1.15 | 0.90 | 0.95 | 1 |
| V05 | 0.86 | 0.82 | 0.78 | 1.70 | 1.14 | 3 |
| V06 | 0.88 | 0.86 | 0.88 | 1.45 | 1.05 | 4 |
| V07 | 0.98 | 1.05 | 1.00 | 1.05 | 1.25 | 2 |
| V08 | 0.93 | 0.93 | 1.00 | 1.25 | 1.00 | 3 |
| V09 | 1.15 | 1.12 | 0.77 | 1.10 | 0.85 | 1 |
| V10 | 0.98 | 0.98 | 1.04 | 1.15 | 1.10 | 2 |
| V11 | 0.94 | 1.10 | 0.80 | 0.90 | 0.95 | 1 |
| V12 | 0.84 | 0.86 | 0.83 | 1.60 | 1.12 | 3 |

越野乘數與表面基準乘數相乘，上限 1.0（相對該車柏油極速）；冰面、沙地車型另加專屬修正，首版不使用。MVP 以 GP 三車的中位完賽時間差在 5% 內為調整目標（同等技術、合理選路、20 組種子）；王冠不直接以車速平衡，測各車平均持冠時間與搶奪機會。

## 3. 模組化零件

MVP 4 槽：Engine、Tires、Suspension、Rear Kit。完整 7 槽：另加 Bumper、Wing、Utility；外觀另含 Paint、Decal、Roof Decoration 不影響性能。不同尺寸以 S/M/L 掛點規格或適配器，不允許零件穿模。基礎車輛四槽均有預設件。

| 槽 | 12 個首版功能件 | 效果及取捨（相對該車） | 外觀 |
|---|---|---|---|
| Engine | E01 Stock / E02 Turbo / E03 Torque | 基準 / 極速 +12%、轉向 -5% / 加速 +14%、極速 -5% | 銀蓋 / 雙進氣紅蓋 / 橘色粗管 |
| Tires | T01 Street / T02 Drift / T03 Dirt | 基準 / 甩尾蓄能 +25%、直線抓地 -8% / 泥草速度 +18%、柏油極速 -5% | 普通黑胎 / 白邊窄胎 / 粗齒泥胎 |
| Suspension | S01 Stock / S02 Low / S03 Rally | 基準 / 柏油抓地 +12%、越野速度 -10% / 越野速度 +10%、直線加速 -5% | 普通彈簧 / 低矮紅簧 / 外露黃簧 |
| Rear Kit | R01 Stock / R02 Booster / R03 Stabilizer | 基準 / 氮氣極速加成 22%→28%、耗能 +15% / 回正速度 +20%、極速 -4% | 短排氣 / 雙火箭管 / 短穩定翼 |

所有乘數同槽覆蓋、異槽相乘，總速度係數限制在基礎車 ×0.80–1.30；抓地及加速另有資料表上下限。安裝零件更新 Mesh 掛點與統計數值，但不在高速中突然改變碰撞體尺寸；大車體變更只在賽前。輪胎尺寸變化採相容範圍，保持地面接觸與 collider 一致。零件必有名稱、icon、兩行效果、掛點、相容性、資產 ID。

完整 60 件規劃：引擎 10（Stock、Turbo、Torque、Twin Carb、Supercharger、High Rev、Eco、Heavy Diesel、Electric、Rocket）；輪胎 10（Street、Drift、Dirt、Slick、Rain、Ice、Sand、Wide、Heavy、All Terrain）；懸吊 8（Stock、Low、Rally、Soft、Stiff、Long Travel、Jump、Heavy）；後組 8（Stock、Booster、Stabilizer、Twin Exhaust、Cooling、Long Boost、Quick Boost、Tail Guard）；保險桿 8（Stock、Tube、Chrome、Push、Heavy、Spring、Rally、Light）；尾翼 8（Stock、Ducktail、High Wing、Short Wing、Twin Fin、Flat、Rally、Air Brake）；特殊設備 8（None、Grip、Offroad Burst、Shield、Quick Align、Cargo Clamp、Crown Guard、Energy Saver）。每項須有明確 trade-off 才開放競技；不承諾所有零件首版可用。後續新增 30 個塗裝、20 個純外觀裝飾。

## 4. 車輛資產交付標準

每車交付：四視圖正投影（前、後、左、右）＋頂視圖、3/4 beauty render、切片 atlas + JSON、封閉外表面 GLB、輪胎/車身/前後組件分件、簡化碰撞代理、駕駛艙、96×96 車庫 icon、色票與原始 .blend。MVP 只製作 1 套共用駕駛艙，適配 3 車的相機掛點、車蓋、色彩及方向盤位置；V01 專屬艙先達到美術基準，V02/V03 如遮擋或開放式車艙差異明顯則做簡化專用版本。完整版所有車各有駕駛艙。

四視圖使用等比例、同一物件、無透視、背景透明或純色便於分割，禁止多角度各自重新發明細節。最可靠流程是以單一 Blender 模型做五視圖及切片，不將 AI 四視圖直接當一致的模型。

車輛視覺驗收：0/45/90/135/180/225/270/315 度水平及俯角 0/15/45/60 度截圖，車輪轉動、轉向、車身傾斜、日夜、三視角、零件組裝；所有場景無破面、無輪胎浮空、無透明邊緣、前後可區分。首版三車各自至少一張在同一賽道競速的比較圖。

## v1.1 物理調校
十二車的 SI 參數及首版12件精確乘數見 VEHICLE_TUNING.md；造型、功能取捨與掛點仍依本文件。


---

# 04｜八張地圖、場景與關卡規格

## 1. 地圖共通規則

所有賽道是封閉／半開放的真 3D 場景，不是開放世界。每張有外環競速路線、可封閉內部連接網、不同地表、至少一個路線決策與特色地標。分岔不能跳過必經檢查點；主線須永遠可達。長度為規劃值，實際以灰盒車速跑測調整。大獎賽單圈目標 40–60 秒，3 圈約 2–3 分鐘，含結算前完整競賽。首版所有高度變化有限（坡度約 8–15°，跳台約 15–20°），低角攝影機也有合理視距。護欄以真實碰撞代理而非貼圖處理。

| ID | 地圖／主題 | 目標路長／模式 | 主色與主地標 | 決策與機關 |
|---|---|---|---|---|
| M01 | Motorville Fairgrounds 汽車嘉年華園區（首發） | 主環 900 m；GP、CC，後續 CP/CG/ST | 草綠、奶油、紅、湖綠；巨型汽水瓶加油站塔 | 柏油/泥地捷徑、維修車道、中央路網、小跳台 |
| M02 | Cactus County 仙人掌公路 | 1,100 m；GP、TT、ST | 沙橘、焦糖、青綠、天藍；巨大甜甜圈餐廳 | 砂地峽谷抄近、舊鐵路平交道、峽谷跳台 |
| M03 | Seabreeze Boardwalk 海風木棧港 | 850 m；GP、CG、CP | 湖綠海水、珊瑚橘、奶油；復古燈塔 | 木棧道、漁港貨櫃、升降橋、沙灘捷徑 |
| M04 | Maple Ridge 秋楓山道 | 1,050 m；GP、ST | 楓紅、金黃、森林綠；山頂木造觀景塔 | 連續髮夾彎、泥土林道、落葉滑區、單向山坡 |
| M05 | Wrenchworks 瘋狂機械工廠 | 780 m；GP、TT、CG、CC | 工業黃、鋼灰、墨藍；巨型機械齒輪塔 | 輸送帶、閘門、升降台、貨物支線 |
| M06 | Neon Boulevard 午夜電影大道 | 900 m；GP、CP、CC | 午夜藍、酒紅、暖黃、湖綠；汽車電影院銀幕 | 巷道捷徑、交通號誌、停車樓斜坡、暖霓虹 |
| M07 | Snowcap Lodge 冰雪度假村 | 1,000 m；GP、ST、TT | 冰藍、奶油雪白、松綠、磚紅；鐘塔滑雪旅館 | 結冰湖面、雪路、雪閘、跳台；冰胎有利 |
| M08 | Rocket Pier 火箭遊樂碼頭 | 720 m；GP、LS、ST、RB | 芥末黃、莓紅、湖綠、奶油；巨大火箭摩天輪 | 旋轉平台、彈跳地板、可崩塌板、橋段 |

## 2. M01 首發場景：Motorville Fairgrounds

### 美術目標

白天的美式復古小鎮賽車嘉年華：溫暖陽光、修剪草坪、奶油底紅色棋盤旗、湖綠加油站、汽水瓶塔、黃色與紅白條紋帳棚、木看台、三間改裝車庫、老式公路餐廳與遠方圓丘。畫面不可只是空曠草地和一條路。從低角看，建築要有門窗、牆面與屋簷；從高角看，屋頂、招牌及路網可辨識。

### 空間規劃

世界範圍約 270×220 m，X 東西、Z 南北，Y 向上。以中央 (0,0) 為中心；外環中心線依草圖點作可平滑曲線，右行／順時針：S(-75,+75) → A(-110,+40) → B(-105,-50) → C(-65,-85) → D(+35,-85) → E(+105,-50) → F(+110,+15) → G(+75,+75) → H(+15,+92) → S。為灰盒控制點而非精確 900 m，調整曲線長度與彎道後以實測圈時定尺寸；不可因長度文字硬拉直線。主路寬 9–12 m、起跑直道寬 14 m，支路 6–8 m，維修三車道各約 3 m，主線與維修道間有安全分隔。外環有不對稱 S 彎與一段高速彎，避免純矩形跑道。

```text
                         北 (-Z)
    [觀眾看台] ── B ═══ C ═════ D ── [汽水瓶塔]
        ║          ╲       │          ╲
        A           ╲   [市集]          E
        ║   泥地捷徑  ╲── 中央廣場 ──── ║
        ║               │       [物流區] F
        ╚══ S ═══════ H ═══════ G ══════╝
          起終點     維修三車道       跳台支線
                         南 (+Z)
```

示意只標功能與相對位置；工程以 graph 的 spline、checkpoint、branch rejoin 和 nav cost 為準。實際方向以 S→A→…→H→S 為準。維修分岔在 H→S 段，三條相同基準代價通道及直走主線，下一圈生效；出入口合流有至少 20 m 直線，避免立即碰撞。

| 區段 | 實際設計 | 美術物件 |
|---|---|---|
| S 起終點 | 8 台 2×4 交錯起跑格、計圈閘門、直道 | 棋盤旗門架、計時塔、輪胎牆、觀眾看台 |
| A–B 外環西側 | 中速 S 彎、草地容錯緩衝 | 矮樹、白木圍欄、彩旗、露營車 |
| B–D 北側 | 快速直線、彎前指示、可見主地標 | 汽水瓶塔、加油機、餐廳招牌、路燈 |
| D–F 東側 | 一個急彎、一個寬彎；物流支線 | 貨箱、矮倉庫、貨車、地面箭頭 |
| F–H 南側 | 低風險小跳台支線，柏油合流 | 跳台、輪胎護欄、贊助旗（虛構品牌） |
| H–S 維修道 | 三條候選零件通道＋主線 | 紅/黃/湖綠門架、車庫、零件圖標牌 |
| A/C–E 內部 | 泥地捷徑經共同必經 gate，主路並行 | 草坡、乾泥、木橋、泥地指示 |
| 中央廣場 | CC 王冠出生與追逐，連接內部路網 | 圓形低矮噴泉基座（不可擋路）、攤棚、計分牌 |

CP00 起終點；CP01 A；CP02 B；CP03 C 或同進度分支門；CP04 D 或分支門；CP05 E 合流；CP06 F；CP07 G；CP08 H；CP00 結圈。分支 gate 必須提供相同邏輯進度並確保順序；不可用 Euclidean 終點距離計排名。所有重置點朝賽道正向、足夠空位；CC 使用模式專用 safe spawn，不使用 GP 計圈。

### M01 場景交付與預算

唯一地標 1；建築基礎 6（加油站、diner、車庫、倉庫、看台、市集攤位）；樹 3 變體；草團 3、花叢 2、石頭 3；輪胎堆 2、交通錐 2、護欄 3、旗幟 2、加油機 2、招牌 6、貨箱 3、路燈 2、跳台 1、起終點門 1、維修門 3（共用模型換色）、地表 3、路緣及道路 mesh 模組 8；觀眾與停放車可 P1。數量是獨立資產變體，不是場景實例，重複使用並變換位置與顏色。

首版需交付可行駛灰盒及精緻展示路段（起跑到首彎含汽水瓶塔視線）後，再鋪完整圖。三視角從起跑、分岔、跳台、彎道、維修道各截圖；有效道路寬度、視距、Bot 與玩家碰撞確認。不接受空白路段長達 10 秒無視覺記憶點，但不要為此放置阻礙視線的高物件。

## 3. 其餘七張場景美術詳案

### M02 Cactus County｜仙人掌公路
美術：橙色岩柱、奶油砂土、復古紅白路牌、青綠仙人掌、稀疏電話線桿與路邊餐廳。主地標是巨大甜甜圈招牌（原創 `Dusty Donut`）。三個記憶點：峽谷岩拱、廢棄火車停靠站、汽車旅館。外環先下坡進沙漠，再穿岩拱回餐廳；直線車走柏油、越野車走沙地小峽谷，跳台要有寬落地區。機關為可預告平交道欄杆，安全旁路常開。資產：岩柱 4、岩拱 1、仙人掌 4、旅館房間模組 3、餐廳 1、火車道具 2、風滾草 1、油桶 2；陰影冷紫棕，不用寫實沙漠貼圖。

### M03 Seabreeze Boardwalk｜海風木棧港
美術：淡青海水、大紅燈塔、藍白木屋、粉橘漁具店、條紋遮陽棚、木棧道與小遊艇。地標燈塔，記憶點為開合橋、冰淇淋車、魚市場。外環沿海岸公路再繞港區；短沙灘支線可避開木橋；橋啟動前提示 3 秒且不可完全封路。貨箱交付點分布市場與倉庫，水域為落水重置區。資產：木屋 3、碼頭 4、燈塔、貨櫃 3、吊橋、漁船 2、救生圈、沙灘椅 2、水面 shader；反光克制，使用像素波紋與白浪線。

### M04 Maple Ridge｜秋楓山道
美術改為美式阿帕拉契山區／新英格蘭秋色，不延續日式神社。暖楓林、米白木屋、松木護欄、紅色穀倉、復古山間汽車旅館、山頂觀景塔。路線由山腰爬坡至觀景點，經連續髮夾彎下降；泥地林道較短但彎多，主線落葉區有清楚標記。地標觀景塔、記憶點穀倉、木橋、山頂休息站。資產：楓樹 4、松樹 3、穀倉、觀景塔、山岩 4、護欄 3、橋 1、落葉粒子。坡道與懸崖保持安全重置區。

### M05 Wrenchworks｜瘋狂機械工廠
美術：鋼藍廠房、芥末黃機具、紅磚牆、巨大齒輪招牌與蒸汽煙囪；不做髒亂寫實工業。車輛經外圍快速路、室外輸送帶、開放式車間後返回。機關：輸送帶改變行進速度（±20%）、閘門周期、升降台；所有移動機關使用 kinematic collider 並預警，橋/升降台有旁路。記憶點為吊車、機械手臂展示台、貨物碼頭。資產：廠房 4、齒輪塔、手臂 1、輸送帶 3、閘門 2、升降台、煙囪、貨櫃。安全標示統一黑黃條紋。

### M06 Neon Boulevard｜午夜電影大道
美術：美式汽車電影院、保齡球館、復古 motel、霓虹湖綠與暖紅招牌、街道深藍陰影；天空靛藍，非賽博龐克。外環有一條長商店街與兩個短巷抄近，停車場坡道可跨層；交通號誌為可讀預警機關而非隨機撞擊。地標為巨大戶外電影銀幕（播放原創棋盤旗動畫）；記憶點為保齡球巨瓶、復古鐘、汽車旅館。資產：店面 6、霓虹牌 8、電影院、保齡球、路燈、交通號誌、停車坡道。動態車燈限制數量，其餘烘焙；所有路緣仍可讀。

### M07 Snowcap Lodge｜冰雪度假村
美術：暖窗木屋、磚紅旅館鐘塔、白雪松林、紅綠纜車與滑雪板店。外環繞雪丘，穿過旅館及山腳；冰湖捷徑最短但滑，雪道穩定，坡道長跳只適合足夠速度。雪閘以預告動畫開合，不使用難以預測的大規模雪崩。資產：雪松 4、木屋 4、鐘塔、纜車 2、滑雪旗、冰湖、雪牆 3、雪堆 3。冰面反射使用簡化材質；白色車要有深色輪廓和號碼。

### M08 Rocket Pier｜火箭遊樂碼頭
美術：1950 年代太空夢主題遊樂園，湖綠與莓紅旋轉木馬、火箭摩天輪、奶油色售票亭、棋盤地板。地標火箭摩天輪，記憶點為爆米花亭、旋轉平台、彈跳橋。外環繞園區，支線穿過可旋轉橋；LS 專用中心平台有獨立分段地磚崩塌（graph 管理，不做物理碎裂全場）。旋轉平台可見未來方向，崩塌前 3 秒警示。資產：摩天輪、火箭裝飾 3、攤亭 4、平台 3、木板 3、燈串、票亭、充氣氣球。移動裝飾不干擾競賽判定。

## 4. 地圖資料與組裝流程

TrackDefinition 必含 trackId、version、bounds、surfaceRegions、splineGraph、nodes/edges、checkpointGroups、startGrid、respawnPoints、modeConfigs、interactables、assetManifest、environmentTheme、cameraOcclusionZones、minimapPaths。編輯器輸出 JSON 與靜態 GLB；道路 mesh 與碰撞代理由同一中心線及寬度產出。路網圖是唯一競賽邏輯依據，不以圖片判定。美術模型不得自行改變 checkpoint 與道路尺寸。每次路網改動先跑連通性、逆向防刷、合法分支、Bot 可達及重置點檢查。

驗收每圖：至少 20 次無玩家阻擋 Bot 完賽測試，主路可完賽、所有合法捷徑無漏 CP、無跳過計圈、同類選路有取捨、三視角畫面可讀、低階設備達目標 FPS 或降級可用。MVP 不必同時製作 M02–M08；這些為後續資產規格，不能先生成七張空白地圖假裝完成。


---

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


---

# 06｜Hybrid Sprite Stack 渲染與三視角規格

## 1. 技術決策（不可逆向誤解）

Sprite stacking 是水平切片堆疊技術，不等於完整 3D 模型。純平面切片在斜俯視很好看，低角、近水平及透視視角可能露出層間空隙、alpha 排序問題，尤其第一人稱近距離。由於本作正式承諾三視角，因此 **同一份 Sprite Stack 體積資料衍生封閉表面 pixel/voxel mesh，作為三視角共同的正式渲染資產**。不要為了字面上的 stack 把所有物件變成上百張半透明 plane。純 stack renderer 保留為資產檢查、車庫展示比較及斜俯視實驗；正式遊戲預設封閉 mesh，只有當 A/B 實測風格與效能均通過才在高角度使用即時切片。不要每次切鏡頭重建模型或用不一致的車身造型。

此方案仍是真正 Sprite Stack 資產生產：體積以切片表達、重建輪廓、各模組可疊加與旋轉；最終幾何形式可不同。近看不能失去像素輪廓。對精緻曲面（輪胎、玻璃、車艙、道路）可保留低面數真 mesh + pixel texture，而非粗體素化。不要宣稱四視圖能完美重建未見細節。先做 V01 及一棟加油站的切片、封閉 mesh、真模型比較。

## 2. 座標與資產格式

Three.js Y 向上、世界公尺制、車頭 local +Z，local +X 為車輛左側、local -X 為車輛右側（在 Y-up、+Z forward 的右手座標系，從駕駛座面向車頭；輸入與相機測試確認）。以車身中心地面投影為 pivot； Blender Z-up 匯出轉換到 Y-up；JSON 掛點與 GLB 都使用相同最終座標系。Atlas 每層由底到頂，像素 x 對應 local X、圖片 row 從 local +Z 車頭往 -Z；取樣使用像素中心，需以非對稱紅燈測試鏡像及前後。體素尺寸固定 0.0625 m，PNG RGBA 透明底，alpha 0 空、255 實；透明玻璃另做 mesh 或不透明卡通玻璃。Atlas 每切片四周至少 2px padding / extrusion，保存有效 bounds；每頁目標 ≤2048×2048，超出分頁，不壓縮成 JPEG。

```json
{
  "schemaVersion": 1, "assetId": "vehicle_cherry_bomb_body", "unit": "m",
  "axis": {"up": "+Y", "forward": "+Z", "sliceOrder": "bottom_to_top", "imageRowDirection": "-Z"},
  "voxelSize": 0.0625, "sliceSize": [48,80], "layerCount": 24,
  "pivot": [0,0,0], "gridOrigin": [-1.5,0,-2.5],
  "atlas": {"pages": ["body_atlas.png"], "padding": 2, "layout": "explicit_rects"},
  "slices": [{"layer":0,"page":0,"rect":[2,2,48,80]}],
  "mesh": "body.glb", "palette": "palette_v1",
  "sockets": {"wheel_FL": [0.78,0.34,1.25], "wheel_FR": [-0.78,0.34,1.25], "wheel_RL": [0.78,0.34,-1.25], "wheel_RR": [-0.78,0.34,-1.25], "rear_kit": [0,0.75,-1.9], "cockpit_eye": [0,1.13,0.08]},
  "collider": {"shape":"box","halfExtents":[0.92,0.55,1.95],"offset":[0,0.65,0]}
}
```
示例只列第一個 slice，正式 JSON 須列出全部 24 個且 rect 不重疊。注意 pivot、wheel axle 與 mesh 位置不可由程式各自猜測；validator 驗證座標、實際 GLB bounds、切片重建、輪胎接地及掛點相容。每個可替換件有 socketType、sizeClass、assetId、revision、localTransform，車體不含重複輪胎、可換引擎或尾組件。

## 3. 渲染管線

1. Blender 基礎模型、固定色盤、部件分離，將實心體積依指定網格取樣。需採可靠 inside/outside 或體積化方式，薄片／空腔保留專用 mesh。不要將頂視照片每層複製成相同 sprite。
2. 存出 occupancy + color grid、逐層 PNG atlas，對 occupancy 生成外露面（相鄰空格才出面），同材質同平面 greedy merge；邊界色保留，避免合併後像素糊掉。輪胎、內裝、車窗等保留 mesh 或獨立可動件。
3. 靜態資產區塊化合併或 InstancedMesh；每車不同掛點採少量 mesh。輪胎旋轉、車身 roll、pitch 由動畫變換；Collider 為獨立 Rapier 物件。
4. 預設 WebGL 3D scene → 640×360 WebGLRenderTarget（nearest magnification，視素材測試 minification mipmap）→ 全屏等比放大 → DOM React UI。像素解析度不能取代實際資產的像素尺度。減少 MSAA/後處理，透明 cutout 以 alphaTest（初值 0.5）與 depthWrite；真正半透明特效排序單獨處理。遠距離以 mipmap/LOD 減少 shimmering，整體比較後才定稿。
5. 高低畫質只改 render target、陰影距離、粒子密度、遠景 LOD，不能改競賽視野規則與 collider。UI 總保持清晰。只渲染當前相機，不同時 render 三個世界；mini map 為 2D graph。MVP 後視鏡只做靠近對手提示，不使用第二個即時 render pass。

## 4. 三種視角（同一場賽事）

| 模式 | 攝影機起始配置 | 特性與 HUD | 優先 |
|---|---|---|---|
| High Chase 斜俯視（預設） | OrthographicCamera；俯角 50–60°，距離約 10–15m，視域高度約 18m，前視 4–6m | 畫面下方車身、看得到兩個前方彎道中的當前路段；速度升高時輕微 zoom out（≤12%） | P0 |
| Low Chase 第三人稱 | PerspectiveCamera；垂直 FOV 55–65°，後方 5–7m，高 2–3m，前視 4–7m | 強速度感；相機球形 cast 避障，跟隨偏航而非完整側滑角 | P0 |
| Cockpit 第一人稱 | PerspectiveCamera；垂直 FOV 65°（選項 55–80°），以 cockpit_eye 為起點；near 約 0.05m，far 150–250m 視場景 | 真實 3D 儀表、方向盤隨轉向、少量車蓋，車身內部不遮相機；外部 HUD 仍在 | P1（技術驗證 P0） |

C 鍵與觸控按鈕順序 High → Low → Cockpit → High；保留上次使用設定，可隨時切換。三個相機在當前車輛 pose 上立即求合法位置，透視↔正交用短 100–200ms 淡出淡入／瞬切（reduce motion），不強行線性插值不同投影矩陣、不讓相機穿過地面。相機切換不重置速度、控制、比賽時間、能量及物理。Low Chase 使用阻尼 spring，跟隨車輛長期移動方向，甩尾不急劇繞車；Cockpit roll 限制 ±3°，碰撞震動 ≤0.15 秒，可關；跳躍主要以地平線與陰影呈現，防暈選項鎖水平線。全模式提供視角切換，競技不給某視角額外性能；高角視野資訊更多是使用者偏好，未來排名賽可另定統一視角規則。

## 5. 效能預算（需實測）

| 指標 | 目標 |
|---|---|
| 初次可玩下載 | ≤10 MB 壓縮傳輸，設上限預警；其餘圖鑑/地圖 lazy load |
| Desktop / Mobile | 60 FPS / 穩定 30 FPS；指定參考設備後驗證，非承諾所有機器 |
| draw calls | 典型賽道 ≤180 desktop、≤120 low；renderer.info 實測 |
| 可見三角形 | 約 ≤250k desktop、≤120k low，按體素重建結果調整 |
| 紋理 | 起跑資產解碼顯存估算 ≤64MB；遠景與圖鑑卸載 |
| frame budget | desktop 16.7ms、mobile 33.3ms；看 p95、長任務及掉幀 |
| Physics | 固定 60 Hz，最多補 4 step，過長 dt 不追趕無限循環 |

預算含陰影 pass；以性能 profile 判斷，不以單一 draw-call 數字代表效能。切換視角連續 100 次不增加 GPU 資源；離開賽事 dispose 專用 geometry/material/texture、共用資產引用計數。30 分鐘重賽、切換車種、失焦、WebGL context lost 測試。首版手機預設低畫質，支援自動降級但不頻繁抖動調整。

技術參考：Three.js 官方 [Textures](https://threejs.org/docs/pages/Texture.html)、[Render Targets](https://threejs.org/manual/pages/rendertargets.html)、[Cameras](https://threejs.org/manual/pages/cameras.html)、[Transparency](https://threejs.org/manual/pages/transparency.html)、[InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html)。實作前確認鎖定版本 API；上述是本專案設計參數而非官方預設。


---

# 07｜美術資產生產流程、清單與生成提示詞

## 1. 工具責任

GPT Images：美術概念、統一造型設定圖、配色及 UI 構圖 reference。不是可直接匯入 3D 世界的場景，也不要將整張概念圖當作地圖貼圖。Blender：基礎幾何、五視圖、UV、像素材質、輪軸、掛點、場景模組與 GLB。Tripo（選用）：較複雜的建築或道具初稿，再經 Blender 修比例、拓樸、UV、授權檢查；基本賽車優先 Blender，避免改裝不相容。Claude Code / Codex：建立可重現 Blender Python 工具、切片/mesh exporter、檢查器、Three.js 渲染與場景 assembly；先依 reference 精雕一個基準模型，不允許以大量 primitive 充當完成品。

流程：Art Bible → 核准概念圖 → 單一 canonical Blender 模型 → 五視圖 → 切片/occupancy/mesh → 掛點與碰撞 → 自動 QA → 三視角實機 screenshot → 人工美術審核 → Approved assets。概念圖可以由 AI 生成，成品驗收基於實際遊戲渲染。若未提供 reference，建立占位灰盒與明確 TODO，不能宣稱達到最終美術。

## 2. 初版資產清單與優先級

| Group | P0 基準／原型 | MVP 成品 | 產生方式 |
|---|---|---|---|
| 車輛 | V01 完整車身＋輪胎＋車艙 | V01–V03；3 body、輪胎套組、12 功能件、10 塗裝、共用駕駛艙＋必要變體 | Blender 主；GPT 概念；stack exporter |
| 場景 | M01 起跑首彎與汽水塔 | 6 建築基礎、3 樹、3 草、2 花、3 石、6 招牌、3 護欄、8 路件、2 路燈、2 錐、2 輪胎堆、2 旗、2 加油機、3 貨箱、3 維修門變體、跳台與起終點門各 1 | Blender 模組、instancing |
| 地表 | 柏油、路緣、草 | 柏油/泥地/草、胎痕與箭頭；高度 mesh | 程式道路 + 手工像素貼圖 |
| 機關 | 一個簡化維修道 | 3 零件門、1 跳台、王冠、重置指示 | Blender + 程式動畫 |
| VFX | 甩尾煙、火花、加速 | 灰煙/泥塵/草屑、碰撞、落地、改裝、王冠、彩紙 | 程式粒子/小 sprite atlas |
| UI | Logo、Play、核心 HUD | 22 個 MVP 畫面共用元件，40 icons 規劃，3 車/12 零件/1 地圖/2 模式縮圖 | 原創向量/像素、React CSS |
| 音訊 | 一車引擎低/高、甩尾、碰撞 | 三車音色、氮氣、倒數、改裝、王冠、結果、兩個音樂循環、UI | 原創或合法授權 |
| Reference | V01、M01、Home/HUD | 8 組目標板與對照實機截圖 | 概念圖+實機 |

全量車輛與地圖明細看 VEHICLE_DESIGN、TRACK_DESIGN；上述不是美術已生成的聲明。MVP 不需預製另外 9 輛車及 7 張地圖。先做一個 approved hero vehicle + approved hero building，再量產。首版素材清單要以 manifest 逐項標記 planned / blockout / candidate / approved / rejected，不以文件數量算完成率。

## 3. 路徑與命名

```text
assets/source/vehicles/v01_cherry_bomb/model.blend
assets/source/environment/m01/soda_tower.blend
assets/runtime/vehicles/v01/body.glb
assets/runtime/vehicles/v01/body_atlas.png
assets/runtime/vehicles/v01/body.json
assets/runtime/vehicles/v01/cockpit.glb
assets/runtime/parts/t03_dirt/part.glb
assets/runtime/tracks/m01/track.json
assets/runtime/tracks/m01/static_chunk_00.glb
assets/runtime/ui/icons.svg
assets/runtime/palette/palette_v1.json
references/concept/vehicle_v01_turnaround.png
references/gameplay/m01_high_chase.png
references/qa/v01_comparison.png
assets/manifest.json
```

ID 永久穩定，lower_snake_case；尺寸、方向、pivot、掛點、授權、來源、生成方法、版本、QA 結果保存在 manifest。不要把 .blend、高清概念圖與所有車輛資產放入首載 bundle。輸出工具可重跑；失敗需明確退出碼。任何第三方素材記錄授權及商業使用限制，所有品牌及標誌原創。

## 4. 統一生成提示詞（可複製給 GPT Images）

以下是概念參考提示詞；不是承諾生成圖可直接作為 atlas。每次只改 subject，不改 style lock。提供已核准 V01 與 palette 參考，可提高一致性。

### Style Lock（所有圖片共用）

```text
Original retro American cartoon toy racing videogame, mid-century Americana roadside culture, handcrafted 3D pixel art and sprite-stacked voxel-inspired miniature forms, chunky but sculpted silhouettes, readable shape language, 3-4 controlled cel-like color values, purposeful pixel clusters, crisp nearest-neighbor appearance, warm cream daylight with cool blue shadows. Palette anchors racing red #D94B3D, retro teal #419E9B, mustard #E8B84D, cream #F5E6C8, ink navy #263447. Stylized die-cast toy proportions, original fictional branding. Not photorealistic, not glossy CGI, not Minecraft cubes, no oversized blocky geometry, no blurry AI painterly texture, no excessive bloom, no copyrighted logos. Consistent world scale, readable gameplay paths, believable in-engine assets rather than illustration-only composition.
```

### A. 車輛基準圖（V01）

```text
[STYLE LOCK] One original Cherry Bomb racing car: short muscular vintage American cartoon muscle car, long curved hood, twin round headlights, chrome horizontal grille, wide rear tires, squat body, two cream racing stripes, dark navy blue windows, red body, two exhaust pipes and a modest rear lip. Produce a clean vehicle model sheet with front, rear, left, right and top orthographic views of exactly the same car, aligned scale and wheelbase, neutral background, no labels required. Include a separate 3/4 view only if space allows. No ground shadow in orthographic views. All tire positions, doors, hood and roof silhouettes match. Use the same style as the approved art bible.
```

替換 V02/V03/V04–V12 的 subject 為 VEHICLE_DESIGN 對應描述。建議先單張 beauty render，再要求基於同一核准車產生五視圖；真正五視圖由 Blender 渲染驗收。不可直接將 AI 生成切片用於遊戲而不驗證比例及體積。

### B. 三視角實際競速畫面（M01）

```text
[STYLE LOCK] Actual playable browser arcade racing gameplay target screenshot, 16:9, Motorville Fairgrounds, bright American retro racing festival. A red cream-striped muscle toy car, mustard offroad buggy and teal go-kart racing on a readable gray asphalt track with red-white curbs. A teal vintage gas station with a giant soda bottle tower, cream diner, striped tents, white wooden fences, autumn-free grassy fairgrounds, tire walls and wooden spectator stands. High-angle follow camera at 55 degrees, player car center-lower, road ahead fills most of frame, small unobtrusive HUD: position, lap, timer, minimap, boost and speed. Game-like composition, believable real 3D geometry, crisp pixel rendering, no cinematic angle, no fake excessive typography. Eight competitors in scene where naturally visible, no crowded road that hides route.
```

Low Chase 改 `camera low behind the red car, near 2.5m above ground, perspective, 60 degree vertical FOV target, clear road ahead and visible rear tires`。Cockpit 改 `first-person cockpit of the exact same red car, cream three-spoke steering wheel, simple two analog dials, red dashboard bottom 24 percent, visible hood, road ahead and soda bottle tower in matching positions, horizon near upper middle, no large cockpit obstruction`。三張必須同一地圖路段、同一色彩及同一車身；可用實機模型生成對照，不能各自生成三個世界。

### C. 完整地圖鳥瞰

```text
[STYLE LOCK] An orthographic bird's eye level-design reference of a compact closed-loop American racing fairground, outer asymmetric paved circuit, internal interconnected roads, a dirt shortcut, three parallel upgrade pit lanes with colored archways beside the start straight, central plaza, cargo yard, small safe jump ramp and a soda bottle gas station landmark. Distinct readable road boundaries, no disconnected roads, no text labels, all drivable routes plausible and enough width for 8 cars, game-ready modular buildings. This is a level art target, not a navigable asset.
```

### D. 首頁與車庫 UI 目標圖

```text
[STYLE LOCK] 16:9 polished videogame main menu concept, retro American motor club poster graphic design. Large original italic title PIXEL MOTOR MAYHEM on left, big red PLAY button, cream/ink outlined secondary EVENTS and GARAGE buttons, small Challenges and Records, simple settings and token indicator. Right side a real in-engine style miniature car workshop showing the red Cherry Bomb, mustard buggy and teal kart, warm light, tools and racing flags. Strong hierarchy, bold block typography, cream card surfaces, 2-4px dark outlines and offset shadows. No glassmorphism, no generic mobile UI, no dense dashboards, no excessive logos. Design for mouse, keyboard and touch.
```

車庫改為左側槽位、中央可旋轉車身、右側零件卡＋性能差值；HUD 與結算依 UI_ART_DIRECTION 的 wireframe。不要將概念圖文字當成正式 UI；使用原創字體和實際 React 元件重建。

## 5. 工具與驗收自動化

建議 CLI（待實作，不是假稱已有）：`blender -b model.blend -P tools/blender/export_asset.py -- --asset v01 --out assets/runtime/vehicles/v01`；`bun run assets:validate`；`bun run render:compare -- --asset v01`。依專案實際腳本與工具版本調整。驗證至少：PNG RGBA、atlas bounds、layer count、alpha 閾值、palette、mesh 封閉外表面（有意開放件標註）、bounds 差、socket、輪胎接地、無 NaN、唯一 ID、相容零件、材質／貼圖遺失、渲染截圖、來源記錄。候選模型需 human visual sign-off；自動驗證通過不能代表美術漂亮。


---

# 08｜技術架構、平台與測試

## 1. 技術選型

Vite + TypeScript + Three.js（直接使用渲染 loop，不需要把每車位置塞進 React）、React + Zustand（選單、設定、低頻 HUD snapshot）、Rapier（碰撞與 raycast）、Howler.js 或 Web Audio（音訊，首互動解鎖）、Zod（設定、存檔及資產 manifest schema）、Vitest + Playwright（單元及瀏覽器測試）。使用 Bun 或 pnpm 擇一，鎖版本與 lockfile，保持 static build 可部署。CrazyGames SDK 透過 PlatformAdapter 隔離，沒有 SDK 的本機仍能運作。第一版不需要 Next.js、Supabase、Vercel Functions、專用伺服器；可用靜態預覽部署，CrazyGames 上架另行提交。多人 P2 再評估 Colyseus。

```text
pixel-motor-mayhem/
├── AGENTS.md / CLAUDE.md / PROJECT_STATE.md
├── docs/                    # 設計及規格
├── references/              # 核准 reference / 實機截圖
├── assets/source/           # 不進 web bundle
├── assets/runtime/          # glb, png, json, audio, svg
├── tools/blender/           # export, voxelize, preview
├── tools/asset-validator/
├── src/
│   ├── app/                 # React menu router, boot, localization
│   ├── ui/                  # design tokens, screens, HUD
│   ├── game/core/           # GameLoop, MatchState, seed, events
│   ├── game/input/          # keyboard/touch/gamepad mapping
│   ├── game/vehicles/       # ArcadeController, Surface, Parts, Boost
│   ├── game/tracks/         # Graph, Checkpoints, Spawn, Interactables
│   ├── game/modes/          # GrandPrix, CrownChase, ModeRule
│   ├── game/bots/           # planner, steering, recovery
│   ├── rendering/           # AssetManager, PixelRenderer, Cameras, VFX
│   ├── physics/             # Rapier adapter, vehicle proxies
│   ├── audio/
│   ├── data/                # validated definitions
│   ├── persistence/         # save migrations
│   ├── platform/            # Local / CrazyGames adapters
│   └── tests/
└── public/                  # only deployable runtime assets as needed
```

## 2. 模組邊界與資料契約

`InputFrame` = throttle [0,1], brake [0,1], steer [-1,1], drift/boost/ability/reset, sequence；`VehicleDefinition` = id, baseStats, compatibleSockets, visualAsset, collider, cockpitCamera；`PartDefinition` = id, slot, modifiers, sockets, visualAsset；`VehicleState` = pose, velocity, energy, surface, currentParts, lastSafeSpawn；`TrackDefinition` 依 TRACK_DESIGN；`MatchConfig` = seed, mode, track, laps/duration, botCount, difficulty, allowedParts, modifiers；`MatchResult` = matchId, rank, scores, timestamps, rewards, valid；`SaveV1` = version, tokens, unlockedVehicles, paints, collectedParts, personalRecords, challenges, claimedMatchIds, settings。資料經 Zod 或等效檢查；錢幣不得負值、ID 需存在、版本遷移有 fallback、無效存檔不 silently overwrite。

ModeRule interface 至少 `init(config,world)`、`onEvent(event)`、`update(dt)`、`getSnapshot()`、`isFinished()`、`getResult()`。模式不可控制 camera 或直接寫 React state；事件以 type discriminated union：LapCrossed, CheckpointCrossed, UpgradeInstalled, CrownTransferred, CargoDelivered, RaceFinished 等。`GameSession` 管理一局 state machine：loading → ready → countdown → running → paused (offline only) → finishing → results → disposed；退出另有 abort path。只有 MatchResult 可發獎，使用 matchId 防重複領取。

## 3. 物理與賽事

物理正式採 Rapier dynamic rigid body 唯一積分權威，自製四輪 raycast 懸吊、輪胎抓地、引擎與受限 yaw assist；詳細公式及更新順序見 VEHICLE_PHYSICS.md，車型與配件見 VEHICLE_TUNING.md，測試見 PHYSICS_TEST_SPEC.md。禁止雙重積分、每幀 teleport 或硬改速度。Phase 0 可靜態展示，Phase 1 必須完成正式 controller。

檢查點使用有方向性的 trigger/gate 與 ordered group，驗證越過前後位置與行進方向；分支可對應等價 group，但不得跨越未完成 group。排名先圈數、有效段落、段內投影進度與時間，完賽鎖定。重置扣時間（初始 1 秒）或停頓，回最近合法安全點，保留現有已完成 CP，不得瞬移跳過進度。迷你地圖讀同一 graph。單圈時間與速度需實測，不把 map 目標長度當已確認性能。

Render loop：requestAnimationFrame → 讀輸入 → 累積固定 simulation step → physics/collision/賽事事件 → 插值 visual → 更新 active camera → render target → UI 低頻 snapshot（HUD 10–20Hz，必要欄位事件即時）。主迴圈不在每幀建立大量新物件、不在 render 中呼叫 setState 車輛位置；各 screen dispose 與音訊停止。

## 4. CrazyGames 發行規格

截至 2026-11-24 官方文件：Basic Launch 可先以基本實作發布，營利關閉；Full Launch 需要符合完整整合要求（含 SDK），是否升級依遊玩時間、留存、轉換率、CTR 等指標。官方初始下載限制 ≤50 MB，手機首頁資格相關目標 ≤20 MB（依技術規範）；本專案採更嚴格 ≤10 MB 壓縮首載設計目標，不是平台強制 10 MB。初始下載以 SDK gameplayStart 或官方所述測量方式為準。

PlatformAdapter：init、loadingStart/Stop（依當前 SDK 實際 API）、gameplayStart/Stop、happyTime（如適用）、storage、requestAd（Full Launch 才啟用）。不要假設所有 API 一定可用；核對 SDK 版本。GameplayStart 在玩家真正可控的跑局開始時，不假造事件降低載入數據；暫停、結算、回選單正確停止。Basic Launch 不請求廣告；Full Launch 如有廣告僅 SDK 支援、合理結算間隔，首局不強迫，廣告期間暫停單人狀態及音訊，失敗或取消可恢復；獎勵僅純外觀或代幣且不影響競技平衡。不用外部廣告或導流。首局需適齡、易理解、畫面可讀、無強制登入。依 SDK locale fallback English；不收集不必要的個人資料。平台條文上架前重新確認。

來源（官方，查閱 2026-11-24）：[Technical](https://docs.crazygames.com/requirements/technical/)、[Introduction](https://docs.crazygames.com/requirements/intro/)、[Gameplay](https://docs.crazygames.com/requirements/gameplay/)、[Quality](https://docs.crazygames.com/requirements/quality/)、[Advertisement](https://docs.crazygames.com/requirements/ads/)、[SDK](https://docs.crazygames.com/sdk/intro/)、[Basic Launch Metrics](https://docs.crazygames.com/resources/basic-launch-metrics/)、[First Frame](https://docs.crazygames.com/resources/getting-to-the-first-frame/)。

## 5. 測試與遙測

單元：車速上下限、甩尾蓄能不重複、加速耗能、零件組合與相容、checkpoint 正反向及分支、排名、王冠轉移保護、存檔遷移、獎勵 idempotence。整合：Bot 完賽、碰撞/坡道/重置、車輛切換、資產 loader、失焦、錯誤回復。Playwright：首次開賽、方向輸入、C 三視角循環不中斷、pause/resume、結果及重賽、車庫改裝、英文／繁中、手機 touch、無 SDK fallback。視覺：固定種子與固定相機截圖對照 reference，人工檢查像素、遮擋、材質、HUD、實際路線。渲染 CI 可用 headless WebGL 能力時測；不能時須記錄本機實機證據，不虛構測試。

本機 debug overlay（發行關閉）：FPS、frame p95、draw calls、triangles、render target size、physics steps、速度、slip angle、surface、lap/CP、Bot nav target、camera mode。事件（隱私友好，不含個資）：boot、first_control、race_start、race_finish、rematch、mode_select、camera_change、garage_open、upgrade_choice、asset_error。先用本機或平台允許的指標；不要自行注入追蹤服務而違規。產品實驗：第一局 GP 完賽率、重賽率、視角使用率、選路/改裝分布；未收集數據不填虛構百分比。


---

# 09｜階段開發、驗收與擴充

完整設計不等於首版實作。以一人＋AI 協作、業餘時間及視覺品質為考量，建議技術/玩法原型約 1–2 週，產品 MVP 約額外 4–8 週的工作量（非交付保證；取決於美術基準及實測）。不要把全部車輛、地圖、UI 一次生成完。以可玩且可驗收切片逐階段推進。

| 階段 | 工作 | Gate／驗收 |
|---|---|---|
| 0. Art & Render Spike | 建立 repo、設計 tokens、V01 模型+切片+封閉 mesh、汽水塔/加油站、測試路面；固定三視角截圖 | 同一車及世界三視角一致，低角無缺面，輪軸接地，640×360 像素與 UI 清晰；選定正式 renderer |
| 1. Driving Playground | 一台車可駕駛、轉向、甩尾、氮氣、坡道、碰撞、重置、三相機切換、聲音初稿 | 連續駕駛 5 分鐘不卡死；按 C 不影響物理；可重複完成彎道；手機操作可用；手感人工簽核 |
| 2. Graybox GP | M01 完整道路灰盒、分岔、維修道、CP、計圈、排名、7 Bots、結果 | 20 組種子 Bot 可完成比賽；合法分支不漏 CP，逆向不可刷圈，重賽及獎勵不重複 |
| 3. Vertical Slice | 起跑至第一個彎高品質美術，三車與 12 零件逐步製作；首頁、車庫及 HUD 正式風格 | 美術 reference 對照、同屏車種辨識、維修道 trade-off；穩定效能、無占位冒充成品 |
| 4. MVP | 鋪完整 M01，美術/音訊、GP 完整流程、Crown Chase、存檔、設定、挑戰、語系、觸控、平台 adapter | GP/CC 可玩、回選單/重賽無阻、實際首載與 p95 FPS 測試、手機/桌面 QA、授權清單 |
| 5. 發行驗證 | CrazyGames submission，修整封面及前 10 秒、崩潰與留存分析 | 提交前重查平台規則；不假設必通過 Basic/Full Launch；收真實玩家數據後才擴充 |
| 6. P1 擴充 | M02–M05、V04–V09、Checkpoint、Cargo、Terrain、配件和賽事變異 | 依資產預算與數據逐張圖；每個模式可重用底層且獨立驗收 |
| 7. P2 擴充 | M06–M08、V10–V12、LS/ST/RB、每日挑戰、多人與桌面可行性 | 先證明網路權威與同步、8 人連線、作弊防護；不影響單人可用性 |

## 美術審核門檻（全階段）

- 先做一台高品質基準車、一個高品質地標、一個高品質 UI，而不是先填滿資產清單。
- 模型與 reference 逐項比對：輪廓、比例、細節、色盤、像素、光照、構圖；同時提供三視角與車庫展示。
- placeholder 可用於灰盒，但須有明確標記並列入待辦；正式發行畫面不留占位。
- 避免「多一個 Shader 就變漂亮」：若輪廓、材質及場景設計錯，回資產本身修正。
- 新車與新圖只在前一個基準資產通過後批次擴增；不自動將所有 AI 圖片視為 approved。

## DoD

功能驗收通過、錯誤路徑測試、圖與實際畫面一致、效能數據附設備與條件、無未授權素材、無 blocker、PROJECT_STATE 更新（含 commit 或實際檔名、執行命令、測試真實結果、截圖路徑）。一局遊戲從進入到結果再重賽可正常操作才稱 MVP；不能把可旋轉車模型的靜態頁當作遊戲。

## v1.1 物理 Gate（補充）
Phase 1 依 PHYSICS_TEST_SPEC 的單車門檻；Phase 2/3 補齊碰撞、8車耐久、三車平衡及配件回歸。任何未測項目保留 pending。物理數值與美術簽核各自獨立，不可互相取代。


---

# 10｜車輛物理與駕駛控制規格 v1.1

## 1. 設計契約

Arcade-Sim Hybrid：可預測、可救車、容易上手，保留慣性、抓地極限、地形與跳躍。不是完整輪胎有限元素模擬。所有公式與係數是初調假設，須經 PHYSICS_TEST_SPEC 實測，不宣稱完美。物理以本文件為權威；車型與配件以 VEHICLE_TUNING / VEHICLE_DESIGN 為權威；美術與 UI 保持 v1.0。三視角共用物理；Sprite Stack/封閉 mesh 不得當作物理形狀。Bot 不可使用額外物理特權。

採 Rapier dynamic rigid body 為唯一位置、速度、姿態積分權威；自製 controller 每步提供力、衝量及受限扭矩。禁止再以自行積分位置覆蓋剛體；禁止每幀 setTranslation、硬改水平速度、為轉彎直接旋轉 mesh 假裝物理。僅合法重置允許瞬移。若原型已有其他方案，先記錄遷移與比較，正式 gate 以此契約為準。

## 2. 單位、座標與步進

SI：m、kg、s、N、rad；UI km/h = 3.6 × 水平速度。Three/Rapier +Y 向上、車頭 local +Z、local +X 向右。正轉向為向右，yaw 繞 +Y。g=(0,-9.81,0)。固定 dt=1/60 s；每 render frame 累加 clamp(frameDelta,0,0.1)，最多 6 substeps，超額時間記錄 droppedTime，不能以大 dt 補跑。離線暫停清除 accumulator；失焦清除鍵盤。前後 state 插值渲染（四元數 slerp），攝影機不可回寫物理。每 tick：讀 input → wheel raycast → surface/normal → controller forces → world.step → contacts/energy/race → snapshot。每 step 清除本 controller 上一步的持續力/扭矩，再統一施力；勿清除其他系統未提交的力。

符號：clamp(x,a,b)、lerp(a,b,t)、saturate(x)=clamp(x,0,1)，smooth(x)=x²(3−2x)（輸入先 clamp）；expApproach(x,target,tau)=target+(x−target)exp(−dt/tau)。所有向量在世界或明示局部座標，角度計算使用 rad。投影 P(v,n)=v−n dot(v,n)。

## 3. 接地、懸吊與車身

每車四個 wheel anchor 由掛點與 wheelbase/trackWidth 決定；向車身局部下方 raycast，排除自身、其他車、trigger，取合法可行駛 collider。ray 長度 restLength+travel+radius。壓縮 x=clamp(restLength−(hitDistance−radius),−travel,travel)，壓縮速度可用接觸點相對地面速度在 ray 方向投影（向下為正）。每輪 spring k=(m/4)(2π f)^2，damper c=2ζ sqrt(k m/4)，Fz=clamp(k x+c xDot,0,2.5 m g/4)。只在命中且距離有效時施力，失去接觸不施向上力。地面法線與車身向上差過大或地表坡度 > 45° 時不視為可行駛。懸吊力沿車身上方向，輪胎力切於地面；四輪接觸點透過 addForceAtPoint 形成自然 pitch/roll；預設 f=3.2Hz、ζ=0.85、restLength=0.32、travel=0.22、radius 依車型。靜態下沉約 mg/(4k)，調整模型輪軸高度對齊，而非抬高可視車讓它漂浮。

接地狀態：≥2 輪有效為 grounded，1 輪 transitional，0 輪 airborne；兩 tick debounce 用於聲光及甩尾狀態，不延遲施力。以加權法線 n=normalize(sum(Fz_i n_i)) 計算駕駛平面；無接觸用世界 up 作回饋參考。body collider 使用圓角盒/凸包，質量與重心明確設定，禁止 collider 密度與 explicit mass 重複累加；重心相對地面高度見 tuning。保留 yaw/pitch/roll DOF，不能鎖死俯仰。穩定輔助使用 torque = clamp(Kp × tiltError − Kd × angularVelocityPerp, 上限)，地面向目標法線回正、空中弱化；上限地面 1.2 m g × trackWidth，空中 0.08 m g × trackWidth。禁止姿態瞬間重置。橫向 anti-roll 可選：左右壓縮差 × kAntiRoll，等量反向施力，保持總力，不允許拉住空中輪；先從 0 開始調校。

重量轉移診斷（不是另外施力）：ΔF_long=m a_long h/L；ΔF_lat=m a_lat h/T。前軸制動時增載，外側輪轉彎時增載。實際 Fz 由懸吊求得；不得再疊加公式造成雙重重量轉移。

## 4. 加速、減速、引擎與阻力

在地面切平面建立 f=normalize(P(bodyForward,n))，r=normalize(n×f)。vLong=dot(v,f)，vLat=dot(v,r)。基準 V=26 m/s、A=9 m/s²、B=14 m/s²、倒車 6 m/s。套用車型及零件乘數見 tuning。輸入 throttle、brake 分開 [0,1]，鍵盤 S 先制動，|vLong|<0.5 且持續 0.15 s 才倒車；反向操作同理先煞車。油門 smoothing τ=0.08s、轉向 τ=0.10s，煞車 τ=0.05s；煞車優先於油門。

用單速等效引擎扭力曲線代替複雜變速箱。令 q=abs(vLong)/max(Vtarget,0.1)。driveFade=1−smooth((q−0.65)/0.35)，阻力加速度 d(v)=cRoll+cDrag v²（cRoll=0.30 m/s²、cDrag=0.0012 1/m）。前進引擎力 Fengine=m throttle [A × driveFade + d(Vtarget) × smooth(q)]；在目標速度全油門時平衡阻力，超過目標則令引擎力不超過上述補償項且加額外柔性限速阻力 m × 3 × max(0,abs(vLong)−Vtarget)（速度超限時才作用，沿速度反向）。Turbo 結束不硬截速度。低速阻力使用 sign(vLong)×min(d(vLong),abs(vLong)/dt)，避免零速抖動。引擎等效輪上扭矩 T=Fengine×radius，若展示 RPM，使用 900+6500×clamp(q,0,1)，加虛擬換檔聲效但不影響物理；不假裝是真實引擎曲線。無油門時只受滾阻、空阻及制動；空中只保留弱空阻。煞車請求 Fbrake=−m B brake sign(vLong)，近零限制不跨零；倒車同一模型，A×0.55、V=6，方向反向。坡道重力由 Rapier 自然產生，不再另加 g sinθ。

## 5. 轉彎、輪胎與側滑

Bicycle model 提供期望 yaw rate，不單獨積分車身。δ=steer × lerp(35°,14°,smooth(abs(vLong)/V)) × steerMultiplier，限制 |δ|≤45°。κ=tan(δ)/L；ωref=vLong κ；低/高速 yaw cap=lerp(105°,55°,smooth(abs(vLong)/V))×steerMultiplier。抓地極限 |ωref|≤μ g/max(abs(vLong),2)；近零時不允許原地旋轉。轉向前輪角度 δ 由視覺與輪胎共用；後輪 δ=0。倒車 yaw 符號自然翻轉。

每輪以 v_i=body.linvel + angularVelocity×(wheelContact−COM) − groundVelocity 取得相對速度，f_i/r_i 為輪胎朝向投影至法線。u=dot(v_i,f_i), w=dot(v_i,r_i)。slip angle α=atan2(w,max(abs(u),1.5))；F_lat_req=−Cα α，Cα=m×g×1.4/4（N/rad），可用 tuning stiffnessScale。低速採同號黏滯側向阻尼並平滑混合，避免近零抖動。縱向引擎/煞車/阻力請求分配到有效輪，依 Fz 權重分配（首版四輪驅動街機模型）。每輪抓地圓：limit=μ_i Fz_i；scale=min(1,limit/max(hypot(F_long_req,F_lat_req),ε))；F_i=f_i F_long_req scale + r_i F_lat_req scale。施於接觸點。μ_i=clamp(地表抓地×車型 grip×零件 grip×driftGrip,0.20,1.50)。同一抓地預算不得同時滿額煞車與轉彎。

街機 yaw assist：grounded 時 τyaw=clamp(I_y×(ωref−ωactual)/0.22,±0.25 m g L) × availableGripFactor；availableGripFactor=clamp(1−mean(輪胎飽和比例),0,1)，沿地面法線；只補不足的 yaw，不直接覆蓋角速度。空中停用地面 yaw assist。此輔助與輪胎力必須一起測試，避免過度轉向；關閉輔助也應可正常行駛。

## 6. 甩尾

進入條件：grounded、前進 vLong≥10、|steer|≥0.15、drift 按住且未重置/碰撞冷卻。狀態 Grip→Entering→Drift→Recovering→Grip；drift blend 以 0.18s 進入、0.30s 回復，rear μ 乘 lerp(1,0.58,blend)，front μ 乘 lerp(1,0.90,blend)，後輪側向 stiffness ×lerp(1,0.55,blend)。允許反打方向，使用車身速度滑移 β=atan2(vLat,max(abs(vLong),1.5))；當 |β|>45° 漸進增加回正與後輪抓地，不直接改 yaw。|β|>65° 停止得分，防原地旋轉。有效能量：速度≥10、12°≤|β|≤45°、有效向前位移、非碰撞/空中/重置，rate=12×driftEnergyMultiplier 點/s；短暫失效超過 0.2s 重置 combo。0.6/1.4/2.5s 火花段位不另加隱藏速度。尾流需前方 3–10m、夾角≤20°、持續0.8s、可見且同向，每秒+4；合計上限16，能量 clamp 0–100。Boost 中禁止蓄能，防永久加速。

## 7. Turbo／氮氣

Shift 邊沿或按住且未 latch、能量≥25、未重置，啟動最多3s；耗能30/s（R02 ×1.15）；速度目標×1.22（R02 ×1.28），加速度×1.35。boost blend 0.15s 上升、0.25s 下降；最後一步能量不足按剩餘比例施力，不產生負能量。鬆鍵/能量耗完/達3s停止，須鬆鍵再觸發；空中不提供額外推力，耗能暫停但3秒計時繼續。引擎推力仍受抓地限制；不直接 velocity*=1.22。改裝 Engine Turbo 是靜態零件，與氮氣狀態不同。退出 boost 由阻力自然回落。攝影機 FOV 增量 5–8°、正交 zoom −5%（可關閉），尾焰、風聲、速度線不改物理。

## 8. 坡道、飛躍、空中控制與落地

坡道是連續 collider，建議首版 8–18°、平滑接縫；起飛由最後接觸消失及剛體速度自然形成，不另外加跳躍速度。自由飛行參考 y(t)=y0+vy0 t−0.5gt²，x(t)=x0+vx0 t；等高落地 T=2vy0/g，射程 R=v²sin(2θ)/g，最高點 H=vy0²/(2g)。例如 v=20m/s、θ=15° 的理想射程約20.4m、升高約1.37m，實際受懸吊/地形影響，需測。設計落地區需留餘量；不把射程當保證。

空中無輪胎推力與甩尾能量；只允許有限 yaw/pitch torque，角速度上限 yaw 25°/s、pitch 20°/s，輔助不改線性速度。落地以第一個有效接觸的相對法線速度 vImpact 判定；<3m/s 輕、3–7 中、>7 重，僅影響音效、震動及短暫操控恢復（0.15/0.30/0.50s），能量不因空中自動增加。禁止落地吸附 teleport。落地初始垂直反彈由懸吊和 collider restitution 決定。翻覆 up·worldUp<0.25 持續1.2s、卡住4s或出界允許統一重置；玩家 R 按鍵也走同一路徑，回最近合法安全點、速度與角速度清零、1秒停頓、1秒車車碰撞免疫（牆仍碰撞），保留合法 CP，避免捷徑作弊。

## 9. 碰撞與回饋

車車/車牆 dynamic contact 由 Rapier solver 解決，CCD 開啟；車體 restitution 初值0.08、摩擦0.15（輪胎摩擦由 controller 管理），場景固定 collider，移動平台由 kinematic body 給接觸速度。不得手寫第二套反彈或額外扣除同一碰撞速度。碰撞前相對法線速度或求解器 impulse 作為強度，>2m/s 觸發聲光，單對 contact 0.2s 冷卻；>5m/s 可觸發王冠轉移依 GAME_DESIGN 的模式規則，不直接改物理。撞擊後 0.25s 暫停 drift 得分。輕車受撞擊較大源自質量，不用隨機力。避免多車重疊出生；CCD 仍須以最大改裝+boost速度實測。

## 10. 視覺、音效、攝影機

車輪 spin += 實際 longitudinal wheel speed/radius×dt；前輪 steer=δ；輪軸高度由懸吊壓縮；側傾/俯仰先取剛體實際姿態，再加受限的局部動畫（±3°），不雙重放大。像素煙霧從接地點依滑移量發射；胎痕只有接地且有足夠滑移時生成，使用固定容量池。引擎音 pitch 依虛擬 RPM、負載；甩尾聲依 |β|、抓地與地表，Turbo 疊加推進聲。第一人稱相機在 cockpit anchor，穩定 roll/震動上限、可關 motion effects；第三人稱追車 spring damping、碰撞避障；斜俯視正交前視量與 zoom 隨速度平滑改變。切換 C 僅改 camera，保持輸入、速度、排名、能量、車身位置；FOV 不影響 UI 速度。

## 11. TypeScript 實作骨架（介面示意，非已可執行引擎）

```ts
type Input = { throttle: number; brake: number; steer: number; drift: boolean; boost: boolean; reset: boolean };
type Vec = { x: number; y: number; z: number };
type WheelForce = { longitudinal: number; lateral: number };
const clamp = (x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const smooth = (x:number)=>{ const t=clamp(x,0,1); return t*t*(3-2*t); };
export function gripLimit(long:number,lat:number,mu:number,fz:number):WheelForce {
  const s=Math.min(1,Math.max(0,mu*fz)/Math.max(1e-6,Math.hypot(long,lat)));
  return {longitudinal:long*s,lateral:lat*s};
}
export function driveRequest(speed:number,target:number,accel:number,mass:number,throttle:number) {
  const q=Math.abs(speed)/Math.max(target,0.1);
  const drag=(v:number)=>0.30+0.0012*v*v;
  const fade=1-smooth((q-0.65)/0.35);
  return mass*clamp(throttle,0,1)*(accel*fade+drag(target)*smooth(q));
}
export function steeringTarget(v:number,steer:number,L:number,V:number,mu:number,mult:number) {
  const t=smooth(Math.abs(v)/Math.max(V,0.1));
  const rad=Math.PI/180;
  const delta=clamp(steer*(35+(14-35)*t)*mult,-45,45)*rad;
  const cap=Math.min((105+(55-105)*t)*rad*mult,mu*9.81/Math.max(Math.abs(v),2));
  return {delta,yawRate:clamp(v*Math.tan(delta)/L,-cap,cap)};
}
// VehicleController.preStep: read contacts, derive tuning, update drift/boost,
// calculate spring + tire forces, apply at points and bounded assist torque.
// World.step exactly once; postStep reads contacts, updates events and telemetry.
```

建議模組：`physics/VehicleController.ts`、`WheelContact.ts`、`Suspension.ts`、`TireModel.ts`、`Powertrain.ts`、`DriftState.ts`、`BoostState.ts`、`SurfaceResolver.ts`、`VehicleTuning.ts`、`PhysicsTelemetry.ts`、`FixedStepWorld.ts`。先完成純函式單元測試，再串接 Rapier。實際 Rapier API、版本與 collider mass/inertia 設置以安裝版本確認；不得將此示意當作完整可直接運行的程式。


---

# 11｜十二車物理參數與調校 v1.1

所有數值均為原型初值，非測試結果。原有 VEHICLE_DESIGN 的造型、載重、相對係數保留；本文件將其轉成可用 SI 參數。單一 controller，禁止每車另寫不同移動程式。

| ID | 車種 | 柏油極速 m/s | 加速 m/s² | 質量 kg | 軸距 m | 輪距 m | 重心離地 m | 輪半徑 m | 轉向倍率 | 抓地倍率 | 越野速度倍率 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| V01 | Cherry Bomb | 28.60 | 9.00 | 1000 | 2.65 | 1.60 | 0.52 | 0.34 | 0.90 | 1.00 | 0.90 |
| V02 | Mud Hound | 24.70 | 9.27 | 1100 | 2.35 | 1.68 | 0.68 | 0.43 | 1.05 | 1.04 | 1.22 |
| V03 | Pocket Rocket | 26.00 | 10.44 | 650 | 1.70 | 1.32 | 0.35 | 0.25 | 1.18 | 1.08 | 0.92 |
| V04 | Sidewinder | 27.04 | 9.18 | 900 | 2.45 | 1.55 | 0.45 | 0.32 | 1.15 | 1.02 | 0.95 |
| V05 | Big Iron | 22.36 | 7.38 | 1700 | 2.85 | 1.80 | 0.90 | 0.54 | 0.78 | 0.96 | 1.14 |
| V06 | Cargo King | 22.88 | 7.74 | 1450 | 2.90 | 1.65 | 0.70 | 0.37 | 0.88 | 0.98 | 1.05 |
| V07 | Dust Devil | 25.48 | 9.45 | 1050 | 2.50 | 1.70 | 0.66 | 0.42 | 1.00 | 1.02 | 1.25 |
| V08 | Soda Pop | 24.18 | 8.37 | 1250 | 2.20 | 1.48 | 0.72 | 0.32 | 1.00 | 1.00 | 1.00 |
| V09 | Road Hog | 29.90 | 10.08 | 1100 | 2.85 | 1.68 | 0.53 | 0.36 | 0.77 | 0.94 | 0.85 |
| V10 | Frost Cruiser | 25.48 | 8.82 | 1150 | 2.55 | 1.60 | 0.56 | 0.34 | 1.04 | 1.02 | 1.10 |
| V11 | Couch Comet | 24.44 | 9.90 | 900 | 1.95 | 1.42 | 0.62 | 0.30 | 0.80 | 0.94 | 0.95 |
| V12 | Wrench Wagon | 21.84 | 7.74 | 1600 | 2.60 | 1.74 | 0.85 | 0.43 | 0.83 | 0.98 | 1.12 |

共用 brake=14m/s²（受抓地限制，非實際保證減速度）、reverse=6m/s、stiffnessScale=1、energyRate=12。V04 driftEnergyMultiplier=1.10；其他 1。V02/V07 懸吊 travel=0.28、frequency=2.8Hz；V05/V12 travel=0.26、frequency=2.9Hz；V03 travel=0.12、frequency=3.8Hz；其他採物理文件預設。V07 沙地抓地×1.15、V10 冰面抓地×1.25（僅相關地圖解鎖時）。所有輪軸、重心及碰撞代理必須與模型實際尺度核對；質量為街機平衡用，不代表真車規格。

## 地表與零件計算順序

每輪查地表：柏油 μ1.00/速度1.00；泥0.72/0.76；草0.80/0.70；沙0.65/0.72；冰0.42/0.86；濕柏油0.82/0.94。速度使用各有效輪負載加權平均地表乘數；無接地保留最後地表供顯示但不施驅動。非柏油速度乘車型越野倍率，上限1.0；濕柏油視為柏油類，不套越野倍率。地表交界速度目標以 τ=0.20s 平滑；輪胎抓地即時按輪接觸，不因視覺平滑而延遲。

先車型 → 配件（同槽覆蓋、異槽相乘）→ 地表 → 模式（持冠速度×0.93）→ 氮氣。配件極速倍率 clamp 0.80–1.30、加速 0.70–1.35、轉向 0.70–1.30、抓地 0.75–1.30；地形與氮氣分開計算，不被配件上限誤截。安裝後以 0.25s 平滑目標；不直接更改剛體速度、mass 或 collider。首版所有零件維持車體質量，外觀輪胎尺寸須在掛點容許範圍。

| 零件 | 精確乘數／規則 |
|---|---|
| E01 Stock | 全 1 |
| E02 Turbo | maxSpeed×1.12, steer×0.95 |
| E03 Torque | accel×1.14, maxSpeed×0.95 |
| T01 Street | 全 1 |
| T02 Drift | driftEnergy×1.25, 縱向抓地請求可用上限×0.92（橢圓抓地：long/0.92 後計算 norm） |
| T03 Dirt | 泥草速度×1.18（仍不超車型柏油基準），柏油類極速×0.95 |
| S01 Stock | 全 1 |
| S02 Low | 柏油類 μ×1.12，越野速度×0.90 |
| S03 Rally | 越野速度×1.10，accel×0.95 |
| R01 Stock | 全 1 |
| R02 Booster | boost 速度倍率1.28（取代1.22），耗能×1.15 |
| R03 Stabilizer | yaw 回正增益×1.20（時間常數除1.20），maxSpeed×0.96 |

完整60件保留設計清單；未設精確係數的件不可默認開放競技，須逐件新增資料、取捨與測試。特殊設備共用能量池，首版不實作。模式規則不得改寫控制器，只提供明確 modifier。

## 調校流程

1. V01 無配件柏油直線：調引擎、阻力、制動與輪接地，記錄速度曲線。
2. 固定半徑圓與 S 彎：調輪胎 stiffness、steer cap、yaw assist；先正常抓地再甩尾。
3. 地表交界、坡道、跳台、碰撞：驗證自然連續性與重置。
4. V02/V03 使用相同測試場；依差異微調資料，不寫特例。以同一 Bot 策略、20 種子、合理路線比對 GP 中位完賽時間差 ≤5%（目標非保證）。
5. 改裝件逐一 A/B 測試，同時測直線與至少一條彎道/越野路線；避免單一最強組合。
6. 每次變更只調一組參數、保留 tuning revision、種子、錄製 input replay、裝置、前後 telemetry；人工簽核後才合併基準。禁止為追求漂亮數據而修改測試容差。


---

# 12｜物理自動化、手感與驗收 v1.1

本文件列出待執行測試與初始門檻，並無遊戲實作或通過證據。量化測試採固定 60Hz、同一引擎版本與初始狀態、固定種子；同平台重跑驗證容差，不宣稱跨平台浮點逐 bit deterministic。Phase 1 先完成 V01；其他車及配件在 Phase 3 前完成對應測試。

## 1. 專用測試場

建議 180m 直線（極速測試可延長至 500m）、半徑 25m/45m 圓、S 彎、髮夾彎、柏油/泥/草交界、8°與15°坡道、可調長度跳台、平坦落地區、薄牆、移動平台、雙車撞擊場、重置區。測試場可灰盒但不取代正式美術場；各測試 fixture 標記尺寸、surface、collider、seed。附錄記錄控制器 tuning hash、dt、瀏覽器、設備、引擎版本。

## 2. 自動化測試矩陣

| ID | 驗證項目 | 初始通過條件 |
|---|---|---|
| P01 | 純函式 gripLimit | 任意 μ/Fz 非負，合力≤μFz+1e-6；Fz=0 力為0；無 NaN |
| P02 | 引擎/煞車 | V01 平地全油門 0→20m/s 約2–4.5秒；15秒穩態速度為目標±5%；放油不自加速；從20m/s全煞車停止約1.5–3.5秒、15–35m（受抓地限制） |
| P03 | 前進/倒車 | 煞車先停再倒車；倒車穩態≤6.3m/s；無輸入時無原地旋轉、無持續抖動 |
| P04 | 轉彎 | 低速/高速相同輸入不瞬間轉向；定速圓測試橫向加速度與抓地限制一致；高速轉向有漸進限制；逆向 steering 符號正確 |
| P05 | 懸吊靜態 | 靜止5秒，垂直速度絕對值≤0.1m/s，車輪接地、車體無穿地；Fz總和接近 mg（±10%） |
| P06 | 甩尾狀態 | 10m/s門檻、有效角度及能量速率符合規格；原地/空中/碰撞不給分；鬆鍵後回復抓地，無瞬間 yaw；S彎可反打救車 |
| P07 | Turbo | 能量<25不得啟動；100點最多連續3秒，標準耗能90點（全程接地、容差0.6）；不瞬移、不負值、不自動連發；直線能測到加速/極速優勢 |
| P08 | 地表 | 同配置泥草極速低於柏油；V02 相對柏油速度保留率高於V01；單輪跨界無力突變導致翻車 |
| P09 | 自由飛行 | 無接觸、關閉空阻與旋轉助力的測試中，位置符合重力拋物線（1秒誤差≤0.12m）；正常跳台不硬設高度、無穿地 |
| P10 | 落地 | 8°/15°跳台各10次；可控落地、輪胎恢復接觸，正常落地後1秒內恢復控制；無持續彈跳/穿地 |
| P11 | CCD/撞牆 | 按最大配件+boost速度撞0.20m測試牆，100次無穿隧、NaN、異常飛出；不額外疊加反彈 |
| P12 | 車車碰撞 | 相同初始情況重跑結果一致；質量差有合理速度變化；無永遠卡住、無重複冠轉移；碰撞保護不穿牆 |
| P13 | 重置 | 出界、翻覆、卡死、R 皆回合法點；不刷圈、不重複領零件；停頓和保護時間準確 |
| P14 | 攝影機 | 連續切換三視角20次；同一 input replay 下，位置/速度/能量/CP與不切換對照一致（同平台位置≤0.01m） |
| P15 | 幀率 | 30/60/120 render FPS 下同一 tick input，10秒結束位置差≤0.05m（無 droppedTime）；超載有記錄且不穿隧 |
| P16 | 失焦/暫停 | 清除卡住鍵與 accumulator；恢復無大步長跳躍；offline pause 不耗能/不計時 |
| P17 | 改裝 | 每件效果與取捨符合 tuning；同槽覆蓋、異槽相乘、clamp 正確；高速安裝無 collider/速度瞬變 |
| P18 | 競賽公平 | 玩家/Bot 同 physics；合法路線完整計圈；20組種子比較三車中位完賽差目標≤5%，不合格先調地圖/車型 |
| P19 | 長時間 | 8車連續5分鐘×3次，無 NaN、無失控累積力、無不合理穿隧；結束 dispose 後無持續 simulation/audio |
| P20 | 手機操作 | 自動加速/手動油門、煞車、甩尾、boost、視角皆可用，取消觸控不黏鍵；實機或明確標記模擬器 |

P02 時間與 P10 落地等為調校目標，若公式/場景與門檻衝突，記錄實測及原因，經人工核准修改規格，不偷偷放寬。禁止將跳台理想射程直接當一般真實碰撞測試的容差。

## 3. 工程執行方式

建議 Vitest：純數學與 state machine；Rapier headless 固定步進 integration；Playwright：實際遊戲鍵盤、觸控、畫面切換及重賽。專案建立後提供 `test:physics`、`test:physics:integration`、`test:e2e`、`typecheck`、`build` scripts，具體 package manager 沿用 repo。不可聲稱這些命令現在已存在。輸出 `reports/physics/<revision>/<test-id>.json`，包含 input ticks、初末 pose/velocity、最大速度、Fz、滑移角、energy、contact、droppedTime、pass/fail、誤差與環境；測試失敗附 replay 與截圖（如可用）。

## 4. 人工駕駛驗收

至少以鍵盤與觸控各完成直線、S彎、甩尾、跳台、撞牆恢復、boost 反超及三視角各一輪。邀請至少3名非開發者（可行時），記錄是否10秒內理解、是否能完成一圈、是否能預判轉向、撞牆後是否能恢復、是否有暈眩。以1–5分記錄控制感、速度感、甩尾可控、落地自然、視野與操作清晰；目標中位≥4，任何阻礙完賽的問題先修。不可用 AI 評語冒充真人測試。

三視角各錄同一段駕駛影片：起步→彎道→甩尾→boost→跳躍→落地；檢查像素風不破面、輪胎不浮空、速度 HUD 與實際速度一致、特效不遮蔽賽道。以實際設備記錄 FPS、frame p95、physics step p95、draw calls；桌面60FPS、手機30FPS為目標，非已達成。Phase 1 gate：P01–P17中適用於單車的項目通過、P19單車版本、P20及人工簽核；P12/P18及8車P19在 Bot/三車階段追加。未測項目標記 pending，不得標記通過。


---

# Pixel Motor Mayhem — AI 開發守則

你是本專案的資深遊戲工程師兼技術美術。先讀 PROJECT_STATE.md、docs/GAME_DESIGN.md、docs/ART_DIRECTION.md、docs/VEHICLE_DESIGN.md、docs/TRACK_DESIGN.md、docs/UI_ART_DIRECTION.md、docs/RENDERING_SPEC.md、docs/ASSET_PIPELINE.md、docs/TECH_ARCHITECTURE.md、docs/MVP_ROADMAP.md。美術以 ART_DIRECTION 與已核准 reference 為權威；規則以 GAME_DESIGN 為權威；不一致先記錄並提出最小修正。不可自行改題材或全面增加功能。

每次任務：檢視現有 repo、工具、真實可用資產及 git 狀態；保留既有成果；以 PROJECT_STATE 指定當前階段執行。先落地最小完整可驗收成果，測試並附證據，再推進下一階段。不得一次實作 12 車、8 圖、8 模式。不得聲稱執行未實際執行的 Blender、測試、性能測量或截圖。無工具或 reference 時說明限制，輸出可執行腳本與清楚的占位標記。

核心不可變：美式復古卡通玩具 3D Pixel Art；Sprite Stack 資產及封閉 mesh 混合；三種視角同一世界同一物理；首版 M01/V01–V03/GP/CC；公平競技；快速開賽；不以 web dashboard 當遊戲 UI；不以簡單 primitive 當最終資產。各模式沿用底層；禁止每幀 React 更新世界狀態。適配桌面、手機與靜態部署，不強制登入。

每次完成時更新 PROJECT_STATE，列出已完成、未完成、命令、真實結果、截圖、效能與下一步。若手動驗收未完成，標記 pending。所有破壞性操作先保留既有檔案；不提交密鑰。遇到不明資產授權先標記並不發行。

## v1.1 物理強制規格
必讀 docs/VEHICLE_PHYSICS.md、docs/VEHICLE_TUNING.md、docs/PHYSICS_TEST_SPEC.md。物理細節以這三份為權威，不得用簡單 position/rotation 更新冒充車輛控制；Rapier dynamic body 是唯一積分權威。Phase 1 必須交付 telemetry、可重跑測試及手感簽核；禁止聲稱未實測項目已通過。


---

# Claude Code Project Instructions

本專案的共用工程與美術指令見 [AGENTS.md](AGENTS.md)。必須閱讀並遵守全文，接著讀 [PROJECT_STATE.md](PROJECT_STATE.md) 與 docs 中列出的規格。當前階段優先於完整版願景。若工具無法直接操作 Blender，請提供可執行的 Blender Python 腳本、實際可做的驗證及明確限制，不得偽造成功。

Phase 1 前必讀三份物理規格 VEHICLE_PHYSICS、VEHICLE_TUNING、PHYSICS_TEST_SPEC，遵循固定步進、唯一物理積分及量化驗收。


---

# 專案狀態｜v1.1

更新日期：2026-11-24

目前：**規格已規劃；尚未實作或驗證任何遊戲功能與美術資產。** 文件包只有設計、規格與 prompt；沒有完成的模型、場景、截圖或可玩程式。

Active phase: 0 — Art & Render Spike

| 項目 | 狀態 | 證據 |
|---|---|---|
| 遊戲設計／美術標準／車輛／地圖／UI | specified | docs/ |
| Repo / dependency setup | planned | — |
| Cherry Bomb canonical model | planned | — |
| Soda tower + gas station / road | planned | — |
| Sprite Stack export / closed mesh compare | planned | — |
| Three camera rendering | planned | — |
| Playable driving | planned | — |
| Performance / platform QA | planned | — |

下一步：先依 START_PROMPT.md 做技術與美術基準，不做完整版。實作後記錄：日期、修改檔案、執行命令、真實測試結果、截圖路徑、設備與效能、問題、待人工審核、下一個 gate。

已定決策：American Cartoon Toy Racing；M01 Motorville；首發 V01–V03；三視角；正式渲染採共同封閉表面 pixel mesh，stack 保留為資產來源與比較；單人 Bots；首版 GP 與 Crown Chase。

## v1.1 規格更新
新增三份物理規格，狀態 specified / not implemented；選定 dynamic Rapier + 四輪接地、抓地圓及受限轉向輔助。Phase 0 仍為當前階段。Phase 1 物理測試全部 pending，未執行任何實機測量。


---

# 給 Claude Code / Codex 的第一個 Prompt

請將文件包解壓縮至 repo 根目錄（如果 repo 已存在，保留原有程式及檔案），再貼以下指令。若附上實際美術 reference，放入 `references/concept/` 並指定其核准狀態；沒有則標記 candidate，不能自行當作核准。

---

你現在是《Pixel Motor Mayhem》的遊戲技術總監與技術美術。請先閱讀 AGENTS.md、CLAUDE.md、PROJECT_STATE.md 和 docs 下所有規格，特別是 ART_DIRECTION、VEHICLE_DESIGN、TRACK_DESIGN、UI_ART_DIRECTION、RENDERING_SPEC、ASSET_PIPELINE。檢查現有 repo、工具、Blender 是否可執行及所有 reference。不要任意更換框架或美術風格。

本次只執行 Phase 0：Art & Render Spike。不要生成所有車輛、地圖、模式及完整 UI。目標是建立可重現的美術生產流程與三視角畫面基準，而不是製作一個陽春方塊賽車頁面。

1. 建立最小 Vite + TypeScript + Three.js + React 專案（如已有適合基礎，沿用）；建立低解析度 pixel render target、UI 高解析度獨立層、資產 loader 與基準配色。
2. 依 V01 Cherry Bomb 的美術規格，建立或使用已核准 Blender canonical model。輪拱、輪胎、車窗、格柵、車燈、條紋、排氣與比例都需有實際幾何/像素細節。先產生一個有品質的候選模型及五視圖，不用立刻做其他車。
3. 編寫可重跑的 Blender 切片與 occupancy exporter、封閉表面 voxel/pixel mesh 輸出及 validator；保留輪胎/內裝可動 mesh。比較純切片和封閉 mesh。JSON schema 及掛點需符合規格，驗證前後方向、接地、無破洞。
4. 建立 Motorville 的單一精緻樣板：一個起跑直道、首彎、復古湖綠加油站與巨型汽水瓶塔、路緣、木欄、樹及最少裝飾。不要生成整個地圖。以同一場景建立高角追車、低角追車、第一人稱 cockpit，按 C 切換。若 Phase 0 尚無物理，允許測試車架沿預定軌跡或固定展示，明確標記不是可玩競速；不得用不同場景假裝三視角。
5. 實作最小 UI 樣板（Logo / Play 樣式及 HUD），不做所有選單。輸出固定參數的截圖：V01 五視圖/切片爆炸圖/低角與高角比較、M01 三視角、Home/HUD 樣板。只有實際工具支援時才執行截圖，否則提供命令及待辦。列出渲染 draw calls、三角形數與實測 FPS（若有實機測試，附設備／條件）。
6. 執行實際可用的 build、typecheck、validator 及測試；修復 blocker。不得虛構測試、效能或已通過的美術。將真正完成的檔案、命令、截圖、驗收結果、問題與下一階段寫回 PROJECT_STATE.md。

完成後給出：可執行方式、實際修改清單、三視角結果、資產比較、仍需人工確認的美術項目，以及是否達到 Phase 0 gate。不要在美術基準未核准時自行大量量產資產。若 Phase 0 可驗收完成，下一輪才執行 Phase 1 駕駛原型。

---

# 第二次 Prompt（Phase 0 審核後才下）

閱讀 PROJECT_STATE 與最新已核准的 reference，保留 Phase 0 美術與資產格式。執行 Phase 1 Driving Playground：自製 Arcade Vehicle Controller + Rapier 代理、WASD/方向鍵、甩尾、氮氣、坡道、碰撞、重置、手機控制、三視角不中斷切換與最小音效。使用一台 V01、一個既有精緻測試場，不生成其他車、地圖或模式。依 MVP_ROADMAP gate 進行單元與瀏覽器測試，附實際可玩證據，更新 PROJECT_STATE。畫面偏差或手感不佳先修正，不要新增大量功能掩蓋問題。

Phase 1 補充強制要求：先讀三份新增物理文件，依指定公式實作四輪 raycast + dynamic Rapier controller、資料化 tuning、固定步進及測試；輸出 P01–P17 適用項目及單車耐久測試、觸控測試、telemetry 和人工審核清單。不得先做更多車或地圖以掩蓋手感問題。
