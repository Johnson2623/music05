import { els, state } from './state.js';
import { escapeHtml } from './utils.js';
import { isOfflineDspModelId, clamp } from './spectrum.js';
import { renderNbAttachChecklist } from './notebook.js';
const SUNO_POV_DEFS = {
        auto: { label: "自動（依主題與情緒選擇最自然的視角）", rule: "依新歌主題決定最容易產生代入感的視角，全曲主副歌視角須一致（除非 Bridge 有意切換）。" },
        first: { label: "第一人稱自白（我）", rule: "採「我」的內心獨白與生活細節，語氣克制真實、像深夜說給自己聽。" },
        second: { label: "對特定對象傾訴（你）", rule: "採「我對你」的對話距離感，營造畫面臨場感，讓副歌成為最想對對方說的一句話。" },
        duet: { label: "男女對唱／雙聲對話", rule: "明確拆分兩位演唱者的段落與語氣差異（可用 `[Verse 1 | vocal A]`、`[Verse 2 | vocal B]`、`[Chorus | duet harmonies]` 標記），副歌自然交會。" },
        third: { label: "第三人稱旁觀（他／她）", rule: "像電影鏡頭從旁描繪主角的動作、環境與微表情，保留敘事餘韻與留白。" }
      };

      const USER_LYRICS_VOCAL_TAGS = {
        auto: "",
        female_warm: "warm breathy close-mic female alto vocal, tender expressive phrasing",
        female_clear: "clear airy female soprano vocal, soaring sustained chorus tones",
        male_warm: "warm grounded male baritone-tenor vocal, natural intimate delivery",
        male_bright: "bright expressive male tenor vocal, energetic emotional phrasing",
        duet: "expressive male and female duet with layered chorus harmonies",
        rap: "tight rhythmic spoken-cadence rap vocal with crisp diction",
        female_whisper: "intimate whisper female vocal, soft airy close-mic delivery",
        female_soul: "powerful soulful female vocal, rich gospel-blues phrasing and emotional belting",
        female_citypop: "airy sweet city-pop female vocal, silky breezy phrasing",
        male_falsetto: "smooth falsetto male tenor vocal, silky head-voice runs",
        male_raspy: "raspy gritty male rock vocal, raw edgy delivery",
        male_crooner: "deep velvet crooner male baritone vocal, warm vintage tone",
        choir_anthem: "anthemic mixed choir vocals, wide layered harmonies",
        vocoder_synth: "vocoder robotic synth vocal, crisp electronic processed voice",
        spoken_poetry: "spoken word poetry narration, intimate expressive cadence",
        opera_xiqu: "operatic xiqu theatrical vocal, dramatic ornamented phrasing",
        gospel_choir: "uplifting black gospel choir with call-and-response harmonies",
        ccm_worship_lead: "heartfelt contemporary worship leader vocal, warm reverent tone",
        hymn_satb: "reverent SATB church hymn choir, balanced four-part harmonies",
        gospel_soul_duet: "soulful gospel male and female duet with rich harmonies",
        worship_congregation: "warm congregational worship sing-along, unified heartfelt voices",
        gospel_female_belter: "soaring melismatic gospel female belter solo vocal with church organ",
        worship_female_campfire: "whispery close-mic female worship solo vocal with raw vulnerability",
        gospel_male_grit: "gritty smoky Southern gospel male baritone solo vocal with slide guitar",
        worship_male_arena: "anthemic stadium worship male tenor solo vocal with soaring falsetto",
        hymn_solo_cathedral: "crystalline solo female soprano vocal over reverberant pipe organ and choir echoes"
      };

      const USER_LYRICS_VOCAL_GENDER = {
        auto: "依原曲分析之人聲性別決定（若原曲純樂器請依歌曲氣質選定 Male / Female）",
        female_warm: "Female（溫暖女中低音）",
        female_clear: "Female（清亮女高音）",
        male_warm: "Male（沉穩男中低音）",
        male_bright: "Male（明亮男高音）",
        duet: "Duet（男女對唱，Suno 可不鎖單一性別）",
        rap: "依說唱聲線指定（Male / Female）",
        female_whisper: "Female（氣聲耳語女聲）",
        female_soul: "Female（靈魂藍調女嗓）",
        female_citypop: "Female（甜美城市流行女聲）",
        male_falsetto: "Male（假音轉音男聲）",
        male_raspy: "Male（沙啞搖滾男嗓）",
        male_crooner: "Male（低沉敘事男聲）",
        choir_anthem: "Choir（史詩大合唱）",
        vocoder_synth: "Electronic（電音聲碼器）",
        spoken_poetry: "Spoken（口白朗誦）",
        opera_xiqu: "Theatrical（戲曲／歌劇唱腔）",
        gospel_choir: "Choir（黑人福音詩班）",
        ccm_worship_lead: "Lead Vocal（現代敬拜領唱）",
        hymn_satb: "Choir（傳統聖詩四部合唱）",
        gospel_soul_duet: "Duet（福音靈魂男女對唱）",
        worship_congregation: "Choir（會眾齊唱感）",
        gospel_female_belter: "Female（福音女聲爆發獨唱）",
        worship_female_campfire: "Female（午夜禱告女聲獨唱）",
        gospel_male_grit: "Male（泥土福音男聲獨唱）",
        worship_male_arena: "Male（敬拜現場男聲獨唱）",
        hymn_solo_cathedral: "Female（大教堂聖詩獨唱）"
      };

      const USER_LYRICS_VOCAL_POLARITY = {
        female_warm: "female", female_clear: "female", female_whisper: "female",
        female_soul: "female", female_citypop: "female",
        gospel_female_belter: "female", worship_female_campfire: "female", hymn_solo_cathedral: "female",
        male_warm: "male", male_bright: "male", male_falsetto: "male",
        male_raspy: "male", male_crooner: "male",
        gospel_male_grit: "male", worship_male_arena: "male"
      };

      function detectUserLyricsLanguage(rawText) {
        const clean = String(rawText || "").replace(/\[[^\]]*\]/g, " ").trim();
        if (!clean) return null;
        const hangul = (clean.match(/[\uac00-\ud7af]/g) || []).length;
        const kana = (clean.match(/[\u3040-\u30ff]/g) || []).length;
        const cjk = (clean.match(/[\u4e00-\u9fff]/g) || []).length;
        const latin = (clean.match(/[A-Za-z]/g) || []).length;

        if (hangul >= 6 && hangul >= cjk * 0.4) {
          return { code: "ko", label: "韓語（依現成歌詞自動偵測）", stylesPrefix: "sung in Korean", isHokkien: false, isInstrumental: false };
        }
        if (kana >= 5) {
          return { code: "ja", label: "日語（依現成歌詞自動偵測）", stylesPrefix: "sung in Japanese", isHokkien: false, isInstrumental: false };
        }
        if (cjk >= 4) {
          const hokkienHits = (clean.match(/([毋佇啥攏咱阮伊煞袂祙媠予閣遐遮]|按怎|毋甘|毋通|袂記|敢講|敢會|惦惦|煞來|毋過|甘願|心肝|目屎|行過|講袂出)/g) || []).length;
          if (hokkienHits >= 2) {
            return { code: "nan-TW", label: "台語（依現成歌詞自動偵測）", stylesPrefix: "sung in Taiwanese Hokkien", isHokkien: true, isInstrumental: false };
          }
          return { code: "zh-TW", label: "繁體華語（依現成歌詞自動偵測）", stylesPrefix: "sung in Mandarin", isHokkien: false, isInstrumental: false };
        }
        if (latin >= 12) {
          return { code: "en", label: "英語（依現成歌詞自動偵測）", stylesPrefix: "sung in English", isHokkien: false, isInstrumental: false };
        }
        return { code: "zh-TW", label: "繁體華語（預設）", stylesPrefix: "sung in Mandarin", isHokkien: false, isInstrumental: false };
      }

      function normalizeChineseSectionTag(rawTag) {
        const inner = String(rawTag || "").replace(/^\[|\]$/g, "").trim();
        const low = inner.toLowerCase();
        if (/^(intro|前奏|序奏)/.test(low)) return { base: "Intro", display: inner };
        if (/^(pre-?chorus|導歌|預副歌|副歌前)/.test(low)) return { base: "Pre-Chorus", display: inner };
        if (/^(final\s*chorus|最後副歌|終極副歌)/.test(low)) return { base: "Final Chorus", display: inner };
        if (/^(post-?chorus|後副歌)/.test(low)) return { base: "Post-Chorus", display: inner };
        if (/^(chorus|副歌|主副歌|hook)/.test(low)) return { base: "Chorus", display: inner };
        if (/^(bridge|橋段|轉折)/.test(low)) return { base: "Bridge", display: inner };
        if (/^(rap|饒舌|說唱)/.test(low)) return { base: "Rap", display: inner };
        if (/^(interlude|間奏|過門)/.test(low)) return { base: "Interlude", display: inner };
        if (/^(outro|尾奏|結尾|尾聲)/.test(low)) return { base: "Outro", display: inner };
        if (/^(verse|主歌)/.test(low)) return { base: "Verse", display: inner };
        if (/^(end|結束)/.test(low)) return { base: "End", display: "End" };
        return { base: "Verse", display: inner };
      }

      function parseUserLyricsBlocks(rawText) {
        const normalized = String(rawText || "").replace(/\r\n/g, "\n").trim();
        if (!normalized) return { blocks: [], hasExplicitTags: false, lineCount: 0, charCount: 0 };

        const lines = normalized.split("\n");
        const headerRe = /^\s*\[([^\]]+)\]\s*$/;
        const hasExplicitTags = lines.some((l) => headerRe.test(l));
        const blocks = [];

        if (hasExplicitTags) {
          let cur = null;
          for (const ln of lines) {
            const m = ln.match(headerRe);
            if (m) {
              if (cur && (cur.lines.length || cur.tagInfo.base === "Intro" || cur.tagInfo.base === "Interlude" || cur.tagInfo.base === "Outro" || cur.tagInfo.base === "End")) {
                blocks.push(cur);
              }
              const tagInfo = normalizeChineseSectionTag(m[1]);
              cur = { tagInfo, explicitHeader: m[1].trim(), lines: [] };
            } else if (ln.trim()) {
              if (!cur) cur = { tagInfo: { base: "Verse", display: "Verse 1" }, explicitHeader: "", lines: [] };
              cur.lines.push(ln.trimEnd());
            }
          }
          if (cur && (cur.lines.length || cur.tagInfo.base === "Intro" || cur.tagInfo.base === "Interlude" || cur.tagInfo.base === "Outro" || cur.tagInfo.base === "End")) {
            blocks.push(cur);
          }
        } else {
          const stanzas = normalized.split(/\n\s*\n+/).map((st) => st.split("\n").map((x) => x.trimEnd()).filter((x) => x.trim())).filter((arr) => arr.length > 0);
          const normKey = (arr) => arr.join("").replace(/[\s，,。、！？!?~～\-]/g, "").slice(0, 36);
          const freq = new Map();
          stanzas.forEach((arr) => {
            const k = normKey(arr);
            freq.set(k, (freq.get(k) || 0) + 1);
          });
          const repeatedKeys = new Set(Array.from(freq.entries()).filter(([, c]) => c >= 2).map(([k]) => k));
          const total = stanzas.length;
          let vCnt = 0, cCnt = 0;

          stanzas.forEach((arr, idx) => {
            const k = normKey(arr);
            let base = "Verse";
            let display = "";
            if (repeatedKeys.has(k)) {
              cCnt++;
              const isLastRep = idx === total - 1 || (idx === total - 2 && stanzas[total - 1].length <= 2);
              base = (cCnt >= 2 && isLastRep) ? "Final Chorus" : "Chorus";
              display = base;
            } else if (total === 1) {
              base = "Verse"; display = "Verse 1";
            } else if (total === 2) {
              base = idx === 0 ? "Verse" : "Chorus";
              display = idx === 0 ? "Verse 1" : "Chorus";
            } else if (total === 3) {
              const map3 = [["Verse", "Verse 1"], ["Chorus", "Chorus"], ["Outro", "Outro"]];
              [base, display] = map3[idx];
            } else if (total === 4) {
              const map4 = [["Verse", "Verse 1"], ["Pre-Chorus", "Pre-Chorus"], ["Chorus", "Chorus"], ["Final Chorus", "Final Chorus"]];
              [base, display] = map4[idx];
            } else {
              if (idx === 0) { vCnt++; base = "Verse"; display = `Verse ${vCnt}`; }
              else if (idx === 1 && total >= 6 && arr.length <= 3) { base = "Pre-Chorus"; display = "Pre-Chorus"; }
              else if (idx === 1 || (idx === 2 && cCnt === 0)) { cCnt++; base = "Chorus"; display = "Chorus"; }
              else if (idx === total - 1 && arr.length <= 2) { base = "Outro"; display = "Outro"; }
              else if (idx === total - 1) { cCnt++; base = "Final Chorus"; display = "Final Chorus"; }
              else if (idx === total - 2 && total >= 5) { base = "Bridge"; display = "Bridge"; }
              else { vCnt++; base = "Verse"; display = `Verse ${vCnt}`; }
            }
            blocks.push({ tagInfo: { base, display }, explicitHeader: "", lines: arr });
          });
        }

        const lineCount = blocks.reduce((acc, b) => acc + b.lines.length, 0);
        return { blocks, hasExplicitTags, lineCount, charCount: normalized.length };
      }

      function sanitizeDeltaCue(rawCue) {
        return String(rawCue || "")
          .replace(/,?\s*energy\s*\d+\s*\/\s*10/gi, "")
          .replace(/,?\s*transition\s*none/gi, "")
          .replace(/\s{2,}/g, " ")
          .replace(/^[,;\s-]+|[,;\s-]+$/g, "")
          .trim();
      }

      function buildLocalAutoTaggedSunoResult(data) {
        const rawLyrics = (state.userLyricsText || "").trim();
        if (!rawLyrics || !data) return null;

        const parsed = parseUserLyricsBlocks(rawLyrics);
        const ov = data.track_overview || {};
        const suno = data.suno_export || {};
        const secs = Array.isArray(data.sections) ? data.sections : [];
        const lang = resolveSunoPackLanguage(data);
        const vocalOverrideTag = USER_LYRICS_VOCAL_TAGS[state.userLyricsVocal] || "";
        const keepTags = Boolean(state.userLyricsKeepTags);
        const addIO = Boolean(state.userLyricsAddIntroOutro);

        const defaultCueByBase = {
          Intro: "atmospheric opening instrumentals, establishing mood",
          Verse: "intimate close-mic vocal, restrained accompaniment",
          "Pre-Chorus": "rising rhythmic pulse, building tension",
          Chorus: "fuller dynamic lift, soaring vocal with harmonies",
          "Post-Chorus": "echoing melodic hook, steady groove",
          Interlude: "instrumental breathing passage",
          Bridge: "drums pull back briefly, contrasting emotional shift",
          Rap: "tight percussive groove, forward crisp rhythmic vocal",
          Breakdown: "stripped-back sparse texture before climax",
          "Final Chorus": "wide emotional peak, full arrangement and harmonies",
          Outro: "gradual release into clean resolved ending"
        };

        const usedSecIds = new Set();
        const findSectionCue = (base, blockIdx, totalBlocks) => {
          const exactMatches = secs.filter((s) => String(s.label || "").toLowerCase() === base.toLowerCase());
          let match = exactMatches.find((s) => !usedSecIds.has(s.id)) || exactMatches[0];
          if (!match && secs.length) {
            const propIdx = clamp(Math.round((blockIdx / Math.max(1, totalBlocks - 1)) * (secs.length - 1)), 0, secs.length - 1);
            match = secs[propIdx];
          }
          if (match) usedSecIds.add(match.id);
          const shift = sanitizeDeltaCue(match?.arrangement_shift || "");
          const sfx = match?.transition_sfx && match.transition_sfx !== "none" ? sanitizeDeltaCue(match.transition_sfx) : "";
          const combined = [shift, sfx].filter(Boolean).join(", ");
          return combined || defaultCueByBase[base] || "dynamic arrangement shift";
        };

        const workBlocks = parsed.blocks.filter((b) => b.tagInfo.base !== "End");
        const hasIntro = workBlocks.some((b) => b.tagInfo.base === "Intro");
        const hasOutro = workBlocks.some((b) => b.tagInfo.base === "Outro");

        const outChunks = [];
        if (addIO && !hasIntro) {
          outChunks.push(`[Intro | ${findSectionCue("Intro", 0, Math.max(1, workBlocks.length))}]`);
        }

        let vSeq = 0;
        workBlocks.forEach((b, idx) => {
          const base = b.tagInfo.base;
          let labelName = b.tagInfo.display;
          if (!keepTags || !b.explicitHeader) {
            if (base === "Verse") { vSeq++; labelName = `Verse ${vSeq}`; }
            else labelName = base;
          } else {
            if (/[|｜]/.test(b.explicitHeader)) {
              outChunks.push(`[${b.explicitHeader}]\n${b.lines.join("\n")}`.trim());
              return;
            }
            if (/[\u4e00-\u9fff]/.test(labelName)) {
              const numM = labelName.match(/\d+/);
              labelName = numM ? `${base} ${numM[0]}` : base;
            }
          }
          const cue = findSectionCue(base, idx, workBlocks.length);
          const headerLine = `[${labelName} | ${cue}]`;
          outChunks.push(b.lines.length ? `${headerLine}\n${b.lines.join("\n")}` : headerLine);
        });

        if (addIO && !hasOutro) {
          outChunks.push(`[Outro | ${findSectionCue("Outro", workBlocks.length - 1, Math.max(1, workBlocks.length))}]\n[End]`);
        } else {
          outChunks.push("[End]");
        }

        const taggedLyrics = outChunks.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();

        let baseStyle = String(suno.style_long || suno.style_short || [ov.genre_primary,ov.estimated_bpm&&ov.estimated_bpm+" BPM"].filter(Boolean).join(", ")).trim();
        baseStyle = baseStyle
          .replace(/\b(purely\s+)?instrumental\b,?\s*/gi, "")
          .replace(/\bno\s+(lead\s+)?vocals?\b,?\s*/gi, "")
          .replace(/\bno\s+singing\b,?\s*/gi, "")
          .replace(/\bsung\s+in\s+[a-z\s-]+,?\s*/gi, "")
          .replace(/\s{2,}/g, " ")
          .replace(/^[,;\s]+|[,;\s]+$/g, "");

        const extraStyleNote = (state.sunoPackStyleNote || "").trim();
        const progSentence = state.sunoPackIncludeProg
          ? ((state.sunoPackProgression || "").trim() || suggestProgressionSentence(data))
          : "";
        const fallbackVocal = (!vocalOverrideTag && !/(vocal|singer|alto|soprano|tenor|baritone|duet|rap|voice)/i.test(baseStyle))
          ? "expressive natural lead vocal"
          : "";

        const vocalPolarity = USER_LYRICS_VOCAL_POLARITY[state.userLyricsVocal] || "";
        if (vocalOverrideTag) {
          // 強制剝離原曲可能殘留的相反性別／人聲描述詞，避免覆蓋失效
          baseStyle = baseStyle
            .replace(/\b(warm|deep|soft|bright|gritty|raspy|airy|breathy|expressive|soulful|smooth|intimate|energetic|gentle|tender|velvet|husky|clear|soaring|powerful|rich|clean|raw)?\s*(male|female|man|woman|boy|girl|baritone|tenor|alto|soprano|mezzo|falsetto|crooner|duet|choir|rapper|vocalist|singer|vocals?|voice)s?(\s*[-–]\s*(tenor|baritone|alto|soprano|mezzo))?\b/gi, "")
            .replace(/\bwith\s*,/gi, "")
            .replace(/,\s*,+/g, ", ")
            .replace(/\s{2,}/g, " ")
            .replace(/^[,;\s]+|[,;\s]+$/g, "");
        }

        // 將選定的覆寫聲線置頂於 Styles 最前面（Suno 對前 160 字元權重最高）
        const styleParts = [
          vocalOverrideTag || fallbackVocal,
          lang.stylesPrefix,
          baseStyle,
          extraStyleNote
        ].filter(Boolean);
        let readyStyles = styleParts.join(", ").replace(/,\s*,+/g, ", ").trim();
        if (progSentence && !readyStyles.toLowerCase().includes(progSentence.slice(0, 20).toLowerCase())) {
          readyStyles = `${readyStyles.replace(/[.,;\s]+$/, "")}. ${progSentence}`;
        }
        if (readyStyles.length > 980) readyStyles = readyStyles.slice(0, 980).trim();

        const rawExcl = String(suno.exclude_styles || "").split(",").map((x) => x.trim()).filter(Boolean);
        const cleanedExcl = rawExcl.filter((x) => !/^(vocals?|singing|voice|choir|spoken\s*word|speech|male\s+vocals?|female\s+vocals?|deep\s+male\s+voice|high\s+female\s+voice)$/i.test(x));
        if (vocalPolarity === "female") {
          cleanedExcl.unshift("male vocals", "deep male voice");
        } else if (vocalPolarity === "male") {
          cleanedExcl.unshift("female vocals");
        }
        const readyExclude = cleanedExcl.join(", ") || "harsh distortion, clipping, robotic auto-tune";

        const titleOut = (state.userLyricsTitle || "").trim() || `${suno.title_for_suno || "Original Song"} / ${suno.title_zh || "自訂原創歌詞"}`;
        const needsExtend = taggedLyrics.length > 2800;
        let extendHint = "";
        if (needsExtend) {
          const midBlock = Math.max(1, Math.floor(workBlocks.length / 2));
          extendHint = `已套標歌詞共 ${taggedLyrics.length.toLocaleString()} 字元（超過 Suno 單次甜區 2,800 字元），建議於第 ${midBlock} 段結束後改用 Suno Extend 接續後半段，避免搶拍壓縮。`;
        }

        return {
          title: titleOut,
          styles: readyStyles,
          exclude: readyExclude,
          lyrics: taggedLyrics,
          langLabel: lang.label,
          charCount: taggedLyrics.length,
          blockCount: workBlocks.length,
          needsExtend,
          extendHint
        };
      }

      function syncLyricModeUI() {
        const mode = state.sunoPackLyricMode || "ai_write";
        const isUserMode = mode !== "ai_write";
        const isLocked = mode === "user_locked";
        const picker=els.sunoPackLangSelect
        if(picker){
          picker.querySelector('[value=instrumental]').disabled=isUserMode
          picker.querySelector('[value=auto]').textContent=isUserMode?'依現成歌詞判斷語言':'自動依原曲報告判斷'
          if(isUserMode&&state.sunoPackLang==='instrumental')picker.value=state.sunoPackLang='auto'
        }

        if (els.lyricModeBtns) {
          els.lyricModeBtns.forEach((btn) => {
            btn.classList.toggle("active", btn.getAttribute("data-lyric-mode") === mode);
          });
        }
        if (els.userLyricsPanel) {
          els.userLyricsPanel.classList.toggle("hidden", !isUserMode);
          els.userLyricsPanel.classList.toggle("mode-polish", mode === "user_polish");
        }
        if (els.userLyricsPanelTitle) {
          els.userLyricsPanelTitle.textContent = isLocked
            ? "現成歌詞配樂區（逐字鎖定模式：100% 保留你的原詞，嚴禁改動一字）"
            : "現成歌詞配樂區（輕修對拍模式：保留 85%+ 原詞，僅微調搶拍與母音氣口）";
        }
        if (els.userLyricsModeBadge) {
          els.userLyricsModeBadge.textContent = isLocked ? "100% 原詞鎖定" : "保原意輕修對拍";
          els.userLyricsModeBadge.className = `badge ${isLocked ? "ok" : "warn"}`;
        }
        if (els.userLyricsModeHint) {
          els.userLyricsModeHint.textContent = isLocked
            ? "貼上或匯入定稿歌詞後，可使用上方快捷標籤列／音樂架構模板整理段落，再複製指令包交給 ChatGPT／Gemini 精細配標並對齊曲風（AI 嚴禁改動任何一字）。"
            : "貼上或匯入現成歌詞後，交給 ChatGPT／Gemini 產出 Suno v6 指令包時會保留 85%+ 原詞與金句，只對嚴重搶拍或拗口句提出「原句 → 建議對拍句」對照。";
        }

        if (els.notebookDetails) els.notebookDetails.classList.toggle("hidden", isUserMode);
        if (els.sunoPackSinglePassAlchemyWrap) els.sunoPackSinglePassAlchemyWrap.classList.toggle("hidden", isUserMode);
        if (els.sunoPackAttachChecklist && isUserMode) els.sunoPackAttachChecklist.classList.add("hidden");
        if (els.sunoPackThemeField) els.sunoPackThemeField.classList.toggle("hidden", isUserMode);
        if (els.sunoPackClicheField) els.sunoPackClicheField.classList.toggle("hidden", isLocked);
        if (els.sunoPackPovField) els.sunoPackPovField.classList.toggle("hidden", isLocked);

        updateUserLyricsStatsUI();
        if (typeof renderNbAttachChecklist === "function") renderNbAttachChecklist();
      }

      function updateUserLyricsStatsUI() {
        if (!els.userLyricsStatsText) return;
        const txt = (state.userLyricsText || "").trim();
        if (!txt) {
          els.userLyricsStatsText.textContent = "尚未輸入歌詞 · 0 字元 · 0 段";
          if (els.userLyricsWarnText) {
            els.userLyricsWarnText.textContent = "";
            els.userLyricsWarnText.classList.add("hidden");
          }
          return;
        }
        const parsed = parseUserLyricsBlocks(txt);
        const detLang = detectUserLyricsLanguage(txt);
        const tagNote = parsed.hasExplicitTags ? "已含 [段落] 標記" : "未含標記（將依空行自動分段）";
        els.userLyricsStatsText.textContent = `${parsed.charCount.toLocaleString()} 字元 · ${parsed.lineCount} 行 · ${parsed.blocks.length} 段 · ${tagNote}${detLang ? ` · 偵測語系：${detLang.label}` : ""}`;

        if (els.userLyricsWarnText) {
          if (parsed.charCount > 4500) {
            els.userLyricsWarnText.textContent = "篇幅較長，建議拆成 Extend Part 1 / Part 2。實際字數限制請依所用平台確認。";
            els.userLyricsWarnText.classList.remove("hidden");
          } else if (parsed.charCount > 2800) {
            els.userLyricsWarnText.textContent = "提示：超過 2,800 字元編輯建議，建議輸出模式選「Extend Part 1 / Part 2」";
            els.userLyricsWarnText.classList.remove("hidden");
          } else {
            els.userLyricsWarnText.textContent = "";
            els.userLyricsWarnText.classList.add("hidden");
          }
        }
      }

      function resolveSunoPackLanguage(data) {
        const picked = state.sunoPackLang;
        const jsonLang = String(data?.lyric_blueprint?.primary_language || "");
        const langDefs = {
          "zh-TW": { code: "zh-TW", label: "繁體華語", stylesPrefix: "sung in Mandarin", isHokkien: false, isInstrumental: false },
          "nan-TW": { code: "nan-TW", label: "台語（臺灣台語）", stylesPrefix: "sung in Taiwanese Hokkien", isHokkien: true, isInstrumental: false },
          "en": { code: "en", label: "英語", stylesPrefix: "sung in English", isHokkien: false, isInstrumental: false },
          "ko": { code: "ko", label: "韓語（K-Pop）", stylesPrefix: "sung in Korean", isHokkien: false, isInstrumental: false },
          "ja": { code: "ja", label: "日語（J-Pop）", stylesPrefix: "sung in Japanese", isHokkien: false, isInstrumental: false },
          "instrumental": { code: "instrumental", label: "純樂器（無人聲）", stylesPrefix: "Instrumental, no vocals", isHokkien: false, isInstrumental: true }
        };

        const isUserLyricsMode = state.sunoPackLyricMode && state.sunoPackLyricMode !== "ai_write";
        if (isUserLyricsMode) {
          if (picked !== "auto" && picked !== "instrumental" && langDefs[picked]) return langDefs[picked];
          const detected = detectUserLyricsLanguage(state.userLyricsText);
          if (detected) return detected;
          return langDefs["zh-TW"];
        }

        if (picked !== "auto" && langDefs[picked]) return langDefs[picked];
        const low = jsonLang.toLowerCase();
        if (data?.track_overview?.instrumental===true || low.includes("instrumental") || low.includes("純樂器")) return langDefs.instrumental;
        if (low.includes("nan-tw") || low.includes("台語") || low.includes("hokkien")) return langDefs["nan-TW"];
        if (low.includes("ko") || low.includes("韓")) return langDefs.ko;
        if (low.includes("ja") || low.includes("日")) return langDefs.ja;
        if (low.includes("zh") || low.includes("華語") || low.includes("mandarin") || low.includes("中文")) return langDefs["zh-TW"];
        if (low.includes("en") || low.includes("英")) return langDefs.en;
        const isUnsetLang = !low || low === "none" || low === "n/a" || low === "無" || low === "unknown";
        if (isUnsetLang) {
          const nbSample = (state.nbSources || [])
            .filter((s) => s.enabled !== false && s.kind !== "attachment" && s.content)
            .map((s) => s.content.slice(0, 400))
            .join("\n") + "\n" + (state.sunoPackTheme || "");
          const inferred = detectUserLyricsLanguage(nbSample);
          if (inferred) return inferred;
          return langDefs["zh-TW"];
        }
        return { code: "auto", label: jsonLang || "繁體華語（未明確偵測，預設中文）", stylesPrefix: "sung in Mandarin (or match JSON primary_language)", isHokkien: false, isInstrumental: false };
      }

      function resolveRecommendedSunoModel() {
        const picked = state.sunoPackModel;
        const mode = state.sunoPackMode;
        const adapt = state.sunoPackAdapt;

        if (picked === "v6") {
          return {
            id: "v6",
            isAuto: false,
            shortNote: "使用者指定：精準定稿，較忠實保留 Styles 標籤、結構與人聲細節；建議先設 Variety = 0。"
          };
        }
        if (picked === "v6-wild") {
          return {
            id: "v6-wild",
            isAuto: false,
            shortNote: "使用者指定：探索靈感與意外變化感，適合找旋律鉤子或大膽翻新方向；定稿時可回切 v6。"
          };
        }
        if (picked === "v6-mini") {
          return {
            id: "v6-mini",
            isAuto: false,
            shortNote: "使用者指定：快速低成本試稿，適合先聽速度、氣口與副歌輪廓是否順口，再換 v6 出定稿。"
          };
        }

        if (mode === "abc" || adapt === "spirit") {
          return {
            id: "v6-wild",
            isAuto: true,
            shortNote: "A/B/C 變奏或靈魂借用適合先用 v6-wild 探索驚喜與旋律張力（想省試錯額度可改 v6-mini），挑中方向後再切 v6 定稿。"
          };
        }
        if (adapt === "crossover") {
          return {
            id: "v6",
            isAuto: true,
            shortNote: "跨界換皮建議主用 v6 鎖定新曲風標籤並設 Variety = 0（初期想快速聽跨界感也可先試 v6-mini 或 v6-wild）。"
          };
        }
        return {
          id: "v6",
          isAuto: true,
          shortNote: "忠實致敬／完整單曲／Extend 建議主用 v6 精準定稿；鎖定同一份歌詞與 Variety = 0，聽完 2 個 take 再一次只改一個變因。"
        };
      }

      function updateSunoPackModelTip() {
        if (!els.sunoPackModelTip) return;
        const m = resolveRecommendedSunoModel();
        const tag = m.isAuto ? "自動推薦" : "手動指定";
        els.sunoPackModelTip.innerHTML = `型號及滑桿僅供參考，請以平台顯示為準。<strong>${tag}模型：${escapeHtml(m.id)}</strong> — ${escapeHtml(m.shortNote)}`;
      }

      function getKeyColorHint(data) {
        const keyRaw = String(data?.track_overview?.estimated_key || "").toLowerCase();
        const bpm = Number(data?.track_overview?.estimated_bpm)
        if(!bpm)return keyRaw.includes('minor')?'minor-key color':keyRaw.includes('major')?'major-key color':'cohesive tonal center';
        if (keyRaw.includes("minor")) {
          return bpm >= 112 ? "driving minor-key tension" : "bittersweet minor-key tension";
        }
        if (keyRaw.includes("major")) {
          return bpm >= 112 ? "bright energetic major lift" : "warm hopeful major lift";
        }
        return "cohesive tonal center matching the emotional arc";
      }

      function suggestProgressionSentence(data) {
        const ov = data?.track_overview || {};
        const secs = Array.isArray(data?.sections) ? data.sections : [];
        const insts = Array.isArray(data?.instrumentation?.core_instruments) ? data.instrumentation.core_instruments : [];
        const modelTag = String(data?.api_tier_context?.selected_model_id || "");
        const isOffline = isOfflineDspModelId(modelTag);
        const adapt = state.sunoPackAdapt;

        const hasPre = secs.some((s) => /pre-chorus/i.test(String(s.label || "")));
        const hasBridge = secs.some((s) => /bridge|breakdown/i.test(String(s.label || "")));
        const peakSec = secs.reduce((best, cur) => ((Number(cur?.energy_level) || 0) > (Number(best?.energy_level) || 0) ? cur : best), secs[0] || null);
        const lowEnergyPeak = peakSec && (Number(peakSec.energy_level) || 0) <= 6;

        const leadInst = (!isOffline && adapt === "faithful" && insts[0]?.name_en)
          ? String(insts[0].name_en).toLowerCase()
          : "";
        const secondInst = (!isOffline && adapt === "faithful" && insts[1]?.name_en)
          ? String(insts[1].name_en).toLowerCase()
          : "";

        const openPhrase = leadInst
          ? `Starts stripped-back on ${leadInst}`
          : (Number(ov.estimated_bpm) || 85) >= 115
            ? "Starts with a tight rhythmic pulse"
            : "Starts stripped-back and intimate";

        const buildPhrase = hasPre
          ? (secondInst ? `builds tension with ${secondInst} through the pre-chorus` : "builds rhythmic tension through the pre-chorus")
          : "gradually layers rhythm and warmth into the chorus";

        const bridgePhrase = hasBridge ? ", pulls back briefly at the bridge," : "";
        const peakPhrase = lowEnergyPeak
          ? "opens into a warm fuller final chorus"
          : (adapt === "crossover" || adapt === "spirit")
            ? "lifts into a wide dynamic final chorus"
            : "soars into a wide emotionally charged final chorus";

        return `${openPhrase}, ${buildPhrase}${bridgePhrase} and ${peakPhrase} before a clean, resolved ending.`;
      }
export { SUNO_POV_DEFS, USER_LYRICS_VOCAL_TAGS, USER_LYRICS_VOCAL_GENDER, detectUserLyricsLanguage, parseUserLyricsBlocks, sanitizeDeltaCue, buildLocalAutoTaggedSunoResult, syncLyricModeUI, updateUserLyricsStatsUI, resolveSunoPackLanguage, resolveRecommendedSunoModel, updateSunoPackModelTip, getKeyColorHint, suggestProgressionSentence };
