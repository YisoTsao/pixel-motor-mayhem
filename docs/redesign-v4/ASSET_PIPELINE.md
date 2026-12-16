# 資產管線
reference 僅供開發讀圖，不進 production public。原始 .blend/.py/貼圖放現有 art-source 或等效目錄；正式 GLB/壓縮貼圖/縮圖放現有 public assets。資產 manifest 記錄 ID、來源、授權、版本、尺寸、pivot、材質、tris、LOD、路徑、生成命令、preview、狀態；現有 ID 優先。車及零件縮圖由實際模型固定相機渲染；禁止母版假商品圖。Blender 匯出後驗證 glTF 材質與座標，Three.js 實際載入；重跑生成不覆蓋手工資產。
