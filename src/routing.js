import {plan,modes} from './plan51.js';
import { INLINE_SAFE_LIMIT_BYTES, AUDIO_TOKENS_PER_SEC, API_TIER_OPTIONS } from './config.js';
import { $, els, state, apiResultCache, remoteFileCache, REMOTE_FILE_TTL_MS } from './state.js';
import { escapeHtml, fmtMMSS, fmtMB } from './utils.js';
import { saveState, planSmartSsmMontage } from './preferences.js';
import { syncLyricModeUI, updateSunoPackModelTip } from './lyrics.js';
import { updateSunoPackButtonLabel } from './suno.js';
import { updateNbStage1Hint, renderNotebookSources, updateNotebookAlchemyModeUI } from './notebook.js';
function getApiCacheKey() {
        if (!state.fileFingerprint) return "";
        const notes = (els.userNotesInput?.value || "").trim();
        const slicePart = state.scope === "sliced_highlight_segment"
          ? `${state.sliceStart}-${state.sliceEnd}-${state.localTrim ? 1 : 0}`
          : "";
        return `${state.fileFingerprint}|${state.tier}|${state.modelId}|${state.scope}|${slicePart}|${state.tier==='paid_key'?'5.4.1-pro1':'5.4.3-free1'}|${$("goal53").selectedIndex}|${$("judge53").selectedIndex}|${$("mode51").value}|${$("cap51").value}|${$("model51").value}|${$("backup51").value}|${state.paidFastPrep}|${notes}`;
      }

      function getEffectiveDurationSec() {
        const full = state.localMeta?.durationSec || 0;
        if (state.scope === "sliced_highlight_segment") {
          return Math.max(1, (Number(state.sliceEnd) || 0) - (Number(state.sliceStart) || 0));
        }
        if (state.scope === "smart_ssm_montage" && state.localMeta) {
          const plan = planSmartSsmMontage(state.localMeta, 90);
          return plan ? plan.totalMontageSec : full;
        }
        return full;
      }

      function getActiveThinkingBudget(tierKey, modelId) {
        const tierObj = API_TIER_OPTIONS[tierKey];
        if (!tierObj || !tierObj.requiresApiKey) return null;
        if (tierKey === "free_key") return tierObj.thinkingBudget ?? 512;
        const m = (tierObj.allowedModels || []).find((x) => x.id === modelId);
        return m && Number.isFinite(m.thinkingBudget) ? m.thinkingBudget : 1024;
      }

      // v40 三段思考控制階梯：優先 thinkingLevel=LOW（新世代模型真正鎖住思考）→ thinkingBudget → 無思考參數
      function getThinkingConfigLadder(tierKey, modelId) {
        const tierObj = API_TIER_OPTIONS[tierKey];
        if (!tierObj || !tierObj.requiresApiKey) return [{ label: "無", cfg: null }];
        const lvl = tierObj.thinkingLevel || "LOW";
        const bud = getActiveThinkingBudget(tierKey, modelId);
        const ladder = [{ label: `thinkingLevel=${lvl}`, cfg: { thinkingLevel: lvl } }];
        if (Number.isFinite(bud)) {
          ladder.push({ label: `thinkingBudget=${bud}`, cfg: { thinkingBudget: bud } });
        }
        ladder.push({ label: "模型預設相容", cfg: null });
        return ladder;
      }

      // 模組 7：MIR v4 曲目複雜度智慧路由評估器（幫付費層把錢花在刀口上）
      function assessTrackComplexity(lm) {
        if (!lm) return null;
        let score = 0;
        const reasons = [];
        const diat = lm.chords?.diatonicRatio ?? 85;
        const cVar = lm.chords?.chordVariety ?? 4;
        const modCnt = Array.isArray(lm.keyModulations) ? lm.keyModulations.length : 0;
        const shiftCnt = Array.isArray(lm.tempoShifts) ? lm.tempoShifts.length : 0;
        const stab = lm.groove?.tempoStabilityPct ?? 85;
        const secCnt = Array.isArray(lm.sections) ? lm.sections.length : 0;
        const dyn = lm.dynamicRangeDb ?? 10;

        if (modCnt >= 1) { score += 3; reasons.push(`偵測 ${modCnt} 處疑似轉調`); }
        if (shiftCnt >= 1) { score += 3; reasons.push(`偵測 ${shiftCnt} 處局部變速`); }
        if (diat < 72) { score += 2.5; reasons.push(`非自然音階／延伸和聲多（自然音階率 ${diat}%）`); }
        else if (diat < 82) { score += 1; }
        if (cVar >= 7) { score += 1.5; reasons.push(`和弦種類達 ${cVar} 個`); }
        if (stab < 68) { score += 2; reasons.push(`彈性速度／Rubato（穩定度 ${stab}%）`); }
        if (secCnt >= 8) { score += 1; reasons.push(`多段結構（${secCnt} 段）`); }
        if (dyn >= 15) { score += 1; reasons.push(`高動態跨度（${dyn} dB）`); }

        if (score >= 4.5) {
          return {
            level: "complex",
            score,
            labelZh: "高複雜度編曲（多轉調／變速／爵士或交響和聲）",
            reasons,
            recommendedModelId: "gemini-4-carbon",
            recommendedLabel: "gemini-4-carbon（旗艦深度編曲）",
            adviceZh: "偵測到高難度音樂結構，推薦使用旗艦模型以精準拆解轉調與複雜和聲。"
          };
        }
        if (score >= 2.0) {
          return {
            level: "moderate",
            score,
            labelZh: "中複雜度編曲（標準多段層次）",
            reasons,
            recommendedModelId: "gemini-4-hydrogen",
            recommendedLabel: "gemini-4-hydrogen（主力推薦）",
            adviceZh: "推薦使用主力模型即可兼顧高細節還原與合理費率。"
          };
        }
        return {
          level: "simple",
          score,
          labelZh: "標準流行／民謠／穩定循環和聲",
          reasons: reasons.length ? reasons : ["穩定速度＋單純自然音階和聲循環"],
          recommendedModelId: "gemini-4-hydrogen",
          altBudgetModelId: "gemini-3.8-flash",
          recommendedLabel: "gemini-4-hydrogen（或 gemini-3.8-flash 省 50–80%）",
          adviceZh: "曲式單純穩定，用主力或 Flash 模型即可達 95%+ 品質，無需花 2.7 倍單價呼叫旗艦。"
        };
      }

      function getActiveRemoteCacheCount() {
        const now = Date.now();
        let cnt = 0;
        for (const [k, v] of remoteFileCache.entries()) {
          if (now - v.uploadedAt > REMOTE_FILE_TTL_MS) remoteFileCache.delete(k);
          else cnt++;
        }
        return cnt;
      }

      function updateTokenShield() {
        const paid51=state.tier==='paid_key',ui=$('options51')
        $('paidTip55').hidden=!paid51
        $('freeTip57').hidden=state.tier!=='free_key'
        ui.hidden=state.tier==='no_key'
        if(!ui.hidden){
          const mode=$('mode51'),cap=$('cap51')
          if(ui.dataset.tier!==state.tier){
            ui.dataset.tier=state.tier
            mode.replaceChildren(...modes[+paid51].map((name,i)=>new Option(name,String(i))))
            mode.value='1';cap.value='';cap.max=paid51?32768:16384
            $('backup51').replaceChildren(new Option('關閉',''),...API_TIER_OPTIONS[state.tier].allowedModels.map(x=>new Option(x.id,x.id)))
            for(const k of ['model51','in51','out51'])$(k).value=''
            ui.oninput=updateTokenShield
          }
          const dur=getEffectiveDurationSec(),p=plan(paid51,+mode.value,dur,cap.value)
          const batches=paid51&&p.mode===2&&state.scope==='full_track'&&dur>900?Math.ceil(dur/360):1
          const price=$('in51').value&&$('out51').value&&dur?' · 依輸出上限粗估 US$'+(((state.scope==='sliced_highlight_segment'&&!state.localTrim?state.localMeta?.durationSec||dur:dur)*AUDIO_TOKENS_PER_SEC*$('in51').value+batches*(1300*$('in51').value+p.cap*$('out51').value))/1e6).toFixed(4):''
          $('summary51').textContent=(paid51&&state.scope==='full_track'?(batches>1?'分段單聲道':state.paidFastPrep?'快傳可能轉單聲道':'保留原檔')+' · ':'')+p.name+' · 每次上限 '+p.cap+' tokens · 每次最多 '+p.limit+' 段 · 預計 '+batches+' 次請求（不含重試）'+price+(p.mode===2?' · 獨立聽辨後比對':' · 參考本機候選')
        }
        if (!els.tokenShieldBox) return;
        if (state.tier === "no_key" || !state.file) {
          els.tokenShieldBox.classList.add("hidden");
          els.tokenShieldBox.innerHTML = "";
          return;
        }
        const isFree = state.tier === "free_key";
        const isPaid = state.tier === "paid_key";
        const fullDur = state.localMeta?.durationSec || 0;
        const effDur = getEffectiveDurationSec();
        const montagePlan = state.localMeta ? planSmartSsmMontage(state.localMeta, 90) : null;
        const activeThink = getActiveThinkingBudget(state.tier, state.modelId) || 512;

        const audioTok = Math.round((state.scope==='sliced_highlight_segment'&&!state.localTrim?fullDur:effDur) * AUDIO_TOKENS_PER_SEC);
        const textSchemaTok = isFree ? 780 : 1080;
        const estOutTok = isFree ? 1750 : 2300;
        const thinkTok = Math.min(activeThink, isFree ? 512 : 1024);
        const estTotal = audioTok + textSchemaTok + estOutTok + thinkTok;
        const baselineTotal = Math.round(fullDur * AUDIO_TOKENS_PER_SEC) + 2300 + 4800 + 2400;
        const savedPct = baselineTotal > 0 ? Math.max(0, Math.round(((baselineTotal - estTotal) / baselineTotal) * 100)) : 0;

        const cacheKey = getApiCacheKey();
        const hasCache = Boolean(cacheKey && apiResultCache.has(cacheKey));
        const shouldSuggestMontage = isFree && state.scope === "full_track" && fullDur > 110 && montagePlan && montagePlan.needed;
        const complexity = isPaid && state.localMeta ? assessTrackComplexity(state.localMeta) : null;
        const remoteCount = isPaid ? getActiveRemoteCacheCount() : 0;

        // 付費模型智慧路由建議判斷
        let routeSuggestModel = null;
        let routeSuggestBtnLabel = "";
        if (complexity) {
          if (complexity.level === "simple" && ["gemini-4-carbon", "gemini-4-neon", "gemini-3.1-pro-preview"].includes(state.modelId)) {
            routeSuggestModel = "gemini-4-hydrogen";
            routeSuggestBtnLabel = "一鍵切回 gemini-4-hydrogen";
          } else if (complexity.level === "complex" && ["gemini-3.5-flash-lite", "gemini-3.8-flash"].includes(state.modelId)) {
            routeSuggestModel = "gemini-4-carbon";
            routeSuggestBtnLabel = "一鍵升級 gemini-4-carbon";
          }
        }

        els.tokenShieldBox.className = `token-shield${hasCache ? " is-cache" : (shouldSuggestMontage || routeSuggestModel) ? " is-warn" : ""}`;
        els.tokenShieldBox.classList.remove("hidden");

        const titleBadge=hasCache?'<span class="badge ok">命中本機快取</span>':'';
        const scopeDetail = state.scope === "smart_ssm_montage" && montagePlan?.needed
          ? `SSM 智慧拼貼：抽取 ${montagePlan.segments.length} 個不重複代表段（${fmtMMSS(montagePlan.totalMontageSec)} / 原曲 ${fmtMMSS(fullDur)}，音訊省 ${montagePlan.savedPct}%）`
          : state.scope === "sliced_highlight_segment"
          ? `${state.localTrim?"手動切片":"全檔送出，指定區間"}：${fmtMMSS(state.sliceStart)}–${fmtMMSS(state.sliceEnd)}（${effDur} 秒）`
          : fullDur
          ? `全曲上傳：${fmtMMSS(fullDur)}（${fullDur} 秒${isPaid && state.paidFastPrep ? "｜含頭尾靜音裁切" : ""}）`
          : "等待本機解碼計算時長...";

        const optLine='V5.3 · 估算僅供參考，實耗依回傳用量';
        const complexityLine = complexity
          ? `<div><strong>曲目複雜度路由：</strong>${escapeHtml(complexity.labelZh)}（${escapeHtml(complexity.reasons.join("、"))}）→ 建議 <code>${escapeHtml(complexity.recommendedModelId)}</code>${remoteCount ? `｜已暫留 ${remoteCount} 筆 Files API 連結可重用` : ""}</div>`
          : (remoteCount ? `<div><strong>Files API 雲端暫留：</strong>目前暫留 ${remoteCount} 筆音檔連結（30 分鐘內換模型或改備註免重傳）</div>` : "");

        const actionParts = [];
        if (shouldSuggestMontage) {
          actionParts.push(`<button type="button" class="sm primary" data-action="switch-smart-montage">一鍵改用 SSM 智慧精華拼貼（音訊省 ${montagePlan.savedPct}% Token）</button>`);
        }
        if (routeSuggestModel) {
          actionParts.push(`<button type="button" class="sm primary" data-action="switch-recommended-model" data-model-id="${escapeHtml(routeSuggestModel)}">${escapeHtml(routeSuggestBtnLabel)}</button>`);
        }
        if (remoteCount > 0) {
          actionParts.push(`<button type="button" class="sm danger" data-action="clear-remote-files">立即刪除雲端暫存檔（${remoteCount}）</button>`);
        }
        if (hasCache) {
          actionParts.push(`<label style="display:inline-flex;align-items:center;gap:5px;font-size:0.78rem;cursor:pointer;margin:0;"><input id="bypassCacheChk" type="checkbox" style="width:15px;height:15px;accent-color:var(--accent);" />強制重新呼叫 API（略過本機快取）</label>`);
        }

        els.tokenShieldBox.innerHTML = `
          <div class="token-shield-top">
            <strong>送前 Token 預估護盾${isPaid ? " ＆ 智慧路由" : ""}</strong>
            ${titleBadge}
          </div>
          <div>${escapeHtml(scopeDetail)}｜${escapeHtml(optLine)}</div>
          ${complexityLine}
          ${fullDur ? `<div class="token-shield-metrics">
            <span>音訊輸入：~${audioTok.toLocaleString()}</span>
            <span>文字/Schema：~${textSchemaTok.toLocaleString()}</span>
            <span>輸出/思考：~${(estOutTok + thinkTok).toLocaleString()}</span>
            <span><strong>單次預估總量：~${estTotal.toLocaleString()} tokens</strong></span>
          </div>` : ""}
          ${actionParts.length ? `<div class="token-shield-actions">${actionParts.join("")}</div>` : ""}
        `;
      }

      function updateModelHint() {
        const tierObj = API_TIER_OPTIONS[state.tier];
        if (!tierObj.requiresApiKey) {
          els.modelHint.textContent = "";
          els.paidUnlockNote.textContent = "";
          updateTokenShield();
          return;
        }
        const m = tierObj.allowedModels.find((x) => x.id === state.modelId) || tierObj.allowedModels[0];
        if (!m) return;

        els.modelHint.textContent='請確認模型支援音訊與結構化回傳。可於智慧分析區指定專案可用的模型 ID。'
        els.paidUnlockNote.textContent='實際可用模型、配額及費率依 Google 專案而定。'
        updateTokenShield()
      }

      function updateRouteBadge() {
        const noKeyHintEl = $("noKeyWebAiHint");
        if (noKeyHintEl) noKeyHintEl.classList.toggle("hidden", !(state.tier === "no_key" && state.file));
        if (!state.file) {
          els.badgeRoute.textContent = "通道：待選檔";
          els.badgeRoute.className = "badge";
          return;
        }
        if (state.tier === "no_key") {
          els.badgeRoute.textContent = "通道：僅本機讀取（不上傳）";
          els.badgeRoute.className = "badge";
          return;
        }
        const willLocalWav =
          ((state.scope === "sliced_highlight_segment" && state.localTrim) || state.scope === "smart_ssm_montage") &&
          state.localMeta?.durationSec > 0;
        const willPaidShrink =
          state.tier === "paid_key" &&
          state.scope === "full_track" &&
          state.paidFastPrep &&
          state.file.size > INLINE_SAFE_LIMIT_BYTES &&
          state.localMeta?.durationSec > 0;
        const estBytes = willLocalWav
          ? Math.max(100000, getEffectiveDurationSec() * 16000 * 2 + 44)
          : willPaidShrink
          ? Math.min(INLINE_SAFE_LIMIT_BYTES - 1024, Math.max(100000, getEffectiveDurationSec() * 24000 * 2 + 44))
          : state.file.size;

        if (estBytes > INLINE_SAFE_LIMIT_BYTES) {
          els.badgeRoute.textContent = `通道：Files API（${fmtMB(estBytes)}）`;
          els.badgeRoute.className = "badge warn";
        } else {
          els.badgeRoute.textContent = `通道：inlineData（${fmtMB(estBytes)}）`;
          els.badgeRoute.className = "badge ok";
        }
      }

      const THEME_META_COLORS = {
        warm_sand: "#F5EFE4",
        starry_dark: "#0B1220",
        high_contrast: "#FFFFFF"
      };

      function applyTheme(themeKey) {
        const valid = Object.prototype.hasOwnProperty.call(THEME_META_COLORS, themeKey) ? themeKey : "warm_sand";
        state.theme = valid;
        document.documentElement.setAttribute("data-theme", valid);
        if (els.themeColorMeta) {
          els.themeColorMeta.setAttribute("content", THEME_META_COLORS[valid]);
        }
        els.themeButtons.forEach((btn) => {
          btn.classList.toggle("active", btn.getAttribute("data-theme-set") === valid);
        });
      }

      function updateStepper() {
        const hasFile = Boolean(state.file);
        const hasResult = Boolean(state.lastResult);
        const stepStates = {
          1: { done: true, current: !hasFile && !hasResult },
          2: { done: hasFile, current: !hasFile || (hasFile && !hasResult) },
          3: { done: hasResult, current: hasResult }
        };
        els.stepChips.forEach((chip) => {
          const s = Number(chip.getAttribute("data-step"));
          const info = stepStates[s] || { done: false, current: false };
          chip.classList.toggle("done", Boolean(info.done && s !== 1));
          chip.classList.toggle("current", Boolean(info.current));
          const numEl = chip.querySelector(".step-num");
          if (numEl) numEl.textContent = info.done && s !== 1 ? "✓" : String(s);
        });
      }

      function syncArcPresetSelect() {
        const sel = $("sunoPackArcPresetSelect");
        if (!sel || !els.sunoPackArcInput) return;
        const val = (els.sunoPackArcInput.value || "").trim();
        const opts = Array.from(sel.options).map((o) => o.value);
        sel.value = opts.includes(val) ? val : "";
      }

      function syncTierUI() {
        const tierObj = API_TIER_OPTIONS[state.tier];

        els.tierOptions.forEach((lbl) => {
          const input = lbl.querySelector("input");
          const isActive = lbl.dataset.tier === state.tier;
          lbl.classList.toggle("active", isActive);
          input.checked = isActive;
        });

        applyTheme(state.theme);
        if (els.stepCard1) els.stepCard1.setAttribute("data-tier-style", state.tier);
        els.badgeTier.textContent = tierObj.badgeText;
        els.badgeTier.className = `badge ${state.tier === "paid_key" ? "ok" : state.tier === "free_key" ? "warn" : "nokey"}`;

        els.privacyBanner.className = `alert ${tierObj.alertClass}`;
        els.privacyBanner.textContent = tierObj.privacyAlertZh;

        els.keySection.classList.toggle("hidden", !tierObj.requiresApiKey);
        els.analyzeBtn.textContent = state.tier==="no_key" ? (state.lastResult?"查看分析結果":"選擇音檔") : tierObj.buttonLabel;
        els.analyzeBtn.setAttribute("data-tier-cta", state.tier);
        updateStepper();
        if (!state.abortCtrl) {
          els.analyzeBtn.disabled = state.tier === "free_key" && Date.now() < state.cooldownUntil;
        }

        // 動態重填模型選單
        els.modelSelect.innerHTML = "";
        if (tierObj.allowedModels.length > 0) {
          tierObj.allowedModels.forEach((m) => {
            const opt = document.createElement("option");
            opt.value = m.id;
            opt.textContent = m.name;
            els.modelSelect.appendChild(opt);
          });
          const exists = tierObj.allowedModels.some((m) => m.id === state.modelId);
          if (!exists) {
            state.modelId = tierObj.defaultModel;
            saveState();
          }
          els.modelSelect.value = state.modelId;
        }

        els.apiKeyInput.value = state.apiKey;
        els.rememberKeyChk.checked = state.rememberKey;
        els.autoDeleteChk.checked = state.autoDeleteRemoteFile;
        els.scopeSelect.value = state.scope;
        els.sliceStartInput.value = state.sliceStart;
        els.sliceEndInput.value = state.sliceEnd;
        els.localTrimChk.checked = state.localTrim;
        if (els.offLangSelect) els.offLangSelect.value = state.offLang;
        if (els.offVocalSelect) els.offVocalSelect.value = state.offVocal;
        if (els.offGenreSelect) els.offGenreSelect.value = state.offGenre;
        if (els.sunoPackTargetSelect) els.sunoPackTargetSelect.value = state.sunoPackTarget;
        updateSunoPackButtonLabel();
        if (els.sunoPackLangSelect) els.sunoPackLangSelect.value = state.sunoPackLang;
        if (els.sunoPackModeSelect) els.sunoPackModeSelect.value = state.sunoPackMode;
        if (els.sunoPackAdaptSelect) els.sunoPackAdaptSelect.value = state.sunoPackAdapt;
        if (els.sunoPackPovSelect) els.sunoPackPovSelect.value = state.sunoPackPov;
        if (els.sunoPackModelSelect) els.sunoPackModelSelect.value = state.sunoPackModel;
        if (els.sunoPackThemeInput) els.sunoPackThemeInput.value = state.sunoPackTheme;
        if (els.sunoPackArcInput) els.sunoPackArcInput.value = state.sunoPackArc;
        syncArcPresetSelect();
        if (els.sunoPackStyleNoteInput) els.sunoPackStyleNoteInput.value = state.sunoPackStyleNote;
        if (els.sunoPackProgressionInput) els.sunoPackProgressionInput.value = state.sunoPackProgression;
        if (els.sunoPackClicheInput) els.sunoPackClicheInput.value = state.sunoPackCliche;
        if (els.sunoPackSinglePassAlchemyChk) els.sunoPackSinglePassAlchemyChk.checked = state.sunoPackSinglePassAlchemy;
        if (els.sunoPackIncludeProgChk) els.sunoPackIncludeProgChk.checked = state.sunoPackIncludeProg;
        if (els.sunoPackVisualChk) els.sunoPackVisualChk.checked = state.sunoPackVisual;
        if (typeof updateSunoPackModelTip === "function") updateSunoPackModelTip();
        if (els.sunoPackMvChk) els.sunoPackMvChk.checked = state.sunoPackMv;
        if (els.sunoPackCompactChk) els.sunoPackCompactChk.checked = state.sunoPackCompact;
        if (els.userLyricsTitleInput) els.userLyricsTitleInput.value = state.userLyricsTitle;
        if (els.userLyricsVocalSelect) els.userLyricsVocalSelect.value = state.userLyricsVocal;
        if (els.userLyricsInput) els.userLyricsInput.value = state.userLyricsText;
        if (typeof syncLyricModeUI === "function") syncLyricModeUI();
        if (els.nbStage1DirSelect) els.nbStage1DirSelect.value = state.nbStage1Dir;
        if (els.nbAlchemyQueryInput) els.nbAlchemyQueryInput.value = state.nbAlchemyQuery;
        if (els.nbAlchemyRefineChk) els.nbAlchemyRefineChk.checked = state.nbAlchemyRefine;
        if (els.nbAlchemyOutputFmtSelect) els.nbAlchemyOutputFmtSelect.value = state.nbAlchemyOutputFmt;
        if (typeof updateNbStage1Hint === "function") updateNbStage1Hint();
        if (els.notebookDetails) els.notebookDetails.open = state.nbOpen !== false;
        if (typeof renderNotebookSources === "function") renderNotebookSources();
        if (typeof updateNotebookAlchemyModeUI === "function") updateNotebookAlchemyModeUI();
        els.sliceRangeField.classList.toggle("hidden", state.scope !== "sliced_highlight_segment");
        if (els.reuseRemoteFileWrap) els.reuseRemoteFileWrap.classList.toggle("hidden", state.tier !== "paid_key");
        if (els.reuseRemoteFileChk) els.reuseRemoteFileChk.checked = state.reuseRemoteFile;
        if (els.paidFastPrepField) els.paidFastPrepField.classList.toggle("hidden", !(state.tier === "paid_key" && state.scope === "full_track"));
        if (els.paidFastPrepChk) els.paidFastPrepChk.checked = state.paidFastPrep;

        const noKeyHintEl = $("noKeyWebAiHint");
        if (noKeyHintEl) noKeyHintEl.classList.toggle("hidden", !(state.tier === "no_key" && state.file));
        updateModelHint();
        updateRouteBadge();
      }

      /* ========================
         8. 免費層冷卻計時器
      ======================== */
      function startCooldown(ms) {
        if (ms <= 0) return;
        state.cooldownUntil = Date.now() + ms;
        clearInterval(state.cooldownTimerId);
        const tick = () => {
          const left = Math.ceil((state.cooldownUntil - Date.now()) / 1000);
          if (left <= 0) {
            clearInterval(state.cooldownTimerId);
            els.badgeCooldown.classList.add("hidden");
            if (!state.abortCtrl) els.analyzeBtn.disabled = false;
            return;
          }
          els.badgeCooldown.classList.remove("hidden");
          els.badgeCooldown.textContent = `節流冷卻：${left}s`;
          if (!state.abortCtrl) {
            els.analyzeBtn.disabled = state.tier === "free_key";
          }
        };
        tick();
        state.cooldownTimerId = setInterval(tick, 500);
      }
export { getApiCacheKey, getEffectiveDurationSec, getActiveThinkingBudget, getThinkingConfigLadder, updateTokenShield, updateModelHint, updateRouteBadge, applyTheme, updateStepper, syncArcPresetSelect, syncTierUI, startCooldown };
