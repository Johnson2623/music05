
// 相容備援：若極端舊版模型不認 Schema 內的 maxItems，自動遞迴移除後無縫重試
      function stripSchemaMaxItems(node) {
        if (!node || typeof node !== "object") return node;
        if (Array.isArray(node)) return node.map(stripSchemaMaxItems);
        const clone = {};
        for (const [k, v] of Object.entries(node)) {
          if (k === "maxItems") continue;
          clone[k] = stripSchemaMaxItems(v);
        }
        return clone;
      }

      /* ========================
         3. 範例資料（供立即預覽儀表板）
      ======================== */
      const DEMO_RESULTS = [
        {
          demo_meta: { id: "mandarin_ballad", index: 0, style_tag: "Mandarin Pop Ballad" },
          api_tier_context: { user_api_tier: "paid_key", tier_label_zh: "有 Gemini API 付費 Key", execution_mode: "full_multistage_api", selected_model_id: "gemini-4-hydrogen", audio_scope_strategy: "full_track", data_training_policy: "paid_excluded_from_product_improvement", paid_features_unlocked: true, tier_recommendation_zh: "內建 10 首 Suno 常用曲風範例之一（Mandarin Pop Ballad）；切換範例不會覆蓋你已輸入的現成歌詞。" },
          track_overview: { duration_mmss: "03:30", duration_sec: 210, estimated_bpm: 72, time_signature: "4/4", estimated_key: "A major", genre_primary: "Mandarin Pop Ballad", genre_blend: ["Mandarin Pop Ballad", "Modern Production"], era_vibe: "contemporary mandarin pop ballad production", vocal_gender_and_style: "female alto with dynamic verse-to-chorus lift", overall_arrangement_summary_zh: "Mandarin Pop Ballad 示範音樂架構（72 BPM, A major）：以 Felt Upright Piano 與 Cello 建立辨識度，副歌加入 Chamber Strings 推升張力，尾奏收斂留白。" },
          sections: [
            { id: "sec_01", order: 1, label: "Intro", start_mmss: "00:00", end_mmss: "00:20", start_sec: 0, end_sec: 20, energy_level: 3, vocal_presence: "instrumental", dynamic_role: "窗邊雨聲與鋼琴餘韻", arrangement_shift: "Felt Upright Piano opening motif", transition_sfx: "soft swell" },
            { id: "sec_02", order: 2, label: "Verse", start_mmss: "00:20", end_mmss: "00:55", start_sec: 20, end_sec: 55, energy_level: 5, vocal_presence: "lead_only", dynamic_role: "主歌敘事鋪陳", arrangement_shift: "Felt Upright Piano + Brushed Acoustic Kit", transition_sfx: "none" },
            { id: "sec_03", order: 3, label: "Pre-Chorus", start_mmss: "00:55", end_mmss: "01:18", start_sec: 55, end_sec: 78, energy_level: 7, vocal_presence: "lead_only", dynamic_role: "節奏與和聲蓄力", arrangement_shift: "Cello enters, rising tension", transition_sfx: "riser" },
            { id: "sec_04", order: 4, label: "Chorus", start_mmss: "01:18", end_mmss: "01:55", start_sec: 78, end_sec: 115, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "核心 Hook 爆發", arrangement_shift: "Chamber Strings + full rhythm lift", transition_sfx: "impact" },
            { id: "sec_05", order: 5, label: "Bridge", start_mmss: "01:55", end_mmss: "02:25", start_sec: 115, end_sec: 145, energy_level: 6, vocal_presence: "lead_only", dynamic_role: "中段對比轉折", arrangement_shift: "Stripped texture contrast", transition_sfx: "drop" },
            { id: "sec_06", order: 6, label: "Final Chorus", start_mmss: "02:25", end_mmss: "03:12", start_sec: 145, end_sec: 192, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "最終高潮重複 Hook", arrangement_shift: "Peak layers + harmonies", transition_sfx: "crash" },
            { id: "sec_07", order: 7, label: "Outro", start_mmss: "03:12", end_mmss: "03:30", start_sec: 192, end_sec: 210, energy_level: 3, vocal_presence: "adlib_humming", dynamic_role: "收斂淡出", arrangement_shift: "Felt Upright Piano fade out", transition_sfx: "none" }
          ],
          emotion_arc: { overall_mood_en: "mandarin pop ballad, expressive, dynamic", overall_mood_zh: "Mandarin Pop Ballad 情緒弧線：鋪陳→蓄力→高潮→釋放", valence_overall: 0.4, arousal_overall: 7, climax_mmss: "02:45", emotional_turning_point_zh: "01:18 首次副歌進場，02:45 最終副歌達最高張力。", curve_points: [{ mmss: "00:00", section_label: "Intro", emotion_tag_zh: "起手", valence: 0, intensity: 3, tension_phase: "setup" }, { mmss: "01:18", section_label: "Chorus", emotion_tag_zh: "副歌", valence: 1.2, intensity: 9, tension_phase: "release" }, { mmss: "02:45", section_label: "Final Chorus", emotion_tag_zh: "高潮", valence: 1.6, intensity: 9, tension_phase: "peak" }] },
          instrumentation: { core_instruments: [{ name_en: "Felt Upright Piano", name_zh: "Felt Upright Piano", role: "harmony_chords", playing_style: "signature groove", active_sections: ["Intro", "Verse", "Outro"], timbre_note: "clean studio" }, { name_en: "Cello", name_zh: "Cello", role: "counter_melody", playing_style: "supportive line", active_sections: ["Pre-Chorus", "Chorus"], timbre_note: "warm mid" }, { name_en: "Chamber Strings", name_zh: "Chamber Strings", role: "pad_texture", playing_style: "wide lift", active_sections: ["Chorus", "Final Chorus"], timbre_note: "spacious" }, { name_en: "Brushed Acoustic Kit", name_zh: "Brushed Acoustic Kit", role: "rhythm_groove", playing_style: "steady pulse", active_sections: ["Verse", "Chorus"], timbre_note: "tight" }], percussion_groove: "72 BPM Brushed Acoustic Kit", bass_behavior: "Cello anchored groove", vocal_production_profile: "female alto", mix_and_space_impression: "Balanced stereo mix", non_speech_sfx: ["窗邊雨聲與鋼琴餘韻"], harmonic_progression_feel: "A major expressive loop", micro_groove_pattern: "16th pocket", melodic_contour: "Hook lift on chorus", mix_depth_layering: "FG vocal, MG Felt Upright Piano/Cello, BG Chamber Strings", vocal_register_shift: "Verse mid -> Chorus lift" },
          lyric_blueprint: { primary_language: "zh-TW (繁體華語)", secondary_languages: [], code_switching_note_zh: "依曲風調整語系", theme_summary_zh: "雨夜月台（把遺憾留在站牌後）", hook_concept_zh: "把遺憾留在站牌後", rhyme_pattern_overall: "AABB / Hook repeat", sections_skeleton: [{ section_id: "sec_02", section_label: "Verse", rhyme_scheme: "AABB", syllable_density: "moderate", delivery_feel: "自然氣口", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-a", phrasing_note: "4+4", imagery_function_zh: "場景起筆" }] }, { section_id: "sec_04", section_label: "Chorus", rhyme_scheme: "AABA", syllable_density: "moderate", delivery_feel: "延音記憶點", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-o", phrasing_note: "Hook", imagery_function_zh: "把遺憾留在站牌後" }] }] },
          suno_export: {
            title_for_suno: "Rainy Window Station",
            title_zh: "雨夜月台",
            style_short: "Mandarin Pop Ballad, 72 BPM, A major, female alto, Felt Upright Piano, Chamber Strings",
            style_long: "Mandarin Pop Ballad at 72 BPM in 4/4, A major. Features female alto, Felt Upright Piano, Cello, Chamber Strings, and Brushed Acoustic Kit with dynamic build into chorus and clean fade out.",
            exclude_styles: "trap hi-hats, heavy metal guitar, auto-tune, edm drop, aggressive rap",
            metatag_template: "[Intro | Felt Upright Piano, 窗邊雨聲與鋼琴餘韻]\n\n[Verse 1 | female alto, Felt Upright Piano]\n把遺憾留在站牌後（主歌 1 示範句）\n\n[Pre-Chorus | rising tension]\n（導歌蓄力句）\n\n[Chorus | Chamber Strings, wide harmonies]\n把遺憾留在站牌後\n\n[Bridge | drums drop out]\n（橋段轉折句）\n\n[Final Chorus | peak lift]\n把遺憾留在站牌後\n\n[Outro | fade out]\n[End]",
            extend_part_1_cue: "0:00–1:55（Intro → Chorus 1）",
            extend_part_2_cue: "自 1:55 Extend 接續 Bridge → Final Chorus → Outro [End]"
          },
          deevid_export: {
            pure_style_tags: ["Mandarin Pop Ballad", "female alto", "Felt Upright Piano", "Chamber Strings"],
            genre_mood_tags: "Mandarin Pop Ballad, Dynamic",
            instrument_vocal_tags: "female alto, Felt Upright Piano, Cello, Chamber Strings, Brushed Acoustic Kit",
            bpm_key_tag: "72 BPM, 4/4, A major",
            structure_cue_blocks: [{ section_tag: "[Intro]", copy_cue: "Felt Upright Piano opening" }, { section_tag: "[Chorus]", copy_cue: "Chamber Strings peak" }],
            negative_tags: "trap hi-hats, heavy metal guitar, auto-tune, edm drop, aggressive rap",
            combined_prompt_en: "Mandarin Pop Ballad, 72 BPM, A major, female alto, Felt Upright Piano, Chamber Strings"
          },
          compliance_and_confidence: { artist_names_excluded: true, copyright_safe_skeleton_only: true, estimated_fields_note_zh: "10 首內建範例之一", audio_analysis_limitations_zh: "示範資料非實際音檔分析", billing_privacy_warning_zh: "本機示範", quota_budget_note_zh: "0 Token" }
        },
        {
          demo_meta: { id: "hokkien_folk", index: 1, style_tag: "Taiwanese Hokkien Ballad" },
          api_tier_context: { user_api_tier: "paid_key", tier_label_zh: "有 Gemini API 付費 Key", execution_mode: "full_multistage_api", selected_model_id: "gemini-4-hydrogen", audio_scope_strategy: "full_track", data_training_policy: "paid_excluded_from_product_improvement", paid_features_unlocked: true, tier_recommendation_zh: "內建 10 首 Suno 常用曲風範例之一（Taiwanese Hokkien Ballad）；切換範例不會覆蓋你已輸入的現成歌詞。" },
          track_overview: { duration_mmss: "03:30", duration_sec: 210, estimated_bpm: 68, time_signature: "4/4", estimated_key: "G major", genre_primary: "Taiwanese Hokkien Ballad", genre_blend: ["Taiwanese Hokkien Ballad", "Modern Production"], era_vibe: "contemporary taiwanese hokkien ballad production", vocal_gender_and_style: "warm male baritone with dynamic verse-to-chorus lift", overall_arrangement_summary_zh: "Taiwanese Hokkien Ballad 示範音樂架構（68 BPM, G major）：以 Acoustic Fingerpicking Guitar 與 Harmonica 建立辨識度，副歌加入 Upright Bass 推升張力，尾奏收斂留白。" },
          sections: [
            { id: "sec_01", order: 1, label: "Intro", start_mmss: "00:00", end_mmss: "00:20", start_sec: 0, end_sec: 20, energy_level: 3, vocal_presence: "instrumental", dynamic_role: "海風與木吉他指彈", arrangement_shift: "Acoustic Fingerpicking Guitar opening motif", transition_sfx: "soft swell" },
            { id: "sec_02", order: 2, label: "Verse", start_mmss: "00:20", end_mmss: "00:55", start_sec: 20, end_sec: 55, energy_level: 5, vocal_presence: "lead_only", dynamic_role: "主歌敘事鋪陳", arrangement_shift: "Acoustic Fingerpicking Guitar + Light Cajon", transition_sfx: "none" },
            { id: "sec_03", order: 3, label: "Pre-Chorus", start_mmss: "00:55", end_mmss: "01:18", start_sec: 55, end_sec: 78, energy_level: 7, vocal_presence: "lead_only", dynamic_role: "節奏與和聲蓄力", arrangement_shift: "Harmonica enters, rising tension", transition_sfx: "riser" },
            { id: "sec_04", order: 4, label: "Chorus", start_mmss: "01:18", end_mmss: "01:55", start_sec: 78, end_sec: 115, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "核心 Hook 爆發", arrangement_shift: "Upright Bass + full rhythm lift", transition_sfx: "impact" },
            { id: "sec_05", order: 5, label: "Bridge", start_mmss: "01:55", end_mmss: "02:25", start_sec: 115, end_sec: 145, energy_level: 6, vocal_presence: "lead_only", dynamic_role: "中段對比轉折", arrangement_shift: "Stripped texture contrast", transition_sfx: "drop" },
            { id: "sec_06", order: 6, label: "Final Chorus", start_mmss: "02:25", end_mmss: "03:12", start_sec: 145, end_sec: 192, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "最終高潮重複 Hook", arrangement_shift: "Peak layers + harmonies", transition_sfx: "crash" },
            { id: "sec_07", order: 7, label: "Outro", start_mmss: "03:12", end_mmss: "03:30", start_sec: 192, end_sec: 210, energy_level: 3, vocal_presence: "adlib_humming", dynamic_role: "收斂淡出", arrangement_shift: "Acoustic Fingerpicking Guitar fade out", transition_sfx: "none" }
          ],
          emotion_arc: { overall_mood_en: "taiwanese hokkien ballad, expressive, dynamic", overall_mood_zh: "Taiwanese Hokkien Ballad 情緒弧線：鋪陳→蓄力→高潮→釋放", valence_overall: 0.4, arousal_overall: 7, climax_mmss: "02:45", emotional_turning_point_zh: "01:18 首次副歌進場，02:45 最終副歌達最高張力。", curve_points: [{ mmss: "00:00", section_label: "Intro", emotion_tag_zh: "起手", valence: 0, intensity: 3, tension_phase: "setup" }, { mmss: "01:18", section_label: "Chorus", emotion_tag_zh: "副歌", valence: 1.2, intensity: 9, tension_phase: "release" }, { mmss: "02:45", section_label: "Final Chorus", emotion_tag_zh: "高潮", valence: 1.6, intensity: 9, tension_phase: "peak" }] },
          instrumentation: { core_instruments: [{ name_en: "Acoustic Fingerpicking Guitar", name_zh: "Acoustic Fingerpicking Guitar", role: "harmony_chords", playing_style: "signature groove", active_sections: ["Intro", "Verse", "Outro"], timbre_note: "clean studio" }, { name_en: "Harmonica", name_zh: "Harmonica", role: "counter_melody", playing_style: "supportive line", active_sections: ["Pre-Chorus", "Chorus"], timbre_note: "warm mid" }, { name_en: "Upright Bass", name_zh: "Upright Bass", role: "pad_texture", playing_style: "wide lift", active_sections: ["Chorus", "Final Chorus"], timbre_note: "spacious" }, { name_en: "Light Cajon", name_zh: "Light Cajon", role: "rhythm_groove", playing_style: "steady pulse", active_sections: ["Verse", "Chorus"], timbre_note: "tight" }], percussion_groove: "68 BPM Light Cajon", bass_behavior: "Harmonica anchored groove", vocal_production_profile: "warm male baritone", mix_and_space_impression: "Balanced stereo mix", non_speech_sfx: ["海風與木吉他指彈"], harmonic_progression_feel: "G major expressive loop", micro_groove_pattern: "16th pocket", melodic_contour: "Hook lift on chorus", mix_depth_layering: "FG vocal, MG Acoustic Fingerpicking Guitar/Harmonica, BG Upright Bass", vocal_register_shift: "Verse mid -> Chorus lift" },
          lyric_blueprint: { primary_language: "nan-TW (台語)", secondary_languages: [], code_switching_note_zh: "依曲風調整語系", theme_summary_zh: "港邊的批信（批紙摺好放惦心肝底）", hook_concept_zh: "批紙摺好放惦心肝底", rhyme_pattern_overall: "AABB / Hook repeat", sections_skeleton: [{ section_id: "sec_02", section_label: "Verse", rhyme_scheme: "AABB", syllable_density: "moderate", delivery_feel: "自然氣口", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-a", phrasing_note: "4+4", imagery_function_zh: "場景起筆" }] }, { section_id: "sec_04", section_label: "Chorus", rhyme_scheme: "AABA", syllable_density: "moderate", delivery_feel: "延音記憶點", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-o", phrasing_note: "Hook", imagery_function_zh: "批紙摺好放惦心肝底" }] }] },
          suno_export: {
            title_for_suno: "Harbor Letter",
            title_zh: "港邊的批信",
            style_short: "Taiwanese Hokkien Ballad, 68 BPM, G major, warm male baritone, Acoustic Fingerpicking Guitar, Upright Bass",
            style_long: "Taiwanese Hokkien Ballad at 68 BPM in 4/4, G major. Features warm male baritone, Acoustic Fingerpicking Guitar, Harmonica, Upright Bass, and Light Cajon with dynamic build into chorus and clean fade out.",
            exclude_styles: "edm drop, auto-tune, heavy distortion, trap hi-hats, synth bass",
            metatag_template: "[Intro | Acoustic Fingerpicking Guitar, 海風與木吉他指彈]\n\n[Verse 1 | warm male baritone, Acoustic Fingerpicking Guitar]\n批紙摺好放惦心肝底（主歌 1 示範句）\n\n[Pre-Chorus | rising tension]\n（導歌蓄力句）\n\n[Chorus | Upright Bass, wide harmonies]\n批紙摺好放惦心肝底\n\n[Bridge | drums drop out]\n（橋段轉折句）\n\n[Final Chorus | peak lift]\n批紙摺好放惦心肝底\n\n[Outro | fade out]\n[End]",
            extend_part_1_cue: "0:00–1:55（Intro → Chorus 1）",
            extend_part_2_cue: "自 1:55 Extend 接續 Bridge → Final Chorus → Outro [End]"
          },
          deevid_export: {
            pure_style_tags: ["Taiwanese Hokkien Ballad", "warm male baritone", "Acoustic Fingerpicking Guitar", "Upright Bass"],
            genre_mood_tags: "Taiwanese Hokkien Ballad, Dynamic",
            instrument_vocal_tags: "warm male baritone, Acoustic Fingerpicking Guitar, Harmonica, Upright Bass, Light Cajon",
            bpm_key_tag: "68 BPM, 4/4, G major",
            structure_cue_blocks: [{ section_tag: "[Intro]", copy_cue: "Acoustic Fingerpicking Guitar opening" }, { section_tag: "[Chorus]", copy_cue: "Upright Bass peak" }],
            negative_tags: "edm drop, auto-tune, heavy distortion, trap hi-hats, synth bass",
            combined_prompt_en: "Taiwanese Hokkien Ballad, 68 BPM, G major, warm male baritone, Acoustic Fingerpicking Guitar, Upright Bass"
          },
          compliance_and_confidence: { artist_names_excluded: true, copyright_safe_skeleton_only: true, estimated_fields_note_zh: "10 首內建範例之一", audio_analysis_limitations_zh: "示範資料非實際音檔分析", billing_privacy_warning_zh: "本機示範", quota_budget_note_zh: "0 Token" }
        },
        {
          demo_meta: { id: "city_pop", index: 2, style_tag: "City Pop / Synthwave" },
          api_tier_context: { user_api_tier: "paid_key", tier_label_zh: "有 Gemini API 付費 Key", execution_mode: "full_multistage_api", selected_model_id: "gemini-4-hydrogen", audio_scope_strategy: "full_track", data_training_policy: "paid_excluded_from_product_improvement", paid_features_unlocked: true, tier_recommendation_zh: "內建 10 首 Suno 常用曲風範例之一（City Pop / Synthwave）；切換範例不會覆蓋你已輸入的現成歌詞。" },
          track_overview: { duration_mmss: "03:30", duration_sec: 210, estimated_bpm: 104, time_signature: "4/4", estimated_key: "F major", genre_primary: "City Pop / Synthwave", genre_blend: ["City Pop / Synthwave", "Modern Production"], era_vibe: "contemporary city pop / synthwave production", vocal_gender_and_style: "smooth female mezzo with dynamic verse-to-chorus lift", overall_arrangement_summary_zh: "City Pop / Synthwave 示範音樂架構（104 BPM, F major）：以 Rhodes Electric Piano 與 Slap Bass 建立辨識度，副歌加入 Analog Synth Pad 推升張力，尾奏收斂留白。" },
          sections: [
            { id: "sec_01", order: 1, label: "Intro", start_mmss: "00:00", end_mmss: "00:20", start_sec: 0, end_sec: 20, energy_level: 3, vocal_presence: "instrumental", dynamic_role: "夜色車燈與電貝斯律動", arrangement_shift: "Rhodes Electric Piano opening motif", transition_sfx: "soft swell" },
            { id: "sec_02", order: 2, label: "Verse", start_mmss: "00:20", end_mmss: "00:55", start_sec: 20, end_sec: 55, energy_level: 5, vocal_presence: "lead_only", dynamic_role: "主歌敘事鋪陳", arrangement_shift: "Rhodes Electric Piano + Crisp Linn Drum", transition_sfx: "none" },
            { id: "sec_03", order: 3, label: "Pre-Chorus", start_mmss: "00:55", end_mmss: "01:18", start_sec: 55, end_sec: 78, energy_level: 7, vocal_presence: "lead_only", dynamic_role: "節奏與和聲蓄力", arrangement_shift: "Slap Bass enters, rising tension", transition_sfx: "riser" },
            { id: "sec_04", order: 4, label: "Chorus", start_mmss: "01:18", end_mmss: "01:55", start_sec: 78, end_sec: 115, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "核心 Hook 爆發", arrangement_shift: "Analog Synth Pad + full rhythm lift", transition_sfx: "impact" },
            { id: "sec_05", order: 5, label: "Bridge", start_mmss: "01:55", end_mmss: "02:25", start_sec: 115, end_sec: 145, energy_level: 6, vocal_presence: "lead_only", dynamic_role: "中段對比轉折", arrangement_shift: "Stripped texture contrast", transition_sfx: "drop" },
            { id: "sec_06", order: 6, label: "Final Chorus", start_mmss: "02:25", end_mmss: "03:12", start_sec: 145, end_sec: 192, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "最終高潮重複 Hook", arrangement_shift: "Peak layers + harmonies", transition_sfx: "crash" },
            { id: "sec_07", order: 7, label: "Outro", start_mmss: "03:12", end_mmss: "03:30", start_sec: 192, end_sec: 210, energy_level: 3, vocal_presence: "adlib_humming", dynamic_role: "收斂淡出", arrangement_shift: "Rhodes Electric Piano fade out", transition_sfx: "none" }
          ],
          emotion_arc: { overall_mood_en: "city pop / synthwave, expressive, dynamic", overall_mood_zh: "City Pop / Synthwave 情緒弧線：鋪陳→蓄力→高潮→釋放", valence_overall: 0.4, arousal_overall: 7, climax_mmss: "02:45", emotional_turning_point_zh: "01:18 首次副歌進場，02:45 最終副歌達最高張力。", curve_points: [{ mmss: "00:00", section_label: "Intro", emotion_tag_zh: "起手", valence: 0, intensity: 3, tension_phase: "setup" }, { mmss: "01:18", section_label: "Chorus", emotion_tag_zh: "副歌", valence: 1.2, intensity: 9, tension_phase: "release" }, { mmss: "02:45", section_label: "Final Chorus", emotion_tag_zh: "高潮", valence: 1.6, intensity: 9, tension_phase: "peak" }] },
          instrumentation: { core_instruments: [{ name_en: "Rhodes Electric Piano", name_zh: "Rhodes Electric Piano", role: "harmony_chords", playing_style: "signature groove", active_sections: ["Intro", "Verse", "Outro"], timbre_note: "clean studio" }, { name_en: "Slap Bass", name_zh: "Slap Bass", role: "counter_melody", playing_style: "supportive line", active_sections: ["Pre-Chorus", "Chorus"], timbre_note: "warm mid" }, { name_en: "Analog Synth Pad", name_zh: "Analog Synth Pad", role: "pad_texture", playing_style: "wide lift", active_sections: ["Chorus", "Final Chorus"], timbre_note: "spacious" }, { name_en: "Crisp Linn Drum", name_zh: "Crisp Linn Drum", role: "rhythm_groove", playing_style: "steady pulse", active_sections: ["Verse", "Chorus"], timbre_note: "tight" }], percussion_groove: "104 BPM Crisp Linn Drum", bass_behavior: "Slap Bass anchored groove", vocal_production_profile: "smooth female mezzo", mix_and_space_impression: "Balanced stereo mix", non_speech_sfx: ["夜色車燈與電貝斯律動"], harmonic_progression_feel: "F major expressive loop", micro_groove_pattern: "16th pocket", melodic_contour: "Hook lift on chorus", mix_depth_layering: "FG vocal, MG Rhodes Electric Piano/Slap Bass, BG Analog Synth Pad", vocal_register_shift: "Verse mid -> Chorus lift" },
          lyric_blueprint: { primary_language: "ja / zh-TW (City Pop)", secondary_languages: [], code_switching_note_zh: "依曲風調整語系", theme_summary_zh: "霓虹高架橋（跟著霓虹一路開到天光）", hook_concept_zh: "跟著霓虹一路開到天光", rhyme_pattern_overall: "AABB / Hook repeat", sections_skeleton: [{ section_id: "sec_02", section_label: "Verse", rhyme_scheme: "AABB", syllable_density: "moderate", delivery_feel: "自然氣口", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-a", phrasing_note: "4+4", imagery_function_zh: "場景起筆" }] }, { section_id: "sec_04", section_label: "Chorus", rhyme_scheme: "AABA", syllable_density: "moderate", delivery_feel: "延音記憶點", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-o", phrasing_note: "Hook", imagery_function_zh: "跟著霓虹一路開到天光" }] }] },
          suno_export: {
            title_for_suno: "Neon Overpass",
            title_zh: "霓虹高架橋",
            style_short: "City Pop / Synthwave, 104 BPM, F major, smooth female mezzo, Rhodes Electric Piano, Analog Synth Pad",
            style_long: "City Pop / Synthwave at 104 BPM in 4/4, F major. Features smooth female mezzo, Rhodes Electric Piano, Slap Bass, Analog Synth Pad, and Crisp Linn Drum with dynamic build into chorus and clean fade out.",
            exclude_styles: "heavy metal guitar, screamo, dubstep, acoustic campfire, choir",
            metatag_template: "[Intro | Rhodes Electric Piano, 夜色車燈與電貝斯律動]\n\n[Verse 1 | smooth female mezzo, Rhodes Electric Piano]\n跟著霓虹一路開到天光（主歌 1 示範句）\n\n[Pre-Chorus | rising tension]\n（導歌蓄力句）\n\n[Chorus | Analog Synth Pad, wide harmonies]\n跟著霓虹一路開到天光\n\n[Bridge | drums drop out]\n（橋段轉折句）\n\n[Final Chorus | peak lift]\n跟著霓虹一路開到天光\n\n[Outro | fade out]\n[End]",
            extend_part_1_cue: "0:00–1:55（Intro → Chorus 1）",
            extend_part_2_cue: "自 1:55 Extend 接續 Bridge → Final Chorus → Outro [End]"
          },
          deevid_export: {
            pure_style_tags: ["City Pop / Synthwave", "smooth female mezzo", "Rhodes Electric Piano", "Analog Synth Pad"],
            genre_mood_tags: "City Pop / Synthwave, Dynamic",
            instrument_vocal_tags: "smooth female mezzo, Rhodes Electric Piano, Slap Bass, Analog Synth Pad, Crisp Linn Drum",
            bpm_key_tag: "104 BPM, 4/4, F major",
            structure_cue_blocks: [{ section_tag: "[Intro]", copy_cue: "Rhodes Electric Piano opening" }, { section_tag: "[Chorus]", copy_cue: "Analog Synth Pad peak" }],
            negative_tags: "heavy metal guitar, screamo, dubstep, acoustic campfire, choir",
            combined_prompt_en: "City Pop / Synthwave, 104 BPM, F major, smooth female mezzo, Rhodes Electric Piano, Analog Synth Pad"
          },
          compliance_and_confidence: { artist_names_excluded: true, copyright_safe_skeleton_only: true, estimated_fields_note_zh: "10 首內建範例之一", audio_analysis_limitations_zh: "示範資料非實際音檔分析", billing_privacy_warning_zh: "本機示範", quota_budget_note_zh: "0 Token" }
        },
        {
          demo_meta: { id: "kpop_dance", index: 3, style_tag: "K-Pop Electro-Pop" },
          api_tier_context: { user_api_tier: "paid_key", tier_label_zh: "有 Gemini API 付費 Key", execution_mode: "full_multistage_api", selected_model_id: "gemini-4-hydrogen", audio_scope_strategy: "full_track", data_training_policy: "paid_excluded_from_product_improvement", paid_features_unlocked: true, tier_recommendation_zh: "內建 10 首 Suno 常用曲風範例之一（K-Pop Electro-Pop）；切換範例不會覆蓋你已輸入的現成歌詞。" },
          track_overview: { duration_mmss: "03:30", duration_sec: 210, estimated_bpm: 124, time_signature: "4/4", estimated_key: "C minor", genre_primary: "K-Pop Electro-Pop", genre_blend: ["K-Pop Electro-Pop", "Modern Production"], era_vibe: "contemporary k-pop electro-pop production", vocal_gender_and_style: "energetic group vocal with dynamic verse-to-chorus lift", overall_arrangement_summary_zh: "K-Pop Electro-Pop 示範音樂架構（124 BPM, C minor）：以 Synth Lead 與 Sub Bass 建立辨識度，副歌加入 Pluck Arp 推升張力，尾奏收斂留白。" },
          sections: [
            { id: "sec_01", order: 1, label: "Intro", start_mmss: "00:00", end_mmss: "00:20", start_sec: 0, end_sec: 20, energy_level: 3, vocal_presence: "instrumental", dynamic_role: "節拍切換與合成器鉤子", arrangement_shift: "Synth Lead opening motif", transition_sfx: "soft swell" },
            { id: "sec_02", order: 2, label: "Verse", start_mmss: "00:20", end_mmss: "00:55", start_sec: 20, end_sec: 55, energy_level: 5, vocal_presence: "lead_only", dynamic_role: "主歌敘事鋪陳", arrangement_shift: "Synth Lead + Punchy Dance Kit", transition_sfx: "none" },
            { id: "sec_03", order: 3, label: "Pre-Chorus", start_mmss: "00:55", end_mmss: "01:18", start_sec: 55, end_sec: 78, energy_level: 7, vocal_presence: "lead_only", dynamic_role: "節奏與和聲蓄力", arrangement_shift: "Sub Bass enters, rising tension", transition_sfx: "riser" },
            { id: "sec_04", order: 4, label: "Chorus", start_mmss: "01:18", end_mmss: "01:55", start_sec: 78, end_sec: 115, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "核心 Hook 爆發", arrangement_shift: "Pluck Arp + full rhythm lift", transition_sfx: "impact" },
            { id: "sec_05", order: 5, label: "Bridge", start_mmss: "01:55", end_mmss: "02:25", start_sec: 115, end_sec: 145, energy_level: 6, vocal_presence: "lead_only", dynamic_role: "中段對比轉折", arrangement_shift: "Stripped texture contrast", transition_sfx: "drop" },
            { id: "sec_06", order: 6, label: "Final Chorus", start_mmss: "02:25", end_mmss: "03:12", start_sec: 145, end_sec: 192, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "最終高潮重複 Hook", arrangement_shift: "Peak layers + harmonies", transition_sfx: "crash" },
            { id: "sec_07", order: 7, label: "Outro", start_mmss: "03:12", end_mmss: "03:30", start_sec: 192, end_sec: 210, energy_level: 3, vocal_presence: "adlib_humming", dynamic_role: "收斂淡出", arrangement_shift: "Synth Lead fade out", transition_sfx: "none" }
          ],
          emotion_arc: { overall_mood_en: "k-pop electro-pop, expressive, dynamic", overall_mood_zh: "K-Pop Electro-Pop 情緒弧線：鋪陳→蓄力→高潮→釋放", valence_overall: 0.4, arousal_overall: 7, climax_mmss: "02:45", emotional_turning_point_zh: "01:18 首次副歌進場，02:45 最終副歌達最高張力。", curve_points: [{ mmss: "00:00", section_label: "Intro", emotion_tag_zh: "起手", valence: 0, intensity: 3, tension_phase: "setup" }, { mmss: "01:18", section_label: "Chorus", emotion_tag_zh: "副歌", valence: 1.2, intensity: 9, tension_phase: "release" }, { mmss: "02:45", section_label: "Final Chorus", emotion_tag_zh: "高潮", valence: 1.6, intensity: 9, tension_phase: "peak" }] },
          instrumentation: { core_instruments: [{ name_en: "Synth Lead", name_zh: "Synth Lead", role: "harmony_chords", playing_style: "signature groove", active_sections: ["Intro", "Verse", "Outro"], timbre_note: "clean studio" }, { name_en: "Sub Bass", name_zh: "Sub Bass", role: "counter_melody", playing_style: "supportive line", active_sections: ["Pre-Chorus", "Chorus"], timbre_note: "warm mid" }, { name_en: "Pluck Arp", name_zh: "Pluck Arp", role: "pad_texture", playing_style: "wide lift", active_sections: ["Chorus", "Final Chorus"], timbre_note: "spacious" }, { name_en: "Punchy Dance Kit", name_zh: "Punchy Dance Kit", role: "rhythm_groove", playing_style: "steady pulse", active_sections: ["Verse", "Chorus"], timbre_note: "tight" }], percussion_groove: "124 BPM Punchy Dance Kit", bass_behavior: "Sub Bass anchored groove", vocal_production_profile: "energetic group vocal", mix_and_space_impression: "Balanced stereo mix", non_speech_sfx: ["節拍切換與合成器鉤子"], harmonic_progression_feel: "C minor expressive loop", micro_groove_pattern: "16th pocket", melodic_contour: "Hook lift on chorus", mix_depth_layering: "FG vocal, MG Synth Lead/Sub Bass, BG Pluck Arp", vocal_register_shift: "Verse mid -> Chorus lift" },
          lyric_blueprint: { primary_language: "ko (韓語)", secondary_languages: [], code_switching_note_zh: "依曲風調整語系", theme_summary_zh: "鏡面舞台（轉身那一秒全場屏息）", hook_concept_zh: "轉身那一秒全場屏息", rhyme_pattern_overall: "AABB / Hook repeat", sections_skeleton: [{ section_id: "sec_02", section_label: "Verse", rhyme_scheme: "AABB", syllable_density: "moderate", delivery_feel: "自然氣口", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-a", phrasing_note: "4+4", imagery_function_zh: "場景起筆" }] }, { section_id: "sec_04", section_label: "Chorus", rhyme_scheme: "AABA", syllable_density: "moderate", delivery_feel: "延音記憶點", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-o", phrasing_note: "Hook", imagery_function_zh: "轉身那一秒全場屏息" }] }] },
          suno_export: {
            title_for_suno: "Mirror Stage",
            title_zh: "鏡面舞台",
            style_short: "K-Pop Electro-Pop, 124 BPM, C minor, energetic group vocal, Synth Lead, Pluck Arp",
            style_long: "K-Pop Electro-Pop at 124 BPM in 4/4, C minor. Features energetic group vocal, Synth Lead, Sub Bass, Pluck Arp, and Punchy Dance Kit with dynamic build into chorus and clean fade out.",
            exclude_styles: "slow ballad piano, acoustic folk, opera vocals, ambient drone",
            metatag_template: "[Intro | Synth Lead, 節拍切換與合成器鉤子]\n\n[Verse 1 | energetic group vocal, Synth Lead]\n轉身那一秒全場屏息（主歌 1 示範句）\n\n[Pre-Chorus | rising tension]\n（導歌蓄力句）\n\n[Chorus | Pluck Arp, wide harmonies]\n轉身那一秒全場屏息\n\n[Bridge | drums drop out]\n（橋段轉折句）\n\n[Final Chorus | peak lift]\n轉身那一秒全場屏息\n\n[Outro | fade out]\n[End]",
            extend_part_1_cue: "0:00–1:55（Intro → Chorus 1）",
            extend_part_2_cue: "自 1:55 Extend 接續 Bridge → Final Chorus → Outro [End]"
          },
          deevid_export: {
            pure_style_tags: ["K-Pop Electro-Pop", "energetic group vocal", "Synth Lead", "Pluck Arp"],
            genre_mood_tags: "K-Pop Electro-Pop, Dynamic",
            instrument_vocal_tags: "energetic group vocal, Synth Lead, Sub Bass, Pluck Arp, Punchy Dance Kit",
            bpm_key_tag: "124 BPM, 4/4, C minor",
            structure_cue_blocks: [{ section_tag: "[Intro]", copy_cue: "Synth Lead opening" }, { section_tag: "[Chorus]", copy_cue: "Pluck Arp peak" }],
            negative_tags: "slow ballad piano, acoustic folk, opera vocals, ambient drone",
            combined_prompt_en: "K-Pop Electro-Pop, 124 BPM, C minor, energetic group vocal, Synth Lead, Pluck Arp"
          },
          compliance_and_confidence: { artist_names_excluded: true, copyright_safe_skeleton_only: true, estimated_fields_note_zh: "10 首內建範例之一", audio_analysis_limitations_zh: "示範資料非實際音檔分析", billing_privacy_warning_zh: "本機示範", quota_budget_note_zh: "0 Token" }
        },
        {
          demo_meta: { id: "indie_folk", index: 4, style_tag: "Indie Folk Acoustic" },
          api_tier_context: { user_api_tier: "paid_key", tier_label_zh: "有 Gemini API 付費 Key", execution_mode: "full_multistage_api", selected_model_id: "gemini-4-hydrogen", audio_scope_strategy: "full_track", data_training_policy: "paid_excluded_from_product_improvement", paid_features_unlocked: true, tier_recommendation_zh: "內建 10 首 Suno 常用曲風範例之一（Indie Folk Acoustic）；切換範例不會覆蓋你已輸入的現成歌詞。" },
          track_overview: { duration_mmss: "03:30", duration_sec: 210, estimated_bpm: 84, time_signature: "4/4", estimated_key: "D major", genre_primary: "Indie Folk Acoustic", genre_blend: ["Indie Folk Acoustic", "Modern Production"], era_vibe: "contemporary indie folk acoustic production", vocal_gender_and_style: "intimate duet harmony with dynamic verse-to-chorus lift", overall_arrangement_summary_zh: "Indie Folk Acoustic 示範音樂架構（84 BPM, D major）：以 Steel-String Guitar 與 Violin 建立辨識度，副歌加入 Warm Organ Pad 推升張力，尾奏收斂留白。" },
          sections: [
            { id: "sec_01", order: 1, label: "Intro", start_mmss: "00:00", end_mmss: "00:20", start_sec: 0, end_sec: 20, energy_level: 3, vocal_presence: "instrumental", dynamic_role: "木吉他雙聲和聲與呼吸感", arrangement_shift: "Steel-String Guitar opening motif", transition_sfx: "soft swell" },
            { id: "sec_02", order: 2, label: "Verse", start_mmss: "00:20", end_mmss: "00:55", start_sec: 20, end_sec: 55, energy_level: 5, vocal_presence: "lead_only", dynamic_role: "主歌敘事鋪陳", arrangement_shift: "Steel-String Guitar + Brushed Snare", transition_sfx: "none" },
            { id: "sec_03", order: 3, label: "Pre-Chorus", start_mmss: "00:55", end_mmss: "01:18", start_sec: 55, end_sec: 78, energy_level: 7, vocal_presence: "lead_only", dynamic_role: "節奏與和聲蓄力", arrangement_shift: "Violin enters, rising tension", transition_sfx: "riser" },
            { id: "sec_04", order: 4, label: "Chorus", start_mmss: "01:18", end_mmss: "01:55", start_sec: 78, end_sec: 115, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "核心 Hook 爆發", arrangement_shift: "Warm Organ Pad + full rhythm lift", transition_sfx: "impact" },
            { id: "sec_05", order: 5, label: "Bridge", start_mmss: "01:55", end_mmss: "02:25", start_sec: 115, end_sec: 145, energy_level: 6, vocal_presence: "lead_only", dynamic_role: "中段對比轉折", arrangement_shift: "Stripped texture contrast", transition_sfx: "drop" },
            { id: "sec_06", order: 6, label: "Final Chorus", start_mmss: "02:25", end_mmss: "03:12", start_sec: 145, end_sec: 192, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "最終高潮重複 Hook", arrangement_shift: "Peak layers + harmonies", transition_sfx: "crash" },
            { id: "sec_07", order: 7, label: "Outro", start_mmss: "03:12", end_mmss: "03:30", start_sec: 192, end_sec: 210, energy_level: 3, vocal_presence: "adlib_humming", dynamic_role: "收斂淡出", arrangement_shift: "Steel-String Guitar fade out", transition_sfx: "none" }
          ],
          emotion_arc: { overall_mood_en: "indie folk acoustic, expressive, dynamic", overall_mood_zh: "Indie Folk Acoustic 情緒弧線：鋪陳→蓄力→高潮→釋放", valence_overall: 0.4, arousal_overall: 7, climax_mmss: "02:45", emotional_turning_point_zh: "01:18 首次副歌進場，02:45 最終副歌達最高張力。", curve_points: [{ mmss: "00:00", section_label: "Intro", emotion_tag_zh: "起手", valence: 0, intensity: 3, tension_phase: "setup" }, { mmss: "01:18", section_label: "Chorus", emotion_tag_zh: "副歌", valence: 1.2, intensity: 9, tension_phase: "release" }, { mmss: "02:45", section_label: "Final Chorus", emotion_tag_zh: "高潮", valence: 1.6, intensity: 9, tension_phase: "peak" }] },
          instrumentation: { core_instruments: [{ name_en: "Steel-String Guitar", name_zh: "Steel-String Guitar", role: "harmony_chords", playing_style: "signature groove", active_sections: ["Intro", "Verse", "Outro"], timbre_note: "clean studio" }, { name_en: "Violin", name_zh: "Violin", role: "counter_melody", playing_style: "supportive line", active_sections: ["Pre-Chorus", "Chorus"], timbre_note: "warm mid" }, { name_en: "Warm Organ Pad", name_zh: "Warm Organ Pad", role: "pad_texture", playing_style: "wide lift", active_sections: ["Chorus", "Final Chorus"], timbre_note: "spacious" }, { name_en: "Brushed Snare", name_zh: "Brushed Snare", role: "rhythm_groove", playing_style: "steady pulse", active_sections: ["Verse", "Chorus"], timbre_note: "tight" }], percussion_groove: "84 BPM Brushed Snare", bass_behavior: "Violin anchored groove", vocal_production_profile: "intimate duet harmony", mix_and_space_impression: "Balanced stereo mix", non_speech_sfx: ["木吉他雙聲和聲與呼吸感"], harmonic_progression_feel: "D major expressive loop", micro_groove_pattern: "16th pocket", melodic_contour: "Hook lift on chorus", mix_depth_layering: "FG vocal, MG Steel-String Guitar/Violin, BG Warm Organ Pad", vocal_register_shift: "Verse mid -> Chorus lift" },
          lyric_blueprint: { primary_language: "en (英語)", secondary_languages: [], code_switching_note_zh: "依曲風調整語系", theme_summary_zh: "山徑晨霧（Keep the embers warm till dawn）", hook_concept_zh: "Keep the embers warm till dawn", rhyme_pattern_overall: "AABB / Hook repeat", sections_skeleton: [{ section_id: "sec_02", section_label: "Verse", rhyme_scheme: "AABB", syllable_density: "moderate", delivery_feel: "自然氣口", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-a", phrasing_note: "4+4", imagery_function_zh: "場景起筆" }] }, { section_id: "sec_04", section_label: "Chorus", rhyme_scheme: "AABA", syllable_density: "moderate", delivery_feel: "延音記憶點", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-o", phrasing_note: "Hook", imagery_function_zh: "Keep the embers warm till dawn" }] }] },
          suno_export: {
            title_for_suno: "Ridge Morning Mist",
            title_zh: "山徑晨霧",
            style_short: "Indie Folk Acoustic, 84 BPM, D major, intimate duet harmony, Steel-String Guitar, Warm Organ Pad",
            style_long: "Indie Folk Acoustic at 84 BPM in 4/4, D major. Features intimate duet harmony, Steel-String Guitar, Violin, Warm Organ Pad, and Brushed Snare with dynamic build into chorus and clean fade out.",
            exclude_styles: "808 trap bass, heavy distortion, laser synth, auto-tune",
            metatag_template: "[Intro | Steel-String Guitar, 木吉他雙聲和聲與呼吸感]\n\n[Verse 1 | intimate duet harmony, Steel-String Guitar]\nKeep the embers warm till dawn（主歌 1 示範句）\n\n[Pre-Chorus | rising tension]\n（導歌蓄力句）\n\n[Chorus | Warm Organ Pad, wide harmonies]\nKeep the embers warm till dawn\n\n[Bridge | drums drop out]\n（橋段轉折句）\n\n[Final Chorus | peak lift]\nKeep the embers warm till dawn\n\n[Outro | fade out]\n[End]",
            extend_part_1_cue: "0:00–1:55（Intro → Chorus 1）",
            extend_part_2_cue: "自 1:55 Extend 接續 Bridge → Final Chorus → Outro [End]"
          },
          deevid_export: {
            pure_style_tags: ["Indie Folk Acoustic", "intimate duet harmony", "Steel-String Guitar", "Warm Organ Pad"],
            genre_mood_tags: "Indie Folk Acoustic, Dynamic",
            instrument_vocal_tags: "intimate duet harmony, Steel-String Guitar, Violin, Warm Organ Pad, Brushed Snare",
            bpm_key_tag: "84 BPM, 4/4, D major",
            structure_cue_blocks: [{ section_tag: "[Intro]", copy_cue: "Steel-String Guitar opening" }, { section_tag: "[Chorus]", copy_cue: "Warm Organ Pad peak" }],
            negative_tags: "808 trap bass, heavy distortion, laser synth, auto-tune",
            combined_prompt_en: "Indie Folk Acoustic, 84 BPM, D major, intimate duet harmony, Steel-String Guitar, Warm Organ Pad"
          },
          compliance_and_confidence: { artist_names_excluded: true, copyright_safe_skeleton_only: true, estimated_fields_note_zh: "10 首內建範例之一", audio_analysis_limitations_zh: "示範資料非實際音檔分析", billing_privacy_warning_zh: "本機示範", quota_budget_note_zh: "0 Token" }
        },
        {
          demo_meta: { id: "alt_rock", index: 5, style_tag: "Alternative Rock" },
          api_tier_context: { user_api_tier: "paid_key", tier_label_zh: "有 Gemini API 付費 Key", execution_mode: "full_multistage_api", selected_model_id: "gemini-4-hydrogen", audio_scope_strategy: "full_track", data_training_policy: "paid_excluded_from_product_improvement", paid_features_unlocked: true, tier_recommendation_zh: "內建 10 首 Suno 常用曲風範例之一（Alternative Rock）；切換範例不會覆蓋你已輸入的現成歌詞。" },
          track_overview: { duration_mmss: "03:30", duration_sec: 210, estimated_bpm: 132, time_signature: "4/4", estimated_key: "E minor", genre_primary: "Alternative Rock", genre_blend: ["Alternative Rock", "Modern Production"], era_vibe: "contemporary alternative rock production", vocal_gender_and_style: "gritty expressive tenor with dynamic verse-to-chorus lift", overall_arrangement_summary_zh: "Alternative Rock 示範音樂架構（132 BPM, E minor）：以 Overdriven Electric Guitar 與 Heavy Bass 建立辨識度，副歌加入 Feedback Pad 推升張力，尾奏收斂留白。" },
          sections: [
            { id: "sec_01", order: 1, label: "Intro", start_mmss: "00:00", end_mmss: "00:20", start_sec: 0, end_sec: 20, energy_level: 3, vocal_presence: "instrumental", dynamic_role: "破音吉他牆與副歌炸裂", arrangement_shift: "Overdriven Electric Guitar opening motif", transition_sfx: "soft swell" },
            { id: "sec_02", order: 2, label: "Verse", start_mmss: "00:20", end_mmss: "00:55", start_sec: 20, end_sec: 55, energy_level: 5, vocal_presence: "lead_only", dynamic_role: "主歌敘事鋪陳", arrangement_shift: "Overdriven Electric Guitar + Driving Rock Kit", transition_sfx: "none" },
            { id: "sec_03", order: 3, label: "Pre-Chorus", start_mmss: "00:55", end_mmss: "01:18", start_sec: 55, end_sec: 78, energy_level: 7, vocal_presence: "lead_only", dynamic_role: "節奏與和聲蓄力", arrangement_shift: "Heavy Bass enters, rising tension", transition_sfx: "riser" },
            { id: "sec_04", order: 4, label: "Chorus", start_mmss: "01:18", end_mmss: "01:55", start_sec: 78, end_sec: 115, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "核心 Hook 爆發", arrangement_shift: "Feedback Pad + full rhythm lift", transition_sfx: "impact" },
            { id: "sec_05", order: 5, label: "Bridge", start_mmss: "01:55", end_mmss: "02:25", start_sec: 115, end_sec: 145, energy_level: 6, vocal_presence: "lead_only", dynamic_role: "中段對比轉折", arrangement_shift: "Stripped texture contrast", transition_sfx: "drop" },
            { id: "sec_06", order: 6, label: "Final Chorus", start_mmss: "02:25", end_mmss: "03:12", start_sec: 145, end_sec: 192, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "最終高潮重複 Hook", arrangement_shift: "Peak layers + harmonies", transition_sfx: "crash" },
            { id: "sec_07", order: 7, label: "Outro", start_mmss: "03:12", end_mmss: "03:30", start_sec: 192, end_sec: 210, energy_level: 3, vocal_presence: "adlib_humming", dynamic_role: "收斂淡出", arrangement_shift: "Overdriven Electric Guitar fade out", transition_sfx: "none" }
          ],
          emotion_arc: { overall_mood_en: "alternative rock, expressive, dynamic", overall_mood_zh: "Alternative Rock 情緒弧線：鋪陳→蓄力→高潮→釋放", valence_overall: 0.4, arousal_overall: 7, climax_mmss: "02:45", emotional_turning_point_zh: "01:18 首次副歌進場，02:45 最終副歌達最高張力。", curve_points: [{ mmss: "00:00", section_label: "Intro", emotion_tag_zh: "起手", valence: 0, intensity: 3, tension_phase: "setup" }, { mmss: "01:18", section_label: "Chorus", emotion_tag_zh: "副歌", valence: 1.2, intensity: 9, tension_phase: "release" }, { mmss: "02:45", section_label: "Final Chorus", emotion_tag_zh: "高潮", valence: 1.6, intensity: 9, tension_phase: "peak" }] },
          instrumentation: { core_instruments: [{ name_en: "Overdriven Electric Guitar", name_zh: "Overdriven Electric Guitar", role: "harmony_chords", playing_style: "signature groove", active_sections: ["Intro", "Verse", "Outro"], timbre_note: "clean studio" }, { name_en: "Heavy Bass", name_zh: "Heavy Bass", role: "counter_melody", playing_style: "supportive line", active_sections: ["Pre-Chorus", "Chorus"], timbre_note: "warm mid" }, { name_en: "Feedback Pad", name_zh: "Feedback Pad", role: "pad_texture", playing_style: "wide lift", active_sections: ["Chorus", "Final Chorus"], timbre_note: "spacious" }, { name_en: "Driving Rock Kit", name_zh: "Driving Rock Kit", role: "rhythm_groove", playing_style: "steady pulse", active_sections: ["Verse", "Chorus"], timbre_note: "tight" }], percussion_groove: "132 BPM Driving Rock Kit", bass_behavior: "Heavy Bass anchored groove", vocal_production_profile: "gritty expressive tenor", mix_and_space_impression: "Balanced stereo mix", non_speech_sfx: ["破音吉他牆與副歌炸裂"], harmonic_progression_feel: "E minor expressive loop", micro_groove_pattern: "16th pocket", melodic_contour: "Hook lift on chorus", mix_depth_layering: "FG vocal, MG Overdriven Electric Guitar/Heavy Bass, BG Feedback Pad", vocal_register_shift: "Verse mid -> Chorus lift" },
          lyric_blueprint: { primary_language: "zh-TW (華語搖滾)", secondary_languages: [], code_switching_note_zh: "依曲風調整語系", theme_summary_zh: "鏽蝕天台（就算跌倒也要把聲音撐開）", hook_concept_zh: "就算跌倒也要把聲音撐開", rhyme_pattern_overall: "AABB / Hook repeat", sections_skeleton: [{ section_id: "sec_02", section_label: "Verse", rhyme_scheme: "AABB", syllable_density: "moderate", delivery_feel: "自然氣口", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-a", phrasing_note: "4+4", imagery_function_zh: "場景起筆" }] }, { section_id: "sec_04", section_label: "Chorus", rhyme_scheme: "AABA", syllable_density: "moderate", delivery_feel: "延音記憶點", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-o", phrasing_note: "Hook", imagery_function_zh: "就算跌倒也要把聲音撐開" }] }] },
          suno_export: {
            title_for_suno: "Rusted Rooftop",
            title_zh: "鏽蝕天台",
            style_short: "Alternative Rock, 132 BPM, E minor, gritty expressive tenor, Overdriven Electric Guitar, Feedback Pad",
            style_long: "Alternative Rock at 132 BPM in 4/4, E minor. Features gritty expressive tenor, Overdriven Electric Guitar, Heavy Bass, Feedback Pad, and Driving Rock Kit with dynamic build into chorus and clean fade out.",
            exclude_styles: "lullaby harp, tropical house, trap hi-hats, whisper ASMR",
            metatag_template: "[Intro | Overdriven Electric Guitar, 破音吉他牆與副歌炸裂]\n\n[Verse 1 | gritty expressive tenor, Overdriven Electric Guitar]\n就算跌倒也要把聲音撐開（主歌 1 示範句）\n\n[Pre-Chorus | rising tension]\n（導歌蓄力句）\n\n[Chorus | Feedback Pad, wide harmonies]\n就算跌倒也要把聲音撐開\n\n[Bridge | drums drop out]\n（橋段轉折句）\n\n[Final Chorus | peak lift]\n就算跌倒也要把聲音撐開\n\n[Outro | fade out]\n[End]",
            extend_part_1_cue: "0:00–1:55（Intro → Chorus 1）",
            extend_part_2_cue: "自 1:55 Extend 接續 Bridge → Final Chorus → Outro [End]"
          },
          deevid_export: {
            pure_style_tags: ["Alternative Rock", "gritty expressive tenor", "Overdriven Electric Guitar", "Feedback Pad"],
            genre_mood_tags: "Alternative Rock, Dynamic",
            instrument_vocal_tags: "gritty expressive tenor, Overdriven Electric Guitar, Heavy Bass, Feedback Pad, Driving Rock Kit",
            bpm_key_tag: "132 BPM, 4/4, E minor",
            structure_cue_blocks: [{ section_tag: "[Intro]", copy_cue: "Overdriven Electric Guitar opening" }, { section_tag: "[Chorus]", copy_cue: "Feedback Pad peak" }],
            negative_tags: "lullaby harp, tropical house, trap hi-hats, whisper ASMR",
            combined_prompt_en: "Alternative Rock, 132 BPM, E minor, gritty expressive tenor, Overdriven Electric Guitar, Feedback Pad"
          },
          compliance_and_confidence: { artist_names_excluded: true, copyright_safe_skeleton_only: true, estimated_fields_note_zh: "10 首內建範例之一", audio_analysis_limitations_zh: "示範資料非實際音檔分析", billing_privacy_warning_zh: "本機示範", quota_budget_note_zh: "0 Token" }
        },
        {
          demo_meta: { id: "neosoul_rnb", index: 6, style_tag: "Lo-Fi R&B / Neo-Soul" },
          api_tier_context: { user_api_tier: "paid_key", tier_label_zh: "有 Gemini API 付費 Key", execution_mode: "full_multistage_api", selected_model_id: "gemini-4-hydrogen", audio_scope_strategy: "full_track", data_training_policy: "paid_excluded_from_product_improvement", paid_features_unlocked: true, tier_recommendation_zh: "內建 10 首 Suno 常用曲風範例之一（Lo-Fi R&B / Neo-Soul）；切換範例不會覆蓋你已輸入的現成歌詞。" },
          track_overview: { duration_mmss: "03:30", duration_sec: 210, estimated_bpm: 78, time_signature: "4/4", estimated_key: "Eb major", genre_primary: "Lo-Fi R&B / Neo-Soul", genre_blend: ["Lo-Fi R&B / Neo-Soul", "Modern Production"], era_vibe: "contemporary lo-fi r&b / neo-soul production", vocal_gender_and_style: "velvet breathy alto with dynamic verse-to-chorus lift", overall_arrangement_summary_zh: "Lo-Fi R&B / Neo-Soul 示範音樂架構（78 BPM, Eb major）：以 Electric Piano 與 Warm Bass 建立辨識度，副歌加入 Vinyl Pad 推升張力，尾奏收斂留白。" },
          sections: [
            { id: "sec_01", order: 1, label: "Intro", start_mmss: "00:00", end_mmss: "00:20", start_sec: 0, end_sec: 20, energy_level: 3, vocal_presence: "instrumental", dynamic_role: "電鋼琴和弦與氣聲轉音", arrangement_shift: "Electric Piano opening motif", transition_sfx: "soft swell" },
            { id: "sec_02", order: 2, label: "Verse", start_mmss: "00:20", end_mmss: "00:55", start_sec: 20, end_sec: 55, energy_level: 5, vocal_presence: "lead_only", dynamic_role: "主歌敘事鋪陳", arrangement_shift: "Electric Piano + Pocket Drum Loop", transition_sfx: "none" },
            { id: "sec_03", order: 3, label: "Pre-Chorus", start_mmss: "00:55", end_mmss: "01:18", start_sec: 55, end_sec: 78, energy_level: 7, vocal_presence: "lead_only", dynamic_role: "節奏與和聲蓄力", arrangement_shift: "Warm Bass enters, rising tension", transition_sfx: "riser" },
            { id: "sec_04", order: 4, label: "Chorus", start_mmss: "01:18", end_mmss: "01:55", start_sec: 78, end_sec: 115, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "核心 Hook 爆發", arrangement_shift: "Vinyl Pad + full rhythm lift", transition_sfx: "impact" },
            { id: "sec_05", order: 5, label: "Bridge", start_mmss: "01:55", end_mmss: "02:25", start_sec: 115, end_sec: 145, energy_level: 6, vocal_presence: "lead_only", dynamic_role: "中段對比轉折", arrangement_shift: "Stripped texture contrast", transition_sfx: "drop" },
            { id: "sec_06", order: 6, label: "Final Chorus", start_mmss: "02:25", end_mmss: "03:12", start_sec: 145, end_sec: 192, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "最終高潮重複 Hook", arrangement_shift: "Peak layers + harmonies", transition_sfx: "crash" },
            { id: "sec_07", order: 7, label: "Outro", start_mmss: "03:12", end_mmss: "03:30", start_sec: 192, end_sec: 210, energy_level: 3, vocal_presence: "adlib_humming", dynamic_role: "收斂淡出", arrangement_shift: "Electric Piano fade out", transition_sfx: "none" }
          ],
          emotion_arc: { overall_mood_en: "lo-fi r&b / neo-soul, expressive, dynamic", overall_mood_zh: "Lo-Fi R&B / Neo-Soul 情緒弧線：鋪陳→蓄力→高潮→釋放", valence_overall: 0.4, arousal_overall: 7, climax_mmss: "02:45", emotional_turning_point_zh: "01:18 首次副歌進場，02:45 最終副歌達最高張力。", curve_points: [{ mmss: "00:00", section_label: "Intro", emotion_tag_zh: "起手", valence: 0, intensity: 3, tension_phase: "setup" }, { mmss: "01:18", section_label: "Chorus", emotion_tag_zh: "副歌", valence: 1.2, intensity: 9, tension_phase: "release" }, { mmss: "02:45", section_label: "Final Chorus", emotion_tag_zh: "高潮", valence: 1.6, intensity: 9, tension_phase: "peak" }] },
          instrumentation: { core_instruments: [{ name_en: "Electric Piano", name_zh: "Electric Piano", role: "harmony_chords", playing_style: "signature groove", active_sections: ["Intro", "Verse", "Outro"], timbre_note: "clean studio" }, { name_en: "Warm Bass", name_zh: "Warm Bass", role: "counter_melody", playing_style: "supportive line", active_sections: ["Pre-Chorus", "Chorus"], timbre_note: "warm mid" }, { name_en: "Vinyl Pad", name_zh: "Vinyl Pad", role: "pad_texture", playing_style: "wide lift", active_sections: ["Chorus", "Final Chorus"], timbre_note: "spacious" }, { name_en: "Pocket Drum Loop", name_zh: "Pocket Drum Loop", role: "rhythm_groove", playing_style: "steady pulse", active_sections: ["Verse", "Chorus"], timbre_note: "tight" }], percussion_groove: "78 BPM Pocket Drum Loop", bass_behavior: "Warm Bass anchored groove", vocal_production_profile: "velvet breathy alto", mix_and_space_impression: "Balanced stereo mix", non_speech_sfx: ["電鋼琴和弦與氣聲轉音"], harmonic_progression_feel: "Eb major expressive loop", micro_groove_pattern: "16th pocket", melodic_contour: "Hook lift on chorus", mix_depth_layering: "FG vocal, MG Electric Piano/Warm Bass, BG Vinyl Pad", vocal_register_shift: "Verse mid -> Chorus lift" },
          lyric_blueprint: { primary_language: "en (英語)", secondary_languages: [], code_switching_note_zh: "依曲風調整語系", theme_summary_zh: "兩點鐘拿鐵（Stay right here past midnight）", hook_concept_zh: "Stay right here past midnight", rhyme_pattern_overall: "AABB / Hook repeat", sections_skeleton: [{ section_id: "sec_02", section_label: "Verse", rhyme_scheme: "AABB", syllable_density: "moderate", delivery_feel: "自然氣口", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-a", phrasing_note: "4+4", imagery_function_zh: "場景起筆" }] }, { section_id: "sec_04", section_label: "Chorus", rhyme_scheme: "AABA", syllable_density: "moderate", delivery_feel: "延音記憶點", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-o", phrasing_note: "Hook", imagery_function_zh: "Stay right here past midnight" }] }] },
          suno_export: {
            title_for_suno: "2AM Latte",
            title_zh: "兩點鐘拿鐵",
            style_short: "Lo-Fi R&B / Neo-Soul, 78 BPM, Eb major, velvet breathy alto, Electric Piano, Vinyl Pad",
            style_long: "Lo-Fi R&B / Neo-Soul at 78 BPM in 4/4, Eb major. Features velvet breathy alto, Electric Piano, Warm Bass, Vinyl Pad, and Pocket Drum Loop with dynamic build into chorus and clean fade out.",
            exclude_styles: "hardstyle kick, distorted guitar, marching brass, screamo",
            metatag_template: "[Intro | Electric Piano, 電鋼琴和弦與氣聲轉音]\n\n[Verse 1 | velvet breathy alto, Electric Piano]\nStay right here past midnight（主歌 1 示範句）\n\n[Pre-Chorus | rising tension]\n（導歌蓄力句）\n\n[Chorus | Vinyl Pad, wide harmonies]\nStay right here past midnight\n\n[Bridge | drums drop out]\n（橋段轉折句）\n\n[Final Chorus | peak lift]\nStay right here past midnight\n\n[Outro | fade out]\n[End]",
            extend_part_1_cue: "0:00–1:55（Intro → Chorus 1）",
            extend_part_2_cue: "自 1:55 Extend 接續 Bridge → Final Chorus → Outro [End]"
          },
          deevid_export: {
            pure_style_tags: ["Lo-Fi R&B / Neo-Soul", "velvet breathy alto", "Electric Piano", "Vinyl Pad"],
            genre_mood_tags: "Lo-Fi R&B / Neo-Soul, Dynamic",
            instrument_vocal_tags: "velvet breathy alto, Electric Piano, Warm Bass, Vinyl Pad, Pocket Drum Loop",
            bpm_key_tag: "78 BPM, 4/4, Eb major",
            structure_cue_blocks: [{ section_tag: "[Intro]", copy_cue: "Electric Piano opening" }, { section_tag: "[Chorus]", copy_cue: "Vinyl Pad peak" }],
            negative_tags: "hardstyle kick, distorted guitar, marching brass, screamo",
            combined_prompt_en: "Lo-Fi R&B / Neo-Soul, 78 BPM, Eb major, velvet breathy alto, Electric Piano, Vinyl Pad"
          },
          compliance_and_confidence: { artist_names_excluded: true, copyright_safe_skeleton_only: true, estimated_fields_note_zh: "10 首內建範例之一", audio_analysis_limitations_zh: "示範資料非實際音檔分析", billing_privacy_warning_zh: "本機示範", quota_budget_note_zh: "0 Token" }
        },
        {
          demo_meta: { id: "hiphop_story", index: 7, style_tag: "Storytelling Hip-Hop" },
          api_tier_context: { user_api_tier: "paid_key", tier_label_zh: "有 Gemini API 付費 Key", execution_mode: "full_multistage_api", selected_model_id: "gemini-4-hydrogen", audio_scope_strategy: "full_track", data_training_policy: "paid_excluded_from_product_improvement", paid_features_unlocked: true, tier_recommendation_zh: "內建 10 首 Suno 常用曲風範例之一（Storytelling Hip-Hop）；切換範例不會覆蓋你已輸入的現成歌詞。" },
          track_overview: { duration_mmss: "03:30", duration_sec: 210, estimated_bpm: 92, time_signature: "4/4", estimated_key: "B minor", genre_primary: "Storytelling Hip-Hop", genre_blend: ["Storytelling Hip-Hop", "Modern Production"], era_vibe: "contemporary storytelling hip-hop production", vocal_gender_and_style: "rhythmic rap vocal with dynamic verse-to-chorus lift", overall_arrangement_summary_zh: "Storytelling Hip-Hop 示範音樂架構（92 BPM, B minor）：以 808 Sub Bass 與 Muted Keys 建立辨識度，副歌加入 Tape Lo-Fi Pad 推升張力，尾奏收斂留白。" },
          sections: [
            { id: "sec_01", order: 1, label: "Intro", start_mmss: "00:00", end_mmss: "00:20", start_sec: 0, end_sec: 20, energy_level: 3, vocal_presence: "instrumental", dynamic_role: "低音大鼓與口語敘事節奏", arrangement_shift: "808 Sub Bass opening motif", transition_sfx: "soft swell" },
            { id: "sec_02", order: 2, label: "Verse", start_mmss: "00:20", end_mmss: "00:55", start_sec: 20, end_sec: 55, energy_level: 5, vocal_presence: "lead_only", dynamic_role: "主歌敘事鋪陳", arrangement_shift: "808 Sub Bass + Boom-Bap Kit", transition_sfx: "none" },
            { id: "sec_03", order: 3, label: "Pre-Chorus", start_mmss: "00:55", end_mmss: "01:18", start_sec: 55, end_sec: 78, energy_level: 7, vocal_presence: "lead_only", dynamic_role: "節奏與和聲蓄力", arrangement_shift: "Muted Keys enters, rising tension", transition_sfx: "riser" },
            { id: "sec_04", order: 4, label: "Chorus", start_mmss: "01:18", end_mmss: "01:55", start_sec: 78, end_sec: 115, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "核心 Hook 爆發", arrangement_shift: "Tape Lo-Fi Pad + full rhythm lift", transition_sfx: "impact" },
            { id: "sec_05", order: 5, label: "Bridge", start_mmss: "01:55", end_mmss: "02:25", start_sec: 115, end_sec: 145, energy_level: 6, vocal_presence: "lead_only", dynamic_role: "中段對比轉折", arrangement_shift: "Stripped texture contrast", transition_sfx: "drop" },
            { id: "sec_06", order: 6, label: "Final Chorus", start_mmss: "02:25", end_mmss: "03:12", start_sec: 145, end_sec: 192, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "最終高潮重複 Hook", arrangement_shift: "Peak layers + harmonies", transition_sfx: "crash" },
            { id: "sec_07", order: 7, label: "Outro", start_mmss: "03:12", end_mmss: "03:30", start_sec: 192, end_sec: 210, energy_level: 3, vocal_presence: "adlib_humming", dynamic_role: "收斂淡出", arrangement_shift: "808 Sub Bass fade out", transition_sfx: "none" }
          ],
          emotion_arc: { overall_mood_en: "storytelling hip-hop, expressive, dynamic", overall_mood_zh: "Storytelling Hip-Hop 情緒弧線：鋪陳→蓄力→高潮→釋放", valence_overall: 0.4, arousal_overall: 7, climax_mmss: "02:45", emotional_turning_point_zh: "01:18 首次副歌進場，02:45 最終副歌達最高張力。", curve_points: [{ mmss: "00:00", section_label: "Intro", emotion_tag_zh: "起手", valence: 0, intensity: 3, tension_phase: "setup" }, { mmss: "01:18", section_label: "Chorus", emotion_tag_zh: "副歌", valence: 1.2, intensity: 9, tension_phase: "release" }, { mmss: "02:45", section_label: "Final Chorus", emotion_tag_zh: "高潮", valence: 1.6, intensity: 9, tension_phase: "peak" }] },
          instrumentation: { core_instruments: [{ name_en: "808 Sub Bass", name_zh: "808 Sub Bass", role: "harmony_chords", playing_style: "signature groove", active_sections: ["Intro", "Verse", "Outro"], timbre_note: "clean studio" }, { name_en: "Muted Keys", name_zh: "Muted Keys", role: "counter_melody", playing_style: "supportive line", active_sections: ["Pre-Chorus", "Chorus"], timbre_note: "warm mid" }, { name_en: "Tape Lo-Fi Pad", name_zh: "Tape Lo-Fi Pad", role: "pad_texture", playing_style: "wide lift", active_sections: ["Chorus", "Final Chorus"], timbre_note: "spacious" }, { name_en: "Boom-Bap Kit", name_zh: "Boom-Bap Kit", role: "rhythm_groove", playing_style: "steady pulse", active_sections: ["Verse", "Chorus"], timbre_note: "tight" }], percussion_groove: "92 BPM Boom-Bap Kit", bass_behavior: "Muted Keys anchored groove", vocal_production_profile: "rhythmic rap vocal", mix_and_space_impression: "Balanced stereo mix", non_speech_sfx: ["低音大鼓與口語敘事節奏"], harmonic_progression_feel: "B minor expressive loop", micro_groove_pattern: "16th pocket", melodic_contour: "Hook lift on chorus", mix_depth_layering: "FG vocal, MG 808 Sub Bass/Muted Keys, BG Tape Lo-Fi Pad", vocal_register_shift: "Verse mid -> Chorus lift" },
          lyric_blueprint: { primary_language: "zh-TW (台語／華語)", secondary_languages: [], code_switching_note_zh: "依曲風調整語系", theme_summary_zh: "夜市收攤後（鐵門拉下才聽見自己的心跳）", hook_concept_zh: "鐵門拉下才聽見自己的心跳", rhyme_pattern_overall: "AABB / Hook repeat", sections_skeleton: [{ section_id: "sec_02", section_label: "Verse", rhyme_scheme: "AABB", syllable_density: "moderate", delivery_feel: "自然氣口", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-a", phrasing_note: "4+4", imagery_function_zh: "場景起筆" }] }, { section_id: "sec_04", section_label: "Chorus", rhyme_scheme: "AABA", syllable_density: "moderate", delivery_feel: "延音記憶點", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-o", phrasing_note: "Hook", imagery_function_zh: "鐵門拉下才聽見自己的心跳" }] }] },
          suno_export: {
            title_for_suno: "After Night Market",
            title_zh: "夜市收攤後",
            style_short: "Storytelling Hip-Hop, 92 BPM, B minor, rhythmic rap vocal, 808 Sub Bass, Tape Lo-Fi Pad",
            style_long: "Storytelling Hip-Hop at 92 BPM in 4/4, B minor. Features rhythmic rap vocal, 808 Sub Bass, Muted Keys, Tape Lo-Fi Pad, and Boom-Bap Kit with dynamic build into chorus and clean fade out.",
            exclude_styles: "operatic soprano, orchestral waltz, acoustic lullaby, EDM drop",
            metatag_template: "[Intro | 808 Sub Bass, 低音大鼓與口語敘事節奏]\n\n[Verse 1 | rhythmic rap vocal, 808 Sub Bass]\n鐵門拉下才聽見自己的心跳（主歌 1 示範句）\n\n[Pre-Chorus | rising tension]\n（導歌蓄力句）\n\n[Chorus | Tape Lo-Fi Pad, wide harmonies]\n鐵門拉下才聽見自己的心跳\n\n[Bridge | drums drop out]\n（橋段轉折句）\n\n[Final Chorus | peak lift]\n鐵門拉下才聽見自己的心跳\n\n[Outro | fade out]\n[End]",
            extend_part_1_cue: "0:00–1:55（Intro → Chorus 1）",
            extend_part_2_cue: "自 1:55 Extend 接續 Bridge → Final Chorus → Outro [End]"
          },
          deevid_export: {
            pure_style_tags: ["Storytelling Hip-Hop", "rhythmic rap vocal", "808 Sub Bass", "Tape Lo-Fi Pad"],
            genre_mood_tags: "Storytelling Hip-Hop, Dynamic",
            instrument_vocal_tags: "rhythmic rap vocal, 808 Sub Bass, Muted Keys, Tape Lo-Fi Pad, Boom-Bap Kit",
            bpm_key_tag: "92 BPM, 4/4, B minor",
            structure_cue_blocks: [{ section_tag: "[Intro]", copy_cue: "808 Sub Bass opening" }, { section_tag: "[Chorus]", copy_cue: "Tape Lo-Fi Pad peak" }],
            negative_tags: "operatic soprano, orchestral waltz, acoustic lullaby, EDM drop",
            combined_prompt_en: "Storytelling Hip-Hop, 92 BPM, B minor, rhythmic rap vocal, 808 Sub Bass, Tape Lo-Fi Pad"
          },
          compliance_and_confidence: { artist_names_excluded: true, copyright_safe_skeleton_only: true, estimated_fields_note_zh: "10 首內建範例之一", audio_analysis_limitations_zh: "示範資料非實際音檔分析", billing_privacy_warning_zh: "本機示範", quota_budget_note_zh: "0 Token" }
        },
        {
          demo_meta: { id: "jpop_anime", index: 8, style_tag: "J-Pop Anime Anthem" },
          api_tier_context: { user_api_tier: "paid_key", tier_label_zh: "有 Gemini API 付費 Key", execution_mode: "full_multistage_api", selected_model_id: "gemini-4-hydrogen", audio_scope_strategy: "full_track", data_training_policy: "paid_excluded_from_product_improvement", paid_features_unlocked: true, tier_recommendation_zh: "內建 10 首 Suno 常用曲風範例之一（J-Pop Anime Anthem）；切換範例不會覆蓋你已輸入的現成歌詞。" },
          track_overview: { duration_mmss: "03:30", duration_sec: 210, estimated_bpm: 164, time_signature: "4/4", estimated_key: "Bb major", genre_primary: "J-Pop Anime Anthem", genre_blend: ["J-Pop Anime Anthem", "Modern Production"], era_vibe: "contemporary j-pop anime anthem production", vocal_gender_and_style: "bright soaring soprano with dynamic verse-to-chorus lift", overall_arrangement_summary_zh: "J-Pop Anime Anthem 示範音樂架構（164 BPM, Bb major）：以 Bright Grand Piano 與 Electric Bass 建立辨識度，副歌加入 Strings Section 推升張力，尾奏收斂留白。" },
          sections: [
            { id: "sec_01", order: 1, label: "Intro", start_mmss: "00:00", end_mmss: "00:20", start_sec: 0, end_sec: 20, energy_level: 3, vocal_presence: "instrumental", dynamic_role: "高速琶音與明亮合唱衝刺", arrangement_shift: "Bright Grand Piano opening motif", transition_sfx: "soft swell" },
            { id: "sec_02", order: 2, label: "Verse", start_mmss: "00:20", end_mmss: "00:55", start_sec: 20, end_sec: 55, energy_level: 5, vocal_presence: "lead_only", dynamic_role: "主歌敘事鋪陳", arrangement_shift: "Bright Grand Piano + Fast Pop Kit", transition_sfx: "none" },
            { id: "sec_03", order: 3, label: "Pre-Chorus", start_mmss: "00:55", end_mmss: "01:18", start_sec: 55, end_sec: 78, energy_level: 7, vocal_presence: "lead_only", dynamic_role: "節奏與和聲蓄力", arrangement_shift: "Electric Bass enters, rising tension", transition_sfx: "riser" },
            { id: "sec_04", order: 4, label: "Chorus", start_mmss: "01:18", end_mmss: "01:55", start_sec: 78, end_sec: 115, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "核心 Hook 爆發", arrangement_shift: "Strings Section + full rhythm lift", transition_sfx: "impact" },
            { id: "sec_05", order: 5, label: "Bridge", start_mmss: "01:55", end_mmss: "02:25", start_sec: 115, end_sec: 145, energy_level: 6, vocal_presence: "lead_only", dynamic_role: "中段對比轉折", arrangement_shift: "Stripped texture contrast", transition_sfx: "drop" },
            { id: "sec_06", order: 6, label: "Final Chorus", start_mmss: "02:25", end_mmss: "03:12", start_sec: 145, end_sec: 192, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "最終高潮重複 Hook", arrangement_shift: "Peak layers + harmonies", transition_sfx: "crash" },
            { id: "sec_07", order: 7, label: "Outro", start_mmss: "03:12", end_mmss: "03:30", start_sec: 192, end_sec: 210, energy_level: 3, vocal_presence: "adlib_humming", dynamic_role: "收斂淡出", arrangement_shift: "Bright Grand Piano fade out", transition_sfx: "none" }
          ],
          emotion_arc: { overall_mood_en: "j-pop anime anthem, expressive, dynamic", overall_mood_zh: "J-Pop Anime Anthem 情緒弧線：鋪陳→蓄力→高潮→釋放", valence_overall: 0.4, arousal_overall: 7, climax_mmss: "02:45", emotional_turning_point_zh: "01:18 首次副歌進場，02:45 最終副歌達最高張力。", curve_points: [{ mmss: "00:00", section_label: "Intro", emotion_tag_zh: "起手", valence: 0, intensity: 3, tension_phase: "setup" }, { mmss: "01:18", section_label: "Chorus", emotion_tag_zh: "副歌", valence: 1.2, intensity: 9, tension_phase: "release" }, { mmss: "02:45", section_label: "Final Chorus", emotion_tag_zh: "高潮", valence: 1.6, intensity: 9, tension_phase: "peak" }] },
          instrumentation: { core_instruments: [{ name_en: "Bright Grand Piano", name_zh: "Bright Grand Piano", role: "harmony_chords", playing_style: "signature groove", active_sections: ["Intro", "Verse", "Outro"], timbre_note: "clean studio" }, { name_en: "Electric Bass", name_zh: "Electric Bass", role: "counter_melody", playing_style: "supportive line", active_sections: ["Pre-Chorus", "Chorus"], timbre_note: "warm mid" }, { name_en: "Strings Section", name_zh: "Strings Section", role: "pad_texture", playing_style: "wide lift", active_sections: ["Chorus", "Final Chorus"], timbre_note: "spacious" }, { name_en: "Fast Pop Kit", name_zh: "Fast Pop Kit", role: "rhythm_groove", playing_style: "steady pulse", active_sections: ["Verse", "Chorus"], timbre_note: "tight" }], percussion_groove: "164 BPM Fast Pop Kit", bass_behavior: "Electric Bass anchored groove", vocal_production_profile: "bright soaring soprano", mix_and_space_impression: "Balanced stereo mix", non_speech_sfx: ["高速琶音與明亮合唱衝刺"], harmonic_progression_feel: "Bb major expressive loop", micro_groove_pattern: "16th pocket", melodic_contour: "Hook lift on chorus", mix_depth_layering: "FG vocal, MG Bright Grand Piano/Electric Bass, BG Strings Section", vocal_register_shift: "Verse mid -> Chorus lift" },
          lyric_blueprint: { primary_language: "ja (日語)", secondary_languages: [], code_switching_note_zh: "依曲風調整語系", theme_summary_zh: "追趕夏天的列車（駆け抜ける光の先へ）", hook_concept_zh: "駆け抜ける光の先へ", rhyme_pattern_overall: "AABB / Hook repeat", sections_skeleton: [{ section_id: "sec_02", section_label: "Verse", rhyme_scheme: "AABB", syllable_density: "moderate", delivery_feel: "自然氣口", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-a", phrasing_note: "4+4", imagery_function_zh: "場景起筆" }] }, { section_id: "sec_04", section_label: "Chorus", rhyme_scheme: "AABA", syllable_density: "moderate", delivery_feel: "延音記憶點", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-o", phrasing_note: "Hook", imagery_function_zh: "駆け抜ける光の先へ" }] }] },
          suno_export: {
            title_for_suno: "Summer Rail Dash",
            title_zh: "追趕夏天的列車",
            style_short: "J-Pop Anime Anthem, 164 BPM, Bb major, bright soaring soprano, Bright Grand Piano, Strings Section",
            style_long: "J-Pop Anime Anthem at 164 BPM in 4/4, Bb major. Features bright soaring soprano, Bright Grand Piano, Electric Bass, Strings Section, and Fast Pop Kit with dynamic build into chorus and clean fade out.",
            exclude_styles: "doom metal, slow ambient drone, mumble rap, muddy bass",
            metatag_template: "[Intro | Bright Grand Piano, 高速琶音與明亮合唱衝刺]\n\n[Verse 1 | bright soaring soprano, Bright Grand Piano]\n駆け抜ける光の先へ（主歌 1 示範句）\n\n[Pre-Chorus | rising tension]\n（導歌蓄力句）\n\n[Chorus | Strings Section, wide harmonies]\n駆け抜ける光の先へ\n\n[Bridge | drums drop out]\n（橋段轉折句）\n\n[Final Chorus | peak lift]\n駆け抜ける光の先へ\n\n[Outro | fade out]\n[End]",
            extend_part_1_cue: "0:00–1:55（Intro → Chorus 1）",
            extend_part_2_cue: "自 1:55 Extend 接續 Bridge → Final Chorus → Outro [End]"
          },
          deevid_export: {
            pure_style_tags: ["J-Pop Anime Anthem", "bright soaring soprano", "Bright Grand Piano", "Strings Section"],
            genre_mood_tags: "J-Pop Anime Anthem, Dynamic",
            instrument_vocal_tags: "bright soaring soprano, Bright Grand Piano, Electric Bass, Strings Section, Fast Pop Kit",
            bpm_key_tag: "164 BPM, 4/4, Bb major",
            structure_cue_blocks: [{ section_tag: "[Intro]", copy_cue: "Bright Grand Piano opening" }, { section_tag: "[Chorus]", copy_cue: "Strings Section peak" }],
            negative_tags: "doom metal, slow ambient drone, mumble rap, muddy bass",
            combined_prompt_en: "J-Pop Anime Anthem, 164 BPM, Bb major, bright soaring soprano, Bright Grand Piano, Strings Section"
          },
          compliance_and_confidence: { artist_names_excluded: true, copyright_safe_skeleton_only: true, estimated_fields_note_zh: "10 首內建範例之一", audio_analysis_limitations_zh: "示範資料非實際音檔分析", billing_privacy_warning_zh: "本機示範", quota_budget_note_zh: "0 Token" }
        },
        {
          demo_meta: { id: "cinematic_pop", index: 9, style_tag: "Cinematic Choral Pop" },
          api_tier_context: { user_api_tier: "paid_key", tier_label_zh: "有 Gemini API 付費 Key", execution_mode: "full_multistage_api", selected_model_id: "gemini-4-hydrogen", audio_scope_strategy: "full_track", data_training_policy: "paid_excluded_from_product_improvement", paid_features_unlocked: true, tier_recommendation_zh: "內建 10 首 Suno 常用曲風範例之一（Cinematic Choral Pop）；切換範例不會覆蓋你已輸入的現成歌詞。" },
          track_overview: { duration_mmss: "03:30", duration_sec: 210, estimated_bpm: 80, time_signature: "4/4", estimated_key: "A minor", genre_primary: "Cinematic Choral Pop", genre_blend: ["Cinematic Choral Pop", "Modern Production"], era_vibe: "contemporary cinematic choral pop production", vocal_gender_and_style: "anthemic mixed choir with dynamic verse-to-chorus lift", overall_arrangement_summary_zh: "Cinematic Choral Pop 示範音樂架構（80 BPM, A minor）：以 Concert Piano 與 Cellos & Basses 建立辨識度，副歌加入 Full Orchestra 推升張力，尾奏收斂留白。" },
          sections: [
            { id: "sec_01", order: 1, label: "Intro", start_mmss: "00:00", end_mmss: "00:20", start_sec: 0, end_sec: 20, energy_level: 3, vocal_presence: "instrumental", dynamic_role: "弦樂與合唱團層層堆疊", arrangement_shift: "Concert Piano opening motif", transition_sfx: "soft swell" },
            { id: "sec_02", order: 2, label: "Verse", start_mmss: "00:20", end_mmss: "00:55", start_sec: 20, end_sec: 55, energy_level: 5, vocal_presence: "lead_only", dynamic_role: "主歌敘事鋪陳", arrangement_shift: "Concert Piano + Timpani & Hits", transition_sfx: "none" },
            { id: "sec_03", order: 3, label: "Pre-Chorus", start_mmss: "00:55", end_mmss: "01:18", start_sec: 55, end_sec: 78, energy_level: 7, vocal_presence: "lead_only", dynamic_role: "節奏與和聲蓄力", arrangement_shift: "Cellos & Basses enters, rising tension", transition_sfx: "riser" },
            { id: "sec_04", order: 4, label: "Chorus", start_mmss: "01:18", end_mmss: "01:55", start_sec: 78, end_sec: 115, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "核心 Hook 爆發", arrangement_shift: "Full Orchestra + full rhythm lift", transition_sfx: "impact" },
            { id: "sec_05", order: 5, label: "Bridge", start_mmss: "01:55", end_mmss: "02:25", start_sec: 115, end_sec: 145, energy_level: 6, vocal_presence: "lead_only", dynamic_role: "中段對比轉折", arrangement_shift: "Stripped texture contrast", transition_sfx: "drop" },
            { id: "sec_06", order: 6, label: "Final Chorus", start_mmss: "02:25", end_mmss: "03:12", start_sec: 145, end_sec: 192, energy_level: 9, vocal_presence: "lead_with_backing", dynamic_role: "最終高潮重複 Hook", arrangement_shift: "Peak layers + harmonies", transition_sfx: "crash" },
            { id: "sec_07", order: 7, label: "Outro", start_mmss: "03:12", end_mmss: "03:30", start_sec: 192, end_sec: 210, energy_level: 3, vocal_presence: "adlib_humming", dynamic_role: "收斂淡出", arrangement_shift: "Concert Piano fade out", transition_sfx: "none" }
          ],
          emotion_arc: { overall_mood_en: "cinematic choral pop, expressive, dynamic", overall_mood_zh: "Cinematic Choral Pop 情緒弧線：鋪陳→蓄力→高潮→釋放", valence_overall: 0.4, arousal_overall: 7, climax_mmss: "02:45", emotional_turning_point_zh: "01:18 首次副歌進場，02:45 最終副歌達最高張力。", curve_points: [{ mmss: "00:00", section_label: "Intro", emotion_tag_zh: "起手", valence: 0, intensity: 3, tension_phase: "setup" }, { mmss: "01:18", section_label: "Chorus", emotion_tag_zh: "副歌", valence: 1.2, intensity: 9, tension_phase: "release" }, { mmss: "02:45", section_label: "Final Chorus", emotion_tag_zh: "高潮", valence: 1.6, intensity: 9, tension_phase: "peak" }] },
          instrumentation: { core_instruments: [{ name_en: "Concert Piano", name_zh: "Concert Piano", role: "harmony_chords", playing_style: "signature groove", active_sections: ["Intro", "Verse", "Outro"], timbre_note: "clean studio" }, { name_en: "Cellos & Basses", name_zh: "Cellos & Basses", role: "counter_melody", playing_style: "supportive line", active_sections: ["Pre-Chorus", "Chorus"], timbre_note: "warm mid" }, { name_en: "Full Orchestra", name_zh: "Full Orchestra", role: "pad_texture", playing_style: "wide lift", active_sections: ["Chorus", "Final Chorus"], timbre_note: "spacious" }, { name_en: "Timpani & Hits", name_zh: "Timpani & Hits", role: "rhythm_groove", playing_style: "steady pulse", active_sections: ["Verse", "Chorus"], timbre_note: "tight" }], percussion_groove: "80 BPM Timpani & Hits", bass_behavior: "Cellos & Basses anchored groove", vocal_production_profile: "anthemic mixed choir", mix_and_space_impression: "Balanced stereo mix", non_speech_sfx: ["弦樂與合唱團層層堆疊"], harmonic_progression_feel: "A minor expressive loop", micro_groove_pattern: "16th pocket", melodic_contour: "Hook lift on chorus", mix_depth_layering: "FG vocal, MG Concert Piano/Cellos & Basses, BG Full Orchestra", vocal_register_shift: "Verse mid -> Chorus lift" },
          lyric_blueprint: { primary_language: "en (英語)", secondary_languages: [], code_switching_note_zh: "依曲風調整語系", theme_summary_zh: "破曉穹頂（Rise from the quiet into gold）", hook_concept_zh: "Rise from the quiet into gold", rhyme_pattern_overall: "AABB / Hook repeat", sections_skeleton: [{ section_id: "sec_02", section_label: "Verse", rhyme_scheme: "AABB", syllable_density: "moderate", delivery_feel: "自然氣口", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-a", phrasing_note: "4+4", imagery_function_zh: "場景起筆" }] }, { section_id: "sec_04", section_label: "Chorus", rhyme_scheme: "AABA", syllable_density: "moderate", delivery_feel: "延音記憶點", lines: [{ line_no: 1, char_or_syllable_count: 8, end_rhyme_vowel_hint: "-o", phrasing_note: "Hook", imagery_function_zh: "Rise from the quiet into gold" }] }] },
          suno_export: {
            title_for_suno: "Dawn Cathedral",
            title_zh: "破曉穹頂",
            style_short: "Cinematic Choral Pop, 80 BPM, A minor, anthemic mixed choir, Concert Piano, Full Orchestra",
            style_long: "Cinematic Choral Pop at 80 BPM in 4/4, A minor. Features anthemic mixed choir, Concert Piano, Cellos & Basses, Full Orchestra, and Timpani & Hits with dynamic build into chorus and clean fade out.",
            exclude_styles: "lo-fi mumble rap, garage punk, chiptune, dry mono",
            metatag_template: "[Intro | Concert Piano, 弦樂與合唱團層層堆疊]\n\n[Verse 1 | anthemic mixed choir, Concert Piano]\nRise from the quiet into gold（主歌 1 示範句）\n\n[Pre-Chorus | rising tension]\n（導歌蓄力句）\n\n[Chorus | Full Orchestra, wide harmonies]\nRise from the quiet into gold\n\n[Bridge | drums drop out]\n（橋段轉折句）\n\n[Final Chorus | peak lift]\nRise from the quiet into gold\n\n[Outro | fade out]\n[End]",
            extend_part_1_cue: "0:00–1:55（Intro → Chorus 1）",
            extend_part_2_cue: "自 1:55 Extend 接續 Bridge → Final Chorus → Outro [End]"
          },
          deevid_export: {
            pure_style_tags: ["Cinematic Choral Pop", "anthemic mixed choir", "Concert Piano", "Full Orchestra"],
            genre_mood_tags: "Cinematic Choral Pop, Dynamic",
            instrument_vocal_tags: "anthemic mixed choir, Concert Piano, Cellos & Basses, Full Orchestra, Timpani & Hits",
            bpm_key_tag: "80 BPM, 4/4, A minor",
            structure_cue_blocks: [{ section_tag: "[Intro]", copy_cue: "Concert Piano opening" }, { section_tag: "[Chorus]", copy_cue: "Full Orchestra peak" }],
            negative_tags: "lo-fi mumble rap, garage punk, chiptune, dry mono",
            combined_prompt_en: "Cinematic Choral Pop, 80 BPM, A minor, anthemic mixed choir, Concert Piano, Full Orchestra"
          },
          compliance_and_confidence: { artist_names_excluded: true, copyright_safe_skeleton_only: true, estimated_fields_note_zh: "10 首內建範例之一", audio_analysis_limitations_zh: "示範資料非實際音檔分析", billing_privacy_warning_zh: "本機示範", quota_budget_note_zh: "0 Token" }
        }
      ];
      const DEMO_RESULT = DEMO_RESULTS[0];
      let lastDemoIndex = -1;
      function pickDemoResult(choice) {
        const total = DEMO_RESULTS.length;
        if (!total) return null;
        let idx = 0;
        if (choice !== "random" && choice !== undefined && choice !== null && choice !== "") {
          idx = Math.max(0, Math.min(total - 1, Number(choice) || 0));
        } else {
          idx = Math.floor(Math.random() * total);
          if (total > 1 && idx === lastDemoIndex) {
            idx = (idx + 1 + Math.floor(Math.random() * (total - 1))) % total;
          }
        }
        lastDemoIndex = idx;
        const raw = DEMO_RESULTS[idx];
        const cloned = typeof structuredClone === "function" ? structuredClone(raw) : JSON.parse(JSON.stringify(raw));
        return { item: cloned, index: idx, total };
      }
export { DEMO_RESULTS, stripSchemaMaxItems, DEMO_RESULT, pickDemoResult };
