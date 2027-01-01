import { GEMINI_API_BASE, API_TIER_OPTIONS, RESPONSE_SCHEMA } from './config.js';
import { els, state } from './state.js';
import { escapeHtml } from './utils.js';
import { startCooldown } from './routing.js';
import { buildSystemInstruction, buildUserPromptText } from './prompts.js';
import { sleep, createApiError, parseJsonResilient } from './network.js';
import { getEnabledNotebookSources, NB_STAGE2_DIRECTIONS, buildStage2SelectOptionsHtml, NB_ALCHEMY_SCHEMA, setNbAlchemyStatus, updateNotebookAlchemyModeUI, buildNotebookAlchemyPrompt } from './notebook.js';
// v46：純文字煉金與直接產詞結果解析器（相容 【標題】、Markdown ### / **標題** 與 【完整歌詞】 保留段落空行）
      function parsePlainTextAlchemy(rawText) {
        const cleaned = String(rawText || "")
          .replace(/\r\n/g, "\n")
          .replace(/```[\s\S]*?```/g, (m) => (/^\s*```json/i.test(m) ? "" : m.replace(/^```[^\n]*\n?|```$/g, "")))
          .trim();
        if (!cleaned) return null;

        const out = {
          song_title: "",
          custom_response_zh: "",
          theme_suggestion: "",
          emotion_arc_suggestion: "",
          imagery_items: [],
          hook_candidates: [],
          vocab_highlights: [],
          generated_lyrics: "",
          alchemy_note_zh: ""
        };

        const detectSectionKey = (hdr) => {
          const h = String(hdr || "").replace(/[*#_`：:\s\[\]【】]/g, "");
          if (!h) return null;
          if (/(原創歌名|歌名提案|^歌名$|曲名|^title$)/i.test(h)) return "song_title";
          if (/(exclude|排除詞)/i.test(h)) return "exclude_styles";
          if (/(styles|風格標籤)/i.test(h)) return "styles";
          if (/(回應|修改重點|切入角度|回覆)/.test(h)) return "custom_response_zh";
          if (/(主題方向|新歌主題|創作主題|核心主題|^主題$)/.test(h)) return "theme_suggestion";
          if (/(情緒轉折|情緒弧線|情感轉折|^轉折$)/.test(h)) return "emotion_arc_suggestion";
          if (/(感官畫面|畫面與物件|具體畫面|物件畫面|具體物件|感官細節)/.test(h)) return "imagery_items";
          if (/(副歌|hook|金句候選)/i.test(h)) return "hook_candidates";
          if (/(核心詞彙|詞彙精華|高辨識度詞彙|關鍵詞彙|關鍵詞)/.test(h)) return "vocab_highlights";
          if (/(編曲段落|完整歌詞|原創歌詞|^歌詞$|歌詞正文|歌詞草稿|^lyrics$)/i.test(h)) return "generated_lyrics";
          if (/(結構建議|作詞結構|段落建議|創作建議)/.test(h)) return "alchemy_note_zh";
          return null;
        };

        const buckets = {
          styles: [], exclude_styles: [],
          song_title: [],
          custom_response_zh: [],
          theme_suggestion: [],
          emotion_arc_suggestion: [],
          imagery_items: [],
          hook_candidates: [],
          vocab_highlights: [],
          generated_lyrics: [],
          alchemy_note_zh: []
        };

        let curSec = null;
        const lines = cleaned.split("\n");
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) {
            if (curSec === "generated_lyrics") buckets.generated_lyrics.push("");
            continue;
          }
          if (/^[-=—_]{3,}$/.test(line) || /^[-=—_]{2,}\s*以下為素材煉金摘要/.test(line)) {
            if (curSec === "generated_lyrics" && /以下為素材煉金摘要/.test(line)) curSec = null;
            continue;
          }
          if (/^第[一二]部分[：:]/.test(line)) continue;

          // 格式 A：【標題】內容
          const mBracket = line.match(/^(?:[-*•\d\.\)\s]*)【([^】]{1,80})】\s*[：:]?\s*(.*)$/);
          if (mBracket) {
            const k = detectSectionKey(mBracket[1]);
            if (k) {
              curSec = k;
              if (mBracket[2].trim()) buckets[k].push(mBracket[2].trim());
              continue;
            }
          }

          // 若目前正處於【完整歌詞】區段，避免將歌詞中的 [Verse] / 冒號對白誤判成新段落，只放行明確的 ### / **標題** 或 【標題】
          if (curSec === "generated_lyrics") {
            if (/^(?:#{1,4}\s+|\*\*[^*]{2,18}\*\*\s*[：:]?)/.test(line)) {
              const mH = line.match(/^(?:#{1,4}\s*|\*\*)([^*：:\n]{2,18})(?:\*\*)?\s*[：:]?\s*(.*)$/);
              if (mH) {
                const k = detectSectionKey(mH[1]);
                if (k && k !== "generated_lyrics") {
                  curSec = k;
                  if (mH[2].trim()) buckets[k].push(mH[2].trim());
                  continue;
                }
              }
            }
            buckets.generated_lyrics.push(rawLine.replace(/\s+$/, ""));
            continue;
          }

          // 格式 B：Markdown ### 標題 或 **標題**：內容 或 標題：內容
          const mMd = line.match(/^(?:#{1,4}\s*|\*\*|[-*•]\s*\*\*)?([^*：:\n]{2,18})(?:\*\*)?\s*[：:]\s*(.*)$/);
          if (mMd) {
            const k = detectSectionKey(mMd[1]);
            if (k) {
              curSec = k;
              if (mMd[2].trim()) buckets[k].push(mMd[2].trim());
              continue;
            }
          }

          // 格式 C：獨立標題行（例如 ### 感官畫面與物件）
          if (/^(?:#{1,4}\s+|\*\*[^*]+\*\*$)/.test(line)) {
            const k = detectSectionKey(line);
            if (k) {
              curSec = k;
              continue;
            }
          }

          if (curSec) buckets[curSec].push(line);
        }

        out.styles=buckets.styles.join(" ").trim();
        out.exclude_styles=buckets.exclude_styles.join(" ").trim();
        out.song_title = buckets.song_title.join(" ").replace(/^[「『"']|[」』"']$/g, "").trim();
        out.custom_response_zh = buckets.custom_response_zh.join(" ").trim();
        out.theme_suggestion = buckets.theme_suggestion.join(" ").replace(/^[「『"']|[」』"']$/g, "").trim();
        out.emotion_arc_suggestion = buckets.emotion_arc_suggestion.join(" ").trim();
        out.generated_lyrics = buckets.generated_lyrics.join("\n").replace(/^\n+|\n+$/g, "").replace(/\n{3,}/g, "\n\n").trim();
        out.alchemy_note_zh = buckets.alchemy_note_zh.join(" ").trim();

        // 解析感官畫面與物件
        for (const rawItem of buckets.imagery_items) {
          let s = rawItem.replace(/^(?:\d+[\.\)、]|[-*•])\s*/, "").trim();
          if (!s) continue;
          let ref = "[S1]";
          const refM = s.match(/\[(S\d+)\]/i);
          if (refM) {
            ref = `[${refM[1].toUpperCase()}]`;
            s = s.replace(refM[0], "").trim();
          }
          let usageHint = "";
          const parenM = s.match(/[（(]([^（）()]{2,48})[）)]\s*$/);
          if (parenM) {
            usageHint = parenM[1].replace(/^(?:建議落點|落點|用途)[：:\s]*/, "").trim();
            s = s.slice(0, parenM.index).trim();
          } else {
            const dashParts = s.split(/\s+[—–-]{1,2}\s+/);
            if (dashParts.length >= 2) {
              s = dashParts[0].trim();
              usageHint = dashParts.slice(1).join(" — ").trim();
            }
          }
          s = s.replace(/^\*\*|\*\*$/g, "").replace(/^[：:\-\s]+/, "").trim();
          if (s) out.imagery_items.push({ source_ref: ref, detail: s, usage_hint: usageHint });
        }

        // 解析副歌 Hook 候選
        for (const rawHook of buckets.hook_candidates) {
          let s = rawHook.replace(/^(?:\d+[\.\)、]|[-*•])\s*/, "").trim();
          if (!s) continue;
          let ref = "[S1]";
          const refM = s.match(/\[(S\d+)\]/i);
          if (refM) {
            ref = `[${refM[1].toUpperCase()}]`;
            s = s.replace(refM[0], "").trim();
          }
          let hookLine = "";
          let note = "";
          const quoteM = s.match(/[「『"]([^「」『』"]{2,60})[」』"]\s*(.*)$/);
          if (quoteM) {
            hookLine = quoteM[1].trim();
            note = quoteM[2].replace(/^[\s—–\-｜|：:]+/, "").replace(/^[（(]|[）)]$/g, "").trim();
          } else {
            const dashParts = s.split(/\s*(?:[—–]|--|\s-\s|｜)\s*/);
            hookLine = dashParts[0].replace(/^\*\*|\*\*$/g, "").trim();
            note = dashParts.slice(1).join(" — ").trim();
            if (!note) {
              const pM = hookLine.match(/[（(]([^（）()]{2,48})[）)]\s*$/);
              if (pM) {
                note = pM[1].trim();
                hookLine = hookLine.slice(0, pM.index).trim();
              }
            }
          }
          if (hookLine) out.hook_candidates.push({ source_ref: ref, line: hookLine, singability_note: note });
        }

        // 解析核心詞彙
        const vocabJoined = buckets.vocab_highlights.join("、");
        if (vocabJoined) {
          const toks = vocabJoined
            .split(/[、,，/｜|\n]+/)
            .map((t) => t.replace(/^(?:\d+[\.\)、]|[-*•])\s*/, "").replace(/^[「『"'`\*]+|[」』"'`\*]+$/g, "").trim())
            .filter((t) => t.length >= 1 && t.length <= 24);
          out.vocab_highlights = Array.from(new Set(toks)).slice(0, 14);
        }

        const hasMeaningful = Boolean(
          out.styles || out.exclude_styles || out.song_title || out.theme_suggestion ||
          out.imagery_items.length ||
          out.hook_candidates.length ||
          out.vocab_highlights.length ||
          out.generated_lyrics
        );
        return hasMeaningful ? normalizeAlchemyPayload(out) : null;
      }

      // v43：雙格式智慧解析（自動先試 JSON／雙段版內嵌 JSON，失敗則自動走繁中純文字條列解析）
      function parseAlchemyPasteResilient(rawText) {
        const txt = String(rawText || "").trim();
        if (!txt) throw new Error("請先貼上網頁版 AI 回覆內容");

        // 1. 先嘗試解析 JSON（同時涵蓋純 JSON 與「雙段版」底部的 ```json ... ``` 區塊）
        try {
          const jObj = parseJsonResilient(txt, true);
          if (jObj && typeof jObj === "object" && !Array.isArray(jObj)) {
            const hasKey = [
              "styles","style","Styles","exclude","exclude_styles","Exclude Styles","title","song_title","Title","lyrics","Lyrics","generated_lyrics","theme_suggestion", "emotion_arc_suggestion", "imagery_items",
              "hook_candidates", "vocab_highlights", "alchemy_note_zh", "custom_response_zh"
            ].some((k) => k in jObj);
            if (hasKey) {
              return { data: normalizeAlchemyPayload(jObj), format: "json" };
            }
          }
        } catch {}

        // 2. 改以繁體中文純文字條列版解析
        const plain = parsePlainTextAlchemy(txt);
        if (plain) {
          return { data: plain, format: "text" };
        }

        throw new Error("未偵測到有效的煉金 JSON 或標準標題（如【主題方向】【感官畫面與物件】【副歌 Hook 候選】）。");
      }

      function normalizeAlchemyPayload(raw) {
        const obj = raw && typeof raw === "object" ? raw : {};
        const imgs = Array.isArray(obj.imagery_items)
          ? obj.imagery_items
              .filter((x) => x && (x.detail || x.text || typeof x === "string"))
              .map((x) => typeof x === "string"
                ? { source_ref: "[S1]", detail: x, usage_hint: "可安排於主歌畫面" }
                : {
                    source_ref: String(x.source_ref || "[S1]"),
                    detail: String(x.detail || x.text || "").trim(),
                    usage_hint: String(x.usage_hint || "").trim()
                  })
          : [];
        const hooks = Array.isArray(obj.hook_candidates)
          ? obj.hook_candidates
              .filter((h) => h && (h.line || h.text || typeof h === "string"))
              .map((h) => typeof h === "string"
                ? { source_ref: "[S1]", line: h, singability_note: "" }
                : {
                    source_ref: String(h.source_ref || "[S1]"),
                    line: String(h.line || h.text || "").trim(),
                    singability_note: String(h.singability_note || "").trim()
                  })
          : [];
        const vocabs = Array.isArray(obj.vocab_highlights)
          ? obj.vocab_highlights.map((v) => String(v || "").trim()).filter(Boolean)
          : [];
        return {
          song_title: String(obj.song_title || obj.title || obj.Title || "").trim(),
          styles:String(obj.styles||obj.style||obj.Styles||"").trim(),
          exclude_styles:String(obj.exclude_styles||obj.exclude||obj["Exclude Styles"]||"").trim(),
          custom_response_zh: String(obj.custom_response_zh || "").trim(),
          theme_suggestion: String(obj.theme_suggestion || "").trim(),
          emotion_arc_suggestion: String(obj.emotion_arc_suggestion || "").trim(),
          imagery_items: imgs,
          hook_candidates: hooks,
          vocab_highlights: vocabs,
          generated_lyrics: String(obj.generated_lyrics || obj.lyrics || obj.Lyrics || obj.words || "").trim(),
          alchemy_note_zh: String(obj.alchemy_note_zh || "").trim()
        };
      }

      function formatAlchemyErrorHtml(err) {
        const st = err?.status;
        const code = err?.code || "";
        const model = escapeHtml(err?.modelId || state.modelId || "");
        const msg = escapeHtml(err?.message || String(err));
        const tag = st ? `HTTP ${st}` : (code || "請求異常");

        let tip = "已改以本機快抽顯示備援結果；你也可以點「複製煉金 Prompt」直接貼給網頁版 ChatGPT／Gemini 執行。";
        if (st === 429) {
          tip = "配額或每分鐘請求頻率超限（HTTP 429）。免費層建議稍候 15–30 秒再試，或在步驟 1 改選 <code>gemini-3.5-flash-lite</code>。";
        } else if (st === 401 || st === 403) {
          tip = "API Key 無效、無權限或受網域 Referrer 限制（HTTP " + st + "）。請檢查步驟 1 的 <code>AIza...</code> 金鑰是否正確，並確認 AI Studio 專案已啟用 Generative Language API。";
        } else if (st === 404) {
          tip = "找不到模型 <code>" + model + "</code> 或此金鑰無權使用。請於步驟 1 切換為 <code>gemini-4-hydrogen</code> 或 <code>gemini-3.5-flash-lite</code> 再試。";
        } else if (st === 503 || st === 500 || st === 504) {
          tip = "Google 伺服器端暫時忙碌（已自動重試過一次仍忙碌）。建議隔 5–10 秒重試，或暫切 <code>gemini-3.5-flash-lite</code>。";
        } else if (code === "MAX_TOKENS") {
          tip = "輸出觸及上限（MAX_TOKENS）。若已勾選大量長素材，建議先取消勾選部分較不相關的素材卡片再煉金。";
        } else if (code === "TIMEOUT") {
          tip = "連線逾時（超過 65 秒未回應）。請檢查網路環境或改用速度較快的 <code>gemini-4-hydrogen</code> / <code>gemini-3.5-flash-lite</code>。";
        } else if (code === "SAFETY") {
          tip = "內容觸發模型安全過濾。請微調素材內較敏感的字眼後再試。";
        }
        return `<div><strong>Gemini 素材煉金受阻（${escapeHtml(tag)}｜模型：<code>${model}</code>）</strong></div>`
          + `<div style="margin-top:3px;">原因：${msg}</div>`
          + `<div style="margin-top:3px;"><strong>建議處置：</strong>${tip}</div>`;
      }

      // ---- 有 Key：呼叫 Gemini API 執行結構化素材煉金（v31：8192 上限＋LOW 思考＋自動容錯重試） ----
      async function runGeminiNotebookAlchemy(sources) {
        const apiKey = state.apiKey.trim();
        if (!apiKey) {
          const e = new Error("請先在步驟 1 輸入 Gemini API Key");
          e.code = "NO_KEY";
          throw e;
        }
        const modelId = state.modelId || "gemini-4-hydrogen";
        const userQuery = (state.nbAlchemyQuery || "").trim();
        const refining = Boolean(userQuery && state.nbAlchemyRefine && state.nbLastAlchemy);
        state.nbAlchemyBusy = true;
        updateNotebookAlchemyModeUI();
        setNbAlchemyStatus(
          refining
            ? `正在呼叫 ${modelId} 依你的指示修訂目前煉金結果...`
            : `正在呼叫 ${modelId} 提煉感官畫面、副歌 Hook 與情緒轉折...`,
          true,
          "info"
        );

        const endpoint = `${GEMINI_API_BASE}/v1beta/models/${encodeURIComponent(modelId)}:generateContent`;
        const basePrompt = buildNotebookAlchemyPrompt(sources, "json"), report54=state.lastResult;
        const supportsThinkingLevel = /^gemini-(?:4|3\.)/i.test(modelId) && !/flash-lite/i.test(modelId);

        const sendOnce = async ({ promptText, useThinkingLow, useSchema, timeoutMs = 65000 }) => {
          const genCfg = {
            temperature: 0.6,
            maxOutputTokens: 8192,
            responseMimeType: "application/json"
          };
          if (useSchema) genCfg.responseSchema = NB_ALCHEMY_SCHEMA;
          if (useThinkingLow) genCfg.thinkingConfig = { thinkingLevel: "LOW" };

          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), timeoutMs);
          try {
            const res = await fetch(endpoint, {
              method: "POST",
              signal: ctrl.signal,
              headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ role: "user", parts: [{ text: promptText }] }],
                generationConfig: genCfg
              })
            });
            if (!res.ok) {
              const errBody = await res.text().catch(() => "");
              let cleanMsg = errBody;
              try {
                const pe = JSON.parse(errBody);
                if (pe.error?.message) cleanMsg = pe.error.message;
              } catch {}
              const apiErr = createApiError(res.status, cleanMsg || `HTTP ${res.status}`);
              apiErr.modelId = modelId;
              throw apiErr;
            }
            return await res.json();
          } catch (err) {
            if (err && err.name === "AbortError") {
              const te = new Error("等待 Gemini 回應超過 65 秒（連線逾時）");
              te.code = "TIMEOUT";
              te.modelId = modelId;
              throw te;
            }
            if (err && !err.modelId) err.modelId = modelId;
            throw err;
          } finally {
            clearTimeout(timer);
          }
        };

        const extractParsedOrThrow = (data) => {
          const cand = data?.candidates?.[0];
          if (!cand) {
            const blockReason = data?.promptFeedback?.blockReason;
            const e = new Error(blockReason ? `請求遭安全機制攔截（${blockReason}）` : "API 回傳空結果（未包含 candidates）");
            e.code = blockReason ? "SAFETY" : "EMPTY_RESPONSE";
            e.modelId = modelId;
            throw e;
          }
          const fin = cand.finishReason || "";
          if (fin === "SAFETY" || fin === "RECITATION" || fin === "PROHIBITED_CONTENT") {
            const e = new Error(`輸出因安全或版權規則中止（finishReason: ${fin}）`);
            e.code = "SAFETY";
            e.finishReason = fin;
            e.modelId = modelId;
            throw e;
          }
          const parts = Array.isArray(cand.content?.parts) ? cand.content.parts : [];
          const rawTxt = parts
            .filter((p) => !p.thought && typeof p.text === "string")
            .map((p) => p.text)
            .join("\n")
            .trim();
          if (fin === "MAX_TOKENS") {
            // 若碰巧已經閉合合法 JSON 仍嘗試救回，否則明確標記 MAX_TOKENS 觸發精簡重試
            try {
              return normalizeAlchemyPayload(parseJsonResilient(rawTxt, true));
            } catch {
              const e = new Error("輸出達到 Token 上限遭截斷（finishReason: MAX_TOKENS）");
              e.code = "MAX_TOKENS";
              e.finishReason = fin;
              e.modelId = modelId;
              throw e;
            }
          }
          try {
            return normalizeAlchemyPayload(parseJsonResilient(rawTxt, true));
          } catch (parseErr) {
            const e = new Error(parseErr.message || "回傳 JSON 格式異常");
            e.code = "JSON_PARSE";
            e.finishReason = fin;
            e.modelId = modelId;
            throw e;
          }
        };

        try {
          let useThinkingLow = supportsThinkingLevel;
          let useSchema = true;
          let promptText = basePrompt;
          let transientRetried = false;
          let compactRetried = false;
          let parsed = null;
          let tokens54=0,metered54=0,sent54=0;

          for (let attempt = 1; attempt <= 4; attempt++) {
            try {
              if(state.apiKey.trim()!==apiKey||state.lastResult!==report54||buildNotebookAlchemyPrompt(getEnabledNotebookSources(),"json")!==basePrompt)throw Error("目標或素材已變更，已中止後續請求");
              sent54++;
              const data = await sendOnce({ promptText, useThinkingLow, useSchema });
              if(Number.isFinite(data?.usageMetadata?.totalTokenCount)){tokens54+=data.usageMetadata.totalTokenCount;metered54++}
              parsed = extractParsedOrThrow(data);
              break;
            } catch (err) {
              const msgLow = String(err?.message || "").toLowerCase();
              // 1. 模型不支援 thinkingConfig / thinkingLevel → 移除後立即重試
              if (err?.status === 400 && useThinkingLow && /(thinking|thinkinglevel|thinkingconfig)/i.test(msgLow)) {
                useThinkingLow = false;
                setNbAlchemyStatus(`${modelId} 不使用思考等級參數，自動相容重試中...`, true, "info");
                continue;
              }
              // 2. 嚴格 responseSchema 參數相容問題 → 改純 JSON 模式立即重試
              if (err?.status === 400 && useSchema && /(schema|propertyordering|response_schema|responseschema|json)/i.test(msgLow)) {
                useSchema = false;
                setNbAlchemyStatus("自動切換純 JSON 相容模式重試中...", true, "info");
                continue;
              }
              // 3. 瞬時伺服器忙碌或短暫限流（503/500/504/429）→ 退避 2.5 秒自動重試一次
              if (!transientRetried && (err?.status === 503 || err?.status === 500 || err?.status === 504 || err?.status === 429)) {
                transientRetried = true;
                setNbAlchemyStatus(`模型暫時忙碌（HTTP ${err.status}），2.5 秒後自動重試一次...`, true, "warn");
                await sleep(2500);
                continue;
              }
              // 4. MAX_TOKENS 或截斷導致 JSON 解析失敗 → 精簡輸出要求並改純 JSON 模式重試一次
              if (!compactRetried && (err?.code === "MAX_TOKENS" || err?.code === "JSON_PARSE")) {
                compactRetried = true;
                useSchema = false;
                promptText = basePrompt + "\n\n【重要輸出控管】請保持每項精簡扼要（每句 12–28 字），imagery_items 精選 6 項、hook_candidates 精選 4 句、vocab_highlights 精選 6 個詞彙，務必輸出完整閉合的純 JSON。";
                setNbAlchemyStatus("輸出偏長遭截斷，自動以精簡 JSON 模式重試中...", true, "warn");
                continue;
              }
              throw err;
            }
          }

          if (!parsed) {
            const e = new Error("未能取得有效的煉金 JSON 結果");
            e.modelId = modelId;
            throw e;
          }
          parsed._usage54="本輪 "+sent54+" 次請求 · "+(metered54?metered54+" 次回報共 "+tokens54+" Tokens":"未回報用量");
          parsed._mode = `gemini_api (${modelId})`;
          parsed._query = userQuery;
          parsed._refined = refining;
          if (state.tier === "free_key") startCooldown(API_TIER_OPTIONS.free_key.minCooldownMs);
          return parsed;
        } finally {
          state.nbAlchemyBusy = false;
          updateNotebookAlchemyModeUI();
        }
      }

      function formatAlchemyAsMarkdown(res) {
        if (!res) return "";
        const imgs = Array.isArray(res.imagery_items) ? res.imagery_items : [];
        const hooks = Array.isArray(res.hook_candidates) ? res.hook_candidates : [];
        const vocabs = Array.isArray(res.vocab_highlights) ? res.vocab_highlights : [];
        return [
          res.song_title ? `【原創歌名】${res.song_title}` : "",
          res.styles ? '【Suno Styles】'+res.styles : "",
          res.exclude_styles ? '【Suno Exclude Styles】'+res.exclude_styles : "",
          res._query ? `【提問／創作指示】${res._query}` : "",
          res.custom_response_zh ? `【回應與修改重點】${res.custom_response_zh}` : "",
          `【主題方向】${res.theme_suggestion || ""}`,
          `【情緒轉折】${res.emotion_arc_suggestion || ""}`,
          "",
          "【感官畫面與物件】",
          ...imgs.map((x, i) => `${i + 1}. ${x.source_ref || ""} ${x.detail || ""}${x.usage_hint ? `（${x.usage_hint}）` : ""}`),
          "",
          "【副歌 Hook 候選】",
          ...hooks.map((h, i) => `${i + 1}. ${h.source_ref || ""} 「${h.line || ""}」${h.singability_note ? ` — ${h.singability_note}` : ""}`),
          "",
          vocabs.length ? `【核心詞彙】${vocabs.join("、")}` : "",
          res.generated_lyrics ? `\n【完整歌詞】\n${res.generated_lyrics}\n` : "",
          res.alchemy_note_zh ? `【結構建議】${res.alchemy_note_zh}` : ""
        ].filter((x) => x !== null && x !== undefined && x !== "").join("\n").trim();
      }

      function renderNotebookAlchemyResult(res) {
        state.nbLastAlchemy = res;
        updateNotebookAlchemyModeUI();
        if (!els.nbAlchemyResultBox) return;
        if (!res) {
          els.nbAlchemyResultBox.classList.add("hidden");
          els.nbAlchemyResultBox.innerHTML = "";
          return;
        }
        const imgs = Array.isArray(res.imagery_items) ? res.imagery_items : [];
        const hooks = Array.isArray(res.hook_candidates) ? res.hook_candidates : [];
        const vocabs = Array.isArray(res.vocab_highlights) ? res.vocab_highlights : [];
        const refineTag = res._refined ? "（已依指令修改）" : "";
        const modeTag = res._mode === "offline_local"
          ? `本機快速煉金${refineTag}（已同步複製 AI Prompt）`
          : res._mode === "pasted_text"
          ? `網頁版 AI 純文字煉金結果${refineTag}`
          : res._mode === "pasted_json"
          ? `網頁版 AI 煉金結果${refineTag}`
          : `Gemini API 煉金${refineTag}（${res._mode || state.modelId}）`;

        const replyHtml = (res.custom_response_zh || res._query)
          ? `<div class="nb-alchemy-reply">
              ${res._query ? `<div class="nb-alchemy-reply-q">本次提問／創作指示：${escapeHtml(res._query)}</div>` : ""}
              ${res.custom_response_zh ? `<div>${escapeHtml(res.custom_response_zh)}</div>` : ""}
            </div>`
          : "";

        const curStage2 = NB_STAGE2_DIRECTIONS[state.nbStage2Dir] ? state.nbStage2Dir : "";
        const curStage2Hint = curStage2 ? `修改重點：${NB_STAGE2_DIRECTIONS[curStage2].hint}` : "";

        els.nbAlchemyResultBox.innerHTML = `
          <div class="suno-field-head">
            <span class="badge ok">${escapeHtml(modeTag)}</span>${res._usage54?escapeHtml(res._usage54):""}
            <div class="nb-item-actions">
              <button type="button" class="suno-mini-btn soft-accent" data-action="nb-apply-alchemy-fields">帶入主題與情緒轉折</button>
              <button type="button" class="suno-mini-btn" data-action="nb-pin-alchemy">釘選為新素材卡</button>
              <button type="button" class="suno-mini-btn" data-action="nb-copy-alchemy">複製煉金摘要</button>
              <button type="button" class="suno-mini-btn soft-accent" data-action="nb-download-alchemy-txt">下載煉金摘要 .txt</button>
              <button type="button" class="suno-mini-btn" data-action="nb-clear-alchemy-result">清空結果</button>
            </div>
          </div>
          <div class="nb-stage2-box">
            <label for="nbStage2DirSelect">煉金結果回傳後的創作修改方向與建議（階段二：自動啟用「迭代修訂目前結果」）</label>
            <div class="nb-dir-controls">
              <select id="nbStage2DirSelect">${buildStage2SelectOptionsHtml(curStage2)}</select>
              <button type="button" class="suno-mini-btn" data-action="nb-stage2-fill">帶入指令欄微調</button>
              <button type="button" class="suno-mini-btn soft-accent" data-action="nb-stage2-run">立即迭代修改</button>
            </div>
            <div id="nbStage2Hint" class="nb-dir-hint${curStage2Hint ? "" : " hidden"}">${escapeHtml(curStage2Hint)}</div>
          </div>
          ${replyHtml}
          <div>
            <div class="nb-alchemy-sec-title">建議新歌主題與情緒轉折（A → B）</div>
            <div><strong>主題：</strong>${escapeHtml(res.theme_suggestion || "—")}</div>
            <div><strong>轉折：</strong>${escapeHtml(res.emotion_arc_suggestion || "—")}</div>
          </div>
          <div>
            <div class="nb-alchemy-sec-title">具體感官畫面／物件（Show, Don't Tell）</div>
            <div class="nb-alchemy-chips">
              ${imgs.length ? imgs.map((it) => `<span class="nb-alchemy-chip" title="${escapeHtml(it.usage_hint || "")}"><code>${escapeHtml(it.source_ref || "")}</code>${escapeHtml(it.detail || "")}</span>`).join("") : `<span class="hint">無</span>`}
            </div>
          </div>
          <div>
            <div class="nb-alchemy-sec-title">副歌 Hook 候選</div>
            <ol class="nb-alchemy-list">
              ${hooks.length ? hooks.map((h) => `<li><code>${escapeHtml(h.source_ref || "")}</code> <strong>${escapeHtml(h.line || "")}</strong>${h.singability_note ? ` <span class="hint">（${escapeHtml(h.singability_note)}）</span>` : ""}</li>`).join("") : `<li class="hint">無</li>`}
            </ol>
          </div>
          ${vocabs.length ? `<div><div class="nb-alchemy-sec-title">高辨識度詞彙精華</div><div class="chip-list">${vocabs.map((v) => `<span class="chip">${escapeHtml(v)}</span>`).join("")}</div></div>` : ""}
          ${res.generated_lyrics ? `<div class="local-autotag-block">
            <div class="suno-field-head" style="margin-bottom:6px;">
              <strong style="font-size:0.83rem;color:var(--tab-suno);">完整歌詞${res.song_title ? `（${escapeHtml(res.song_title)}）` : ""}</strong>
              <div class="nb-item-actions">
                <button type="button" class="suno-mini-btn" data-action="nb-copy-alchemy-lyrics">複製完整歌詞</button>
                <button type="button" class="suno-mini-btn soft-accent" data-action="nb-send-alchemy-lyrics">帶入「現成歌詞配樂」</button>
              </div>
            </div>
            <pre class="code-out">${escapeHtml(res.generated_lyrics)}</pre>
          </div>` : ""}
          ${res.alchemy_note_zh ? `<div class="hint">${escapeHtml(res.alchemy_note_zh)}</div>` : ""}
        `;
        const four54={title:res.song_title,style:res.styles,exclude:res.exclude_styles,words:res.generated_lyrics};
        const available=Object.entries(four54).filter(([,v])=>v?.trim());
        if(available.length){
          const panel=document.createElement('div');panel.className="local-autotag-block";
          for(const [k,v] of available){
            const row=document.createElement("label");
            row.style.display="block";row.style.overflowWrap="anywhere";
            const select=document.createElement("input");select.type="checkbox";select.value=k;select.checked=true;
            row.append(select," "+({title:"Title",style:"Styles",exclude:"Exclude Styles",words:"Lyrics"})[k]+" · "+(k==="words"?v.length+" 字元":v));
            panel.append(row);
          }
          const button=document.createElement("button");button.type="button";button.id="applyFourMaterial54";
          button.className="suno-mini-btn";button.textContent="套用勾選欄位至 Suno 編輯器";
          button.onclick=()=>{
            const detail=Object.fromEntries([...panel.querySelectorAll("input:checked")].map(x=>[x.value,four54[x.value]]));
            if(Object.keys(detail).length)document.dispatchEvent(new CustomEvent("four54",{detail}));
          };
          panel.append(button);els.nbAlchemyResultBox.prepend(panel);
        }
        if(res._original54){
          const fold=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');
          summary.textContent="查看原始回覆（含未辨識內容）";
          pre.textContent=res._original54;pre.className="code-out";fold.append(summary,pre);els.nbAlchemyResultBox.append(fold);
        }
        els.nbAlchemyResultBox.classList.remove("hidden");
        updateNotebookAlchemyModeUI();
      }

      function generateExportedPrompt() {
        const systemTxt = buildSystemInstruction("no_key", "none_offline", state.scope);
        const userTxt = buildUserPromptText(null);
        const full = `${systemTxt}\n\n${userTxt}\n\n請嚴格依照下列 JSON Schema 輸出純 JSON（勿包含真實藝人名或原曲完整歌詞）：\n${JSON.stringify(RESPONSE_SCHEMA, null, 2)}`;
        els.exportedPromptArea.value = full;
        return full;
      }

      // v40 模組 7：串流鬼打牆重複迴圈偵測器（偵測連續 3 次以上重複片段或高頻重複行，立即熔斷止血省 Token）
      function detectRepetitionLoop(text) {
        const len = text.length;
        if (len < 480) return null;

        // 檢查 A：尾端連續 3 次精確週期性重複（區塊長度 24–280 字元）
        const probeLen = 28;
        const tailProbe = text.slice(-probeLen);
        let searchEnd = len - probeLen - 1;
        for (let tries = 0; tries < 6 && searchEnd > 0; tries++) {
          const prevIdx = text.lastIndexOf(tailProbe, searchEnd);
          if (prevIdx === -1) break;
          const period = (len - probeLen) - prevIdx;
          if (period >= 24 && period <= 280 && len >= period * 3 + 20) {
            const b1 = text.slice(len - period);
            const b2 = text.slice(len - period * 2, len - period);
            const b3 = text.slice(len - period * 3, len - period * 2);
            if (b1 === b2 && b2 === b3) {
              const firstLoopStart = Math.max(40, len - period * 3);
              return { cutAt: firstLoopStart + period, reason: `偵測連續重複迴圈（週期 ${period} 字元 ×3）` };
            }
          }
          searchEnd = prevIdx - 1;
        }

        // 檢查 B：近 1,500 字元視窗內出現 >= 5 次完全相同的長片段（>= 22 字元）
        const winStart = Math.max(0, len - 1500);
        const winTxt = text.slice(winStart);
        const chunks = winTxt.split(/(?:\n|\},|\},?\s*\{|",\s*")/);
        const freq = new Map();
        for (const ch of chunks) {
          const norm = ch.trim();
          if (norm.length < 22) continue;
          const cnt = (freq.get(norm) || 0) + 1;
          freq.set(norm, cnt);
          if (cnt >= 5) {
            const firstPos = text.indexOf(norm, winStart);
            const secondPos = firstPos >= 0 ? text.indexOf(norm, firstPos + norm.length) : -1;
            const cutAt = secondPos > 40 ? secondPos : Math.max(40, len - 400);
            return { cutAt, reason: `偵測高頻重複輸出（同片段重複 ${cnt} 次）` };
          }
        }
        return null;
      }

      // v40 模組 5 & 7：全層通用 SSE 即時串流解析器 ＋ 重複迴圈熔斷器（0 額外 Token）
      async function callGeminiGenerateContentStream(modelId, apiKey, reqBody, userSignal, onStreamUpdate) {
        const streamEndpoint = `${GEMINI_API_BASE}/v1beta/models/${encodeURIComponent(modelId)}:streamGenerateContent?alt=sse`;
        const localCtrl = new AbortController();
        const onUserAbort = () => localCtrl.abort();
        if (userSignal) {
          if (userSignal.aborted) localCtrl.abort();
          else userSignal.addEventListener("abort", onUserAbort, { once: true });
        }

        let loopAborted = false;
        let loopReason = "";
        try {
          const res = await fetch(streamEndpoint, {
            method: "POST",
            signal: localCtrl.signal,
            headers: {
              "x-goog-api-key": apiKey,
              "Content-Type": "application/json"
            },
            body: JSON.stringify(reqBody)
          });

          if (!res.ok) {
            const errBody = await res.text().catch(() => "");
            return { ok: false, status: res.status, errBody };
          }

          if (!res.body || typeof res.body.getReader !== "function") {
            const fallbackTxt = await res.text().catch(() => "");
            return { ok: false, status: 0, fallbackToNonStream: true, errBody: fallbackTxt };
          }

          const reader = res.body.getReader();
          const decoder = new TextDecoder("utf-8");
          let buffer = "";
          let finalText = "";
          let thoughtChars = 0;
          let usageMetadata = null;
          let finishReason = "";
          let blockReason = "";
          let lastLoopCheckLen = 0;

          // 對齊 v40 高價值優先 propertyOrdering
          const milestones = [
            { key: '"track_overview"', label: "總覽與調性", pct: 70 },
            { key: '"suno_export"', label: "Suno v6 核心提示詞（已優先鎖定）", pct: 75 },
            { key: '"instrumentation"', label: "樂器編制／唱腔／母帶殘響", pct: 80 },
            { key: '"sections"', label: "逐段時間軸、情緒點與和弦差分", pct: 86 },
            { key: '"emotion_arc"', label: "整體情緒高潮摘要", pct: 90 },
            { key: '"lyric_blueprint"', label: "壓縮管線歌詞音樂架構", pct: 93 }
          ];
          let lastStageIdx = -1;

          const processLine = (line) => {
            if (loopAborted) return;
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) return;
            const jsonStr = trimmed.slice(5).trim();
            if (!jsonStr || jsonStr === "[DONE]") return;
            let obj = null;
            try { obj = JSON.parse(jsonStr); } catch { return; }
            if (obj.usageMetadata) usageMetadata = obj.usageMetadata;
            if (obj.promptFeedback?.blockReason) blockReason = obj.promptFeedback.blockReason;
            const cand = obj.candidates?.[0];
            if (!cand) return;
            if (cand.finishReason) finishReason = cand.finishReason;
            const parts = Array.isArray(cand.content?.parts) ? cand.content.parts : [];
            for (const p of parts) {
              if (typeof p.text !== "string") continue;
              if (p.thought) thoughtChars += p.text.length;
              else finalText += p.text;
            }
            for (let i = milestones.length - 1; i >= 0; i--) {
              if (finalText.includes(milestones[i].key)) {
                if (i > lastStageIdx) lastStageIdx = i;
                break;
              }
            }
            if (typeof onStreamUpdate === "function") {
              const stageLabel = lastStageIdx >= 0
                ? milestones[lastStageIdx].label
                : (thoughtChars > 0 ? `精簡推理中（已思考 ${thoughtChars.toLocaleString()} 字元）` : "正在聆聽音訊並建構分析...");
              const pct = lastStageIdx >= 0 ? milestones[lastStageIdx].pct : (thoughtChars > 0 ? 68 : 66);
              onStreamUpdate({ stageLabel, pct, receivedChars: finalText.length, thoughtChars });
            }

            // 每新增 ~180 字元檢查是否陷入鬼打牆重複迴圈，命中立即熔斷止血
            if (finalText.length - lastLoopCheckLen >= 180) {
              lastLoopCheckLen = finalText.length;
              const hit = detectRepetitionLoop(finalText);
              if (hit) {
                loopAborted = true;
                loopReason = hit.reason;
                finalText = finalText.slice(0, hit.cutAt);
                finishReason = "LOOP_CIRCUIT_BREAKER";
                try { reader.cancel(); } catch {}
                localCtrl.abort();
              }
            }
          };

          try {
            while (!loopAborted) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split(/\r?\n/);
              buffer = lines.pop() || "";
              for (const ln of lines) {
                processLine(ln);
                if (loopAborted) break;
              }
            }
            if (!loopAborted && buffer.trim()) processLine(buffer);
          } catch (readErr) {
            if (!loopAborted) throw readErr;
          }

          return { ok: true, finalText, usageMetadata, finishReason, blockReason, loopAborted, loopReason };
        } finally {
          if (userSignal) {
            try { userSignal.removeEventListener("abort", onUserAbort); } catch {}
          }
        }
      }
export { parseAlchemyPasteResilient, formatAlchemyErrorHtml, runGeminiNotebookAlchemy, formatAlchemyAsMarkdown, renderNotebookAlchemyResult, generateExportedPrompt, callGeminiGenerateContentStream };
