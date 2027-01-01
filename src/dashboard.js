import {referenceLabel,hasReference,prepare55} from './pro55.js'
import {refresh53} from './work53.js'
import {panel51} from './engine51.js';
import {engineView} from "./engineView.js";
import { DEMO_RESULT } from './examples.js';
import { $, els, state, copyStore } from './state.js';
import { fmtMMSS, escapeHtml, showToast } from './utils.js';
import { updateStepper } from './routing.js';
import { syncReview } from './review.js';
import { updateSunoPackPreview, precompileSunoGoldenAnchor, getFidelityUserLyricsContext, renderFidelityLyricsStatusBadgeInfo, resolveFidelityLanguageAndMode, buildMaxFidelityRecreationPrompt, renderFidelityDirectOutputHtml } from './suno.js';
import { renderBenchmarkLabHtml } from './benchmark.js';
/* ========================
         13. 結果渲染（SVG 情緒曲線 + 5 個分頁）
      ======================== */
      function buildEmotionSvg(points) {
        if (!Array.isArray(points) || points.length === 0) {
          return `<div class="hint">尚無情緒曲線資料點。</div>`;
        }
        const W = 720, H = 220, padL = 42, padR = 26, padT = 22, padB = 42;
        const innerW = W - padL - padR;
        const innerH = H - padT - padB;
        const xAt = (i) => points.length === 1 ? padL + innerW / 2 : padL + (i / (points.length - 1)) * innerW;
        const yIntensity = (v) => padT + innerH - ((Math.max(1, Math.min(10, Number(v) || 1)) - 1) / 9) * innerH;
        const yValence = (v) => padT + innerH - ((Math.max(-5, Math.min(5, Number(v) || 0)) + 5) / 10) * innerH;

        const pathI = points.map((p, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yIntensity(p.intensity).toFixed(1)}`).join(" ");
        const pathV = points.map((p, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yValence(p.valence).toFixed(1)}`).join(" ");
        const midY = yValence(0).toFixed(1);

        const gridLines = [
          `<line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" style="stroke:var(--chart-grid)" stroke-dasharray="3,4" />`,
          `<line x1="${padL}" y1="${midY}" x2="${W - padR}" y2="${midY}" style="stroke:var(--chart-zero)" stroke-dasharray="4,4" />`,
          `<line x1="${padL}" y1="${padT + innerH}" x2="${W - padR}" y2="${padT + innerH}" style="stroke:var(--chart-axis)" />`,
          `<text x="${padL - 8}" y="${padT + 4}" text-anchor="end" style="fill:var(--chart-label)" font-size="10">高</text>`,
          `<text x="${padL - 8}" y="${Number(midY) + 3}" text-anchor="end" style="fill:var(--chart-label)" font-size="10">0</text>`,
          `<text x="${padL - 8}" y="${padT + innerH + 3}" text-anchor="end" style="fill:var(--chart-label)" font-size="10">低</text>`
        ].join("");

        const dots = points.map((p, i) => {
          const x = xAt(i).toFixed(1);
          const yi = yIntensity(p.intensity).toFixed(1);
          const yv = yValence(p.valence).toFixed(1);
          const tip = escapeHtml(`${p.mmss} ${p.section_label}｜${p.emotion_tag_zh}｜強度 ${p.intensity}/10｜效價 ${p.valence}`);
          return `
            <circle cx="${x}" cy="${yi}" r="4.8" style="fill:var(--chart-intensity);stroke:var(--bg-card);stroke-width:1.4"><title>${tip}</title></circle>
            <circle cx="${x}" cy="${yv}" r="4.2" style="fill:var(--chart-valence);stroke:var(--bg-card);stroke-width:1.4"><title>${tip}</title></circle>
            <text x="${x}" y="${H - 22}" text-anchor="middle" style="fill:var(--chart-label)" font-size="10">${escapeHtml(p.mmss)}</text>
            <text x="${x}" y="${H - 8}" text-anchor="middle" style="fill:var(--chart-label-sub)" font-size="9.5">${escapeHtml(String(p.section_label || "").slice(0, 10))}</text>
          `;
        }).join("");

        return `
          <div class="chart-legend">
            <span><span class="dot intensity"></span>強度 Intensity (1–10)</span>
            <span><span class="dot valence"></span>效價 Valence (-5 至 +5)</span>
          </div>
          <svg viewBox="0 0 ${W} ${H}" width="100%" style="min-width:480px;display:block" role="img" aria-label="歌曲情緒起伏曲線">
            ${gridLines}
            <path d="${pathI}" fill="none" style="stroke:var(--chart-intensity)" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" />
            <path d="${pathV}" fill="none" style="stroke:var(--chart-valence)" stroke-width="2.2" stroke-dasharray="5,3" stroke-linejoin="round" stroke-linecap="round" />
            ${dots}
          </svg>`;
      }

      function registerCopy(text) {
        const idx = copyStore.length;
        copyStore.push(String(text ?? ""));
        return idx;
      }

      function renderCopyBlock(title, text, opts = {}) {
        const str = String(text ?? "");
        const idx = registerCopy(str);
        const countBadge = opts.showLen
          ? `<span class="char-count">${str.length}${opts.limit ? ` / 建議 ${opts.limit}` : ""} 字元</span>`
          : "";
        return `
          <div class="copy-block">
            <div class="copy-head">
              <div><strong>${escapeHtml(title)}</strong> ${countBadge}</div>
              <button type="button" class="sm copy-trigger" data-copy-idx="${idx}" ${str.trim()?"":"disabled"}>複製</button>
            </div>
            ${opts.apply&&str.trim()?'<button class="sm" type="button" data-field54="'+opts.apply+'" data-value54="'+idx+'">套用至編輯器</button><span class="hint" data-source-note54></span>':''}<pre class="code-out">${escapeHtml(str)||'尚無資料'}</pre>
          </div>`;
      }

      function syncExpandPageBar() {
        if (!els.expandPageBar || !els.resultsSection) return;
        const isCollapsed = els.resultsSection.classList.contains("hidden");
        els.expandPageBar.classList.toggle("hidden", !isCollapsed);
      }

      function renderEmptyDashboardPlaceholders() {
        refresh53(null);
        if (state.lastResult) return;
        const overviewEl = $("tab-overview");
        const sunoFieldsEl = els.tabSunoFields || $("tab-suno-fields");
        const deevidEl = $("tab-deevid");
        const rawEl = $("tab-raw");

        if (overviewEl) {
          overviewEl.innerHTML = `
            <div class="alert info" style="margin-bottom:10px;">
              <div><strong>頁面已展開（尚未載入歌曲分析資料）</strong></div>
              <div>你可以在上方步驟 2 上傳音檔開始分析、點步驟 1「載入範例結果預覽」，或直接切換至「<strong>Suno AI 專區</strong>」使用現成歌詞配樂與作詞靈感素材本。</div>
              <div class="action-row" style="margin-top:6px;">
                <button type="button" class="primary sm" data-action="jump-tab-suno">前往 Suno AI 專區</button>
                <button type="button" class="sm" data-action="quick-upload-json">上傳 .json 分析檔</button>
                <button type="button" class="sm soft-accent" data-action="quick-load-demo">載入範例結果預覽</button>
              </div>
            </div>`;
        }
        if (sunoFieldsEl) {
          sunoFieldsEl.innerHTML = `<div class="alert neutral">尚未載入歌曲分析結果。完成分析或點「載入範例結果預覽」後，下方將展開「最高程度還原 Prompt」、「Suno 成品回測實驗室」與 Style／Exclude／Lyrics 快速複製區塊。</div>`;
        }
        if (deevidEl) {
          deevidEl.innerHTML = `<div class="alert neutral">尚未載入歌曲分析結果。完成分析或載入範例後，這裡會顯示 AI 影音配樂專用的純淨風格標籤與分欄段落指令塊。</div>`;
        }
        if (rawEl) {
          rawEl.innerHTML = `<div class="alert neutral">尚未載入歌曲分析結果。完成分析或匯入 JSON 後，這裡會顯示本次分析依據層級、估算信心限制與完整 JSON 輸出。</div>`;
        }
        updateSunoPackPreview();
      }

      function expandPageDashboard(shouldScroll = true) {
        if (!els.resultsSection) return;
        els.resultsSection.classList.remove("hidden");
        if (!state.lastResult) {
          renderEmptyDashboardPlaceholders();
        }
        syncExpandPageBar();
        updateStepper();
        if (shouldScroll) {
          els.resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }

      function collapsePageDashboard() {
        if (!els.resultsSection) return;
        els.resultsSection.classList.add("hidden");
        syncExpandPageBar();
        updateStepper();
        if (els.expandPageBar) {
          els.expandPageBar.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
        showToast("已收合結果頁面");
      }

      function renderResults(data) {
        prepare55(data);
        syncReview(data);
        if(state.lastResult!==data){
          state.fidelityDirectResult=null
          state.fidAbort54?.abort()
          state.evalAbort54?.abort()
          state.evalTarget54='original'
          state.sunoEvalReport=null
          state.sunoEvalHistory=[]
          state.sunoEvalRound1Styles=''
          state.evalExclude54=undefined;state.evalLyrics54='';state.evalSettings54=''
          state.sunoEvalSubjNote=''
          state.sunoEvalQuickIssues=[]
          if(state.sunoEvalUrl)URL.revokeObjectURL(state.sunoEvalUrl)
          state.sunoEvalUrl='';state.sunoEvalMeta=null;state.sunoEvalFile=null
        }
        state.lastResult = data;
        refresh53(data);
        document.dispatchEvent(new Event("studio-report"));
        copyStore.length = 0;
        els.resultsSection.classList.remove("hidden");
        syncExpandPageBar();

        const ov = data.track_overview || {};
        const ea = data.emotion_arc || {};
        const secs = Array.isArray(data.sections) ? data.sections : [];
        const inst = data.instrumentation || {};
        const lb = data.lyric_blueprint || {};
        const suno = data.suno_export || {};
        const dv = data.deevid_export || {};
        const tc = data.api_tier_context || {};
        const cc = data.compliance_and_confidence || {};

        $("tab-overview").innerHTML = `
          ${panel51(data.analysis51)}
          ${data.web52?'<details class="analysisFold"><summary>網頁分析與人工校正紀錄</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+escapeHtml(JSON.stringify(data.web52,null,2))+'</pre></details>':''}
          ${data._rescueBannerZh ? `<div class="alert warn" style="margin-bottom:12px;"><div><strong>🛡️ V5.3 回應修復通知：</strong>${escapeHtml(data._rescueBannerZh)}</div></div>` : ""}
          <div class="kpi-grid">
            <div class="kpi"><div class="k-label">總長 / 拍號</div><div class="k-val">${escapeHtml(ov.duration_mmss)} · ${escapeHtml(ov.time_signature)}</div></div>
            <div class="kpi k-music"><div class="k-label">估算 BPM / 調性</div><div class="k-val">${escapeHtml(ov.estimated_bpm ?? "待確認")} BPM · ${escapeHtml(ov.estimated_key || "待確認")}</div></div>
            <div class="kpi k-suno"><div class="k-label">主曲風</div><div class="k-val">${escapeHtml(ov.genre_primary)}</div></div>
            <div class="kpi k-peak"><div class="k-label">情緒高潮點</div><div class="k-val">${escapeHtml(ea.climax_mmss)}（張力 ${escapeHtml(ea.arousal_overall)}/10）</div></div>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;padding:9px 12px;border-radius:var(--radius-sm);background:var(--tab-suno-bg);border:1px solid var(--tab-suno-border);">
            <span style="font-size:0.82rem;color:var(--text-secondary);">分析已完成，可直接前往 <strong>Suno AI 專區</strong> 寫新詞、套現成歌詞或生成指令包。</span>
            <button type="button" class="sm" data-goto-tab="suno" style="background:var(--tab-suno);border-color:var(--tab-suno);color:var(--tab-suno-cta-text);">前往 Suno AI 專區 →</button>
          </div>
          <div class="alert neutral" style="margin-bottom:12px;">
            <div><strong>編曲概覽：</strong>${escapeHtml(ov.overall_arrangement_summary_zh)}</div>
            <div><strong>人聲特色：</strong>${escapeHtml(ov.vocal_gender_and_style)}</div>
            <div><strong>年代感與混合曲風：</strong>${escapeHtml(ov.era_vibe)}｜${escapeHtml((ov.genre_blend || []).join(", "))}</div>
            <div><strong>情緒轉折：</strong>${escapeHtml(ea.overall_mood_zh)} — ${escapeHtml(ea.emotional_turning_point_zh)}</div>
          </div>
          ${data.engine4 ? engineView(data.engine4,!!state.file) : ""}
          ${data.acoustic_evidence ? evidenceView(data) : ""}
          <div class="chart-box">${buildEmotionSvg(ea.curve_points)}</div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>時間</th><th>段落</th><th>能量</th><th>人聲配置</th><th>動態角色與織度變化</th></tr>
              </thead>
              <tbody>
                ${secs.length ? secs.map((s) => `
                  <tr class="sec-row" data-start="${Number(s.start_sec) || 0}" data-end="${Number(s.end_sec) || 0}" data-label="${escapeHtml(s.label)}">
                    <td style="white-space:nowrap;font-family:var(--mono)">
                      <button type="button" class="seek-btn" data-seek-sec="${Number(s.start_sec) || 0}" title="跳轉試聽 ${escapeHtml(s.start_mmss)}">▶ ${escapeHtml(s.start_mmss)}–${escapeHtml(s.end_mmss)}</button>
                      <div><button type="button" class="slice-btn" data-slice-start="${Number(s.start_sec) || 0}" data-slice-end="${Number(s.end_sec) || 0}">設為切片</button></div>
                    </td>
                    <td><strong>${escapeHtml(s.label)}</strong>${s.is_tempo_shift ? `<span class="dna-shift-pill">~${escapeHtml(s.local_bpm)} BPM</span>` : ""}${s.is_key_shift ? `<span class="dna-shift-pill">${escapeHtml(s.local_key)}</span>` : ""}</td>
                    <td style="white-space:nowrap">${(() => {
                      const lv = Number(s.energy_level) || 0;
                      const cls = lv >= 7 ? "e-high" : lv >= 4 ? "e-mid" : "e-low";
                      const pct = Math.max(8, Math.min(100, lv * 10));
                      return `<span class="energy-chip ${cls}"><span class="e-bar-inline ${cls}"><span style="width:${pct}%"></span></span>${escapeHtml(lv)}/10</span>`;
                    })()}</td>
                    <td>${escapeHtml(s.vocal_presence)}</td>
                    <td>${escapeHtml(s.dynamic_role)}<div class="hint">${escapeHtml(s.arrangement_shift)}${s.transition_sfx && s.transition_sfx !== "none" ? ` · SFX: ${escapeHtml(s.transition_sfx)}` : ""}</div>${s.instrument_delta ? `<div class="hint"><strong>樂器差分：</strong>${escapeHtml(s.instrument_delta)}</div>` : ""}${s.chords_feel ? `<div class="hint"><strong>本段和弦：</strong>${escapeHtml(s.chords_feel)}</div>` : ""}</td>
                  </tr>`).join("") : `<tr><td colspan="5" class="hint">尚無段落時間軸資料</td></tr>`}
              </tbody>
            </table>
          </div>
        `;

        const coreInst = Array.isArray(inst.core_instruments) ? inst.core_instruments : [];
        const skelSecs = Array.isArray(lb.sections_skeleton) ? lb.sections_skeleton : [];
        const deepAnalysis = `
          ${state.localMeta?.specStats?.bands?.length ? `
          <h3 class="section-subtitle">本機 DSP 六頻段能量光譜與調性候選</h3>
          <div class="band-chart">
            ${state.localMeta.specStats.bands.map((b) => `
              <div class="band-col">
                <div class="band-track"><div class="band-fill" style="height:${Math.max(5, Math.min(100, Math.round(b.ratio * 2.2)))}%"></div></div>
                <strong>${b.ratio}%</strong>
                <span>${escapeHtml(b.label)}<br/>${escapeHtml(b.range)}</span>
              </div>`).join("")}
          </div>
          ${state.localMeta.hpss ? (() => {
            const lm = state.localMeta;
            const g = lm.groove || {};
            const vm = lm.vocalMir || {};
            const ch = lm.chords || {};
            const tm = lm.timbreMir || {};
            const sp = lm.specStats || {};
            const mkRow = (lbl, arr, cls) => {
              if (!Array.isArray(arr) || !arr.length) return "";
              return `<div class="groove16-row"><span class="groove16-lbl">${lbl}</span>${arr.slice(0, 16).map((v, i) => `<span class="groove16-cell${i % 4 === 0 ? " b-down" : ""}${v >= 0.55 ? " " + cls : ""}" style="${v >= 0.3 && v < 0.55 ? "opacity:0.45;" : ""}" title="Step ${i + 1}: ${Math.round(v * 100)}%"></span>`).join("")}</div>`;
            };
            return `
            <h3 class="section-subtitle">MIR v4 深度聲學實測（HPSS・和弦・YIN 音域・16 格微律動・SSM 結構）</h3>
            <div class="mir-grid">
              <div class="mir-card">
                <strong>HPSS 諧波／打擊分離 ＆ A4 調音</strong>
                <div class="mir-val">諧波 ${Math.round(lm.hpss.harmonicRatio * 100)}% ｜ 打擊 ${Math.round(lm.hpss.percussiveRatio * 100)}%</div>
                <div class="mir-sub">基準調音 A4 ≈ ${lm.tuning?.refA4Hz || 440} Hz（偏移 ${lm.tuning?.offsetCents || 0} cents）｜HNR ${tm.hnrDb ?? "-"} dB｜起音銳度 ${tm.attackSharpness ?? "-"}</div>
              </div>
              <div class="mir-card">
                <strong>Viterbi 和弦進行追蹤</strong>
                <div class="mir-val">${escapeHtml(ch.topProgression || "—")}</div>
                <div class="mir-sub">級數：${escapeHtml(ch.topRomanProgression || "-")}｜每 ~${ch.harmonicRhythmBeats || 4} 拍換和弦｜自然音階率 ${ch.diatonicRatio ?? "-"}%（共 ${ch.chordVariety || 0} 種和弦）</div>
              </div>
              <div class="mir-card">
                <strong>YIN 主旋律音域 ＆ 樂句呼吸</strong>
                <div class="mir-val">${escapeHtml(vm.pitchRangeStr || "—")}（${escapeHtml(vm.autoVocalLabelZh || "-")}）</div>
                <div class="mir-sub">中位 ${escapeHtml(vm.medianPitchNote || "-")} (${vm.medianPitchHz || 0}Hz)${vm.chorusPitchLiftSemitones !== null && vm.chorusPitchLiftSemitones !== undefined ? `｜副歌音高 ${vm.chorusPitchLiftSemitones >= 0 ? "+" : ""}${vm.chorusPitchLiftSemitones} 半音` : ""}${vm.vibratoRateHz ? `｜顫音 ~${vm.vibratoRateHz}Hz` : ""}｜實測 ${vm.totalPhrases || 0} 樂句（均 ${vm.avgPhraseSec || 0}s／換氣 ${vm.avgPauseSec || 0}s）</div>
              </div>
              <div class="mir-card">
                <strong>16 格微律動 ＆ 速度穩定度</strong>
                <div class="mir-val">${escapeHtml(g.drumPatternZh || "-")}</div>
                <div class="mir-sub">穩定度 ${g.tempoStabilityPct || 0}%（${escapeHtml(g.tempoFeelTag || "-")}）｜搖擺 ${g.swingPct || 50}%｜${escapeHtml(g.hihatFeelEn || "")}</div>
                ${g.stepsPerBar === 16 ? mkRow("Kick", g.kick16, "on-k") + mkRow("Snr", g.snare16, "on-s") + mkRow("Hat", g.hat16, "on-h") : ""}
              </div>
              <div class="mir-card">
                <strong>三頻段立體聲像 ＆ SSM 曲式</strong>
                <div class="mir-val">曲式群組：${escapeHtml(lm.ssmFormString || "—")}</div>
                <div class="mir-sub">${sp.isStereo ? `立體聲寬度 低 ${Math.round((sp.lowStereoWidth ?? sp.stereoWidth) * 100)}% / 中 ${Math.round((sp.midStereoWidth ?? sp.stereoWidth) * 100)}% / 高 ${Math.round((sp.highStereoWidth ?? sp.stereoWidth) * 100)}%｜人聲置中 ${Math.round((sp.vocalCenterFocus || 0.7) * 100)}%` : "單聲道音訊"}｜${lm.usedWorker ? "背景 Web Worker 零卡頓完成" : "主執行緒備援完成"}</div>
              </div>
            </div>`;
          })() : ""}
          <div class="alert neutral" style="margin-bottom:14px;">
            <div><strong>調性候選 Top 3（Krumhansl-Schmuckler）：</strong>
              <span class="key-cand-strip">${(state.localMeta.keyTop3 || []).map((k, i) => `<span class="chip">${i === 0 ? "★ " : ""}${escapeHtml(k.name)} (${k.score})</span>`).join("")}</span>
            </div>
            <div class="kpi-sub">平均 RMS ${state.localMeta.avgRmsDb} dBFS｜峰值 ${state.localMeta.peakDb} dBFS｜Crest Factor ${state.localMeta.crestFactorDb} dB｜動態跨度 ${state.localMeta.dynamicRangeDb} dB｜質心 ${state.localMeta.specStats.spectralCentroidHz} Hz｜滾降 ${state.localMeta.specStats.spectralRolloffHz} Hz｜平坦度 ${state.localMeta.specStats.spectralFlatness}${state.localMeta.specStats.isStereo ? `｜立體聲寬度 ${Math.round(state.localMeta.specStats.stereoWidth * 100)}%` : "｜單聲道"}</div>
            ${state.localMeta.tempoShifts?.length ? `<div class="kpi-sub"><strong>逐段局部變速偵測：</strong>${escapeHtml(state.localMeta.tempoShifts.join("；"))}</div>` : ""}
            ${state.localMeta.keyModulations?.length ? `<div class="kpi-sub"><strong>逐段疑似轉調偵測：</strong>${escapeHtml(state.localMeta.keyModulations.join("；"))}</div>` : ""}
          </div>` : ""}
        `;
        if(deepAnalysis.trim()) $("tab-overview").insertAdjacentHTML("beforeend",
          `<details class="analysisFold" id="deep5"><summary>深度聲學分析 · 頻譜、調性與律動</summary>${deepAnalysis}</details>`);
        const arrangementPanel = `<details class="analysisFold" id="arrange5">
          <summary>樂器編制、演奏與混音</summary>
          <div class="inst-grid">
            ${coreInst.length ? coreInst.map((i) => `
              <div class="inst-card">
                <div><strong>${escapeHtml(i.name_zh)}</strong> <span class="hint">(${escapeHtml(i.name_en)})</span></div>
                <div class="hint" style="margin-top:3px;">角色：${escapeHtml(i.role)}｜手法：${escapeHtml(i.playing_style)}</div>
                <div class="hint">音色：${escapeHtml(i.timbre_note)}</div>
                <div class="hint">段落：${escapeHtml((i.active_sections || []).join(", "))}</div>
              </div>`).join("") : `<div class="hint">尚無樂器資料</div>`}
          </div>
          <div class="alert neutral" style="margin-bottom:14px;">
            <div><strong>鼓組律動：</strong>${escapeHtml(inst.percussion_groove)}</div>
            <div><strong>低音線條：</strong>${escapeHtml(inst.bass_behavior)}</div>
            <div><strong>人聲製作：</strong>${escapeHtml(inst.vocal_production_profile)}</div>
            <div><strong>空間與音效：</strong>${escapeHtml(inst.mix_and_space_impression)}${inst.non_speech_sfx?.length ? `｜SFX：${escapeHtml(inst.non_speech_sfx.join(", "))}` : ""}</div>
            ${inst.harmonic_progression_feel ? `<div><strong>和聲進行感：</strong>${escapeHtml(inst.harmonic_progression_feel)}</div>` : ""}
            ${inst.micro_groove_pattern ? `<div><strong>微律動型態：</strong>${escapeHtml(inst.micro_groove_pattern)}</div>` : ""}
            ${inst.melodic_contour ? `<div><strong>主旋律輪廓：</strong>${escapeHtml(inst.melodic_contour)}</div>` : ""}
            ${inst.mix_depth_layering ? `<div><strong>音場前後景分層：</strong>${escapeHtml(inst.mix_depth_layering)}</div>` : ""}
            ${inst.vocal_register_shift ? `<div><strong>唱腔／表情動態轉換：</strong>${escapeHtml(inst.vocal_register_shift)}</div>` : ""}
            ${inst.vocal_technique_detail ? `<div><strong>細部演唱／演奏技法（Pro）：</strong>${escapeHtml(inst.vocal_technique_detail)}</div>` : ""}
            ${inst.mastering_and_reverb_profile ? `<div><strong>母帶殘響與年代質感（Pro）：</strong>${escapeHtml(inst.mastering_and_reverb_profile)}</div>` : ""}
          </div>

        </details>`;
        $("lyricSource5").innerHTML = `
          <div class="alert neutral" style="margin-bottom:10px;">
            <div><strong>語系：</strong>${escapeHtml(lb.primary_language)} ${lb.secondary_languages?.length ? `（次要：${escapeHtml(lb.secondary_languages.join(", "))}）` : ""}｜${escapeHtml(lb.code_switching_note_zh)}</div>
            <div><strong>主題與 Hook 概念：</strong>${escapeHtml(lb.theme_summary_zh)}；${escapeHtml(lb.hook_concept_zh)}</div>
            <div><strong>整體押韻策略：</strong>${escapeHtml(lb.rhyme_pattern_overall)}</div>
          </div>
          ${skelSecs.map((ss) => `
            <div class="copy-block">
              <div class="copy-head"><strong>${escapeHtml(ss.section_label)}（韻腳：${escapeHtml(ss.rhyme_scheme)}｜密度：${escapeHtml(ss.syllable_density)}）</strong></div>
              <div class="hint" style="margin-bottom:6px;">氣口咬字：${escapeHtml(ss.delivery_feel)}</div>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>句</th><th>字／音節</th><th>韻母提示</th><th>切分</th><th>敘事功能</th></tr></thead>
                  <tbody>
                    ${(ss.lines || []).map((ln) => `
                      <tr>
                        <td>${escapeHtml(ln.line_no)}</td>
                        <td>${escapeHtml(ln.char_or_syllable_count)}</td>
                        <td style="font-family:var(--mono)">${escapeHtml(ln.end_rhyme_vowel_hint)}</td>
                        <td>${escapeHtml(ln.phrasing_note)}</td>
                        <td>${escapeHtml(ln.imagery_function_zh)}</td>
                      </tr>`).join("")}
                  </tbody>
                </table>
              </div>
            </div>`).join("") || `<div class="hint">尚無逐段音樂架構資料</div>`}
        `;
        $("lyricPanel5").hidden=false;

        const fidelityPromptText = buildMaxFidelityRecreationPrompt(data, state.fidelityPromptTarget);
        const fTgt = state.fidelityPromptTarget || "both";
        const fLyricCtx = getFidelityUserLyricsContext();
        const fLyricUi = renderFidelityLyricsStatusBadgeInfo(fLyricCtx);
        const fResolved = resolveFidelityLanguageAndMode(data);
        const fPreAnchor = precompileSunoGoldenAnchor(data, data === DEMO_RESULT ? null : state.localMeta, fResolved);


        const canDirectApi = state.tier !== "no_key" && Boolean(state.apiKey.trim());
        (els.tabSunoFields || $("tab-suno-fields")).innerHTML = `
          <div class="fidelity-prompt-card">
            <div class="fidelity-prompt-kicker">${hasReference(data)?referenceLabel(data)+' 原曲編曲 · 三種描述重點':'原曲分析參考 · 三種編曲方向'}</div>
            <div class="fidelity-prompt-head">
              <div class="fidelity-prompt-title">
                <span>${hasReference(data)?'原曲細節指令':'AI 風格參考指令'}</span>
                <span id="fidelityPromptLen" class="char-count">${fidelityPromptText.length.toLocaleString()} 字元</span>
              </div>
              <div class="fidelity-prompt-actions">
                <div class="fidelity-seg" role="group" aria-label="切換高還原 Prompt 目標 AI">
                  <button type="button" class="fidelity-seg-btn${fTgt === "both" ? " active" : ""}" data-fidelity-target="both">雙平台通用</button>
                  <button type="button" class="fidelity-seg-btn${fTgt === "chatgpt" ? " active" : ""}" data-fidelity-target="chatgpt">ChatGPT 版</button>
                  <button type="button" class="fidelity-seg-btn${fTgt === "gemini" ? " active" : ""}" data-fidelity-target="gemini">Gemini 版</button>
                </div>
                <button type="button" class="sm fidelity-copy-btn" data-action="copy-fidelity-prompt">複製風格指令</button>
                <button type="button" id="fidelityDirectBtn" class="sm soft-accent" data-action="run-fidelity-direct" title="${canDirectApi ? `直接使用 ${state.modelId} 於本頁 SSE 直出 Track A/B/C 還原包` : "請先於步驟 1 輸入免費／付費 Gemini API Key"}">送交 Gemini 生成三方案</button>
                <button type="button" class="sm" data-action="download-fidelity-prompt">下載 .txt</button>
              </div>
            </div>
            <div class="hint" style="margin-bottom:8px;">本區依原曲報告與下方的帶詞設定生成，四欄快照只套用於上方對話指令包。複製與下載在本機完成。直接生成會送出文字至 Gemini，可能依方案計費。生成方案共用歌名、歌詞及排除詞，草稿則各自保存。</div>
            <div class="bar5"><span id="model54"></span>
            <label>輸出上限<select id="capF54"><option>4096</option><option>8192</option><option selected>16384</option></select></label>
            <label>最多額外請求<select id="retryF54"><option>0</option><option>1</option><option>2</option><option>3</option></select></label>
            <button type="button" id="cancelF54" disabled>取消生成</button></div>
            <div class="fidelity-anchor-strip">
              <div class="fidelity-anchor-head">
                <strong>★ 核心風格骨幹（<span id="anchorLen54">${fPreAnchor.anchorLen}</span> 字元）與 Exclude</strong>
                <div class="nb-item-actions">
                  <button type="button" class="suno-mini-btn copy-trigger" data-copy-id54="fidelityAnchorPreview">複製骨幹</button>
                  <button type="button" class="suno-mini-btn copy-trigger" data-copy-id54="excludePreview54">複製 Exclude</button>
                </div>
              </div>
              <div id="fidelityAnchorPreview" class="fidelity-anchor-code">${escapeHtml(fPreAnchor.goldenAnchor)}</div>
              <div class="hint">動態防漂移 Exclude 候選：<code id="excludePreview54">${escapeHtml(fPreAnchor.dynamicExclude)}</code></div>
            </div>
            <div id="fidelityLyricsBar" class="fidelity-lyrics-bar${fLyricUi.barCls}">
              <label class="fidelity-lyrics-toggle">
                <input id="fidelityIncludeUserLyricsChk" type="checkbox"${fLyricCtx.checked ? " checked" : ""} />
                <span>帶入上方「現成歌詞配樂區」的歌詞（沿用模式 2 逐字鎖定／模式 3 輕修對拍）</span>
              </label>
              <div class="fidelity-lyrics-meta">
                <span id="fidelityLyricsStatusBadge" class="${fLyricUi.badgeCls}">${escapeHtml(fLyricUi.badgeText)}</span>
                <button type="button" class="suno-mini-btn" data-action="jump-user-lyrics">前往編輯現成歌詞</button>
              </div>
            </div>
            <div id="fidelityDirectStatus" class="nb-alchemy-status hidden"></div>
            <details id="partial54" hidden><summary>部分回覆（僅供檢查）</summary><pre class="code-out"></pre></details><div id="fidelityDirectOutWrap">${renderFidelityDirectOutputHtml()}</div>
            <pre id="fidelityPromptOut" class="code-out">${escapeHtml(fidelityPromptText)}</pre>
            ${renderBenchmarkLabHtml()}
          </div>
          <details class="analysisFold" id="sourceFields54"><summary>原曲分析參考 · 七項輸出（不隨草稿更動）</summary>
          <p class="hint">來源為目前報告。短長版字數為建議，編輯器另有字元目標。切點僅供參考。</p>
          <div class="form-grid">
          ${renderCopyBlock("原曲報告 · 英文參考歌名",(/^Untitled MIR Blueprint$/i.test(suno.title_for_suno)?'':suno.title_for_suno),{apply:'title'})}
          ${renderCopyBlock("原曲報告 · 中文參考歌名",suno.title_zh,{apply:'title'})}
          </div>
          ${renderCopyBlock("原曲報告 · Styles 短版",suno.style_short,{showLen:true,limit:200,apply:'style'})}
          ${renderCopyBlock("原曲報告 · Styles 長版",suno.style_long,{showLen:true,limit:900,apply:'style'})}
          ${renderCopyBlock("原曲報告 · Exclude Styles",suno.exclude_styles,{apply:'exclude'})}
          ${renderCopyBlock("原曲報告 · Lyrics 結構模板",suno.metatag_template,{showLen:true,apply:'words'})}
          <div class="form-grid">
            ${renderCopyBlock("原曲報告 · Extend Part 1 建議切點",suno.extend_part_1_cue)}
            ${renderCopyBlock("原曲報告 · Extend Part 2 建議銜接",suno.extend_part_2_cue)}
          </div></details>
        `;

        const cueBlocks = Array.isArray(dv.structure_cue_blocks) ? dv.structure_cue_blocks : [];
        const pureTagIdx = registerCopy((dv.pure_style_tags || []).join(", "));
        $("tab-deevid").innerHTML = `
          <button id="transfer5" class="primary">將分析結果帶入創作中心 →</button>
          ${arrangementPanel}
          <div class="deevid-usage-note" role="note"><strong>使用說明：</strong>請複製純淨風格標籤、整合提示詞與負面排除詞，並依畫面節奏搭配分欄段落指令，貼入影音配樂工具即可生成。</div>
          <div class="copy-block">
            <div class="copy-head">
              <strong>純淨風格標籤（Pure Style Tags）</strong>
              <button type="button" class="sm copy-trigger" data-copy-idx="${pureTagIdx}">複製逗號串</button>
            </div>
            <div class="chip-list">
              ${(dv.pure_style_tags || []).map((t) => `<span class="chip">${escapeHtml(t)}</span>`).join("") || `<span class="hint">無</span>`}
            </div>
          </div>
          ${renderCopyBlock("曲風與情緒純淨標籤（Genre & Mood）", dv.genre_mood_tags)}
          ${renderCopyBlock("樂器與人聲純淨標籤（Instrument & Vocal）", dv.instrument_vocal_tags)}
          ${renderCopyBlock("速度 / 拍號 / 調性", dv.bpm_key_tag)}
          ${renderCopyBlock("單框整合英文提示詞（Combined Prompt）", dv.combined_prompt_en, { showLen: true })}
          ${renderCopyBlock("負面排除標籤（Negative Tags）", dv.negative_tags)}
          <h3 class="section-subtitle" style="margin-top:12px;">分欄段落指令塊</h3>
          ${cueBlocks.map((b) => renderCopyBlock(b.section_tag, `${b.section_tag} ${b.copy_cue}`)).join("") || `<div class="hint">無</div>`}
        `;

        const excludedOk = (tc.artist_names_excluded ?? cc.artist_names_excluded) ? "是" : "否";
        $("tab-raw").innerHTML = `
          <div class="alert neutral" style="margin-bottom:12px;">
            <div><strong>分析依據層級：</strong>${escapeHtml(tc.tier_label_zh)}（<code>${escapeHtml(tc.user_api_tier)}</code>）｜模型：<code>${escapeHtml(tc.selected_model_id)}</code>｜範圍：<code>${escapeHtml(tc.audio_scope_strategy)}</code></div>
            <div><strong>操作建議：</strong>${escapeHtml(tc.tier_recommendation_zh)}</div>
            <div><strong>隱私與帳單提醒：</strong>${escapeHtml(cc.billing_privacy_warning_zh)}</div>
            <div><strong>配額與估量：</strong>${escapeHtml(cc.quota_budget_note_zh)}</div>
            <div><strong>估算信心與限制：</strong>${escapeHtml(cc.estimated_fields_note_zh)}｜${escapeHtml(cc.audio_analysis_limitations_zh)}</div>
            <div><strong>合規檢查：</strong>排除藝人名=${excludedOk}｜僅保留歌詞音樂架構=${cc.copyright_safe_skeleton_only ? "是" : "否"}</div>
          </div>
          ${renderCopyBlock("完整 JSON 輸出", JSON.stringify(data, null, 2))}
        `;

        updateSunoPackPreview();
        updateStepper();
        document.dispatchEvent(new Event("studio-update"));
        if(!state.file)els.resultsSection.scrollIntoView({ behavior: "instant", block: "start" });
      }
export { registerCopy, syncExpandPageBar, renderEmptyDashboardPlaceholders, expandPageDashboard, collapsePageDashboard, renderResults };

function compareFields54(){
  const details=$('sourceFields54')
  if(!details?.open)return
  for(const button of details.querySelectorAll('[data-field54]')){
    const k=button.dataset.field54,source=copyStore[Number(button.dataset.value54)]||''
    const current=$('w53'+k)?.value||''
    const note=button.parentElement.querySelector('[data-source-note54]')
    if(!note)continue
    note.textContent=(current===source?'　與四欄相同':current?'　與四欄不同':'　四欄尚未填寫')+
      (k==='style'?' · 目標 '+($('w53limit')?.value||'—')+' 字元':'')
  }
}
document.addEventListener('toggle',e=>{if(e.target.id==='sourceFields54')compareFields54()},true)
document.addEventListener('input',e=>{if(e.target.id?.startsWith('w53'))compareFields54()})
document.addEventListener('click',e=>{if(e.target.closest('#work53'))queueMicrotask(compareFields54)})
function evidenceView({acoustic_evidence:e,analysis_windows:windows}){
  const pulse=e.tempo_candidates?.join?.(" / ")||"";
  const key=e.key_candidates?.map?.(k=>k.name).join(" / ")||"";
  const genre=e.genre_scores?.map?.(p=>p[0]+" "+Number(p[1]).toFixed(1)).join(" · ")||"";
  const lines=Array.isArray(windows)?windows.map(w=>fmtMMSS(w.from)+" – "+fmtMMSS(w.to)+"　"+(w.bpm??"—")+" BPM · "+(w.key??"—")+" · "+w.rms_db+" dBFS · "+(w.genre??"—")):[];
  return `<div class="alert neutral"><div><strong>聲學候選</strong>　${escapeHtml(pulse)} BPM · ${escapeHtml(key)}</div>
    <div>曲風分數（非機率）　${escapeHtml(genre)}</div>
    ${e.context?"<div>用途提示　"+escapeHtml(e.context)+"</div>":""}
    ${lines.length?"<details><summary>全曲分段明細 · "+lines.length+" 段</summary>"+lines.map(s=>"<div>"+escapeHtml(s)+"</div>").join("")+"<div>各段獨立判讀。速度與調性採加權共識，音色、和弦及律動細節取代表段。</div></details>":""}
    </div>`;
}
