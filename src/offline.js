import {scores} from './genres.js';
import {evaluateTrack,setCandidate} from './calibration.js';
import { els, state } from './state.js';
import { fmtMMSS } from './utils.js';
import { clamp } from './spectrum.js';
import { beatsPerBar } from './review.js';
/* ========================
         12. 主執行流程
      ======================== */
      function buildOfflineSkeletonResult() {
        const rawMeta=state.localMeta;
        const tempoKnown=rawMeta && (rawMeta.manualTempo || rawMeta.tempoConfidence>=35);
        const keyKnown=rawMeta && (rawMeta.manualKey || rawMeta.keyConfidence>=35);
        const m=rawMeta && {...rawMeta,estBpm:tempoKnown?rawMeta.estBpm:"待確認",estKey:keyKnown?rawMeta.estKey:"待確認"};
        const fileName = state.file ? state.file.name : "未選擇音檔";
        const notes = els.userNotesInput.value.trim();

        if (!m) {
          return {
            api_tier_context: {
              user_api_tier: "no_key",
              tier_label_zh: "沒有 Gemini API Key",
              execution_mode: "offline_or_manual_prompt",
              selected_model_id: "none_offline",
              audio_scope_strategy: "local_metadata_only",
              data_training_policy: "local_only_no_api_upload",
              paid_features_unlocked: false,
              tier_recommendation_zh: "請先上傳可解碼音檔（MP3/WAV/M4A/FLAC/OGG）以自動執行本機 DSP 深度聲學分析；也可複製上方匯出 Prompt 貼給網頁版 AI。"
            },
            track_overview: {
              duration_mmss: "00:00", duration_sec: 0, estimated_bpm: 80, time_signature: "4/4（待確認）",
              estimated_key: "未偵測", genre_primary: "Offline Local Scan", genre_blend: [],
              era_vibe: "待上傳音檔", vocal_gender_and_style: "待上傳音檔",
              overall_arrangement_summary_zh: `尚未取得「${fileName}」的解碼音訊。上傳音檔後將立即在本機完成 BPM、24 調性、6 頻段光譜、動態範圍、段落自動切分與 Suno/DeeVid 離線提示詞組裝。`
            },
            sections: [],
            emotion_arc: {
              overall_mood_en: "pending audio", overall_mood_zh: "待上傳音檔",
              valence_overall: 0, arousal_overall: 5, climax_mmss: "00:00",
              emotional_turning_point_zh: "上傳音檔後自動產生聲學情緒曲線。", curve_points: []
            },
            instrumentation: {
              core_instruments: [], percussion_groove: "待分析", bass_behavior: "待分析",
              vocal_production_profile: "待分析", mix_and_space_impression: "待分析", non_speech_sfx: [],
              harmonic_progression_feel: "待分析", micro_groove_pattern: "待分析",
              melodic_contour: "待分析", mix_depth_layering: "待分析", vocal_register_shift: "待分析"
            },
            lyric_blueprint: {
              primary_language: "未指定", secondary_languages: [], code_switching_note_zh: "離線模式不辨識語音歌詞",
              theme_summary_zh: "離線聲學模式無法辨識歌詞語意。", hook_concept_zh: "待分析",
              rhyme_pattern_overall: "待自訂", sections_skeleton: []
            },
            suno_export: {
              title_for_suno: "Untitled Draft", title_zh: "離線草稿",
              style_short: "Pending audio analysis", style_long: "Upload an audio file to auto-generate acoustic BPM, key, dynamics, and arrangement tags offline.",
              exclude_styles: "unwanted distortion, clipping",
              metatag_template: "[Intro]\n\n[Verse 1]\n（待填入原創詞句）\n\n[Chorus]\n（待填入副歌）\n\n[Outro]\n[End]",
              extend_part_1_cue: "待分析", extend_part_2_cue: "待分析"
            },
            deevid_export: {
              pure_style_tags: ["Offline Draft"], genre_mood_tags: "pending audio",
              instrument_vocal_tags: "pending audio", bpm_key_tag: "pending audio",
              structure_cue_blocks: [], negative_tags: "distortion, clipping",
              combined_prompt_en: "Upload an audio file to populate offline acoustic tags."
            },
            compliance_and_confidence: {
              artist_names_excluded: true, copyright_safe_skeleton_only: true,
              estimated_fields_note_zh: "尚未解碼音訊。", audio_analysis_limitations_zh: "無 API Key 模式下不執行雲端語音轉錄或語意辨識。",
              billing_privacy_warning_zh: "無 Key 本機模式，資料未上傳任何外部伺服器。", quota_budget_note_zh: "消耗 0 Gemini API 配額。"
            }
          };
        }

        const sp = m.specStats || { bands: [], spectralCentroidHz: 1400, spectralRolloffHz: 5000, spectralFlatness: 0.15, zcr: 0.08, isStereo: false, stereoWidth: 0, lowStereoWidth: 0, midStereoWidth: 0, highStereoWidth: 0, vocalCenterFocus: 0.7 };
        const bandMap = Object.fromEntries((sp.bands || []).map((b) => [b.key, b.ratio]));
        const subR = bandMap.sub ?? 5, bassR = bandMap.bass ?? 25, lowMidR = bandMap.lowMid ?? 20, vocMidR = bandMap.vocalMid ?? 30, presR = bandMap.presence ?? 12, airR = bandMap.air ?? 8;
        const lowTotal = subR + bassR;
        const hiTotal = presR + airR;

        const hpss = m.hpss || { percussiveRatio: 0.22, harmonicRatio: 0.78 };
        const tuning = m.tuning || { offsetCents: 0, refA4Hz: 440.0 };
        const chords = m.chords || { topProgression: "", topRomanProgression: "", harmonicRhythmBeats: 4, chordVariety: 4, diatonicRatio: 85, chordColorTag: "diatonic harmonic bed" };
        const groove = m.groove || { tempoStabilityPct: 80, tempoFeelTag: "steady pulse", swingPct: 50, drumPatternId: "standard_backbeat", drumPatternEn: "steady backbeat groove", drumPatternZh: "標準反拍律動", hihatFeelEn: "steady 8th-note hi-hats" };
        const vocalMir = m.vocalMir || { vocalActivityRatio: 50, pitchRangeStr: "-", medianPitchHz: 0, medianPitchNote: "-", autoVocalType: "female_alto", autoVocalLabelZh: "自然人聲", autoVocalDescEn: "Centered expressive lead vocal", stepwiseRatio: 70, vibratoPresencePct: 0, vibratoRateHz: 0, chorusPitchLiftSemitones: null, totalPhrases: 0, avgPhraseSec: 0, avgPauseSec: 0 };
        const timbreMir = m.timbreMir || { attackSharpness: 0.25, sustainRatio: 0.45, hnrDb: 12, instrumentFamilies: [] };

        const genreScores=rawMeta.manualTempo?scores(rawMeta):(rawMeta.windowScores||scores(rawMeta));
        const analysis=evaluateTrack(rawMeta,genreScores);
        if(!m.manualTempo&&!m.manualKey&&!m.manualMeter&&!m.genreOverride)setCandidate(analysis);
        const pickedGenre = !m.genreOverride && state.offGenre !== "auto"
          ? state.offGenre
          : m.genreOverride || analysis.input.base.genre;

        const genreProfiles = {
          ballad: { en: "Emotional Pop Ballad", blends: ["Intimate Acoustic", "Cinematic Slow Build"], era: "timeless warm modern ballad production", excl: "trap hi-hats, heavy metal distortion, aggressive EDM drop, harsh auto-tune" },
          electronic: { en: "Modern Electronic Pop / Dance", blends: ["Synthwave Texture", "Club Pulse"], era: "contemporary glossy electronic production", excl: "muddy acoustic room mic, loose unquantized tempo, mono lo-fi crackle" },
          hiphop: { en: "Modern Hip-Hop / R&B Groove", blends: ["Urban Bass", "Rhythmic Cadence"], era: "contemporary punchy urban mix", excl: "symphonic waltz, heavy rock power chords, excessive hall reverb" },
          rock: { en: "Melodic Pop Rock / Band", blends: ["Alternative Drive", "Live Drum Energy"], era: "dynamic modern band production", excl: "808 trap sub drops, fragile whispered lullaby, robotic club synth" },
          acoustic: { en: "Warm Acoustic Folk / Indie", blends: ["Singer-Songwriter", "Organic Room Tone"], era: "natural unadorned studio acoustic sound", excl: "heavy sub-bass distortion, EDM riser drop, robotic auto-tune" },
          cinematic: { en: "Cinematic Atmospheric Crossover", blends: ["Dynamic Swell", "Ambient Score"], era: "widescreen evocative filmic mix", excl: "dry slapback rap beat, harsh compressed radio pop" },
          pop: { en: "Contemporary Mid-Tempo Pop", blends: ["Melodic Groove", "Polished Modern Mix"], era: "clean contemporary stereo pop production", excl: "extreme noise metal, muddy clipping, harsh dissonant static" }
        };
        genreProfiles.worship={...genreProfiles.pop,en:"Contemporary Worship",blends:["Worship Pop","Live Band"]};
        const uncertainGenre=!m.genreOverride && state.offGenre==="auto" &&
          (analysis.ranked[0][1]-analysis.ranked[1][1]<2 || rawMeta.genreAgreement<0.67);
        const gp = uncertainGenre ? {en:"Mixed style",blends:[],era:"unspecified",excl:"clipping, unwanted distortion"} : genreProfiles[pickedGenre] || genreProfiles.pop;

        const langMap = {
          auto: { code: "未偵測語音語系（離線 MIR v4 聲學估算）", tag: "" },
          "zh-TW": { code: "zh-TW (繁體華語／使用者指定)", tag: "Mandarin" },
          "nan-TW": { code: "nan-TW (台語／使用者指定)", tag: "Taiwanese Hokkien" },
          en: { code: "en (英語／使用者指定)", tag: "English" },
          ko: { code: "ko (韓語／使用者指定)", tag: "Korean K-Pop style" },
          ja: { code: "ja (日語／使用者指定)", tag: "Japanese J-Pop style" },
          instrumental: { code: "Instrumental (純樂器／使用者指定)", tag: "Instrumental, no vocals" }
        };
        const isAutoInstrumental = state.offLang === "instrumental" || state.offVocal === "instrumental" || (state.offVocal === "auto" && vocalMir.autoVocalType === "instrumental_or_blended");
        const autoVocDesc = vocalMir.autoVocalDescEn + (vocalMir.vibratoRateHz ? `, gentle ${vocalMir.vibratoRateHz} Hz vibrato` : "");
        const vocMap = {
          auto: autoVocDesc,
          female_warm: `Warm breathy female alto vocal${vocalMir.pitchLowNote !== "-" ? ` (${vocalMir.pitchRangeStr})` : ""}, intimate close-mic phrasing`,
          female_clear: `Clear airy female soprano vocal${vocalMir.pitchLowNote !== "-" ? ` (${vocalMir.pitchRangeStr})` : ""}, soaring sustained chorus tones`,
          male_warm: `Warm grounded male baritone/tenor vocal${vocalMir.pitchLowNote !== "-" ? ` (${vocalMir.pitchRangeStr})` : ""}, natural intimate delivery`,
          male_bright: `Bright expressive male tenor vocal${vocalMir.pitchLowNote !== "-" ? ` (${vocalMir.pitchRangeStr})` : ""}, energetic phrasing`,
          duet: "Expressive male and female duet with layered harmonic interplay",
          rap: "Tight rhythmic spoken-cadence rap flow with punchy vocal clarity",
          instrumental: "No lead vocal, purely instrumental arrangement"
        };
        const langInfo = langMap[state.offLang] || langMap.auto;
        const vocalStyle = isAutoInstrumental ? vocMap.instrumental : (vocMap[state.offVocal] || vocMap.auto);
        const primaryGenreLabel = (langInfo.tag && !isAutoInstrumental) ? `${langInfo.tag} ${gp.en}` : gp.en;

        const dynLabel = m.crestFactorDb >= 12 ? "open wide natural dynamics" : (m.crestFactorDb >= 8.5 ? "balanced polished studio dynamics" : "dense modern compressed loudness");
        const brightLabel = sp.spectralCentroidHz >= 2100 ? "bright crisp upper-mid presence" : (sp.spectralCentroidHz >= 1300 ? "balanced warm-clear midrange tone" : "warm dark mellow low-mid tone");
        const lowW = Math.round((sp.lowStereoWidth ?? sp.stereoWidth ?? 0) * 100);
        const midW = Math.round((sp.midStereoWidth ?? sp.stereoWidth ?? 0) * 100);
        const hiW = Math.round((sp.highStereoWidth ?? sp.stereoWidth ?? 0) * 100);
        const widthLabel = sp.isStereo
          ? (hiW >= 48 ? "wide spacious high-end stereo soundstage" : (sp.stereoWidth >= 0.28 ? "moderate balanced stereo image" : "focused intimate centered stereo image"))
          : "mono centered vintage image";
        const moodEn = m.keyMode === "major"
          ? (m.estBpm >= 112 ? "uplifting, bright, energetic, hopeful" : "warm, nostalgic, gentle, hopeful")
          : (m.estBpm >= 112 ? "driving, dramatic, intense, yearning" : "melancholic, reflective, bittersweet, intimate");
        const moodZh = m.keyMode === "major"
          ? (m.estBpm >= 112 ? "明朗正向、節奏感鮮明且帶有推動力" : "溫潤懷舊、舒緩抒情且蘊含微光希望")
          : (m.estBpm >= 112 ? "戲劇張力強烈、內斂衝擊與推進感並存" : "微苦沉思、情感細膩且富餘韻");

        const percDesc = `${groove.drumPatternEn} with ${groove.hihatFeelEn} (~${m.estBpm} BPM ${m.meter}, ${groove.swingPct >= 56 ? `swung ${groove.swingPct}%` : "straight"}, ${groove.tempoFeelTag}, HPSS percussive share ${Math.round(hpss.percussiveRatio * 100)}%).`;
        const bassDesc = lowTotal >= 38
          ? `Prominent deep low-end foundation (Sub ${subR}% + Bass ${bassR}%, low stereo width ${lowW}%), firmly anchored bottom.`
          : lowTotal >= 24
          ? `Balanced warm bass foundation (Sub ${subR}% + Bass ${bassR}%, low stereo width ${lowW}%), supporting chord roots.`
          : `Light restrained acoustic bass weight (Sub ${subR}% + Bass ${bassR}%), keeping clarity in harmonic mids.`;

        // 使用 v4 樂器家族指紋組裝具體 core_instruments（並自動對齊活躍段落）
        const activeHighSecs = m.sections.filter((s) => s.energy_level >= 5).map((s) => s.label).slice(0, 5);
        const allSecLabels = m.sections.map((s) => s.label).slice(0, 5);
        const vocalSecLabels = m.sections.filter((s) => s.vocal_presence !== "instrumental").map((s) => s.label).slice(0, 5);
        const coreInst = (timbreMir.instrumentFamilies && timbreMir.instrumentFamilies.length)
          ? timbreMir.instrumentFamilies.map((f) => ({
              name_en: f.name_en,
              name_zh: f.name_zh,
              role: f.role,
              playing_style: f.playing_style,
              active_sections: f.role === "rhythm_groove" ? (activeHighSecs.length ? activeHighSecs : allSecLabels) : allSecLabels,
              timbre_note: f.timbre_note
            }))
          : [{
              name_en: "Warm Harmonic Backing Bed",
              name_zh: "均衡和聲織度基底",
              role: "harmony_chords",
              playing_style: "balanced sustained and rhythmic accompaniment",
              active_sections: allSecLabels,
              timbre_note: `Low-Mid ${lowMidR}% / HNR ${timbreMir.hnrDb} dB`
            }];
        if (!isAutoInstrumental && !coreInst.some((x) => x.role === "lead_melody")) {
          coreInst.push({
            name_en: `Lead Vocal (${vocalMir.pitchRangeStr !== "-" ? vocalMir.pitchRangeStr : "Centered"})`,
            name_zh: `主唱人聲（${vocalMir.autoVocalLabelZh}）`,
            role: "lead_melody",
            playing_style: vocalMir.stepwiseRatio >= 72 ? "conversational stepwise melodic phrasing" : "expressive wide-interval melodic phrasing",
            active_sections: vocalSecLabels.length ? vocalSecLabels : allSecLabels,
            timbre_note: `Center focus ${Math.round((sp.vocalCenterFocus || 0.7) * 100)}%${vocalMir.vibratoRateHz ? ` / vibrato ${vocalMir.vibratoRateHz}Hz` : ""}`
          });
        }

        const cleanSections = m.sections.map((s) => ({
          id: s.id, order: s.order, label: s.label,
          local_bpm:s.local_bpm_conf>=32?s.local_bpm:null, local_key:s.local_key_conf>=52&&keyKnown?s.local_key:null,
          start_mmss: s.start_mmss, end_mmss: s.end_mmss,
          start_sec: s.start_sec, end_sec: s.end_sec,
          energy_level: s.energy_level, vocal_presence: s.vocal_presence,
          dynamic_role: s.dynamic_role, arrangement_shift: s.arrangement_shift,
          transition_sfx: s.transition_sfx
        }));

        const curvePoints = m.sections.map((s) => ({
          mmss: s.start_mmss,
          section_label: s.label,
          emotion_tag_zh: s._intensity >= 8 ? "能量高漲" : s._tensionPhase === "build" ? "推進蓄力" : s._tensionPhase === "pullback" ? "抽空轉折" : s._tensionPhase === "lingering" ? "餘韻淡出" : "穩定鋪陳",
          valence: s._valence,
          intensity: s._intensity,
          tension_phase: s._tensionPhase
        }));

        const peakSeg = m.sections.reduce((best, cur) => (cur._intensity > best._intensity ? cur : best), m.sections[0]);
        const avgValence = Number((curvePoints.reduce((a, p) => a + p.valence, 0) / Math.max(1, curvePoints.length)).toFixed(1));
        const avgArousal = Math.round(curvePoints.reduce((a, p) => a + p.intensity, 0) / Math.max(1, curvePoints.length));

        // 結合 v4 真實 VAD 樂句與換氣統計組裝歌詞音樂架構
        const barSec=60 / Math.max(30,rawMeta.estBpm)*beatsPerBar(m.meter);
        const sectionsSkeleton = m.sections
          .filter((s) => s.vocal_presence !== "instrumental" && !isAutoInstrumental)
          .slice(0, 6)
          .map((s) => {
            const vRate = s._avgVocalOnset || 1.8;
            const density = vRate >= 4.8 ? "rapid_rap" : vRate >= 3.2 ? "dense" : vRate >= 1.8 ? "moderate" : "sparse";
            const estLines = s.phrase_count >= 2 ? clamp(s.phrase_count, 2, 6) : clamp(Math.round((s.end_sec - s.start_sec) / Math.max(3.2, barSec * 1.4)), 2, 6);
            const estCharsPerLine = s.est_syllables_per_phrase >= 4 ? clamp(s.est_syllables_per_phrase, 5, 16) : clamp(Math.round(barSec * Math.min(vRate * 0.92, 4.2)), 5, 16);
            const phraseInfoZh = s.phrase_count >= 1
              ? `實測 ${s.phrase_count} 樂句（每句均長 ${s.avg_phrase_sec}s、換氣留白 ${s.avg_pause_sec}s${s.avg_pitch_note ? `、音高中心 ${s.avg_pitch_note}` : ""}）`
              : `人聲頻段起音 ~${vRate}/s`;
            const feelZh = density === "rapid_rap"
              ? `高密度說唱節奏（${phraseInfoZh}），適合短音節緊密押韻。`
              : density === "dense"
              ? `詞句較緊湊（${phraseInfoZh}），留意換氣口切分。`
              : density === "moderate"
              ? `中速抒情／敘事密度（${phraseInfoZh}），句尾可自然銜接延音。`
              : `留白較多、偏慢速長音（${phraseInfoZh}），適合開放母音拖拍。`;
            const hint = s.label === "Chorus" || s.label === "Final Chorus" ? "副歌主旨／Hook 重複" : s.label === "Pre-Chorus" ? "情緒堆疊導向副歌" : s.label === "Bridge" ? "視角轉折對比" : "情境敘事與細節鋪陳";
            const lines = Array.from({ length: estLines }, (_, idx) => ({
              line_no: idx + 1,
              char_or_syllable_count: estCharsPerLine + (idx % 2 === 1 ? -1 : 0),
              end_rhyme_vowel_hint: idx % 2 === 0 ? "-A（自訂）" : "-A/B（自訂）",
              phrasing_note: s.avg_phrase_sec ? `約 ${s.avg_phrase_sec}s / 停 ${s.avg_pause_sec}s` : (estCharsPerLine >= 10 ? "約 4+4+切分" : `${Math.floor(estCharsPerLine / 2)}+${estCharsPerLine - Math.floor(estCharsPerLine / 2)}`),
              imagery_function_zh: `${hint}${s.local_chords ? `（和弦參考：${s.local_chords.split(" → ").slice(0, 2).join("→")}）` : "（v4 樂句估算）"}`
            }));
            return {
              section_id: s.id, section_label: s.label,
              rhyme_scheme: density === "rapid_rap" ? "AABB / 內韻" : "AABB 或 ABAB（自訂）",
              syllable_density: density, delivery_feel: feelZh, lines
            };
          });

        // Delta-only 潔淨段落標籤（注入 v4 局部和弦、轉調、變速與音區變化，不塞 energy x/10）
        const metatagLines = m.sections.map((s) => {
          const sk = sectionsSkeleton.find((x) => x.section_id === s.id);
          const cueParts = [s.arrangement_shift.toLowerCase()];
          if (s.is_tempo_shift) cueParts.push(`tempo shift ~${s.local_bpm} BPM`);
          if (s.is_key_shift) cueParts.push(`key lift to ${s.local_key}`);
          if (s.transition_sfx && s.transition_sfx !== "none") cueParts.push(s.transition_sfx);
          const tag = `[${s.label} | ${cueParts.join(", ")}]`;
          if (s.vocal_presence === "instrumental" || isAutoInstrumental) return `${tag}\n`;
          const avgChars = sk?.lines?.[0]?.char_or_syllable_count || 8;
          const cnt = sk?.lines?.length || 4;
          return `${tag}\n（此段實測約 ${cnt} 句｜每句約 ${avgChars} 字／音節｜${s.dynamic_role}${s.local_chords ? `｜和弦：${s.local_chords}` : ""}）\n`;
        });
        metatagLines.push("[End]");

        const midIdx = Math.max(1, Math.min(m.sections.length - 1, Math.floor(m.sections.length * 0.5)));
        const splitSeg = m.sections[midIdx];
        const altBpmText = [m.altBpmHalf ? `半拍參考 ~${m.altBpmHalf}` : "", m.altBpmDouble ? `倍拍參考 ~${m.altBpmDouble}` : ""].filter(Boolean).join("／");
        const topInstEn = coreInst.slice(0, 3).map((i) => i.name_en).join(", ");
        const chordTagShort = chords.topRomanProgression ? `${chords.chordColorTag}` : `${m.estKey} harmony`;
        const styleShort = `${primaryGenreLabel}, ${tempoKnown?m.estBpm+" BPM,":""} ${m.meter}, ${keyKnown?m.estKey+",":""} ${groove.drumPatternEn}, ${topInstEn}, ${moodEn.split(",")[0].trim()}, ${dynLabel}`.slice(0, 240);
        const liftNoteEn = vocalMir.chorusPitchLiftSemitones !== null && vocalMir.chorusPitchLiftSemitones >= 1.5
          ? ` Chorus lifts melody by ~${vocalMir.chorusPitchLiftSemitones} semitones.`
          : "";
        const styleLong = `${primaryGenreLabel}${tempoKnown?" at "+m.estBpm+" BPM":""} in ${m.meter} (${groove.tempoFeelTag}, ${groove.swingPct >= 56 ? `swung ${groove.swingPct}%` : "straight"}), ${keyKnown?m.estKey:""} (${chordTagShort}${chords.topProgression ? `, loop ${chords.topProgression}` : ""}). ${moodEn} atmosphere with ${brightLabel}, ${dynLabel}, and ${widthLabel}. Instruments: ${coreInst.map((i) => `${i.name_en} (${i.playing_style})`).join("; ")}. Rhythm: ${percDesc} Vocal profile: ${vocalStyle}.${liftNoteEn} Structure (${m.ssmFormString || "multi-section"}) builds from ${m.sections[0]?.label || "Intro"} to peak ${peakSeg?.label || "Chorus"} around ${peakSeg?.start_mmss || "01:30"}, resolving into ${m.sections[m.sections.length - 1]?.label || "Outro"}.${notes ? ` Custom note: ${notes}` : ""}`;

        const pureTags = [
          primaryGenreLabel,
          ...moodEn.split(",").map((x) => x.trim()).slice(0, 3),
          ...(tempoKnown?[m.estBpm+" BPM"]:[]), ...(keyKnown?[m.estKey]:[]),
          groove.drumPatternEn,
          ...coreInst.slice(0, 2).map((i) => i.name_en),
          dynLabel,
          sp.isStereo ? (hiW >= 45 ? "Wide Stereo" : "Focused Stereo") : "Mono"
        ];

        const liftZh = vocalMir.chorusPitchLiftSemitones !== null
          ? `；副歌平均音高較主歌${vocalMir.chorusPitchLiftSemitones >= 0 ? "抬升" : "下沉"} ${Math.abs(vocalMir.chorusPitchLiftSemitones)} 半音`
          : "";
        const harmonicFeelStr = `${m.estKey} (${m.keyMode}, A4≈${tuning.refA4Hz}Hz) — ${chords.chordColorTag}${chords.topProgression ? `; main loop: ${chords.topProgression} (${chords.topRomanProgression}), changing ~every ${chords.harmonicRhythmBeats} beats (${chords.diatonicRatio}% diatonic)` : ""}${m.keyModulations?.length ? `; modulations: ${m.keyModulations.join("; ")}` : ""}.`;
        const microGrooveStr = `${m.estBpm} BPM ${m.meter} ${groove.drumPatternEn}, ${groove.hihatFeelEn}, swing ${groove.swingPct}%, stability ${groove.tempoStabilityPct}% (${groove.tempoFeelTag}), HPSS percussive share ${Math.round(hpss.percussiveRatio * 100)}%${m.tempoShifts?.length ? `; tempo shifts: ${m.tempoShifts.join("; ")}` : ""}.`;
        const melodicContourStr = vocalMir.pitchRangeStr !== "-"
          ? `YIN tracked range ${vocalMir.pitchRangeStr} (${vocalMir.pitchSpanSemitones} semitones, median ${vocalMir.medianPitchNote}/${vocalMir.medianPitchHz}Hz), ${vocalMir.stepwiseRatio >= 70 ? "stepwise conversational contour" : "expressive melodic leaps"} (${vocalMir.stepwiseRatio}% stepwise)${vocalMir.vibratoRateHz ? `, vibrato ~${vocalMir.vibratoRateHz} Hz (${vocalMir.vibratoPresencePct}%)` : ""}; ${vocalMir.totalPhrases} detected phrases (avg ${vocalMir.avgPhraseSec}s, breath ${vocalMir.avgPauseSec}s).`
          : `Acoustic energy spans ${Math.min(...m.sections.map((s) => s.energy_level))}/10 to ${peakSeg?.energy_level || 8}/10, peaking around ${peakSeg?.start_mmss || "00:00"}.`;
        const mixDepthStr = `Foreground: ${isAutoInstrumental ? "lead melodic instrument" : `centered ${vocalMir.autoVocalType} lead vocal`} (center focus ${Math.round((sp.vocalCenterFocus || 0.7) * 100)}%, mid stereo width ${midW}%); Midground: ${coreInst.slice(0, 2).map((i) => i.name_en).join(" & ")} (low width ${lowW}%, HNR ${timbreMir.hnrDb} dB); Background: ${widthLabel} (high-end width ${hiW}%, air ${airR}%).`;
        const vocalShiftStr = isAutoInstrumental
          ? `Purely instrumental dynamic expression scaling from E${m.sections[0]?.energy_level || 3}/10 to E${peakSeg?.energy_level || 8}/10 (${timbreMir.attackSharpness >= 0.28 ? "articulate plucked/percussive attacks" : "legato sustained phrasing"}).`
          : `Measured vocal range ${vocalMir.pitchRangeStr} (${vocalMir.autoVocalLabelZh}); Verse intensity E${m.sections.find((s) => s.label === "Verse")?.energy_level || 4}/10 building to Chorus E${peakSeg?.energy_level || 8}/10${vocalMir.chorusPitchLiftSemitones !== null ? ` with ${vocalMir.chorusPitchLiftSemitones >= 0 ? "+" : ""}${vocalMir.chorusPitchLiftSemitones} semitones register lift` : ""}${vocalMir.vibratoRateHz ? ` and ${vocalMir.vibratoRateHz} Hz sustained vibrato` : ""}.`;

        return {
          api_tier_context: {
            user_api_tier: "no_key",
            tier_label_zh: "沒有 Gemini API Key",
            execution_mode: "offline_or_manual_prompt",
            selected_model_id: "local_web_audio_dsp_v4",
            audio_scope_strategy: "local_metadata_only",
            data_training_policy: "local_only_no_api_upload",
            paid_features_unlocked: false,
            tier_recommendation_zh: `已完成本機 MIR DSP v4 深度聲學分析（${m.usedWorker ? "背景 Web Worker" : "主執行緒"}耗時 ${(m.elapsedMs / 1000).toFixed(2)} 秒，零 API 費用），涵蓋 HPSS 分離、Viterbi 和弦、YIN 音域樂句、16 格微律動、樂器家族指紋與 SSM 重複結構。可點步驟 2「免 Key 網頁版 AI 分析／離線微調」微調偏好或交給網頁版 AI 補完歌詞語意。`
          },
          track_overview: {
            duration_mmss: fmtMMSS(m.durationSec),
            duration_sec: m.durationSec,
            estimated_bpm: tempoKnown ? m.estBpm : null,
            time_signature: m.manualMeter ? m.meter+"（手動）" : `${m.meter}（信心 ${m.meterConfidence}%）`,
            estimated_key: !keyKnown ? null : m.manualKey ? m.estKey+"（手動）" : `${m.estKey}（信心 ${m.keyConfidence}%｜A4≈${tuning.refA4Hz}Hz｜關係調 ${m.keyRelative}）`,
            genre_primary: uncertainGenre?"待確認（候選接近或分段不一致）":primaryGenreLabel,
            genre_blend: gp.blends,
            era_vibe: gp.era,
            vocal_gender_and_style: vocalStyle,
            overall_arrangement_summary_zh: `本機 MIR v4 引擎以 SSM 識別出 ${m.sections.length} 段結構（群組 ${m.ssmFormString || "-"}），速度 ~${m.estBpm} BPM（信心 ${m.tempoConfidence}%、穩定度 ${groove.tempoStabilityPct}%${altBpmText ? `，${altBpmText}` : ""}）、主判調性 ${m.estKey}${chords.topProgression ? `、主要和弦循環「${chords.topProgression}」（${chords.topRomanProgression}）` : ""}。HPSS 顯示諧波 ${Math.round(hpss.harmonicRatio * 100)}%／打擊 ${Math.round(hpss.percussiveRatio * 100)}%，鼓組為${groove.drumPatternZh}；YIN 實測主旋律音域 ${vocalMir.pitchRangeStr}（${vocalMir.autoVocalLabelZh}${liftZh}），動態 Crest ${m.crestFactorDb} dB。`
          },
          sections: cleanSections,
          analysis_windows: m.windows,
          engine4:m.engine4,
          acoustic_evidence:{tempo_candidates:analysis.tempo_candidates,key_candidates:analysis.key_candidates,genre_scores:analysis.ranked,context:analysis.context,genre_override:m.genreOverride||null,genre_uncertain:uncertainGenre,tempo_support:m.pulseSupport,key_agreement:m.keyAgreement}, 
          emotion_arc: {
            overall_mood_en: moodEn,
            overall_mood_zh: `${moodZh}（離線 MIR v4 聲學推論）`,
            valence_overall: avgValence,
            arousal_overall: avgArousal,
            climax_mmss: peakSeg?.start_mmss || "00:00",
            emotional_turning_point_zh: `聲學能量最高點出現在 ${peakSeg?.start_mmss || "00:00"}–${peakSeg?.end_mmss || "00:00"}（${peakSeg?.label || "Chorus"}，群組 ${peakSeg?.repeat_group || "A"}，強度 ${peakSeg?._intensity || 8}/10${liftZh}）。若需剪輯 9:16 短影音，建議優先取此區間前後 15–30 秒。`,
            curve_points: curvePoints
          },
          instrumentation: {
            core_instruments: coreInst,
            percussion_groove: percDesc,
            bass_behavior: bassDesc,
            vocal_production_profile: `${vocalStyle} | Center-focus ${Math.round((sp.vocalCenterFocus || 0.7) * 100)}% | Activity ${vocalMir.vocalActivityRatio}% (${vocalMir.totalPhrases} phrases).`,
            mix_and_space_impression: `Avg RMS ${m.avgRmsDb} dBFS, Peak ${m.peakDb} dBFS, Crest ${m.crestFactorDb} dB, Dynamic Range ${m.dynamicRangeDb} dB, Centroid ${sp.spectralCentroidHz} Hz, HNR ${timbreMir.hnrDb} dB, Stereo L/M/H ${lowW}%/${midW}%/${hiW}%.`,
            non_speech_sfx: sp.spectralFlatness >= 0.16 ? ["ambient texture / percussive noise bed detected"] : [],
            harmonic_progression_feel: harmonicFeelStr,
            micro_groove_pattern: microGrooveStr,
            melodic_contour: melodicContourStr,
            mix_depth_layering: mixDepthStr,
            vocal_register_shift: vocalShiftStr
          },
          lyric_blueprint: {
            primary_language: langInfo.code,
            secondary_languages: [],
            code_switching_note_zh: "離線 MIR v4 模式不辨識歌詞文字內容，但已透過 YIN 音高與 VAD 實測各段真實樂句數、演唱時長與換氣停頓；建議指定目標語言或貼給網頁版 AI 補全語意。",
            theme_summary_zh: "（離線 MIR v4 聲學分析不含語意歌詞辨識；請自訂主題或貼回網頁版 AI 結果補完）",
            hook_concept_zh: `SSM 重複高潮段為 ${peakSeg?.label || "Chorus"}（${peakSeg?.start_mmss || "00:00"}，音域 ${vocalMir.pitchRangeStr}${liftZh}），建議將核心 Hook 句與開放母音長音安排在此段。`,
            rhyme_pattern_overall: `已依實測 ${vocalMir.totalPhrases} 個樂句（均長 ${vocalMir.avgPhraseSec}s、換氣 ${vocalMir.avgPauseSec}s）自動對齊各段句數與字數音樂架構。`,
            sections_skeleton: sectionsSkeleton
          },
          suno_export: {
            title_for_suno: "Untitled MIR Blueprint",
            title_zh: `${fileName.replace(/\.[^.]+$/, "").slice(0, 20)}（v4 聲學藍圖）`,
            style_short: styleShort,
            style_long: styleLong,
            exclude_styles: isAutoInstrumental ? `vocals, singing, speech, choir, ${gp.excl}` : gp.excl,
            metatag_template: metatagLines.join("\n"),
            extend_part_1_cue: `00:00–${splitSeg?.start_mmss || fmtMMSS(m.durationSec * 0.5)}（前半段共 ${midIdx} 個 SSM 偵測段落）`,
            extend_part_2_cue: `自 ${splitSeg?.start_mmss || fmtMMSS(m.durationSec * 0.5)} 接續 ${splitSeg?.label || "Verse 2"} → 尾奏 [End]`
          },
          deevid_export: {
            pure_style_tags: pureTags,
            genre_mood_tags: `${primaryGenreLabel}, ${moodEn}`,
            instrument_vocal_tags: `${coreInst.map((i) => i.name_en).slice(0, 3).join(", ")}${isAutoInstrumental ? ", Instrumental" : `, ${vocalStyle.split(",")[0]}`}`,
            bpm_key_tag: `${m.estBpm} BPM, ${m.meter}, ${m.estKey}${chords.topRomanProgression ? `, ${chords.topRomanProgression}` : ""}`,
            structure_cue_blocks: m.sections.map((s) => ({
              section_tag: `[${s.label}]`,
              copy_cue: `${s.arrangement_shift}${s.local_chords ? `, chords ${s.local_chords.split(" → ").slice(0, 4).join("-")}` : ""}${s.transition_sfx !== "none" ? `, transition ${s.transition_sfx}` : ""}`
            })),
            negative_tags: isAutoInstrumental ? `vocals, singing, ${gp.excl}` : gp.excl,
            combined_prompt_en: styleShort
          },
          compliance_and_confidence: {
            artist_names_excluded: true,
            copyright_safe_skeleton_only: true,
            estimated_fields_note_zh: `MIR v4 引擎實測：BPM 信心 ${m.tempoConfidence}%（穩定度 ${groove.tempoStabilityPct}%）、調性信心 ${m.keyConfidence}%（A4≈${tuning.refA4Hz}Hz）、Viterbi 自然音階和弦吻合度 ${chords.diatonicRatio}%。樂器家族與人聲性別係依聲學指紋（HPSS/YIN/MFCC/HNR）推論，遇多聲部合唱或少見民族樂器時可能與主觀聽感略有差異。`,
            audio_analysis_limitations_zh: "無 API Key 離線 MIR v4 不執行語音轉錄（ASR），無法讀取歌詞文字語意或精準指名特定樂器型號；如需完整語意拆解，可點步驟 2「免 Key 網頁版 AI 分析樂曲」或切換免費／付費 Gemini Key。",
            billing_privacy_warning_zh: "目前為無 Key 本機模式，所有解碼、HPSS、Viterbi 和弦、YIN 音高與 SSM 運算皆於本機瀏覽器 Web Worker 完成，音檔未上傳任何外部伺服器。",
            quota_budget_note_zh: `消耗 0 Gemini API 配額（本機 MIR v4 ${m.usedWorker ? "Web Worker" : "主執行緒"} 耗時 ${(m.elapsedMs / 1000).toFixed(2)} 秒，結果已快取）。`
          }
        };
      }

      /* ========================
         12B. Suno v6（ChatGPT / Gemini 轉譯）指令包產生器（v9 創作規則強化版）
      ======================== */
      const SUNO_CLICHE_DEFAULTS = {
        "zh-TW": "星辰大海, 心中的光, 微風吹過, 破碎的心, 眼淚滑落, 勇敢追夢, 不離不棄, 時光流逝, 繁華落盡, 奔赴, 迷茫的夜",
        "nan-TW": "星辰大海, 心中的光, 眼淚滑落, 勇敢追夢, 不離不棄, 時光流逝, 奔赴, 迷茫的夜",
        "en": "neon lights, shadows dancing, chasing echoes, broken pieces, hearts ignite, whispers in the night, electric skies",
        "ko": "neon lights, shadows dancing, chasing echoes, broken pieces, 星辰大海, 破碎的心",
        "ja": "neon lights, shadows dancing, chasing echoes, 時光流逝, 勇敢追夢",
        "auto": "星辰大海, 心中的光, 微風吹過, 破碎的心, 眼淚滑落, 勇敢追夢, 不離不棄, 時光流逝, 繁華落盡, 奔赴, 迷茫的夜"
      };

      const SUNO_ADAPT_DEFS = {
        faithful: {
          label: "忠實致敬（保留 BPM、律動、段落能量與主要編制比例）",
          rule: "保留參考 JSON 的速度感（BPM 區間）、拍號律動、段落能量起伏與核心樂器定位，只重寫全新旋律意象、演奏細節與原創歌詞。"
        },
        crossover: {
          label: "跨界換皮（保留情緒弧線，強制切換曲風／年代／主導樂器）",
          rule: "保留參考 JSON 的段落能量推進與情緒起伏，但**主動切換曲風、年代氛圍或主導樂器組**（例如抒情鋼琴改復古 City Pop、民謠吉他改搖滾樂團，或依「風格微調補充」指定），做出耳目一新的再創作。"
        },
        spirit: {
          label: "靈魂借用（只借速度感或單一反差結構，其餘全面重寫）",
          rule: "只汲取參考 JSON 中最迷人的 1–2 個音樂基因（例如半拍／倍拍速度體感，或橋段抽鼓後的反差留白），其餘和聲色彩、律動切分、樂器編制與副歌張力全面原創重寫。"
        }
      };
export { buildOfflineSkeletonResult, SUNO_CLICHE_DEFAULTS, SUNO_ADAPT_DEFS };
