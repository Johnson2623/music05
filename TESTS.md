# Studio 5.4.4 驗證

執行 npm run build，然後用 python3 demo56_test.py 原曲音檔路徑 第二個音檔路徑 進行離線測試。兩個測試用音檔應不同、能以 Chromium 播放，且有至少 10 秒的清楚音樂。未傳參數時使用工作區兩份附件，發行包不含音檔。

測試涵蓋空白啟動、拒絕相同音檔、忽略範例、兩平台指令、四欄貼回、切換試聽、比例與獨立定位、量測匯出、移除重設、無效音檔、工作區帶入與三種畫面寬度。另以 pro55_test.py 的模擬回覆驗證免費及付費同檔報告。使用不同歌曲僅驗證流程，不能推論實際 Suno 還原度。

# Studio 5.4.3 驗證

執行 npm run build、node free57_test.mjs、node pro55_test.mjs 和 python3 pro55_test.py --free。以模擬回覆核對各模式預算、格式降階、節選、純器樂、下載報告、兩平台指令、校正復原與舊版長報告。移除 --free 可驗證付費模式。沒有呼叫真實模型或評量 Suno 成品。

# Studio 5.4.1 驗證

執行 `npm run build`，再執行 `node pro55_test.mjs` 與 `python3 pro55_test.py`。環境需求見下方 5.4 測試說明。

- 付費一般與降階格式、批次合併、單聲道、人工校正及資料來源。
- 以測試波形及模擬 Gemini 回覆驗證 12 段報告，包含中間的低能量段落。核對下載 JSON、ChatGPT 與 Gemini 兩平台的一般及原曲指令、複製與文字下載的一致性。
- 測試重用快取、校正後復原、重匯報告、片段範圍、純器樂、18 段舊報告及手機操作。所有檢查均未呼叫真實付費服務，不能用來估計真實歌曲辨識率或 Suno 產物的相似度。

# Studio 5.4 驗證

先執行 `npm ci` 與 `npm run build`。瀏覽器測試使用 Python、Playwright 與系統的 Chromium。請在專案根目錄執行。

```sh
node test53.mjs
node plan51_test.mjs
node engine_test.mjs
STUDIO_EXTENDED_TEST=1 python3 studio54_test.py
STUDIO_EXTENDED_TEST=1 python3 fidelity54_test.py
python3 pack54_test.py
python3 material54_test.py
python3 studio53_test.py
python3 regression.py
python3 manual_test.py
python3 creator_test.py
python3 transfer_test.py
python3 gemini_test.py
python3 web52_test.py
```

- studio54_test 檢查十份範例的完整專案來回、六頁桌機與手機版面、選取文字插入標籤、原稿與撤銷、三份草稿、V1 匯入、損壞備份、重新整理、儲存空間不足。
- pack54_test 與 material54_test 檢查 16 套架構、指令預覽與匯出、素材分卡與匯入、貼回及純器樂處理。
- fidelity54_test 檢查 Gemini 取消、截斷、原詞差異、方案與回測連動，延伸測試連續執行到第 11 輪。
- 若有可使用的歌曲，執行 `python3 studio_test.py 音檔絕對路徑` 驗證本機播放、選段、縮放與分段復原。此次使用《將天敞開》M4A，檔案未隨附。
- Gemini 以模擬回覆驗證。測試未送出真實 API 請求，也未在 Suno 生成成品。53 項核對的範圍與限制請見 Review54.md。

# Studio 4.0 驗證

- node engine_test.mjs 通過 76、100、120、156 BPM、無調性脈衝、四種三和弦以及 44.1 / 48 kHz 響度測試。30 秒處的 96 → 132 BPM 及 C → D 大調變化均於 36 秒回報。
- python regression.py 通過十組示範匯出及 IndexedDB 遷移、快照、標註測試。
- python music_test.py 和 python batch_test.py 後接音檔絕對路徑。使用 Chromium、Playwright，測試資料不隨附。
- 《將天敞開》整合響度 −15.8 LUFS、範圍 7.1 LU。《凡事都能做》−11.2 LUFS、5.6 LU。兩首立體聲檔與 FFmpeg ebur128 顯示至小數一位一致。此比對未涵蓋環繞音訊。
- 兩首皆推估 G 大調，第二首的速度存在半拍與倍拍歧義。尚無獨立標註可計算真實歌曲準確率。以下保留歷史測試。

# 《將天敞開 Open Heaven》實測紀錄

來源為本次上傳的 M4A，AAC 雙聲道，44.1 kHz，約 252.26 秒。測試在本機進行。沒有提供官方速度、樂譜調性或人工核定的聲學曲風，未將辨識結果當成已知答案。

|檢查|工作站|獨立方法|判讀|
|---|---|---|---|
|速度|152 BPM，半拍 76|頻譜起音自相關峰值約 153.8 和 75.9 BPM|兩者強度接近，計拍單位需人工確認|
|調性|G 大調，8 個時間區塊中有 6 個支持|以另一套音高分布輪廓分析，四個等長區段及全曲均為 G 大調|兩方法一致|
|曲風|原聲民謠 6.5，嘻哈／R&B 4.8，電子 3.5|更換分段方式後候選排序改變|分數接近，保留待確認。敬拜讚美為檔名脈絡|
|段落|9 段，末段 03:51–04:12|無人工段落標註|僅驗證時間範圍|

自相關使用 10 ms 間距，整數延遲 39 格對應約 153.8 BPM，79 格對應約 75.9 BPM。這些峰值支持相近的節奏週期，無法決定樂譜應以哪種音符為一拍。工作站的分數未經機率校準。JSON 中的人聲、樂器與段名皆為自動推論，未逐項人工驗證。

## 全曲覆蓋

將同一音檔連接兩次製作測試資料，檢查 M4A 及轉成約 169.75 MiB、88.2 kHz、16 位雙聲道 PCM WAV 的長檔。重複音檔不算獨立校準樣本。最終 WAV 按樣本分割，三段皆以 Worker 完成。

|範圍（秒）|速度候選|主調|RMS dBFS|
|---|---:|---|---:|
|0–168|152|G 大調|−19.4|
|168–336|152|G 大調|−19.5|
|336–504.523|153|G 大調|−18.2|

輸出 18 個段落，最後一段 08:08–08:25。尾端按整秒顯示。原始 480 秒限制已移除。不同取樣率及切段對曲風排名仍有影響。

## 回歸結果

Chromium 測試涵蓋靜音、取消、快速換檔、壞檔、手動校正、重複段名、片尾裁切、段落編輯、報告下載、10 組 Demo JSON 與 CSV、舊資料移轉、標註增刪及快照還原。全部通過。Demo 只驗證資料對應與功能，未用於宣稱歌曲辨識正確率。沒有呼叫 Gemini 或外部音樂服務。

## V3.0 播放器驗收

使用原始 M4A 在 Chromium 執行 studio_test.py。實測 1.25 倍播放、暫停、00:58–01:18 選區、開始與停止循環、指定 AI 切片、縮放、將分界由 38 秒移到 43 秒、下載 JSON 核對兩段邊界、復原後逐段比對。已切換三主題並確認 320、390、1280 像素寬度無整頁水平溢出。桌面 Chromium 的窄視窗不等同實機觸控測試。另執行 regression.py 驗證 10 組範例、匯出與 IndexedDB。未呼叫外部 AI。
