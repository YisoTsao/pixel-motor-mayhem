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
4. （2026-12-09 混合風格）預設 WebGL 3D scene → 裝置解析度 render target（高／標準／低／最低檔高度上限 1080／720／540／432，高與標準 4× MSAA）→ 同一後處理（墨線寬度依解析度放大）→ 平滑顯示；陰影 PCFSoft。以下為「像素畫面」設定的管線：WebGL 3D scene → 640×360 WebGLRenderTarget（nearest magnification，視素材測試 minification mipmap）→ 全屏等比放大 → DOM React UI。像素解析度不能取代實際資產的像素尺度。減少 MSAA/後處理，透明 cutout 以 alphaTest（初值 0.5）與 depthWrite；真正半透明特效排序單獨處理。遠距離以 mipmap/LOD 減少 shimmering，整體比較後才定稿。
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
