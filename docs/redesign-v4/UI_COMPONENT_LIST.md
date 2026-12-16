# Driftfizz — UI Component List V4

正式視覺基準：`reference/redesign-v4/master/UI_ART_001_HOME.png`。這份是從首頁母版延伸的工程規格，其他頁面與數值為建議實作，並非圖片中已有的完整設計。命名以現有 repo 為優先；下列 ID 是追蹤用，不要求重建架構。

## 1. Design tokens

| Token | 值 | 用途 |
|---|---|---|
| --ui-navy | #16263A | 導航、標頭、深色文字 |
| --ui-navy-raised | #28384F | 次要按鈕、深色內層 |
| --ui-cream | #FFF1D6 | 主面板 |
| --ui-cream-light | #FFF4DD | 高光、內層卡片 |
| --ui-cream-shadow | #CDBB9E | 邊框陰影、軌道 |
| --ui-gold | #FFC53D | 選中、金色飾條 |
| --ui-gold-light | #FFE19A | 按鈕上緣 |
| --ui-red | #FF5935 | 快速比賽、性能條 |
| --ui-red-deep | #A92F25 | 紅色陰影 |
| --ui-teal | #47A99A | 輔助品牌色 |
| --ui-text | #16263A | 淺面板文字 |
| --ui-text-inverse | #FFF4DD | 深面板文字 |
| --ui-muted | #53616D | 次要資訊 |
| --ui-success | #246B46 | 已裝、正向變化 |
| --ui-danger | #A92F25 | 錯誤、負向變化 |
| --ui-disabled | #A3A29D | 禁用背景，文字仍可辨 |

以上色票是視覺近似與工程起始值，不是原圖精確取樣。一般文字對比目標 4.5:1，大字及控制輪廓至少 3:1；金黃文字用深藍背景，淺底不以金黃小字承載重要資訊。狀態同時用文字／符號，不只顏色。

- spacing：4/8/12/16/20/24/32/40 px；一般面板 20–24 px，手機 12–16 px。
- border：內框 1–2 px，外框 2–4 px，按鍵下緣 3–5 px；角落斜切 6–12 px。CSS clip-path 僅裁切裝飾層，不裁切 focus ring 或內容。陰影 0 3px 0 深色基底＋輕微柔影；避免大面積漸層。
- font：Logo/Display 採已授權競速斜體或像素風標題，內文使用現有清晰 sans-serif（如 Noto Sans TC fallback）；數字 tabular-nums。桌面 Logo 36–56、頁標題 26–34、車名 26–36、主 CTA 24–32、內文 14–16、輔助 12–14 CSS px；手機標題 20–26、CTA 18–22、內文 14–16。關鍵文字不小於 14 px。英文副標在窄版可省略，功能不可省略。
- Motion：hover 120ms、press 80ms、面板 180–220ms；支援 prefers-reduced-motion，禁用非必要晃動或閃爍。
- 互動目標至少 44×44 CSS px，手機控制按鈕建議 56–72 px。焦點 2px 高對比外框；按鍵需語意、aria-label、disabled/busy 狀態。

## 2. 共用元件清單

