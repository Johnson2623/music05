import { stripSchemaMaxItems } from './examples.js';
/* ========================
         1. 核心常數與三層分流設定
      ======================== */
      const STORAGE_KEY = "ai_song_analyzer_state_v1";
      const NOTEBOOK_STORAGE_KEY = "ai_song_analyzer_notebook_v1";
      // 原始檔 ~14.5 MB 經 Base64 (+33%) 約達 ~19.3 MB，保留安全餘裕給 JSON Schema / Prompt
      const INLINE_SAFE_LIMIT_BYTES = Math.floor(14.5 * 1024 * 1024);
      const GEMINI_API_BASE = "https://generativelanguage.googleapis.com";
      const AUDIO_TOKENS_PER_SEC = 32;

      const API_TIER_OPTIONS = {
        no_key: {
          code: "1",
          value: "no_key",
          label: "沒有 Gemini API Key",
          badgeText: "1. 無 Key（離線／匯出）",
          requiresApiKey: false,
          executionMode: "offline_or_manual_prompt",
          defaultModel: "none_offline",
          allowedModels: [],
          maxOutputTokens: 0,
          minCooldownMs: 0,
          suggestSliceOverSec: 0,
          unlocksPaidFeatures: false,
          dataTrainingPolicy: "local_only_no_api_upload",
          alertClass: "neutral",
          privacyAlertZh: "音檔僅在瀏覽器本機讀取（估算時長、能量、調性與段落），不會透過 API 上傳至外部。若需外部 AI 深度分析樂曲，可點步驟 2 的「免 Key 網頁版 AI 分析／離線微調」打包並貼回回覆。",
          buttonLabel: "本機離線分析並看結果"
        },
        free_key: {
          code: "2",
          value: "free_key",
          label: "有 Gemini API 免費 Key",
          badgeText: "2. 免費 Key（節流模式）",
          requiresApiKey: true,
          executionMode: "single_pass_throttled",
          defaultModel: "gemini-4-hydrogen",
          allowedModels: [
            { id: "gemini-4-hydrogen", name: "gemini-4-hydrogen（推薦）", inPrice: 0, outPrice: 0, note: "免費層可用，音訊與 JSON 輸出穩定度佳" },
            { id: "gemini-3.5-flash-lite", name: "gemini-3.5-flash-lite（省額度備援）", inPrice: 0, outPrice: 0, note: "配額較寬鬆，適合快速拆解或備援切換" }
          ],
          maxOutputTokens: 16384,
          thinkingLevel: "LOW",
          thinkingBudget: 512,
          temperature: 0.2,
          minCooldownMs: 12000,
          suggestSliceOverSec: 115,
          unlocksPaidFeatures: false,
          dataTrainingPolicy: "unpaid_may_improve_products",
          alertClass: "warn",
          privacyAlertZh: "隱私警示：免費層（Unpaid Services）提交的音檔與提示內容可能被 Google 用於改善產品，請避免上傳未公開機密 Demo。已啟用「v40 抗截斷＋極限省 Token 引擎」：思考三段控制（LOW→512）、16K 安全天花板（只算實耗）、超精簡壓縮音樂架構、SSE 串流＋迴圈熔斷與 0 Token 截斷救援；超過 2 分鐘歌曲建議開啟「SSM 智慧精華拼貼」。",
          buttonLabel: "以免費 Key 抗截斷省 Token 分析"
        },
        paid_key: {
          code: "3",
          value: "paid_key",
          label: "有 Gemini API 付費 Key",
          badgeText: "3. 付費 Key（Pro 串流強化）",
          requiresApiKey: true,
          executionMode: "full_multistage_api",
          defaultModel: "gemini-4-hydrogen",
          allowedModels: [
            { id: "gemini-4-hydrogen", name: "gemini-4-hydrogen（主力推薦）", inPrice: 1.5, outPrice: 7.5, thinkingBudget: 1024, note: "性價比高；參考單價 $1.50 / $7.50 每百萬 tokens" },
            { id: "gemini-4-carbon", name: "gemini-4-carbon（旗艦深度編曲）", inPrice: 4.0, outPrice: 20.0, thinkingBudget: 2048, note: "複雜編曲與細節推理；參考單價 $4.00 / $20.00" },
            { id: "gemini-4-neon", name: "gemini-4-neon（高階多模態）", inPrice: 3.0, outPrice: 15.0, thinkingBudget: 1536, note: "參考單價 $3.00 / $15.00 每百萬 tokens" },
            { id: "gemini-3.1-pro-preview", name: "gemini-3.1-pro-preview（長上下文對比）", inPrice: 2.0, outPrice: 12.0, thinkingBudget: 1536, note: "200K tokens 內參考單價 $2.00 / $12.00" },
            { id: "gemini-3.8-flash", name: "gemini-3.8-flash", inPrice: 0.75, outPrice: 3.75, thinkingBudget: 768, note: "2026/12/31 前約 $0.75 / $3.75；2027/01/01 起調為 $1.50 / $7.50" },
            { id: "gemini-3.5-flash-lite", name: "gemini-3.5-flash-lite（低價大量）", inPrice: 0.3, outPrice: 2.5, thinkingBudget: 768, note: "參考單價 $0.30 / $2.50 每百萬 tokens" }
          ],
          maxOutputTokens: 32768,
          thinkingLevel: "LOW",
          temperature: 0.25,
          minCooldownMs: 0,
          suggestSliceOverSec: 0,
          unlocksPaidFeatures: true,
          dataTrainingPolicy: "paid_excluded_from_product_improvement",
          alertClass: "ok",
          privacyAlertZh: "付費專案提示：一般 Standard / Batch 付費層內容不會用於改善 Google 產品。已啟用「v40 Pro 抗截斷＋0 增 Token 強化」：優先 thinkingLevel=LOW（防思考暴走）、32K 安全天花板（僅計實耗）、合併重複陣列與管線壓縮音樂架構、Suno 優先輸出、SSE 串流＋重複迴圈熔斷器與 0 Token 截斷救援。",
          buttonLabel: "以付費 Key Pro 抗截斷串流分析"
        }
      };

      /* ========================
         2. 完整新版 Gemini REST responseSchema（OpenAPI 3.0 子集）
      ======================== */
      const RESPONSE_SCHEMA = {
        type: "OBJECT",
        propertyOrdering: [
          "api_tier_context",
          "track_overview",
          "sections",
          "emotion_arc",
          "instrumentation",
          "lyric_blueprint",
          "suno_export",
          "deevid_export",
          "compliance_and_confidence"
        ],
        required: [
          "api_tier_context",
          "track_overview",
          "sections",
          "emotion_arc",
          "instrumentation",
          "lyric_blueprint",
          "suno_export",
          "deevid_export",
          "compliance_and_confidence"
        ],
        properties: {
          api_tier_context: {
            type: "OBJECT",
            description: "本次分析依據的使用者 Gemini API Key 層級與執行策略。",
            required: [
              "user_api_tier",
              "tier_label_zh",
              "execution_mode",
              "selected_model_id",
              "audio_scope_strategy",
              "data_training_policy",
              "paid_features_unlocked",
              "tier_recommendation_zh"
            ],
            properties: {
              user_api_tier: { type: "STRING", enum: ["no_key", "free_key", "paid_key"] },
              tier_label_zh: {
                type: "STRING",
                enum: ["沒有 Gemini API Key", "有 Gemini API 免費 Key", "有 Gemini API 付費 Key"]
              },
              execution_mode: {
                type: "STRING",
                enum: ["offline_or_manual_prompt", "single_pass_throttled", "full_multistage_api"]
              },
              selected_model_id: { type: "STRING" },
              audio_scope_strategy: {
                type: "STRING",
                enum: ["local_metadata_only", "sliced_highlight_segment", "smart_ssm_montage", "full_track"]
              },
              data_training_policy: {
                type: "STRING",
                enum: [
                  "local_only_no_api_upload",
                  "unpaid_may_improve_products",
                  "paid_excluded_from_product_improvement"
                ]
              },
              paid_features_unlocked: { type: "BOOLEAN" },
              tier_recommendation_zh: { type: "STRING" }
            }
          },
          track_overview: {
            type: "OBJECT",
            required: [
              "duration_mmss",
              "duration_sec",
              "estimated_bpm",
              "time_signature",
              "estimated_key",
              "genre_primary",
              "genre_blend",
              "era_vibe",
              "vocal_gender_and_style",
              "overall_arrangement_summary_zh"
            ],
            properties: {
              duration_mmss: { type: "STRING" },
              duration_sec: { type: "INTEGER" },
              estimated_bpm: { type: "INTEGER" },
              time_signature: { type: "STRING" },
              estimated_key: { type: "STRING" },
              genre_primary: { type: "STRING" },
              genre_blend: { type: "ARRAY", items: { type: "STRING" } },
              era_vibe: { type: "STRING" },
              vocal_gender_and_style: { type: "STRING" },
              overall_arrangement_summary_zh: { type: "STRING" }
            }
          },
          sections: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              required: [
                "id",
                "order",
                "label",
                "start_mmss",
                "end_mmss",
                "start_sec",
                "end_sec",
                "energy_level",
                "vocal_presence",
                "dynamic_role",
                "arrangement_shift",
                "transition_sfx"
              ],
              properties: {
                id: { type: "STRING" },
                order: { type: "INTEGER" },
                label: {
                  type: "STRING",
                  enum: [
                    "Intro", "Verse", "Pre-Chorus", "Chorus", "Post-Chorus",
                    "Interlude", "Bridge", "Rap", "Instrumental Solo",
                    "Breakdown", "Final Chorus", "Outro"
                  ]
                },
                start_mmss: { type: "STRING" },
                end_mmss: { type: "STRING" },
                start_sec: { type: "NUMBER" },
                end_sec: { type: "NUMBER" },
                energy_level: { type: "INTEGER" },
                vocal_presence: {
                  type: "STRING",
                  enum: ["instrumental", "spoken", "lead_only", "lead_with_backing", "choir_or_group", "adlib_humming"]
                },
                dynamic_role: { type: "STRING" },
                arrangement_shift: { type: "STRING" },
                transition_sfx: { type: "STRING" }
              }
            }
          },
          emotion_arc: {
            type: "OBJECT",
            required: [
              "overall_mood_en",
              "overall_mood_zh",
              "valence_overall",
              "arousal_overall",
              "climax_mmss",
              "emotional_turning_point_zh",
              "curve_points"
            ],
            properties: {
              overall_mood_en: { type: "STRING" },
              overall_mood_zh: { type: "STRING" },
              valence_overall: { type: "NUMBER" },
              arousal_overall: { type: "INTEGER" },
              climax_mmss: { type: "STRING" },
              emotional_turning_point_zh: { type: "STRING" },
              curve_points: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  required: ["mmss", "section_label", "emotion_tag_zh", "valence", "intensity", "tension_phase"],
                  properties: {
                    mmss: { type: "STRING" },
                    section_label: { type: "STRING" },
                    emotion_tag_zh: { type: "STRING" },
                    valence: { type: "NUMBER" },
                    intensity: { type: "INTEGER" },
                    tension_phase: {
                      type: "STRING",
                      enum: ["setup", "build", "peak", "pullback", "release", "lingering"]
                    }
                  }
                }
              }
            }
          },
          instrumentation: {
            type: "OBJECT",
            required: [
              "core_instruments",
              "percussion_groove",
              "bass_behavior",
              "vocal_production_profile",
              "mix_and_space_impression",
              "non_speech_sfx",
              "harmonic_progression_feel",
              "micro_groove_pattern",
              "melodic_contour",
              "mix_depth_layering",
              "vocal_register_shift"
            ],
            properties: {
              core_instruments: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  required: ["name_en", "name_zh", "role", "playing_style", "active_sections", "timbre_note"],
                  properties: {
                    name_en: { type: "STRING" },
                    name_zh: { type: "STRING" },
                    role: {
                      type: "STRING",
                      enum: [
                        "lead_melody", "harmony_chords", "bass_foundation",
                        "rhythm_groove", "counter_melody", "pad_texture", "percussion_accent"
                      ]
                    },
                    playing_style: { type: "STRING" },
                    active_sections: { type: "ARRAY", items: { type: "STRING" } },
                    timbre_note: { type: "STRING" }
                  }
                }
              },
              percussion_groove: { type: "STRING" },
              bass_behavior: { type: "STRING" },
              vocal_production_profile: { type: "STRING" },
              mix_and_space_impression: { type: "STRING" },
              non_speech_sfx: { type: "ARRAY", items: { type: "STRING" } },
              harmonic_progression_feel: { type: "STRING" },
              micro_groove_pattern: { type: "STRING" },
              melodic_contour: { type: "STRING" },
              mix_depth_layering: { type: "STRING" },
              vocal_register_shift: { type: "STRING" }
            }
          },
          lyric_blueprint: {
            type: "OBJECT",
            required: [
              "primary_language",
              "secondary_languages",
              "code_switching_note_zh",
              "theme_summary_zh",
              "hook_concept_zh",
              "rhyme_pattern_overall",
              "sections_skeleton"
            ],
            properties: {
              primary_language: { type: "STRING" },
              secondary_languages: { type: "ARRAY", items: { type: "STRING" } },
              code_switching_note_zh: { type: "STRING" },
              theme_summary_zh: { type: "STRING" },
              hook_concept_zh: { type: "STRING" },
              rhyme_pattern_overall: { type: "STRING" },
              sections_skeleton: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  required: ["section_id", "section_label", "rhyme_scheme", "syllable_density", "delivery_feel", "lines"],
                  properties: {
                    section_id: { type: "STRING" },
                    section_label: { type: "STRING" },
                    rhyme_scheme: { type: "STRING" },
                    syllable_density: { type: "STRING", enum: ["sparse", "moderate", "dense", "rapid_rap"] },
                    delivery_feel: { type: "STRING" },
                    lines: {
                      type: "ARRAY",
                      items: {
                        type: "OBJECT",
                        required: [
                          "line_no",
                          "char_or_syllable_count",
                          "end_rhyme_vowel_hint",
                          "phrasing_note",
                          "imagery_function_zh"
                        ],
                        properties: {
                          line_no: { type: "INTEGER" },
                          char_or_syllable_count: { type: "INTEGER" },
                          end_rhyme_vowel_hint: { type: "STRING" },
                          phrasing_note: { type: "STRING" },
                          imagery_function_zh: { type: "STRING" }
                        }
                      }
                    }
                  }
                }
              }
            }
          },
          suno_export: {
            type: "OBJECT",
            required: [
              "title_for_suno",
              "title_zh",
              "style_short",
              "style_long",
              "exclude_styles",
              "metatag_template",
              "extend_part_1_cue",
              "extend_part_2_cue"
            ],
            properties: {
              title_for_suno: { type: "STRING" },
              title_zh: { type: "STRING" },
              style_short: { type: "STRING" },
              style_long: { type: "STRING" },
              exclude_styles: { type: "STRING" },
              metatag_template: { type: "STRING" },
              extend_part_1_cue: { type: "STRING" },
              extend_part_2_cue: { type: "STRING" }
            }
          },
          deevid_export: {
            type: "OBJECT",
            required: [
              "pure_style_tags",
              "genre_mood_tags",
              "instrument_vocal_tags",
              "bpm_key_tag",
              "structure_cue_blocks",
              "negative_tags",
              "combined_prompt_en"
            ],
            properties: {
              pure_style_tags: { type: "ARRAY", items: { type: "STRING" } },
              genre_mood_tags: { type: "STRING" },
              instrument_vocal_tags: { type: "STRING" },
              bpm_key_tag: { type: "STRING" },
              structure_cue_blocks: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  required: ["section_tag", "copy_cue"],
                  properties: {
                    section_tag: { type: "STRING" },
                    copy_cue: { type: "STRING" }
                  }
                }
              },
              negative_tags: { type: "STRING" },
              combined_prompt_en: { type: "STRING" }
            }
          },
          compliance_and_confidence: {
            type: "OBJECT",
            required: [
              "artist_names_excluded",
              "copyright_safe_skeleton_only",
              "estimated_fields_note_zh",
              "audio_analysis_limitations_zh",
              "billing_privacy_warning_zh",
              "quota_budget_note_zh"
            ],
            properties: {
              artist_names_excluded: { type: "BOOLEAN" },
              copyright_safe_skeleton_only: { type: "BOOLEAN" },
              estimated_fields_note_zh: { type: "STRING" },
              audio_analysis_limitations_zh: { type: "STRING" },
              billing_privacy_warning_zh: { type: "STRING" },
              quota_budget_note_zh: { type: "STRING" }
            }
          }
        }
      };

      /* ========================
         2B. v40 免費層抗截斷極瘦身 Schema（較 v39 再省 ~35–45% 輸出 Token）
             - propertyOrdering 高價值優先：track_overview → suno_export → instrumentation → sections → emotion_arc → lyric_blueprint
             - 合併重複陣列：emotion_tag_zh / valence / tension_phase 併入 sections[]，徹底移除 emotion_arc.curve_points（前端 0 Token 還原）
             - 歌詞音樂架構壓縮管線格式：lines[] 改為單行字串 "字數|韻母|切分|功能"，且只寫最多 4 種不重複段型（前端 0 Token 還原為 5 鍵物件）
             - 所有陣列鎖定 maxItems 上限，suno_export.style_short 由前端 0 Token 精煉衍生
      ======================== */
      const FREE_TIER_LEAN_SCHEMA = {
        type: "OBJECT",
        propertyOrdering: [
          "track_overview",
          "suno_export",
          "instrumentation",
          "sections",
          "emotion_arc",
          "lyric_blueprint"
        ],
        required: [
          "track_overview",
          "suno_export",
          "instrumentation",
          "sections",
          "emotion_arc",
          "lyric_blueprint"
        ],
        properties: {
          track_overview: {
            type: "OBJECT",
            required: [
              "estimated_bpm",
              "time_signature",
              "estimated_key",
              "genre_primary",
              "genre_blend",
              "era_vibe",
              "vocal_gender_and_style",
              "overall_arrangement_summary_zh"
            ],
            properties: {
              estimated_bpm: { type: "INTEGER" },
              time_signature: { type: "STRING" },
              estimated_key: { type: "STRING" },
              genre_primary: { type: "STRING" },
              genre_blend: { type: "ARRAY", maxItems: 5, items: { type: "STRING" } },
              era_vibe: { type: "STRING", description: "<=12 words" },
              vocal_gender_and_style: { type: "STRING", description: "<=20 words" },
              overall_arrangement_summary_zh: { type: "STRING", description: "<=120字精煉總覽" }
            }
          },
          suno_export: {
            type: "OBJECT",
            required: [
              "title_for_suno",
              "title_zh",
              "style_long",
              "exclude_styles"
            ],
            properties: {
              title_for_suno: { type: "STRING", description: "英文歌名<=50字元，禁原曲名" },
              title_zh: { type: "STRING", description: "繁中歌名<=16字" },
              style_long: { type: "STRING", description: "260-680 chars pure positive English production style, no real artist names" },
              exclude_styles: { type: "STRING", description: "4-10 comma-separated pure English nouns" }
            }
          },
          instrumentation: {
            type: "OBJECT",
            required: [
              "core_instruments",
              "percussion_groove",
              "bass_behavior",
              "vocal_production_profile",
              "mix_and_space_impression",
              "non_speech_sfx",
              "harmonic_progression_feel",
              "micro_groove_pattern",
              "melodic_contour",
              "mix_depth_layering",
              "vocal_register_shift"
            ],
            properties: {
              core_instruments: {
                type: "ARRAY",
                maxItems: 8,
                items: {
                  type: "OBJECT",
                  required: ["name_en", "name_zh", "role", "playing_style", "active_sections", "timbre_note"],
                  properties: {
                    name_en: { type: "STRING" },
                    name_zh: { type: "STRING" },
                    role: {
                      type: "STRING",
                      enum: [
                        "lead_melody", "harmony_chords", "bass_foundation",
                        "rhythm_groove", "counter_melody", "pad_texture", "percussion_accent"
                      ]
                    },
                    playing_style: { type: "STRING", description: "<=10 words" },
                    active_sections: { type: "ARRAY", maxItems: 8, items: { type: "STRING" } },
                    timbre_note: { type: "STRING", description: "<=10 words" }
                  }
                }
              },
              percussion_groove: { type: "STRING", description: "<=20 words" },
              bass_behavior: { type: "STRING", description: "<=18 words" },
              vocal_production_profile: { type: "STRING", description: "<=22 words" },
              mix_and_space_impression: { type: "STRING", description: "<=20 words" },
              non_speech_sfx: { type: "ARRAY", maxItems: 6, items: { type: "STRING" } },
              harmonic_progression_feel: { type: "STRING", description: "<=22 words" },
              micro_groove_pattern: { type: "STRING", description: "<=22 words" },
              melodic_contour: { type: "STRING", description: "<=22 words" },
              mix_depth_layering: { type: "STRING", description: "<=26 words (FG/MG/BG)" },
              vocal_register_shift: { type: "STRING", description: "<=24 words" }
            }
          },
          sections: {
            type: "ARRAY",
            maxItems: 16,
            items: {
              type: "OBJECT",
              required: [
                "label",
                "start_mmss",
                "end_mmss",
                "energy_level",
                "vocal_presence",
                "emotion_tag_zh",
                "valence",
                "tension_phase",
                "dynamic_role",
                "arrangement_shift",
                "transition_sfx"
              ],
              properties: {
                label: {
                  type: "STRING",
                  enum: [
                    "Intro", "Verse", "Pre-Chorus", "Chorus", "Post-Chorus",
                    "Interlude", "Bridge", "Rap", "Instrumental Solo",
                    "Breakdown", "Final Chorus", "Outro"
                  ]
                },
                start_mmss: { type: "STRING" },
                end_mmss: { type: "STRING" },
                energy_level: { type: "INTEGER" },
                vocal_presence: {
                  type: "STRING",
                  enum: ["instrumental", "spoken", "lead_only", "lead_with_backing", "choir_or_group", "adlib_humming"]
                },
                emotion_tag_zh: { type: "STRING", description: "2-6字情緒詞" },
                valence: { type: "NUMBER", description: "-5到5情緒效價" },
                tension_phase: {
                  type: "STRING",
                  enum: ["setup", "build", "peak", "pullback", "release", "lingering"]
                },
                dynamic_role: { type: "STRING", description: "<=16字" },
                arrangement_shift: { type: "STRING", description: "<=16 words" },
                transition_sfx: { type: "STRING", description: "<=6 words or none" }
              }
            }
          },
          emotion_arc: {
            type: "OBJECT",
            required: [
              "overall_mood_en",
              "overall_mood_zh",
              "valence_overall",
              "arousal_overall",
              "climax_mmss",
              "emotional_turning_point_zh"
            ],
            properties: {
              overall_mood_en: { type: "STRING", description: "3-5 English mood words" },
              overall_mood_zh: { type: "STRING", description: "<=24字" },
              valence_overall: { type: "NUMBER" },
              arousal_overall: { type: "INTEGER" },
              climax_mmss: { type: "STRING" },
              emotional_turning_point_zh: { type: "STRING", description: "<=50字" }
            }
          },
          lyric_blueprint: {
            type: "OBJECT",
            required: [
              "primary_language",
              "secondary_languages",
              "code_switching_note_zh",
              "theme_summary_zh",
              "hook_concept_zh",
              "rhyme_pattern_overall",
              "sections_skeleton"
            ],
            properties: {
              primary_language: { type: "STRING" },
              secondary_languages: { type: "ARRAY", maxItems: 3, items: { type: "STRING" } },
              code_switching_note_zh: { type: "STRING", description: "<=28字" },
              theme_summary_zh: { type: "STRING", description: "<=42字" },
              hook_concept_zh: { type: "STRING", description: "<=38字" },
              rhyme_pattern_overall: { type: "STRING", description: "<=36字" },
              sections_skeleton: {
                type: "ARRAY",
                maxItems: 6,
                description: "列不重複段型（如 Intro/Verse/Pre-Chorus/Chorus/Bridge/Outro，最多6種）",
                items: {
                  type: "OBJECT",
                  required: ["section_label", "rhyme_scheme", "syllable_density", "delivery_feel", "lines"],
                  properties: {
                    section_label: { type: "STRING" },
                    rhyme_scheme: { type: "STRING" },
                    syllable_density: { type: "STRING", enum: ["sparse", "moderate", "dense", "rapid_rap"] },
                    delivery_feel: { type: "STRING", description: "<=28字" },
                    lines: {
                      type: "ARRAY",
                      maxItems: 8,
                      items: {
                        type: "STRING",
                        description: "單行管線格式：字數|韻母|切分|功能（例：8|-an|4+4|交代雨夜場景）"
                      }
                    }
                  }
                }
              }
            }
          }
        }
      };

      /* ========================
         2C. v40 付費層抗截斷 Pro 深度 Schema（保留 4 項錄音室深度欄位 ＋ 同享全部防截斷壓縮與順序保護）
      ======================== */
      const PAID_TIER_PRO_SCHEMA = {
        type: "OBJECT",
        required: [
          "track_overview",
          "suno_export",
          "instrumentation",
          "sections",
          "emotion_arc",
          "lyric_blueprint"
        ],
        properties: {
          track_overview: {
            type: "OBJECT",
            required: [
              "estimated_bpm",
              "time_signature",
              "estimated_key",
              "genre_primary",
              "genre_blend",
              "era_vibe",
              "vocal_gender_and_style",
              "overall_arrangement_summary_zh"
            ],
            properties: {
              estimated_bpm: { type: "INTEGER" },
              time_signature: { type: "STRING" },
              estimated_key: { type: "STRING" },
              genre_primary: { type: "STRING" },
              genre_blend: { type: "ARRAY", items: { type: "STRING" } },
              era_vibe: { type: "STRING" },
              vocal_gender_and_style: { type: "STRING" },
              overall_arrangement_summary_zh: { type: "STRING" }
            }
          },
          suno_export: {
            type: "OBJECT",
            required: [
              "title_for_suno",
              "title_zh",
              "style_long",
              "exclude_styles"
            ],
            properties: {
              title_for_suno: { type: "STRING" },
              title_zh: { type: "STRING" },
              style_long: { type: "STRING" },
              exclude_styles: { type: "STRING" }
            }
          },
          instrumentation: {
            type: "OBJECT",
            required: [
              "core_instruments",
              "percussion_groove",
              "bass_behavior",
              "vocal_production_profile",
              "mix_and_space_impression",
              "non_speech_sfx",
              "harmonic_progression_feel",
              "micro_groove_pattern",
              "melodic_contour",
              "mix_depth_layering",
              "vocal_register_shift",
              "vocal_technique_detail",
              "mastering_and_reverb_profile"
            ],
            properties: {
              core_instruments: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  required: ["name_en", "name_zh", "role", "playing_style", "active_sections", "timbre_note"],
                  properties: {
                    name_en: { type: "STRING" },
                    name_zh: { type: "STRING" },
                    role: {
                      type: "STRING",
                      enum: [
                        "lead_melody", "harmony_chords", "bass_foundation",
                        "rhythm_groove", "counter_melody", "pad_texture", "percussion_accent"
                      ]
                    },
                    playing_style: { type: "STRING" },
                    active_sections: { type: "ARRAY", items: { type: "STRING" } },
                    timbre_note: { type: "STRING" }
                  }
                }
              },
              percussion_groove: { type: "STRING" },
              bass_behavior: { type: "STRING" },
              vocal_production_profile: { type: "STRING" },
              mix_and_space_impression: { type: "STRING" },
              non_speech_sfx: { type: "ARRAY", items: { type: "STRING" } },
              harmonic_progression_feel: { type: "STRING" },
              micro_groove_pattern: { type: "STRING" },
              melodic_contour: { type: "STRING" },
              mix_depth_layering: { type: "STRING" },
              vocal_register_shift: { type: "STRING" },
              vocal_technique_detail: { type: "STRING" },
              mastering_and_reverb_profile: { type: "STRING" }
            }
          },
          sections: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              required: [
                "label",
                "start_mmss",
                "end_mmss",
                "energy_level",
                "vocal_presence",
                "emotion_tag_zh",
                "valence",
                "tension_phase",
                "dynamic_role",
                "arrangement_shift",
                "chords_feel",
                "instrument_delta",
                "transition_sfx"
              ],
              properties: {
                label: {
                  type: "STRING",
                  enum: [
                    "Intro", "Verse", "Pre-Chorus", "Chorus", "Post-Chorus",
                    "Interlude", "Bridge", "Rap", "Instrumental Solo",
                    "Breakdown", "Final Chorus", "Outro"
                  ]
                },
                start_mmss: { type: "STRING" },
                end_mmss: { type: "STRING" },
                energy_level: { type: "INTEGER" },
                vocal_presence: {
                  type: "STRING",
                  enum: ["instrumental", "spoken", "lead_only", "lead_with_backing", "choir_or_group", "adlib_humming"]
                },
                emotion_tag_zh: { type: "STRING" },
                valence: { type: "NUMBER" },
                tension_phase: {
                  type: "STRING",
                  enum: ["setup", "build", "peak", "pullback", "release", "lingering"]
                },
                dynamic_role: { type: "STRING" },
                arrangement_shift: { type: "STRING" },
                chords_feel: { type: "STRING" },
                instrument_delta: { type: "STRING" },
                transition_sfx: { type: "STRING" }
              }
            }
          },
          emotion_arc: {
            type: "OBJECT",
            required: [
              "overall_mood_en",
              "overall_mood_zh",
              "valence_overall",
              "arousal_overall",
              "climax_mmss",
              "emotional_turning_point_zh"
            ],
            properties: {
              overall_mood_en: { type: "STRING" },
              overall_mood_zh: { type: "STRING" },
              valence_overall: { type: "NUMBER" },
              arousal_overall: { type: "INTEGER" },
              climax_mmss: { type: "STRING" },
              emotional_turning_point_zh: { type: "STRING" }
            }
          },
          lyric_blueprint: {
            type: "OBJECT",
            required: [
              "primary_language",
              "secondary_languages",
              "code_switching_note_zh",
              "theme_summary_zh",
              "hook_concept_zh",
              "rhyme_pattern_overall",
              "sections_skeleton"
            ],
            properties: {
              primary_language: { type: "STRING" },
              secondary_languages: { type: "ARRAY", items: { type: "STRING" } },
              code_switching_note_zh: { type: "STRING" },
              theme_summary_zh: { type: "STRING" },
              hook_concept_zh: { type: "STRING" },
              rhyme_pattern_overall: { type: "STRING" },
              sections_skeleton: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  required: ["section_label", "rhyme_scheme", "syllable_density", "delivery_feel", "lines"],
                  properties: {
                    section_label: { type: "STRING" },
                    rhyme_scheme: { type: "STRING" },
                    syllable_density: { type: "STRING", enum: ["sparse", "moderate", "dense", "rapid_rap"] },
                    delivery_feel: { type: "STRING" },
                    lines: { type: "ARRAY", items: { type: "STRING" } }
                  }
                }
              }
            }
          }
        }
      };

      const PAID_TIER_COMPACT_SCHEMA = {
        type: "OBJECT",
        required: ["track_overview", "suno_export", "sections", "emotion_arc"],
        properties: {
          track_overview: PAID_TIER_PRO_SCHEMA.properties.track_overview,
          suno_export: PAID_TIER_PRO_SCHEMA.properties.suno_export,
          sections: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              required: ["label", "start_mmss", "end_mmss", "energy_level", "emotion_tag_zh", "dynamic_role"],
              properties: {
                label: { type: "STRING" },
                start_mmss: { type: "STRING" },
                end_mmss: { type: "STRING" },
                energy_level: { type: "INTEGER" },
                emotion_tag_zh: { type: "STRING" },
                dynamic_role: { type: "STRING" }
              }
            }
          },
          emotion_arc: PAID_TIER_PRO_SCHEMA.properties.emotion_arc
        }
      };

      function isSchemaStateOverflowError(err) {
        const msg = String(err?.message || err || "").toLowerCase();
        return (
          msg.includes("too many states for serving") ||
          (msg.includes("schema") && (msg.includes("constraint") || msg.includes("states") || msg.includes("invalid_argument")))
        );
      }


      // v52-r15 Schema 狀態機防爆自動降級重試（付費層＋免費層皆補齊 Compact 與無 Schema 兜底）：
      // 付費層：1) Pro Lean -> 2) Compact -> 3) JSON MIME 無 Schema
      // 免費層：1) Default Lean -> 2) 移除 maxItems -> 3) Compact -> 4) JSON MIME 無 Schema
      async function runGeminiWithSchemaFallback(requestFn, initialSchema, isPaidTier) {
        const schemas = isPaidTier
          ? [
              { name: "pro_lean", schema: initialSchema, useSchema: true },
              { name: "paid_compact", schema: PAID_TIER_COMPACT_SCHEMA, useSchema: true },
              { name: "json_mime_only", schema: null, useSchema: false }
            ]
          : [
              { name: "default", schema: initialSchema, useSchema: true },
              { name: "no_max_items", schema: stripSchemaMaxItems(initialSchema), useSchema: true },
              { name: "free_compact", schema: PAID_TIER_COMPACT_SCHEMA, useSchema: true },
              { name: "free_json_mime_only", schema: null, useSchema: false }
            ];
        let lastErr = null;
        for (let i = 0; i < schemas.length; i++) {
          const step = schemas[i];
          try {
            return await requestFn(step);
          } catch (err) {
            lastErr = err;
            if (!isSchemaStateOverflowError(err) || i === schemas.length - 1) {
              throw err;
            }
          }
        }
        throw lastErr;
      }
export { STORAGE_KEY, NOTEBOOK_STORAGE_KEY, INLINE_SAFE_LIMIT_BYTES, GEMINI_API_BASE, AUDIO_TOKENS_PER_SEC, API_TIER_OPTIONS, RESPONSE_SCHEMA, FREE_TIER_LEAN_SCHEMA, PAID_TIER_PRO_SCHEMA, PAID_TIER_COMPACT_SCHEMA };
