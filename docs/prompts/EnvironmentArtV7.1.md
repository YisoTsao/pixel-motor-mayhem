# Pixel Motor Mayhem — Environment Art V7.1
# Pixel Motor Mayhem — Global Environment Art Production V7.0

## 任務目標

全面提升現有五張賽道的環境美術品質，建立可持續擴充的 Blender Environment Asset Factory 與 Handcrafted Stylized Material Library。

## 地圖範圍

目前正式地圖共有五張

- M01 摩托維爾嘉年華園區：0.67 km
- M11 松林峰：2.56 km
- M12 鹽水港：2.98 km
- M13 餘燼火山口：3.22 km
- M14 月見峠：3.44 km

不得恢復或新增已移除的其他地圖。

## 美術方向

Handcrafted Stylized 3D × American Retro Motorsport × Miniature Racing World。

保留目前車輛與 UI 的美術方向，環境必須精緻、自然、具有立體層次及材質差異。

不追求寫實，不使用粗糙像素化，不使用大量簡單方塊作為最終資產。

## Phase 0：讀取美術母版與分析專案

完整閱讀 reference/environment/ENV_ART_001.png 至 ENV_ART_012.png。

分析現有 Repository、地圖生成器、道路、地形、材質、UV、植被、建築、碰撞與渲染系統。

保存所有五張地圖修改前的實際遊戲截圖。

建立資產盤點報告，區分保留、重製、替換及新增資產。

## Phase 1：建立 Blender Environment Asset Factory

使用 Blender Python API 與 CLI 建立真正可執行的資產生成器。

包含：

- 模組化牆壁與擋土牆。
- 多層次樹冠與自然樹幹。
- 草叢、野花、灌木。
- 不同地質的岩石與岩壁。
- 模組化建築。
- 護欄、路牌、道路及環境道具。

所有生成器必須支援固定 Seed、JSON Config、UV、材質命名、LOD、GLB 匯出及資產預覽圖。

不允許只撰寫 Blender 腳本而不執行。

## Phase 2：建立精緻風格化材質庫

依 ENV_ART_005 製作真正可使用的無縫材質。

包含：

- Asphalt、Concrete、Cobblestone。
- Grass、DryGrass、Dirt、Gravel。
- Brick、Plaster、StoneWall、Wood。
- Granite、CoastalRock、Basalt。
- RoofTile、PaintedMetal。

依實際需求製作 Base Color、Normal、Roughness、AO 等貼圖。

使用世界空間或合理 UV 尺度，避免材質拉伸。

地面必須支援 Macro Variation、材質混合及道路邊緣自然過渡。

不可僅以隨機 Noise、高解析度或調整顏色代替美術製作。

Blender 專用程序化材質必須烘焙或轉換為 Three.js 相容材質。

## Phase 3：建立 Environment Quality Lab

建立獨立測試場景，放置現有車輛與正式環境資產。

包含草地、柏油、牆壁、樹木、岩石、建築及路肩。

使用與實際遊戲一致的 Three.js 渲染方式、攝影機高度及光照。

輸出近景、第三人稱視角及俯視截圖。

比較 ENV_ART 母版，不符合品質標準的資產必須修正。

## Phase 4：重製 M01 摩托維爾嘉年華園區

以 ENV_ART_001 為基準。

強化復古汽車俱樂部、遊樂園設施、花壇、草坪、彩色圍欄、道路、建築及環境道具。

完整驗證單圈競速、碰撞、AI、手機效能及實際畫質。

## Phase 5：重製 M11 松林峰

以 ENV_ART_002 為基準。

強化自然山體、森林群落、岩層、山路擋土牆、瀑布、山谷與道路邊緣過渡。

保留真正的三維高低差及景觀深度。

## Phase 6：重製 M12 鹽水港

以 ENV_ART_003 為基準。

強化港口石牆、海岸岩石、棕櫚樹、港灣建築、燈塔、碼頭、船隻及海水材質。

必須具有清楚的海岸城市辨識度。

## Phase 7：重製 M13 餘燼火山口

以 ENV_ART_004 為基準。