| ID / Component | 視覺與尺寸（起始值） | 功能、狀態、驗收 |
|---|---|---|
| UI01 GameLogo | 斜體奶油白字、紅影、深藍輪廓、格紋旗；桌面寬 320–480 | SVG/透明 PNG；縮放清晰；統一 Driftfizz；非背景圖 |
| UI02 HeaderBar | 高 56–72，Logo 左、代幣與設定右 | 餘額動態；手機緊湊；避開 safe-area |
| UI03 CurrencyChip | 深藍金框，幣 icon，至少 44 高 | 讀現有餘額；無第二貨幣；大數字可縮排 |
| UI04 IconButton | 44–48 方形斜切角，深藍奶油白圖示 | default/hover/pressed/focus/disabled；工具提示 |
| UI05 PrimaryCTA | 紅底金框奶油白字，底部深紅厚邊；64–88 高，手機 52–64 | 快速比賽／開始／確認；loading 禁重複送出 |
| UI06 SecondaryButton | 深藍底，奶油字，48 高 | 試駕、取消等；焦點清晰 |
| UI07 DangerButton | 深紅或淺底紅框；44+ | 破壞性操作需二次確認 |
| UI08 PanelFrame | 奶油白底，2–4px 深藍/米金框，斜角 | 可變高；內容獨立 scroll；不固定成圖片 |
| UI09 PanelHeader | 深藍標頭，奶油白標題，金飾條 | 返回、標題、可選 icon；長字換行 |
| UI10 MainNavigation | 四顆獨立深藍金框街機鍵；桌面 84–112 高，手機 56–72 | Events/Garage/Club/Shop；active、focus；整顆可點 |
| UI11 TabBar | 深藍未選，金黃底深藍文字選中；44–52 高 | Stats/Paint/Parts/Looks；鍵盤操作；窄版可橫捲 |
| UI12 StatBar | 淺灰米軌道、金黃填色、深藍數字；條高 10–14 | 依真實 0–100 UI 值；超界 clamp；顯示文字數值 |
| UI13 StatDelta | 原值→預覽值；正綠負紅，附 +/- | 僅顯示真實計算變化；取消恢復 |
| UI14 CarIdentity | 深藍車名區、像素品牌圖示、車種標籤 | 車名、型號、分類、描述動態 |
| UI15 VehicleCard | 真實 GLB 渲染縮圖 4:3，奶油白底、深藍字 | 擁有/鎖定/選中/裝備；選中金框；真實價格 |
| UI16 PartCard | 4:3 或 16:10 零件縮圖、名稱、價格及狀態 | 相容/不相容、已裝、已買、預覽、未買；無灰盒 placeholder 當正式素材 |
| UI17 CategoryChips | 深藍小按鍵、選中紅金框；44 高 | 動力、抓地、車身、外觀、加裝；依實際分類 |
| UI18 PaintSwatch | 44–52 方形色票，雙層選框與勾 | 顏色、名稱、價格、鎖定、已選；鍵盤可用 |
| UI19 LiveryCard | 塗裝縮圖、名稱、狀態 | 預覽/取消/套用；不硬編碼車款 |
| UI20 StatusLabel | 小標籤，具文字與 icon | 裝備、已擁有、鎖定、相容性；避免只靠色差 |
| UI21 TrackCard | 16:9 真實賽道縮圖、名稱、距離 | 選中、解鎖、紀錄；未解鎖理由 |
| UI22 TrackDetail | 大圖、真實小地圖、賽道資料、CTA | 圈數、距離、最佳紀錄；無資料顯示 — |
| UI23 SettingSection | 奶油白卡，深藍標頭，行高 48–56 | 分類折疊或分頁；不使用密集 fieldset |
| UI24 SettingRow | 標籤、說明、右側控制 | 長文字窄版改上下排列 |
| UI25 Toggle/Checkbox | 44+ hitbox，紅選中/深藍輪廓、勾 | on/off、disabled、focus；真實接線 |
| UI26 Select | 深藍邊框、奶油白底，44–48 高 | 依實際選項；鍵盤及螢幕閱讀器 |
| UI27 Slider | 紅填色、深藍滑塊、值標籤 | 音量/靈敏度；同步 state；鍵盤方向鍵 |
| UI28 Dialog | 奶油白面板、深藍標頭，桌面寬 360–560 | focus trap、Escape 依操作規則、確認/取消、busy；返回焦點 |
| UI29 Toast | 深藍或奶油白，短句＋狀態符號 | 不遮競速中央；aria-live；錯誤可重試 |
| UI30 Loading/Empty/Error | 簡潔格紋或車輪圖示＋說明 | 真實進度或不定進度；錯誤不得隱藏 |
| UI31 CarViewControls | 44px icon＋短標，主要正/側/尾/旋轉；更多選單 | zoom/reset/light/photo/fullscreen 既有功能保留；不攔車輛拖曳 |
| UI32 VehicleStage | 真實 Three.js canvas，車名牌在展示台附近 | 車身完整、可旋轉、resize 更新相機；不烘焙 UI |
| UI33 PurchaseSummary | 縮圖、價格、餘額、數值變化 | 不足餘額明確、取消不扣款、避免重複交易 |
| UI34 RaceHUD | 小型半透明深藍底、奶油字、金重點 | 名次/圈數/速度/氮氣/地圖/暫停；高對比 |
| UI35 NitroGauge | 黃橘或既有氮氣色填充，數值或段位 | 真實氮氣狀態、耗盡提示；不憑顏色判斷 |
| UI36 MobileDriveControls | 搖桿區、煞車、氮氣等既有按鍵 | 多點觸控、pointercancel、失焦釋放；不遮主要視線 |
| UI37 ResultsPanel | 名次、真實成績及獎勵、再賽/返回 | 只使用既有獎勵計算；防重複領取 |
| UI38 ClubCard/ShopCard | 奶油白卡、深藍標頭、金色重點 | 依現有俱樂部與商品資料；不創建空功能 |

## 3. 頁面構圖與響應式矩陣

