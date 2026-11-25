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