強化黑色玄武岩、火山岩壁、熔岩地形、黑砂、耐熱植物及火山特效。

不得只是將森林地圖的材質改成紅色。

## Phase 8：效能與回歸測試

使用 InstancedMesh、LOD、分區剔除、材質共用及適當的貼圖壓縮。

不因美術升級破壞既有手機操作、虛擬搖桿、車輛物理、AI、改裝、賽道碰撞及存檔。

保持既有賽道路線、檢查點及 AI Racing Line，除非發現明確問題且記錄修改原因。

測試五張地圖的完整競速流程。

## Phase 9：正式交付

產出：

- 可編輯 Blender 原始檔。
- Blender Python 生成腳本。
- GLB 環境資產。
- 正式材質貼圖。
- Asset Manifest。
- 五張地圖的 Biome Config。
- 修改前後遊戲截圖。
- 五張新賽道預覽封面。
- 模型與材質效能統計。
- 手機及桌面測試結果。

持續維護 docs/environment/ENVIRONMENT_PROGRESS.md。

不允許以臨時方塊、粗糙程序化貼圖、未執行的腳本或概念圖冒充完成成果。

先完成品質測試場景與 M01，再逐張執行其餘地圖。

遇到美術品質不足時，必須優先修正資產與材質，而不是直接進入下一張地圖。

美術母版更新為 ENV_ART_001～ENV_ART_012。

本次必須包含全部五張地圖的環境美術升級。

## M14 月見峠專屬美術規格

採用 Japanese Midnight Touge × Handcrafted Stylized 3D。

參考日式夜間山路競速文化與 90 年代甩尾賽車氛圍，但所有資產、道路及品牌必須為原創。

月見峠不得只是松林峰的夜間版本。

### Blender 專屬環境資產

- 日本杉樹及竹林。
- 苔蘚岩石。
- 混凝土格狀擋土牆。
- 石砌擋土牆。
- 日式金屬護欄。
- 道路反光片。
- 彎道凸面鏡。
- 日式交通標誌。
- 道路排水溝。
- 山間神社及鳥居。
- 石燈籠。
- 自動販賣機。
- 小型山間商店。
- 電線桿及電線。
- 日式路燈。
- 山頂觀景台。

### 夜間材質

建立獨立夜間環境配置：

- 深色柏油。
- 混凝土。
- 苔蘚。
- 落葉。
- 杉木樹皮。
- 深色岩石。
- 反光道路標線。
- Emissive 招牌。
- 路燈及燈籠材質。

### 夜間渲染系統

建立 Night Environment Rendering Profile。

支援：

- 冷色月光。
- 暖色路燈。
- 車輛頭燈。
- 尾燈與煞車燈。
- 反光標誌。
- 距離霧。
- 遠方城市燈火。
- 局部接觸陰影。
- 夜間甩尾煙霧。

不得只降低 Directional Light 強度作為夜景。

應提供手機低畫質與桌面高畫質的夜間渲染方案。

限制同時啟用的動態光源數量，遠距離燈光使用烘焙貼圖或 Emissive Mesh。

### 道路及遊玩體驗

保留既有三維賽道結構、長度、檢查點及 AI 路線。

分析現有道路是否具有足夠的上下坡、髮夾彎與夜間山路辨識度。

如需修改道路幾何，必須先記錄原因及影響範圍，並進行完整回歸測試。

車燈照射範圍必須具有合理的前方道路可視距離。

不得因夜景過暗而影響正常競速操作。

### 正式驗收

輸出月見峠：

1. 完整地圖鳥瞰圖。
2. 山腳起跑區。
3. 森林爬坡。
4. 連續髮夾彎。
5. 山間神社。
6. 山頂夜景。
7. 高速下坡。
8. 車燈及甩尾煙霧。
9. 手機直式競速畫面。
10. 手機橫式競速畫面。

以上為實際 Three.js 遊戲截圖，不得使用概念圖片冒充。

將月見峠納入全地圖資產工廠、共用材質庫、Biome System、效能管理及美術驗收流程。

其餘 V7.0 規格繼續生效；若有地圖數量或母版編號衝突，以本版本為準。