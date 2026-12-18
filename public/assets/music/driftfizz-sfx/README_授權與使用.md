# DRIFTFIZZ 原創短音效包

2026-12-13 由 Idris 以程式合成，未使用任何第三方取樣或現成旋律。
Yiso 可自由用於 DRIFTFIZZ（原名 PIXEL MOTOR MAYHEM，2026-12-14 更名，為同一款遊戲）的商業上架版本，無需標註、無授權費。

檔案（2026-12-14 移除方波 8-bit 感的 countdown_1/2/3、countdown_3_2_1_go、final_lap、pickup_coin、horn、ui_click、ui_confirm、ui_back，改由程式內柔和正弦音補位；原檔可由 git 歷史取回）：
- victory_jingle.wav — 勝利結算，約 3.4 秒
- countdown_go.wav — 倒數 GO
- race_start_sting.wav — 比賽開始短 sting
- checkpoint.wav — 檢查點通過
- nitro_boost.wav — 氮氣加速
- crash_thud.wav — 碰撞
- ui_hover.wav — UI
- countdown_beep.wav — 倒數 3、2、1 柔和短鈴 E5（2026-12-18 由 tools/gen_countdown_sfx.py 合成）
- countdown_go_beep.wav — GO 柔和長鈴 E6（同上）

race_start_sting.wav 自 2026-12-18 起不再於遊戲中播放（由倒數嗶聲取代），檔案保留。

格式：WAV、44.1 kHz、16-bit、mono。CrazyGames 網頁版建議轉 OGG 減小體積，原始 WAV 留作母帶。
