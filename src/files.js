import {openPcm} from './pcm.js';
import { API_TIER_OPTIONS } from './config.js';
import { els, state, dspCache, DSP_CACHE_MAX } from './state.js';
import { escapeHtml, fmtMMSS, fmtMB, showToast, setStatus, hideStatus } from './utils.js';
import { updateModelHint, updateRouteBadge } from './routing.js';
import { analyzeAudioBufferCore } from './worker.js';
import { markInvalid,startScan, finishScan, identify, validateSound, prepareReview } from './review.js';
import { buildOfflineSkeletonResult } from './offline.js';
import { renderResults } from './dashboard.js';
async function inspectAudioLocally(file) {
        const ctrl = startScan();
        const signal = ctrl.signal;
        const fp = await identify(file,signal);
        if(signal.aborted)return;





        state.fileFingerprint = fp;
        state.localMeta = null;
        els.localEnergyBars.classList.add("hidden");

        if (state.audioObjectUrl) {
          try { URL.revokeObjectURL(state.audioObjectUrl); } catch {}
        }
        try {
          state.audioObjectUrl = URL.createObjectURL(file);
          els.audioPreviewPlayer.src = state.audioObjectUrl;
          els.audioPreviewBox.classList.remove("hidden");
          els.nowPlayingSection.textContent = "目前段落：準備試聽";
        } catch {
          els.audioPreviewBox.classList.add("hidden");
        }

        if (dspCache.has(fp)) {
          state.localMeta = dspCache.get(fp);
          finishScan();
          renderLocalAnalysisPreview(file, state.localMeta);
          prepareReview(state.localMeta);
          if (state.tier === "no_key") renderResults(buildOfflineSkeletonResult());
          showToast(`已從快取載入聲學分析（${state.localMeta.elapsedMs} ms）`);
          return;
        }

        const pcm=await openPcm(file);
        if(signal.aborted)return;
        if (!pcm && file.size > 150 * 1024 * 1024) {
          renderFileMeta(file, null, "檔案超過 150 MB，略過本機深度解碼（請直接走 Files API）");
          finishScan("本機無法分析，可更換音檔或選擇雲端模式");
          return;
        }

        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) {
          renderFileMeta(file, null, "此瀏覽器不支援 Web Audio 解碼");
          finishScan("本機無法分析，可更換音檔或選擇雲端模式");
          return;
        }

        setStatus("正在解碼音訊檔案（本機離線處理，不上傳外部）...", 12);
        const ctx = new AudioCtx();
        let audioBuf = null;
        try {
          if(!pcm){
          const buf = await file.arrayBuffer();
          signal.throwIfAborted();
          audioBuf = await ctx.decodeAudioData(buf);
          ctx.close().catch(() => {});

          signal.throwIfAborted();
          await validateSound(audioBuf,signal);
          }else{audioBuf=pcm;ctx.close().catch(()=>{});}
          const meta = await analyzeAudioBufferCore(audioBuf, (msg, pct) => !signal.aborted && setStatus(msg, pct), signal);
          audioBuf = null;
          if(signal.aborted)return;
          finishScan();

          if (dspCache.size >= DSP_CACHE_MAX) {
            const oldestKey = dspCache.keys().next().value;
            dspCache.delete(oldestKey);
          }
          dspCache.set(fp, meta);
          state.localMeta = meta;

          if (state.tier === "free_key" && meta.durationSec > API_TIER_OPTIONS.free_key.suggestSliceOverSec && state.scope === "full_track") {
            showToast("免費層省 Token 建議：可於下方護盾一鍵改用「SSM 智慧精華拼貼」");
          }
          if (state.sliceEnd > meta.durationSec && meta.durationSec > 10) {
            state.sliceEnd = Math.min(meta.durationSec, Math.max(15, state.sliceStart + 60));
            if (state.sliceStart >= state.sliceEnd) state.sliceStart = 0;
            els.sliceStartInput.value = state.sliceStart;
            els.sliceEndInput.value = state.sliceEnd;
          }

          renderLocalAnalysisPreview(file, meta);
          setStatus(`本機深度 DSP 分析完成（耗時 ${(meta.elapsedMs / 1000).toFixed(2)} 秒）`, 100);
          setTimeout(()=>{if(!signal.aborted && !state.abortCtrl)hideStatus()},900);

          prepareReview(state.localMeta);
          if (state.tier === "no_key") {
            renderResults(buildOfflineSkeletonResult());
            showToast(`離線深度分析完成（${(meta.elapsedMs / 1000).toFixed(2)} 秒）`);
          }
        } catch (err) {
          ctx.close().catch(() => {});
          if(signal.aborted)return; if(err.quality)markInvalid();finishScan(err.quality || "無法解碼，請檢查音檔");
          hideStatus();
          if(err.quality){renderFileMeta(file,null,err.quality);return}
          renderFileMeta(file, null, `此音訊格式未能於本機解碼（${err?.message || "格式不支援"}），仍可嘗試直接上傳給 API`);
        } finally {
          if(signal.aborted)return;
          updateModelHint();
          updateRouteBadge();
        }
      }

      function renderLocalAnalysisPreview(file, meta) {
        renderFileMeta(file, meta);
        const dur = Math.max(1, meta.durationSec);
        const cuts = new Set((meta.sections || []).slice(1).map((s) => s.start_sec));
        els.localEnergyBars.innerHTML = meta.bars.map((h, idx) => {
          const tSec = Math.round((idx / meta.bars.length) * dur);
          const nextTSec = Math.round(((idx + 1) / meta.bars.length) * dur);
          const hasBoundary = Array.from(cuts).some((c) => c >= tSec && c < nextTSec);
          const secMatch = (meta.sections || []).find((s) => tSec >= s.start_sec && tSec < s.end_sec);
          const tip = escapeHtml(`${fmtMMSS(tSec)} ${secMatch ? secMatch.label : ""}（點擊跳轉試聽）`);
          return `<div class="energy-bar${hasBoundary ? " sec-boundary" : ""}" data-seek-sec="${tSec}" title="${tip}" style="height:${h}%"></div>`;
        }).join("");
        els.localEnergyBars.classList.remove("hidden");
      }

      function renderFileMeta(file, meta, extraNote = "") {
        els.fileMetaBox.classList.remove("hidden");
        const parts = [
          `<span class="meta-item">檔名：<strong>${escapeHtml(file.name)}</strong></span>`,
          `<span class="meta-item">大小：<strong>${fmtMB(file.size)}</strong></span>`,
          `<span class="meta-item">MIME：<strong>${escapeHtml(state.mimeType)}</strong></span>`
        ];
        if (meta) {
          if(meta.loudness?.integrated_lufs!=null)parts.push(`<span class="meta-item">整曲響度：<strong>${meta.loudness.integrated_lufs} LUFS</strong></span>`);
          const altTxt = [meta.altBpmHalf ? `半拍 ${meta.altBpmHalf}` : "", meta.altBpmDouble ? `倍拍 ${meta.altBpmDouble}` : ""].filter(Boolean).join("/");
          parts.push(`<span class="meta-item">長度：<strong>${fmtMMSS(meta.durationSec)}</strong></span>`);
          if(meta.manualTempo) parts.push("<span>速度（手動） "+escapeHtml(String(meta.estBpm))+"</span>"); else if(meta.tempoConfidence<35) parts.push("<span>速度待確認（評分低於 35）</span>"); else           parts.push(`<span class="meta-item">BPM：<strong>~${meta.estBpm}</strong>（信心 ${meta.tempoConfidence}%${altTxt ? `｜${altTxt}` : ""}）</span>`);
          if(meta.manualKey) parts.push("<span>調性（手動） "+escapeHtml(String(meta.estKey))+"</span>"); else if(meta.keyConfidence<35) parts.push("<span>調性待確認（評分低於 35）</span>"); else           parts.push(`<span class="meta-item">調性：<strong>${escapeHtml(meta.estKey)}</strong>（信心 ${meta.keyConfidence}%${meta.tuning ? `｜A4≈${meta.tuning.refA4Hz}Hz` : ""}）</span>`);
          parts.push(`<span class="meta-item">拍號：<strong>${escapeHtml(meta.meter)}</strong></span>`);
          if (meta.chords?.topProgression) {
            parts.push(`<span class="meta-item">和弦循環：<strong>${escapeHtml(meta.chords.topProgression)}</strong></span>`);
          }
          if (meta.groove?.drumPatternZh) {
            parts.push(`<span class="meta-item">律動：<strong>${escapeHtml(meta.groove.drumPatternZh)}</strong></span>`);
          }
          if (meta.vocalMir?.pitchLowNote && meta.vocalMir.pitchLowNote !== "-") {
            parts.push(`<span class="meta-item">主旋律音域：<strong>${escapeHtml(meta.vocalMir.pitchRangeStr)}</strong>（${escapeHtml(meta.vocalMir.autoVocalLabelZh)}）</span>`);
          }
          if (meta.hpss) {
            parts.push(`<span class="meta-item">HPSS：<strong>諧波 ${Math.round(meta.hpss.harmonicRatio * 100)}% / 打擊 ${Math.round(meta.hpss.percussiveRatio * 100)}%</strong></span>`);
          }
          parts.push(`<span class="meta-item">動態 Crest：<strong>${meta.crestFactorDb} dB</strong></span>`);
          parts.push(`<span class="meta-item">SSM 段落：<strong>${meta.sections?.length || 0} 段${meta.ssmFormString ? `（${escapeHtml(meta.ssmFormString)}）` : ""}</strong></span>`);
          parts.push(`<span class="meta-item ok-text">v4 ${meta.usedWorker ? "Worker" : "主執行緒"}耗時：<strong>${(meta.elapsedMs / 1000).toFixed(2)}s</strong></span>`);
        }
        if (extraNote) {
          parts.push(`<span class="meta-item warn-text">${escapeHtml(extraNote)}</span>`);
        }
        els.fileMetaBox.innerHTML = parts.join("");
      }
export { inspectAudioLocally, renderLocalAnalysisPreview, renderFileMeta };
