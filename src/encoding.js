import { INLINE_SAFE_LIMIT_BYTES } from './config.js';
import { fmtMMSS } from './utils.js';
import { planSmartSsmMontage } from './preferences.js';
import { clamp } from './spectrum.js';
function encodeMono16BitWav(float32Samples, sampleRate) {
        const buffer = new ArrayBuffer(44 + float32Samples.length * 2);
        const view = new DataView(buffer);
        const writeStr = (offset, str) => {
          for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
        };
        writeStr(0, "RIFF");
        view.setUint32(4, 36 + float32Samples.length * 2, true);
        writeStr(8, "WAVE");
        writeStr(12, "fmt ");
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        writeStr(36, "data");
        view.setUint32(40, float32Samples.length * 2, true);

        let offset = 44;
        for (let i = 0; i < float32Samples.length; i++, offset += 2) {
          const s = Math.max(-1, Math.min(1, float32Samples[i]));
          view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        }
        return new Blob([buffer], { type: "audio/wav" });
      }

      async function sliceAudioToWavBlob(file, startSec, endSec) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!AudioCtx || !OfflineCtx) return null;

        const ctx = new AudioCtx();
        try {
          const rawBuf = await file.arrayBuffer();
          const decoded = await ctx.decodeAudioData(rawBuf);
          const safeStart = Math.max(0, Math.min(decoded.duration - 1, startSec));
          const safeEnd = Math.max(safeStart + 1, Math.min(decoded.duration, endSec));
          const clipDur = safeEnd - safeStart;
          const targetSr = 16000;
          const offline = new OfflineCtx(1, Math.ceil(clipDur * targetSr), targetSr);
          const src = offline.createBufferSource();
          src.buffer = decoded;
          src.connect(offline.destination);
          src.start(0, safeStart, clipDur);
          const rendered = await offline.startRendering();
          return {
            blob: encodeMono16BitWav(rendered.getChannelData(0), targetSr),
            mimeType: "audio/wav",
            name: `slice_${Math.round(safeStart)}s_${Math.round(safeEnd)}s.wav`,
            startSec: safeStart,
            endSec: safeEnd
          };
        } finally {
          ctx.close().catch(() => {});
        }
      }

      // SSM 智慧多段精華拼貼 WAV 產生器（含頭尾靜音裁切、30ms 邊緣淡入淡出、0.25s 段落間隔）
      async function buildSmartSsmMontageWavBlob(file, localMeta) {
        const plan = planSmartSsmMontage(localMeta, 90);
        if (!plan || !plan.needed) return null;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!AudioCtx || !OfflineCtx) return null;

        const ctx = new AudioCtx();
        try {
          const rawBuf = await file.arrayBuffer();
          const decoded = await ctx.decodeAudioData(rawBuf);
          const targetSr = 16000;
          const gapSamples = Math.round(0.25 * targetSr);
          const fadeSamples = Math.round(0.03 * targetSr);

          const clipArrays = [];
          const actualSegments = [];
          let cursorSec = 0;

          for (let i = 0; i < plan.segments.length; i++) {
            const g = plan.segments[i];
            let s0 = clamp(g.origStart, 0, Math.max(0, decoded.duration - 1));
            let s1 = clamp(g.origEnd, s0 + 1.5, decoded.duration);
            const clipDur = s1 - s0;
            const offline = new OfflineCtx(1, Math.max(1600, Math.ceil(clipDur * targetSr)), targetSr);
            const src = offline.createBufferSource();
            src.buffer = decoded;
            src.connect(offline.destination);
            src.start(0, s0, clipDur);
            const rendered = await offline.startRendering();
            let ch = rendered.getChannelData(0);

            // 首段裁去前導靜音，尾段裁去尾端靜音（RMS < 0.008）
            let trimStart = 0, trimEnd = ch.length;
            const win = 800; // 50ms
            if (i === 0) {
              while (trimStart + win < trimEnd - targetSr * 2) {
                let sq = 0;
                for (let k = trimStart; k < trimStart + win; k += 4) sq += ch[k] * ch[k];
                if (Math.sqrt(sq / (win / 4)) >= 0.008) break;
                trimStart += win;
              }
            }
            if (i === plan.segments.length - 1) {
              while (trimEnd - win > trimStart + targetSr * 2) {
                let sq = 0;
                for (let k = trimEnd - win; k < trimEnd; k += 4) sq += ch[k] * ch[k];
                if (Math.sqrt(sq / (win / 4)) >= 0.008) break;
                trimEnd -= win;
              }
            }

            const sliced = new Float32Array(trimEnd - trimStart);
            sliced.set(ch.subarray(trimStart, trimEnd));
            const fLen = Math.min(fadeSamples, sliced.length >> 2);
            for (let k = 0; k < fLen; k++) {
              const gain = k / Math.max(1, fLen);
              sliced[k] *= gain;
              sliced[sliced.length - 1 - k] *= gain;
            }
            clipArrays.push(sliced);

            const adjOrigStart = Number((s0 + trimStart / targetSr).toFixed(1));
            const adjOrigEnd = Number((s0 + trimEnd / targetSr).toFixed(1));
            const mDur = sliced.length / targetSr;
            actualSegments.push({
              origStart: adjOrigStart,
              origEnd: adjOrigEnd,
              montageStart: Number(cursorSec.toFixed(2)),
              montageEnd: Number((cursorSec + mDur).toFixed(2)),
              label: g.label,
              repeatGroup: g.repeatGroup
            });
            cursorSec += mDur + (i < plan.segments.length - 1 ? 0.25 : 0);
          }

          const totalSamples = clipArrays.reduce((acc, a) => acc + a.length, 0) + Math.max(0, clipArrays.length - 1) * gapSamples;
          const merged = new Float32Array(totalSamples);
          let off = 0;
          for (let i = 0; i < clipArrays.length; i++) {
            merged.set(clipArrays[i], off);
            off += clipArrays[i].length + gapSamples;
          }

          const totalMontageSec = Math.max(1, Math.round(merged.length / targetSr));
          const origDur = Math.max(1, Math.round(decoded.duration));
          const savedPct = Math.max(0, Math.round(((origDur - totalMontageSec) / origDur) * 100));
          const mapLine = actualSegments
            .map((g) => `M${fmtMMSS(g.montageStart)}-${fmtMMSS(g.montageEnd)}<=O${fmtMMSS(g.origStart)}-${fmtMMSS(g.origEnd)}[${g.label}]`)
            .join(";");

          return {
            blob: encodeMono16BitWav(merged, targetSr),
            mimeType: "audio/wav",
            name: `ssm_montage_${totalMontageSec}s.wav`,
            totalMontageSec,
            origDurationSec: origDur,
            savedPct,
            segments: actualSegments,
            mapLine
          };
        } finally {
          ctx.close().catch(() => {});
        }
      }

      // 模組 4：付費層全曲無損頭尾靜音裁切 ＋ 超過 14.5 MB 大檔 24 kHz 單聲道 WAV 預縮快傳
      async function preparePaidFullTrackAudio(file, localMeta) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!AudioCtx || !OfflineCtx) return null;

        const isLargeFile = file.size > INLINE_SAFE_LIMIT_BYTES;
        const ctx = new AudioCtx();
        try {
          const rawBuf = await file.arrayBuffer();
          const decoded = await ctx.decodeAudioData(rawBuf);
          const sr = decoded.sampleRate;
          const ch0 = decoded.getChannelData(0);
          const ch1 = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : null;
          const totalSamples = ch0.length;
          const win = Math.max(256, Math.round(sr * 0.05)); // 50ms 視窗
          const rmsThr = 0.006;

          let leadIdx = 0;
          while (leadIdx + win < totalSamples - sr * 3) {
            let sq = 0, cnt = 0;
            for (let i = leadIdx; i < leadIdx + win; i += 8) {
              const v = ch1 ? 0.5 * (ch0[i] + ch1[i]) : ch0[i];
              sq += v * v; cnt++;
            }
            if (Math.sqrt(sq / Math.max(1, cnt)) >= rmsThr) break;
            leadIdx += win;
          }
          let tailIdx = totalSamples;
          while (tailIdx - win > leadIdx + sr * 3) {
            let sq = 0, cnt = 0;
            for (let i = tailIdx - win; i < tailIdx; i += 8) {
              const v = ch1 ? 0.5 * (ch0[i] + ch1[i]) : ch0[i];
              sq += v * v; cnt++;
            }
            if (Math.sqrt(sq / Math.max(1, cnt)) >= rmsThr) break;
            tailIdx -= win;
          }

          // 保留 0.15 秒安全緩衝，確保完全不切到起音或殘響尾韻
          const pad = Math.round(sr * 0.15);
          const safeStartSec = Math.max(0, (leadIdx - pad) / sr);
          const safeEndSec = Math.min(decoded.duration, (tailIdx + pad) / sr);
          const trimLeadSec = Number(safeStartSec.toFixed(2));
          const trimTailSec = Number(Math.max(0, decoded.duration - safeEndSec).toFixed(2));
          const totalTrimmedSec = trimLeadSec + trimTailSec;
          const clipDur = Math.max(1, safeEndSec - safeStartSec);

          // 小檔若頭尾靜音不足 3 秒，直接保留原始壓縮檔（避免轉 WAV 反而變大）
          if (!isLargeFile && totalTrimmedSec < 3.0) {
            return null;
          }

          // 大檔優先 24 kHz 單聲道 WAV（若仍 >14.5MB 則降為 16 kHz），確保直走 inlineData 略過 Files API 等待
          let targetSr = isLargeFile ? 24000 : 16000;
          if (clipDur * targetSr * 2 + 44 > INLINE_SAFE_LIMIT_BYTES) {
            targetSr = 16000;
          }
          if (!isLargeFile && clipDur * targetSr * 2 + 44 > INLINE_SAFE_LIMIT_BYTES) {
            return null;
          }

          const offline = new OfflineCtx(1, Math.ceil(clipDur * targetSr), targetSr);
          const src = offline.createBufferSource();
          src.buffer = decoded;
          src.connect(offline.destination);
          src.start(0, safeStartSec, clipDur);
          const rendered = await offline.startRendering();
          const wavBlob = encodeMono16BitWav(rendered.getChannelData(0), targetSr);

          return {
            blob: wavBlob,
            mimeType: "audio/wav",
            name: `paid_${targetSr / 1000}k_trim_${Math.round(clipDur)}s.wav`,
            targetSr,
            origDurationSec: Math.round(decoded.duration),
            trimmedDurationSec: Math.round(clipDur),
            trimLeadSec,
            trimTailSec,
            totalTrimmedSec: Number(totalTrimmedSec.toFixed(1)),
            wasLargeShrink: isLargeFile
          };
        } finally {
          ctx.close().catch(() => {});
        }
      }

      function blobToBase64(blob) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const str = String(reader.result || "");
            const idx = str.indexOf(",");
            if (idx === -1) return reject(new Error("Base64 轉換失敗"));
            resolve(str.slice(idx + 1));
          };
          reader.onerror = () => reject(new Error("讀取音檔失敗"));
          reader.readAsDataURL(blob);
        });
      }
export { sliceAudioToWavBlob, buildSmartSsmMontageWavBlob, preparePaidFullTrackAudio, blobToBase64 };
