# 效能測量

2026-11-25，執行 `GAME_URL='http://127.0.0.1:5186/?telemetry' npm run test:e2e`。以靜態 HTTP 開啟 production bundle，Chrome 無頭模式。桌面視窗 1280×720，遊戲預設 640×360，DOM HUD 以視窗解析度顯示。量測在 GP 八車、已切換過三鏡頭、暫停恢復並重置後連取 120 個 render frame。包括畫面掉幀；沒有用測試加速時鐘。

| 11/25 初次 Metal 取樣 | 結果 |
|---|---:|
| Chrome 158，ANGLE Metal 裝置 | Apple M1 Pro |
| Frame median / p95 | 16.7 / 66.6 ms |
| 每個 render frame 所有固定步進合計 p95 | 28.3 ms |
| 每個採樣 frame 最後一次物理／規則 tick p95 | 11.5 ms |
| 最後採樣 draw calls / triangles | 77 / 67,382 |

原始資料 reports/browser.json。60 FPS 的幀預算約 16.7 ms，這次尾端延遲未達標。120 frame 不足以判定長期熱衰退。手機 844×390 的瀏覽器測試驗證控制及版面，缺少真機 FPS、溫度與耗電數據。

早期 SwiftShader A/B 中材質批次合併使末幀呼叫從 237 降至 73，frame p95 從 50 降至 33.4 ms。兩份原始記錄在 reports/browser-before-batching.json、reports/browser-software.json。場景與 GPU 後來都有變更，不能把這兩輪當作 Metal 的前後對照。

目前使用固定步長、外表面合併、車身共用材質、煞車與煙塵粒子池、賽道最近點空間索引、gzip 離線場景和並行路牌載入。畫質提供 480×270、640×360、960×540 上限。發行包的大型 JS 主要包含內嵌 WASM 的 Rapier，詳 reports/build.log。初次網路下載、10 秒內控制、手機長時間 30 FPS 和穩定記憶體仍需獨立取樣。
