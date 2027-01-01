import {storage} from './database.js';
import { STORAGE_KEY, NOTEBOOK_STORAGE_KEY, API_TIER_OPTIONS } from './config.js';
import { state } from './state.js';
import { fmtMMSS, showToast } from './utils.js';
/* ========================
         6. localStorage 狀態同步
      ======================== */
      function loadState() {
        try {
          const raw = storage.getItem(STORAGE_KEY);
          
          const saved = JSON.parse(raw||"{}");state.studioPro=saved.studioPro===true;
          if (["warm_sand", "starry_dark", "high_contrast"].includes(saved.theme)) state.theme = saved.theme;
          if (API_TIER_OPTIONS[saved.tier]) state.tier = saved.tier;
          if (typeof saved.modelId === "string" && saved.modelId) state.modelId = saved.modelId;
          if (typeof saved.rememberKey === "boolean") state.rememberKey = saved.keyConsentV2 === true;
          if (typeof saved.autoDeleteRemoteFile === "boolean") state.autoDeleteRemoteFile = saved.autoDeleteRemoteFile;
          if (typeof saved.reuseRemoteFile === "boolean") state.reuseRemoteFile = saved.reuseRemoteFile;
          if (typeof saved.paidFastPrep === "boolean") state.paidFastPrep = saved.paidFastPrep;
          if (["full_track", "smart_ssm_montage", "sliced_highlight_segment"].includes(saved.scope)) state.scope = saved.scope;
          if (Number.isFinite(saved.sliceStart)) state.sliceStart = saved.sliceStart;
          if (Number.isFinite(saved.sliceEnd)) state.sliceEnd = saved.sliceEnd;
          if (typeof saved.localTrim === "boolean") state.localTrim = saved.localTrim;
          if (state.rememberKey && typeof saved.apiKey === "string") state.apiKey = saved.apiKey;
          if (typeof saved.offLang === "string") state.offLang = saved.offLang;
          if (typeof saved.offVocal === "string") state.offVocal = saved.offVocal;
          if (typeof saved.offGenre === "string") state.offGenre = saved.offGenre;
          if (["both", "chatgpt", "gemini"].includes(saved.sunoPackTarget)) state.sunoPackTarget = saved.sunoPackTarget;
          if (["auto", "zh-TW", "nan-TW", "en", "ko", "ja", "instrumental"].includes(saved.sunoPackLang)) state.sunoPackLang = saved.sunoPackLang;
          if (["single", "extend", "abc"].includes(saved.sunoPackMode)) state.sunoPackMode = saved.sunoPackMode;
          if (["faithful", "crossover", "spirit"].includes(saved.sunoPackAdapt)) state.sunoPackAdapt = saved.sunoPackAdapt;
          if (["auto", "first", "second", "duet", "third"].includes(saved.sunoPackPov)) state.sunoPackPov = saved.sunoPackPov;
          if (["auto", "v6", "v6-wild", "v6-mini"].includes(saved.sunoPackModel)) state.sunoPackModel = saved.sunoPackModel;
          if (typeof saved.sunoPackTheme === "string") state.sunoPackTheme = saved.sunoPackTheme;
          if (typeof saved.sunoPackArc === "string") state.sunoPackArc = saved.sunoPackArc;
          if (typeof saved.sunoPackStyleNote === "string") state.sunoPackStyleNote = saved.sunoPackStyleNote;
          if (typeof saved.sunoPackProgression === "string") state.sunoPackProgression = saved.sunoPackProgression;
          if (typeof saved.sunoPackCliche === "string") {
            state.sunoPackCliche = Number(saved.sunoPackClicheVer) >= 5234
              ? saved.sunoPackCliche
              : saved.sunoPackCliche.split(/[,，、]/).map((s) => s.trim()).filter((s) => s && s !== "治癒").join(", ");
          }
          if (typeof saved.sunoPackSinglePassAlchemy === "boolean") state.sunoPackSinglePassAlchemy = saved.sunoPackSinglePassAlchemy;
          if (Number(saved.sunoPackFlagsVer) >= 5233) {
            if (typeof saved.sunoPackIncludeProg === "boolean") state.sunoPackIncludeProg = saved.sunoPackIncludeProg;
            if (typeof saved.sunoPackVisual === "boolean") state.sunoPackVisual = saved.sunoPackVisual;
            if (typeof saved.sunoPackMv === "boolean") state.sunoPackMv = saved.sunoPackMv;
            if (typeof saved.sunoPackCompact === "boolean") state.sunoPackCompact = saved.sunoPackCompact;
          }
          if (["ai_write", "user_locked", "user_polish"].includes(saved.sunoPackLyricMode)) state.sunoPackLyricMode = saved.sunoPackLyricMode;
          if (typeof saved.userLyricsTitle === "string") state.userLyricsTitle = saved.userLyricsTitle;
          if (typeof saved.userLyricsVocal === "string") state.userLyricsVocal = saved.userLyricsVocal;
          if (typeof saved.userLyricsText === "string") state.userLyricsText = saved.userLyricsText;
          if (typeof saved.userLyricsKeepTags === "boolean") state.userLyricsKeepTags = saved.userLyricsKeepTags;
          if (typeof saved.userLyricsAddIntroOutro === "boolean") state.userLyricsAddIntroOutro = saved.userLyricsAddIntroOutro;
          if (["both", "chatgpt", "gemini"].includes(saved.fidelityPromptTarget)) state.fidelityPromptTarget = saved.fidelityPromptTarget;
          state.nbGrounded = true;
          if (typeof saved.nbOpen === "boolean") state.nbOpen = saved.nbOpen;
          if (typeof saved.nbStage1Dir === "string") state.nbStage1Dir = saved.nbStage1Dir;
          if (typeof saved.nbStage2Dir === "string") state.nbStage2Dir = saved.nbStage2Dir;
          if (typeof saved.nbAlchemyQuery === "string") state.nbAlchemyQuery = saved.nbAlchemyQuery;
          if (typeof saved.nbAlchemyRefine === "boolean") state.nbAlchemyRefine = saved.nbAlchemyRefine;
          if (Number(saved.nbAlchemyFmtVer) >= 47 && ["text", "json", "dual"].includes(saved.nbAlchemyOutputFmt)) state.nbAlchemyOutputFmt = saved.nbAlchemyOutputFmt;
        } catch {
          // 忽略損壞的 localStorage 資料
        }
        try {
          const nbRaw = storage.getItem(NOTEBOOK_STORAGE_KEY);
          if (nbRaw) {
            const nbSaved = JSON.parse(nbRaw);
            if (Array.isArray(nbSaved)) {
              state.nbSources = nbSaved
                .filter((s) => s && ((s.kind === "attachment" && (s.fileName || s.title)) || (typeof s.content === "string" && s.content.trim())))
                .map((s, idx) => ({
                  id: String(s.id || `nb_${Date.now()}_${idx}`),
                  kind: s.kind === "attachment" ? "attachment" : "text",
                  title: String(s.title || `靈感素材 #${idx + 1}`),
                  role: ["story", "hook", "vocab", "contrast", "draft"].includes(s.role) ? s.role : "story",
                  content: String(s.content || ""),
                  fileName: s.fileName ? String(s.fileName) : "",
                  fileExt: s.fileExt ? String(s.fileExt) : "",
                  fileSize: Number(s.fileSize) || 0,
                  enabled: s.enabled !== false,
                  origin: String(s.origin || (s.kind === "attachment" ? "附件" : "手動")),
                  createdAt: Number(s.createdAt) || Date.now()
                }));
            }
          }
        } catch {
          // 忽略損壞的素材本 localStorage 資料
        }
      }

      function saveState() {
        try {
          const payload = {
            theme: state.theme,studioPro:!!state.studioPro,
            tier: state.tier,
            modelId: state.modelId,
            rememberKey: state.rememberKey,
            autoDeleteRemoteFile: state.autoDeleteRemoteFile,
            reuseRemoteFile: state.reuseRemoteFile,
            paidFastPrep: state.paidFastPrep,
            scope: state.scope,
            sliceStart: state.sliceStart,
            sliceEnd: state.sliceEnd,
            localTrim: state.localTrim,
            keyConsentV2: state.rememberKey, apiKey: state.rememberKey ? state.apiKey : "",
            offLang: state.offLang,
            offVocal: state.offVocal,
            offGenre: state.offGenre,
            sunoPackTarget: state.sunoPackTarget,
            sunoPackLang: state.sunoPackLang,
            sunoPackMode: state.sunoPackMode,
            sunoPackAdapt: state.sunoPackAdapt,
            sunoPackPov: state.sunoPackPov,
            sunoPackModel: state.sunoPackModel,
            sunoPackTheme: state.sunoPackTheme,
            sunoPackArc: state.sunoPackArc,
            sunoPackStyleNote: state.sunoPackStyleNote,
            sunoPackProgression: state.sunoPackProgression,
            sunoPackCliche: state.sunoPackCliche,
            sunoPackSinglePassAlchemy: state.sunoPackSinglePassAlchemy,
            sunoPackIncludeProg: state.sunoPackIncludeProg,
            sunoPackVisual: state.sunoPackVisual,
            sunoPackMv: state.sunoPackMv,
            sunoPackCompact: state.sunoPackCompact,
            sunoPackLyricMode: state.sunoPackLyricMode,
            userLyricsTitle: state.userLyricsTitle,
            userLyricsVocal: state.userLyricsVocal,
            userLyricsText: (state.userLyricsText || ""),
            userLyricsKeepTags: state.userLyricsKeepTags,
            userLyricsAddIntroOutro: state.userLyricsAddIntroOutro,
            fidelityPromptTarget: state.fidelityPromptTarget,
            nbGrounded: state.nbGrounded,
            nbOpen: state.nbOpen,
            nbStage1Dir: state.nbStage1Dir,
            nbStage2Dir: state.nbStage2Dir,
            nbAlchemyQuery: state.nbAlchemyQuery,
            nbAlchemyRefine: state.nbAlchemyRefine,
            nbAlchemyOutputFmt: state.nbAlchemyOutputFmt,
            sunoSkeletonPreset:state.sunoSkeletonPreset, nbAlchemyFmtVer: 47,
            sunoPackFlagsVer: 5233,
            sunoPackClicheVer: 5234
          };
          storage.setItem(STORAGE_KEY, JSON.stringify(payload));
        } catch {
          showToast("儲存失敗，請先下載備份再離開");
        }
      }

      function saveNotebookSources(onError) {
        try {
          let ok=true;
          storage.setItem(NOTEBOOK_STORAGE_KEY, JSON.stringify(state.nbSources),()=>{
            ok=false;onError?.();showToast("素材尚未保存，請匯出素材本備份");
          });
          return ok;
        } catch {
          showToast("瀏覽器儲存空間已滿，建議點「匯出素材本 .json」備份並精簡長素材");
          return false;
        }
      }

      /* ========================
         7. UI 更新與動態模型 / 隱私警示
      ======================== */
      // SSM 智慧精華拼貼規劃器：自動依重複群組與段落角色去重，保留全曲每一段獨一無二的編曲精華（目標 ~75–92 秒）
      function planSmartSsmMontage(localMeta, targetMaxSec = 90) {
        if (!localMeta || !localMeta.durationSec) return null;
        const fullDur = Math.max(1, Number(localMeta.durationSec) || 0);
        const secs = Array.isArray(localMeta.sections) ? localMeta.sections : [];
        if (fullDur <= targetMaxSec + 8 || secs.length <= 2) {
          return {
            needed: false,
            origDurationSec: fullDur,
            totalMontageSec: fullDur,
            savedPct: 0,
            segments: [{ origStart: 0, origEnd: fullDur, montageStart: 0, montageEnd: fullDur, label: "Full", repeatGroup: "A" }],
            mapLine: `M00:00-${fmtMMSS(fullDur)}<=O00:00-${fmtMMSS(fullDur)}[Full]`
          };
        }

        const capByLabel = {
          Intro: 10,
          Verse: 18,
          "Pre-Chorus": 12,
          Chorus: 20,
          "Post-Chorus": 10,
          Interlude: 10,
          Bridge: 16,
          "Instrumental Solo": 15,
          Breakdown: 12,
          Rap: 18,
          "Final Chorus": 16,
          Outro: 11
        };

        const picked = [];
        const seenGroups = new Set();
        const seenLabels = new Set();

        secs.forEach((s, idx) => {
          const isFirst = idx === 0;
          const isLast = idx === secs.length - 1;
          const grp = s.repeat_group || `G${idx}`;
          const lbl = s.label || "Verse";
          const isImportantNew = !seenGroups.has(grp) || !seenLabels.has(lbl) || lbl === "Bridge" || lbl === "Instrumental Solo" || lbl === "Final Chorus" || isFirst || isLast;
          if (!isImportantNew) return;
          // 避免同群組的重複 Verse / Chorus 被重複選入（但保留 Final Chorus 若有轉調或高潮）
          if (seenGroups.has(grp) && lbl !== "Final Chorus" && !isFirst && !isLast) return;
          if (lbl === "Final Chorus" && seenLabels.has("Chorus") && !s.is_key_shift && secs.length >= 6 && !isLast) return;

          seenGroups.add(grp);
          seenLabels.add(lbl);
          const s0 = Math.max(0, Number(s.start_sec) || 0);
          const s1 = Math.min(fullDur, Math.max(s0 + 2, Number(s.end_sec) || s0 + 10));
          const rawLen = s1 - s0;
          const cap = capByLabel[lbl] || 15;
          // Outro 取尾端，其餘取段落開頭精華
          const takeDur = Math.min(rawLen, cap);
          const clipStart = lbl === "Outro" ? Math.max(s0, s1 - takeDur) : s0;
          const clipEnd = Math.min(s1, clipStart + takeDur);
          picked.push({
            order: idx,
            origStart: Math.round(clipStart),
            origEnd: Math.round(clipEnd),
            label: lbl,
            repeatGroup: grp
          });
        });

        // 若總長仍超出目標上限，等比例收斂較長段落（每段至少保留 7 秒）
        const sumDur = () => picked.reduce((acc, p) => acc + Math.max(1, p.origEnd - p.origStart), 0);
        let guard = 0;
        while (sumDur() > targetMaxSec && guard < 24) {
          guard++;
          let longest = null;
          for (const p of picked) {
            if ((p.origEnd - p.origStart) > 8 && (!longest || (p.origEnd - p.origStart) > (longest.origEnd - longest.origStart))) {
              longest = p;
            }
          }
          if (!longest) break;
          if (longest.label === "Outro") longest.origStart += 2;
          else longest.origEnd -= 2;
        }

        picked.sort((a, b) => a.origStart - b.origStart);
        let cursor = 0;
        const gapSec = 0.25;
        const segments = picked.map((p, idx) => {
          const d = Math.max(2, p.origEnd - p.origStart);
          const mStart = cursor;
          const mEnd = mStart + d;
          cursor = mEnd + (idx < picked.length - 1 ? gapSec : 0);
          return {
            origStart: p.origStart,
            origEnd: p.origEnd,
            montageStart: Number(mStart.toFixed(2)),
            montageEnd: Number(mEnd.toFixed(2)),
            label: p.label,
            repeatGroup: p.repeatGroup
          };
        });
        const totalMontageSec = Math.max(1, Math.round(cursor));
        const savedPct = Math.max(0, Math.round(((fullDur - totalMontageSec) / Math.max(1, fullDur)) * 100));
        const mapLine = segments
          .map((g) => `M${fmtMMSS(g.montageStart)}-${fmtMMSS(g.montageEnd)}<=O${fmtMMSS(g.origStart)}-${fmtMMSS(g.origEnd)}[${g.label}]`)
          .join(";");

        return {
          needed: savedPct >= 12,
          origDurationSec: fullDur,
          totalMontageSec,
          savedPct,
          segments,
          mapLine
        };
      }
export { loadState, saveState, saveNotebookSources, planSmartSsmMontage };
