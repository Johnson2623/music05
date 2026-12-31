
// 自包含 MIR v4 核心演算法封裝（無外部閉包依賴，可直接序列化進 Blob Web Worker 或主執行緒備援執行）
      function dspV4EngineKernel() {
        const KS_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
        const KS_MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
        const PITCH_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
        const REL_MIN = { C: "A minor", "C#": "Bb minor", D: "B minor", Eb: "C minor", E: "C# minor", F: "D minor", "F#": "Eb minor", G: "E minor", Ab: "F minor", A: "F# minor", Bb: "G minor", B: "Ab minor" };
        const REL_MAJ = { C: "Eb major", "C#": "E major", D: "F major", Eb: "F# major", E: "G major", F: "Ab major", "F#": "A major", G: "Bb major", Ab: "B major", A: "C major", Bb: "C# major", B: "D major" };
        const ROMAN_MAJ = ["I", "bII", "II", "bIII", "III", "IV", "#IV", "V", "bVI", "VI", "bVII", "VII"];
        const ROMAN_MIN = ["i", "bii", "ii", "biii", "iii", "iv", "#iv", "v", "bvi", "vi", "bvii", "vii"];
        const MAJ_SCALE = [0, 2, 4, 5, 7, 9, 11];
        const MIN_SCALE = [0, 2, 3, 5, 7, 8, 10];

        const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
        const fmtMMSS = (sec) => {
          const s = Math.max(0, Math.round(Number(sec) || 0));
          return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
        };
        const midiToNote = (m) => {
          const r = Math.round(m);
          const pc = ((r % 12) + 12) % 12;
          const oct = Math.floor(r / 12) - 1;
          return PITCH_NAMES[pc] + oct;
        };
        const pearson = (x, y) => {
          let mx = 0, my = 0;
          const n = x.length;
          for (let i = 0; i < n; i++) { mx += x[i]; my += y[i]; }
          mx /= n; my /= n;
          let num = 0, dx = 0, dy = 0;
          for (let i = 0; i < n; i++) {
            const a = x[i] - mx, b = y[i] - my;
            num += a * b; dx += a * a; dy += b * b;
          }
          const d = Math.sqrt(dx * dy);
          return d > 1e-12 ? num / d : 0;
        };
        const cosSim = (a, b) => {
          let dot = 0, na = 0, nb = 0;
          for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
          const d = Math.sqrt(na * nb);
          return d > 1e-12 ? dot / d : 0;
        };

        // 快速 7 點中值排序網路（零記憶體配置，供 HPSS 2D 中值濾波）
        const medBuf = new Float32Array(7);
        const median7 = (v0, v1, v2, v3, v4, v5, v6) => {
          medBuf[0] = v0; medBuf[1] = v1; medBuf[2] = v2; medBuf[3] = v3;
          medBuf[4] = v4; medBuf[5] = v5; medBuf[6] = v6;
          for (let i = 1; i < 7; i++) {
            const k = medBuf[i];
            let j = i - 1;
            while (j >= 0 && medBuf[j] > k) { medBuf[j + 1] = medBuf[j]; j--; }
            medBuf[j + 1] = k;
          }
          return medBuf[3];
        };

        const createFft = (N) => {
          const half = N >> 1;
          const rev = new Uint32Array(N);
          const bits = Math.round(Math.log2(N));
          for (let i = 0; i < N; i++) {
            let r = 0, x = i;
            for (let b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; }
            rev[i] = r;
          }
          const cosT = new Float32Array(half);
          const sinT = new Float32Array(half);
          for (let i = 0; i < half; i++) {
            const ang = (-2 * Math.PI * i) / N;
            cosT[i] = Math.cos(ang); sinT[i] = Math.sin(ang);
          }
          const hann = new Float32Array(N);
          for (let i = 0; i < N; i++) hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (N - 1)));
          const re = new Float32Array(N), im = new Float32Array(N), mag = new Float32Array(half);
          const magSlice = (src, off, len) => {
            for (let i = 0; i < N; i++) {
              const v = i < len && off + i < src.length ? src[off + i] : 0;
              re[rev[i]] = v * hann[i]; im[rev[i]] = 0;
            }
            for (let size = 2; size <= N; size <<= 1) {
              const h = size >> 1, step = N / size;
              for (let i = 0; i < N; i += size) {
                for (let k = 0; k < h; k++) {
                  const ti = k * step, wr = cosT[ti], wi = sinT[ti];
                  const p = i + k, q = p + h;
                  const vr = re[q] * wr - im[q] * wi, vi = re[q] * wi + im[q] * wr;
                  re[q] = re[p] - vr; im[q] = im[p] - vi;
                  re[p] += vr; im[p] += vi;
                }
              }
            }
            for (let b = 0; b < half; b++) mag[b] = Math.hypot(re[b], im[b]);
            return mag;
          };
          return { N, half, magSlice };
        };

        // 建立 24 帶 Mel 濾波組 + 12 維 MFCC DCT-II 矩陣
        const buildMelDct = (nBins, sr, fftN) => {
          const nMels = 24;
          const hzToMel = (hz) => 2595 * Math.log10(1 + hz / 700);
          const melToHz = (mel) => 700 * (Math.pow(10, mel / 2595) - 1);
          const melLo = hzToMel(40), melHi = hzToMel(Math.min(5000, sr * 0.48));
          const pts = new Float32Array(nMels + 2);
          for (let i = 0; i < nMels + 2; i++) {
            const hz = melToHz(melLo + (i * (melHi - melLo)) / (nMels + 1));
            pts[i] = clamp(Math.floor((hz * fftN) / sr), 1, nBins - 1);
          }
          const filters = [];
          for (let m = 0; m < nMels; m++) {
            const a = pts[m], b = Math.max(a + 1, pts[m + 1]), c = Math.max(b + 1, pts[m + 2]);
            filters.push({ a, b, c });
          }
          const nMfcc = 12;
          const dct = new Float32Array(nMfcc * nMels);
          for (let k = 0; k < nMfcc; k++) {
            const cIdx = k + 1; // skip c0 energy
            for (let m = 0; m < nMels; m++) {
              dct[k * nMels + m] = Math.cos((Math.PI * cIdx * (m + 0.5)) / nMels);
            }
          }
          return { nMels, nMfcc, filters, dct };
        };

        const detectKeys24 = (chroma, peaks=chroma) => {
          const major=[5,2,3.5,2,4.5,4,2,4.5,2,3.5,1.5,4];
          const minor=[5,2,3.5,4.5,2,4,2,4.5,3.5,2,4,1.5];
          const list = [];
          for (let root = 0; root < 12; root++) {
            const rot = new Array(12);
            for (let i = 0; i < 12; i++) rot[i] = chroma[(i + root) % 12];
            const ksM=pearson(rot,KS_MAJOR),ksN=pearson(rot,KS_MINOR);
            const other=rot.map((_,i)=>peaks[(i+root)%12]);
            const altM=pearson(other,major),altN=pearson(other,minor);
            const rm=.6*ksM+.4*altM,rn=.6*ksN+.4*altN;
            const p = PITCH_NAMES[root];
            list.push({ name: p + " major", root: p, rootIdx: root, mode: "major", ks:ksM,alternative:altM,corr: rm, relative: REL_MIN[p] });
            list.push({ name: p + " minor", root: p, rootIdx: root, mode: "minor", ks:ksN,alternative:altN,corr: rn, relative: REL_MAJ[p] });
          }
          list.sort((a, b) => b.corr - a.corr);
          const top = list[0], sec = list[1];
          const ks=list.reduce((a,b)=>a.ks>b.ks?a:b).name;
          const alt=list.reduce((a,b)=>a.alternative>b.alternative?a:b).name;
          const conf = Math.round((ks===alt?1:.78)*clamp(top.corr * 68 + Math.max(0, top.corr - sec.corr) * 160, 20, 98));
          return {
            best: top,ks,alt,
            confidence: conf,
            top3: list.slice(0, 3).map((k) => ({ name: k.name, mode: k.mode, score: Number(k.corr.toFixed(3)) }))
          };
        };

        // 24 組大小三和弦模板 + HMM/Viterbi 解碼
        const runViterbiChords = (chromaFrames, fps4, keyBest,bassFrames) => {
          const F = chromaFrames.length;
          if (F < 4) {
            return {
              chordSeq: [], topProgression: "", topRomanProgression: "",
              harmonicRhythmBeats: 4, chordVariety: 0, diatonicRatio: 100,
              chordColorTag: "minimal harmonic data", chordSegments: []
            };
          }
          // 24 chords (0..11 Major, 12..23 Minor)
          const templates = [];
          const chordMeta = [];
          const keyScaleSet = new Set((keyBest.mode === "major" ? MAJ_SCALE : MIN_SCALE).map((s) => (keyBest.rootIdx + s) % 12));
          for (let r = 0; r < 12; r++) {
            const tm = new Float32Array(12);
            tm[r] = 1.0; tm[(r + 4) % 12] = 0.78; tm[(r + 7) % 12] = 0.86;
            templates.push(tm);
            const diat = keyScaleSet.has(r) && keyScaleSet.has((r + 4) % 12) && keyScaleSet.has((r + 7) % 12);
            const relDeg = (r - keyBest.rootIdx + 12) % 12;
            chordMeta.push({ name: PITCH_NAMES[r], roman: ROMAN_MAJ[relDeg], root: r, mode: "major", diatonic: diat });
          }
          for (let r = 0; r < 12; r++) {
            const tn = new Float32Array(12);
            tn[r] = 1.0; tn[(r + 3) % 12] = 0.78; tn[(r + 7) % 12] = 0.86;
            templates.push(tn);
            const diat = keyScaleSet.has(r) && keyScaleSet.has((r + 3) % 12) && keyScaleSet.has((r + 7) % 12);
            const relDeg = (r - keyBest.rootIdx + 12) % 12;
            chordMeta.push({ name: PITCH_NAMES[r] + "m", roman: ROMAN_MIN[relDeg], root: r, mode: "minor", diatonic: diat });
          }

          // 3-frame smoothing (~0.75s) before Viterbi
          const smooth = new Array(F);
          for (let t = 0; t < F; t++) {
            const v = new Float32Array(12);
            let cnt = 0;
            for (let d = -1; d <= 1; d++) {
              const idx = clamp(t + d, 0, F - 1);
              const src = chromaFrames[idx];
              for (let k = 0; k < 12; k++) v[k] += src[k];
              cnt++;
            }
            for (let k = 0; k < 12; k++) v[k] /= cnt;
            smooth[t] = v;
          }

          const S = 24;
          const stayBonus = 0.14;
          const diatonicBonus = 0.045;
          const dpPrev = new Float32Array(S);
          const dpCur = new Float32Array(S);
          const backPtr = new Uint8Array(F * S);

          for (let s = 0; s < S; s++) {
            dpPrev[s] = cosSim(smooth[0], templates[s]) + (chordMeta[s].diatonic ? diatonicBonus : 0);
          }
          for (let t = 1; t < F; t++) {
            let bestPrevIdx = 0, bestPrevVal = -1e9;
            for (let s = 0; s < S; s++) {
              if (dpPrev[s] > bestPrevVal) { bestPrevVal = dpPrev[s]; bestPrevIdx = s; }
            }
            const cf = smooth[t];
            for (let s = 0; s < S; s++) {
              const emit = cosSim(cf, templates[s]) + .085*bassFrames[t][s%12] + (chordMeta[s].diatonic ? diatonicBonus : 0);
              const stayVal = dpPrev[s] + stayBonus;
              if (stayVal >= bestPrevVal) {
                dpCur[s] = stayVal + emit;
                backPtr[t * S + s] = s;
              } else {
                dpCur[s] = bestPrevVal + emit;
                backPtr[t * S + s] = bestPrevIdx;
              }
            }
            dpPrev.set(dpCur);
          }

          let bestLast = 0, bestLastVal = -1e9;
          for (let s = 0; s < S; s++) {
            if (dpPrev[s] > bestLastVal) { bestLastVal = dpPrev[s]; bestLast = s; }
          }
          const path = new Uint8Array(F);
          path[F - 1] = bestLast;
          for (let t = F - 1; t >= 1; t--) {
            path[t - 1] = backPtr[t * S + path[t]];
          }

          // Merge runs & drop ultra-short glitches (< 0.5s)
          const segs = [];
          let curC = path[0], runS = 0;
          for (let t = 1; t <= F; t++) {
            if (t === F || path[t] !== curC) {
              const dur = (t - runS) / fps4;
              if (dur >= 0.45 || segs.length === 0) {
                segs.push({ idx: curC, name: chordMeta[curC].name, roman: chordMeta[curC].roman, diatonic: chordMeta[curC].diatonic, startSec: runS / fps4, endSec: t / fps4 });
              } else if (segs.length > 0) {
                segs[segs.length - 1].endSec = t / fps4;
              }
              if (t < F) { curC = path[t]; runS = t; }
            }
          }
          // Re-merge adjacent identical chords after glitch removal
          const merged = [];
          for (const g of segs) {
            if (merged.length && merged[merged.length - 1].idx === g.idx) {
              merged[merged.length - 1].endSec = g.endSec;
            } else {
              merged.push(g);
            }
          }

          // Find most frequent 4-chord (or 3-chord) loop
          const loopCounts = new Map();
          const loopRomans = new Map();
          const win = merged.length >= 6 ? 4 : Math.min(3, merged.length);
          for (let i = 0; i <= merged.length - win; i++) {
            const slice = merged.slice(i, i + win);
            const uniq = new Set(slice.map((x) => x.name)).size;
            if (uniq < 2) continue;
            const key = slice.map((x) => x.name).join(" → ");
            const rKey = slice.map((x) => x.roman).join("–");
            loopCounts.set(key, (loopCounts.get(key) || 0) + 1);
            loopRomans.set(key, rKey);
          }
          let topProg = "", topRoman = "";
          if (loopCounts.size > 0) {
            const sorted = Array.from(loopCounts.entries()).sort((a, b) => b[1] - a[1]);
            topProg = sorted[0][0];
            topRoman = loopRomans.get(topProg) || "";
          } else if (merged.length) {
            const topC = merged.slice(0, Math.min(4, merged.length));
            topProg = topC.map((x) => x.name).join(" → ");
            topRoman = topC.map((x) => x.roman).join("–");
          }

          const uniqueChords = new Set(merged.map((x) => x.name)).size;
          const totalDur = F / fps4;
          const avgChordSec = merged.length ? totalDur / merged.length : 2.5;
          let diatDur = 0;
          for (const g of merged) { if (g.diatonic) diatDur += (g.endSec - g.startSec); }
          const diatonicRatio = Math.round(clamp((diatDur / Math.max(0.1, totalDur)) * 100, 0, 100));

          const chordColorTag = uniqueChords <= 2
            ? "minimal pedal-point / two-chord vamp harmony"
            : diatonicRatio >= 82
            ? "clean diatonic harmony (" + (topRoman || "tonal pop") + ")"
            : diatonicRatio >= 62
            ? "expressive diatonic harmony with modal/borrowed color (" + (topRoman || "mixed") + ")"
            : "rich chromatic / jazz-inflected harmonic movement (" + (topRoman || "extended") + ")";

          return {
            chordSeq: path,
            chordSegments: merged,
            topProgression: topProg,
            topRomanProgression: topRoman,
            avgChordSec: Number(avgChordSec.toFixed(2)),
            chordVariety: uniqueChords,
            diatonicRatio,
            chordColorTag
          };
        };

        // 執行完整 MIR v4 管線
        function runDspV4Pipeline(input, onProgress) {
          const report = typeof onProgress === "function" ? onProgress : () => {};
          const mid = input.mid;
          const side = input.side;
          const sr = input.sr;
          const durationSec = input.durationSec;
          const nativeSr = input.nativeSr;
          const channels = input.channels;
          const specStats = input.specStats;
          const analyzedSec = Math.max(1, Math.round(mid.length / sr));

          // 0. 響度、波形條與 32 點歸一化曲線
          let sumSq = 0, peakAbs = 0, nonzero = 0;
          for (let i = 0; i < mid.length; i += 2) {
            const v = Math.abs(mid[i]);
            if (v > peakAbs) peakAbs = v; if(v>1e-5)nonzero++;
            sumSq += v * v;
          }
          const avgRms = Math.sqrt(sumSq / Math.max(1, Math.ceil(mid.length / 2)));
          const avgRmsDb = avgRms > 1e-6 ? Number((20 * Math.log10(avgRms)).toFixed(1)) : -120;
          const peakDb = peakAbs > 1e-6 ? Number((20 * Math.log10(peakAbs)).toFixed(1)) : -120;
          const crestFactorDb = Number(clamp(peakDb - avgRmsDb, 0, 30).toFixed(1));

          const barCount = 64;
          const barStep = Math.max(1, Math.floor(mid.length / barCount));
          const rawBars = [];
          for (let b = 0; b < barCount; b++) {
            let s = 0, c = 0;
            const st = b * barStep, ed = Math.min(mid.length, st + barStep);
            const strd = Math.max(1, Math.floor((ed - st) / 500));
            for (let k = st; k < ed; k += strd) { s += mid[k] * mid[k]; c++; }
            rawBars.push(Math.sqrt(s / Math.max(1, c)));
          }
          const maxBar = Math.max(...rawBars, 0.0001);
          const bars = rawBars.map((v) => Math.max(6, Math.round((v / maxBar) * 100)));
          const curve32 = [];
          let maxCurveVal = -1, maxCurveIdx = 0;
          for (let i = 0; i < 32; i++) {
            const v = Number(((rawBars[i * 2] + rawBars[i * 2 + 1]) * 0.5 / maxBar).toFixed(4));
            curve32.push(v);
            if (v > maxCurveVal) { maxCurveVal = v; maxCurveIdx = i; }
          }
          const climaxPosRatio = Number(((maxCurveIdx + 0.5) / 32).toFixed(3));

          // =========================================================
          // 模組 1：HPSS 諧波／打擊音軌分離 ＋ MFCC ＋ 音色起音指紋
          // =========================================================
          report("v4 Worker [1/6]：執行 HPSS 諧波／打擊音軌分離與 MFCC...", 30);
          const stftN = 1024;
          const stftHop = 512;
          const stftFps = sr / stftHop;
          const nFrames = Math.max(1, Math.floor((mid.length - stftN) / stftHop) + 1);
          const hzPerBinS = sr / stftN;
          const nBins = Math.min(stftN >> 1, Math.ceil(5000 / hzPerBinS));
          const fft1 = createFft(stftN);
          const magSpec = new Float32Array(nFrames * nBins);

          for (let t = 0; t < nFrames; t++) {
            const off = t * stftHop;
            const m = fft1.magSlice(mid, off, Math.min(stftN, mid.length - off));
            const base = t * nBins;
            for (let b = 0; b < nBins; b++) magSpec[base + b] = m[b];
          }

          const melInfo = buildMelDct(nBins, sr, stftN);
          const secMfccSum = new Float64Array(analyzedSec * melInfo.nMfcc);
          const secMfccCnt = new Uint32Array(analyzedSec);
          const secHarmE = new Float64Array(analyzedSec);
          const secPercE = new Float64Array(analyzedSec);
          const frameHarmMaskAvg = new Float32Array(nFrames);

          // 調音校正直方圖（20 格，涵蓋 -50 ~ +50 cents）
          const tuneHist = new Float64Array(20);
          const bTuneLo = Math.max(2, Math.floor(130 / hzPerBinS));
          const bTuneHi = Math.min(nBins - 2, Math.floor(1500 / hzPerBinS));

          let totalHarmE = 0, totalPercE = 0;
          let harmAttackPos = 0, harmSteady = 0, sustainFrames = 0, activeHarmFrames = 0;
          let hnrRatioSum = 0, hnrCnt = 0;

          const prevHFrame = new Float32Array(nBins);
          const melLog = new Float32Array(melInfo.nMels);
          const bKickHi = Math.min(nBins - 1, Math.floor(165 / hzPerBinS));
          const bSnareHi = Math.min(nBins - 1, Math.floor(1800 / hzPerBinS));

          const pLowFrame = new Float32Array(nFrames);
          const pMidFrame = new Float32Array(nFrames);
          const pHiFrame = new Float32Array(nFrames);

          for (let t = 0; t < nFrames; t++) {
            const sec = clamp(Math.floor(t / stftFps), 0, analyzedSec - 1);
            const tM3 = Math.max(0, t - 6) * nBins;
            const tM2 = Math.max(0, t - 4) * nBins;
            const tM1 = Math.max(0, t - 2) * nBins;
            const t0 = t * nBins;
            const tP1 = Math.min(nFrames - 1, t + 2) * nBins;
            const tP2 = Math.min(nFrames - 1, t + 4) * nBins;
            const tP3 = Math.min(nFrames - 1, t + 6) * nBins;

            let fH = 0, fP = 0, fPL = 0, fPM = 0, fPH = 0;
            let fHFlux = 0, fHMax = 0, fHSum = 0;

            for (let b = 1; b < nBins; b++) {
              const mv = magSpec[t0 + b];
              const hMed = median7(
                magSpec[tM3 + b], magSpec[tM2 + b], magSpec[tM1 + b],
                mv,
                magSpec[tP1 + b], magSpec[tP2 + b], magSpec[tP3 + b]
              );
              const pMed = median7(
                magSpec[t0 + Math.max(1, b - 6)], magSpec[t0 + Math.max(1, b - 4)], magSpec[t0 + Math.max(1, b - 2)],
                mv,
                magSpec[t0 + Math.min(nBins - 1, b + 2)], magSpec[t0 + Math.min(nBins - 1, b + 4)], magSpec[t0 + Math.min(nBins - 1, b + 6)]
              );
              const h2 = hMed * hMed, p2 = pMed * pMed;
              const den = h2 + p2 + 1e-12;
              const hMask = h2 / den;
              const pMask = p2 / den;
              const hm = mv * hMask;
              const pm = mv * pMask;
              const he = hm * hm, pe = pm * pm;

              fH += he; fP += pe;
              if (b <= bKickHi) fPL += pe;
              else if (b <= bSnareHi) fPM += pe;
              else fPH += pe;

              if (t > 0 && hm > prevHFrame[b]) fHFlux += (hm - prevHFrame[b]);
              prevHFrame[b] = hm;
              if (hm > fHMax) fHMax = hm;
              fHSum += hm;

              // A4 調音偏移統計（只在強諧波峰值抽樣）
              if ((t & 3) === 0 && b >= bTuneLo && b <= bTuneHi && hMask > 0.65 && mv > 0.08) {
                const ml = magSpec[t0 + b - 1], mr = magSpec[t0 + b + 1];
                if (mv >= ml && mv >= mr) {
                  const d2 = ml - 2 * mv + mr;
                  const delta = Math.abs(d2) > 1e-9 ? clamp(0.5 * (ml - mr) / d2, -0.5, 0.5) : 0;
                  const freq = (b + delta) * hzPerBinS;
                  const midi = 12 * Math.log2(freq / 440) + 69;
                  const frac = midi - Math.round(midi); // -0.5 .. +0.5
                  const hIdx = clamp(Math.floor((frac + 0.5) * 20), 0, 19);
                  tuneHist[hIdx] += hm;
                }
              }
            }

            totalHarmE += fH;
            totalPercE += fP;
            secHarmE[sec] += fH;
            secPercE[sec] += fP;
            frameHarmMaskAvg[t] = fH / Math.max(1e-12, fH + fP);
            pLowFrame[t] = Math.log1p(20 * Math.sqrt(fPL));
            pMidFrame[t] = Math.log1p(20 * Math.sqrt(fPM));
            pHiFrame[t] = Math.log1p(20 * Math.sqrt(fPH));

            if (fHSum > 0.5) {
              activeHarmFrames++;
              harmAttackPos += fHFlux;
              harmSteady += fHSum;
              if (fHFlux / Math.max(1e-6, fHSum) < 0.22) sustainFrames++;
              const meanBin = fHSum / nBins;
              if (meanBin > 1e-6) {
                hnrRatioSum += fHMax / meanBin;
                hnrCnt++;
              }
            }

            // MFCC (every 2nd frame for speed, ~10.8 fps)
            if ((t & 1) === 0) {
              for (let m = 0; m < melInfo.nMels; m++) {
                const fl = melInfo.filters[m];
                let e = 0;
                for (let b = fl.a; b <= fl.c; b++) {
                  const wt = b <= fl.b
                    ? (b - fl.a) / Math.max(1, fl.b - fl.a)
                    : (fl.c - b) / Math.max(1, fl.c - fl.b);
                  const v = magSpec[t0 + b];
                  e += v * v * wt;
                }
                melLog[m] = Math.log(e + 1e-9);
              }
              const sOff = sec * melInfo.nMfcc;
              for (let k = 0; k < melInfo.nMfcc; k++) {
                let sum = 0;
                const dOff = k * melInfo.nMels;
                for (let m = 0; m < melInfo.nMels; m++) sum += melLog[m] * melInfo.dct[dOff + m];
                secMfccSum[sOff + k] += sum;
              }
              secMfccCnt[sec]++;
            }
          }

          const percussiveRatio = Number(clamp(totalPercE / Math.max(1e-12, totalHarmE + totalPercE), 0, 1).toFixed(3));
          const attackSharpness = Number(clamp(harmAttackPos / Math.max(1e-6, harmSteady), 0, 1.5).toFixed(3));
          const sustainRatio = Number(clamp(sustainFrames / Math.max(1, activeHarmFrames), 0, 1).toFixed(3));
          const avgPeakToMean = hnrRatioSum / Math.max(1, hnrCnt);
          const hnrDb = Number(clamp(10 * Math.log10(Math.max(1, avgPeakToMean)) - 2, 0, 32).toFixed(1));

          // A4 調音校正結果
          let bestTuneBin = 10, bestTuneVal = -1;
          for (let i = 0; i < 20; i++) {
            if (tuneHist[i] > bestTuneVal) { bestTuneVal = tuneHist[i]; bestTuneBin = i; }
          }
          const tuningOffsetCents = bestTuneVal > 0 ? Math.round(((bestTuneBin + 0.5) / 20 - 0.5) * 100) : 0;
          const refA4Hz = Number((440 * Math.pow(2, tuningOffsetCents / 1200)).toFixed(1));

          // =========================================================
          // 模組 2：HPSS 潔淨高解析色度圖（4 fps）＋ 24 調性 ＋ Viterbi 和弦進行
          // =========================================================
          report("v4 Worker [2/6]：A4 調音校正、24 調性與 Viterbi 和弦進行追蹤...", 45);
          const fft4 = createFft(4096);
          const hzBin4 = sr / 4096;
          const minBin4 = Math.max(1, Math.floor(62 / hzBin4));
          const maxBin4 = Math.min(fft4.half - 1, Math.floor(2600 / hzBin4));
          const binPc4 = new Int8Array(maxBin4 + 1).fill(-1);
          const binWt4 = new Float32Array(maxBin4 + 1);
          const binFreq4 = new Float32Array(maxBin4 + 1);

          for (let b = minBin4; b <= maxBin4; b++) {
            const f = b * hzBin4;
            binFreq4[b] = f;
            const midi = 12 * Math.log2(f / refA4Hz) + 69;
            const pc = ((midi % 12) + 12) % 12;
            const nearest = Math.round(pc) % 12;
            const diff = Math.abs(pc - Math.round(pc));
            if (diff <= 0.42) {
              binPc4[b] = nearest;
              binWt4[b] = 1 - diff / 0.42;
            }
          }

          const fps4 = 4;
          const totalCFrames = Math.max(1, analyzedSec * fps4);
          const chromaFrames4 = new Array(totalCFrames);
          const peakSum=new Float64Array(12),harmonicFrames=[],bassFrames=[];
          const globalChroma = new Float64Array(12);
          const secChroma = Array.from({ length: analyzedSec }, () => new Float32Array(12));
          const secFeats = new Array(analyzedSec);
          const frameDbs = [];
          const maxRmsApprox = maxBar || 1;

          for (let cf = 0; cf < totalCFrames; cf++) {
            const tSec = (cf + 0.5) / fps4;
            const center = Math.floor(tSec * sr);
            const off = clamp(center - 2048, 0, Math.max(0, mid.length - 4096));
            const winLen = Math.min(4096, mid.length - off);
            const mag = fft4.magSlice(mid, off, winLen);
            const stftIdx = clamp(Math.round(tSec * stftFps), 0, nFrames - 1);
            const hWeight = 0.25 + 0.75 * frameHarmMaskAvg[stftIdx];

            let fMax = 0;
            for (let b = minBin4; b <= maxBin4; b++) { if (mag[b] > fMax) fMax = mag[b]; }
            const ch = new Float32Array(12);
            if (fMax > 1e-5) {
              for (let b = minBin4; b <= maxBin4; b++) {
                const pIdx = binPc4[b];
                if (pIdx >= 0) ch[pIdx] += Math.log1p((12 * mag[b]) / fMax) * binWt4[b];
              }
            }
            let cSum = 0;
            for (let k = 0; k < 12; k++) cSum += ch[k];
            if (cSum > 1e-6) {
              for (let k = 0; k < 12; k++) ch[k] /= cSum;
            }
            // Interpolated spectral peaks and low-register root support.
            const peaks=new Float32Array(12), bass=new Float32Array(12);
            for(let b=minBin4;b<maxBin4;b++){
              const v=mag[b],l=mag[b-1],r=mag[b+1];
              if(v<Math.max(1e-5,fMax*.04)||v<=l||v<r)continue;
              const hz=(b+clamp(.5*(l-r)/(l-2*v+r),-.5,.5))*hzBin4;
              if(hz>1250)continue;
              const note=69+12*Math.log2(hz/refA4Hz),pc=Math.round(note)%12;
              const weight=Math.pow(v/fMax,.8)*(1-Math.abs(note-Math.round(note)));
              peaks[pc]+=weight;
              if(hz<200)bass[pc]+=weight;
            }
            const sum=peaks.reduce((a,b)=>a+b,0)||1,bs=bass.reduce((a,b)=>a+b,0)||1;
            for(let k=0;k<12;k++){
              peaks[k]/=sum;bass[k]/=bs;
              peakSum[k]+=peaks[k]*hWeight;
            }
            harmonicFrames.push(peaks);bassFrames.push(bass);
            chromaFrames4[cf] = ch;

            const sec = clamp(Math.floor(tSec), 0, analyzedSec - 1);
            for (let k = 0; k < 12; k++) {
              secChroma[sec][k] += ch[k] * 0.25;
              globalChroma[k] += ch[k] * hWeight * (fMax > 0.02 ? 1 : 0.1);
            }
          }

          // 每秒特徵（供結構切分與動態跨度計算）
          for (let sec = 0; sec < analyzedSec; sec++) {
            const s0 = Math.floor(sec * sr), s1 = Math.min(mid.length, Math.floor((sec + 1) * sr));
            let sSq = 0, sCnt = 0;
            const strd = Math.max(1, Math.floor((s1 - s0) / 800));
            for (let i = s0; i < s1; i += strd) { sSq += mid[i] * mid[i]; sCnt++; }
            const sRms = Math.sqrt(sSq / Math.max(1, sCnt));
            const db = sRms > 1e-6 ? 20 * Math.log10(sRms) : -60;
            frameDbs.push(db);
            const rmsNorm = clamp(sRms / maxRmsApprox, 0, 1);

            const center = Math.floor((sec + 0.5) * sr);
            const off = clamp(center - 2048, 0, Math.max(0, mid.length - 4096));
            const mag = fft4.magSlice(mid, off, Math.min(4096, mid.length - off));
            let eLo = 0, eMid = 0, eHi = 0, eTot = 0, wFreq = 0, logG = 0, arS = 0, bc = 0;
            for (let b = minBin4; b <= maxBin4; b++) {
              const p = mag[b] * mag[b], f = binFreq4[b];
              if (f < 250) eLo += p; else if (f < 1200) eMid += p; else eHi += p;
              eTot += p; wFreq += f * p;
              logG += Math.log(p + 1e-12); arS += p + 1e-12; bc++;
            }
            const flatness = eTot > 1e-10 ? clamp(Math.exp(logG / bc) / (arS / bc), 0, 1) : 1;
            const tSum = eLo + eMid + eHi || 1;
            const brightNorm = clamp((eTot > 1e-10 ? wFreq / eTot : 500) / 1800, 0, 1);
            const pRatioSec = secPercE[sec] / Math.max(1e-12, secHarmE[sec] + secPercE[sec]);
            const mfccVec = new Float32Array(melInfo.nMfcc);
            const mCnt = Math.max(1, secMfccCnt[sec]);
            const mOff = sec * melInfo.nMfcc;
            for (let k = 0; k < melInfo.nMfcc; k++) mfccVec[k] = secMfccSum[mOff + k] / mCnt;

            secFeats[sec] = {
              rmsNorm, flatness, brightnessNorm: brightNorm, percRatio: pRatioSec,
              chroma: secChroma[sec], mfcc: mfccVec,
              timbre: [eLo / tSum, eMid / tSum, eHi / tSum, flatness, brightNorm]
            };
          }

          const sortedDb = frameDbs.filter((d) => d > -55).sort((a, b) => a - b);
          const dynamicRangeDb = sortedDb.length >= 5
            ? Number(clamp(sortedDb[Math.floor(sortedDb.length * 0.95)] - sortedDb[Math.floor(sortedDb.length * 0.1)], 0, 40).toFixed(1))
            : 0;

          const chromaSumG = globalChroma.reduce((a, b) => a + b, 0) || 1;
          const globalChromaNorm = Array.from(globalChroma).map((v) => Number((v / chromaSumG).toFixed(4)));
          const keyInfo = detectKeys24(Array.from(globalChroma),peakSum);
          // Independent time blocks reject an over-confident global key in changing harmony.
          const votes=[];
          const block=Math.max(15,Math.ceil(secChroma.length/8));
          for(let i=0;i<secChroma.length;i+=block){
            const histogram=new Float64Array(12);
            for(const row of secChroma.slice(i,i+block))for(let j=0;j<12;j++)histogram[j]+=row[j];
            if(histogram.some(x=>x>0))votes.push(detectKeys24(histogram).best.name);
          }
          const keyAgreement=votes.filter(k=>k===keyInfo.best.name).length/Math.max(1,votes.length);
          if(votes.length>=3&&keyAgreement<.5)keyInfo.confidence=Math.round(keyInfo.confidence*(.55+keyAgreement*.9));
          const fused=chromaFrames4.map((v,i)=>v.map((x,k)=>.44*x+.56*harmonicFrames[i][k]));
          const chordInfo = runViterbiChords(fused, fps4, keyInfo.best,bassFrames);
          const harmonicSupport=v=>v.filter(x=>x>.055).length>=3;
          const weakTonal=nonzero*2<mid.length*.15||harmonicFrames.filter(harmonicSupport).length<.12*harmonicFrames.length;
          if(weakTonal){
            keyInfo.confidence=0;
            Object.assign(chordInfo,{chordSegments:[],topProgression:"",topRomanProgression:"",chordColorTag:"insufficient tonal data",chordVariety:0});
          }
          const chordAudit=chordInfo.chordSegments.map(c=>{
            let hits=0,n=0,supported=0;
            for(let j=c.startSec*fps4;j<c.endSec*fps4;j++){
              const v=harmonicFrames[j];let best=-1,max=0;
              if(!v)continue;
              for(let id=0;id<24;id++){
                const r=id%12,score=v[r]+v[(r+(id<12?4:3))%12]+v[(r+7)%12];
                if(score>max){max=score;best=id}
              }
              if(harmonicSupport(v))supported++;if(best===c.idx)hits++;
              n++;
            }
            return {start:c.startSec,end:c.endSec,chord:supported<n*.25?"N.C.":c.name,agreement:Math.round(100*hits/Math.max(1,n))};
          });

          // =========================================================
          // 模組 3：HPSS 打擊加權 BPM ＋ 速度穩定度 ＋ DP 節拍追蹤 ＋ 16 格微律動矩陣
          // =========================================================
          report("v4 Worker [3/6]：DP 節拍追蹤與 16 分音符微律動指紋分析...", 60);
          const envFps = 100;
          const hop100 = Math.max(1, Math.round(sr / envFps));
          const actualFps = sr / hop100;
          const n100 = Math.floor(mid.length / hop100);

          const aLow = 1 - Math.exp((-2 * Math.PI * 170) / sr);
          const aMid = 1 - Math.exp((-2 * Math.PI * 2200) / sr);
          let lpLow = 0, lpMid = 0;
          const lowE = new Float32Array(n100), midE = new Float32Array(n100), hiE = new Float32Array(n100);
          const env100 = new Float32Array(n100), lowFlux = new Float32Array(n100), midFlux = new Float32Array(n100), hiFlux = new Float32Array(n100);

          for (let f = 0; f < n100; f++) {
            let sL = 0, sM = 0, sH = 0;
            const st = f * hop100, ed = st + hop100;
            for (let i = st; i < ed; i++) {
              const x = mid[i];
              lpLow += aLow * (x - lpLow);
              lpMid += aMid * (x - lpMid);
              const m = lpMid - lpLow, h = x - lpMid;
              sL += lpLow * lpLow; sM += m * m; sH += h * h;
            }
            lowE[f] = Math.log1p(25 * Math.sqrt(sL / hop100));
            midE[f] = Math.log1p(25 * Math.sqrt(sM / hop100));
            hiE[f] = Math.log1p(25 * Math.sqrt(sH / hop100));
            if (f > 0) {
              const dL = Math.max(0, lowE[f] - lowE[f - 1]);
              const dM = Math.max(0, midE[f] - midE[f - 1]);
              const dH = Math.max(0, hiE[f] - hiE[f - 1]);
              const sIdx = clamp(Math.round((f / actualFps) * stftFps), 0, nFrames - 1);
              const pBoost = 0.45 + 0.55 * (1 - frameHarmMaskAvg[sIdx]);
              lowFlux[f] = dL * pBoost;
              midFlux[f] = dM * pBoost;
              hiFlux[f] = dH * pBoost;
              env100[f] = (0.38 * dL + 0.42 * dM + 0.20 * dH) * pBoost;
            }
          }

          const winR = 12;
          const proc = new Float32Array(n100);
          const prefix = new Float32Array(n100 + 1);
          for (let i = 0; i < n100; i++) prefix[i + 1] = prefix[i] + env100[i];
          let posSum = 0;
          for (let i = 0; i < n100; i++) {
            const l = Math.max(0, i - winR), r = Math.min(n100, i + winR + 1);
            const v = Math.max(0, env100[i] - ((prefix[r] - prefix[l]) / (r - l)) * 1.05);
            proc[i] = v; posSum += v;
          }
          const posMean = posSum / Math.max(1, n100);
          let sqV = 0;
          for (let i = 0; i < n100; i++) sqV += (proc[i] - posMean) ** 2;
          const peakThr = posMean + Math.sqrt(sqV / Math.max(1, n100)) * 0.9;

          const secOnsetRate = new Float32Array(analyzedSec);
          const secVocalOnsetRate = new Float32Array(analyzedSec);
          const mPref = new Float32Array(n100 + 1);
          for (let i = 0; i < n100; i++) mPref[i + 1] = mPref[i] + midFlux[i];
          const mProc = new Float32Array(n100);
          let mSum = 0;
          for (let i = 0; i < n100; i++) {
            const l = Math.max(0, i - 10), r = Math.min(n100, i + 11);
            const v = Math.max(0, midFlux[i] - ((mPref[r] - mPref[l]) / (r - l)) * 1.15);
            mProc[i] = v; mSum += v;
          }
          const mMean = mSum / Math.max(1, n100);
          let mSq = 0;
          for (let i = 0; i < n100; i++) mSq += (mProc[i] - mMean) ** 2;
          const mThr = mMean + Math.sqrt(mSq / Math.max(1, n100)) * 0.85;

          let lastAllP = -99, lastVocP = -99, allPeaks = 0;
          for (let i = 1; i < n100 - 1; i++) {
            const sec = clamp(Math.floor(i / actualFps), 0, analyzedSec - 1);
            if (proc[i] > peakThr && proc[i] >= proc[i - 1] && proc[i] >= proc[i + 1] && i - lastAllP >= 11) {
              secOnsetRate[sec] += 1; allPeaks++; lastAllP = i;
            }
            if (mProc[i] > mThr && mProc[i] >= mProc[i - 1] && mProc[i] >= mProc[i + 1] && i - lastVocP >= 12) {
              secVocalOnsetRate[sec] += 1; lastVocP = i;
            }
          }

          let estBpm = 90, tempoConfidence = 40, altHalf = null, altDouble = null, meter = "4/4", meterConfidence = 60, swingHint = "straight";
          let pulseSupport=null,acBpm=null,intervalBpm=null,combBpm=null;
          // Independent inter-onset interval voting, in 1 BPM bins.
          const intervals=new Float32Array(201),events=[];
          for(let i=1;i<n100-1;i++){
            if(proc[i]<peakThr||proc[i]<=proc[i-1]||proc[i]<proc[i+1])continue;
            if(events.length&&i-events.at(-1)<actualFps*.095){
              if(proc[i]>proc[events.at(-1)])events[events.length-1]=i;
            }else events.push(i);
          }
          for(let i=1;i<events.length;i++){
            for(let j=i-1;j>=Math.max(0,i-6);j--){
              const dt=(events[i]-events[j])/actualFps;
              if(dt>1.2)break;
              const bpm=60/dt;
              if(bpm<52||bpm>200)continue;
              const weight=Math.sqrt(proc[events[i]]*proc[events[j]])/Math.sqrt(i-j);
              for(let b=Math.max(52,Math.round(bpm)-6);b<=Math.min(200,bpm+6);b++)
                intervals[b]+=weight*Math.exp(-.5*((b-bpm)/(.018*bpm))**2);
            }
          }
          // A stream of evenly spaced attacks disambiguates half-time autocorrelation.
          const regularPulse=(from,to)=>{
            const gaps=[];
            for(let i=1;i<events.length;i++){
              if(events[i-1]<from)continue;
              if(events[i]>=to)break;
              gaps.push(events[i]-events[i-1]);
            }
            if(gaps.length<6)return null;
            gaps.sort((a,b)=>a-b);
            const median=gaps[gaps.length>>1],coherent=gaps.filter(x=>Math.abs(x/median-1)<.045);
            const bpm=60*actualFps*coherent.length/coherent.reduce((a,b)=>a+b,0);
            return coherent.length>=gaps.length*.8&&bpm>=52&&bpm<=200?Math.round(bpm):null;
          };
          const maximum=Math.max(...intervals);
          if(events.length>=6&&maximum>0)intervalBpm=intervals.indexOf(maximum);
          let refinedLag = Math.round((60 * actualFps) / 90);

          if (n100 >= 250) {
            const acFrames = Math.min(n100, 9000);
            let bestStart = 0;
            if (n100 > acFrames) {
              let maxE = -1;
              for (let s = 0; s <= n100 - acFrames; s += 500) {
                const e = prefix[s + acFrames] - prefix[s];
                if (e > maxE) { maxE = e; bestStart = s; }
              }
            }
            const segLen = Math.min(acFrames, n100 - bestStart);
            let sMean = 0;
            for (let i = 0; i < segLen; i++) sMean += proc[bestStart + i];
            sMean /= segLen;
            const ce = new Float32Array(segLen);
            let dSum = 0;
            for (let i = 0; i < segLen; i++) { const v = proc[bestStart + i] - sMean; ce[i] = v; dSum += v * v; }
            const denom = dSum / segLen || 1;
            const getAc = (arr, d, lagF) => {
              const li = Math.round(lagF);
              if (li <= 1 || li >= arr.length - 10) return 0;
              let s = 0; const cnt = arr.length - li;
              for (let i = 0; i < cnt; i++) s += arr[i] * arr[i + li];
              return s / (cnt * d);
            };
            const minLag = Math.max(2, Math.round((60 * actualFps) / 200));
            const maxLag = Math.min(Math.floor(segLen / 3), Math.round((60 * actualFps) / 52));
            const ac = new Float32Array(maxLag + 2);
            for (let lag = minLag; lag <= maxLag; lag++) ac[lag] = getAc(ce, denom, lag);

            let bestCombo = -Infinity, bestRaw = 0, bestLag = 50;
            for (let lag = minLag; lag <= maxLag; lag++) {
              const bpm = (60 * actualFps) / lag;
              const a1 = ac[lag], a2 = getAc(ce, denom, 2 * lag), a05 = getAc(ce, denom, lag * 0.5);
              const prior = Math.exp(-0.5 * (Math.log2(bpm / 115) / 0.78) ** 2);
              let combo = (0.62 * a1 + 0.38 * Math.max(0, a2)) * (0.70 + 0.30 * prior);
              if (a05 > 0.55 * a1 && bpm < 88) combo *= 0.85;
              if (combo > bestCombo) { bestCombo = combo; bestRaw = a1; bestLag = lag; }
            }
            const halfLag = bestLag * 0.5;
            if (halfLag >= minLag) {
              const aHalf = getAc(ce, denom, halfLag);
              if ((60 * actualFps) / bestLag < 86 && aHalf >= 0.72 * bestRaw) { bestLag = Math.round(halfLag); bestRaw = aHalf; }
            }
            refinedLag = bestLag;
            if (bestLag > minLag && bestLag < maxLag) {
              const a = ac[bestLag - 1], b = ac[bestLag], c = ac[bestLag + 1], d = a - 2 * b + c;
              if (Math.abs(d) > 1e-9) refinedLag = bestLag + clamp((0.5 * (a - c)) / d, -0.5, 0.5);
            }
            estBpm = Math.round((60 * actualFps) / refinedLag);
            acBpm=estBpm;
            if(intervalBpm&&Math.abs(intervalBpm/estBpm-1)<.04){
              estBpm=Math.round(.75*(60*actualFps/refinedLag)+.25*intervalBpm);
            }
            tempoConfidence = Math.round(clamp(((bestRaw - 0.04) / 0.58) * 100, 14, 99));
            // Compare double and half-time over the whole window, not just the loudest 90 s.
            const meanAll=proc.reduce((a,b)=>a+b,0)/proc.length;
            const centered=proc.map(v=>v-meanAll);
            const power=centered.reduce((a,b)=>a+b*b,0)/proc.length||1;
            // Multi-beat correlation reduces rounding bias from a single ~10 ms lag.
            if(n100>=1200){
              const cache=new Map();
              const correlation=n=>{
                if(!cache.has(n))cache.set(n,getAc(centered,power,n));
                return cache.get(n);
              };
              let best=-Infinity;
              for(let step=-30;step<=30;step++){
                const candidate=acBpm*(1+step/1000);
                const period=60*actualFps/candidate;
                let score=0;
                for(let k=1;k<=8;k++){
                  const lag=k*period,i=Math.floor(lag),q=lag-i;
                  score+=((1-q)*correlation(i)+q*correlation(i+1))/Math.sqrt(k);
                }
                if(score>best){best=score;combBpm=Math.round(candidate*10)/10}
              }
              if(best>.42&&intervalBpm&&[.5,1,2].some(f=>Math.abs(f*intervalBpm/combBpm-1)<.035)){
                estBpm=Math.round(combBpm);
                refinedLag=60*actualFps/combBpm;
                tempoConfidence=Math.max(tempoConfidence,Math.min(85,Math.round(best*55)));
              }
            }
            const regular=regularPulse(0,n100);
            if(regular&&[1,.5,2].some(f=>Math.abs(regular*f/estBpm-1)<.04)){
              estBpm=regular;refinedLag=60*actualFps/regular;
            }
            const support=f=>Number(Math.max(...[-1,0,1].map(d=>getAc(centered,power,f*refinedLag+d))).toFixed(3));
            pulseSupport={main:support(1),half:support(2),double:support(.5)};
            if(intervalBpm&&!([1,2,.5].some(f=>Math.abs(intervalBpm*f/estBpm-1)<.04)))tempoConfidence=Math.round(tempoConfidence*.75);
            if(pulseSupport.main<.08)tempoConfidence=Math.min(tempoConfidence,30);
            altHalf = estBpm >= 108 ? Math.round(estBpm / 2) : null;
            altDouble = estBpm <= 105 ? Math.round(estBpm * 2) : null;

            let lMean = 0;
            for (let i = 0; i < segLen; i++) lMean += lowFlux[bestStart + i];
            lMean /= segLen;
            const cl = new Float32Array(segLen);
            let lDenS = 0;
            for (let i = 0; i < segLen; i++) { const v = lowFlux[bestStart + i] - lMean; cl[i] = v; lDenS += v * v; }
            const lDen = lDenS / segLen || 1;
            const c3 = getAc(cl, lDen, 3 * refinedLag), c4 = getAc(cl, lDen, 4 * refinedLag), c6 = getAc(cl, lDen, 6 * refinedLag);
            if (c3 > c4 * 1.05 && c3 > c4 + 0.03 && c3 > 0.20) {
              meter = "3/4"; meterConfidence = Math.round(clamp(55 + (c3 - c4) * 120, 55, 88));
            } else if (c6 > c4 * 1.12 && c6 > c3 * 1.05 && estBpm >= 100) {
              meter = "6/8"; meterConfidence = Math.round(clamp(55 + (c6 - c4) * 110, 55, 86));
            } else {
              meterConfidence = Math.round(clamp(58 + (c4 - c3) * 110, 55, 92));
            }
            const cHalf = getAc(ce, denom, 0.5 * refinedLag), cTrip = getAc(ce, denom, 0.667 * refinedLag);
            swingHint = cTrip > cHalf * 1.18 && cTrip > 0.14 ? "swung/triplet" : "straight";
          }

          // 局部 BPM 估算器（同時用於速度穩定度與逐段變速偵測）
          const estWinBpm = (stSec, edSec) => {
            const i0 = clamp(Math.floor(stSec * actualFps), 0, n100 - 1);
            const i1 = clamp(Math.floor(edSec * actualFps), i0 + 1, n100);
            const len = i1 - i0;
            if (len < 700) return { bpm: null, conf: 0 };
            let mean = 0;
            for (let i = i0; i < i1; i++) mean += proc[i];
            mean /= len;
            const ce = new Float32Array(len);
            let dS = 0;
            for (let i = 0; i < len; i++) { const v = proc[i0 + i] - mean; ce[i] = v; dS += v * v; }
            const den = dS / len || 1;
            if (dS < 1e-6) return { bpm: null, conf: 0 };
            const mnL = Math.max(2, Math.round((60 * actualFps) / 200));
            const mxL = Math.min(Math.floor(len / 3), Math.round((60 * actualFps) / 52));
            if (mxL <= mnL + 2) return { bpm: null, conf: 0 };
            let bc = -Infinity, br = 0, bl = mnL;
            for (let lag = mnL; lag <= mxL; lag++) {
              let s = 0; const cnt = len - lag;
              for (let i = 0; i < cnt; i++) s += ce[i] * ce[i + lag];
              const a1 = s / (cnt * den);
              const bpm = (60 * actualFps) / lag;
              const prior = Math.exp(-0.5 * (Math.log2(bpm / (estBpm || 100)) / 0.85) ** 2);
              const combo = a1 * (0.72 + 0.28 * prior);
              if (combo > bc) { bc = combo; br = a1; bl = lag; }
            }
            const localAC=lag=>{
              let v=0;
              for(let i=lag;i<len;i++)v+=ce[i]*ce[i-lag];
              return v/((len-lag)*den);
            };
            const left=localAC(bl-1),right=localAC(bl+1);
            const delta=clamp(.5*(left-right)/(left+right-2*br||1),-.5,.5);
            let lb = Math.round((60 * actualFps) / (bl+delta));
            if (Math.abs(lb * 2 - estBpm) <= 6) lb = Math.round(lb * 2);
            else if (Math.abs(lb / 2 - estBpm) <= 6) lb = Math.round(lb / 2);
            return { bpm: regularPulse(i0,i1)||lb, conf: Math.round(clamp(((br - 0.04) / 0.56) * 100, 10, 96)) };
          };

          const trend=[];
          for(let from=0;from+8<=analyzedSec;from+=6){
            const end=Math.min(from+12,analyzedSec),hist=new Float64Array(12),alt=new Float64Array(12);
            for(let j=from;j<end;j++)for(let k=0;k<12;k++){
              hist[k]+=secChroma[j][k];
              for(let z=0;z<4;z++)alt[k]+=harmonicFrames[4*j+z]?.[k]||0;
            }
            const tonal=detectKeys24(hist,alt),pulse=estWinBpm(from,end);
            trend.push({time:from,bpm:pulse.conf>=32?pulse.bpm:null,key:!weakTonal&&tonal.confidence>=52&&tonal.ks===tonal.alt?tonal.best.name:null});
          }
          // 計算速度穩定度（區分電腦對拍電音 vs 真人樂團 vs 古典 Rubato）
          const winBpms = [];
          for (let s = 0; s <= analyzedSec - 14; s += 10) {
            const w = estWinBpm(s, s + 14);
            if (w.bpm && w.conf >= 30) winBpms.push(w.bpm);
          }
          let bpmMad = 1.5;
          if (winBpms.length >= 3) {
            const sb = winBpms.slice().sort((a, b) => a - b);
            const med = sb[sb.length >> 1];
            const devs = sb.map((x) => Math.abs(x - med)).sort((a, b) => a - b);
            bpmMad = devs[devs.length >> 1];
          }
          const tempoStabilityPct = Math.round(clamp(100 - bpmMad * 9.5, 25, 99));
          const tempoFeelTag = bpmMad <= 1.2
            ? "quantized click-tight tempo"
            : bpmMad <= 3.5
            ? "steady natural live-band feel"
            : "expressive rubato / elastic tempo";

          // Ellis Dynamic Programming Beat Tracking（在 100 fps 起始點包絡追蹤每一拍）
          const period = clamp(Math.round(refinedLag), 25, 130);
          const beats = [];
          if (n100 > period * 4) {
            const cumScore = new Float32Array(n100);
            const prevBeat = new Int32Array(n100).fill(-1);
            const pLo = Math.max(10, Math.round(period * 0.55));
            const pHi = Math.min(n100 - 1, Math.round(period * 1.65));
            const tightness = 3.2;
            const logP = Math.log(period);
            const penaltyTbl = new Float32Array(pHi - pLo + 1);
            for (let d = pLo; d <= pHi; d++) {
              const diff = Math.log(d) - logP;
              penaltyTbl[d - pLo] = -tightness * diff * diff;
            }
            for (let t = 0; t < n100; t++) {
              const local = proc[t];
              let bestS = local, bestP = -1;
              if (t >= pLo) {
                const startP = Math.max(0, t - pHi);
                const endP = t - pLo;
                for (let p = startP; p <= endP; p++) {
                  const sc = cumScore[p] + penaltyTbl[(t - p) - pLo] + local;
                  if (sc > bestS) { bestS = sc; bestP = p; }
                }
              }
              cumScore[t] = bestS;
              prevBeat[t] = bestP;
            }
            let bEnd = n100 - 1, bMax = -1e9;
            for (let t = Math.max(0, n100 - period * 2); t < n100; t++) {
              if (cumScore[t] > bMax) { bMax = cumScore[t]; bEnd = t; }
            }
            const revBeats = [];
            let cur = bEnd;
            while (cur >= 0) { revBeats.push(cur); cur = prevBeat[cur]; }
            for (let i = revBeats.length - 1; i >= 0; i--) beats.push(revBeats[i]);
          }

          // 16 分音符一小節微律動矩陣（Kick / Snare / Hi-Hat）
          const beatsPerBar = meter === "3/4" ? 3 : 4;
          const stepsPerBar = beatsPerBar * 4; // 16 or 12
          const gKick = new Float64Array(stepsPerBar);
          const gSnare = new Float64Array(stepsPerBar);
          const gHat = new Float64Array(stepsPerBar);
          let straightOffE = 0, swungOffE = 0;

          if (beats.length >= beatsPerBar + 2) {
            // 先找最佳第 1 拍相位（低頻 Kick 最強的那一拍作為強拍 1）
            const phaseE = new Float64Array(beatsPerBar);
            for (let i = 0; i < beats.length; i++) {
              const f = beats[i];
              let le = 0;
              for (let k = Math.max(0, f - 2); k <= Math.min(n100 - 1, f + 2); k++) le += lowFlux[k];
              phaseE[i % beatsPerBar] += le;
            }
            let bestPhase = 0;
            for (let p = 1; p < beatsPerBar; p++) if (phaseE[p] > phaseE[bestPhase]) bestPhase = p;

            for (let i = bestPhase; i + beatsPerBar < beats.length; i += beatsPerBar) {
              const barStart = beats[i], barEnd = beats[i + beatsPerBar];
              const barLen = barEnd - barStart;
              if (barLen < period * beatsPerBar * 0.65 || barLen > period * beatsPerBar * 1.45) continue;
              for (let st = 0; st < stepsPerBar; st++) {
                const f0 = Math.floor(barStart + (st * barLen) / stepsPerBar);
                const f1 = Math.max(f0 + 1, Math.floor(barStart + ((st + 1) * barLen) / stepsPerBar));
                let kl = 0, km = 0, kh = 0;
                for (let f = f0; f < Math.min(n100, f1); f++) {
                  kl += lowFlux[f]; km += midFlux[f]; kh += hiFlux[f];
                }
                const cnt = Math.max(1, f1 - f0);
                gKick[st] += kl / cnt;
                gSnare[st] += km / cnt;
                gHat[st] += kh / cnt;
              }
              // 量測每拍內部 50% (直拍八分) vs 63% (搖擺八分) 能量比
              for (let b = 0; b < beatsPerBar; b++) {
                const bs = beats[i + b], be = beats[i + b + 1];
                const bl = be - bs;
                if (bl < 16) continue;
                const f50 = clamp(Math.round(bs + bl * 0.50), 0, n100 - 1);
                const f63 = clamp(Math.round(bs + bl * 0.63), 0, n100 - 1);
                straightOffE += env100[f50];
                swungOffE += env100[f63];
              }
            }
          }

          const normArr = (arr) => {
            let mx = 1e-6;
            for (let i = 0; i < arr.length; i++) if (arr[i] > mx) mx = arr[i];
            return Array.from(arr).map((v) => Number((v / mx).toFixed(2)));
          };
          const kick16 = normArr(gKick);
          const snare16 = normArr(gSnare);
          const hat16 = normArr(gHat);
          const swingPct = straightOffE + swungOffE > 1e-5
            ? Math.round(clamp(50 + ((swungOffE / (straightOffE + swungOffE)) - 0.5) * 34, 48, 68))
            : 50;
          if (swingPct >= 56) swingHint = "swung (" + swingPct + "%)";

          // 辨識具體鼓組律動型態
          let drumPatternId = "standard_backbeat";
          let drumPatternEn = "steady backbeat groove";
          let drumPatternZh = "標準二四拍反拍律動";
          if (percussiveRatio < 0.14) {
            drumPatternId = "minimal_or_no_drums";
            drumPatternEn = "sparse percussion or drumless acoustic flow";
            drumPatternZh = "極簡打擊或無鼓自然流動";
          } else if (meter === "3/4") {
            drumPatternId = "waltz_3_4";
            drumPatternEn = "3/4 waltz pulse with downbeat weight";
            drumPatternZh = "3/4 圓舞曲三拍重音律動";
          } else if (meter === "6/8") {
            drumPatternId = "compound_6_8";
            drumPatternEn = "6/8 swaying compound pulse";
            drumPatternZh = "6/8 搖曳複拍子律動";
          } else if (stepsPerBar === 16) {
            const kDownAvg = (kick16[0] + kick16[4] + kick16[8] + kick16[12]) / 4;
            const kOffMax = Math.max(kick16[2], kick16[3], kick16[6], kick16[7], kick16[10], kick16[11], kick16[14]);
            const sBack = (snare16[4] + snare16[12]) / 2;
            const sHalf = snare16[8];
            if (kDownAvg >= 0.72 && kick16[4] >= 0.62 && kick16[12] >= 0.62 && estBpm >= 106) {
              drumPatternId = "four_on_the_floor";
              drumPatternEn = "four-on-the-floor kick pulse";
              drumPatternZh = "四四拍大鼓每拍直踩（Four-on-the-Floor）";
            } else if (sHalf > sBack * 1.18 && sHalf >= 0.75) {
              drumPatternId = "half_time_ballad";
              drumPatternEn = "half-time snare on beat 3, spacious pocket";
              drumPatternZh = "半拍寬鬆律動（第 3 拍小鼓，Half-Time）";
            } else if (kOffMax >= 0.78 && kOffMax > kDownAvg * 0.92) {
              drumPatternId = "syncopated_groove";
              drumPatternEn = "syncopated off-beat kick groove";
              drumPatternZh = "切分反拍律動（Syncopated Groove）";
            } else {
              drumPatternId = "standard_backbeat";
              drumPatternEn = "classic backbeat snare on beats 2 & 4";
              drumPatternZh = "標準第 2、4 拍反拍小鼓律動";
            }
          }

          let hatActiveCnt = 0;
          for (let i = 0; i < hat16.length; i++) if (hat16[i] >= 0.52) hatActiveCnt++;
          const hihatFeelEn = percussiveRatio < 0.14
            ? "no hi-hat drive"
            : hatActiveCnt >= Math.round(stepsPerBar * 0.68)
            ? "driving 16th-note hi-hats"
            : hatActiveCnt >= Math.round(stepsPerBar * 0.38)
            ? "steady 8th-note hi-hats"
            : "sparse brushed cymbals / light rim accents";

          // =========================================================
          // 模組 4：中置人聲強化 ＋ YIN 基頻（F0）追蹤 ＋ 顫音 ＋ 真實樂句切分
          // =========================================================
          report("v4 Worker [4/6]：執行 YIN 主旋律音高追蹤、音域與真實樂句切分...", 74);
          const yinFps = 10;
          const yinHop = Math.max(1, Math.round(sr / yinFps));
          const yinFrames = Math.max(1, Math.floor((mid.length - 512) / yinHop));
          const yinW = 384;
          const lagMin = Math.max(8, Math.floor(sr / 980));
          const lagMax = Math.min(180, Math.floor(sr / 85));
          const diffArr = new Float32Array(lagMax + 1);
          const cmndf = new Float32Array(lagMax + 1);

          const f0Midi = new Float32Array(yinFrames).fill(-1);
          const vadArr = new Uint8Array(yinFrames);
          const voicedMidis = [];

          // 先算中頻人聲區能量基準
          const frameMidEnergy = new Float32Array(yinFrames);
          for (let f = 0; f < yinFrames; f++) {
            const off = f * yinHop;
            let me = 0, se = 0;
            for (let i = 0; i < yinW; i += 2) {
              const mv = mid[off + i] || 0;
              me += mv * mv;
              if (side) { const sv = side[off + i] || 0; se += sv * sv; }
            }
            const centerWt = side ? (me / Math.max(1e-9, me + se * 1.4)) : 0.72;
            frameMidEnergy[f] = Math.sqrt(me / (yinW * 0.5)) * (0.4 + 0.6 * centerWt);
          }
          const sortedME = Array.from(frameMidEnergy).sort((a, b) => a - b);
          const vadEnergyThr = Math.max(0.012, sortedME[Math.floor(sortedME.length * 0.35)] * 1.08);

          for (let f = 0; f < yinFrames; f++) {
            if (frameMidEnergy[f] < vadEnergyThr) continue;
            const sIdx = clamp(Math.round((f / yinFps) * stftFps), 0, nFrames - 1);
            if (frameHarmMaskAvg[sIdx] < 0.32) continue;

            const off = f * yinHop;
            diffArr[0] = 0;
            for (let tau = 1; tau <= lagMax; tau++) {
              let sum = 0;
              for (let j = 0; j < yinW; j += 2) {
                const d = (mid[off + j] || 0) - (mid[off + j + tau] || 0);
                sum += d * d;
              }
              diffArr[tau] = sum;
            }
            cmndf[0] = 1;
            let runS = 0;
            for (let tau = 1; tau <= lagMax; tau++) {
              runS += diffArr[tau];
              cmndf[tau] = runS > 1e-10 ? (diffArr[tau] * tau) / runS : 1;
            }
            let bestTau = -1;
            for (let tau = lagMin; tau <= lagMax; tau++) {
              if (cmndf[tau] < 0.25) {
                while (tau + 1 <= lagMax && cmndf[tau + 1] < cmndf[tau]) tau++;
                bestTau = tau;
                break;
              }
            }
            if (bestTau < 0) {
              let minV = 1, minT = -1;
              for (let tau = lagMin; tau <= lagMax; tau++) {
                if (cmndf[tau] < minV) { minV = cmndf[tau]; minT = tau; }
              }
              if (minV < 0.30) bestTau = minT;
            }
            if (bestTau > lagMin && bestTau < lagMax) {
              const a = cmndf[bestTau - 1], b = cmndf[bestTau], c = cmndf[bestTau + 1];
              const d = a - 2 * b + c;
              const refined = Math.abs(d) > 1e-9 ? bestTau + clamp(0.5 * (a - c) / d, -0.5, 0.5) : bestTau;
              const hz = sr / refined;
              if (hz >= 85 && hz <= 980) {
                const midi = 12 * Math.log2(hz / refA4Hz) + 69;
                f0Midi[f] = midi;
                vadArr[f] = 1;
                voicedMidis.push(midi);
              }
            }
          }

          // 樂句切分（合併 < 0.35s 短斷裂，切分 >= 0.45s 換氣停頓）
          const vadClean = new Uint8Array(vadArr);
          let gapStart = -1;
          for (let f = 0; f < yinFrames; f++) {
            if (vadClean[f] === 0) { if (gapStart < 0) gapStart = f; }
            else {
              if (gapStart > 0 && f - gapStart <= 3) {
                for (let k = gapStart; k < f; k++) vadClean[k] = 1;
              }
              gapStart = -1;
            }
          }
          const phrases = [];
          let pStart = -1;
          for (let f = 0; f <= yinFrames; f++) {
            const active = f < yinFrames && vadClean[f] === 1;
            if (active && pStart < 0) pStart = f;
            else if (!active && pStart >= 0) {
              const dur = (f - pStart) / yinFps;
              if (dur >= 0.55) {
                let mSum = 0, mCnt = 0;
                for (let k = pStart; k < f; k++) {
                  if (f0Midi[k] > 0) { mSum += f0Midi[k]; mCnt++; }
                }
                // 估算該樂句內音節起音數
                const s100 = clamp(Math.floor((pStart / yinFps) * actualFps), 0, n100 - 1);
                const e100 = clamp(Math.floor((f / yinFps) * actualFps), s100 + 1, n100);
                let syl = 0, lastS = -99;
                for (let i = s100 + 1; i < e100 - 1; i++) {
                  if (mProc[i] > mThr * 0.85 && mProc[i] >= mProc[i - 1] && mProc[i] >= mProc[i + 1] && i - lastS >= 14) {
                    syl++; lastS = i;
                  }
                }
                phrases.push({
                  startSec: Number((pStart / yinFps).toFixed(2)),
                  endSec: Number((f / yinFps).toFixed(2)),
                  durSec: Number(dur.toFixed(2)),
                  pauseAfterSec: 0,
                  estSyllables: Math.max(2, Math.min(20, syl || Math.round(dur * 2.4))),
                  avgMidi: mCnt ? Number((mSum / mCnt).toFixed(1)) : 60
                });
              }
              pStart = -1;
            }
          }
          for (let i = 0; i < phrases.length - 1; i++) {
            phrases[i].pauseAfterSec = Number(Math.max(0, phrases[i + 1].startSec - phrases[i].endSec).toFixed(2));
          }

          // 音域、顫音、旋律走向與自動聲線判別
          let vocalActivityRatio = Math.round((voicedMidis.length / Math.max(1, yinFrames)) * 100);
          let pitchLowNote = "-", pitchHighNote = "-", pitchRangeStr = "未測得明確主旋律音域", medianPitchHz = 0, medianPitchNote = "-", pitchSpanSemitones = 0;
          let autoVocalType = "instrumental_or_blended";
          let autoVocalLabelZh = "純樂器或融合織度";
          let autoVocalDescEn = "Balanced melodic presence";
          let stepwiseRatio = 70, vibratoPresencePct = 0, vibratoRateHz = 0;

          if (voicedMidis.length >= 12) {
            const sm = voicedMidis.slice().sort((a, b) => a - b);
            const p10 = sm[Math.floor(sm.length * 0.10)];
            const p50 = sm[Math.floor(sm.length * 0.50)];
            const p90 = sm[Math.floor(sm.length * 0.90)];
            pitchLowNote = midiToNote(p10);
            pitchHighNote = midiToNote(p90);
            pitchRangeStr = pitchLowNote + " – " + pitchHighNote;
            pitchSpanSemitones = Math.round(p90 - p10);
            medianPitchNote = midiToNote(p50);
            medianPitchHz = Math.round(refA4Hz * Math.pow(2, (p50 - 69) / 12));

            let stepCnt = 0, stepTot = 0;
            for (let f = 1; f < yinFrames; f++) {
              if (f0Midi[f] > 0 && f0Midi[f - 1] > 0) {
                const diff = Math.abs(f0Midi[f] - f0Midi[f - 1]);
                if (diff < 11) {
                  stepTot++;
                  if (diff <= 2.2) stepCnt++;
                }
              }
            }
            stepwiseRatio = stepTot ? Math.round((stepCnt / stepTot) * 100) : 70;

            // 顫音偵測（檢查連續穩定持音段中 0.1s 幀之間的微幅上下擺動 0.15~1.2 半音）
            let vibFrames = 0, sustCheck = 0, vibTurns = 0;
            for (let f = 2; f < yinFrames - 2; f++) {
              if (f0Midi[f - 1] > 0 && f0Midi[f] > 0 && f0Midi[f + 1] > 0) {
                const d1 = f0Midi[f] - f0Midi[f - 1], d2 = f0Midi[f + 1] - f0Midi[f];
                if (Math.abs(d1) < 1.5 && Math.abs(d2) < 1.5) {
                  sustCheck++;
                  if (d1 * d2 < 0 && Math.abs(d1) >= 0.12 && Math.abs(d2) >= 0.12) {
                    vibFrames++;
                    vibTurns++;
                  }
                }
              }
            }
            vibratoPresencePct = sustCheck >= 10 ? Math.round(clamp((vibFrames / sustCheck) * 180, 0, 100)) : 0;
            vibratoRateHz = vibratoPresencePct >= 18 ? Number(clamp(4.8 + (vibTurns / Math.max(1, sustCheck)) * 4.2, 4.8, 7.2).toFixed(1)) : 0;

            const vc = specStats?.vocalCenterFocus ?? 0.7;
            if (vocalActivityRatio < 14 && vc < 0.56) {
              autoVocalType = "instrumental_or_blended";
              autoVocalLabelZh = "純樂器或寬音場器樂主導";
              autoVocalDescEn = "Instrumental lead melody without centered lead vocal";
            } else if (medianPitchHz < 168) {
              autoVocalType = "male_baritone";
              autoVocalLabelZh = "男中低音傾向（Baritone）";
              autoVocalDescEn = "Warm grounded male baritone vocal (" + pitchRangeStr + ")";
            } else if (medianPitchHz < 228) {
              autoVocalType = "male_tenor";
              autoVocalLabelZh = "男高音／中音傾向（Tenor）";
              autoVocalDescEn = "Expressive male tenor vocal (" + pitchRangeStr + ")";
            } else if (medianPitchHz < 318) {
              autoVocalType = "female_alto";
              autoVocalLabelZh = "女中低音傾向（Alto）";
              autoVocalDescEn = "Warm close-mic female alto vocal (" + pitchRangeStr + ")";
            } else {
              autoVocalType = "female_soprano";
              autoVocalLabelZh = "清亮女高音傾向（Soprano）";
              autoVocalDescEn = "Clear expressive female soprano vocal (" + pitchRangeStr + ")";
            }
          }

          // =========================================================
          // 模組 5：樂器家族音色指紋（MFCC ＋ 起音斜率 ＋ HNR ＋ 頻段 ＋ 立體聲）
          // =========================================================
          report("v4 Worker [5/6]：比對樂器家族音色指紋與三頻段空間分層...", 82);
          const bMap = Object.fromEntries((specStats?.bands || []).map((b) => [b.key, b.ratio]));
          const subR = bMap.sub ?? 5, bassR = bMap.bass ?? 25, lowMidR = bMap.lowMid ?? 20, vocMidR = bMap.vocalMid ?? 30, presR = bMap.presence ?? 12, airR = bMap.air ?? 8;
          const flat = specStats?.spectralFlatness ?? 0.12;
          const cent = specStats?.spectralCentroidHz ?? 1400;
          const isSt = Boolean(specStats?.isStereo);
          const hiW = specStats?.highStereoWidth ?? specStats?.stereoWidth ?? 0.3;

          const famScores = [
            {
              id: "plucked_acoustic",
              name_en: attackSharpness >= 0.30 ? "Acoustic Guitar / Plucked Strings" : "Warm Upright Piano / Acoustic Keys",
              name_zh: attackSharpness >= 0.30 ? "原聲木吉他／彈撥類樂器家族" : "溫潤原聲鋼琴／鍵盤類家族",
              role: "harmony_chords",
              playing_style: attackSharpness >= 0.30 ? "crisp fingerpicked or strummed acoustic chords" : "warm arpeggiated or block piano voicings",
              timbre_note: "HNR " + hnrDb + " dB, attack " + attackSharpness + ", low-mid " + lowMidR + "%",
              score: (hnrDb >= 10 ? 2.5 : 0) + (attackSharpness >= 0.22 ? 2.2 : 0) + (crestFactorDb >= 10.5 ? 2.0 : 0) + (lowMidR >= 18 ? 1.5 : 0) + (subR < 9 ? 1.2 : 0)
            },
            {
              id: "bowed_strings_pad",
              name_en: cent < 1750 ? "Warm Chamber Strings / Cello Pad" : "Lush Sweeping Strings / Atmospheric Pad",
              name_zh: cent < 1750 ? "室內弦樂／大提琴溫厚鋪底家族" : "寬廣弦樂／氛圍合成 Pad 家族",
              role: "pad_texture",
              playing_style: "sustained legato harmonic swells and lush backing beds",
              timbre_note: "sustain " + Math.round(sustainRatio * 100) + "%, high-band width " + Math.round(hiW * 100) + "%",
              score: (sustainRatio >= 0.50 ? 2.8 : 0) + (attackSharpness < 0.28 ? 1.8 : 0) + (hiW >= 0.40 ? 1.5 : 0) + (dynamicRangeDb >= 10 ? 1.3 : 0)
            },
            {
              id: "electric_rock_guitar",
              name_en: "Driven Electric Guitar / Live Band Midrange",
              name_zh: "電吉他／搖滾樂團中頻驅動家族",
              role: "harmony_chords",
              playing_style: "overdriven strummed chords and crunch midrange riffs",
              timbre_note: "presence " + presR + "%, flatness " + flat + ", HNR " + hnrDb + " dB",
              score: (presR >= 13 ? 2.6 : 0) + (flat >= 0.11 ? 2.2 : 0) + (hnrDb < 12 ? 1.6 : 0) + (crestFactorDb < 10.5 ? 1.4 : 0) + (percussiveRatio >= 0.22 ? 1.0 : 0)
            },
            {
              id: "synth_electronic",
              name_en: subR >= 9 ? "Deep 808 / Sub Synth Bass & Electronic Leads" : "Polished Analog Synth Bass & Keys",
              name_zh: subR >= 9 ? "電子 808 Sub 低音與合成器家族" : "類比合成器低音與電子鍵盤家族",
              role: "bass_foundation",
              playing_style: tempoStabilityPct >= 88 ? "tight quantized pulsing bass and synth layers" : "warm sustained synth bass foundation",
              timbre_note: "Sub " + subR + "%, tempo stability " + tempoStabilityPct + "%",
              score: (subR >= 9 ? 3.0 : 0) + (tempoStabilityPct >= 88 ? 2.2 : 0) + (crestFactorDb < 9.0 ? 1.8 : 0) + (airR >= 9 ? 1.0 : 0)
            },
            {
              id: "drum_kit",
              name_en: tempoStabilityPct >= 89 && subR >= 8 ? "Punchy Electronic Drum Machine" : (crestFactorDb >= 11 ? "Brushed / Organic Acoustic Drum Kit" : "Tight Studio Acoustic Drum Kit"),
              name_zh: tempoStabilityPct >= 89 && subR >= 8 ? "精準電子鼓機／節奏組" : (crestFactorDb >= 11 ? "原聲刷鼓／輕打擊鼓組" : "錄音室原聲爵士鼓組"),
              role: "rhythm_groove",
              playing_style: drumPatternEn + ", " + hihatFeelEn,
              timbre_note: "HPSS perc " + Math.round(percussiveRatio * 100) + "%, swing " + swingPct + "%",
              score: percussiveRatio >= 0.24 ? 4.2 : percussiveRatio >= 0.14 ? 2.6 : 0.4
            },
            {
              id: "bass_acoustic_elec",
              name_en: subR >= 9 ? "Deep Sub / Electric Bass Foundation" : "Warm Fingered Electric / Upright Bass",
              name_zh: subR >= 9 ? "深沉電貝斯／Sub 低音基底" : "溫潤指彈電貝斯／原聲低音",
              role: "bass_foundation",
              playing_style: "anchored root-note groove supporting chord changes",
              timbre_note: "Sub " + subR + "% + Bass " + bassR + "%",
              score: (subR + bassR >= 24 ? 3.2 : 1.8)
            }
          ];
          const instrumentFamilies = famScores
            .filter((f) => f.score >= 2.2)
            .sort((a, b) => b.score - a.score)
            .slice(0, 4);

          // =========================================================
          // 模組 6：SSM 全曲自相似矩陣結構切分與真實重複副歌／主歌／Solo 辨識
          // =========================================================
          report("v4 Worker [6/6]：建構 SSM 自相似矩陣與重複副歌辨識...", 90);
          const T = secFeats.length;
          const buildSegObj = (a, b, idx, totalSegs) => {
            const len = Math.max(1, b - a);
            let rS = 0, brS = 0, flS = 0, oS = 0, voS = 0, prS = 0, loS = 0, miS = 0, hiS = 0;
            const chrA = new Float32Array(12);
            const mfccA = new Float32Array(melInfo.nMfcc);
            for (let t = a; t < b; t++) {
              const ft = secFeats[t];
              rS += ft.rmsNorm; brS += ft.brightnessNorm; flS += ft.flatness; prS += ft.percRatio;
              loS += ft.timbre[0]; miS += ft.timbre[1]; hiS += ft.timbre[2];
              oS += secOnsetRate[t] || 0; voS += secVocalOnsetRate[t] || 0;
              for (let k = 0; k < 12; k++) chrA[k] += ft.chroma[k];
              for (let k = 0; k < melInfo.nMfcc; k++) mfccA[k] += ft.mfcc[k];
            }
            for (let k = 0; k < 12; k++) chrA[k] /= len;
            for (let k = 0; k < melInfo.nMfcc; k++) mfccA[k] /= len;

            // 該段真實樂句與平均音高
            const segPhrases = phrases.filter((p) => (p.startSec + p.endSec) * 0.5 >= a && (p.startSec + p.endSec) * 0.5 < b);
            const segVadFrames = [];
            const f0St = clamp(Math.floor(a * yinFps), 0, yinFrames - 1);
            const f0Ed = clamp(Math.ceil(b * yinFps), f0St + 1, yinFrames);
            let segMidiSum = 0, segMidiCnt = 0;
            for (let k = f0St; k < f0Ed; k++) {
              if (vadClean[k]) segVadFrames.push(1);
              if (f0Midi[k] > 0) { segMidiSum += f0Midi[k]; segMidiCnt++; }
            }
            const segVadRatio = segVadFrames.length / Math.max(1, f0Ed - f0St);
            const avgMidi = segMidiCnt >= 3 ? Number((segMidiSum / segMidiCnt).toFixed(1)) : null;

            // 該段和弦摘要
            const segChords = chordInfo.chordSegments.filter((c) => (c.startSec + c.endSec) * 0.5 >= a && (c.startSec + c.endSec) * 0.5 < b);
            const localChordStr = segChords.slice(0, 6).map((c) => c.name).join(" → ");

            // 轉場音效判斷
            let transitionSfx = "none";
            if (idx > 0 && a >= 2) {
              const prevR = (secFeats[a - 2].rmsNorm + secFeats[a - 1].rmsNorm) * 0.5;
              const curR = secFeats[a].rmsNorm;
              if (prevR < 0.25 && curR > 0.55) transitionSfx = "dramatic pause / impact drop";
              else if (secFeats[a - 1].timbre[2] > secFeats[a - 2].timbre[2] * 1.18 && curR >= prevR) transitionSfx = "riser swell / reverse cymbal";
              else if ((secOnsetRate[a] || 0) >= 4 && curR > prevR + 0.12) transitionSfx = "drum fill";
              else if ((secFeats[a - 2].timbre[2] + secFeats[a - 1].timbre[2]) * 0.5 > hiS / len + 0.15) transitionSfx = "cymbal decay";
            }

            return {
              start: a, end: Math.min(durationSec, b), len,
              avgRmsNorm: rS / len, avgBrightness: brS / len, avgFlatness: flS / len,
              avgPercRatio: prS / len, avgOnset: oS / len, avgVocalOnset: voS / len,
              avgLow: loS / len, avgMid: miS / len, avgHi: hiS / len,
              chrAvg: chrA, mfccAvg: mfccA, transitionSfx,
              segVadRatio, avgMidi, avgPitchNote: avgMidi ? midiToNote(avgMidi) : "",
              phrases: segPhrases, localChords: localChordStr
            };
          };

          let rawSegs = [];
          if (T < 16) {
            rawSegs = [buildSegObj(0, durationSec, 0, 1)];
          } else {
            const frameSim = (i, j) => {
              const a = secFeats[i], b = secFeats[j];
              const sc = cosSim(a.chroma, b.chroma);
              const sm = cosSim(a.mfcc, b.mfcc);
              const sr = 1 - Math.min(1, Math.abs(a.rmsNorm - b.rmsNorm) * 1.3);
              const sp = 1 - Math.min(1, Math.abs(a.percRatio - b.percRatio) * 1.4);
              return 0.36 * sc + 0.34 * sm + 0.18 * sr + 0.12 * sp;
            };
            const L = clamp(Math.round(T / 18), 6, 13);
            const novelty = new Float32Array(T);
            const sigma = L * 0.5;
            const gW = new Float32Array(L * 2);
            for (let k = -L; k < L; k++) { const d = k + 0.5; gW[k + L] = Math.exp(-(d * d) / (2 * sigma * sigma)); }
            for (let t = L; t < T - L; t++) {
              let wi = 0, ac = 0, wW = 0, wA = 0;
              for (let di = -L; di < L; di++) {
                const w1 = gW[di + L], g1 = di < 0 ? 0 : 1;
                for (let dj = di; dj < L; dj++) {
                  const w = w1 * gW[dj + L], s = frameSim(t + di, t + dj), g2 = dj < 0 ? 0 : 1;
                  if (g1 === g2) { wi += w * s; wW += w; } else { ac += w * s; wA += w; }
                }
              }
              novelty[t] = Math.max(0, (wW ? wi / wW : 0) - (wA ? ac / wA : 0));
            }
            const novSm = new Float32Array(T);
            for (let t = 1; t < T - 1; t++) novSm[t] = 0.25 * novelty[t - 1] + 0.5 * novelty[t] + 0.25 * novelty[t + 1];

            const minLen = clamp(Math.round(T / 14), 8, 18);
            const targetCount = clamp(Math.round(T / 27), 4, 10);
            const cands = [];
            for (let t = Math.max(minLen, 7); t < T - Math.max(minLen, 7); t++) {
              if (novSm[t] > 0.022 && novSm[t] >= novSm[t - 1] && novSm[t] >= novSm[t + 1]) cands.push({ t, score: novSm[t] });
            }
            cands.sort((a, b) => b.score - a.score);
            const cuts = [0];
            for (const p of cands) {
              if (cuts.length - 1 >= targetCount - 1) break;
              if (cuts.every((c) => Math.abs(c - p.t) >= minLen) && T - p.t >= minLen) cuts.push(p.t);
            }
            cuts.push(T);
            cuts.sort((a, b) => a - b);
            if (cuts.length <= 2 && T >= 45) {
              const k = clamp(Math.round(T / 30), 3, 6);
              cuts.length = 0;
              for (let i = 0; i <= k; i++) cuts.push(Math.round((i * T) / k));
            }
            for (let s = 0; s < cuts.length - 1; s++) {
              rawSegs.push(buildSegObj(cuts[s], cuts[s + 1], s, cuts.length - 1));
            }
          }

          // 計算各段相對能量（1..10）
          const maxSR = Math.max(...rawSegs.map((s) => s.avgRmsNorm), 0.1);
          const minSR = Math.min(...rawSegs.map((s) => s.avgRmsNorm), 0);
          const rSpan = Math.max(0.18, maxSR - minSR);
          rawSegs.forEach((s) => {
            const rel = (s.avgRmsNorm - minSR) / rSpan;
            const pBoost = clamp(s.avgOnset / 5.0, 0, 1) * 0.18;
            s.energyLevel = Math.round(clamp(1 + (rel * 0.85 + pBoost) * 9, 1, 10));
          });

          // SSM 段落間相似度聚類（辨識真正重複的 Chorus / Verse 群組 A/B/C...）
          const S = rawSegs.length;
          const groupIds = new Array(S).fill(-1);
          let nextGroup = 0;
          const groupMembers = [];
          for (let i = 0; i < S; i++) {
            if (groupIds[i] >= 0) continue;
            const g = nextGroup++;
            groupIds[i] = g;
            const members = [i];
            for (let j = i + 1; j < S; j++) {
              if (groupIds[j] >= 0) continue;
              const cSim = cosSim(rawSegs[i].chrAvg, rawSegs[j].chrAvg);
              const mSim = cosSim(rawSegs[i].mfccAvg, rawSegs[j].mfccAvg);
              const eDiff = Math.abs(rawSegs[i].energyLevel - rawSegs[j].energyLevel);
              const totalSim = 0.52 * cSim + 0.48 * mSim;
              if (totalSim >= 0.82 && eDiff <= 2) {
                groupIds[j] = g;
                members.push(j);
              }
            }
            groupMembers.push(members);
          }
          const groupLetters = "ABCDEFGHIJKLMN";
          rawSegs.forEach((s, idx) => { s.repeatGroup = groupLetters[groupIds[idx] % groupLetters.length]; });

          // 找出最高能量重複群組作為 Chorus 群組（若無重複群組則退回高能量段）
          let chorusGroup = -1, bestChorusScore = -1;
          groupMembers.forEach((mems, gIdx) => {
            if (mems.length < 2) return;
            const avgE = mems.reduce((acc, i) => acc + rawSegs[i].energyLevel, 0) / mems.length;
            const avgVad = mems.reduce((acc, i) => acc + rawSegs[i].segVadRatio, 0) / mems.length;
            const sc = avgE + avgVad * 2.0;
            if (sc > bestChorusScore) { bestChorusScore = sc; chorusGroup = gIdx; }
          });

          const peakE = Math.max(...rawSegs.map((s) => s.energyLevel));
          const chorusIndices = chorusGroup >= 0
            ? groupMembers[chorusGroup]
            : rawSegs.map((s, idx) => ({ idx, e: s.energyLevel })).filter((x) => x.e >= Math.max(7, peakE - 1)).map((x) => x.idx);
          const lastChorusIdx = chorusIndices.length ? chorusIndices[chorusIndices.length - 1] : -1;

          const labels = new Array(S).fill("Verse");
          rawSegs.forEach((s, idx) => {
            const posRatio = ((s.start + s.end) * 0.5) / Math.max(1, durationSec);
            if (idx === 0 && S >= 3 && s.energyLevel <= 5 && s.segVadRatio < 0.35) labels[idx] = "Intro";
            else if (idx === S - 1 && S >= 3 && s.energyLevel <= 5) labels[idx] = "Outro";
            else if (chorusIndices.includes(idx)) {
              labels[idx] = (idx === lastChorusIdx && chorusIndices.length >= 2 && posRatio > 0.60) ? "Final Chorus" : "Chorus";
            } else if (idx + 1 < S && chorusIndices.includes(idx + 1) && s.energyLevel >= 4 && s.energyLevel < rawSegs[idx + 1].energyLevel && idx > 0) {
              labels[idx] = "Pre-Chorus";
            } else if (groupMembers[groupIds[idx]].length === 1 && s.energyLevel >= 7 && s.segVadRatio < 0.25 && idx > 0 && idx < S - 1) {
              labels[idx] = "Instrumental Solo";
            } else if (groupMembers[groupIds[idx]].length === 1 && posRatio >= 0.50 && posRatio <= 0.88 && s.len <= 38) {
              labels[idx] = s.energyLevel <= 4 ? "Breakdown" : "Bridge";
            } else if (s.segVadRatio < 0.18 && s.energyLevel <= 5 && idx > 0 && idx < S - 1) {
              labels[idx] = "Interlude";
            } else if (s.avgVocalOnset >= 4.8 && s.energyLevel >= 5) {
              labels[idx] = "Rap";
            } else {
              labels[idx] = "Verse";
            }
          });

          // 組裝最終段落 + 局部變速/轉調偵測
          const tempoShifts = [];
          const keyModulations = [];
          const gKey = keyInfo.best.name, gRel = keyInfo.best.relative;

          const sections = rawSegs.map((s, idx) => {
            const lbl = labels[idx];
            const prevE = idx > 0 ? rawSegs[idx - 1].energyLevel : s.energyLevel;
            const nextE = idx + 1 < S ? rawSegs[idx + 1].energyLevel : s.energyLevel;

            let vocalPresence = "lead_only";
            if (lbl === "Intro" || lbl === "Outro" || lbl === "Interlude" || lbl === "Instrumental Solo") {
              vocalPresence = s.segVadRatio < 0.20 ? "instrumental" : "adlib_humming";
            } else if (s.avgVocalOnset >= 4.8) vocalPresence = "spoken";
            else if (s.energyLevel >= 8) vocalPresence = "lead_with_backing";
            else if (s.segVadRatio < 0.16 && s.avgVocalOnset < 1.2) vocalPresence = "instrumental";

            let tensionPhase = "setup";
            if (lbl === "Outro") tensionPhase = "lingering";
            else if (lbl === "Final Chorus" || s.energyLevel === peakE) tensionPhase = "peak";
            else if (lbl === "Chorus") tensionPhase = "release";
            else if (lbl === "Pre-Chorus" || nextE > s.energyLevel + 1) tensionPhase = "build";
            else if (lbl === "Bridge" || lbl === "Breakdown" || (prevE >= 7 && s.energyLevel <= prevE - 2)) tensionPhase = "pullback";

            const modeBase = keyInfo.best.mode === "major" ? 1.1 : -1.1;
            const valence = Number(clamp(modeBase + (s.avgBrightness - 0.45) * 3.8 + (s.energyLevel - 5) * 0.25, -5, 5).toFixed(1));

            // 局部 BPM 與局部調性
            const lb = s.len >= 10 ? estWinBpm(s.start, s.end) : { bpm: null, conf: 0 };
            const localBpm = lb.bpm || estBpm;
            const isTempoShift = Boolean(lb.bpm && s.len >= 10 && lb.conf >= 40 && Math.abs(lb.bpm - estBpm) >= 9 && Math.abs(lb.bpm - estBpm * 2) > 7 && Math.abs(lb.bpm * 2 - estBpm) > 7);
            if (isTempoShift) tempoShifts.push(fmtMMSS(s.start) + "–" + fmtMMSS(s.end) + " " + lbl + ": ~" + lb.bpm + " BPM（全局 ~" + estBpm + "）");

            const lk = detectKeys24(Array.from(s.chrAvg));
            const isKeyShift = Boolean(s.len >= 8 && lk.confidence >= 56 && lk.best.name !== gKey && lk.best.name !== gRel);
            if (isKeyShift) keyModulations.push(fmtMMSS(s.start) + "–" + fmtMMSS(s.end) + " " + lbl + ": " + lk.best.name + "（信心 " + lk.confidence + "%）");

            const repTag = "群組 " + s.repeatGroup;
            let roleDesc = "中段敘事與織度維持（" + repTag + "）";
            let shiftDesc = "Balanced harmonic bed" + (s.avgPercRatio > 0.26 ? ", steady groove" : ", light percussion");
            if (lbl === "Intro") { roleDesc = "建立空間感、調性與引子動機"; shiftDesc = s.avgPercRatio < 0.16 ? "Sparse melodic opening, drumless room tone" : "Rhythmic intro groove establishing pulse"; }
            else if (lbl === "Outro") { roleDesc = "能量收束淡出留下餘韻"; shiftDesc = "Gradual pullback into sparse resolved ending"; }
            else if (lbl === "Pre-Chorus") { roleDesc = "張力與節奏密度上推蓄力"; shiftDesc = "Rising rhythmic density, building harmonic tension toward chorus"; }
            else if (lbl === "Chorus") { roleDesc = "重複高能量核心鉤子（" + repTag + "）"; shiftDesc = "Full spectrum lift, expanded dynamics" + (s.avgPitchNote ? ", higher vocal register (~" + s.avgPitchNote + ")" : ""); }
            else if (lbl === "Final Chorus") { roleDesc = "全曲最高張力與終極釋放（" + repTag + "）"; shiftDesc = "Peak dynamic climax, widest harmonic layers" + (isKeyShift ? ", modulation lift to " + lk.best.name : ""); }
            else if (lbl === "Instrumental Solo") { roleDesc = "高能量器樂獨奏段（非重複副歌）"; shiftDesc = "Featured instrumental solo spotlight over full backing"; }
            else if (lbl === "Bridge") { roleDesc = "和聲與音色對比轉折（" + repTag + "）"; shiftDesc = "Contrasting chord color, shifted dynamic contour"; }
            else if (lbl === "Breakdown") { roleDesc = "抽空鼓組或低頻製造呼吸留白"; shiftDesc = "Drums drop back, stripped-back intimate texture"; }
            else if (lbl === "Interlude") { roleDesc = "器樂過渡與呼吸喘息"; shiftDesc = "Instrumental connecting passage, vocal pause"; }
            else if (lbl === "Rap") { roleDesc = "高密集說唱節奏推進"; shiftDesc = "Tight percussive groove, rapid rhythmic vocal articulation"; }

            const avgPhraseSec = s.phrases.length
              ? Number((s.phrases.reduce((acc, p) => acc + p.durSec, 0) / s.phrases.length).toFixed(2))
              : 0;
            const avgPauseSec = s.phrases.length
              ? Number((s.phrases.reduce((acc, p) => acc + p.pauseAfterSec, 0) / s.phrases.length).toFixed(2))
              : 0;
            const avgSyllables = s.phrases.length
              ? Math.round(s.phrases.reduce((acc, p) => acc + p.estSyllables, 0) / s.phrases.length)
              : 0;

            return {
              id: "sec_" + String(idx + 1).padStart(2, "0"),
              order: idx + 1,
              label: lbl,
              repeat_group: s.repeatGroup,
              start_mmss: fmtMMSS(s.start),
              end_mmss: fmtMMSS(s.end),
              start_sec: s.start,
              end_sec: s.end,
              energy_level: s.energyLevel,
              vocal_presence: vocalPresence,
              dynamic_role: roleDesc,
              arrangement_shift: shiftDesc,
              transition_sfx: s.transitionSfx,
              local_bpm: localBpm,
              local_bpm_conf: lb.conf || 0,
              is_tempo_shift: isTempoShift,
              local_key: lk.best.name,
              local_key_conf: lk.confidence,
              is_key_shift: isKeyShift,
              local_chords: s.localChords,
              percussive_ratio: Number(s.avgPercRatio.toFixed(2)),
              avg_pitch_note: s.avgPitchNote,
              avg_pitch_midi: s.avgMidi,
              phrase_count: s.phrases.length,
              avg_phrase_sec: avgPhraseSec,
              avg_pause_sec: avgPauseSec,
              est_syllables_per_phrase: avgSyllables,
              _avgVocalOnset: Number(s.avgVocalOnset.toFixed(2)),
              _avgOnset: Number(s.avgOnset.toFixed(2)),
              _tensionPhase: tensionPhase,
              _valence: valence,
              _intensity: s.energyLevel
            };
          });

          // 計算主歌 → 副歌音高跳升半音數（Register Shift）
          const verseMidis = sections.filter((s) => s.label === "Verse" && s.avg_pitch_midi).map((s) => s.avg_pitch_midi);
          const chorusMidis = sections.filter((s) => (s.label === "Chorus" || s.label === "Final Chorus") && s.avg_pitch_midi).map((s) => s.avg_pitch_midi);
          let chorusPitchLiftSemitones = null;
          if (verseMidis.length && chorusMidis.length) {
            const vAvg = verseMidis.reduce((a, b) => a + b, 0) / verseMidis.length;
            const cAvg = chorusMidis.reduce((a, b) => a + b, 0) / chorusMidis.length;
            chorusPitchLiftSemitones = Number((cAvg - vAvg).toFixed(1));
          }

          const harmonicRhythmBeats = Number(clamp((chordInfo.avgChordSec * estBpm) / 60, 1, 16).toFixed(1));
          const ssmFormString = sections.map((s) => s.repeat_group).join("-");

          return {
            engineVersion:"studio_4.0",
            cross:{acf:acBpm,interval:intervalBpm,comb:combBpm,ks:weakTonal?null:keyInfo.ks,peaks:weakTonal?null:keyInfo.alt},
            chordAudit,trend,
            durationSec, sampleRate: nativeSr, channels,
            estBpm, tempoConfidence, pulseSupport, keyAgreement,
            altBpmHalf: altHalf, altBpmDouble: altDouble,
            meter, meterConfidence, swingHint,
            avgOnsetRate: Number((allPeaks / Math.max(1, n100 / actualFps)).toFixed(2)),
            estKey: keyInfo.best.name, keyMode: keyInfo.best.mode,
            keyConfidence: keyInfo.confidence, keyRelative: keyInfo.best.relative,
            keyTop3: keyInfo.top3, globalChroma: globalChromaNorm,
            avgRmsDb, peakDb, crestFactorDb, dynamicRangeDb,
            specStats, bars, energyCurve32: curve32, climaxPosRatio,
            sections, tempoShifts, keyModulations,
            // v4 MIR 擴充欄位
            hpss: {
              percussiveRatio,
              harmonicRatio: Number((1 - percussiveRatio).toFixed(3))
            },
            tuning: {
              offsetCents: tuningOffsetCents,
              refA4Hz
            },
            chords: {
              topProgression: chordInfo.topProgression,
              topRomanProgression: chordInfo.topRomanProgression,
              harmonicRhythmBeats,
              chordVariety: chordInfo.chordVariety,
              diatonicRatio: chordInfo.diatonicRatio,
              chordColorTag: chordInfo.chordColorTag
            },
            groove: {
              beatsCount: beats.length,
              tempoStabilityPct,
              tempoFeelTag,
              swingPct,
              drumPatternId,
              drumPatternEn,
              drumPatternZh,
              hihatFeelEn,
              stepsPerBar,
              kick16,
              snare16,
              hat16
            },
            vocalMir: {
              vocalActivityRatio,
              pitchLowNote,
              pitchHighNote,
              pitchRangeStr,
              pitchSpanSemitones,
              medianPitchHz,
              medianPitchNote,
              autoVocalType,
              autoVocalLabelZh,
              autoVocalDescEn,
              stepwiseRatio,
              vibratoPresencePct,
              vibratoRateHz,
              chorusPitchLiftSemitones,
              totalPhrases: phrases.length,
              avgPhraseSec: phrases.length ? Number((phrases.reduce((a, p) => a + p.durSec, 0) / phrases.length).toFixed(2)) : 0,
              avgPauseSec: phrases.length > 1 ? Number((phrases.slice(0, -1).reduce((a, p) => a + p.pauseAfterSec, 0) / (phrases.length - 1)).toFixed(2)) : 0
            },
            timbreMir: {
              attackSharpness,
              sustainRatio,
              hnrDb,
              instrumentFamilies
            },
            ssmFormString
          };
        }

        return { runDspV4Pipeline };
      }
export { dspV4EngineKernel };
