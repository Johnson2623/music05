import { INLINE_SAFE_LIMIT_BYTES, GEMINI_API_BASE, API_TIER_OPTIONS, RESPONSE_SCHEMA, FREE_TIER_LEAN_SCHEMA, PAID_TIER_PRO_SCHEMA, PAID_TIER_COMPACT_SCHEMA } from './config.js';
import { stripSchemaMaxItems } from './examples.js';
import { $, els, state, apiResultCache, API_CACHE_MAX, remoteFileCache, REMOTE_FILE_TTL_MS } from './state.js';
import { fmtMB, showToast, setStatus, hideStatus, showError, hideError } from './utils.js';
import { saveState } from './preferences.js';
import { getApiCacheKey, getThinkingConfigLadder, updateTokenShield, syncTierUI, startCooldown } from './routing.js';
import { busy, invalidSound } from './review.js';
import { sliceAudioToWavBlob, buildSmartSsmMontageWavBlob, preparePaidFullTrackAudio, blobToBase64 } from './encoding.js';
import { buildSystemInstruction, buildUserPromptText, fuseGeminiWithLocalMirV4 } from './prompts.js';
import { uploadToFilesApi, deleteFromFilesApi, createApiError, formatFriendlyErrorHtml, repairTruncatedJson, parseJsonResilient } from './network.js';
import { buildOfflineSkeletonResult } from './offline.js';
import { callGeminiGenerateContentStream } from './alchemy.js';
import { expandPageDashboard, renderResults } from './dashboard.js';
async function handleAnalyzeClick() {

        if(busy || state.abortCtrl)return;
        if(state.file&&state.mimeType==="video/mp4"&&state.tier!=="no_key"){
          showError("MP4 影片只在本機分析音軌。使用 Gemini 前請改選純音訊檔。");return;
        }
        if(!state.file){els.audioFileInput.click();return}
        if(invalidSound || (state.tier==="no_key" && !state.localMeta)){els.audioFileInput.click();return}
        
        hideError();

        if (state.tier === "no_key") {
          if(!state.localMeta){showToast("請選擇可解碼的音檔");return}
          if(!state.lastResult)renderResults(buildOfflineSkeletonResult());
          expandPageDashboard(true);
          return;








        }

        if (!state.file) {
          showError("請先上傳一份音訊檔案再開始分析。");
          return;
        }
        const apiKey = state.apiKey.trim();
        if (!apiKey) {
          showError("請先輸入你的 Gemini API Key，或切換為「1. 沒有 Gemini API Key」。");
          els.apiKeyInput.focus();
          return;
        }

        const tierObj = API_TIER_OPTIONS[state.tier];
        const isFree = state.tier === "free_key";
        const isPaid = state.tier === "paid_key";

        const cacheKey = getApiCacheKey();
        const bypassCache = Boolean($("bypassCacheChk")?.checked);
        if (cacheKey && !bypassCache && apiResultCache.has(cacheKey)) {
          const cached = apiResultCache.get(cacheKey);
          const hydratedCached = fuseGeminiWithLocalMirV4(cached.rawJson, state.localMeta, {
            ...cached.ctx,
            fromCache: true
          });
          if(state.localMeta?.engine4)hydratedCached.engine4=state.localMeta.engine4;
          renderResults(hydratedCached);
          updateTokenShield();
          showToast(`⚡ 已從本機指紋快取秒載入（0 API Token${isFree ? " · 免冷卻" : ""}）`);
          return;
        }

        if (isFree && Date.now() < state.cooldownUntil) {
          showToast("免費層節流冷卻中，請稍候再送出");
          return;
        }

        state.abortCtrl = new AbortController();
        const signal = state.abortCtrl.signal;
        els.analyzeBtn.disabled = true;
        els.abortBtn.classList.remove("hidden");

        let uploadedRemoteFileName = null;
        let reusedRemoteFile = false;
        let didCallApi = false;
        try {
          let payloadBlob = state.file;
          let payloadMime = state.mimeType;
          let payloadName = state.file.name;
          let clippedInfo = { trimmed: false, isMontage: false, isSilenceTrimmed: false };

          if (state.scope === "smart_ssm_montage" && state.localMeta) {
            setStatus("正在依 SSM 結構拼貼各不重複代表段落（16 kHz WAV）...", 10);
            try {
              const montage = await buildSmartSsmMontageWavBlob(state.file, state.localMeta);
              if (montage && montage.blob.size > 1000) {
                payloadBlob = montage.blob;
                payloadMime = montage.mimeType;
                payloadName = montage.name;
                clippedInfo = {
                  trimmed: true,
                  isMontage: true,
                  isSilenceTrimmed: false,
                  totalMontageSec: montage.totalMontageSec,
                  origDurationSec: montage.origDurationSec,
                  savedPct: montage.savedPct,
                  segments: montage.segments,
                  mapLine: montage.mapLine
                };
              }
            } catch {
              setStatus("SSM 拼貼略過（改用原始音檔送出）...", 12);
            }
          } else if (state.scope === "sliced_highlight_segment" && state.localTrim) {
            setStatus("正在於本機裁切重點段落為 16 kHz 單聲道 WAV...", 8);
            try {
              const sStart = Number(els.sliceStartInput.value) || 0;
              const sEnd = Number(els.sliceEndInput.value) || sStart + 60;
              const trimmed = await sliceAudioToWavBlob(state.file, sStart, sEnd);
              if (trimmed && trimmed.blob.size > 1000) {
                payloadBlob = trimmed.blob;
                payloadMime = trimmed.mimeType;
                payloadName = trimmed.name;
                clippedInfo = { trimmed: true, isMontage: false, isSilenceTrimmed: false, startSec: trimmed.startSec, endSec: trimmed.endSec };
              }
            } catch {
              setStatus("本機裁切不支援此格式，改用原始檔案並附註區間...", 10);
            }
          } else if (isPaid && state.scope === "full_track" && state.paidFastPrep) {
            setStatus("付費全曲前處理：檢查頭尾靜音與大檔快速編碼...", 10);
            try {
              const prepped = await preparePaidFullTrackAudio(state.file, state.localMeta);
              if (prepped && prepped.blob.size > 1000) {
                payloadBlob = prepped.blob;
                payloadMime = prepped.mimeType;
                payloadName = prepped.name;
                clippedInfo = {
                  trimmed: false,
                  isMontage: false,
                  isSilenceTrimmed: prepped.totalTrimmedSec >= 1.5,
                  trimLeadSec: prepped.trimLeadSec,
                  trimTailSec: prepped.trimTailSec,
                  totalTrimmedSec: prepped.totalTrimmedSec,
                  origDurationSec: prepped.origDurationSec,
                  trimmedDurationSec: prepped.trimmedDurationSec,
                  targetSr: prepped.targetSr,
                  wasLargeShrink: prepped.wasLargeShrink
                };
              }
            } catch {
              setStatus("全曲前處理略過，直接沿用原檔送出...", 12);
            }
          }

          signal.throwIfAborted();
          let audioPart = null;
          if (payloadBlob.size > INLINE_SAFE_LIMIT_BYTES) {
            const rKey = `${cacheKey}|${payloadName}|${payloadBlob.size}`;
            const cachedRemote = isPaid && state.reuseRemoteFile ? remoteFileCache.get(rKey) : null;
            if (cachedRemote && (Date.now() - cachedRemote.uploadedAt) < REMOTE_FILE_TTL_MS) {
              reusedRemoteFile = true;
              setStatus("⚡ 重用雲端 Files API 音檔連結（免重傳，直呼模型）...", 42);
              audioPart = {
                fileData: {
                  mimeType: cachedRemote.mimeType || payloadMime,
                  fileUri: cachedRemote.uri
                }
              };
            } else {
              const remoteFile = await uploadToFilesApi(payloadBlob, payloadMime, payloadName, apiKey, signal);
              uploadedRemoteFileName = remoteFile.name;
              if (isPaid && state.reuseRemoteFile) {
                remoteFileCache.set(rKey, {
                  name: remoteFile.name,
                  uri: remoteFile.uri,
                  mimeType: remoteFile.mimeType || payloadMime,
                  uploadedAt: Date.now()
                });
              }
              audioPart = {
                fileData: {
                  mimeType: remoteFile.mimeType || payloadMime,
                  fileUri: remoteFile.uri
                }
              };
            }
          } else {
            setStatus(`音訊 ${fmtMB(payloadBlob.size)}，正在編碼為 inlineData (Base64)...`, 28);
            const b64 = await blobToBase64(payloadBlob);
          signal.throwIfAborted();
            audioPart = {
              inlineData: {
                mimeType: payloadMime,
                data: b64
              }
            };
          }

          const activeSchema = isFree ? FREE_TIER_LEAN_SCHEMA : (isPaid ? PAID_TIER_PRO_SCHEMA : RESPONSE_SCHEMA);
          const thinkingLadder = getThinkingConfigLadder(state.tier, state.modelId);
          let thinkIdx = 0;
          let schemaStrippedMaxItems = false;

          const buildReqBody = () => {
            const generationConfig = {
              temperature: isFree ? (tierObj.temperature ?? 0.2) : (tierObj.temperature ?? 0.25),
              maxOutputTokens: tierObj.maxOutputTokens,
              responseMimeType: "application/json",
              responseSchema: schemaStrippedMaxItems ? stripSchemaMaxItems(activeSchema) : activeSchema
            };
            const curThink = thinkingLadder[thinkIdx];
            if (curThink && curThink.cfg) {
              generationConfig.thinkingConfig = curThink.cfg;
            }
            return {
              systemInstruction: {
                parts: [{ text: buildSystemInstruction(state.tier, state.modelId, state.scope) }]
              },
              contents: [
                {
                  role: "user",
                  parts: [audioPart, { text: buildUserPromptText(clippedInfo, state.tier) }]
                }
              ],
              generationConfig
            };
          };

          let finalText = "";
          let usageMetadata = null;
          let finishReason = "";
          let blockReason = "";
          let usedStream = false;
          let loopAborted = false;
          let thinkingModeUsed = thinkingLadder[0]?.label || "";

          didCallApi = true;

          // v52-r16：免費層與付費層全面優先走 SSE 即時串流
          // 內建：1) Schema 狀態機防爆自動降級 2) 503/high demand 退避重試 3) 免費層自動切換備援模型 gemini-3.5-flash-lite
          let needFallbackNonStream = false;
          let activeModelId = state.modelId;
          let freeModelSwitched = false;
          let highDemandRetries = 0;
          let schemaFallbackLevel = 0; // 0: default, 1: no_max_items, 2: compact, 3: json_mime_only

          for (let attempt = 0; attempt < 8; attempt++) {
            const reqBody = buildReqBody();
            if (schemaFallbackLevel === 1 && reqBody.generationConfig?.responseSchema) {
              reqBody.generationConfig.responseSchema = stripSchemaMaxItems(reqBody.generationConfig.responseSchema);
            } else if (schemaFallbackLevel === 2 && reqBody.generationConfig) {
              reqBody.generationConfig.responseSchema = PAID_TIER_COMPACT_SCHEMA;
            } else if (schemaFallbackLevel >= 3 && reqBody.generationConfig) {
              delete reqBody.generationConfig.responseSchema;
              reqBody.generationConfig.responseMimeType = "application/json";
            }

            thinkingModeUsed = thinkingLadder[thinkIdx]?.label || "預設";
            setStatus(`SSE 串流連線 ${activeModelId}（${thinkingModeUsed}｜Schema Lv.${schemaFallbackLevel}）...`, 64);

            const sRes = await callGeminiGenerateContentStream(activeModelId, apiKey, reqBody, signal, (u) => {
              setStatus(`SSE 串流接收中（${activeModelId}）：${u.stageLabel}（已收 ${u.receivedChars.toLocaleString()} 字元）`, u.pct);
            });

            if (sRes.ok) {
              usedStream = true;
              finalText = sRes.finalText;
              usageMetadata = sRes.usageMetadata;
              finishReason = sRes.finishReason;
              blockReason = sRes.blockReason;
              loopAborted = Boolean(sRes.loopAborted);
              break;
            }
            if (sRes.fallbackToNonStream) {
              needFallbackNonStream = true;
              break;
            }
            const errTxt = sRes.errBody || "";
            if (sRes.status === 400) {
              if (schemaFallbackLevel < 3 && /too many states for serving|schema.*(constraint|states)/i.test(errTxt)) {
                schemaFallbackLevel++;
                const lvNames = ["default", "移除 maxItems", "Compact 精簡", "純 JSON MIME 無 Schema"];
                setStatus(`偵測 Schema 狀態超限，自動降級為「${lvNames[schemaFallbackLevel]}」重送中...`, 66);
                continue;
              }
              if (!schemaStrippedMaxItems && /maxItems|max_items/i.test(errTxt)) {
                schemaStrippedMaxItems = true;
                setStatus("相容調整 Schema 陣列參數，自動重送中...", 66);
                continue;
              }
              if (thinkIdx + 1 < thinkingLadder.length && /thinking|budget|level|Unknown name/i.test(errTxt)) {
                thinkIdx++;
                setStatus(`自動降級思考參數（${thinkingLadder[thinkIdx].label}）重送中...`, 67);
                continue;
              }
            }
            if ((sRes.status === 503 || sRes.status === 429 || /high demand|overloaded|try again later|unavailable/i.test(errTxt)) && highDemandRetries < 3) {
              highDemandRetries++;
              if (state.tier === "free_key" && !freeModelSwitched && activeModelId !== "gemini-3.5-flash-lite") {
                freeModelSwitched = true;
                activeModelId = "gemini-3.5-flash-lite";
                setStatus(`原模型目前尖峰壅塞（503），免費層自動切換至備援模型 ${activeModelId} 重試...`, 65);
                await new Promise((r) => setTimeout(r, 1800));
                continue;
              }
              const waitMs = 2000 * highDemandRetries;
              setStatus(`伺服器暫時壅塞（${sRes.status || 503}），${(waitMs / 1000).toFixed(0)} 秒後自動重試（第 ${highDemandRetries} 次）...`, 65);
              await new Promise((r) => setTimeout(r, waitMs));
              continue;
            }
            let cleanDetail = sRes.errBody || "";
            try {
              const pe = JSON.parse(cleanDetail);
              if (pe.error?.message) cleanDetail = pe.error.message;
            } catch {}
            throw createApiError(sRes.status, cleanDetail);
          }

          if (needFallbackNonStream && !usedStream) {
            const endpoint = `${GEMINI_API_BASE}/v1beta/models/${encodeURIComponent(state.modelId)}:generateContent`;
            for (let attempt = 0; attempt < 5; attempt++) {
              const reqBody = buildReqBody();
              thinkingModeUsed = thinkingLadder[thinkIdx]?.label || "預設";
              setStatus(`呼叫 ${state.modelId}（${thinkingModeUsed}｜v40 抗截斷 Schema）...`, 66);

              const res = await fetch(endpoint, {
                method: "POST",
                signal,
                headers: {
                  "x-goog-api-key": apiKey,
                  "Content-Type": "application/json"
                },
                body: JSON.stringify(reqBody)
              });

              if (res.ok) {
                setStatus("正在解析 JSON 並融合本機 MIR v4 聲學指紋（0 Token）...", 88);
                const data = await res.json();
                usageMetadata = data.usageMetadata || null;
                const cand = data?.candidates?.[0];
                if (!cand) {
                  blockReason = data?.promptFeedback?.blockReason || "";
                  throw new Error(blockReason ? `請求被安全機制擋下（${blockReason}）。` : "API 未回傳 candidates。");
                }
                finishReason = cand.finishReason || "";
                const parts = Array.isArray(cand.content?.parts) ? cand.content.parts : [];
                finalText = parts
                  .filter((p) => !p.thought && typeof p.text === "string")
                  .map((p) => p.text)
                  .join("\n");
                break;
              }

              const errBody = await res.text().catch(() => "");
              if (res.status === 400) {
                if (!schemaStrippedMaxItems && /maxItems|max_items/i.test(errBody)) {
                  schemaStrippedMaxItems = true;
                  continue;
                }
                if (thinkIdx + 1 < thinkingLadder.length && /thinking|budget|level|Unknown name/i.test(errBody)) {
                  thinkIdx++;
                  continue;
                }
              }
              let cleanDetail = errBody;
              try {
                const parsedErr = JSON.parse(errBody);
                if (parsedErr.error?.message) cleanDetail = parsedErr.error.message;
              } catch {}
              throw createApiError(res.status, cleanDetail);
            }
          }

          if (blockReason && !finalText) {
            throw new Error(`請求被安全機制擋下（${blockReason}）。`);
          }

          // v40 模組 6：即使遭遇 MAX_TOKENS 或迴圈熔斷，優先執行 0 Token 無損 JSON 救援，不再直接丟棄整份成果！
          setStatus("0 Token 校驗／救援並融合本機 MIR v4 聲學指紋...", 94);
          let rawParsed = null;
          let wasRescued = false;
          const isTruncatedFinish = finishReason === "MAX_TOKENS" || loopAborted;

          try {
            rawParsed = parseJsonResilient(finalText, false);
          } catch {
            const rescued = repairTruncatedJson(finalText);
            if (rescued?.data) {
              rawParsed = rescued.data;
              wasRescued = true;
            } else if (isTruncatedFinish) {
              const maxErr = new Error("輸出在結構完成前即觸及上限且無可救援內容（finishReason: MAX_TOKENS）。建議開啟「SSM 智慧精華拼貼」或「手動指定段落切片」後重試。");
              maxErr.code = "MAX_TOKENS";
              throw maxErr;
            } else {
              throw new Error("回傳內容無法解析為有效 JSON（已嘗試 0 Token 救援仍無效，建議改用 SSM 智慧精華拼貼重試）。");
            }
          }
          if (isTruncatedFinish) wasRescued = true;

          const fusionCtx = {
            tierKey: state.tier,
            modelId: state.modelId,
            scope: state.scope,
            clippedInfo,
            usageMetadata,
            usedStream,
            thinkingModeUsed,
            reusedRemoteFile,
            wasRescued,
            loopAborted,
            fromCache: false
          };
          signal.throwIfAborted();
          signal.throwIfAborted();
          const finalJson = fuseGeminiWithLocalMirV4(rawParsed, state.localMeta, fusionCtx);

          if (cacheKey) {
            signal.throwIfAborted();
            if (apiResultCache.size >= API_CACHE_MAX) {
              const oldest = apiResultCache.keys().next().value;
              apiResultCache.delete(oldest);
            }
            apiResultCache.set(cacheKey, { rawJson: rawParsed, ctx: fusionCtx });
          }

          const totTok = usageMetadata?.totalTokenCount;
          const cachedTok = usageMetadata?.cachedContentTokenCount;
          setStatus(wasRescued ? "已自動完成 0 Token 截斷救援與 MIR v4 融合！" : "雙引擎融合分析完成！", 100);
          setTimeout(()=>{if(!signal.aborted&&!busy)hideStatus()}, 1000);
          signal.throwIfAborted();
          if(state.localMeta?.engine4)finalJson.engine4=state.localMeta.engine4;
          renderResults(finalJson);
          updateTokenShield();
          showToast(
            loopAborted
              ? "🛡️ 已偵測重複迴圈並自動熔斷救援（無須重跑花 Token）"
              : wasRescued
              ? "🛡️ 尾端截斷已 0 Token 自動救援並由 MIR v4 補齊！"
              : totTok
              ? `分析完成（實測 ${totTok.toLocaleString()} tokens${cachedTok ? `｜快取命中 ${cachedTok.toLocaleString()}` : ""}｜已融合 MIR v4）`
              : "雙引擎融合分析完成，已更新第 3 區儀表板"
          );
        } catch (err) {
          if(signal.aborted)return;
          hideStatus();
          showError(formatFriendlyErrorHtml(err));
          const quickBtn = $("quickSwitchFreeBtn");
          if (quickBtn) {
            quickBtn.addEventListener("click", () => {
              state.tier = "free_key";
              state.modelId = "gemini-4-hydrogen";
              saveState();
              syncTierUI();
              hideError();
              showToast("已切換為免費層並重設為 gemini-4-hydrogen");
            });
          }
        } finally {
          const shouldKeepRemote = isPaid && state.reuseRemoteFile;
          if (uploadedRemoteFileName && state.autoDeleteRemoteFile && !shouldKeepRemote) {
            await deleteFromFilesApi(uploadedRemoteFileName, apiKey);
          }
          if(state.abortCtrl?.signal!==signal)return;
          els.abortBtn.classList.add("hidden");
          state.abortCtrl = null;
          if (isFree && didCallApi) {
            startCooldown(tierObj.minCooldownMs);
          } else {
            els.analyzeBtn.disabled = false;
          }
          updateTokenShield();
        }
      }
export { handleAnalyzeClick };
