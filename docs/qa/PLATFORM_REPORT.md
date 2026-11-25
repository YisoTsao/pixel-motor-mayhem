# CrazyGames 候選包

npm run build:platform 輸出 dist-crazygames/。一般 dist/ 可獨立靜態執行，本機加上 ?platform=crazygames 即可啟用相同 SDK。平台版本先初始化官方 v3 SDK，再載入遊戲資產。開賽、暫停、恢復、結算都依同一狀態機通知平台。平台環境使用 SDK data 存取進度，並優先服從平台靜音設定。結算後的可選 rewarded 廣告只增加車庫代幣，adError 後保留原本的比賽獎勵。

本機 Chrome 已觀察到官方 SDK 的 loading start/stop、gameplay start/stop、muteAudio=true 和 data 寫入讀回，紀錄於 reports/platform-local.json。另一輪 Crown Chase 在 SDK local 模式完成持冠、結算，requested rewarded ad 收到完成回呼後加幣、購買塗裝、重新載入確認，紀錄於 reports/crown-flow.json。此為官方本機模擬廣告。正式 Preview、帳號跨裝置同步、真實廣告填充、上架審核未進行。

官方說明見 [SDK 初始化及本機測試](https://docs.crazygames.com/sdk/intro/)、[遊戲事件及靜音](https://docs.crazygames.com/sdk/game/)、[資料儲存](https://docs.crazygames.com/sdk/data/) 與 [影片廣告](https://docs.crazygames.com/sdk/video-ads/)。
