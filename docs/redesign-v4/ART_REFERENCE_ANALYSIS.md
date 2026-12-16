# 母版分析與實作映射

六張母版已逐張檢視（`references/redesign-v4/master/`）。以下為實際對應的程式檔與差異。

| 圖片 | 可見設計 | 實作檔案 | 已實作 | 不採用／差異 |
|---|---|---|---|---|
| 001 HOME | 左垂直選單、獨立性能卡、右車台、天窗 | `src/main.ts` `home()`、`src/ui/driftfizz.css` `.df-home`、`src/ui/brand.ts` | Logo、橘紅主 CTA（真實賽道與圈數）、四個街機導覽鍵、目前車輛卡（真實三項性能）、設定／教學／製作名單磚、代幣 chip、車牌 | 鑽石、假餘額、「+」購買鈕；俱樂部紅點只在有可領挑戰時出現 |
| 002 GARAGE | 四 tabs、六性能條、下方收藏帶 | `garage()`、`garageTabs()`、`dfStats()`、`collection()`、`carThumb()` | 身分列（前後切換）、四分頁、六項性能條、試駕／升級改裝、收藏帶（真實模型縮圖、鎖定與價格） | 字母評等（A/B）、Lv.、假車名；收藏數為真實擁有數 |
| 003 PARTS | 零件分類、商品列、性能比較、購買區 | `workbench()`、`.df-parts`、`.df-compare`、`.df-buybox` | 分類 chips、部位列、零件列（真實縮圖、已裝上／價格）、六項比較（目前 ▸ 預覽 + 差值）、購買區 | 零件等級、Club Lv 鎖、星級；未選預覽時購買區顯示「目前裝配」 |
| 006 SETTINGS | 奶油面板、左分類、右車輛 | `src/settings.tsx`、`.df-settings` | 分類錨點（畫面／介面／音效／操作／語言）、紅色緞帶群組、真實 controls、返回／預設值 footer、右側車台 | 主音量／引擎音量等滑桿（遊戲無此設定，未接線即不顯示）、「一般」分類 |
| 011 COMPONENTS | 色票、框體、按鈕、控制、卡片、圖示 | `src/ui/driftfizz.css`、`src/ui/dfIcons.ts`、`uikit.html` | tokens、navy／cream 面板、按鈕五種變體與停用、icon button、chip、badge、tabs、chips、tile、性能條與增減、checkbox、select、slider、35 個 16×16 像素圖示 | 母版圖不裁切成貼圖；全部以 CSS/SVG 重建 |
| 012 ENVIRONMENT | 爆炸圖、模組、材質及光影 | `tools/garage_v4/{atlas,build}.py`、`public/assets/garage-v4.glb`、`src/garageV4.ts` | GAR01–GAR13：地磚、白／薄荷磚牆、天窗屋頂與紅色桁架、招牌、海報、工具板、工作台、獎盃架、紅色工具櫃、盆栽、街機、輪胎、木箱、角錐、油桶、點唱機、霓虹、吊燈、轉盤（燈座） | 尺寸為依圖估算，非工程尺寸 |

## 與母版的剩餘差距（誠實記錄）

- 3D 場景亮度與飽和度仍低於母版插畫：母版有強烈的轉盤燈暈與霓虹光暈，遊戲內為即時渲染（無 bloom），燈座以自發光材質表現。
- 右牆霓虹「DRIFTFIZZ GARAGE」與街機在 1920×1080 首頁構圖中位於畫面外；母版把它們放在車後方。
- 盆栽與牆面小物密度低於母版。
