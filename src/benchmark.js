import {read53} from './creator.js'
import { DEMO_RESULT } from './examples.js';
import { $, els, state } from './state.js';
import { escapeHtml, fmtMMSS, showToast } from './utils.js';
import { PITCH_NAMES, RELATIVE_MINOR_MAP, RELATIVE_MAJOR_MAP, clamp, pearsonCorr, cosineSim } from './spectrum.js';
import { analyzeAudioBufferCore } from './worker.js';
import { jobs, validateSound } from './review.js';
import { buildSunoV6InstructionPack, updateSunoPackPreview } from './suno.js';
/* ========================
         12D. Pillar 3: v41 8 維度 MIR v4 深度雷達回測 ＋ 多輪迭代追蹤 ＋ 精準二輪 Diff Patch
      ======================== */
      const BENCH_QUICK_ISSUES = [
        { id: "synth_fake", label: "樂器偏合成／不夠原聲", detail: "Suno 成品的樂器音色偏電子或合成感，缺乏原曲真實樂器的木頭共鳴／弓弦擦弦質感。" },
        { id: "too_modern", label: "太現代／太吵太滿", detail: "整體編曲過於現代流行或混音太擠太滿，缺乏原曲的年代溫度與空間呼吸留白。" },
        { id: "groove_off", label: "鼓組律動型態跑偏", detail: "鼓點打法、反拍切分或搖擺感與原曲不同（例如 Half-Time 被打成四四拍直踩，或無鼓曲被亂加鼓）。" },
        { id: "pitch_register", label: "人聲音高／音區偏離", detail: "主唱聲線性別、音域高度或副歌高音跳升幅度與原曲有明顯落差。" },
        { id: "vocal_off", label: "唱腔過油或太乾", detail: "人聲氣聲比例、抖音或唱腔張力與原曲有落差（過油膩、過緊或情感太乾）。" },
        { id: "weak_climax", label: "副歌爆發與反差不夠", detail: "主歌到副歌的動態落差不夠明顯，高潮點沒有拉開應有的張力。" },
        { id: "rushed_tail", label: "段落搶拍或尾段拖戲", detail: "歌曲節奏趕拍、段落被壓縮，或尾奏收尾不夠乾脆。" },
        { id: "hokkien_tone", label: "台語咬字／倒字偏掉", detail: "台語發音出現國語腔或關鍵詞倒字，需調整句型避開入聲短韻或拗口字。" }
      ];

      function parseKeyRootAndMode(keyStr) {
        const s = String(keyStr || "").trim().replace('♭','b').replace('♯','#').replace('大調',' major').replace('小調',' minor').replace(/^([A-G][#b]?)m$/i,'$1 minor');
        const m = s.match(/\b([A-G](?:#|b)?)\s*(major|minor|maj|min)\b/i);
        if (!m) return null;
        const enh = { "Db": "C#", "D#": "Eb", "Gb": "F#", "G#": "Ab", "A#": "Bb" };
        let root = m[1][0].toUpperCase() + (m[1][1] || "");
        if (enh[root]) root = enh[root];
        const idx = PITCH_NAMES.indexOf(root);
        const mode = m[2].toLowerCase().startsWith("min") ? "minor" : "major";
        return { root, idx, mode, name: `${root} ${mode}` };
      }

      function compareOriginalVsSunoDsp(origMeta, origData, sunoMeta, sunoFileName) {
        const hasOrigDsp = Boolean(origMeta && origMeta.specStats?.bands?.length);
        const ov = origData?.track_overview || {};
        const bpm=v=>Number(v)>=30&&Number(v)<=300?Number(v):null
        const origBpm=bpm(ov.estimated_bpm??(origMeta?.tempoConfidence<35?null:origMeta?.estBpm))
        const meter=x=>String(x||'').match(/^(\d+\/\d+)/)?.[1]||''
        const origMeter=meter(ov.time_signature||origMeta?.meter)
        const origKeyStr=String(ov.estimated_key||origMeta?.estKey||'').split('（')[0].trim()
        const sunoBpm=sunoMeta.tempoConfidence<35?null:bpm(sunoMeta.estBpm),sunoMeter=meter(sunoMeta.meter)
        const sunoKeyStr=sunoMeta.keyConfidence<35?'':sunoMeta.estKey||''
        const bpmDiff=origBpm&&sunoBpm?sunoBpm-origBpm:0
        const absBpmDiff = Math.abs(bpmDiff);
        const isHalfDoubleAlias = Boolean(origBpm && sunoBpm && (Math.abs(sunoBpm * 2 - origBpm) <= 6 || Math.abs(sunoBpm - origBpm * 2) <= 6));
        const meterMatch = origMeter && sunoMeter ? (origMeter === sunoMeter) : true;
        let bpmScore = null;
        let bpmDetail = "";
        if (origBpm && sunoBpm) {
          if (isHalfDoubleAlias) {
            bpmScore = null;
            bpmDetail = `基準 ~${origBpm} vs Suno ~${sunoBpm} BPM（⚠️ 疑似半／倍拍，請試聽，拍號 ${origMeter}→${sunoMeter}）`;
          } else {
            bpmScore = Math.round(clamp(100 - absBpmDiff * 3.8 - (meterMatch ? 0 : 14), 15, 100));
            bpmDetail = `基準 ~${origBpm} vs Suno ~${sunoBpm} BPM（差 ${bpmDiff >= 0 ? "+" : ""}${bpmDiff}｜拍號 ${!origMeter||!sunoMeter ? "缺少對照" : meterMatch ? "吻合" : `${origMeter}→${sunoMeter}`}）`;
          }
        } else {
          bpmDetail = `速度缺少對照（基準 ${origBpm??"—"} ／ 成品 ${sunoBpm??"—"}）`;
        }

        // 2. 調性與和聲色度（14%）
        const okObj = parseKeyRootAndMode(origKeyStr);
        const skObj = parseKeyRootAndMode(sunoKeyStr);
        let chromaSim = null;
        if (hasOrigDsp && Array.isArray(origMeta.globalChroma) && Array.isArray(sunoMeta.globalChroma)) {
          chromaSim = cosineSim(origMeta.globalChroma, sunoMeta.globalChroma);
        }
        let keyScore = null;
        let keyDetail = `${origKeyStr || "未知"} vs ${sunoKeyStr}`;
        if (okObj && skObj) {
          const sameKey = okObj.name === skObj.name;
          const isRel = (okObj.mode === "major" && RELATIVE_MINOR_MAP[okObj.root] === skObj.name) ||
                        (okObj.mode === "minor" && RELATIVE_MAJOR_MAP[okObj.root] === skObj.name);
          const sameMode = okObj.mode === skObj.mode;
          const semiDist = (okObj.idx >= 0 && skObj.idx >= 0) ? Math.min(Math.abs(okObj.idx - skObj.idx), 12 - Math.abs(okObj.idx - skObj.idx)) : 3;
          const baseKeyPts = sameKey ? 98 : isRel ? 82 : sameMode ? Math.max(55, 84 - semiDist * 5) : Math.max(35, 65 - semiDist * 5);
          if (chromaSim !== null) {
            keyScore = Math.round(clamp(baseKeyPts * 0.55 + chromaSim * 100 * 0.45, 20, 100));
            keyDetail = `${okObj.name} vs ${skObj.name}（${sameKey ? "完全吻合" : isRel ? "關係調" : sameMode ? `同調式差${semiDist}半音` : "大小調相反"}｜色度 ${Math.round(chromaSim * 100)}%）`;
          } else {
            keyScore = Math.round(baseKeyPts);
            keyDetail = `${okObj.name} vs ${skObj.name}（${sameKey ? "完全吻合" : isRel ? "關係調" : sameMode ? `同調式差${semiDist}半音` : "大小調相反"}）`;
          }
        }

        // 3. 6 頻段音色光譜（14%）
        let specScore = null;
        let specDetail = "需上傳原曲音檔以進行 6 頻段比對";
        let bandDiffs = [];
        let centroidDiff = 0;
        if (hasOrigDsp) {
          const oBands = origMeta.specStats.bands;
          const sBands = sunoMeta.specStats.bands;
          const oVec = oBands.map((b) => b.ratio);
          const sVec = sBands.map((b) => b.ratio);
          const sCos = cosineSim(oVec, sVec);
          const mae = oVec.reduce((acc, v, i) => acc + Math.abs(v - sVec[i]), 0) / 6;
          centroidDiff = (sunoMeta.specStats.spectralCentroidHz || 0) - (origMeta.specStats.spectralCentroidHz || 0);
          specScore = Math.round(clamp(sCos * 100 - mae * 1.4, 15, 100));
          bandDiffs = oBands.map((ob, i) => ({
            key: ob.key,
            label: ob.label,
            range: ob.range,
            orig: ob.ratio,
            suno: sBands[i]?.ratio ?? 0,
            delta: Number(((sBands[i]?.ratio ?? 0) - ob.ratio).toFixed(1))
          }));
          specDetail = `6 頻段相似度 ${Math.round(sCos * 100)}%｜質心差 ${centroidDiff >= 0 ? "+" : ""}${centroidDiff} Hz`;
        }

        // 4. 動態壓縮與三頻段音場寬度（10%）
        let dynScore = null;
        let dynDetail = "需原曲本機 DSP 比對 Crest 與音場";
        let crestDiff = 0, drDiff = 0, widthDiffPct = 0;
        if (hasOrigDsp) {
          crestDiff = Number((sunoMeta.crestFactorDb - origMeta.crestFactorDb).toFixed(1));
          drDiff = Number((sunoMeta.dynamicRangeDb - origMeta.dynamicRangeDb).toFixed(1));
          widthDiffPct = Math.round(((sunoMeta.specStats.stereoWidth || 0) - (origMeta.specStats.stereoWidth || 0)) * 100);
          dynScore = Math.round(clamp(100 - Math.abs(crestDiff) * 6.5 - Math.abs(drDiff) * 2.2 - Math.abs(widthDiffPct) * 0.45, 15, 100));
          dynDetail = `Crest ${origMeta.crestFactorDb}→${sunoMeta.crestFactorDb} dB（${crestDiff >= 0 ? "+" : ""}${crestDiff}）｜音場寬度差 ${widthDiffPct >= 0 ? "+" : ""}${widthDiffPct}%`;
        }

        // 5. 段落能量弧線與高潮位置（12%）
        let arcScore = null;
        let arcDetail = "";
        let arcCorr = null;
        let climaxDiffPct = 0;
        if (hasOrigDsp && Array.isArray(origMeta.energyCurve32) && Array.isArray(sunoMeta.energyCurve32)) {
          arcCorr = pearsonCorr(origMeta.energyCurve32, sunoMeta.energyCurve32);
          climaxDiffPct = Math.round((sunoMeta.climaxPosRatio - origMeta.climaxPosRatio) * 100);
          const corrPts = clamp((arcCorr + 0.25) / 1.15, 0, 1) * 100;
          arcScore = Math.round(clamp(corrPts * 0.72 + (100 - Math.abs(climaxDiffPct) * 1.4) * 0.28, 15, 100));
          arcDetail = `曲線相關 r=${arcCorr.toFixed(2)}｜高潮 ${Math.round(origMeta.climaxPosRatio * 100)}%→${Math.round(sunoMeta.climaxPosRatio * 100)}%（差 ${climaxDiffPct >= 0 ? "+" : ""}${climaxDiffPct}%）`;
        } else if (Array.isArray(origData?.sections) && origData.sections.length >= 2 && origData.sections.every(s=>s.energy_level>0&&s.end_sec>s.start_sec)) {
          const oSecs = origData.sections;
          const totalD = Math.max(1, Number(ov.duration_sec) || Number(oSecs[oSecs.length - 1]?.end_sec) || 180);
          const jsonCurve32 = [];
          let peakRatio = 0.7, maxE = -1;
          for (let i = 0; i < 32; i++) {
            const t = ((i + 0.5) / 32) * totalD;
            const seg = oSecs.find((x) => t >= (Number(x.start_sec) || 0) && t <= (Number(x.end_sec) || totalD)) || oSecs[oSecs.length - 1];
            const e = (Number(seg?.energy_level) || 5) / 10;
            jsonCurve32.push(e);
            if (e > maxE) { maxE = e; peakRatio = (i + 0.5) / 32; }
          }
          arcCorr = pearsonCorr(jsonCurve32, sunoMeta.energyCurve32);
          climaxDiffPct = Math.round((sunoMeta.climaxPosRatio - peakRatio) * 100);
          const corrPts = clamp((arcCorr + 0.25) / 1.15, 0, 1) * 100;
          arcScore = Math.round(clamp(corrPts * 0.72 + (100 - Math.abs(climaxDiffPct) * 1.4) * 0.28, 15, 100));
          arcDetail = `對照 JSON 曲線 r=${arcCorr.toFixed(2)}｜高潮差 ${climaxDiffPct >= 0 ? "+" : ""}${climaxDiffPct}%`;
        }

        // 6. ★ v41 新增：HPSS 諧波／打擊織度吻合度（12%）
        let hpssScore = null;
        let hpssDetail = "需原曲本機 MIR v4 比對 HPSS 織度";
        let percDiffPct = 0;
        if (hasOrigDsp && origMeta.hpss && sunoMeta.hpss) {
          const oPerc = Math.round(origMeta.hpss.percussiveRatio * 100);
          const sPerc = Math.round(sunoMeta.hpss.percussiveRatio * 100);
          percDiffPct = sPerc - oPerc;
          const drumMismatchPenalty = (oPerc < 14 && sPerc >= 24) || (oPerc >= 24 && sPerc < 14) ? 18 : 0;
          hpssScore = Math.round(clamp(100 - Math.abs(percDiffPct) * 2.4 - drumMismatchPenalty, 15, 100));
          hpssDetail = `打擊比 原 ${oPerc}% → Suno ${sPerc}%（差 ${percDiffPct >= 0 ? "+" : ""}${percDiffPct}%）`;
        }

        // 7. ★ v41 新增：16 格微律動矩陣與搖擺吻合度（12%）
        let grooveScore = null;
        let grooveDetail = "需原曲本機 MIR v4 比對 16 格微律動";
        let grooveSimPct = null, swingDiff = 0, stabDiff = 0, patternSame = true;
        if (hasOrigDsp && [origMeta.groove,sunoMeta.groove].every(g=>g&&['kick16','snare16','hat16'].every(k=>g[k]?.length===16))) {
          const og = origMeta.groove, sg = sunoMeta.groove;
          patternSame = og.drumPatternId === sg.drumPatternId;
          swingDiff = (sg.swingPct ?? 50) - (og.swingPct ?? 50);
          stabDiff = (sg.tempoStabilityPct ?? 80) - (og.tempoStabilityPct ?? 80);
          let gSim = 0.75;
          if (og.kick16?.length && sg.kick16?.length && og.kick16.length === sg.kick16.length) {
            const kSim = cosineSim(og.kick16, sg.kick16);
            const sSim = cosineSim(og.snare16, sg.snare16);
            const hSim = cosineSim(og.hat16, sg.hat16);
            gSim = 0.40 * kSim + 0.35 * sSim + 0.25 * hSim;
          }
          grooveSimPct = Math.round(gSim * 100);
          grooveScore = Math.round(clamp(
            grooveSimPct * 0.65 + (patternSame ? 25 : 8) + clamp(10 - Math.abs(swingDiff) * 0.9, 0, 10) - Math.max(0, Math.abs(stabDiff) - 18) * 0.35,
            15, 100
          ));
          grooveDetail = `16格相似 ${grooveSimPct}%｜型態 ${patternSame ? `吻合(${og.drumPatternZh})` : `${og.drumPatternZh}→${sg.drumPatternZh}`}｜搖擺差 ${swingDiff >= 0 ? "+" : ""}${swingDiff}%`;
        }

        // 8. ★ v41 新增：YIN 主旋律音域與副歌跳升吻合度（10%）
        let vocalScore = null;
        let vocalDetail = "需原曲本機 MIR v4 比對 YIN 音域";
        let medianSemiDiff = 0, liftDiff = null;
        if (hasOrigDsp && !ov.instrumental && origMeta.vocalMir && sunoMeta.vocalMir) {
          const ovM = origMeta.vocalMir, svM = sunoMeta.vocalMir;
          if (ovM.medianPitchHz > 0 && svM.medianPitchHz > 0) {
            medianSemiDiff = Number((12 * Math.log2(svM.medianPitchHz / ovM.medianPitchHz)).toFixed(1));
            const spanDiff = Math.abs((svM.pitchSpanSemitones || 12) - (ovM.pitchSpanSemitones || 12));
            if (ovM.chorusPitchLiftSemitones !== null && svM.chorusPitchLiftSemitones !== null) {
              liftDiff = Number((svM.chorusPitchLiftSemitones - ovM.chorusPitchLiftSemitones).toFixed(1));
            }
            vocalScore = Math.round(clamp(
              100 - Math.abs(medianSemiDiff) * 5.2 - spanDiff * 1.5 - (liftDiff !== null ? Math.abs(liftDiff) * 3.5 : 0),
              15, 100
            ));
            vocalDetail = `原 ${ovM.pitchRangeStr} (${ovM.medianPitchNote}) → Suno ${svM.pitchRangeStr} (${svM.medianPitchNote}, 差 ${medianSemiDiff >= 0 ? "+" : ""}${medianSemiDiff}半音${liftDiff !== null ? `, 副歌跳升差 ${liftDiff >= 0 ? "+" : ""}${liftDiff}st` : ""})`;
          } else {
            const actDiff = Math.abs(svM.vocalActivityRatio-ovM.vocalActivityRatio);
            vocalScore = Math.round(clamp(100 - actDiff * 1.8, 25, 100));
            vocalDetail = `旋律活躍度 原 ${ovM.vocalActivityRatio}% → Suno ${svM.vocalActivityRatio}%`;
          }
        }

        const dims = [
          { key: "tempo", label: "① 速度與拍號", weight: 0.16, score: bpmScore, detail: bpmDetail },
          { key: "key", label: "② 調性與和聲色度", weight: 0.14, score: keyScore, detail: keyDetail },
          { key: "spectrum", label: "③ 6 頻段音色光譜", weight: 0.14, score: specScore, detail: specDetail },
          { key: "dynamics", label: "④ 動態與音場寬度", weight: 0.10, score: dynScore, detail: dynDetail },
          { key: "arc", label: "⑤ 能量弧線與高潮", weight: 0.12, score: arcScore, detail: arcDetail || "無原曲曲線基準" },
          { key: "hpss", label: "⑥ HPSS 諧波/打擊織度", weight: 0.12, score: hpssScore, detail: hpssDetail },
          { key: "groove", label: "⑦ 16 格微律動與搖擺", weight: 0.12, score: grooveScore, detail: grooveDetail },
          { key: "vocal", label: "⑧ YIN 音域與副歌跳升", weight: 0.10, score: vocalScore, detail: vocalDetail }
        ];

        for(const dim of dims)if(!Number.isFinite(dim.score))dim.score=null
        const validDims=dims.filter(d=>d.score!==null);
        const totalW = validDims.reduce((a, d) => a + d.weight, 0);
        const overallScore = totalW<0.5?null:Math.round(validDims.reduce((a, d) => a + d.score * d.weight, 0) / totalW);
        const grade = overallScore===null?"基準不足，僅列單項":overallScore >= 88 ? "S 級（極高保真）"
          : overallScore >= 78 ? "A 級（高度神似）"
          : overallScore >= 66 ? "B 級（輪廓吻合，可微調）"
          : overallScore >= 52 ? "C 級（明顯偏移，建議二輪修補）"
          : "D 級（風格或結構跑偏）";

        const lockedDims = validDims.filter((d) => d.score >= 80).map((d) => `${d.label}（${d.score} 分：${d.detail}）`);
        const driftDiagnostics = [];

        if (origBpm && isHalfDoubleAlias) {
          driftDiagnostics.push({
            severity: 10, dim: "速度與拍號",
            issue: `Suno 速度落入疑似半／倍拍，請試聽（原 ~${origBpm} vs Suno ~${sunoBpm} BPM）`,
            fixHint:"請先試聽重拍再選擇節拍層級，確認前先保留速度設定。"
          });
        } else if (origBpm && absBpmDiff >= 6) {
          driftDiagnostics.push({
            severity: Math.min(10, Math.round(absBpmDiff / 2)), dim: "速度與拍號",
            issue: `速度比原曲${bpmDiff > 0 ? `偏快 +${bpmDiff}` : `偏慢 ${bpmDiff}`} BPM（原 ~${origBpm} → Suno ~${sunoBpm}）`,
            fixHint: bpmDiff > 0
              ? `[-] 移除快板暗示詞 → [+] 鎖定 \`${origBpm} BPM, unhurried laid-back pocket\`；Exclude 加入 \`fast tempo, upbeat, rushed\`。`
              : `[-] 移除抒情慢詞 → [+] 鎖定 \`${origBpm} BPM, crisp steady driving pulse\`；Exclude 加入 \`slow ballad, dragging\`。`
          });
        }
        if (!meterMatch) {
          driftDiagnostics.push({
            severity: 8, dim: "速度與拍號",
            issue: `拍號不一致（基準 ${origMeter} → Suno ${sunoMeter}）`,
            fixHint: `[+] Styles 前 120 字元鎖定 \`${origMeter} time signature\` 與對應重音律動。`
          });
        }
        if (okObj && skObj && okObj.mode !== skObj.mode) {
          driftDiagnostics.push({
            severity: 8, dim: "調性與和聲",
            issue: `大小調色彩翻轉（原 ${okObj.mode} → Suno ${skObj.mode}）`,
            fixHint: okObj.mode === "minor"
              ? `[-] 移除明亮大調詞 → [+] 強化 \`bittersweet minor-key tension, melancholic harmony\`；Exclude 加 \`bright, cheerful, happy\`。`
              : `[-] 移除暗黑憂鬱詞 → [+] 強化 \`warm major-key lift, hopeful diatonic harmony\`；Exclude 加 \`dark, gloomy, ominous\`。`
          });
        }
        if (hpssScore !== null && Math.abs(percDiffPct) >= 10) {
          driftDiagnostics.push({
            severity: percDiffPct > 15 ? 9 : 7, dim: "HPSS 諧波/打擊織度",
            issue: percDiffPct > 0
              ? `Suno 鼓組與打擊過重（打擊比高出 +${percDiffPct}%，原 ${Math.round(origMeta.hpss.percussiveRatio * 100)}% → Suno ${Math.round(sunoMeta.hpss.percussiveRatio * 100)}%）`
              : `Suno 打擊力道與鼓組存在感不足（打擊比低了 ${percDiffPct}%）`,
            fixHint: percDiffPct > 0
              ? `[-] 減弱鼓組動詞 → [+] 改寫為 \`${Math.round(origMeta.hpss.percussiveRatio * 100) < 14 ? "drumless acoustic flow, sustained harmonic bed" : "soft restrained brushed percussion"}\`；Exclude 加入 \`heavy drums, punchy kick, loud snare\`；Style Influence 調至 85–90%。`
              : `[+] 前移鼓組與起音描寫（\`crisp defined acoustic kit, prominent rhythmic attack\`）；Exclude 移除可能壓抑鼓組的字眼。`
          });
        }
        if (grooveScore !== null && (!patternSame || Math.abs(swingDiff) >= 6 || (grooveSimPct !== null && grooveSimPct < 74))) {
          driftDiagnostics.push({
            severity: !patternSame ? 8 : 6, dim: "16 格微律動與搖擺",
            issue: `鼓點型態或搖擺偏移（原「${origMeta.groove.drumPatternZh}」/搖擺${origMeta.groove.swingPct}% → Suno「${sunoMeta.groove.drumPatternZh}」/搖擺${sunoMeta.groove.swingPct}%）`,
            fixHint: `[-] 移除通用 drum 詞 → [+] 前 160 字元直接寫入 \`${origMeta.groove.drumPatternEn}, ${origMeta.groove.hihatFeelEn}${origMeta.groove.swingPct >= 56 ? ", subtle swung groove" : ", straight tight pocket"}\`；Exclude 加入 \`${sunoMeta.groove.drumPatternId === "four_on_the_floor" ? "four-on-the-floor club beat, dance kick" : "generic pop beat"}\`。`
          });
        }
        if (vocalScore !== null && (Math.abs(medianSemiDiff) >= 3.2 || (liftDiff !== null && Math.abs(liftDiff) >= 2.5))) {
          driftDiagnostics.push({
            severity: Math.abs(medianSemiDiff) >= 5 ? 8 : 6, dim: "YIN 音域與副歌跳升",
            issue: `主旋律音域或副歌張力偏移（中位音高差 ${medianSemiDiff >= 0 ? "+" : ""}${medianSemiDiff} 半音${liftDiff !== null ? `；副歌跳升差 ${liftDiff >= 0 ? "+" : ""}${liftDiff} 半音` : ""}）`,
            fixHint: medianSemiDiff > 3
              ? `[-] 移除 high/soaring 過高聲線詞 → [+] 鎖定低沉溫暖音區（\`${origMeta.vocalMir.autoVocalDescEn}, grounded lower-mid register\`）並鎖定 Vocal Gender。`
              : medianSemiDiff < -3
              ? `[-] 移除低沉 baritone/dark 詞 → [+] 拉亮音區（\`${origMeta.vocalMir.autoVocalDescEn}, clear lifted upper-mid chorus register\`）。`
              : `[+] 於 \`[Chorus | lifted higher vocal register, open belted vowels]\` 明確拉開主副歌音高對比。`
          });
        }
        if (hasOrigDsp) {
          const highDelta = ((bandDiffs.find((b) => b.key === "presence")?.delta || 0) + (bandDiffs.find((b) => b.key === "air")?.delta || 0));
          const lowDelta = ((bandDiffs.find((b) => b.key === "sub")?.delta || 0) + (bandDiffs.find((b) => b.key === "bass")?.delta || 0));
          if (highDelta >= 7 || centroidDiff >= 450) {
            driftDiagnostics.push({
              severity: 7, dim: "6 頻段音色光譜",
              issue: `高頻與明亮度偏高（Presence+Air +${highDelta.toFixed(1)}%，質心 +${centroidDiff} Hz）`,
              fixHint: `[-] 移除 bright/sparkling → [+] 改 \`warm muted analog tone, mellow rolled-off highs\`；Exclude 加 \`harsh treble, shrill synth, bright glossy pop\`。`
            });
          } else if (highDelta <= -7 || centroidDiff <= -450) {
            driftDiagnostics.push({
              severity: 7, dim: "6 頻段音色光譜",
              issue: `偏悶暗、高頻空氣感不足（Presence+Air ${highDelta.toFixed(1)}%，質心 ${centroidDiff} Hz）`,
              fixHint: `[+] 補入 \`crisp airy top-end, clear acoustic detail, defined upper presence\`；Exclude 加 \`muddy, muffled lo-fi\`。`
            });
          }
          if (lowDelta >= 8) {
            driftDiagnostics.push({
              severity: 7, dim: "6 頻段音色光譜",
              issue: `低頻／超低頻過重（Sub+Bass +${lowDelta.toFixed(1)}%）`,
              fixHint: `[-] 縮減 bass/sub 描述 → [+] 改輕盈清晰低頻；Exclude 加 \`heavy 808 sub bass, boomy bass, club sub drop\`。`
            });
          } else if (lowDelta <= -8) {
            driftDiagnostics.push({
              severity: 6, dim: "6 頻段音色光譜",
              issue: `低頻基底偏薄（Sub+Bass ${lowDelta.toFixed(1)}%）`,
              fixHint: `[+] 補強 \`warm deep bass foundation, anchored root low end\`。`
            });
          }
          if (crestDiff <= -2.8) {
            driftDiagnostics.push({
              severity: 6, dim: "動態與音場寬度",
              issue: `比原曲過度壓縮偏吵（Crest 降 ${crestDiff} dB）`,
              fixHint: `[+] 加入 \`open wide natural acoustic dynamics, intimate sparse verse\`；Exclude 加 \`over-compressed loudness, wall of sound\`；將 Style Influence 微降至 78–84%。`
            });
          } else if (crestDiff >= 3.2) {
            driftDiagnostics.push({
              severity: 5, dim: "動態與音場寬度",
              issue: `動態偏鬆散力道不足（Crest 多 +${crestDiff} dB）`,
              fixHint: `[+] 加入 \`tight punchy studio mix, cohesive rhythmic drive\`。`
            });
          }
          if (Math.abs(widthDiffPct) >= 18) {
            driftDiagnostics.push({
              severity: 5, dim: "動態與音場寬度",
              issue: `音場寬度落差（${widthDiffPct > 0 ? `偏寬 +${widthDiffPct}%` : `偏窄 ${widthDiffPct}%`}）`,
              fixHint: widthDiffPct > 0 ? `[+] 改 \`focused intimate centered mix, dry close room\`。` : `[+] 補強 \`wide panoramic stereo soundstage, lush hall depth\`。`
            });
          }
        }
        if (arcScore !== null && arcScore < 70) {
          driftDiagnostics.push({
            severity: 7, dim: "能量弧線與高潮",
            issue: `能量起伏或高潮時機偏移（r=${arcCorr !== null ? arcCorr.toFixed(2) : "-"}，高潮差 ${climaxDiffPct >= 0 ? "+" : ""}${climaxDiffPct}%）`,
            fixHint: `[+] 強化 Styles 尾端走向句，並於 \`[Bridge | drums drop out]\` → \`[Final Chorus | peak dynamic lift]\` 拉開張力對比。`
          });
        }

        driftDiagnostics.sort((a, b) => b.severity - a.severity);

        return {
          sunoFileName: sunoFileName || "Suno 生成音檔",
          hasOrigDsp,dimensions:validDims.length,weight:Math.round(totalW*100),
          overallScore,
          grade,
          dims,
          bandDiffs,
          lockedDims,
          driftDiagnostics,
          sunoSummary: {
            duration: fmtMMSS(sunoMeta.durationSec),
            bpm: sunoBpm??"—",
            meter: sunoMeter||"—",
            key: sunoKeyStr,
            crest: sunoMeta.crestFactorDb,
            centroid: sunoMeta.specStats.spectralCentroidHz,
            widthPct: Math.round((sunoMeta.specStats.stereoWidth || 0) * 100),
            percPct: sunoMeta.hpss ? Math.round(sunoMeta.hpss.percussiveRatio * 100) : null,
            drumPatternZh: sunoMeta.groove?.drumPatternZh || "-",
            vocalRange: sunoMeta.vocalMir?.pitchRangeStr || "-"
          }
        };
      }

      function buildRound2DiffPatchPrompt(report, origData, variant) {
        if (!report) return "";
        const target = ["both", "chatgpt", "gemini"].includes(variant) ? variant : (state.fidelityPromptTarget || "both");
        const r1Styles = (state.sunoEvalRound1Styles || "").trim() || report.defaultStyles || "（使用者未貼入上一輪 Styles，請依據原曲基準與 8 維度偏差直接重寫 Patch）";
        const origExcl = state.evalExclude54 ?? report.defaultExclude ?? "-";
        const quickIssues = (state.sunoEvalQuickIssues || [])
          .map((id) => BENCH_QUICK_ISSUES.find((x) => x.id === id))
          .filter(Boolean);
        const subjNote = (state.sunoEvalSubjNote || "").trim();
        const hist = Array.isArray(state.sunoEvalHistory) ? state.sunoEvalHistory : [];
        const roundNo = (hist.at(-1)?.round||1);

        const histTrendLine = hist.length >= 2
          ? `- 多輪收斂軌跡：${hist.map((h) => `R${h.round} ${h.overallScore??"—"}分`).join(" → ")}`
          : "";

        const dimTable = report.dims
          .map((d) => `| ${d.label} | ${d.score !== null ? `${d.score}/100` : "略過"} | ${d.score !== null ? (d.score >= 80 ? "✅ 達標鎖定" : d.score >= 65 ? "⚠️ 輕微偏移" : "❌ 需重點修補") : "—"} | ${d.detail} |`)
          .join("\n");

        const bandDiffLine = report.bandDiffs.length
          ? report.bandDiffs.map((b) => `${b.label}: ${b.orig}%→${b.suno}% (${b.delta >= 0 ? "+" : ""}${b.delta}%)`).join("｜")
          : "（未上傳原曲音檔，無 6 頻段差值）";

        const driftLines = report.driftDiagnostics.length
          ? report.driftDiagnostics.slice(0, 5).map((d, i) => `  ${i + 1}. [${d.dim}] ${d.issue}\n     → 建議補丁：${d.fixHint}`).join("\n")
          : "  （沒有可判定的偏差，缺乏對照者不可臆測。）";

        const subjLines = [
          ...quickIssues.map((q) => `  - ${q.label}：${q.detail}`),
          subjNote ? `  - 補充聽感：${subjNote}` : ""
        ].filter(Boolean).join("\n") || "  （無額外主觀聽感，完全依 8 維度客觀偏差修補）";

        const lockedLines = report.lockedDims.length
          ? report.lockedDims.map((x) => `  - ${x}`).join("\n")
          : "  - （尚無 ≥80 分鎖定維度，請優先校準速度、調性與 HPSS 打擊織度）";

        return `【v41 8 維度 MIR v4 精準偏差修補模式（Round ${roundNo} → Round ${roundNo + 1} Minimal Diff Patch · ${target.toUpperCase()}）】
你正在執行「${report.ref54} vs Suno 生成成品」的**數據驅動單變因收斂修補**。本輪 8 維度 MIR v4 綜合評分為 **${report.overallScore??"—"} / 100（${report.grade}）**。

【最高修補原則（禁止洗掉已達標成果）】
1. **鎖定 ≥80 分達標維度不動**：保留已達標維度的核心詞彙與前段權重位置。
2. **最小差分修補（Minimal Diff）**：只針對下方 8 維度 Top 偏差與主觀聽感，做 1–4 處精準 \`[-] 移除 → [+] 替換／前移\` 修正與 Exclude 封鎖。
3. **版權與格式不變**：零藝人／原曲名、Styles 100% 純正面描述、Exclude 純名詞無 \`"no"\`。

==============================
【一、回測依據】有效 ${report.dimensions}/8，涵蓋權重 ${report.weight}%。缺少對照項目請保留不動。基準設定優先於原曲。
- 基準 ${report.ref54}，${report.goal54}
- 上一輪設定 ${state.evalSettings54||"未填"}
- Suno 實測摘要：${report.sunoSummary.duration}｜~${report.sunoSummary.bpm} BPM｜${report.sunoSummary.meter}｜${report.sunoSummary.key}｜HPSS打擊 ${report.sunoSummary.percPct ?? "-"}%｜律動 ${report.sunoSummary.drumPatternZh}｜音域 ${report.sunoSummary.vocalRange}｜Crest ${report.sunoSummary.crest} dB
${histTrendLine ? `${histTrendLine}\n` : ""}| 評分維度 | 得分 | 狀態 | 量化比對細節 |
| :--- | :---: | :---: | :--- |
${dimTable}
- 6 頻段差值（Suno − 原曲）：${bandDiffLine}

【二、已達標鎖定維度（≥80 分，切勿破壞）】
${lockedLines}

【三、8 維度客觀 Top 偏差與建議補丁】
${driftLines}

【四、主觀聽感落差】
${subjLines}

【五、上一輪 Styles 與 Exclude 基準】
- 上一輪 Styles：${r1Styles}
- 上一輪 Exclude Styles：${origExcl}

==============================
【六、請按以下 5 欄輸出 Patch v${roundNo + 1}（直接貼回 Suno v6 驗證下一輪）】
1. **偏差歸因診斷（2–3 句）**：判別落差源自「核心描述不足」、「詞彙衝突」還是「Suno 模型慣性」。
2. **最小差分 Diff 清單**：用 \`[-] 移除詞 → [+] 新增／前移詞\` 列出本次修改的 1–4 處，並說明如何保護已達標維度。
3. **Suno v6 \`Styles (Patch v${roundNo + 1})\`**（單行純正面英文描述＋實際字元數）。
4. **Suno v6 \`Exclude Styles (Patch v${roundNo + 1})\`**（單行純名詞封鎖本輪跑偏元素）。
5. **滑桿與段落補丁**：明確給出本輪 \`Variety\` / \`Style Influence\` / \`Weirdness\` 建議值，並視需要附 1–2 個局部替換的 \`[Section | ...]\` 標籤補丁。`;
      }

      function renderBenchmarkLabHtml() {
        const rep = state.sunoEvalReport;
        const hist = Array.isArray(state.sunoEvalHistory) ? state.sunoEvalHistory : [];
        const hasOrigAudio = Boolean(state.audioObjectUrl);
        const sunoUrl = state.sunoEvalUrl;
        const r1Val = escapeHtml(state.sunoEvalRound1Styles || "");
        const subjVal = escapeHtml(state.sunoEvalSubjNote || "");
        const patchPrompt = rep ? buildRound2DiffPatchPrompt(rep, state.lastResult, state.fidelityPromptTarget) : "";

        const chipsHtml = BENCH_QUICK_ISSUES.map((q) => {
          const act = (state.sunoEvalQuickIssues || []).includes(q.id);
          return `<button type="button" class="bench-issue-btn${act ? " active" : ""}" data-bench-issue="${q.id}">${act ? "✓ " : ""}${escapeHtml(q.label)}</button>`;
        }).join("");

        let resultHtml = `<div class="nb-empty">尚未上傳 Suno 生成音檔。將 Suno v6 產出的 MP3／WAV 上傳至上方按鈕，即可 0 費用在瀏覽器完成「原曲 vs Suno」<strong>8 維度 MIR v4 深度雷達評分</strong>（含 HPSS 打擊織度、16 格鼓組矩陣與 YIN 音域跳升），並追蹤多輪收斂分數與一鍵產出二輪 Diff Patch。</div>`;

        if (rep) {
          const gradeCls = rep.overallScore >= 78 ? "" : rep.overallScore >= 60 ? " grade-mid" : " grade-low";
          const dimsHtml = rep.dims.map((d) => {
            const pct = d.score !== null ? d.score : 0;
            const bCls = d.score === null ? "" : d.score >= 80 ? "" : d.score >= 62 ? " mid" : " low";
            return `
              <div class="bench-dim-card">
                <div class="bench-dim-top">
                  <span>${escapeHtml(d.label)}</span>
                  <span>${d.score !== null ? `${d.score} 分` : "略過"}</span>
                </div>
                <div class="bench-dim-bar${bCls}"><span style="width:${pct}%"></span></div>
                <div class="hint">${escapeHtml(d.detail)}</div>
              </div>`;
          }).join("");

          const historyHtml = hist.length
            ? `<div class="bench-history-wrap">
                <div class="bench-history-head">
                  <strong>多輪迭代收斂追蹤（第 ${hist.at(-1)?.round} 輪，顯示近 ${hist.length} 輪）</strong>
                  <span class="hint">每次上傳新 Suno Take 自動記錄分數變化</span>
                </div>
                <div class="bench-history-list">
                  ${hist.map((h, i) => {
                    const prev=i>0&&h.overallScore!=null&&hist[i-1].key===h.key?hist[i-1].overallScore:null;
                    const diff = prev !== null ? h.overallScore - prev : null;
                    const deltaSpan = diff !== null
                      ? `<span class="${diff >= 0 ? "bench-delta-up" : "bench-delta-down"}">${diff >= 0 ? `+${diff}▲` : `${diff}▼`}</span>`
                      : "";
                    const isLatest = i === hist.length - 1;
                    return `<span class="bench-round-pill${isLatest ? " is-latest" : ""}" title="${escapeHtml(h.fileName)}">R${h.round} · ${h.overallScore??"—"}分 ${deltaSpan}</span>`;
                  }).join("")}
                </div>
              </div>`
            : "";

          const bandsHtml = rep.bandDiffs.length
            ? `<div class="bench-band-diff">
                ${rep.bandDiffs.map((b) => {
                  const dCls = Math.abs(b.delta) < 3.5 ? "ok" : b.delta > 0 ? "pos" : "neg";
                  return `<div class="bench-band-cell">
                    <div>${escapeHtml(b.label)}</div>
                    <div class="hint">${b.orig}%→${b.suno}%</div>
                    <div class="bench-band-delta ${dCls}">${b.delta >= 0 ? "+" : ""}${b.delta}%</div>
                  </div>`;
                }).join("")}
              </div>`
            : "";

          const abAudioHtml = (hasOrigAudio || sunoUrl)
            ? `<div class="bench-ab-audio">
                ${hasOrigAudio ? `<div class="bench-audio-box"><strong>原曲參考（A）</strong><audio controls preload="metadata" src="${escapeHtml(state.audioObjectUrl)}"></audio></div>` : ""}
                ${sunoUrl ? `<div class="bench-audio-box"><strong>Suno 生成成品（B：${escapeHtml(rep.sunoFileName)}）</strong><audio id="benchPlayer54" controls preload="metadata" src="${escapeHtml(sunoUrl)}"></audio></div>` : ""}
              </div>`
            : "";

          const driftsHtml = rep.driftDiagnostics.length
            ? `<div class="alert warn" style="margin-bottom:10px;">
                <strong>8 維度自動偵測 Top 偏差（將自動寫入下一輪 Diff Patch）：</strong>
                ${rep.driftDiagnostics.slice(0, 5).map((d) => `<div>• <strong>${escapeHtml(d.dim)}：</strong>${escapeHtml(d.issue)}</div>`).join("")}
              </div>`
            : `<div class="alert ok" style="margin-bottom:10px;">未偵測到需提示的偏差。請試聽核對，資料不足的項目不計分。</div>`;

          resultHtml = `
            <div class="bench-score-banner${gradeCls}">
              <div>
                <div class="hint">${escapeHtml(rep.ref54)} · 有效 ${rep.dimensions} / 8 項 · 權重 ${rep.weight}% · ${escapeHtml(rep.goal54)}</div>
                <div class="bench-total-num">${rep.overallScore??"—"} <span style="font-size:0.86rem;font-weight:700;">/ 100 · ${escapeHtml(rep.grade)}</span></div>
              </div>
              <div class="hint">Suno 成品：${escapeHtml(rep.sunoFileName)}（${escapeHtml(rep.sunoSummary.duration)}｜~${rep.sunoSummary.bpm} BPM｜${escapeHtml(rep.sunoSummary.key)}｜打擊 ${rep.sunoSummary.percPct ?? "-"}%｜音域 ${escapeHtml(rep.sunoSummary.vocalRange)}）</div>
            </div>
            ${historyHtml}
            <details><summary>本機回測紀錄與設定</summary>${hist.map(h=>'<details><summary>R'+h.round+' · '+escapeHtml(h.reference)+' · '+escapeHtml(h.fileName)+'</summary><pre class="code-out" data-round54="'+h.round+'">'+escapeHtml(JSON.stringify(h.snapshot,null,2))+'</pre></details>').join('')}</details>
            ${abAudioHtml}
            <p class="hint">成品本機信心指標　速度 ${Number(rep.tempoConfidence)||'—'} ／ 調性 ${Number(rep.keyConfidence)||'—'}。低於 35 時暫不採計。其他特徵以列出的測量差異為準，尚無校準信心值。</p>
            ${Number.isFinite(rep.peak)?'<button type="button" data-peak54="'+rep.peak+'">從高潮前試聽 '+fmtMMSS(rep.peak)+'</button>':''}
            <div class="bench-dim-grid">${dimsHtml}</div>
            ${bandsHtml}
            ${driftsHtml}
            <div class="bench-patch-box">
              <div class="suno-field-head">
                <strong style="font-size:0.85rem;color:var(--tab-suno);">一鍵「Round ${(hist.at(-1)?.round||1) + 1} 最小差分修補 Prompt（Diff Patch）」</strong>
                <span id="benchPatchLen" class="char-count">${patchPrompt.length.toLocaleString()} 字元</span>
              </div>
              <div>
                <div class="hint">勾選你主觀聽出的落差（會與 8 維度客觀偏差合併進修補 Prompt）：</div>
                <div class="bench-issue-chips">${chipsHtml}</div>
                <input id="benchSubjNoteInput" type="text" value="${subjVal}" placeholder="補充主觀聽感（選填，例：副歌小提琴太小聲、第 2 句台語咬字不自然...）" />
              </div>
              <div class="action-row" style="margin-top:2px;">
                <button type="button" class="sm fidelity-copy-btn" data-action="copy-bench-patch">複製二輪偏差修補 Prompt（Diff Patch）</button>
                <button type="button" class="sm" data-action="download-bench-patch">下載修補 Prompt .txt</button>
                <button type="button" class="sm" data-action="toggle-bench-patch-preview">預覽／收合修補 Prompt</button>
                <button type="button" class="sm danger" data-action="clear-bench-eval">清除回測與紀錄</button>
              </div>
              <pre id="benchPatchPreview" class="code-out hidden" style="margin-top:4px;max-height:260px;">${escapeHtml(patchPrompt)}</pre>
            </div>
          `;
        }

        return `
          <div class="bench-lab" id="benchLabWrap">
            <div class="bench-lab-head">
              <strong>Suno 成品回測與修補建議</strong>
              <span class="badge nokey">純本機運算 · 0 API 費用</span>
            </div>
            <p class="hint">評分只比較可對照的聲學特徵，分數不代表音樂品質。未填 Styles 或 Exclude 時，修補指令會參考所選基準。涵蓋權重低於 50% 不給總分。草稿僅能比對速度、拍號及調性。半倍拍歧異請先試聽。切換基準後請重新載入成品。</p>
            <label>下一輪比對基準<select id="benchTarget54">${['原曲','草稿 A','草稿 B','草稿 C'].map((name,i)=>'<option value="'+i+'" '+(+state.evalTarget54===i?'selected':'')+'>'+name+'</option>').join('')}</select></label>
            <label>實際使用的 Styles<input id="benchR1StylesInput" type="text" value="${r1Val}"></label>
            <label>實際使用的 Exclude<input id="benchExclude54" type="text" value="${escapeHtml(state.evalExclude54??'')}"></label>
            <div class="bench-upload-row">
              <button type="button" id="cancelBench54" disabled>取消回測</button>
              <label class="nb-file-label" title="上傳你在 Suno 生成的 MP3 / WAV / M4A 成品，與原曲進行 8 維度 MIR v4 客觀比對">
                上傳 Suno 生成音檔進行 8 維度回測
                <input id="sunoEvalFileInput" type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac,.webm" />
              </label>
              <span id="benchEvalStatus" class="hint">${rep ? `最新回測（R${(hist.at(-1)?.round||1)}）：${escapeHtml(rep.sunoFileName)}` : "支援 MP3 / WAV / M4A / FLAC / OGG，並支援原曲 (A) 與 Suno (B) 直接試聽對照"}</span>
            </div>
            <div id="benchEvalBody">${resultHtml}</div>
          </div>`;
      }

      function refreshBenchPatchPreview() {
        if (!state.sunoEvalReport) return;
        const latest=state.sunoEvalHistory?.at(-1)
        if(latest){
          latest.snapshot=take54()
          const el=document.querySelector('[data-round54="'+latest.round+'"]')
          if(el)el.textContent=JSON.stringify(latest.snapshot,null,2)
        }
        const txt = buildRound2DiffPatchPrompt(state.sunoEvalReport, state.lastResult, state.fidelityPromptTarget);
        const pre = $("benchPatchPreview");
        const lenEl = $("benchPatchLen");
        if (pre) pre.textContent = txt;
        if (lenEl) lenEl.textContent = `${txt.length.toLocaleString()} 字元`;
      }

      function take54(){
        return {styles:state.sunoEvalRound1Styles,exclude:state.evalExclude54,lyrics:state.evalLyrics54||'',settings:state.evalSettings54||'',issues:[...state.sunoEvalQuickIssues],note:state.sunoEvalSubjNote}
      }
      async function handleSunoEvalFileChosen(file) {
        if (!file) return;
        const job=++jobs.eval;
        const statusEl = $("benchEvalStatus");
        if (statusEl) statusEl.textContent = `正在本機解碼並執行 8 維度 MIR v4 回測「${file.name}」...`;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) {
          showToast("此瀏覽器不支援 Web Audio 解碼");
          return;
        }
        state.evalAbort54?.abort()
        const ctrl=new AbortController(),cancel=$('cancelBench54')
        state.evalAbort54=ctrl;cancel.disabled=false
        const target=+$('benchTarget54').value
        const draft=target?read53(target-1):null
        const ref54=draft?'草稿 '+'ABC'[target-1]:'原曲'
        const ref=draft?{track_overview:{estimated_bpm:draft.tempo,estimated_key:draft.key,time_signature:draft.meter}}:state.lastResult
        const ctx = new AudioCtx();
        try {
          const buf = await file.arrayBuffer();
          const audioBuf = await ctx.decodeAudioData(buf);
          ctx.close().catch(() => {});

          await validateSound(audioBuf,ctrl.signal); if(job!==jobs.eval)return;
          const sunoMeta = await analyzeAudioBufferCore(audioBuf, (msg) => {
            if (statusEl) statusEl.textContent = `8 維度回測中：${msg}`;
          },ctrl.signal);
          ctrl.signal.throwIfAborted()
          if(job!==jobs.eval)return;
          if (state.sunoEvalUrl) {
            try { URL.revokeObjectURL(state.sunoEvalUrl); } catch {}
          }
          state.sunoEvalFile = file;
          state.sunoEvalMeta = sunoMeta;
          state.sunoEvalUrl = URL.createObjectURL(file);
          state.sunoEvalReport = compareOriginalVsSunoDsp(
            draft||state.lastResult === DEMO_RESULT ? null : state.localMeta,
            ref,
            sunoMeta,
            file.name
          );

          const t=ref.track_overview||{}
          const goal54=[t.estimated_bpm?t.estimated_bpm+' BPM':'',t.time_signature,t.estimated_key,draft?.voice].filter(Boolean).join(' · ')
          Object.assign(state.sunoEvalReport,{ref54,goal54,
            peak:Math.max(0,Math.floor(sunoMeta.durationSec*sunoMeta.climaxPosRatio)-3),
            defaultStyles:draft?.styles||ref.suno_export?.style_long,defaultExclude:draft?draft.exclude:ref.suno_export?.exclude_styles,
            tempoConfidence:sunoMeta.tempoConfidence,keyConfidence:sunoMeta.keyConfidence})
          if (!Array.isArray(state.sunoEvalHistory)) state.sunoEvalHistory = [];
          state.sunoEvalHistory.push({
            round:(state.sunoEvalHistory.at(-1)?.round||0)+1,
            snapshot:take54(),reference:ref54,key:ref54+goal54+state.sunoEvalReport.weight,
            fileName: file.name,
            overallScore: state.sunoEvalReport.overallScore,
            grade: state.sunoEvalReport.grade
          });
          if (state.sunoEvalHistory.length > 8) {
            state.sunoEvalHistory = state.sunoEvalHistory.slice(-8);
          }

          const wrap = $("benchLabWrap");
          if (wrap) {
            wrap.outerHTML = renderBenchmarkLabHtml();
          }
          showToast(`8 維度回測完成（R${state.sunoEvalHistory.at(-1).round}） · ${state.sunoEvalReport.grade}`);
        } catch (err) {
          ctx.close().catch(() => {});
          if(job!==jobs.eval)return;
          if(ctrl.signal.aborted){if(statusEl)statusEl.textContent='已取消回測';return}
          if (statusEl) statusEl.textContent = `Suno 音檔解碼失敗：${err?.message || err}`;
          showToast("Suno 音檔解析失敗，請確認格式為標準 MP3 / WAV / M4A");
        }finally{if(ctrl===state.evalAbort54){cancel.disabled=true;state.evalAbort54=null}}
      }
      function ensureSunoPackText() {
        if (!state.lastResult) {
          showToast("請先分析音檔、匯入 JSON 或點「載入範例結果預覽」");
          return null;
        }
        const style=state.lastResult.suno_export || {};
        const desc=String(style.style_long || style.style_short || "");
        const conflicts=[];
        if(/instrumental only|no vocals|純器樂/i.test(desc)&&/female singer|male singer|lead singer|主唱/i.test(desc))conflicts.push("純器樂與主唱");
        if(/no drums|無鼓/i.test(desc)&&/heavy drums|driving drums|強烈鼓組/i.test(desc))conflicts.push("無鼓與強鼓組");
        if(new Set(Array.from(desc.matchAll(/(\d+)\s*bpm/ig),m=>m[1])).size>1)conflicts.push("多個速度");
        if(conflicts.length&&!confirm("風格描述可能衝突："+conflicts.join("、")+"。仍要繼續嗎？"))return null;
        const txt = buildSunoV6InstructionPack(state.lastResult);
        if (els.sunoPackPreviewArea) els.sunoPackPreviewArea.value = txt;
        updateSunoPackPreview();
        return txt;
      }
export { BENCH_QUICK_ISSUES, buildRound2DiffPatchPrompt, renderBenchmarkLabHtml, refreshBenchPatchPreview, handleSunoEvalFileChosen, ensureSunoPackText };
