import { proCues55, observed55, applyManual55 } from './plan51.js';
import { AUDIO_TOKENS_PER_SEC, API_TIER_OPTIONS } from './config.js';
import { els, state } from './state.js';
import { fmtMMSS } from './utils.js';
import { getEffectiveDurationSec, getActiveThinkingBudget } from './routing.js';
import { clamp } from './spectrum.js';
import { buildOfflineSkeletonResult } from './offline.js';
import { sanitizeDeltaCue } from './lyrics.js';
function buildAcousticCoordinateSummary() {
        const m = state.localMeta;
        if (!m) return "";
        const sp = m.specStats || {};
        const bandStr = (sp.bands || []).map((b) => `${b.label} ${b.ratio}%`).join(" / ");
        const secStr = (m.sections || []).map((s) => {
          const extras = [
            s.repeat_group ? `組${s.repeat_group}` : "",
            s.is_tempo_shift ? `~${s.local_bpm}BPM` : "",
            s.is_key_shift ? s.local_key : "",
            s.phrase_count ? `${s.phrase_count}句` : ""
          ].filter(Boolean).join("/");
          return `${s.start_mmss}-${s.end_mmss} ${s.label}(E${s.energy_level}${extras ? `|${extras}` : ""})`;
        }).join(", ");
        const altStr = [m.altBpmHalf ? `半拍~${m.altBpmHalf}` : "", m.altBpmDouble ? `倍拍~${m.altBpmDouble}` : ""].filter(Boolean).join(" / ");
        const extraLines = [];
        if (m.hpss) {
          extraLines.push(`- HPSS 音軌分離：諧波 ${Math.round(m.hpss.harmonicRatio * 100)}% / 打擊 ${Math.round(m.hpss.percussiveRatio * 100)}%｜A4 校正 ${m.tuning?.refA4Hz || 440} Hz（偏移 ${m.tuning?.offsetCents || 0} cents）`);
        }
        if (m.chords?.topProgression) {
          extraLines.push(`- Viterbi 和弦進行：${m.chords.topProgression}（級數 ${m.chords.topRomanProgression || "-"}｜每 ${m.chords.harmonicRhythmBeats} 拍換和弦｜自然音階率 ${m.chords.diatonicRatio}%｜色彩：${m.chords.chordColorTag}）`);
        }
        if (m.groove) {
          extraLines.push(`- 16 格微律動：${m.groove.drumPatternEn}（${m.groove.hihatFeelEn}｜搖擺 ${m.groove.swingPct}%｜速度穩定度 ${m.groove.tempoStabilityPct}% ${m.groove.tempoFeelTag}）`);
        }
        if (m.vocalMir) {
          const liftTxt = m.vocalMir.chorusPitchLiftSemitones !== null ? `｜副歌音高跳升 ${m.vocalMir.chorusPitchLiftSemitones >= 0 ? "+" : ""}${m.vocalMir.chorusPitchLiftSemitones} 半音` : "";
          const vibTxt = m.vocalMir.vibratoRateHz ? `｜顫音 ~${m.vocalMir.vibratoRateHz}Hz(${m.vocalMir.vibratoPresencePct}%)` : "";
          extraLines.push(`- YIN 主旋律與人聲：音域 ${m.vocalMir.pitchRangeStr}（中位 ${m.vocalMir.medianPitchNote} ${m.vocalMir.medianPitchHz}Hz｜${m.vocalMir.autoVocalLabelZh}${liftTxt}${vibTxt}｜實測 ${m.vocalMir.totalPhrases} 樂句，均長 ${m.vocalMir.avgPhraseSec}s、換氣 ${m.vocalMir.avgPauseSec}s）`);
        }
        if (m.timbreMir?.instrumentFamilies?.length) {
          extraLines.push(`- 樂器家族指紋：${m.timbreMir.instrumentFamilies.map((f) => f.name_en).join(" / ")}（HNR ${m.timbreMir.hnrDb} dB｜起音銳度 ${m.timbreMir.attackSharpness}｜延音比 ${Math.round(m.timbreMir.sustainRatio * 100)}%）`);
        }
        if (Array.isArray(m.tempoShifts) && m.tempoShifts.length) {
          extraLines.push(`- 偵測局部變速段：${m.tempoShifts.join("；")}`);
        }
        if (Array.isArray(m.keyModulations) && m.keyModulations.length) {
          extraLines.push(`- 偵測疑似轉調段：${m.keyModulations.join("；")}`);
        }
        const stereo3Str = sp.isStereo
          ? `｜立體聲寬度 全頻 ${Math.round((sp.stereoWidth || 0) * 100)}%（低 ${Math.round((sp.lowStereoWidth ?? sp.stereoWidth ?? 0) * 100)}% / 中 ${Math.round((sp.midStereoWidth ?? sp.stereoWidth ?? 0) * 100)}% / 高 ${Math.round((sp.highStereoWidth ?? sp.stereoWidth ?? 0) * 100)}%）｜人聲置中度 ${Math.round((sp.vocalCenterFocus || 0.7) * 100)}%`
          : "｜單聲道";
        return [
          "【本機 Web Audio MIR DSP v4 實測參考座標】",
          `- 總長 ${fmtMMSS(m.durationSec)} (${m.durationSec}s)、${m.sampleRate} Hz / ${m.channels}ch`,
          `- 實測 BPM ~${m.estBpm}（信心 ${m.tempoConfidence}%${altStr ? `；${altStr}` : ""}）、拍號 ${m.meter}（信心 ${m.meterConfidence}%）、律動 ${m.swingHint}`,
          `- 調性候選：${(m.keyTop3 || []).map((k) => `${k.name}(${k.score})`).join(" / ")}（主判信心 ${m.keyConfidence}%）`,
          `- 響度動態：平均 ${m.avgRmsDb} dBFS、峰值 ${m.peakDb} dBFS、Crest Factor ${m.crestFactorDb} dB、動態跨度 ${m.dynamicRangeDb} dB`,
          `- 頻譜與音場：${bandStr}｜質心 ${sp.spectralCentroidHz || 0} Hz｜滾降 ${sp.spectralRolloffHz || 0} Hz｜平坦度 ${sp.spectralFlatness ?? 0}${stereo3Str}`,
          `- SSM 結構與段落邊界${m.ssmFormString ? `（曲式群組 ${m.ssmFormString}）` : ""}：${secStr}`,
          ...extraLines,
          "（註：以上為本機 MIR v4 聲學引擎實測數據，請以實際聆聽為主並補齊歌詞語意與精細樂器編制。）"
        ].join("\n");
      }

      // MIR v4 單行極限壓縮機器指紋（約 120–160 tokens，專供免費層省 ~500 Input Tokens）
      function buildCompactDsp4Fingerprint() {
        const m = state.localMeta;
        if (!m) return "";
        const sp = m.specStats || {};
        const bands = (sp.bands || []).map((b) => Math.round(b.ratio)).join("/");
        const keyShort = String(m.estKey || "").replace(" major", "maj").replace(" minor", "min");
        const relShort = String(m.keyRelative || "").replace(" major", "maj").replace(" minor", "min");
        const ch = m.chords || {};
        const g = m.groove || {};
        const vm = m.vocalMir || {};
        const tm = m.timbreMir || {};
        const stStr = sp.isStereo
          ? `st=${Math.round((sp.lowStereoWidth ?? sp.stereoWidth ?? 0) * 100)}/${Math.round((sp.midStereoWidth ?? sp.stereoWidth ?? 0) * 100)}/${Math.round((sp.highStereoWidth ?? sp.stereoWidth ?? 0) * 100)}%,vc=${Math.round((sp.vocalCenterFocus || 0.7) * 100)}%`
          : "mono";
        const secCompact = (m.sections || []).map((s) => `${s.start_mmss}${s.label[0]}${s.label.slice(1, 3)}(E${s.energy_level}${s.repeat_group ? `,${s.repeat_group}` : ""}${s.phrase_count ? `,${s.phrase_count}p` : ""})`).join(",");
        const fams = (tm.instrumentFamilies || []).slice(0, 3).map((f) => f.id).join(",");
        const parts = [
          `DSP4`,
          `dur=${m.durationSec}s(${fmtMMSS(m.durationSec)})`,
          `bpm=${m.estBpm}(${m.meter},c${m.tempoConfidence},stab${g.tempoStabilityPct ?? 80}%,sw${g.swingPct ?? 50}%)`,
          `key=${keyShort}(c${m.keyConfidence},A4=${m.tuning?.refA4Hz || 440},rel=${relShort})`,
          ch.topProgression ? `ch=${ch.topProgression.replace(/\s*→\s*/g, "-")}(${ch.topRomanProgression || "-"},${ch.harmonicRhythmBeats || 4}b,d${ch.diatonicRatio ?? 80}%)` : "",
          m.hpss ? `hpss=${Math.round(m.hpss.harmonicRatio * 100)}H/${Math.round(m.hpss.percussiveRatio * 100)}P` : "",
          g.drumPatternId ? `grv=${g.drumPatternId}` : "",
          vm.pitchRangeStr && vm.pitchRangeStr !== "-" ? `voc=${vm.autoVocalType}(${vm.pitchRangeStr.replace(/\s+/g, "")}${vm.chorusPitchLiftSemitones !== null ? `,lift${vm.chorusPitchLiftSemitones >= 0 ? "+" : ""}${vm.chorusPitchLiftSemitones}st` : ""}${vm.vibratoRateHz ? `,vib${vm.vibratoRateHz}Hz` : ""},${vm.totalPhrases}ph)` : "",
          `eq=${bands}(c${sp.spectralCentroidHz || 0},cr${m.crestFactorDb}dB,${stStr})`,
          fams ? `fam=${fams}` : "",
          m.ssmFormString ? `ssm=${m.ssmFormString}` : "",
          secCompact ? `secs=${secCompact}` : ""
        ].filter(Boolean);
        return parts.join("|");
      }

      // 模組 3：MIR v4 異常點引導聆聽錨點（Attention Anchors，約 50–85 tokens，讓旗艦模型精準鎖定關鍵轉折）
      function buildAttentionAnchors(lm) {
        if (!lm) return "";
        const anchors = [];
        if (Array.isArray(lm.keyModulations) && lm.keyModulations.length) {
          anchors.push(`轉調疑點(${lm.keyModulations.slice(0, 2).join(";")})→請於該段chords_feel確認新調性`);
        }
        if (Array.isArray(lm.tempoShifts) && lm.tempoShifts.length) {
          anchors.push(`局部變速(${lm.tempoShifts.slice(0, 2).join(";")})→請標明速度張力變化`);
        }
        const solos = (lm.sections || []).filter((s) => s.label === "Instrumental Solo");
        if (solos.length) {
          anchors.push(`獨奏段(${solos.map((s) => `${s.start_mmss}-${s.end_mmss}`).join(",")})→請辨識主奏樂器與技法`);
        }
        if (lm.vocalMir?.chorusPitchLiftSemitones !== null && lm.vocalMir?.chorusPitchLiftSemitones !== undefined && Math.abs(lm.vocalMir.chorusPitchLiftSemitones) >= 2.2) {
          anchors.push(`副歌音高跳升${lm.vocalMir.chorusPitchLiftSemitones >= 0 ? "+" : ""}${lm.vocalMir.chorusPitchLiftSemitones}st→請於vocal_technique_detail寫明真假音與共鳴轉換`);
        }
        if (lm.tempoConfidence && lm.tempoConfidence < 68) {
          anchors.push(`BPM信心${lm.tempoConfidence}%→請複核半拍/倍拍體感`);
        }
        if (lm.chords?.diatonicRatio !== undefined && lm.chords.diatonicRatio < 76) {
          anchors.push(`複雜和聲(自然音階率${lm.chords.diatonicRatio}%)→請精準標出七和弦/借用和弦/離調色彩`);
        }
        if (!anchors.length) {
          anchors.push("結構穩定→請聚焦Verse1→Verse2樂器增量差分、細部唱腔氣口與母帶殘響空間");
        }
        return `FOCUS: ${anchors.join("; ")}`;
      }

      /* ========================
         10. 動態 System Instruction & Prompt 組裝
      ======================== */
      function buildSystemInstruction(tierKey, modelId, scope) {
        if (tierKey === "free_key") {
          return `你是資深音樂製作人與編曲分析師。請聆聽音檔並嚴格依極精簡 JSON Schema 輸出高密度繁中解說與英文 AI 提示詞。
【雙引擎分工（Diff-Only 省 Token ＋ 防截斷鐵律）】
- 本機 MIR DSP4 單行指紋已實測物理數據，請直接採信（僅在聽感明顯為半倍拍或關係大小調時修正），將算力聚焦在 DSP 聽不到的 4 大核心：
  1. 具體樂器名稱與演奏技法（禁寫空泛名詞；core_instruments 最多 5 項）。
  2. 歌詞真實語系（華/台/英/日/韓/混語）與壓縮管線音樂架構（嚴禁抄原詞）：sections_skeleton 僅列**不重複段型最多 4 種**（如 Verse/Pre-Chorus/Chorus/Bridge，勿重複寫 Verse 2/Chorus 2），每段 lines 最多 4 句、採緊湊單行格式 \`字數|韻母|切分|功能\`（例：\`8|-an|4+4|交代雨夜場景\`）。
  3. 人聲唱腔質地、音區轉換（vocal_register_shift）與和聲疊層。
  4. 段落情緒點（直接填在 sections[].emotion_tag_zh / valence / tension_phase，sections 最多 10 段）。
【硬規則】
- suno_export 嚴禁真實歌手/樂團/作曲人/原曲歌名；style_long 為 260–460 字元純正面英文製作詞，exclude_styles 為 4–7 個純名詞。
- 若音檔附 MONTAGE MAP，請依 O 原始時間軸標註 sections 與 climax_mmss。
- 嚴守各欄位字數上限、禁止重複套話，確保 JSON 快速完整收斂。`;
        }

        if (tierKey === "paid_key") {
          return `你是母帶級音樂製作人、編曲逆向工程師與格律分析師。請深度聆聽音檔並嚴格依 Pro 抗截斷深度 Schema 輸出高密度繁中解說與英文 AI 製作提示詞。
【付費層 Pro 雙引擎分工（零廢話＋全額轉投資錄音室聽覺細節）】
- 直接採信本機 MIR DSP4 單行指紋（僅於聽感明確為半倍拍或關係調時校正），優先驗證 FOCUS 異常錨點，並聚焦 4 大 Pro 旗艦專欄：
  1. 逐段和弦色彩（sections[].chords_feel）：精煉標出和弦走向、掛留/七和弦與轉調點（<=16 words）。
  2. 逐段樂器進出差分（sections[].instrument_delta）：指出相較上一段新增或抽離的樂器（<=16 words）。
  3. 細部人聲技法（instrumentation.vocal_technique_detail）：真假音切換、氣聲、顫音、和聲度數與麥克風距離（<=30 words；純樂器寫獨奏技法）。
  4. 母帶與空間質感（instrumentation.mastering_and_reverb_profile）：殘響尾音、類比飽和、壓縮呼吸與年代質感（<=28 words）。
【硬規則與壓縮格式】
- 版權隔離：suno_export 嚴禁真實歌手/樂團/作曲人/原曲歌名；style_long 為 280–480 字元純正面英文製作詞，exclude_styles 為純名詞逗號串。
- 歌詞音樂架構（嚴禁抄原詞）：sections_skeleton 僅列**不重複段型最多 4 種**（勿重複抄寫 Verse 2/Chorus 2），每段 lines 最多 4 句、採緊湊單行管線格式 \`字數|韻母|切分|功能\`（例：\`8|-an|4+4|交代雨夜場景\`；台語於 delivery_feel 標明入聲與開放母音特性）。
- 情緒點直接寫在 sections[]（最多 10 段）；若音檔附 TRIM_LEAD=+Xs 或 MONTAGE MAP，請將時間對齊原曲原始時間軸。`;
        }

        return `你是專業音樂製作人與編曲分析師。請分析使用者提供的歌曲音檔並嚴格遵守指定的 JSON Schema 輸出繁體中文解說與英文 AI 音樂提示詞。

必須遵守以下規則：
1. 版權與名稱隔離：所有 suno_export 與 deevid_export 欄位皆禁止出現真實歌手、作詞作曲人、樂團名稱、唱片公司或原曲歌名，改以音色、年代感、演奏技法、混音質感等純音樂詞彙描述。
2. 歌詞音樂架構規則：lyric_blueprint 禁止逐句抄寫原曲完整歌詞；僅記錄每句字數／音節數、韻母類別提示、停頓切分與敘事功能。
3. Suno metatag_template 格式：每段以標準中括號標示動態變化（例如 [Verse 1 - intimate close-mic vocal, sparse piano chords]），內附原創填詞字數提示佔位符，結尾加上 [End]。
4. DeeVid 純淨標籤規則：pure_style_tags、genre_mood_tags、instrument_vocal_tags 不要混入中括號或多餘符號，確保可直接單鍵複製。
5. 若遇台語、華語或混語歌曲，請在 primary_language 與 delivery_feel 標明氣口、聲調與開放母音延音特性。
6. 音訊通常會經單聲道壓縮，請勿武斷宣稱精準母帶 EQ 或立體聲擺位數值，並於 estimated_fields_note_zh 標明估算信心較低的項目。
7. 深度音樂基因欄位（供高保真還原測試）：請務必填寫 instrumentation 內的 harmonic_progression_feel（和聲進行感與色彩）、micro_groove_pattern（細部鼓點／律動切分型態）、melodic_contour（主旋律走向與跳進特徵）、mix_depth_layering（前／中／背景聲部分層）與 vocal_register_shift（人聲不同段落的唱腔音區轉換；純樂器請寫獨奏表情動態轉換）。

【分析依據：1. 沒有 Gemini API Key（no_key／手動網頁版分析）】
- 將 api_tier_context.user_api_tier 設為 "no_key"、tier_label_zh 設為 "沒有 Gemini API Key"、execution_mode 設為 "offline_or_manual_prompt"、selected_model_id 設為 "none_offline"、audio_scope_strategy 設為 "${scope}"、data_training_policy 設為 "local_only_no_api_upload"、paid_features_unlocked 設為 false。`;
      }

      function buildUserPromptText(clippedInfo, tierKeyOverride) {
        const activeTier = tierKeyOverride || state.tier;
        const isFreeLean = activeTier === "free_key";
        const isPaidPro = activeTier === "paid_key";
        // 前綴穩定化（Implicit Context Caching）：固定指令 ＋ DSP4 指紋 ＋ FOCUS 錨點放最前，變動備註放最尾
        const lines = [
          isFreeLean
            ? "請分析此音檔並嚴格依精簡 JSON Schema 輸出。"
            : isPaidPro
            ? "請深度分析此音檔並嚴格依 Pro 深度 JSON Schema 輸出。"
            : "請分析這份音檔並嚴格依照 JSON Schema 回傳結果。"
        ];
        if (state.localMeta?.durationSec) {
          lines.push((isFreeLean || isPaidPro) ? buildCompactDsp4Fingerprint() : buildAcousticCoordinateSummary());
          if (isPaidPro) {
            const focusLine = buildAttentionAnchors(state.localMeta);
            if (focusLine) lines.push(focusLine);
          }
        }
        if (clippedInfo?.isMontage) {
          lines.push(`MONTAGE(${clippedInfo.totalMontageSec}s/orig=${clippedInfo.origDurationSec}s,gap=0.25s) MAP: ${clippedInfo.mapLine}`);
          lines.push("註：音檔為原曲各不重複段落精華拼貼，請依 O 原始時間軸輸出完整結構與高潮座標。");
        } else if (clippedInfo?.isSilenceTrimmed) {
          lines.push(`TRIM_LEAD=+${clippedInfo.trimLeadSec}s (orig=${clippedInfo.origDurationSec}s, trimmed=${clippedInfo.trimmedDurationSec}s) 註：僅裁除頭尾靜音，請依原曲原始時間軸標註（即音檔時間+${clippedInfo.trimLeadSec}s）。`);
        } else if (clippedInfo?.trimmed) {
          lines.push(`注意：此音檔是從原曲 ${fmtMMSS(clippedInfo.startSec)}–${fmtMMSS(clippedInfo.endSec)} 裁切出的重點段落，請聚焦分析此段，並可在 sections 時間軸標記對應相對時間。`);
        } else if (state.scope === "sliced_highlight_segment") {
          lines.push(`請重點分析 ${fmtMMSS(state.sliceStart)} 至 ${fmtMMSS(state.sliceEnd)} 區間的結構、情緒與編曲細節。`);
        }
        const notes = els.userNotesInput.value.trim();
        if (notes) lines.push(`備註：${notes}`);
        return lines.join("\n");
      }

      // =========================================================
      // 10B. 0 Token 雙引擎後處理融合與免費層確定性重建（Hydration + MIR v4 Fusion）
      // =========================================================
      function mmssToSec(mmss) {
        const s = String(mmss || "").trim();
        const m = s.match(/(\d+)\s*:\s*(\d+)/);
        if (!m) return 0;
        return Math.max(0, parseInt(m[1], 10) * 60 + parseInt(m[2], 10));
      }

      function stripBracketsClean(str) {
        return String(str || "").replace(/[\[\]()]/g, "").replace(/\s{2,}/g, " ").trim();
      }

      function fuseGeminiWithLocalMirV4(rawJson, localMeta, ctx) {
        const tierKey = ctx?.tierKey || state.tier;
        const modelId = ctx?.modelId || state.modelId;
        const scope = ctx?.scope || state.scope;
        const isFree = tierKey === "free_key";
        const hasEvidence=(tierKey==='paid_key'&&ctx?.analysis51?.proDetailVersion===1)||
          (isFree&&ctx?.analysis51?.freeDetailVersion===1);
        const clippedInfo = ctx?.analysis51 ? {} : ctx?.clippedInfo || {};
        const usage = ctx?.usageMetadata || null;
        const fromCache = Boolean(ctx?.fromCache);
        const lm = localMeta || null;
        const sp = lm?.specStats || null;

        const out = JSON.parse(JSON.stringify(rawJson || {}));
        out.track_overview = out.track_overview || {};
        out.emotion_arc = out.emotion_arc || {};
        out.instrumentation = out.instrumentation || {};
        out.lyric_blueprint = out.lyric_blueprint || {};
        out.suno_export = out.suno_export || {};

        // 1. 補齊時長與總覽欄位
        const durSec = Number(out.track_overview.duration_sec) || lm?.durationSec || (clippedInfo.origDurationSec || 0);
        out.track_overview.duration_sec = Math.round(durSec);
        out.track_overview.duration_mmss = out.track_overview.duration_mmss || fmtMMSS(durSec);
        if (!out.track_overview.estimated_bpm && lm?.estBpm && !(hasEvidence&&lm.manualTempo) && !(ctx?.analysis51 && lm.tempoConfidence<35)) out.track_overview.estimated_bpm = lm.estBpm;
        if (!out.track_overview.time_signature && lm?.meter && !(hasEvidence&&lm.manualMeter)) out.track_overview.time_signature = lm.meter;
        if (!out.track_overview.estimated_key && lm?.estKey && !(hasEvidence&&lm.manualKey) && !(ctx?.analysis51 && lm.keyConfidence<35)) out.track_overview.estimated_key = lm.estKey;
        if (!Array.isArray(out.track_overview.genre_blend)) out.track_overview.genre_blend = [];

        // 2. 段落標準化 ＋ SSM 拼貼時間軸校準 ＋ MIR v4 局部變速/轉調/和弦掛載
        let rawSecs = Array.isArray(out.sections) ? out.sections : [];
        const maxAiEnd = rawSecs.reduce((mx, s) => Math.max(mx, Number(s.end_sec) || mmssToSec(s.end_mmss)), 0);
        const aiLooksLikeMontageTime = Boolean(
          clippedInfo?.isMontage &&
          clippedInfo.origDurationSec > clippedInfo.totalMontageSec + 25 &&
          maxAiEnd > 0 &&
          maxAiEnd <= clippedInfo.totalMontageSec + 8
        );

        const remapMontageTime = (secVal) => {
          const segs = clippedInfo.segments || [];
          for (const g of segs) {
            if (secVal >= g.montageStart - 0.6 && secVal <= g.montageEnd + 0.6) {
              const frac = clamp((secVal - g.montageStart) / Math.max(0.5, g.montageEnd - g.montageStart), 0, 1);
              return Math.round(g.origStart + frac * (g.origEnd - g.origStart));
            }
          }
          return Math.round(clamp((secVal / Math.max(1, clippedInfo.totalMontageSec)) * clippedInfo.origDurationSec, 0, clippedInfo.origDurationSec));
        };

        // 若全曲裁除了前導靜音，且 AI 回傳的首段從 00:00 開始，自動校準回原曲時間軸
        const trimLeadShift = (clippedInfo?.isSilenceTrimmed && clippedInfo.trimLeadSec >= 1.5 && rawSecs.length && mmssToSec(rawSecs[0]?.start_mmss) <= 0.5 && maxAiEnd <= (clippedInfo.trimmedDurationSec || 9999) + 3)
          ? Math.round(clippedInfo.trimLeadSec)
          : 0;

        const dspSecs = Array.isArray(lm?.sections) ? lm.sections : [];
        out.sections = rawSecs.map((s, idx) => {
          let st = Number.isFinite(Number(s.start_sec)) && Number(s.start_sec) >= 0 ? Number(s.start_sec) : mmssToSec(s.start_mmss);
          let ed = Number.isFinite(Number(s.end_sec)) && Number(s.end_sec) > st ? Number(s.end_sec) : mmssToSec(s.end_mmss);
          if (aiLooksLikeMontageTime) {
            st = remapMontageTime(st);
            ed = Math.max(st + 4, remapMontageTime(ed));
          } else if (trimLeadShift > 0) {
            st += trimLeadShift;
            ed += trimLeadShift;
          }
          if (ed <= st) ed = st + 15;
          const midT = (st + ed) * 0.5;
          const dspMatch = dspSecs.find((ds) => midT >= ds.start_sec && midT <= ds.end_sec);
          const timeRemapped = aiLooksLikeMontageTime || trimLeadShift > 0;
          return {
            id: s.id || `sec_${String(idx + 1).padStart(2, "0")}`,
            order: Number(s.order) || (idx + 1),
            label: s.label || "未分類",
            start_mmss: timeRemapped ? fmtMMSS(st) : (s.start_mmss || fmtMMSS(st)),
            end_mmss: timeRemapped ? fmtMMSS(ed) : (s.end_mmss || fmtMMSS(ed)),
            start_sec: st,
            end_sec: ed,
            energy_level: clamp(Math.round(Number(s.energy_level) || 5), 1, 10),
            vocal_presence: s.vocal_presence || "待確認",
            dynamic_role: s.dynamic_role || "",
            arrangement_shift: s.arrangement_shift || "",
            ...(s.emotion_tag_zh ? { emotion_tag_zh: s.emotion_tag_zh } : {}),
            ...(Number.isFinite(Number(s.valence)) ? { valence: Number(s.valence) } : {}),
            ...(s.tension_phase ? { tension_phase: s.tension_phase } : {}),
            ...(hasEvidence?{observed:observed55(s),...Object.fromEntries(proCues55.filter(k=>s[k]).map(k=>[k,s[k]]))}:{}),
            ...(s.chords_feel ? { chords_feel: s.chords_feel } : {}),
            ...(s.instrument_delta ? { instrument_delta: s.instrument_delta } : {}),
            transition_sfx: s.transition_sfx || "none",
            ...(dspMatch ? {
              repeat_group: dspMatch.repeat_group,
              local_bpm: dspMatch.local_bpm,
              is_tempo_shift: dspMatch.is_tempo_shift,
              local_key: dspMatch.local_key,
              is_key_shift: dspMatch.is_key_shift,
              local_chords: dspMatch.local_chords
            } : {})
          };
        });

        // 若因極端截斷導致 sections 為空，自動以本機 MIR v4 實測段落補齊（0 Token 救援）
        if (!out.sections.length && dspSecs.length) {
          out.sections = dspSecs.map((ds, idx) => ({
            id: ds.id || `sec_${String(idx + 1).padStart(2, "0")}`,
            order: ds.order || (idx + 1),
            label: ds.label || "Verse",
            start_mmss: ds.start_mmss || fmtMMSS(ds.start_sec),
            end_mmss: ds.end_mmss || fmtMMSS(ds.end_sec),
            start_sec: ds.start_sec || 0,
            end_sec: ds.end_sec || 15,
            energy_level: ds.energy_level || 5,
            vocal_presence: ds.vocal_presence || "待確認",
            dynamic_role: ds.dynamic_role || "",
            arrangement_shift: ds.arrangement_shift || "",
            transition_sfx: ds.transition_sfx || "none",
            repeat_group: ds.repeat_group,
            local_bpm: ds.local_bpm,
            is_tempo_shift: ds.is_tempo_shift,
            local_key: ds.local_key,
            is_key_shift: ds.is_key_shift,
            local_chords: ds.local_chords,
            valence: ds._valence,
            tension_phase: ds._tensionPhase
          }));
        }

        // 校準 climax_mmss（若誤寫成拼貼秒數或因截斷缺漏則自動推算）
        if (aiLooksLikeMontageTime && out.emotion_arc.climax_mmss) {
          const cSec = mmssToSec(out.emotion_arc.climax_mmss);
          if (cSec <= clippedInfo.totalMontageSec + 5) {
            out.emotion_arc.climax_mmss = fmtMMSS(remapMontageTime(cSec));
          }
        } else if (trimLeadShift > 0 && out.emotion_arc.climax_mmss) {
          const cSec = mmssToSec(out.emotion_arc.climax_mmss);
          if (cSec <= (clippedInfo.trimmedDurationSec || 9999) + 3) {
            out.emotion_arc.climax_mmss = fmtMMSS(cSec + trimLeadShift);
          }
        }

        // v40：若 API 省略 emotion_arc.curve_points（已併入 sections[]），以 0 Token 確定性重建完整 curve_points！
        if (Array.isArray(out.emotion_arc.curve_points) && out.emotion_arc.curve_points.length) {
          out.emotion_arc.curve_points = out.emotion_arc.curve_points.map((p) => {
            let mm = p.mmss || "00:00";
            if (aiLooksLikeMontageTime) {
              const pSec = mmssToSec(mm);
              if (pSec <= clippedInfo.totalMontageSec + 5) mm = fmtMMSS(remapMontageTime(pSec));
            }
            return { ...p, mmss: mm };
          });
        } else if (out.sections.length) {
          const peakLv = Math.max(...out.sections.map((s) => Number(s.energy_level) || 5));
          out.emotion_arc.curve_points = out.sections.map((s, idx) => {
            const lv = Number(s.energy_level) || 5;
            const prevLv = idx > 0 ? (Number(out.sections[idx - 1]?.energy_level) || lv) : lv;
            const nextLv = idx + 1 < out.sections.length ? (Number(out.sections[idx + 1]?.energy_level) || lv) : lv;
            const fallbackPhase = s.label === "Outro" ? "lingering"
              : (s.label === "Final Chorus" || lv === peakLv) ? "peak"
              : s.label === "Chorus" ? "release"
              : (s.label === "Pre-Chorus" || nextLv > lv + 1) ? "build"
              : (s.label === "Bridge" || s.label === "Breakdown" || lv <= prevLv - 2) ? "pullback"
              : "setup";
            const phase = s.tension_phase || fallbackPhase;
            const fallbackTag = lv >= 8 ? "情緒高漲" : phase === "build" ? "漸強蓄力" : phase === "pullback" ? "抽空轉折" : phase === "lingering" ? "餘韻收束" : "敘事鋪陳";
            const valNum = Number.isFinite(Number(s.valence))
              ? Number(s.valence)
              : (Number.isFinite(Number(out.emotion_arc.valence_overall)) ? Number(out.emotion_arc.valence_overall) : 0);
            return {
              mmss: s.start_mmss || fmtMMSS(s.start_sec),
              section_label: s.label || "未分類",
              emotion_tag_zh: s.emotion_tag_zh || fallbackTag,
              valence: clamp(Number(valNum.toFixed(1)), -5, 5),
              intensity: clamp(Math.round(lv), 1, 10),
              tension_phase: phase
            };
          });
        } else {
          out.emotion_arc.curve_points = [];
        }

        // 若因截斷缺漏整體情緒欄位，從 curve_points 自動補全
        if (!hasEvidence && !out.emotion_arc.climax_mmss && out.sections.length) {
          const pk = out.sections.reduce((b, c) => ((Number(c.energy_level) || 0) > (Number(b.energy_level) || 0) ? c : b), out.sections[0]);
          out.emotion_arc.climax_mmss = pk.start_mmss || "00:00";
        }
        if (!hasEvidence && !Number.isFinite(Number(out.emotion_arc.arousal_overall)) && out.emotion_arc.curve_points.length) {
          out.emotion_arc.arousal_overall = Math.round(out.emotion_arc.curve_points.reduce((a, p) => a + (Number(p.intensity) || 5), 0) / out.emotion_arc.curve_points.length);
        }
        if (!hasEvidence && !Number.isFinite(Number(out.emotion_arc.valence_overall)) && out.emotion_arc.curve_points.length) {
          out.emotion_arc.valence_overall = Number((out.emotion_arc.curve_points.reduce((a, p) => a + (Number(p.valence) || 0), 0) / out.emotion_arc.curve_points.length).toFixed(1));
        }
        if (!hasEvidence && !out.emotion_arc.overall_mood_en) out.emotion_arc.overall_mood_en = "expressive, dynamic, atmospheric";
        if (!hasEvidence && !out.emotion_arc.overall_mood_zh) out.emotion_arc.overall_mood_zh = "情緒層次推進分明（MIR v4 補全）";
        if (!hasEvidence && !out.emotion_arc.emotional_turning_point_zh) out.emotion_arc.emotional_turning_point_zh = `全曲張力高峰落於 ${out.emotion_arc.climax_mmss || "中後段"} 附近。`;

        // 3. 雙引擎衝突仲裁（Gemini vs MIR v4）＋ 深層 DNA 物理補強
        const arbitrationNotes = [];

        if (lm) {
          const aiBpm = Number(out.track_overview.estimated_bpm) || 0;
          const dspBpm = Number(lm.estBpm) || 0;
          if (aiBpm && dspBpm) {
            if (Math.abs(aiBpm * 2 - dspBpm) <= 8 || Math.abs(aiBpm - dspBpm * 2) <= 8) {
              arbitrationNotes.push(`速度半／倍拍提醒：Gemini 判 ${aiBpm} BPM、本機 MIR v4 測得 ~${dspBpm} BPM（信心 ${lm.tempoConfidence}%），試聽後可擇一鎖定。`);
            } else if (Math.abs(aiBpm - dspBpm) > 8) {
              arbitrationNotes.push(`速度差異參考：Gemini ${aiBpm} BPM vs MIR v4 ~${dspBpm} BPM（穩定度 ${lm.groove?.tempoStabilityPct ?? "-"}%）。`);
            }
          }
          const aiKey = String(out.track_overview.estimated_key || "").split("（")[0].trim().toLowerCase();
          const dspKey = String(lm.estKey || "").trim().toLowerCase();
          const dspRel = String(lm.keyRelative || "").trim().toLowerCase();
          if (aiKey && dspKey && aiKey !== dspKey) {
            if (aiKey === dspRel) {
              arbitrationNotes.push(`關係大小調提醒：Gemini 判 ${out.track_overview.estimated_key}，MIR v4 主判 ${lm.estKey}（兩者互為關係調）。`);
            } else {
              arbitrationNotes.push(`調性對照：Gemini ${out.track_overview.estimated_key} vs MIR v4 ${lm.estKey}（A4≈${lm.tuning?.refA4Hz || 440}Hz）。`);
            }
          }

          // 以 0 Token 將 MIR v4 實測物理細節融入 instrumentation（保留 Gemini 聽覺為主、補入物理量化數據）
          if(!hasEvidence){
            const inst = out.instrumentation;
            if (lm.chords?.topProgression && !String(inst.harmonic_progression_feel || "").includes(lm.chords.topProgression)) {
              inst.harmonic_progression_feel = `${inst.harmonic_progression_feel || ""} [MIR v4: ${lm.chords.topProgression} (${lm.chords.topRomanProgression}), ~${lm.chords.harmonicRhythmBeats} beats/chord, A4≈${lm.tuning?.refA4Hz || 440}Hz]`.trim();
            }
            if (lm.groove?.drumPatternEn && !String(inst.micro_groove_pattern || "").includes("MIR v4")) {
              inst.micro_groove_pattern = `${inst.micro_groove_pattern || ""} [MIR v4: ${lm.groove.drumPatternEn}, swing ${lm.groove.swingPct}%, stability ${lm.groove.tempoStabilityPct}%, HPSS ${Math.round((lm.hpss?.percussiveRatio || 0) * 100)}% perc]`.trim();
            }
            if (lm.vocalMir?.pitchRangeStr && lm.vocalMir.pitchRangeStr !== "-" && !String(inst.vocal_register_shift || "").includes("MIR v4")) {
              const liftS = lm.vocalMir.chorusPitchLiftSemitones !== null ? `, chorus lift ${lm.vocalMir.chorusPitchLiftSemitones >= 0 ? "+" : ""}${lm.vocalMir.chorusPitchLiftSemitones}st` : "";
              inst.vocal_register_shift = `${inst.vocal_register_shift || ""} [MIR v4: range ${lm.vocalMir.pitchRangeStr}${liftS}${lm.vocalMir.vibratoRateHz ? `, vib ~${lm.vocalMir.vibratoRateHz}Hz` : ""}]`.trim();
            }
            if (sp?.isStereo && !String(inst.mix_depth_layering || "").includes("MIR v4")) {
              const lw = Math.round((sp.lowStereoWidth ?? sp.stereoWidth) * 100);
              const mw = Math.round((sp.midStereoWidth ?? sp.stereoWidth) * 100);
              const hw = Math.round((sp.highStereoWidth ?? sp.stereoWidth) * 100);
              inst.mix_depth_layering = `${inst.mix_depth_layering || ""} [MIR v4: stereo L/M/H ${lw}%/${mw}%/${hw}%, center focus ${Math.round((sp.vocalCenterFocus || 0.7) * 100)}%, Crest ${lm.crestFactorDb}dB]`.trim();
            }
          }
        }

        if(hasEvidence){
          applyManual55(out,lm)
          if(out.track_overview.instrumental)for(const s of out.sections){
            s.vocal_presence='instrumental'
            delete s.vocal_layers_en
            if(s.observed)s.observed=s.observed.filter(k=>k!=='vocal_layers_en')
          }
        }

        // 4. 解壓縮 v40 單行管線歌詞音樂架構（"字數|韻母|切分|功能" → 標準 5 鍵物件，並完全向下相容既有物件格式）
        const parseCompactLine = (item, idx) => {
          if (item && typeof item === "object") {
            return {
              line_no: Number(item.line_no) || (idx + 1),
              char_or_syllable_count: Number(item.char_or_syllable_count) || 8,
              end_rhyme_vowel_hint: String(item.end_rhyme_vowel_hint || "-"),
              phrasing_note: String(item.phrasing_note || "-"),
              imagery_function_zh: String(item.imagery_function_zh || "")
            };
          }
          const raw = String(item || "").trim();
          const parts = raw.split(/\s*[|｜]\s*/);
          const countMatch = String(parts[0] || "").match(/\d+/);
          const cnt = countMatch ? parseInt(countMatch[0],10) : null;
          return {
            line_no: idx + 1,
            char_or_syllable_count: cnt,
            end_rhyme_vowel_hint: (parts[1] || "-").trim() || "-",
            phrasing_note: (parts[2] || "待確認").trim(),
            imagery_function_zh: (parts.slice(3).join(" / ") || (hasEvidence ? "" : parts.length === 1 ? raw : "情境鋪陳")).trim()
          };
        };

        if (Array.isArray(out.lyric_blueprint.sections_skeleton) && out.lyric_blueprint.sections_skeleton.length) {
          out.lyric_blueprint.sections_skeleton = out.lyric_blueprint.sections_skeleton.map((ss, idx) => {
            const secMatch = out.sections.find((s) => String(s.label).toLowerCase() === String(ss.section_label || "").toLowerCase());
            const normLines = Array.isArray(ss.lines) ? ss.lines.map(parseCompactLine) : [];
            return {
              section_id: ss.section_id || secMatch?.id || `sec_${String(idx + 1).padStart(2, "0")}`,
              section_label: ss.section_label || secMatch?.label || (hasEvidence?"":"Verse"),
              rhyme_scheme: ss.rhyme_scheme || (hasEvidence?"":"AABB"),
              syllable_density: ss.syllable_density || (hasEvidence?"":"moderate"),
              delivery_feel: ss.delivery_feel || "",
              lines: normLines
            };
          });
        } else if (!ctx?.analysis51 && lm && lm.sections?.length) {
          const fallbackOff = buildOfflineSkeletonResult();
          out.lyric_blueprint = {
            primary_language: out.lyric_blueprint.primary_language || fallbackOff.lyric_blueprint.primary_language,
            secondary_languages: Array.isArray(out.lyric_blueprint.secondary_languages) ? out.lyric_blueprint.secondary_languages : [],
            code_switching_note_zh: out.lyric_blueprint.code_switching_note_zh || fallbackOff.lyric_blueprint.code_switching_note_zh,
            theme_summary_zh: out.lyric_blueprint.theme_summary_zh || fallbackOff.lyric_blueprint.theme_summary_zh,
            hook_concept_zh: out.lyric_blueprint.hook_concept_zh || fallbackOff.lyric_blueprint.hook_concept_zh,
            rhyme_pattern_overall: out.lyric_blueprint.rhyme_pattern_overall || fallbackOff.lyric_blueprint.rhyme_pattern_overall,
            sections_skeleton: fallbackOff.lyric_blueprint.sections_skeleton || []
          };
        } else {
          out.lyric_blueprint.sections_skeleton = [];
        }
        if (!Array.isArray(out.lyric_blueprint.secondary_languages)) out.lyric_blueprint.secondary_languages = [];

        // 5. 0 Token 確定性重建 suno_export.style_short / metatag_template / Extend 切點
        const suno = out.suno_export;
        if (!suno.style_short) {
          const ov = out.track_overview;
          const coreI = Array.isArray(out.instrumentation.core_instruments) ? out.instrumentation.core_instruments : [];
          const srcLong = String(suno.style_long || "").trim();
          if (srcLong && srcLong.length <= 195) {
            suno.style_short = srcLong;
          } else if (srcLong) {
            const firstSent = srcLong.split(/(?<=[.!?])\s+/)[0] || srcLong;
            if (firstSent.length >= 60 && firstSent.length <= 195) {
              suno.style_short = firstSent;
            } else {
              const cut = srcLong.slice(0, 192);
              const lastSep = Math.max(cut.lastIndexOf(","), cut.lastIndexOf(" "));
              suno.style_short = (lastSep > 90 ? cut.slice(0, lastSep) : cut).replace(/[,;\s]+$/, "");
            }
          } else {
            suno.style_short = [
              ov.genre_primary,
              ov.estimated_bpm ? `${ov.estimated_bpm} BPM` : "",
              ov.estimated_key,
              ...coreI.slice(0, 3).map((i) => i.name_en),
              out.emotion_arc.overall_mood_en
            ].filter(Boolean).join(", ").slice(0, 195);
          }
        }
        if (!suno.metatag_template) {
          const skels = out.lyric_blueprint.sections_skeleton || [];
          const metaLines = out.sections.map((s) => {
            const primaryDelta = sanitizeDeltaCue(s.instrument_delta || s.arrangement_shift);
            const cues = [primaryDelta];
            if (s.is_tempo_shift) cues.push(`tempo shift ~${s.local_bpm} BPM`);
            if (s.is_key_shift) cues.push(`key lift to ${s.local_key}`);
            if (s.transition_sfx && s.transition_sfx !== "none") cues.push(sanitizeDeltaCue(s.transition_sfx));
            const tag = `[${s.label} | ${cues.filter(Boolean).join(", ") || "dynamic shift"}]`;
            if (s.vocal_presence === "instrumental") return `${tag}\n`;
            const sk = skels.find((x) => String(x.section_label || "").toLowerCase() === String(s.label || "").toLowerCase());
            if (sk && Array.isArray(sk.lines) && sk.lines.length) {
              const lns = sk.lines.map((ln) => `（第 ${ln.line_no} 句｜約 ${ln.char_or_syllable_count} 字｜韻母 ${ln.end_rhyme_vowel_hint || "-"}｜${ln.imagery_function_zh || s.dynamic_role}）`).join("\n");
              return `${tag}\n${lns}\n`;
            }
            return `${tag}\n（填入原創詞句｜${s.dynamic_role || s.label}）\n`;
          });
          metaLines.push("[End]");
          suno.metatag_template = metaLines.join("\n");
        }
        const midIdx = Math.max(1, Math.min(Math.max(1, out.sections.length - 1), Math.floor(out.sections.length * 0.5)));
        const splitSec = out.sections[midIdx];
        if (!suno.extend_part_1_cue) {
          suno.extend_part_1_cue = splitSec
            ? `00:00–${splitSec.start_mmss}（前半段共 ${midIdx} 段自然收尾）`
            : `00:00–${fmtMMSS(Math.round(durSec * 0.5))}（前半段）`;
        }
        if (!suno.extend_part_2_cue) {
          suno.extend_part_2_cue = splitSec
            ? `自 ${splitSec.start_mmss} Extend 接續 ${splitSec.label} → 尾奏 [End]`
            : `自 ${fmtMMSS(Math.round(durSec * 0.5))} Extend 接續至 [End]`;
        }

        // 6. 0 Token 確定性重建 deevid_export（完全移除中括號與多餘符號）
        if (!out.deevid_export || !Array.isArray(out.deevid_export.pure_style_tags) || !out.deevid_export.pure_style_tags.length) {
          const ov = out.track_overview;
          const ea = out.emotion_arc;
          const coreI = Array.isArray(out.instrumentation.core_instruments) ? out.instrumentation.core_instruments : [];
          const moodParts = String(ea.overall_mood_en || "").split(",").map((x) => stripBracketsClean(x)).filter(Boolean);
          const instNames = coreI.map((i) => stripBracketsClean(i.name_en)).filter(Boolean);
          const pureTags = [
            stripBracketsClean(ov.genre_primary),
            ...moodParts.slice(0, 3),
            ...instNames.slice(0, 3),
            ov.estimated_bpm?`${ov.estimated_bpm} BPM`:"",
            stripBracketsClean(ov.estimated_key)
          ].filter(Boolean);
          out.deevid_export = {
            pure_style_tags: Array.from(new Set(pureTags)),
            genre_mood_tags: [stripBracketsClean(ov.genre_primary), ...(ov.genre_blend || []).map(stripBracketsClean), ...moodParts].filter(Boolean).join(", "),
            instrument_vocal_tags: [...instNames, stripBracketsClean(String(ov.vocal_gender_and_style || "").split(",")[0])].filter(Boolean).join(", "),
            bpm_key_tag: `${ov.estimated_bpm||"待確認"} BPM, ${stripBracketsClean(ov.time_signature || "待確認")}, ${stripBracketsClean(ov.estimated_key || "")}${lm?.chords?.topRomanProgression ? `, ${lm.chords.topRomanProgression}` : ""}`,
            structure_cue_blocks: out.sections.map((s) => ({
              section_tag: `[${s.label}]`,
              copy_cue: stripBracketsClean(`${s.arrangement_shift || s.dynamic_role}${s.transition_sfx && s.transition_sfx !== "none" ? `, transition ${s.transition_sfx}` : ""}`)
            })),
            negative_tags: stripBracketsClean(suno.exclude_styles || "harsh distortion, clipping, auto-tune"),
            combined_prompt_en: stripBracketsClean(suno.style_short || suno.style_long || "")
          };
        }

        // 7. 0 Token 確定性重建 api_tier_context 與 compliance_and_confidence（附真實 Token 統計）
        const tierObj = API_TIER_OPTIONS[tierKey] || API_TIER_OPTIONS.free_key;
        const activeThink = getActiveThinkingBudget(tierKey, modelId);
        const cachedInTok = usage?.cachedContentTokenCount || 0;
        const tokenTelemetry = usage
          ? `實測消耗：輸入 ${(usage.promptTokenCount || 0).toLocaleString()}${cachedInTok ? `（含快取命中 ${cachedInTok.toLocaleString()}）` : ""} ＋ 輸出 ${(usage.candidatesTokenCount || 0).toLocaleString()}${usage.thoughtsTokenCount ? ` ＋ 思考 ${usage.thoughtsTokenCount.toLocaleString()}` : ""} ＝ 總計 ${(usage.totalTokenCount || 0).toLocaleString()} tokens`
          : `預估範圍：${Math.round(getEffectiveDurationSec() * AUDIO_TOKENS_PER_SEC).toLocaleString()} 音訊 tokens`;
        const montageNote = clippedInfo?.isMontage
          ? `（SSM 智慧精華拼貼：${clippedInfo.segments?.length || 0} 段 ${clippedInfo.totalMontageSec}s／原曲 ${clippedInfo.origDurationSec}s，音訊省 ${clippedInfo.savedPct}%）`
          : clippedInfo?.isSilenceTrimmed
          ? `（裁除頭尾靜音 ${clippedInfo.totalTrimmedSec}s${clippedInfo.wasLargeShrink ? `＋本機 ${clippedInfo.targetSr / 1000}kHz WAV 快傳` : ""}）`
          : "";
        const streamNote = ctx?.usedStream ? "｜SSE 即時串流" : "";
        const thinkUsedNote = ctx?.thinkingModeUsed ? `｜思考控制：${ctx.thinkingModeUsed}` : "";
        const remoteReuseNote = ctx?.reusedRemoteFile ? "｜重用 Files API 連結（免重傳）" : "";
        const cacheNote = fromCache ? "【本次命中本機指紋快取：0 API Token、免冷卻】" : "";
        const rescueBannerZh = ctx?.loopAborted
          ? "已偵測到模型進入重複迴圈並主動中斷串流止血，已透過 0 Token 截斷救援引擎＋MIR v4 自動補全完整結果，無須重跑。"
          : ctx?.wasRescued
          ? "模型輸出尾端觸及上限或中斷，已透過 0 Token JSON 救援引擎＋本機 MIR v4 自動修復並補齊缺漏欄位（Suno 提示詞與核心樂器已完整保留），無須重跑花 Token。"
          : "";
        if (rescueBannerZh) out._rescueBannerZh = rescueBannerZh;

        out.api_tier_context = {
          user_api_tier: tierKey,
          tier_label_zh: tierObj.label,
          execution_mode: tierObj.executionMode,
          selected_model_id: `${modelId}${lm ? " + MIR-v4" : ""}${tierKey === "paid_key" ? " (Pro)" : ""}`,
          audio_scope_strategy: scope,
          data_training_policy: tierObj.dataTrainingPolicy,
          paid_features_unlocked: Boolean(tierObj.unlocksPaidFeatures),
          tier_recommendation_zh: out.api_tier_context?.tier_recommendation_zh || (
            isFree
              ? `${cacheNote}${rescueBannerZh ? `【${rescueBannerZh}】` : ""}已完成「v40 免費層抗截斷省 Token 分析」：壓縮管線音樂架構、合併重複陣列、Suno 優先輸出${thinkUsedNote}${streamNote}${montageNote}，並以 0 Token 融合 MIR v4 全維度聲學指紋。`
              : `${cacheNote}${rescueBannerZh ? `【${rescueBannerZh}】` : ""}已完成「v40 付費層 Pro 抗截斷深度分析」：Pro 壓縮 Schema（逐段和弦／樂器差分／細部唱腔／母帶殘響）${thinkUsedNote}${streamNote}${remoteReuseNote}${montageNote}，並以 0 Token 融合 MIR v4 聲學指紋。`
          )
        };

        const existingCc = out.compliance_and_confidence || {};
        out.compliance_and_confidence = {
          artist_names_excluded: existingCc.artist_names_excluded !== false,
          copyright_safe_skeleton_only: existingCc.copyright_safe_skeleton_only !== false,
          estimated_fields_note_zh: [
            existingCc.estimated_fields_note_zh || "已結合 Gemini 語意聆聽與本機 MIR v4 物理實測。",
            ...arbitrationNotes
          ].filter(Boolean).join(" "),
          audio_analysis_limitations_zh: existingCc.audio_analysis_limitations_zh || "Gemini 雲端音訊經壓縮處理，立體聲像、6 頻段光譜、A4 調音與動態 Crest 已由本機 MIR v4 引擎實測補足。",
          billing_privacy_warning_zh: existingCc.billing_privacy_warning_zh || tierObj.privacyAlertZh,
          quota_budget_note_zh: `${cacheNote}${tokenTelemetry}${thinkUsedNote}${montageNote}${streamNote}${remoteReuseNote}${rescueBannerZh ? "｜已啟用 0 Token 截斷救援" : ""}｜v40 管線壓縮＋前端 0 Token 重建再省 ~35–45% 輸出。`
        };

        if(ctx?.analysis51){
          const a=out.analysis51={...ctx.analysis51,cached:!!ctx.fromCache}
          // Keep local estimates separate from observed production cues. Never
          // fill missing measurements with assumed values or put them in tags.
          if(hasEvidence&&lm){
            const local={
              tempo_confidence:lm.tempoConfidence,key_confidence:lm.keyConfidence,
              harmonic_rhythm_beats:lm.chords?.harmonicRhythmBeats, tuning_hz:lm.tuning?.refA4Hz,
              drum_pattern:lm.groove?.drumPatternEn,swing_pct:lm.groove?.swingPct,stability_pct:lm.groove?.tempoStabilityPct,
              percussive_ratio:lm.hpss?.percussiveRatio,crest_db:lm.crestFactorDb,
              ...(sp?.isStereo?{stereo_width:sp.stereoWidth,low_width:sp.lowStereoWidth,mid_width:sp.midStereoWidth,high_width:sp.highStereoWidth}:{}),
              ...(out.track_overview.instrumental?{}:{pitch_range:lm.vocalMir?.pitchRangeStr,chorus_lift_semitones:lm.vocalMir?.chorusPitchLiftSemitones,vibrato_hz:lm.vocalMir?.vibratoRateHz})
            }
            a.local_features=Object.fromEntries(observed55(local).map(k=>[k,local[k]]))
          }
          if(ctx.wasRescued)out._rescueBannerZh="僅保留可解析內容，請核對缺失區塊及本機推估。"
          out.api_tier_context.tier_recommendation_zh='Gemini 5.3 · '+a.mode+' · '+(ctx.fromCache?'本機快取':'詳見分析總覽的範圍及用量')
          out.compliance_and_confidence.quota_budget_note_zh=ctx.fromCache?'本次使用本機快取':(a.metered?'已回報 '+a.usage.totalTokenCount+' tokens':'未回報用量')
          const localSections=hasEvidence?!rawSecs.length:a.missing.includes('sections')
          out.sections.forEach(s=>s.source=localSections?'DSP':'Gemini')
          if(localSections)out.sections.forEach(s=>{
            if(hasEvidence)s.observed=[]
            s.dynamic_role='本機推估 · '+(s.dynamic_role||'')
          })
          if(out.track_overview.instrumental){
            out.lyric_blueprint={sections_skeleton:[],primary_language:'純音樂'}
            out.track_overview.vocal_gender_and_style='Instrumental'
            for(const k of ['vocal_register_shift','vocal_production_profile','vocal_technique_detail'])delete out.instrumentation[k]
          }
        }
        return out;
      }
export { buildSystemInstruction, buildUserPromptText, stripBracketsClean, fuseGeminiWithLocalMirV4 };
