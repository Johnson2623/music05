
/* ========================
         9. 高效能純前端 MIR 深度音訊分析引擎 v4（local_web_audio_dsp_v4）＋ 內嵌 Blob Web Worker
            7 大核心模組：HPSS 諧波打擊分離 / A4 調音校正＋Viterbi 和弦進行 / 中置人聲＋YIN 音高樂句 /
            DP 節拍追蹤＋16 格微律動矩陣 / 樂器家族音色指紋＋三頻段立體聲 / SSM 自相似重複結構 / Blob Worker
      ======================== */
      const KS_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
      const KS_MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
      const PITCH_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
      const RELATIVE_MINOR_MAP = { C: "A minor", "C#": "Bb minor", D: "B minor", Eb: "C minor", E: "C# minor", F: "D minor", "F#": "Eb minor", G: "E minor", Ab: "F minor", A: "F# minor", Bb: "G minor", B: "Ab minor" };
      const RELATIVE_MAJOR_MAP = { C: "Eb major", "C#": "E major", D: "F major", Eb: "F# major", E: "G major", F: "Ab major", "F#": "A major", G: "Bb major", Ab: "B major", A: "C major", Bb: "C# major", B: "D major" };

      function isOfflineDspModelId(modelId) {
        const s = String(modelId || "");
        return s === "local_web_audio_dsp_v4" || s === "local_web_audio_dsp_v3" || s === "none_offline";
      }

      function yieldToUI() {
        return new Promise((resolve) => setTimeout(resolve, 0));
      }

      function clamp(val, lo, hi) {
        return Math.max(lo, Math.min(hi, val));
      }

      function pearsonCorr(x, y) {
        let mx = 0, my = 0;
        const n = x.length;
        for (let i = 0; i < n; i++) { mx += x[i]; my += y[i]; }
        mx /= n; my /= n;
        let num = 0, dx = 0, dy = 0;
        for (let i = 0; i < n; i++) {
          const a = x[i] - mx, b = y[i] - my;
          num += a * b; dx += a * a; dy += b * b;
        }
        const denom = Math.sqrt(dx * dy);
        return denom > 1e-12 ? num / denom : 0;
      }

      function cosineSim(a, b) {
        let dot = 0, na = 0, nb = 0;
        for (let i = 0; i < a.length; i++) {
          dot += a[i] * b[i];
          na += a[i] * a[i];
          nb += b[i] * b[i];
        }
        const d = Math.sqrt(na * nb);
        return d > 1e-12 ? dot / d : 0;
      }

      // 主執行緒輕量 FFT 引擎（供原生取樣率 20Hz–16kHz 六頻段與三頻段立體聲寬度掃描）
      function createFftEngine(N) {
        const half = N >> 1;
        const rev = new Uint32Array(N);
        const bits = Math.round(Math.log2(N));
        for (let i = 0; i < N; i++) {
          let r = 0, x = i;
          for (let b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; }
          rev[i] = r;
        }
        const cosTbl = new Float32Array(half);
        const sinTbl = new Float32Array(half);
        for (let i = 0; i < half; i++) {
          const ang = (-2 * Math.PI * i) / N;
          cosTbl[i] = Math.cos(ang);
          sinTbl[i] = Math.sin(ang);
        }
        const hann = new Float32Array(N);
        for (let i = 0; i < N; i++) {
          hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (N - 1)));
        }
        const re = new Float32Array(N);
        const im = new Float32Array(N);
        const mag = new Float32Array(half);

        function computeMagFromSlice(src, offset, len) {
          for (let i = 0; i < N; i++) {
            const v = i < len && offset + i < src.length ? src[offset + i] : 0;
            re[rev[i]] = v * hann[i];
            im[rev[i]] = 0;
          }
          for (let size = 2; size <= N; size <<= 1) {
            const halfSize = size >> 1;
            const step = N / size;
            for (let i = 0; i < N; i += size) {
              for (let k = 0; k < halfSize; k++) {
                const tIdx = k * step;
                const wr = cosTbl[tIdx], wi = sinTbl[tIdx];
                const p = i + k, q = p + halfSize;
                const vr = re[q] * wr - im[q] * wi;
                const vi = re[q] * wi + im[q] * wr;
                re[q] = re[p] - vr;
                im[q] = im[p] - vi;
                re[p] += vr;
                im[p] += vi;
              }
            }
          }
          for (let b = 0; b < half; b++) {
            mag[b] = Math.hypot(re[b], im[b]);
          }
          return mag;
        }

        return { N, half, computeMagFromSlice };
      }

      // 原生取樣率：6 頻段能量 + 頻譜質心/滾降/平坦度 + 3 頻段獨立立體聲寬度（Low/Mid/High）
      function extractNativeSpectrumAndStereo(audioBuf, frameCount = 96) {
        const nativeSr = audioBuf.sampleRate;
        const chCount = audioBuf.numberOfChannels;
        const ch0 = audioBuf.getChannelData(0);
        const ch1 = chCount > 1 ? audioBuf.getChannelData(1) : null;
        const total = ch0.length;
        const N = 2048;
        const fft = createFftEngine(N);
        const monoFrame = new Float32Array(N);
        const sideFrame = ch1 ? new Float32Array(N) : null;
        const magCopy = ch1 ? new Float32Array(N >> 1) : null;

        const actualFrames = Math.max(1, Math.min(frameCount, Math.floor(total / N)));
        const step = actualFrames > 1 ? Math.floor((total - N) / (actualFrames - 1)) : 0;

        const bandDefs = [
          { key: "sub", label: "超低頻", range: "20–60Hz", lo: 20, hi: 60 },
          { key: "bass", label: "低頻", range: "60–250Hz", lo: 60, hi: 250 },
          { key: "lowMid", label: "中低頻", range: "250–600Hz", lo: 250, hi: 600 },
          { key: "vocalMid", label: "人聲核心", range: "600–2.5k", lo: 600, hi: 2500 },
          { key: "presence", label: "明晰存在", range: "2.5–6k", lo: 2500, hi: 6000 },
          { key: "air", label: "空氣感", range: "6k–16k", lo: 6000, hi: Math.min(16000, nativeSr * 0.48) }
        ];
        const bandSum = new Float64Array(6);

        let centSum = 0, rollSum = 0, flatSum = 0, zcrSum = 0, validCnt = 0;
        let midSqTotal = 0, sideSqTotal = 0, vocMidSq = 0, vocSideSq = 0;
        let loMidSq = 0, loSideSq = 0, mBandMidSq = 0, mBandSideSq = 0, hiMidSq = 0, hiSideSq = 0;

        const hzPerBin = nativeSr / N;
        const loV = Math.max(1, Math.floor(300 / hzPerBin));
        const hiV = Math.min(fft.half - 1, Math.floor(3400 / hzPerBin));
        const bStart = Math.max(1, Math.floor(20 / hzPerBin));
        const bEnd = Math.min(fft.half - 1, Math.floor(Math.min(16000, nativeSr * 0.48) / hzPerBin));
        const b250 = Math.min(bEnd, Math.floor(250 / hzPerBin));
        const b2500 = Math.min(bEnd, Math.floor(2500 / hzPerBin));

        for (let f = 0; f < actualFrames; f++) {
          const off = f * step;
          let zc = 0, frameRmsSq = 0, fMidSq = 0, fSideSq = 0;
          for (let i = 0; i < N; i++) {
            const l = ch0[off + i] || 0;
            const r = ch1 ? (ch1[off + i] || 0) : l;
            const m = 0.5 * (l + r);
            const s = 0.5 * (l - r);
            monoFrame[i] = m;
            if (sideFrame) sideFrame[i] = s;
            frameRmsSq += m * m;
            fMidSq += m * m;
            fSideSq += s * s;
            if (i > 0 && ((m >= 0) !== (monoFrame[i - 1] >= 0))) zc++;
          }
          const rms = Math.sqrt(frameRmsSq / N);
          if (rms < 0.004) continue;
          validCnt++;
          midSqTotal += fMidSq;
          sideSqTotal += fSideSq;
          zcrSum += zc / N;

          const mag = fft.computeMagFromSlice(monoFrame, 0, N);
          let totalE = 0, weightedFreq = 0, logGeoSum = 0, arithSum = 0, binCnt = 0;
          for (let b = bStart; b <= bEnd; b++) {
            const freq = b * hzPerBin;
            const m = mag[b];
            const p = m * m;
            if (magCopy) magCopy[b] = p;
            totalE += p;
            weightedFreq += freq * p;
            logGeoSum += Math.log(p + 1e-12);
            arithSum += p + 1e-12;
            binCnt++;
            for (let k = 0; k < 6; k++) {
              if (freq >= bandDefs[k].lo && freq < bandDefs[k].hi) { bandSum[k] += p; break; }
            }
          }

          if (totalE > 1e-10) {
            centSum += weightedFreq / totalE;
            let cum = 0;
            const tgt = totalE * 0.85;
            let rollF = bEnd * hzPerBin;
            for (let b = bStart; b <= bEnd; b++) {
              cum += mag[b] * mag[b];
              if (cum >= tgt) { rollF = b * hzPerBin; break; }
            }
            rollSum += rollF;
            flatSum += clamp(Math.exp(logGeoSum / Math.max(1, binCnt)) / (arithSum / Math.max(1, binCnt)), 0, 1);
          }

          if (sideFrame && magCopy) {
            const sMag = fft.computeMagFromSlice(sideFrame, 0, N);
            for (let b = bStart; b <= bEnd; b++) {
              const mp = magCopy[b];
              const sp = sMag[b] * sMag[b];
              if (b >= loV && b <= hiV) { vocMidSq += mp; vocSideSq += sp; }
              if (b <= b250) { loMidSq += mp; loSideSq += sp; }
              else if (b <= b2500) { mBandMidSq += mp; mBandSideSq += sp; }
              else { hiMidSq += mp; hiSideSq += sp; }
            }
          }
        }

        const totalBandE = bandSum.reduce((a, b) => a + b, 0) || 1;
        const bands = bandDefs.map((d, i) => ({
          key: d.key,
          label: d.label,
          range: d.range,
          ratio: Number(((bandSum[i] / totalBandE) * 100).toFixed(1))
        }));

        const isStereo = chCount >= 2;
        const calcWidth = (mSq, sSq) => {
          if (!isStereo) return 0;
          const mr = Math.sqrt(mSq), sr = Math.sqrt(sSq);
          return Number(clamp((sr / Math.max(1e-6, mr + sr)) * 2.1, 0, 1).toFixed(2));
        };
        const stereoWidth = calcWidth(midSqTotal, sideSqTotal);
        const lowStereoWidth = calcWidth(loMidSq, loSideSq);
        const midStereoWidth = calcWidth(mBandMidSq, mBandSideSq);
        const highStereoWidth = calcWidth(hiMidSq, hiSideSq);
        const vocalCenterFocus = isStereo ? Number(clamp(vocMidSq / Math.max(1e-6, vocMidSq + vocSideSq * 2.0), 0, 1).toFixed(2)) : 0.7;

        return {
          isStereo,
          stereoWidth,
          lowStereoWidth,
          midStereoWidth,
          highStereoWidth,
          vocalCenterFocus,
          bands,
          spectralCentroidHz: Math.round(centSum / Math.max(1, validCnt)),
          spectralRolloffHz: Math.round(rollSum / Math.max(1, validCnt)),
          spectralFlatness: Number((flatSum / Math.max(1, validCnt)).toFixed(3)),
          zcr: Number((zcrSum / Math.max(1, validCnt)).toFixed(3))
        };
      }

      // 降採樣為 ~11,025 Hz 的 Mid 與 Side 聲道（供 Blob Web Worker 執行 HPSS / YIN / Viterbi / SSM）
      function decimateToMidSideAnalysis(audioBuf, targetSr = 11025, maxSec = Infinity) {
        const nativeSr = audioBuf.sampleRate;
        const chCount = audioBuf.numberOfChannels;
        const ch0 = audioBuf.getChannelData(0);
        const ch1 = chCount > 1 ? audioBuf.getChannelData(1) : null;
        const capSamples = Math.min(ch0.length, Math.floor(maxSec * nativeSr));
        const ratio = Math.max(1, Math.floor(nativeSr / targetSr));
        const outSr = nativeSr / ratio;
        const outLen = Math.floor(capSamples / ratio);
        const mid = new Float32Array(outLen);
        const side = ch1 ? new Float32Array(outLen) : null;
        const inv = ch1 ? 0.5 / ratio : 1 / ratio;

        for (let i = 0; i < outLen; i++) {
          let sumM = 0, sumS = 0;
          const base = i * ratio;
          if (ch1) {
            for (let k = 0; k < ratio; k++) {
              const l = ch0[base + k], r = ch1[base + k];
              sumM += l + r;
              sumS += l - r;
            }
            mid[i] = sumM * inv;
            side[i] = sumS * inv;
          } else {
            for (let k = 0; k < ratio; k++) sumM += ch0[base + k];
            mid[i] = sumM * inv;
          }
        }
        return { mid, side, sr: outSr, capped: capSamples < ch0.length };
      }
export { PITCH_NAMES, RELATIVE_MINOR_MAP, RELATIVE_MAJOR_MAP, isOfflineDspModelId, yieldToUI, clamp, pearsonCorr, cosineSim, extractNativeSpectrumAndStereo, decimateToMidSideAnalysis };
