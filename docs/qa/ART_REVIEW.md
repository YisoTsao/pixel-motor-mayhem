# V01／Motorville 美術審查

狀態為 candidate，human visual sign-off pending。完整產品物件數及場景預算仍見 docs/。

## 車身

V01 長引擎蓋、短尾、雙燈組、水平格柵、白邊胎、07 號牌及雙色條使用同一車體座標。1/16 m 體素佔據產生 24 層 RGBA atlas 與合併外表面。輪胎、玻璃、鍍鉻與車艙是獨立幾何。來源可在 art/vehicles/cherry-bomb-body.blend 檢查。

- 首次 Home 截圖發現車身和玻璃接近同一灰白色。檢查 GLB 發現各材質的 baseColorFactor 均約 0.8；改寫 Blender Principled BSDF，並將 GLB 線性色值比對加入 validator。修正前可見 screenshots/home-before-material-fix.png。
- 五視圖發現前燈融入保險桿，加上四個獨立燈圈與深色凹格柵。側門補上像素號牌；調整展示台鏡頭讓海報與車身各有畫面空間。
- 純切片預覽的低角度可見間隙，封閉表面持續作為三種遊戲鏡頭的共同車體。比較 screenshots/v01-stack.png、v01-exploded.png 與 v01-quarter.png。
- 11/25 製作第一張候選概念圖，依據長車頭、深藍整面玻璃及鉻窗框更新 GLB 的獨立玻璃面，保留體積車身。圖、用途與完整 prompt 見 references/concept/V01.md。尚無外部核准 reference。

## 場地及 UI

實機畫面在 screenshots/home.png、garage.png、chase.png、isometric.png、cockpit.png、mobile.png 和 crown-chase.png。歡迎畫面與車庫都渲染 3D 車輛、轉台和工具牆；比賽中三鏡頭均讀取同一個 Rapier 世界。DOM 疊層維持顯示器解析度。測試發現道路與路緣幾何的 UV 欄位不同會讓材質合併失敗，修正後將數萬個頂點離線烘焙成緊密的場景資料。

目前外環局部仍有空曠段，內部土地／草地邊界較直，部分建物缺少足夠的近距離細節。王冠模式中追逐車群的位置有時會互相遮住。正式 M01 的每個區段尚需三視角對照、低機位路標可讀性及手機實機審查。

## 真人簽核項目

以實際遊戲及 inspect.html 比對前後方向、車輪接地、車窗亮度、前低後高輪廓、低角近距離畫面。於主場地檢查起跑、分支、維修、跳台、合流的道路可讀性。記錄裝置、所用鏡頭、問題、是否核准與日期。尚無簽核紀錄。


## M01 道路指示候選

西側彎道的方向牌使用金色立體折箭、深色板面與奶油色框，兩側彎心使用交替紅白路緣。Moonpie 直立招牌從換向前的車內視角可見。維修道和跳台各有提前提示，跳台標線沿實際坡面投影。駕駛艙降低方向盤及儀表台，橫式觸控保留 3D 車艙與主速度 HUD，收起會與觸控鍵重疊的裝飾儀表。

- Watkins Glen 舊道路賽事的地標指路方式供場景研究。[International Motor Racing Research Center](https://www.racingarchives.org/old-course/)
- 美式 diner 的高位招牌與路邊建築比例來自公開圖集研究。[Library of Congress Free to Use and Reuse](https://www.loc.gov/free-to-use/diners-drive-ins-restaurants/)
- 遊戲內模型、標誌和字圖由專案生成。網站圖片僅供參考，人工美術簽核 pending。