| 畫面 | Desktop ≥1024 且足夠高度 | Portrait <768 | Landscape 高度 ≤500 |
|---|---|---|---|
| 首頁 | 左 38–42% 資料，右 58–62% 3D；Logo 左上、代幣右上、四導航底部 | Logo/代幣上方，車輛上半、資料下半、CTA 與導航可達 | 左 40–45%，右展示；壓縮標頭、描述，保留 CTA |
| 車庫 | 左導覽＋左 40% 面板（tab 在頂端）＋右 60% 車；矮螢幕六性能 2 欄；底部只列已擁有車 | 車輛約 30–34% 高度，tab 常駐，底部導覽 | 窄導覽 64px，tab 單列 44px，試駕/升級同一列 |
| 商店 | 左導覽＋商品目錄（分類列、篩選、auto-fill 卡片網格）＋右側車輛與詳細面板 | 車輛上方 30%，分類可橫捲，2 欄商品，詳細為底部 sheet（可關閉） | 窄導覽，目錄 54vw，詳細面板可捲、購買鍵在內 |
| 車庫 › 零件/塗裝 | 只列已擁有品項＋商店連結；右下比較與安裝 | 車輛上方，清單單欄，比較與安裝於下 | 左清單可捲，右下安裝框 |
| 設定 | 左 45–55% 或置中對話框，車庫背景可見 | 全寬卡片分段，底部返回/重設 | 可捲設定面板，固定返回 |
| 賽事 | 左 35–40% 清單，右詳細預覽 | 地圖卡與詳細頁，開始鍵明確 | 左清單右預覽，壓縮輔助資訊 |
| HUD | 左上名次/圈數/小地圖，右上速度/氮氣/暫停 | 依既有直式視角，緊湊上方 HUD、下方觸控 | 上角 HUD、兩側拇指區，中央清空 |
| 其他 | 共用 PanelFrame 與 HeaderBar | 單欄、內部捲動 | 重要 CTA 固定可達 |

以上為設計起點，依實際 viewport 與內容調整。使用 safe-area-inset、避免 100vh 在手機地址列伸縮時裁切。頁面與場景相機依可用區域重新配置。

## 4. 首頁母版拆解（相對位置，近似）
- Logo 約 x 4–37%、y 3–20%；左內容卡 x 3–42%、y 23–76%；四導航 x 3–48%、y 80–95%。
- 右側車與展示台約 x 43–98%、y 38–82%；貨幣與設定右上。不得把這些比例當絕對定位要求，需使用 responsive layout。
- 保留原車 07 櫻桃圖樣及車種；母版的 0 代幣及性能數字均為示意。快速比賽應補回現有地圖、圈數資訊。

## 5. 素材與 3D 資產需求
| ID | 資產 | 交付建議 |
|---|---|---|
| A01 | 遊戲 Logo | SVG 或透明 PNG，多尺寸 |
| A02 | 導航 icon 四款 | SVG 或統一像素圖集，旗、車、獎盃、商店 |
| A03 | 功能 icon | 返回、設定、代幣、六性能、鎖、勾、相機、車燈、暫停 |
| A04 | 車款縮圖 | 每車同角度、背景、光影；以現有模型渲染 |
| A05 | 改裝縮圖 | 實際零件幾何渲染；統一背景及比例 |
| A06 | 地圖縮圖 | 真實遊戲場景截圖或忠實專屬美術 |
| A07 | 裝飾 | 格紋、像素火花、紅黃速度條、櫻桃徽章 |
| A08 | 車庫環境 | 暖白磁磚、天窗、紅梁、工具板、獎盃、櫃、盆栽、街機 |
| A09 | 展示台 | 中灰平台、紅底座、奶油白棋盤格、金色燈帶、可替換名牌 |

不從整頁母版裁出帶有背景的按鈕作正式元件。圖示尺寸統一（24/32/48），像素圖使用適當 nearest scaling；UI 文字保持清晰。資產保存來源及授權。新增 3D 物件使用現有資產管線，必要時 Blender GLB；手機反射與陰影可降級但保持亮度和輪廓。

