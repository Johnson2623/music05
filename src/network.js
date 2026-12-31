import { GEMINI_API_BASE } from './config.js';
import { state } from './state.js';
import { escapeHtml, fmtMB, setStatus } from './utils.js';
/* ========================
         11. Gemini Files API（Resumable Upload）與 generateContent
      ======================== */
      async function uploadToFilesApi(blob, mimeType, displayName, apiKey, signal) {
        setStatus("啟動 Gemini Files API 上傳工作階段...", 15);
        const startRes = await fetch(`${GEMINI_API_BASE}/upload/v1beta/files`, {
          method: "POST",
          signal,
          headers: {
            "x-goog-api-key": apiKey,
            "X-Goog-Upload-Protocol": "resumable",
            "X-Goog-Upload-Command": "start",
            "X-Goog-Upload-Header-Content-Length": String(blob.size),
            "X-Goog-Upload-Header-Content-Type": mimeType,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ file: { display_name: displayName.slice(0, 120) } })
        });

        if (!startRes.ok) {
          const errTxt = await startRes.text().catch(() => "");
          throw createApiError(startRes.status, `Files API 初始化失敗：${errTxt}`);
        }

        const uploadUrl = startRes.headers.get("x-goog-upload-url");
        if (!uploadUrl) {
          throw new Error("未能取得 X-Goog-Upload-URL（可能受 CORS 或瀏覽器限制，請嘗試縮小檔案至 14.5 MB 以下或切片後上傳）。");
        }

        setStatus(`正在透過 Files API 上傳音檔（${fmtMB(blob.size)}）...`, 32);
        const uploadRes = await fetch(uploadUrl, {
          method: "POST",
          signal,
          headers: {
            "X-Goog-Upload-Offset": "0",
            "X-Goog-Upload-Command": "upload, finalize"
          },
          body: blob
        });

        if (!uploadRes.ok) {
          const errTxt = await uploadRes.text().catch(() => "");
          throw createApiError(uploadRes.status, `Files API 傳送資料失敗：${errTxt}`);
        }

        const uploadData = await uploadRes.json();
        let fileObj = uploadData.file;
        if (!fileObj?.name || !fileObj?.uri) {
          throw new Error("Files API 未回傳有效的 file.name 或 file.uri。");
        }

        let attempts = 0;
        while (fileObj.state === "PROCESSING" && attempts < 36) {
          attempts++;
          setStatus(`Google 雲端處理音檔中（狀態：PROCESSING，第 ${attempts} 次檢查）...`, Math.min(62, 36 + attempts));
          await sleep(2500, signal);
          const checkRes = await fetch(`${GEMINI_API_BASE}/v1beta/${fileObj.name}`, {
            method: "GET",
            signal,
            headers: { "x-goog-api-key": apiKey }
          });
          if (!checkRes.ok) {
            const errTxt = await checkRes.text().catch(() => "");
            throw createApiError(checkRes.status, `查詢檔案狀態失敗：${errTxt}`);
          }
          fileObj = await checkRes.json();
        }

        if (fileObj.state === "FAILED") {
          throw new Error("Google Files API 音檔轉碼處理失敗（FAILED），建議改轉為標準 MP3 或 WAV 後再試。");
        }
        if (fileObj.state && fileObj.state !== "ACTIVE") {
          throw new Error(`音檔等待超時（最後狀態：${fileObj.state}），請稍後再試。`);
        }
        return fileObj;
      }

      async function deleteFromFilesApi(fileName, apiKey) {
        try {
          await fetch(`${GEMINI_API_BASE}/v1beta/${fileName}`, {
            method: "DELETE",
            headers: { "x-goog-api-key": apiKey }
          });
        } catch {
          // 非致命清理錯誤，靜默略過（檔案會在 48 小時後自動清除）
        }
      }

      function sleep(ms, signal) {
        return new Promise((resolve, reject) => {
          const timer = setTimeout(resolve, ms);
          if (signal) {
            signal.addEventListener("abort", () => {
              clearTimeout(timer);
              reject(new DOMException("已取消請求", "AbortError"));
            }, { once: true });
          }
        });
      }

      function createApiError(status, detail) {
        const err = new Error(detail || `HTTP ${status}`);
        err.status = status;
        return err;
      }

      function formatFriendlyErrorHtml(err) {
        const msg = escapeHtml(err.message || String(err));
        const st = err.status;
        if (err.name === "AbortError") {
          return `<strong>已取消分析請求。</strong>`;
        }
        if (st === 429) {
          return `<strong>配額或速率超限（HTTP 429）：</strong> ${msg}<br/>
            免費層 RPD 一般於太平洋時間午夜重置（台灣冬季約 16:00、夏季約 15:00）。建議稍候重試、改用 <code>gemini-3.5-flash-lite</code> 或開啟「重點段落切片」。`;
        }
        if (st === 403 || st === 401) {
          return `<strong>金鑰權限或網域限制錯誤（HTTP ${st}）：</strong> ${msg}<br/>
            請檢查 API Key 是否拼寫正確、該專案是否啟用 Generative Language API，以及若設定了 HTTP 參照網址限制是否允許目前網頁來源。`;
        }
        if (st === 404) {
          const switchTip = state.tier === "paid_key"
            ? `若你其實使用的是免費專案，請切換為「2. 有 Gemini API 免費 Key」後改用 <code>gemini-4-hydrogen</code>。<br/><button type="button" class="sm" style="margin-top:8px" id="quickSwitchFreeBtn">一鍵切換為免費層</button>`
            : `此模型可能尚未對你的區域或專案開放，建議改選 <code>gemini-4-hydrogen</code> 或 <code>gemini-3.5-flash-lite</code>。`;
          return `<strong>找不到或無權呼叫模型（HTTP 404）：</strong> ${msg}<br/>${switchTip}`;
        }
        if (err.code === "MAX_TOKENS") {
          return `<strong>分析過程發生錯誤：</strong> ${msg}<br/>以上原因可能是歌詞太多（例如 RAP）或歌曲太長，請將「音訊處理範圍」下拉選單從「全曲分析」改選為「重點段落／副歌切片」，並在右邊「指定段落秒數（起始 / 結束）」剪出最具代表性的 1–3 分鐘精華片段上傳即可，分析更快、更省錢，也不會被截斷。`;
        }
        return `<strong>分析過程發生錯誤：</strong> ${msg}`;
      }

      // v40 模組 6：0 Token 截斷 JSON 無損救援引擎（狀態機補齊引號與未閉合括號，並逐段回退切除殘缺尾項）
      function repairTruncatedJson(rawText) {
        let s = String(rawText || "").trim();
        if (!s) return null;
        s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
        const firstBrace = s.indexOf("{");
        if (firstBrace === -1) return null;
        s = s.slice(firstBrace);

        try {
          const direct = JSON.parse(s);
          if (direct && typeof direct === "object" && !Array.isArray(direct)) {
            return { data: direct, repaired: false };
          }
        } catch {}

        const tryCloseSlice = (sliceStr) => {
          let work = sliceStr.replace(/\s+$/, "");
          if (!work) return null;
          let inStr = false;
          let esc = false;
          for (let i = 0; i < work.length; i++) {
            const c = work[i];
            if (inStr) {
              if (esc) { esc = false; continue; }
              if (c === "\\") { esc = true; continue; }
              if (c === '"') inStr = false;
            } else {
              if (c === '"') inStr = true;
            }
          }
          if (inStr) {
            if (esc) work = work.slice(0, -1);
            work += '"';
          }
          work = work.replace(/,\s*$/, "");
          work = work.replace(/:\s*(?:t(?:r(?:u)?)?|f(?:a(?:l(?:s)?)?)?|n(?:u(?:l)?)?|-)?\s*$/, ": null");
          work = work.replace(/([{,]\s*"[^"\\]*(?:\\.[^"\\]*)*")\s*$/, "$1: null");
          work = work.replace(/,\s*$/, "");

          const stack2 = [];
          let inS2 = false, esc2 = false;
          for (let i = 0; i < work.length; i++) {
            const c = work[i];
            if (inS2) {
              if (esc2) { esc2 = false; continue; }
              if (c === "\\") { esc2 = true; continue; }
              if (c === '"') inS2 = false;
            } else {
              if (c === '"') inS2 = true;
              else if (c === "{") stack2.push("}");
              else if (c === "[") stack2.push("]");
              else if ((c === "}" || c === "]") && stack2.length) stack2.pop();
            }
          }
          let closed = work;
          while (stack2.length) closed += stack2.pop();
          try {
            const parsed = JSON.parse(closed);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
          } catch {}
          return null;
        };

        const firstTry = tryCloseSlice(s);
        if (firstTry) return { data: firstTry, repaired: true };

        const cutPoints = [];
        let inS = false, esc = false;
        for (let i = 0; i < s.length; i++) {
          const c = s[i];
          if (inS) {
            if (esc) { esc = false; continue; }
            if (c === "\\") { esc = true; continue; }
            if (c === '"') inS = false;
          } else {
            if (c === '"') inS = true;
            else if (c === "," || c === "}" || c === "]") {
              cutPoints.push(c === "," ? i : i + 1);
            }
          }
        }
        const maxSteps = Math.min(48, cutPoints.length);
        for (let step = 1; step <= maxSteps; step++) {
          const pos = cutPoints[cutPoints.length - step];
          if (pos < 20) break;
          const rescued = tryCloseSlice(s.slice(0, pos));
          if (rescued) return { data: rescued, repaired: true };
        }
        return null;
      }

      function parseJsonResilient(rawText, allowRepair = false) {
        const txt = String(rawText || "").trim();
        if (!txt) throw new Error("未收到任何文字輸出");
        try { return JSON.parse(txt); } catch {}
        const fenceMatch = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
        if (fenceMatch) {
          try { return JSON.parse(fenceMatch[1].trim()); } catch {}
        }
        const first = txt.indexOf("{");
        const last = txt.lastIndexOf("}");
        if (first !== -1 && last > first) {
          try { return JSON.parse(txt.slice(first, last + 1)); } catch {}
        }
        if (allowRepair) {
          const rescued = repairTruncatedJson(txt);
          if (rescued?.data) return rescued.data;
        }
        throw new Error("回傳內容無法解析為有效 JSON（若使用免費層，可能是輸出過長遭截斷，建議開啟 SSM 智慧精華拼貼）。");
      }
export { uploadToFilesApi, deleteFromFilesApi, sleep, createApiError, formatFriendlyErrorHtml, repairTruncatedJson, parseJsonResilient };
