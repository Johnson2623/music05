import {projects} from './database.js';
import { pickDemoResult } from './examples.js';
import { $, els, state, copyStore } from './state.js';
import { escapeHtml, fmtMMSS, showToast, copyText, normalizeAudioMime, showError, hideError } from './utils.js';
import { saveState, saveNotebookSources } from './preferences.js';
import { updateTokenShield, updateModelHint, updateRouteBadge, applyTheme, updateStepper, syncArcPresetSelect, syncTierUI } from './routing.js';
import { clamp } from './spectrum.js';
import { activeScan, invalidate, beginScan, finishScan, beatsPerBar } from './review.js';
import { inspectAudioLocally, renderFileMeta } from './files.js';
import { parseJsonResilient } from './network.js';
import { buildOfflineSkeletonResult, SUNO_CLICHE_DEFAULTS } from './offline.js';
import { buildLocalAutoTaggedSunoResult, syncLyricModeUI, updateUserLyricsStatsUI, resolveSunoPackLanguage, suggestProgressionSentence } from './lyrics.js';
import { updateSunoPackButtonLabel, updateSunoPackPreview, getFidelityUserLyricsContext, buildMaxFidelityRecreationPrompt, runDirectFidelityGeneration } from './suno.js';
import { BENCH_QUICK_ISSUES, buildRound2DiffPatchPrompt, renderBenchmarkLabHtml, refreshBenchPatchPreview, ensureSunoPackText } from './benchmark.js';
import { NB_STAGE1_DIRECTIONS, NB_STAGE2_DIRECTIONS, updateNbStage1Hint, appendDirectionToQuery, isAttachmentSource, getEnabledNotebookSources, readSmallTextFileWithBig5Fallback, setNbFileStatus, setNbAlchemyStatus, extractDocxTextNative, extractPdfViaGeminiApi, handleNotebookFilesImport, renderNbAttachChecklist, renderNotebookSources, isNotebookAlchemyRefining, updateNotebookAlchemyModeUI, buildNotebookAlchemyPrompt, runLocalHeuristicAlchemy } from './notebook.js';
import { parseAlchemyPasteResilient, formatAlchemyErrorHtml, runGeminiNotebookAlchemy, formatAlchemyAsMarkdown, renderNotebookAlchemyResult, generateExportedPrompt } from './alchemy.js';
import { handleAnalyzeClick } from './analyze.js';
import { expandPageDashboard, renderResults } from './dashboard.js';
import { closeOfflineModal } from './main.js';
/* ========================
         14. 事件綁定
      ======================== */
      function bindEvents() {
        els.themeButtons.forEach((btn) => {
          btn.addEventListener("click", () => {
            const t = btn.getAttribute("data-theme-set");
            applyTheme(t);
            saveState();
            const label = t === "starry_dark" ? "星夜工作室" : t === "high_contrast" ? "高對比清晰" : "暖沙畫布";
            showToast(`已切換介面色彩：${label}`);
          });
        });

        els.stepChips.forEach((chip) => {
          chip.addEventListener("click", () => {
            const targetId = chip.getAttribute("data-scroll-to");
            const el = targetId ? $(targetId) : null;
            if (!el) return;
            if (targetId === "resultsSection" && el.classList.contains("hidden")) {
              expandPageDashboard(true);
              showToast("已展開頁面");
              return;
            }
            el.scrollIntoView({ behavior: "smooth", block: "start" });
          });
        });
        els.tierOptions.forEach((lbl) => {
          const radio = lbl.querySelector('input[type="radio"]');
          radio.addEventListener("change", () => {
            if (radio.checked) {
              state.tier = lbl.dataset.tier;
              saveState();
              syncTierUI();
            }
          });
        });

        els.apiKeyInput.addEventListener("input", () => {
          state.apiKey = els.apiKeyInput.value.trim();
          saveState();
          updateNotebookAlchemyModeUI();
        });

        els.toggleKeyBtn.addEventListener("click", () => {
          const isPwd = els.apiKeyInput.type === "password";
          els.apiKeyInput.type = isPwd ? "text" : "password";
          els.toggleKeyBtn.textContent = isPwd ? "隱藏" : "顯示";
        });

        els.clearKeyBtn.addEventListener("click", () => {
          state.apiKey = "";
          els.apiKeyInput.value = "";
          saveState();
          showToast("已清除本機儲存的 API Key");
        });

        els.rememberKeyChk.addEventListener("change", () => {
          state.rememberKey = els.rememberKeyChk.checked;
          saveState();
        });

        els.autoDeleteChk.addEventListener("change", () => {
          state.autoDeleteRemoteFile = els.autoDeleteChk.checked;
          saveState();
        });

        if (els.reuseRemoteFileChk) {
          els.reuseRemoteFileChk.addEventListener("change", () => {
            state.reuseRemoteFile = els.reuseRemoteFileChk.checked;
            saveState();
            updateTokenShield();
          });
        }

        if (els.paidFastPrepChk) {
          els.paidFastPrepChk.addEventListener("change", () => {
            state.paidFastPrep = els.paidFastPrepChk.checked;
            saveState();
            updateRouteBadge();
            updateTokenShield();
          });
        }

        els.modelSelect.addEventListener("change", () => {
          state.modelId = els.modelSelect.value;
          saveState();
          updateModelHint();
          updateNotebookAlchemyModeUI();
        });

        els.scopeSelect.addEventListener("change", () => {
          state.scope = els.scopeSelect.value;
          saveState();
          els.sliceRangeField.classList.toggle("hidden", state.scope !== "sliced_highlight_segment");
          if (els.paidFastPrepField) els.paidFastPrepField.classList.toggle("hidden", !(state.tier === "paid_key" && state.scope === "full_track"));
          updateModelHint();
          updateRouteBadge();
        });

        ["sliceStartInput", "sliceEndInput"].forEach((id) => {
          els[id].addEventListener("change", () => {
            state.sliceStart = Math.max(0, Number(els.sliceStartInput.value) || 0);
            state.sliceEnd = Math.max(state.sliceStart + 5, Number(els.sliceEndInput.value) || state.sliceStart + 30);
            els.sliceStartInput.value = state.sliceStart;
            els.sliceEndInput.value = state.sliceEnd;
            saveState();
            updateModelHint();
            updateRouteBadge();
          });
        });

        els.localTrimChk.addEventListener("change", () => {
          state.localTrim = els.localTrimChk.checked;
          saveState();
          updateRouteBadge();
          updateTokenShield();
        });

        if (els.userNotesInput) {
          els.userNotesInput.addEventListener("input", () => {
            updateTokenShield();
          });
        }

        const handleFileChosen = (file) => {
          if (!file) return;

          clearLocalAudioAndDspResidual(els.audioFileInput.files?.[0]===file); beginScan();
          hideError();
          if(state.tier==="no_key")els.analyzeBtn.textContent="本機分析中…";
          state.file = file;
          state.mimeType = normalizeAudioMime(file);
          els.dropZone.classList.add("has-file");
          renderFileMeta(file, null, "正在執行本機音訊掃描...");
          $("scanNote").textContent="正在分析 "+file.name;
          updateRouteBadge();
          updateStepper();
          inspectAudioLocally(file).catch(err=>{if(file===state.file && !activeScan?.signal.aborted){finishScan("讀取失敗");showToast(err.message)}});
        };

        
        els.audioFileInput.addEventListener("change", (e) => {const f=e.target.files?.[0];if(f)handleFileChosen(f);});

        ["dragenter", "dragover"].forEach((ev) => {
          els.dropZone.addEventListener(ev, (e) => {
            e.preventDefault();
            els.dropZone.classList.add("dragover");
          });
        });
        ["dragleave", "drop"].forEach((ev) => {
          els.dropZone.addEventListener(ev, (e) => {
            e.preventDefault();
            els.dropZone.classList.remove("dragover");
          });
        });
        els.dropZone.addEventListener("drop", (e) => {
          const f = e.dataTransfer?.files?.[0];
          if (f) handleFileChosen(f);
        });

        els.analyzeBtn.addEventListener("click", handleAnalyzeClick);
        els.abortBtn.addEventListener("click", () => {
          if (state.abortCtrl) state.abortCtrl.abort();
        });

        els.exportPromptBtn.addEventListener("click", () => {
          const txt = generateExportedPrompt();
          copyText(txt, "已一鍵打包並複製！可直接連同音檔貼給網頁版 AI 分析");
        });
        els.copyExportedBtn.addEventListener("click", () => {
          if (!els.exportedPromptArea.value) generateExportedPrompt();
          copyText(els.exportedPromptArea.value, "已複製匯出內容");
        });

        els.applyPastedJsonBtn.addEventListener("click", () => {
          hideError();
          if (els.offlineModalError) {
            els.offlineModalError.classList.add("hidden");
            els.offlineModalError.innerHTML = "";
          }
          try {
            const parsed = parseJsonResilient(els.pasteJsonInput.value);
            closeOfflineModal(false);
          clearLocalAudioAndDspResidual();
            renderResults(parsed);
            showToast("分析結果解析成功，已套用至第 3 區儀表板");
          } catch (err) {
            const errHtml = `<strong>貼回分析內容解析失敗：</strong>${escapeHtml(err.message)}`;
            if (els.offlineModal && !els.offlineModal.classList.contains("hidden") && els.offlineModalError) {
              els.offlineModalError.innerHTML = errHtml;
              els.offlineModalError.classList.remove("hidden");
              if (els.offlineModalBody) els.offlineModalBody.scrollTop = 0;
            } else {
              showError(errHtml);
            }
          }
        });


        const clearLocalAudioAndDspResidual = (keepSelection=false) => {

          invalidate();
          const hadResidual = Boolean(
            state.file ||
            state.localMeta ||
            state.audioObjectUrl ||
            state.sunoEvalFile ||
            state.sunoEvalReport
          );
          if (state.audioObjectUrl) {
            try { URL.revokeObjectURL(state.audioObjectUrl); } catch {}
          }
          state.file = null;
          state.mimeType = "";
          state.localMeta = null;
          state.fileFingerprint = "";
          state.audioObjectUrl = "";

          if (!keepSelection && els.audioFileInput) els.audioFileInput.value = "";
          if (els.dropZone) els.dropZone.classList.remove("has-file", "dragover");
          if (els.fileMetaBox) {
            els.fileMetaBox.innerHTML = "";
            els.fileMetaBox.classList.add("hidden");
          }
          if (els.localEnergyBars) {
            els.localEnergyBars.innerHTML = "";
            els.localEnergyBars.classList.add("hidden");
          }
          if (els.audioPreviewPlayer) {
            try { els.audioPreviewPlayer.pause(); } catch {}
            els.audioPreviewPlayer.removeAttribute("src");
            try { els.audioPreviewPlayer.load(); } catch {}
          }
          if (els.audioPreviewBox) els.audioPreviewBox.classList.add("hidden");
          if (els.nowPlayingSection) els.nowPlayingSection.textContent = "目前段落：--";

          if (state.sunoEvalUrl) {
            try { URL.revokeObjectURL(state.sunoEvalUrl); } catch {}
          }
          state.sunoEvalFile = null;
          state.sunoEvalMeta = null;
          state.sunoEvalUrl = "";
          state.sunoEvalReport = null;
          state.sunoEvalHistory = [];
          state.sunoEvalRound1Styles = "";
          state.sunoEvalSubjNote = "";
          state.sunoEvalQuickIssues = [];
          state.fidelityDirectResult = null;

          updateModelHint();
          updateRouteBadge();
          updateStepper();
          document.dispatchEvent(new Event('studio-update'));
          return hadResidual;
        };

        const snapshot=()=>({studioVersion:1,report:state.lastResult,lyrics:els.userLyricsInput.value,title:els.userLyricsTitleInput.value,notes:els.userNotesInput.value});
        $("saveProject").onclick=()=>{
          const payload=snapshot();
          const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:"application/json"}));
          a.download="studio-"+Date.now()+".json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
        };
        $("restoreProject").onclick=()=>$("projectFile").click();
        $("projectFile").onchange=async e=>{
          const file=e.target.files[0];if(!file)return;e.target.value="";
          try{
            restore(JSON.parse(await file.text()));
          }catch{showToast("無法讀取專案")}
        };
        const restore=data=>{try{
            if(data.studioVersion!==1 || !["lyrics","title","notes"].every(k=>typeof data[k]==="string") || (data.report && !data.report.track_overview))throw Error();
            if(!confirm("還原將取代目前歌詞、備註與報告，並解除音檔。是否繼續？"))return;
            clearLocalAudioAndDspResidual();
            els.userLyricsInput.value=state.userLyricsText=data.lyrics;
            els.userLyricsTitleInput.value=state.userLyricsTitle=data.title;
            els.userNotesInput.value=data.notes;
            updateUserLyricsStatsUI();saveState();
            if(data.report)renderResults(data.report);
            expandPageDashboard(true);showToast("已還原專案");
          }catch{showToast("無法還原，請選擇本站備份的專案 JSON")}
        };
        projects(snapshot,restore);
        $("stopScan").onclick=()=>{clearLocalAudioAndDspResidual();showToast("已取消本機分析")};
        if (els.resultsUploadJsonBtn && els.importJsonFileInput) {
          els.resultsUploadJsonBtn.addEventListener("click", () => {
            els.importJsonFileInput.click();
          });
        }

        if (els.importJsonFileInput) {
          els.importJsonFileInput.addEventListener("change", async (e) => {
            const jf = e.target.files?.[0];
            if (!jf) return;
            hideError();
            try {
              const raw = await jf.text();
              if (raw.length <= 120000 && els.pasteJsonInput) {
                els.pasteJsonInput.value = raw;
              }
              const parsed = parseJsonResilient(raw);
              const clearedResidual = clearLocalAudioAndDspResidual();
              closeOfflineModal(false);
              renderResults(parsed);
              els.tabButtons.forEach((b) => b.classList.toggle("active", b.dataset.tab === "suno"));
              document.querySelectorAll(".tab-pane").forEach((pane) => pane.classList.toggle("active", pane.id === "tab-suno"));
              showToast(
                clearedResidual
                  ? `已載入 ${jf.name}（已自動清除舊音檔與本機 DSP 殘留，避免混檔）`
                  : `已載入 ${jf.name}，可直接複製 Suno v6 指令包`
              );
            } catch (err) {
              showError(`<strong>匯入 JSON 檔案失敗：</strong>${escapeHtml(err.message)}`);
            } finally {
              e.target.value = "";
            }
          });
        }

        // NotebookLM 作詞靈感素材本與一鍵煉金事件綁定
        const resetNbEditor = () => {
          state.nbEditingId = null;
          if (els.nbTitleInput) els.nbTitleInput.value = "";
          if (els.nbContentInput) els.nbContentInput.value = "";
          if (els.nbAddBtn) els.nbAddBtn.textContent = "新增至素材本";
          if (els.nbCancelEditBtn) els.nbCancelEditBtn.classList.add("hidden");
        };

        if (els.nbAddBtn) {
          els.nbAddBtn.addEventListener("click", () => {
            const content = (els.nbContentInput?.value || "").replace(/\r\n/g, "\n").trim();
            const role = els.nbRoleSelect ? els.nbRoleSelect.value : "story";
            const rawTitle = (els.nbTitleInput?.value || "").trim();
            const capped = content.length > 40000 ? content.slice(0, 40000) : content;

            if (state.nbEditingId) {
              const target = state.nbSources.find((s) => s.id === state.nbEditingId);
              if (target) {
                if (!isAttachmentSource(target) && !content) {
                  showToast("文字卡內容不可為空白");
                  if (els.nbContentInput) els.nbContentInput.focus();
                  return;
                }
                target.title = rawTitle || target.title;
                target.role = role;
                target.content = capped;
              }
              resetNbEditor();
              saveNotebookSources();
              renderNotebookSources();
              updateSunoPackPreview();
              showToast(target && isAttachmentSource(target) ? "已更新外部附件卡備註" : "已更新素材卡片");
              return;
            }

            if (!content) {
              showToast("請先輸入或貼上素材內容，或點右側匯入檔案");
              if (els.nbContentInput) els.nbContentInput.focus();
              return;
            }

            state.nbSources.push({
              id: `nb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              kind: "text",
              title: rawTitle || `靈感素材 #${state.nbSources.length + 1}`,
              role,
              content: capped,
              fileName: "",
              fileExt: "",
              fileSize: 0,
              enabled: true,
              origin: "手動",
              createdAt: Date.now()
            });
            resetNbEditor();
            saveNotebookSources();
            renderNotebookSources();
            updateSunoPackPreview();
            showToast("已加入作詞靈感素材本並同步更新指令包");
          });
        }

        if (els.nbCancelEditBtn) {
          els.nbCancelEditBtn.addEventListener("click", resetNbEditor);
        }

        if (els.nbFileInput) {
          els.nbFileInput.addEventListener("change", async (e) => {
            try {
              await handleNotebookFilesImport(e.target.files);
            } finally {
              e.target.value = "";
            }
          });
        }

        if (els.nbExportJsonBtn) {
          els.nbExportJsonBtn.addEventListener("click", () => {
            if (!state.nbSources.length) {
              showToast("目前素材本是空的，無資料可匯出");
              return;
            }
            const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), sources: state.nbSources }, null, 2)], { type: "application/json;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `lyric-notebook-sources-${Date.now()}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showToast(`已匯出 ${state.nbSources.length} 份素材備份 .json`);
          });
        }

        if (els.nbImportJsonInput) {
          els.nbImportJsonInput.addEventListener("change", async (e) => {
            const jf = e.target.files?.[0];
            if (!jf) return;
            try {
              const raw = await jf.text();
              const parsed = parseJsonResilient(raw);
              const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.sources) ? parsed.sources : null);
              if (!arr || !arr.length) throw new Error("JSON 內找不到有效的 sources 陣列");
              let imported = 0;
              arr.forEach((s, idx) => {
                const isAtt = s && s.kind === "attachment" && (s.fileName || s.title);
                if (s && (isAtt || (typeof s.content === "string" && s.content.trim()))) {
                  state.nbSources.push({
                    id: `nb_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
                    kind: isAtt ? "attachment" : "text",
                    title: String(s.title || `匯入素材 #${idx + 1}`).slice(0, 80),
                    role: ["story", "hook", "vocab", "contrast", "draft"].includes(s.role) ? s.role : "story",
                    content: String(s.content || "").slice(0, 40000),
                    fileName: s.fileName ? String(s.fileName).slice(0, 140) : "",
                    fileExt: s.fileExt ? String(s.fileExt).slice(0, 16) : "",
                    fileSize: Number(s.fileSize) || 0,
                    enabled: s.enabled !== false,
                    origin: String(s.origin || (isAtt ? "附件" : "JSON")).slice(0, 24),
                    createdAt: Number(s.createdAt) || Date.now()
                  });
                  imported++;
                }
              });
              saveNotebookSources();
              renderNotebookSources();
              updateSunoPackPreview();
              showToast(`已匯入 ${imported} 份素材至素材本`);
            } catch (err) {
              showToast(`匯入素材本失敗：${err.message || err}`);
            } finally {
              e.target.value = "";
            }
          });
        }

        if (els.nbToggleAllBtn) {
          els.nbToggleAllBtn.addEventListener("click", () => {
            if (!state.nbSources.length) return;
            const anyUnchecked = state.nbSources.some((s) => !s.enabled);
            state.nbSources.forEach((s) => { s.enabled = anyUnchecked; });
            saveNotebookSources();
            renderNotebookSources();
            updateSunoPackPreview();
            showToast(anyUnchecked ? "已全選所有素材" : "已取消勾選所有素材");
          });
        }

        if (els.nbClearAllBtn) {
          els.nbClearAllBtn.addEventListener("click", () => {
            if (!state.nbSources.length) return;
            state.nbSources = [];
            state.nbExpandedIds = {};
            resetNbEditor();
            saveNotebookSources();
            renderNotebookSources();
            renderNotebookAlchemyResult(null);
            updateSunoPackPreview();
            showToast("已清空作詞靈感素材本");
          });
        }

        if (els.notebookDetails) {
          els.notebookDetails.addEventListener("toggle", () => {
            state.nbOpen = els.notebookDetails.open;
            saveState();
          });
        }

        if (els.nbSourceList) {
          els.nbSourceList.addEventListener("change", (e) => {
            const chk = e.target.closest("[data-nb-toggle]");
            if (!chk) return;
            const id = chk.getAttribute("data-nb-toggle");
            const item = state.nbSources.find((s) => s.id === id);
            if (!item) return;
            item.enabled = chk.checked;
            saveNotebookSources();
            renderNotebookSources();
            updateSunoPackPreview();
          });

          els.nbSourceList.addEventListener("click", (e) => {
            const expBtn = e.target.closest("[data-nb-expand]");
            if (expBtn) {
              const id = expBtn.getAttribute("data-nb-expand");
              state.nbExpandedIds[id] = !state.nbExpandedIds[id];
              renderNotebookSources();
              return;
            }
            const editBtn = e.target.closest("[data-nb-edit]");
            if (editBtn) {
              const id = editBtn.getAttribute("data-nb-edit");
              const item = state.nbSources.find((s) => s.id === id);
              if (!item) return;
              state.nbEditingId = item.id;
              if (els.nbTitleInput) els.nbTitleInput.value = item.title;
              if (els.nbRoleSelect) els.nbRoleSelect.value = item.role;
              if (els.nbContentInput) {
                els.nbContentInput.value = item.content;
                els.nbContentInput.focus();
              }
              if (els.nbAddBtn) els.nbAddBtn.textContent = "儲存修改";
              if (els.nbCancelEditBtn) els.nbCancelEditBtn.classList.remove("hidden");
              return;
            }
            const delBtn = e.target.closest("[data-nb-del]");
            if (delBtn) {
              const id = delBtn.getAttribute("data-nb-del");
              state.nbSources = state.nbSources.filter((s) => s.id !== id);
              if (state.nbEditingId === id) resetNbEditor();
              delete state.nbExpandedIds[id];
              saveNotebookSources();
              renderNotebookSources();
              updateSunoPackPreview();
              showToast("已刪除素材卡片");
            }
          });
        }

        if (els.nbAlchemyQueryInput) {
          els.nbAlchemyQueryInput.addEventListener("input", () => {
            state.nbAlchemyQuery = els.nbAlchemyQueryInput.value;
            saveState();
            updateNotebookAlchemyModeUI();
            updateSunoPackPreview();
          });
        }

        if (els.nbAlchemyClearQueryBtn) {
          els.nbAlchemyClearQueryBtn.addEventListener("click", () => {
            state.nbAlchemyQuery = "";
            if (els.nbAlchemyQueryInput) els.nbAlchemyQueryInput.value = "";
            saveState();
            updateNotebookAlchemyModeUI();
            updateSunoPackPreview();
            showToast("已清空提問／創作內容");
          });
        }

        if (els.nbAlchemyRefineChk) {
          els.nbAlchemyRefineChk.addEventListener("change", () => {
            state.nbAlchemyRefine = els.nbAlchemyRefineChk.checked;
            saveState();
            updateNotebookAlchemyModeUI();
          });
        }

        if (els.nbAlchemyOutputFmtSelect) {
          els.nbAlchemyOutputFmtSelect.addEventListener("change", () => {
            const v = els.nbAlchemyOutputFmtSelect.value;
            state.nbAlchemyOutputFmt = ["text", "json", "dual"].includes(v) ? v : "text";
            saveState();
            if (els.nbAlchemyPromptPreviewWrap && !els.nbAlchemyPromptPreviewWrap.classList.contains("hidden")) {
              const srcs = getEnabledNotebookSources();
              if (srcs.length && els.nbAlchemyPromptPreviewArea) {
                els.nbAlchemyPromptPreviewArea.value = buildNotebookAlchemyPrompt(srcs);
              }
            }
            const lbl = state.nbAlchemyOutputFmt === "text"
              ? "純文字好讀版（免 JSON｜交給 ChatGPT／Gemini 直接產生完整歌詞）"
              : state.nbAlchemyOutputFmt === "dual"
              ? "雙段版（上方繁中純文字＋下方精簡 JSON）"
              : "JSON 貼回版（最精準解析並可一鍵下載 .txt）";
            showToast(`已切換煉金 Prompt 輸出格式：${lbl}`);
          });
        }

        // 防呆 A：若使用者把文字貼在「素材內容」輸入框卻忘記按「新增至素材本」，點擊煉金／複製時自動收編入庫不空轉！
        const autoCaptureUnsavedNbInput = () => {
          if (state.nbEditingId) return false;
          const draftTxt = (els.nbContentInput?.value || "").replace(/\r\n/g, "\n").trim();
          if (!draftTxt) return false;
          const role = els.nbRoleSelect ? els.nbRoleSelect.value : "story";
          const rawTitle = (els.nbTitleInput?.value || "").trim();
          state.nbSources.push({
            id: `nb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: "text",
            title: rawTitle || `靈感素材 #${state.nbSources.length + 1}`,
            role,
            content: draftTxt.slice(0, 40000),
            fileName: "",
            fileExt: "",
            fileSize: 0,
            enabled: true,
            origin: "手動",
            createdAt: Date.now()
          });
          resetNbEditor();
          saveNotebookSources();
          renderNotebookSources();
          updateSunoPackPreview();
          return true;
        };

        const populateNbPromptPreview = (promptTxt, autoExpand = false) => {
          if (els.nbAlchemyPromptPreviewArea) els.nbAlchemyPromptPreviewArea.value = promptTxt || "";
          if (autoExpand && els.nbAlchemyPromptPreviewWrap) {
            els.nbAlchemyPromptPreviewWrap.classList.remove("hidden");
          }
        };

        const executeNotebookAlchemyRun = async () => {
          const autoCaptured = autoCaptureUnsavedNbInput();
          const sources = getEnabledNotebookSources();
          if (!sources.length) {
            showToast("請先貼上素材文字或匯入檔案，並勾選至少 1 份素材");
            if (els.nbContentInput) els.nbContentInput.focus();
            return;
          }

          const textSources = sources.filter((s) => !isAttachmentSource(s));
          const attSources = sources.filter((s) => isAttachmentSource(s));
          const hasAtt = attSources.length > 0;
          const refining = isNotebookAlchemyRefining();
          const hasKey = state.tier !== "no_key" && Boolean(state.apiKey.trim());
          const capPrefix = autoCaptured ? "（已自動將輸入框文字收編為文字卡）" : "";

          // 防呆 C1：純外部附件卡（無文字卡）→ 不硬跑空殼本機快抽，優先複製混合附件 Prompt ＋ 顯示待夾帶檔案清單 ＋ 開啟貼回框
          if (hasAtt && textSources.length === 0) {
            const promptTxt = buildNotebookAlchemyPrompt(sources);
            const copiedOk = await copyText(
              promptTxt,
              `${capPrefix}已複製附件煉金 Prompt（記得把 ${attSources.length} 個檔案拖進網頁版 AI）`
            );
            populateNbPromptPreview(promptTxt, !copiedOk);
            renderNbAttachChecklist(sources);
            if (els.nbAlchemyPasteWrap) els.nbAlchemyPasteWrap.classList.remove("hidden");
            const fileNamesStr = attSources.map((x) => x.fileName || x.title).join("、");
            setNbAlchemyStatus(
              `${capPrefix}${copiedOk ? "已複製「混合附件煉金 Prompt」到剪貼簿！" : "剪貼簿受限，已自動展開下方 Prompt 預覽框！"} 請前往 ChatGPT／Gemini 網頁版，將實體檔案（${fileNamesStr}）拖進對話框並貼上 Prompt；完成後把 AI 回覆整段貼進下方「貼回網頁版煉金 JSON」即可一鍵套用與釘選。`,
              true,
              copiedOk ? "ok" : "warn"
            );
            return;
          }

          // 防呆 C2：無 API Key 或 同時勾選「文字卡＋外部附件卡」→ 優先複製混合 Prompt，並針對文字卡提供本機快速參考
          if (!hasKey || hasAtt) {
            const promptTxt = buildNotebookAlchemyPrompt(sources);
            const copiedOk = await copyText(
              promptTxt,
              hasAtt
                ? `${capPrefix}已完成文字快抽，並複製「混合附件煉金 Prompt」（請連同 ${attSources.length} 個檔案貼給網頁 AI）`
                : `${capPrefix}${refining ? "已更新離線結果，並複製「AI 修改煉金 Prompt」" : "已完成本機快抽，並已複製 AI 深度煉金 Prompt"}`
            );
            populateNbPromptPreview(promptTxt, !copiedOk || hasAtt);
            renderNbAttachChecklist(sources);
            const localRes = runLocalHeuristicAlchemy(sources);
            renderNotebookAlchemyResult(localRes);
            if (hasAtt && els.nbAlchemyPasteWrap) els.nbAlchemyPasteWrap.classList.remove("hidden");

            const fileNamesStr = attSources.map((x) => x.fileName || x.title).join("、");
            setNbAlchemyStatus(
              hasAtt
                ? `${capPrefix}下方本機快抽僅涵蓋 ${textSources.length} 份文字卡；${copiedOk ? "完整的「混合附件煉金 Prompt」已複製到剪貼簿" : "請從下方預覽框複製或下載 Prompt"}，請連同實體檔案（${fileNamesStr}）貼給 ChatGPT／Gemini 網頁版深度聯合煉金，再把回傳 JSON 貼回套用。`
                : (refining
                    ? `${capPrefix}已依修改方向完成離線重整；${copiedOk ? "完整修改 Prompt 已複製" : "請從下方預覽框複製 Prompt"}，貼給 ChatGPT／Gemini 網頁版可獲更深度改寫。`
                    : `${capPrefix}本機快抽已完成；${copiedOk ? "AI 深度煉金 Prompt 已複製到剪貼簿" : "請從下方預覽框全選複製或下載 .txt"}，貼給 ChatGPT／Gemini 網頁版再貼回 JSON 即可。`),
              true,
              copiedOk ? (hasAtt ? "warn" : "ok") : "warn"
            );
            return;
          }

          // 純文字卡 ＋ 有 API Key → 直呼 Gemini API 執行結構化煉金
          if (state.nbAlchemyBusy) return;
          if (state.tier === "free_key" && Date.now() < state.cooldownUntil) {
            const leftSec = Math.max(1, Math.ceil((state.cooldownUntil - Date.now()) / 1000));
            setNbAlchemyStatus(
              `免費層 12 秒節流冷卻中（剩 ${leftSec} 秒），請待右上角冷卻歸零後再點擊一次（本次未送出請求）。`,
              true,
              "warn"
            );
            showToast(`免費層冷卻中，請再等 ${leftSec} 秒`);
            return;
          }
          try {
            const apiRes = await runGeminiNotebookAlchemy(sources);
            renderNotebookAlchemyResult(apiRes);
            setNbAlchemyStatus(
              `${capPrefix}${refining
                ? `Gemini（${state.modelId}）迭代修改完成！可從結果區的階段二選單繼續精修，或點「釘選為新素材卡」。`
                : `Gemini（${state.modelId}）素材煉金完成！可使用結果區的階段二選單精修，或點「帶入主題與情緒轉折」。`}`,
              true,
              "ok"
            );
            showToast(refining ? "Gemini 煉金結果迭代修改完成" : "Gemini 一鍵素材煉金完成");
          } catch (err) {
            const promptTxt = buildNotebookAlchemyPrompt(sources);
            populateNbPromptPreview(promptTxt, true);
            setNbAlchemyStatus(formatAlchemyErrorHtml(err), true, "err", true);
            const fallback = runLocalHeuristicAlchemy(sources);
            renderNotebookAlchemyResult(fallback);
            const shortCode = err?.status ? `HTTP ${err.status}` : (err?.code || "請見下方診斷");
            showToast(`API 煉金受阻（${shortCode}），已改顯示本機快抽與 Prompt 預覽`);
          }
        };

        if (els.nbStage1DirSelect) {
          els.nbStage1DirSelect.addEventListener("change", () => {
            const key = els.nbStage1DirSelect.value;
            state.nbStage1Dir = key;
            saveState();
            updateNbStage1Hint();
            const item = NB_STAGE1_DIRECTIONS[key];
            if (item) {
              appendDirectionToQuery(item.prompt, false);
              showToast(`已帶入「${item.label}」至指令欄（可繼續疊加或點「套用並煉金」）`);
            }
          });
        }

        if (els.nbStage1ApplyBtn) {
          els.nbStage1ApplyBtn.addEventListener("click", () => {
            const key = els.nbStage1DirSelect ? els.nbStage1DirSelect.value : "";
            const item = NB_STAGE1_DIRECTIONS[key];
            if (!item) {
              showToast("請先從階段一下拉選單挑選一個修改方向");
              if (els.nbStage1DirSelect) els.nbStage1DirSelect.focus();
              return;
            }
            appendDirectionToQuery(item.prompt, false);
            if (els.nbAlchemyQueryInput) els.nbAlchemyQueryInput.focus();
            showToast(`已追加「${item.label}」至提問／創作內容欄`);
          });
        }

        if (els.nbStage1RunBtn) {
          els.nbStage1RunBtn.addEventListener("click", async () => {
            const key = els.nbStage1DirSelect ? els.nbStage1DirSelect.value : "";
            const item = NB_STAGE1_DIRECTIONS[key];
            if (item) {
              appendDirectionToQuery(item.prompt, false);
            }
            await executeNotebookAlchemyRun();
          });
        }

        if (els.nbAlchemyResultBox) {
          els.nbAlchemyResultBox.addEventListener("change", (e) => {
            const sel = e.target.closest("#nbStage2DirSelect");
            if (!sel) return;
            const key = sel.value;
            state.nbStage2Dir = key;
            const item = NB_STAGE2_DIRECTIONS[key];
            const hintEl = $("nbStage2Hint");
            if (hintEl) {
              hintEl.textContent = item ? `修改重點：${item.hint}` : "";
              hintEl.classList.toggle("hidden", !item);
            }
            if (item) {
              state.nbAlchemyRefine = true;
              if (els.nbAlchemyRefineChk) els.nbAlchemyRefineChk.checked = true;
              appendDirectionToQuery(item.prompt, false);
              showToast(`已帶入階段二修改方向「${item.label}」，可點「立即迭代修改」`);
            } else {
              saveState();
            }
          });

          els.nbAlchemyResultBox.addEventListener("click", async (e) => {
            const fillBtn = e.target.closest('[data-action="nb-stage2-fill"]');
            if (fillBtn) {
              const sel = $("nbStage2DirSelect");
              const item = sel ? NB_STAGE2_DIRECTIONS[sel.value] : null;
              if (!item) {
                showToast("請先從階段二下拉選單挑選一個精修方向");
                if (sel) sel.focus();
                return;
              }
              state.nbAlchemyRefine = true;
              if (els.nbAlchemyRefineChk) els.nbAlchemyRefineChk.checked = true;
              appendDirectionToQuery(item.prompt, false);
              if (els.nbAlchemyQueryInput) {
                els.nbAlchemyQueryInput.scrollIntoView({ behavior: "smooth", block: "center" });
                els.nbAlchemyQueryInput.focus();
              }
              showToast("已帶入指令欄並啟用迭代修改，可補充局部要求後執行");
              return;
            }
            const runBtn = e.target.closest('[data-action="nb-stage2-run"]');
            if (runBtn) {
              const sel = $("nbStage2DirSelect");
              const item = sel ? NB_STAGE2_DIRECTIONS[sel.value] : null;
              if (!item && !(state.nbAlchemyQuery || "").trim()) {
                showToast("請先從階段二下拉選單選擇修改方向，或於指令欄輸入修改內容");
                if (sel) sel.focus();
                return;
              }
              state.nbAlchemyRefine = true;
              if (els.nbAlchemyRefineChk) els.nbAlchemyRefineChk.checked = true;
              if (item) {
                appendDirectionToQuery(item.prompt, false);
              } else {
                saveState();
                updateNotebookAlchemyModeUI();
              }
              await executeNotebookAlchemyRun();
            }
          });
        }

        if (els.nbAlchemyRunBtn) {
          els.nbAlchemyRunBtn.addEventListener("click", executeNotebookAlchemyRun);
        }

        if (els.nbAlchemyCopyPromptBtn) {
          els.nbAlchemyCopyPromptBtn.addEventListener("click", async () => {
            const autoCaptured = autoCaptureUnsavedNbInput();
            const sources = getEnabledNotebookSources();
            if (!sources.length) {
              showToast("請先貼上素材文字或匯入檔案，並勾選至少 1 份素材");
              if (els.nbContentInput) els.nbContentInput.focus();
              return;
            }
            const promptTxt = buildNotebookAlchemyPrompt(sources);
            const attCnt = sources.filter((s) => isAttachmentSource(s)).length;
            const isTextLyrics = state.nbAlchemyOutputFmt === "text";
            const toastMsg = attCnt > 0
              ? (isTextLyrics
                  ? `已複製純文字煉金＋直接產詞 Prompt（${promptTxt.length.toLocaleString()} 字元｜記得夾帶 ${attCnt} 個檔）`
                  : `已複製混合附件煉金 Prompt（${promptTxt.length.toLocaleString()} 字元｜記得夾帶 ${attCnt} 個檔）`)
              : (isTextLyrics
                  ? `已複製純文字煉金＋直接產詞 Prompt（${promptTxt.length.toLocaleString()} 字元｜貼給 ChatGPT／Gemini 直接生成完整歌詞）`
                  : `已複製素材煉金 Prompt（${promptTxt.length.toLocaleString()} 字元）`);
            const copiedOk = await copyText(promptTxt, toastMsg);
            populateNbPromptPreview(promptTxt, !copiedOk);
            renderNbAttachChecklist(sources);
            if (attCnt > 0 && els.nbAlchemyPasteWrap) els.nbAlchemyPasteWrap.classList.remove("hidden");
            if (autoCaptured || attCnt > 0 || !copiedOk || isTextLyrics) {
              setNbAlchemyStatus(
                attCnt > 0
                  ? `${copiedOk ? (isTextLyrics ? "已複製混合附件「直接產詞」Prompt！" : "已複製混合附件煉金 Prompt！") : "剪貼簿受限，已自動展開下方 Prompt 預覽框！"}請連同上方核對清單的 ${attCnt} 個實體檔案貼給 ChatGPT／Gemini 網頁版，完成後可直接閱讀或貼回下方解析。`
                  : (copiedOk
                      ? (isTextLyrics
                          ? `${autoCaptured ? "已自動收編輸入框文字！" : ""}已複製「純文字好讀版＋直接產詞」Prompt，貼給 ChatGPT／Gemini 網頁版即可免 JSON 直接產生完整歌詞（亦可貼回解析並一鍵存 .txt 或帶入現成歌詞配樂）。`
                          : "已自動收編輸入框文字並複製煉金 Prompt。")
                      : "剪貼簿受限，已自動展開下方 Prompt 預覽框供全選或下載 .txt。"),
                true,
                copiedOk ? "ok" : "warn"
              );
            }
          });
        }

        if (els.nbAlchemyTogglePromptBtn && els.nbAlchemyPromptPreviewWrap) {
          els.nbAlchemyTogglePromptBtn.addEventListener("click", () => {
            const willShow = els.nbAlchemyPromptPreviewWrap.classList.contains("hidden");
            if (willShow) {
              autoCaptureUnsavedNbInput();
              const sources = getEnabledNotebookSources();
              if (sources.length) {
                populateNbPromptPreview(buildNotebookAlchemyPrompt(sources), false);
              }
            }
            els.nbAlchemyPromptPreviewWrap.classList.toggle("hidden");
          });
        }

        if (els.nbAlchemySelectAllBtn && els.nbAlchemyPromptPreviewArea) {
          els.nbAlchemySelectAllBtn.addEventListener("click", () => {
            els.nbAlchemyPromptPreviewArea.focus();
            els.nbAlchemyPromptPreviewArea.select();
            els.nbAlchemyPromptPreviewArea.setSelectionRange(0, els.nbAlchemyPromptPreviewArea.value.length);
            showToast("已全選 Prompt 文字，可按 Ctrl+C / 複製");
          });
        }

        if (els.nbAlchemyCopyPreviewBtn && els.nbAlchemyPromptPreviewArea) {
          els.nbAlchemyCopyPreviewBtn.addEventListener("click", async () => {
            const txt = els.nbAlchemyPromptPreviewArea.value;
            if (!txt.trim()) {
              showToast("目前預覽框尚無 Prompt，請先新增素材");
              return;
            }
            await copyText(txt, `已複製煉金 Prompt（${txt.length.toLocaleString()} 字元）`);
          });
        }

        if (els.nbAlchemyDownloadPromptBtn && els.nbAlchemyPromptPreviewArea) {
          els.nbAlchemyDownloadPromptBtn.addEventListener("click", () => {
            let txt = els.nbAlchemyPromptPreviewArea.value.trim();
            if (!txt) {
              autoCaptureUnsavedNbInput();
              const sources = getEnabledNotebookSources();
              if (!sources.length) {
                showToast("請先新增或匯入至少 1 份素材");
                return;
              }
              txt = buildNotebookAlchemyPrompt(sources);
              populateNbPromptPreview(txt, false);
            }
            const blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `lyric-alchemy-prompt-${Date.now()}.txt`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showToast("已下載 AI 煉金 Prompt .txt");
          });
        }

        if (els.nbAlchemyTogglePasteBtn && els.nbAlchemyPasteWrap) {
          els.nbAlchemyTogglePasteBtn.addEventListener("click", () => {
            els.nbAlchemyPasteWrap.classList.toggle("hidden");
          });
        }

        if (els.nbAlchemyApplyPasteBtn && els.nbAlchemyPasteInput) {
          els.nbAlchemyApplyPasteBtn.addEventListener("click", () => {
            try {
              const resObj = parseAlchemyPasteResilient(els.nbAlchemyPasteInput.value);
              const parsed = resObj.data;
              parsed._mode = resObj.format === "text" ? "pasted_text" : "pasted_json";
              parsed._query = (state.nbAlchemyQuery || "").trim();
              parsed._refined = isNotebookAlchemyRefining();
              renderNotebookAlchemyResult(parsed);
              if (els.nbAlchemyPasteWrap) els.nbAlchemyPasteWrap.classList.add("hidden");
              setNbAlchemyStatus(
                `已透過「${resObj.format === "text" ? "純文字條列解析" : "JSON 解析"}」套用網頁版 AI 煉金結果！你可直接點「下載煉金摘要 .txt」、按「帶入主題與情緒轉折」，或點「釘選為新素材卡」省 Tokens。`,
                true,
                "ok"
              );
              showToast(resObj.format === "text" ? "已解析純文字煉金結果並顯示卡片" : "已解析並套用煉金結果");
            } catch (err) {
              setNbAlchemyStatus(`煉金結果解析失敗：${err.message || err}`, true, "err");
              showToast(`解析失敗：${err.message || err}`);
            }
          });
        }

        // Suno v6 指令包事件綁定
        const bindSunoPackField = (el, key, isCheckbox = false, evt = "change") => {
          if (!el) return;
          el.addEventListener(evt, () => {
            state[key] = isCheckbox ? el.checked : el.value;
            saveState();
            updateSunoPackPreview();
          });
        };
        bindSunoPackField(els.sunoPackTargetSelect, "sunoPackTarget");
        bindSunoPackField(els.sunoPackLangSelect, "sunoPackLang");
        bindSunoPackField(els.sunoPackModeSelect, "sunoPackMode");
        bindSunoPackField(els.sunoPackAdaptSelect, "sunoPackAdapt");
        bindSunoPackField(els.sunoPackPovSelect, "sunoPackPov");
        bindSunoPackField(els.sunoPackModelSelect, "sunoPackModel");
        bindSunoPackField(els.sunoPackThemeInput, "sunoPackTheme", false, "input");
        bindSunoPackField(els.sunoPackArcInput, "sunoPackArc", false, "input");
        const arcPresetSel = $("sunoPackArcPresetSelect");
        if (arcPresetSel && els.sunoPackArcInput) {
          arcPresetSel.addEventListener("change", () => {
            const picked = arcPresetSel.value;
            if (!picked) return;
            els.sunoPackArcInput.value = picked;
            state.sunoPackArc = picked;
            saveState();
            if (typeof updateSunoPackPreview === "function") updateSunoPackPreview();
            showToast(`已帶入情緒轉折：${picked}`);
          });
          els.sunoPackArcInput.addEventListener("input", () => {
            syncArcPresetSelect();
          });
        }
        const topCopyBtn = $("sunoPackTopCopyBtn");
        if (topCopyBtn && els.copySunoPackBtn) {
          topCopyBtn.addEventListener("click", () => els.copySunoPackBtn.click());
        }
        const resetRoundBtn = $("resetSunoRoundFieldsBtn");
        if (resetRoundBtn) {
          let resetArmedTimer = null;
          const disarmReset = () => {
            clearTimeout(resetArmedTimer);
            resetArmedTimer = null;
            resetRoundBtn.dataset.armed = "0";
            resetRoundBtn.textContent = "重置本輪主題／轉折";
            resetRoundBtn.classList.remove("danger");
          };
          resetRoundBtn.addEventListener("click", () => {
            const hasAny = Boolean(
              (state.sunoPackTheme || "").trim() ||
              (state.sunoPackArc || "").trim() ||
              (state.sunoPackStyleNote || "").trim() ||
              (state.sunoPackProgression || "").trim()
            );
            if (!hasAny) {
              showToast("本輪主題、情緒轉折與風格微調目前皆為空白");
              return;
            }
            if (resetRoundBtn.dataset.armed !== "1") {
              resetRoundBtn.dataset.armed = "1";
              resetRoundBtn.textContent = "再按一次確認清空";
              resetRoundBtn.classList.add("danger");
              clearTimeout(resetArmedTimer);
              resetArmedTimer = setTimeout(disarmReset, 4000);
              return;
            }
            disarmReset();
            state.sunoPackTheme = "";
            state.sunoPackArc = "";
            state.sunoPackStyleNote = "";
            state.sunoPackProgression = "";
            if (els.sunoPackThemeInput) els.sunoPackThemeInput.value = "";
            if (els.sunoPackArcInput) els.sunoPackArcInput.value = "";
            if (els.sunoPackStyleNoteInput) els.sunoPackStyleNoteInput.value = "";
            if (els.sunoPackProgressionInput) els.sunoPackProgressionInput.value = "";
            syncArcPresetSelect();
            saveState();
            if (typeof updateSunoPackPreview === "function") updateSunoPackPreview();
            showToast("已清空本輪主題、情緒轉折與風格微調");
          });
        }
        bindSunoPackField(els.sunoPackStyleNoteInput, "sunoPackStyleNote", false, "input");
        bindSunoPackField(els.sunoPackProgressionInput, "sunoPackProgression", false, "input");
        bindSunoPackField(els.sunoPackClicheInput, "sunoPackCliche", false, "input");
        bindSunoPackField(els.sunoPackSinglePassAlchemyChk, "sunoPackSinglePassAlchemy", true);
        bindSunoPackField(els.sunoPackIncludeProgChk, "sunoPackIncludeProg", true);
        bindSunoPackField(els.sunoPackVisualChk, "sunoPackVisual", true);

        if (els.fillProgressionBtn) {
          els.fillProgressionBtn.addEventListener("click", () => {
            if (!state.lastResult) {
              showToast("請先分析音檔、匯入 JSON 或點「載入範例結果預覽」");
              return;
            }
            const sent = suggestProgressionSentence(state.lastResult);
            state.sunoPackProgression = sent;
            state.sunoPackIncludeProg = true;
            if (els.sunoPackProgressionInput) els.sunoPackProgressionInput.value = sent;
            if (els.sunoPackIncludeProgChk) els.sunoPackIncludeProgChk.checked = true;
            saveState();
            updateSunoPackPreview();
            showToast("已依 JSON 段落能量帶入動態走向句");
          });
        }

        if (els.resetClicheBtn) {
          els.resetClicheBtn.addEventListener("click", () => {
            const lang = resolveSunoPackLanguage(state.lastResult);
            const preset = SUNO_CLICHE_DEFAULTS[lang.code] || SUNO_CLICHE_DEFAULTS["zh-TW"];
            state.sunoPackCliche = preset;
            if (els.sunoPackClicheInput) els.sunoPackClicheInput.value = preset;
            saveState();
            updateSunoPackPreview();
            showToast(`已帶入「${lang.label}」預設禁用套詞表`);
          });
        }
        bindSunoPackField(els.sunoPackMvChk, "sunoPackMv", true);
        bindSunoPackField(els.sunoPackCompactChk, "sunoPackCompact", true);

        // 現成歌詞配樂模式（v27）事件綁定
        if (els.lyricModeBtns) {
          els.lyricModeBtns.forEach((btn) => {
            btn.addEventListener("click", () => {
              const m = btn.getAttribute("data-lyric-mode");
              if (!["ai_write", "user_locked", "user_polish"].includes(m)) return;
              state.sunoPackLyricMode = m;
              saveState();
              syncLyricModeUI();
              updateSunoPackPreview();
              const msg = m === "user_locked"
                ? "已切換：鎖定現成歌詞模式（100% 逐字不改）"
                : m === "user_polish"
                ? "已切換：將現成歌詞輕修後使更合拍（保留 85%+ 原詞）"
                : "已切換：AI 原創寫詞模式";
              showToast(msg);
            });
          });
        }

        const bindUserLyricField = (el, key, isCheckbox = false, evt = "change") => {
          if (!el) return;
          el.addEventListener(evt, () => {
            state[key] = isCheckbox ? el.checked : el.value;
            saveState();
            updateUserLyricsStatsUI();
            updateSunoPackPreview();
          });
        };
        bindUserLyricField(els.userLyricsTitleInput, "userLyricsTitle", false, "input");
        bindUserLyricField(els.userLyricsVocalSelect, "userLyricsVocal", false, "change");
        bindUserLyricField(els.userLyricsInput, "userLyricsText", false, "input");

        const sunoQuickTagBar = $("sunoQuickTagBar");
        if (sunoQuickTagBar && els.userLyricsInput) {
          sunoQuickTagBar.addEventListener("click", (e) => {
            const tagBtn = e.target.closest("[data-insert-tag]");
            if (!tagBtn) return;
            const tag = tagBtn.getAttribute("data-insert-tag") || "";
            if (!tag) return;
            const ta = els.userLyricsInput;
            const start = Number.isInteger(ta.selectionStart) ? ta.selectionStart : ta.value.length;
            const end = Number.isInteger(ta.selectionEnd) ? ta.selectionEnd : ta.value.length;
            const before = ta.value.slice(0, start);
            const after = ta.value.slice(end);
            const prefix = before.length === 0 ? "" : (before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n");
            const suffix = after.length === 0 ? "\n" : (after.startsWith("\n") ? "" : "\n");
            const insertStr = prefix + tag + suffix;
            ta.value = before + insertStr + after;
            const nextPos = before.length + insertStr.length;
            ta.focus();
            ta.setSelectionRange(nextPos, nextPos);
            state.userLyricsText = ta.value;
            saveState();
            if (typeof updateUserLyricsStats === "function") updateUserLyricsStats();
            if (typeof updateSunoPackPreview === "function") updateSunoPackPreview();
            showToast(`已插入 ${tag}`);
          });
        }

        const applySunoSkeletonBtn = null; // v52-r26: 已移入 #sunoSkeletonSelect 群組 1 最上方
        if (applySunoSkeletonBtn && els.userLyricsInput) {
          applySunoSkeletonBtn.addEventListener("click", () => {
            const ta = els.userLyricsInput;
            if (ta.value.trim() && !confirm("目前歌詞框已有內容，要用「標準 Suno 段落音樂架構」覆蓋嗎？（按取消可保留原內容）")) {
              return;
            }
            const skeleton = [
              "[Intro | soft ambient opening]",
              "",
              "[Verse 1 | intimate close-mic vocal, sparse chords]",
              "（第 1 段主歌：交代時間、場景與物件）",
              "",
              "[Pre-Chorus | rising tension, gentle build]",
              "（導歌：蓄力鋪陳情緒）",
              "",
              "[Chorus | full band lift, wide harmonies]",
              "（副歌：核心 Hook 記憶句）",
              "",
              "[Verse 2 | tighter groove, arrangement builds]",
              "（第 2 段主歌：推動劇情或空間進展）",
              "",
              "[Bridge | drums drop out, sparse contrast]",
              "（橋段：轉折與視角翻轉）",
              "",
              "[Final Chorus | emotional peak, wide harmonies]",
              "（最終副歌：最高張力收束）",
              "",
              "[Outro | fade out]",
              "[End]"
            ].join("\n");
            ta.value = skeleton;
            state.userLyricsText = skeleton;
            saveState();
            if (typeof updateUserLyricsStats === "function") updateUserLyricsStats();
            if (typeof updateSunoPackPreview === "function") updateSunoPackPreview();
            ta.focus();
            showToast("已套用標準 Suno 段落音樂架構");
          });
        }

        const extendTo35Btn = $("extendTo35Btn");
        if (extendTo35Btn && els.userLyricsInput) {
          extendTo35Btn.addEventListener("click", () => {
            const ta = els.userLyricsInput;
            const raw = ta.value.trim();
            if (!raw) {
              showToast("請先在歌詞框貼上你的短歌詞，再點「將樂曲加長到3.5分」");
              ta.focus();
              return;
            }
            const cleanBody = raw.replace(/\[End\]\s*$/i, "").trim();
            const hasIntro = /\[Intro/i.test(cleanBody);
            const hasSolo = /\[Instrumental Solo|\[Interlude/i.test(cleanBody);
            const hasOutro = /\[Outro/i.test(cleanBody);
            const blocks = [];
            if (!hasIntro) blocks.push("[Intro | warm piano arpeggios, soft room ambience]");
            blocks.push(cleanBody);
            if (!hasSolo) blocks.push("[Instrumental Solo | expressive cello or guitar lead]\n\n[Bridge | drums drop out, quiet reflection]");
            if (!hasOutro) blocks.push("[Final Chorus | wide harmonies, emotional peak]\n（可於此重複貼上原詞核心 Hook 句）\n\n[Outro | solo piano fading out]");
            blocks.push("[End]");
            ta.value = blocks.join("\n\n");
            state.userLyricsText = ta.value;
            saveState();
            if (typeof updateUserLyricsStats === "function") updateUserLyricsStats();
            if (typeof updateSunoPackPreview === "function") updateSunoPackPreview();
            const tipEl = $("shortLyricsTip");
            if (tipEl) {
              tipEl.textContent = "已保留原詞並補入器樂與結尾段落。若希望穩定達到 ~3.5 分鐘，建議搭配上方「Part 1 (無 End)」與「Part 2 Extend」分兩段進 Suno，並在 Styles 加上 spacious arrangement, long sustained vowels。";
              tipEl.classList.remove("hidden");
            }
            showToast("已補入器樂段與結尾標籤（原詞未改動）");
          });
        }

        const applyPart1Btn = $("applyPart1Btn");
        if (applyPart1Btn && els.userLyricsInput) {
          applyPart1Btn.addEventListener("click", () => {
            const ta = els.userLyricsInput;
            const raw = ta.value.trim().replace(/\[End\]\s*$/i, "").trim();
            if (!raw) {
              ta.value = [
                "[Intro | soft felt piano, warm room ambience]",
                "",
                "[Verse 1 | intimate vocal, sparse chords]",
                "（貼上短歌詞前半）",
                "",
                "[Chorus | full band lift, open sustained vowels]",
                "（貼上短歌詞核心 Hook）"
              ].join("\n");
            } else {
              const hasIntro = /\[Intro/i.test(raw);
              ta.value = (hasIntro ? "" : "[Intro | soft felt piano, warm room ambience]\n\n") + raw;
            }
            state.userLyricsText = ta.value;
            saveState();
            if (typeof updateUserLyricsStats === "function") updateUserLyricsStats();
            if (typeof updateSunoPackPreview === "function") updateSunoPackPreview();
            const tipEl = $("shortLyricsTip");
            if (tipEl) {
              tipEl.textContent = "目前為 Part 1（目標約 1:45–2:00，尾端刻意不放 [End]）。生成並挑出最穩版本後，再點「Part 2 Extend」接續到 ~3:30。";
              tipEl.classList.remove("hidden");
            }
            showToast("已切換為 Part 1（尾端不放 [End]）");
          });
        }

        const applyPart2Btn = $("applyPart2Btn");
        if (applyPart2Btn && els.userLyricsInput) {
          applyPart2Btn.addEventListener("click", () => {
            const ta = els.userLyricsInput;
            if (ta.value.trim() && !confirm("要用「Part 2 Extend 接續範本」覆蓋目前歌詞框嗎？（按取消可先複製 Part 1）")) {
              return;
            }
            ta.value = [
              "[Instrumental Solo | expressive cello or guitar lead]",
              "",
              "[Bridge | drums drop out, quiet reflection]",
              "（留白或短句轉折）",
              "",
              "[Final Chorus | wide harmonies, emotional peak]",
              "（重複核心 Hook 句，推升尾音）",
              "",
              "[Outro | solo piano fading out]",
              "[End]"
            ].join("\n");
            state.userLyricsText = ta.value;
            saveState();
            if (typeof updateUserLyricsStats === "function") updateUserLyricsStats();
            if (typeof updateSunoPackPreview === "function") updateSunoPackPreview();
            const tipEl = $("shortLyricsTip");
            if (tipEl) {
              tipEl.textContent = "目前為 Part 2 Extend 接續段（建議從 Part 1 尾段附近開始 Extend，目標總長約 3:30–3:45，結尾已附 [End]）。";
              tipEl.classList.remove("hidden");
            }
            showToast("已套用 Part 2 Extend 範本（含 [End]）");
          });
        }

        const openSunoTagHelpBtn = $("openSunoTagHelpBtn");
        if (openSunoTagHelpBtn) {
          openSunoTagHelpBtn.addEventListener("click", () => {
            if (els.openManualBtn) els.openManualBtn.click();
            const sunoTabBtn = document.querySelector('[data-manual-tab="suno"]');
            if (sunoTabBtn) sunoTabBtn.click();
          });
        }

        if (els.clearUserLyricsBtn) {
          els.clearUserLyricsBtn.addEventListener("click", () => {
            state.userLyricsText = "";
            if (els.userLyricsInput) els.userLyricsInput.value = "";
            saveState();
            updateUserLyricsStatsUI();
            renderLocalAutoTagPreview(null);
            updateSunoPackPreview();
            showToast("已清空現成歌詞");
          });
        }

        if (els.userLyricsFileInput) {
          els.userLyricsFileInput.addEventListener("change", async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              const ext = (f.name.split(".").pop() || "").toLowerCase();
              let text = "";
              if (ext === "docx") {
                text = await extractDocxTextNative(f);
              } else {
                text = (await readSmallTextFileWithBig5Fallback(f)).text;
              }
              if (!text) throw new Error("檔案內沒有文字內容");
              state.userLyricsText = text;
              if (els.userLyricsInput) els.userLyricsInput.value = state.userLyricsText;
              if (!state.userLyricsTitle) {
                const autoT = f.name.replace(/\.[^.]+$/, "").slice(0, 50);
                state.userLyricsTitle = autoT;
                if (els.userLyricsTitleInput) els.userLyricsTitleInput.value = autoT;
              }
              saveState();
              updateUserLyricsStatsUI();
              updateSunoPackPreview();
              showToast(`已匯入歌詞檔「${f.name}」（${state.userLyricsText.length.toLocaleString()} 字元）`);
            } catch (err) {
              showToast(`匯入歌詞檔失敗：${err?.message || err}`);
            } finally {
              e.target.value = "";
            }
          });
        }

        const ensureLocalAutoTagReady = () => {
          if (!state.lastResult) {
            showToast("請先分析音檔、匯入 JSON 或點「載入範例結果預覽」");
            return null;
          }
          if (!(state.userLyricsText || "").trim()) {
            showToast("請先在上方貼上或匯入你的現成歌詞");
            if (els.userLyricsInput) els.userLyricsInput.focus();
            return null;
          }
          const res = buildLocalAutoTaggedSunoResult(state.lastResult);
          renderLocalAutoTagPreview(res);
          return res;
        };

        const handleCopySunoPack = async () => {
          if (state.sunoPackLyricMode !== "ai_write" && !(state.userLyricsText || "").trim()) {
            showToast("請先貼上或匯入你的現成歌詞，再複製指令包");
            if (els.userLyricsInput) els.userLyricsInput.focus();
            return;
          }
          let autoCap = false;
          if (state.sunoPackLyricMode === "ai_write" && typeof autoCaptureUnsavedNbInput === "function") {
            autoCap = autoCaptureUnsavedNbInput();
          }
          const txt = ensureSunoPackText();
          if (!txt) return;
          const activeNb = state.sunoPackLyricMode === "ai_write" ? getEnabledNotebookSources() : [];
          const attCnt = activeNb.filter((s) => isAttachmentSource(s)).length;
          const spTag = activeNb.length > 0 && state.sunoPackSinglePassAlchemy ? "（含單輪煉金）" : "";
          const capTag = autoCap ? "已收編素材並" : "已";
          const attTag = attCnt > 0 ? `｜記得把 ${attCnt} 個附件拖進對話框` : "";
          const copiedOk = await copyText(txt, `${capTag}複製 Suno v6 指令包${spTag}（${txt.length.toLocaleString()} 字元${attTag}）`);
          if (!copiedOk && els.sunoPackPreviewWrap) {
            els.sunoPackPreviewWrap.classList.remove("hidden");
            if (els.toggleSunoPackPreviewBtn) els.toggleSunoPackPreviewBtn.textContent = "收合指令內容";
          }
        };
        if (els.copySunoPackBtn) els.copySunoPackBtn.addEventListener("click", handleCopySunoPack);
        if (els.quickCopySunoPackBtn) els.quickCopySunoPackBtn.addEventListener("click", handleCopySunoPack);

        if (els.toggleSunoPackPreviewBtn && els.sunoPackPreviewWrap) {
          els.toggleSunoPackPreviewBtn.addEventListener("click", () => {
            const willOpen = els.sunoPackPreviewWrap.classList.contains("hidden");
            if (willOpen) {
              if (state.sunoPackLyricMode === "ai_write" && typeof autoCaptureUnsavedNbInput === "function") {
                autoCaptureUnsavedNbInput();
              }
              ensureSunoPackText();
            }
            els.sunoPackPreviewWrap.classList.toggle("hidden", !willOpen);
            els.toggleSunoPackPreviewBtn.textContent = willOpen ? "收合指令內容" : "預覽／收合指令內容";
          });
        }

        if (els.downloadSunoPackBtn) {
          els.downloadSunoPackBtn.addEventListener("click", () => {
            if (state.sunoPackLyricMode === "ai_write" && typeof autoCaptureUnsavedNbInput === "function") {
              autoCaptureUnsavedNbInput();
            }
            const txt = ensureSunoPackText();
            if (!txt) return;
            const blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `suno-v6-prompt-pack-${Date.now()}.txt`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showToast("已下載 Suno v6 指令包 .txt");
          });
        }

        els.loadDemoBtn.addEventListener("click", () => {
          const selEl = $("demoStyleSelect");
          const choice = selEl ? selEl.value : "random";
          const picked = pickDemoResult(choice);
          if (!picked) return;
          state.file = null;
          clearLocalAudioAndDspResidual();
          state.localMeta = null;
          state.fileFingerprint = "";
          state.sunoEvalReport = null;
          state.sunoEvalHistory = [];
          state.fidelityDirectResult = null;
          hideError();
          renderResults(picked.item);
          if (typeof expandResultsSection === "function") expandResultsSection(true);
          const tag = picked.item?.demo_meta?.style_tag || picked.item?.track_overview?.genre_primary || "";
          const modeLabel = choice === "random" ? "隨機" : "指定";
          showToast(`已${modeLabel}載入範例（第 ${picked.index + 1}/${picked.total} 首：${tag}；現成歌詞已保留）`);
        });

        els.copyAllJsonBtn.addEventListener("click", () => {
          if (state.lastResult) copyText(JSON.stringify(state.lastResult, null, 2), "已複製完整 JSON");
        });

        els.downloadJsonBtn.addEventListener("click", () => {
          if (!state.lastResult) return;
          const blob = new Blob([JSON.stringify(state.lastResult, null, 2)], { type: "application/json;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `song-analysis-${Date.now()}.json`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        });

        if (els.resultsSection) {
          els.resultsSection.addEventListener("click", (e) => {
            const goBtn = e.target.closest("[data-goto-tab]");
            if (!goBtn) return;
            const targetTab = goBtn.getAttribute("data-goto-tab");
            const tabBtn = els.tabButtons.find((b) => b.dataset.tab === targetTab);
            if (tabBtn) {
              tabBtn.click();
              els.resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
            }
          });
        }

        els.tabButtons.forEach((btn) => {
          btn.addEventListener("click", () => {
            const target = btn.dataset.tab;
            els.tabButtons.forEach((b) => b.classList.toggle("active", b === btn));
            document.querySelectorAll(".tab-pane").forEach((pane) => {
              pane.classList.toggle("active", pane.id === `tab-${target}`);
            });
          });
        });

        if (els.offLangSelect) els.offLangSelect.addEventListener("change", () => { state.offLang = els.offLangSelect.value; saveState(); });
        if (els.offVocalSelect) els.offVocalSelect.addEventListener("change", () => { state.offVocal = els.offVocalSelect.value; saveState(); });
        if (els.offGenreSelect) els.offGenreSelect.addEventListener("change", () => { state.offGenre = els.offGenreSelect.value; saveState(); });
        if (els.recomputeOfflineBtn) {
          els.recomputeOfflineBtn.addEventListener("click", () => {
            if (!state.localMeta) {
              showToast("請先上傳音檔以執行本機 DSP 分析");
              return;
            }
            closeOfflineModal(false);
            renderResults(buildOfflineSkeletonResult());
            generateExportedPrompt();
            showToast("已依偏好與 DSP 快取秒速更新結果");
          });
        }

        const buildReelCandidates = (res) => {
          const secs = Array.isArray(res?.sections) ? res.sections : [];
          const bpm = Math.max(30, Number(res?.track_overview?.estimated_bpm || state.localMeta?.estBpm || 72) || 72);
          const barSec = Number(((60 / bpm) * beatsPerBar(res.track_overview?.time_signature)).toFixed(2));
          const maxEnd = Number(res?.track_overview?.duration_sec) || Math.max(0,...secs.map(s=>Number(s.end_sec)||0));
          const candidates = secs
            .map((s,index)=>({...s,index})).filter((s) => Number(s.start_sec)<maxEnd && ((Number(s.energy_level) || 0) >= 7 || /Chorus/i.test(String(s.label || ""))))
            .map((s, idx) => {
              const sStart = Math.max(0, Number(s.start_sec) || 0);
              const sEnd = Math.max(sStart + 1, Number(s.end_sec) || sStart + 15);
              let clipStart = Math.max(0, Math.round(sStart - 3));
              const rawEnd = Math.min(maxEnd || (sStart + 28), Math.max(clipStart + 18, sStart + 24));
              const clipEnd = Math.min(maxEnd,Math.round(rawEnd)); clipStart=Math.max(0,Math.min(clipStart,clipEnd-15));
              const clipDur = Math.max(1, clipEnd - clipStart);
              const estBars = Math.max(1, Number((clipDur / Math.max(0.5, barSec)).toFixed(1)));
              const subStepSec = Math.max(2.5, Number((barSec * 1.5).toFixed(1)));
              return {
                index:s.index,
                rank: idx + 1,
                label: s.label || "Chorus",
                energy: Number(s.energy_level) || 8,
                origRange: `${fmtMMSS(sStart)}–${fmtMMSS(sEnd)}`,
                clipStart,
                clipEnd,
                clipDur,
                windowText: `${fmtMMSS(clipStart)}–${fmtMMSS(clipEnd)}`,
                estBars,
                subStepSec
              };
            });
          return { bpm, barSec, candidates };
        };

        if (els.downloadCsvBtn) {
          els.downloadCsvBtn.addEventListener("click", () => {
            const secs = state.lastResult?.sections || [];
            if (!secs.length) { showToast("目前沒有段落時間軸可匯出"); return; }
            const { barSec, candidates } = buildReelCandidates(state.lastResult);
            const candByOrder = new Map(candidates.map((c) => [c.index, c]));
            const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
            const header = [
              "Order", "Label", "Start_MMSS", "End_MMSS", "Start_Sec", "End_Sec",
              "Energy_1_10", "Vocal_Presence", "Dynamic_Role", "Arrangement_Shift", "Transition_SFX",
              "Reel_Candidate", "Suggested_Clip_Window", "Est_Clip_Sec", "Sub_Cut_Hint"
            ];
            const resTempo=Number(state.lastResult.track_overview?.estimated_bpm)>0;
            const rows = secs.map((s,index) => {
              const hit = candByOrder.get(index);
              const reelFlag = hit ? "YES" : "";
              const clipWin = hit ? hit.windowText : "";
              const clipDur = hit ? hit.clipDur : "";
              const subHint = hit && resTempo ? `${hit.estBars} bars (~${hit.subStepSec}s/cut, bar=${barSec}s)` : "";
              return [
                s.order, s.label, s.start_mmss, s.end_mmss, s.start_sec, s.end_sec,
                s.energy_level, s.vocal_presence, s.dynamic_role, s.arrangement_shift, s.transition_sfx,
                reelFlag, clipWin, clipDur, subHint
              ].map(esc).join(",");
            });
            const csv = "\uFEFF" + [header.join(","), ...rows].join("\n");
            const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `song-timeline-${Date.now()}.csv`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showToast("已匯出時間軸 CSV（含 9:16 短影音欄）");
          });
        }
        if (els.audioPreviewPlayer) {
          els.audioPreviewPlayer.addEventListener("timeupdate", () => {
            const cur = els.audioPreviewPlayer.currentTime || 0;
            const dur = state.localMeta?.durationSec || els.audioPreviewPlayer.duration || 1;
            const barEls = els.localEnergyBars.querySelectorAll(".energy-bar");
            const progressRatio = clamp(cur / Math.max(1, dur), 0, 1);
            const playedIdx = Math.floor(progressRatio * barEls.length);
            barEls.forEach((b, i) => b.classList.toggle("played", i <= playedIdx));

            let activeLabel = "";
            document.querySelectorAll("tr.sec-row").forEach((tr) => {
              const st = Number(tr.getAttribute("data-start")) || 0;
              const ed = Number(tr.getAttribute("data-end")) || 0;
              const hit = cur >= st && cur < Math.max(st + 0.5, ed);
              tr.classList.toggle("row-playing", hit);
              if (hit) activeLabel = `${fmtMMSS(st)}–${fmtMMSS(ed)} ${tr.getAttribute("data-label") || ""}`;
            });
            els.nowPlayingSection.textContent = activeLabel ? `目前段落：${activeLabel}` : `播放時間：${fmtMMSS(cur)}`;
          });
        }

        document.addEventListener("click", (e) => {
          const nbOcrBtn = e.target.closest('[data-action="nb-ocr-pdf"]');
          if (nbOcrBtn) {
            const pdfFile = state.nbLastFailedPdfFile;
            if (!pdfFile) return;
            nbOcrBtn.disabled = true;
            extractPdfViaGeminiApi(pdfFile).then((txt) => {
              const baseTitle = pdfFile.name.replace(/\.[^.]+$/, "").slice(0, 60) || "PDF 辨識素材";
              state.nbSources.push({
                id: `nb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                title: `${baseTitle}（OCR）`,
                role: els.nbRoleSelect ? els.nbRoleSelect.value : "story",
                content: txt.slice(0, 40000),
                enabled: true,
                origin: "PDF-OCR",
                createdAt: Date.now()
              });
              state.nbLastFailedPdfFile = null;
              saveNotebookSources();
              renderNotebookSources();
              updateSunoPackPreview();
              setNbFileStatus("", false);
              showToast("已完成 Gemini PDF OCR 並加入素材本");
            }).catch((err) => {
              setNbFileStatus(`Gemini PDF 辨識失敗：${err.message || err}`, true);
              showToast("Gemini PDF 辨識失敗");
            });
            return;
          }

          const nbApplyBtn = e.target.closest('[data-action="nb-apply-alchemy-fields"]');
          if (nbApplyBtn) {
            const res = state.nbLastAlchemy;
            if (!res) return;
            if (res.theme_suggestion) {
              state.sunoPackTheme = String(res.theme_suggestion);
              if (els.sunoPackThemeInput) els.sunoPackThemeInput.value = state.sunoPackTheme;
            }
            if (res.emotion_arc_suggestion) {
              state.sunoPackArc = String(res.emotion_arc_suggestion);
              if (els.sunoPackArcInput) els.sunoPackArcInput.value = state.sunoPackArc;
            }
            saveState();
            updateSunoPackPreview();
            showToast("已將煉金主題與情緒轉折帶入指令包欄位");
            return;
          }

          const nbPinBtn = e.target.closest('[data-action="nb-pin-alchemy"]');
          if (nbPinBtn) {
            const res = state.nbLastAlchemy;
            if (!res) return;
            const md = formatAlchemyAsMarkdown(res);
            state.nbSources.push({
              id: `nb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              title: `煉金精華（${(res.theme_suggestion || "畫面＋Hook").slice(0, 16)}）`,
              role: "hook",
              content: md,
              enabled: true,
              origin: "煉金釘選",
              createdAt: Date.now()
            });
            saveNotebookSources();
            renderNotebookSources();
            updateSunoPackPreview();
            showToast("已釘選為新素材卡（可取消勾選冗長原文以省 Tokens）");
            return;
          }

          const nbClearResBtn = e.target.closest('[data-action="nb-clear-alchemy-result"]');
          if (nbClearResBtn) {
            renderNotebookAlchemyResult(null);
            setNbAlchemyStatus("", false);
            showToast("已清空目前煉金結果，下次將從素材重新煉金");
            return;
          }

          const nbCopyAlcBtn = e.target.closest('[data-action="nb-copy-alchemy"]');
          if (nbCopyAlcBtn) {
            const res = state.nbLastAlchemy;
            if (!res) return;
            copyText(formatAlchemyAsMarkdown(res), "已複製素材煉金摘要（純文字）");
            return;
          }

          const nbCopyAlcLyricsBtn = e.target.closest('[data-action="nb-copy-alchemy-lyrics"]');
          if (nbCopyAlcLyricsBtn) {
            const res = state.nbLastAlchemy;
            if (!res || !res.generated_lyrics) return;
            copyText(res.generated_lyrics, "已複製完整歌詞");
            return;
          }

          const nbSendAlcLyricsBtn = e.target.closest('[data-action="nb-send-alchemy-lyrics"]');
          if (nbSendAlcLyricsBtn) {
            const res = state.nbLastAlchemy;
            if (!res || !res.generated_lyrics) return;
            state.userLyricsText = res.generated_lyrics;
            if (els.userLyricsInput) els.userLyricsInput.value = state.userLyricsText;
            if (res.song_title) {
              state.userLyricsTitle = res.song_title;
              if (els.userLyricsTitleInput) els.userLyricsTitleInput.value = state.userLyricsTitle;
            }
            state.sunoPackLyricMode = "user_locked";
            saveState();
            syncLyricModeUI();
            updateSunoPackButtonLabel();
            updateSunoPackPreview();
            if (els.userLyricsPanel) els.userLyricsPanel.scrollIntoView({ behavior: "smooth", block: "start" });
            showToast("已將完整歌詞帶入「2. 鎖定現成歌詞配樂區」，可直接套用快捷標籤或打包 Suno");
            return;
          }

          const nbDlAlcBtn = e.target.closest('[data-action="nb-download-alchemy-txt"]');
          if (nbDlAlcBtn) {
            const res = state.nbLastAlchemy;
            if (!res) return;
            const songHint = state.lastResult?.suno_export?.title_zh || state.lastResult?.suno_export?.title_for_suno || "";
            const headerLines = [
              "=== AI 歌曲作詞素材煉金摘要 ===",
              songHint ? `參考曲目：${songHint}` : "",
              `匯出時間：${new Date().toLocaleString()}`,
              "================================",
              ""
            ].filter((x, idx, arr) => x !== "" || idx === arr.length - 1).join("\n");
            const txtBody = headerLines + formatAlchemyAsMarkdown(res) + "\n";
            const blob = new Blob([txtBody], { type: "text/plain;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `lyric-alchemy-summary-${Date.now()}.txt`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showToast("已下載煉金摘要純文字檔 .txt");
            return;
          }

          const fidSegBtn = e.target.closest("[data-fidelity-target]");
          if (fidSegBtn) {
            const tgt = fidSegBtn.getAttribute("data-fidelity-target");
            if (["both", "chatgpt", "gemini"].includes(tgt)) {
              state.fidelityPromptTarget = tgt;
              saveState();
              document.querySelectorAll("[data-fidelity-target]").forEach((b) => {
                b.classList.toggle("active", b.getAttribute("data-fidelity-target") === tgt);
              });
              if (state.lastResult) {
                const txt = buildMaxFidelityRecreationPrompt(state.lastResult, tgt);
                const outEl = $("fidelityPromptOut");
                const lenEl = $("fidelityPromptLen");
                if (outEl) outEl.textContent = txt;
                if (lenEl) lenEl.textContent = `${txt.length.toLocaleString()} 字元`;
                refreshBenchPatchPreview();
              }
              const lbl = tgt === "chatgpt" ? "ChatGPT 精準校驗版" : tgt === "gemini" ? "Gemini 情感氣口版" : "雙平台通用版";
              showToast(`已切換高還原 Prompt：${lbl}`);
            }
            return;
          }

          const jumpUlBtn = e.target.closest('[data-action="jump-user-lyrics"]');
          if (jumpUlBtn) {
            if (state.sunoPackLyricMode === "ai_write") {
              state.sunoPackLyricMode = "user_locked";
              saveState();
              syncLyricModeUI();
              updateSunoPackPreview();
            }
            if (els.userLyricsPanel) {
              els.userLyricsPanel.scrollIntoView({ behavior: "smooth", block: "center" });
            }
            if (els.userLyricsInput) {
              setTimeout(() => els.userLyricsInput.focus(), 250);
            }
            showToast("已前往「現成歌詞配樂區」，貼上歌詞後下方還原 Prompt 會即時同步");
            return;
          }

          const fidCopyBtn = e.target.closest('[data-action="copy-fidelity-prompt"]');
          if (fidCopyBtn) {
            if (!state.lastResult) {
              showToast("請先分析音檔、匯入 JSON 或載入範例預覽");
              return;
            }
            const ulCheck = getFidelityUserLyricsContext();
            const txt = buildMaxFidelityRecreationPrompt(state.lastResult, state.fidelityPromptTarget);
            const copyMsg = ulCheck.checked && !ulCheck.hasLyrics
              ? `已複製（提醒：配樂區目前無歌詞，仍為原曲音樂架構版 · ${txt.length.toLocaleString()} 字元）`
              : ulCheck.active
              ? `已複製高還原 Prompt＋現成歌詞（${ulCheck.isPolish ? "輕修對拍" : "逐字鎖定"} · ${txt.length.toLocaleString()} 字元）`
              : `已複製高還原 Prompt（${txt.length.toLocaleString()} 字元）`;
            copyText(txt, copyMsg);
            const origLabel = fidCopyBtn.getAttribute("data-orig-label") || fidCopyBtn.textContent;
            fidCopyBtn.setAttribute("data-orig-label", origLabel);
            fidCopyBtn.textContent = "✓ 已複製";
            fidCopyBtn.classList.add("copied");
            clearTimeout(fidCopyBtn._flashTimer);
            fidCopyBtn._flashTimer = setTimeout(() => {
              fidCopyBtn.textContent = origLabel;
              fidCopyBtn.classList.remove("copied");
            }, 1300);
            return;
          }

          if (e.target.closest('[data-action="run-fidelity-direct"]')) {
            runDirectFidelityGeneration();
            return;
          }

          if (e.target.closest('[data-action="clear-fidelity-direct"]')) {
            state.fidelityDirectResult = null;
            const outWrap = $("fidelityDirectOutWrap");
            const stEl = $("fidelityDirectStatus");
            if (outWrap) outWrap.innerHTML = "";
            if (stEl) { stEl.classList.add("hidden"); stEl.textContent = ""; }
            showToast("已清除本頁直出還原包");
            return;
          }

          const useR1Btn = e.target.closest("[data-use-r1-track]");
          if (useR1Btn && state.fidelityDirectResult) {
            const trk = useR1Btn.getAttribute("data-use-r1-track");
            const styleStr = trk === "A" ? state.fidelityDirectResult.track_a_styles
              : trk === "B" ? state.fidelityDirectResult.track_b_styles
              : state.fidelityDirectResult.track_c_styles;
            if (styleStr) {
              state.sunoEvalRound1Styles = styleStr;
              const r1Input = $("benchR1StylesInput");
              if (r1Input) r1Input.value = styleStr;
              refreshBenchPatchPreview();
              const benchEl = $("benchLabWrap");
              if (benchEl) benchEl.scrollIntoView({ behavior: "smooth", block: "center" });
              showToast(`已將 Track ${trk} Styles 帶入 8 維度回測實驗室（第一輪基準）`);
            }
            return;
          }

          const fidDlBtn = e.target.closest('[data-action="download-fidelity-prompt"]');
          if (fidDlBtn) {
            if (!state.lastResult) {
              showToast("請先分析音檔、匯入 JSON 或載入範例預覽");
              return;
            }
            const txt = buildMaxFidelityRecreationPrompt(state.lastResult, state.fidelityPromptTarget);
            const blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `suno-max-fidelity-${state.fidelityPromptTarget}-${Date.now()}.txt`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showToast("已下載高還原 Prompt .txt");
            return;
          }

          const benchIssueBtn = e.target.closest("[data-bench-issue]");
          if (benchIssueBtn) {
            const id = benchIssueBtn.getAttribute("data-bench-issue");
            const arr = Array.isArray(state.sunoEvalQuickIssues) ? state.sunoEvalQuickIssues : [];
            const idx = arr.indexOf(id);
            if (idx >= 0) arr.splice(idx, 1);
            else arr.push(id);
            state.sunoEvalQuickIssues = arr;
            const item = BENCH_QUICK_ISSUES.find((x) => x.id === id);
            const nowAct = arr.includes(id);
            benchIssueBtn.classList.toggle("active", nowAct);
            if (item) benchIssueBtn.textContent = `${nowAct ? "✓ " : ""}${item.label}`;
            refreshBenchPatchPreview();
            return;
          }

          const copyPatchBtn = e.target.closest('[data-action="copy-bench-patch"]');
          if (copyPatchBtn) {
            if (!state.sunoEvalReport) {
              showToast("請先上傳 Suno 生成音檔完成回測比對");
              return;
            }
            const txt = buildRound2DiffPatchPrompt(state.sunoEvalReport, state.lastResult, state.fidelityPromptTarget);
            copyText(txt, `已複製二輪偏差修補 Prompt（${txt.length.toLocaleString()} 字元）`);
            const origLabel = copyPatchBtn.getAttribute("data-orig-label") || copyPatchBtn.textContent;
            copyPatchBtn.setAttribute("data-orig-label", origLabel);
            copyPatchBtn.textContent = "✓ 已複製 Patch";
            copyPatchBtn.classList.add("copied");
            clearTimeout(copyPatchBtn._flashTimer);
            copyPatchBtn._flashTimer = setTimeout(() => {
              copyPatchBtn.textContent = origLabel;
              copyPatchBtn.classList.remove("copied");
            }, 1300);
            return;
          }

          const dlPatchBtn = e.target.closest('[data-action="download-bench-patch"]');
          if (dlPatchBtn) {
            if (!state.sunoEvalReport) {
              showToast("請先上傳 Suno 生成音檔完成回測比對");
              return;
            }
            const txt = buildRound2DiffPatchPrompt(state.sunoEvalReport, state.lastResult, state.fidelityPromptTarget);
            const blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `suno-round2-diff-patch-${Date.now()}.txt`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showToast("已下載二輪偏差修補 Prompt .txt");
            return;
          }

          const togglePatchBtn = e.target.closest('[data-action="toggle-bench-patch-preview"]');
          if (togglePatchBtn) {
            const pre = $("benchPatchPreview");
            if (pre) {
              refreshBenchPatchPreview();
              pre.classList.toggle("hidden");
            }
            return;
          }

          const clearBenchBtn = e.target.closest('[data-action="clear-bench-eval"]');
          if (clearBenchBtn) {
            if (state.sunoEvalUrl) {
              try { URL.revokeObjectURL(state.sunoEvalUrl); } catch {}
            }
            state.sunoEvalFile = null;
            state.sunoEvalMeta = null;
            state.sunoEvalUrl = "";
            state.sunoEvalReport = null;
            state.sunoEvalHistory = [];
            state.sunoEvalQuickIssues = [];
            state.sunoEvalSubjNote = "";
            const wrap = $("benchLabWrap");
            if (wrap) wrap.outerHTML = renderBenchmarkLabHtml();
            showToast("已清除 Suno 回測紀錄");
            return;
          }

          const copyBtn = e.target.closest(".copy-trigger");
          if (copyBtn) {
            const idx = Number(copyBtn.getAttribute("data-copy-idx"));
            if (Number.isInteger(idx) && idx >= 0 && idx < copyStore.length) {
              copyText(copyStore[idx], "已複製");
              const origLabel = copyBtn.getAttribute("data-orig-label") || copyBtn.textContent;
              copyBtn.setAttribute("data-orig-label", origLabel);
              copyBtn.textContent = "✓ 已複製";
              copyBtn.classList.add("copied");
              clearTimeout(copyBtn._flashTimer);
              copyBtn._flashTimer = setTimeout(() => {
                copyBtn.textContent = origLabel;
                copyBtn.classList.remove("copied");
              }, 1300);
            }
            return;
          }

          const seekEl = e.target.closest("[data-seek-sec]");
          if (seekEl && els.audioPreviewPlayer?.src) {
            const sec = Number(seekEl.getAttribute("data-seek-sec")) || 0;
            els.audioPreviewPlayer.currentTime = sec;
            els.audioPreviewPlayer.play().catch(() => {});
            showToast(`已跳轉至 ${fmtMMSS(sec)}`);
            return;
          }

          const sliceBtn = e.target.closest("[data-slice-start]");
          if (sliceBtn) {
            const s0 = Math.max(0, Math.round(Number(sliceBtn.getAttribute("data-slice-start")) || 0));
            const s1 = Math.max(s0 + 5, Math.round(Number(sliceBtn.getAttribute("data-slice-end")) || s0 + 30));
            state.scope = "sliced_highlight_segment";
            state.sliceStart = s0;
            state.sliceEnd = s1;
            saveState();
            syncTierUI();
            showToast(`已設為切片範圍：${fmtMMSS(s0)}–${fmtMMSS(s1)}`);
          }
        });
      }
export { bindEvents };