## 6. QA Checklist
- [ ] 首頁與 UI_ART_001_HOME.png 並排比較，暖白明亮車庫、奶油白面板、紅 CTA、四獨立導航均可辨識。
- [ ] 其他所有頁面共用 tokens，無舊暗紋巨框與新 UI 混用（深藍標頭/導航保留）。
- [ ] 1920×1080、1366×768、390×844、360×800、844×390、667×375、768×1024 實際截圖。
- [ ] 車輪不穿台，車輛未裁切，轉盤不擋操作，3D 像素畫質不影響 DOM。
- [ ] 中英長文、鍵盤焦點、touch hitbox、safe-area、scroll、reduced motion、色彩對比。
- [ ] 預覽可取消，購買餘額正確，設定存檔正確，車輛 ID 及改裝未變。
- [ ] 五張地圖及比賽 HUD 回歸；多點觸控、暫停、廣告及返回（可測時）。
- [ ] build/lint/typecheck/test 執行結果與實際 FPS/裝置記錄，未測項標記未測。
- [ ] 每項元件 ID 對應實際檔案與畫面；不把概念母版、假資料、空按鍵或未執行腳本當正式交付。

## V4.1 Garage／Shop 元件（2026-12-14，實作於 src/main.ts、src/ui/driftfizz.css）

| ID / Component | 實作 | 功能、狀態 |
|---|---|---|
| UI10b SideNav（瘦身） | `.df-sidenav`：單層 2px 邊框、52px 高、28px 圖示、金黃選中 | 賽事/車庫/俱樂部/商店；離開頁面清除未確認預覽 |
| UI40 ShopCategoryTabs | `.df-shopcats` / `.df-shopcat` | 精選、賽車、性能零件、塗裝、外觀配件；`role=tab` |
| UI41 ShopFilters | `.df-shopfilters`：車款 select、類型 select、「只看未擁有」checkbox | 車款決定相容性與預覽車；只有一台車時 select 停用 |
| UI42 ProductCard | `.df-pcard`（car/part/paint 變體） | 真實縮圖（車：即時渲染縮圖；零件：assets/parts webp；塗裝：色塊）、分類、名稱、描述、價格或「已擁有／已裝上／出賽中」 |
| UI43 ProductDetail | `.df-detail`（奶油面板，手機為底部 sheet） | 價格＋餘額、狀態、適用車型、車輛六項性能或零件改裝前後、外觀說明；購買鍵、不足餘額停用＋提示；關閉鍵 |
| UI44 PurchaseResult | `dialog.df-bought` | 購買完成後：立即安裝/套用/設為出賽車、前往車庫、繼續購物 |
| UI45 ShopLink | `.df-shoplink`、`.df-vcard--shop` | 車庫內「商店還有 N 件／還有 N 種塗裝／更多車款」入口 |

資料與交易：`src/profile.ts` 新增 `buyVehicle`、`buyPart`、`unlockPaint`（只購買，不裝備）、`installPart`、`paintCar`（只裝備已擁有）。車庫與商店共用 `vehicle()`／`parts`／`partPrice`／`vehiclePrices`／`finishes` 目錄、`profile` 庫存、`storePurchase()` 交易（草稿＋存檔）及同一個 3D 展示器（`GarageViewer.preset()` 切換相機）。未新增第二套資料或 WebGL 場景。

## V4 補充（優先於前文衝突規格）
以 UI_ART_011 為元件造型基準：深藍結構、奶油內容、金黃選中、橘紅主 CTA。首頁採垂直導航及獨立小型性能卡；不強制照 V3 底部導航。性能條預設金黃、深藍軌道，正負差值另用文字及符號。SettingsCategoryNav 分類導覽與 SettingsFooter 固定底列；ArcadeSwitch、Checkbox、Select、Slider 皆連接既有設定。任何示意鑽石、等級、星級不實作。所有元件的 keyboard focus、disabled、loading、selected、locked 狀態須實測。

## V4.2 Game Shell 元件（2026-12-16）

| 規格名稱 | 實作 |
|---|---|
| GameHeader | `.df-top`＋`.df-pagetitle`（既有） |
| MainNavigation／MobileBottomNavigation | `.df-sidenav`（既有，同一個元件；直式在底部、橫式為左側圖示列），首頁為 `.df-mainnav` |
| GameBody | `.df-shell` 的 flex／grid 列 |
| VehiclePreview | `.stage > .club-viewer`（既有）；新增 `.preview-size` 縮放鍵，自動旋轉改為圖示切換 |
| CategoryTabs | `.df-tabs`、`.df-shopcats`（既有） |
| PartTypePicker | `.df-slotpicker`＋`bottomSheet()`（新） |
| ScrollableContent | `.df-scroll`、`.df-plist`、`.df-pgrid`、`.df-course-list`、`.df-setgroups` |
| ContextActionBar | `.df-actions`、`.df-buybox`、`.df-detail`（既有）；手機用 `.df-brief` 摘要 |
| BottomSheet | `src/ui/bottomSheet.ts`，原生 `<dialog>`：Escape、關閉鍵、點外側都可關 |
