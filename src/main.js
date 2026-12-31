import {installCalibration} from './calibration.js';
import {installStudio} from './studio.js';
import {initialize,storage} from './database.js';
import { STORAGE_KEY } from './config.js';
import { els, state, remoteFileCache } from './state.js';
import { showToast, copyText } from './utils.js';
import { loadState, saveState } from './preferences.js';
import { updateTokenShield, updateModelHint, updateRouteBadge, syncTierUI } from './routing.js';
import { installControls } from './review.js';
import { deleteFromFilesApi } from './network.js';
import { updateSunoPackPreview, getFidelityUserLyricsContext, updateFidelityPromptUI } from './suno.js';
import { refreshBenchPatchPreview, handleSunoEvalFileChosen } from './benchmark.js';
import { updateNotebookAlchemyModeUI } from './notebook.js';
import { generateExportedPrompt } from './alchemy.js';
import { syncExpandPageBar, expandPageDashboard, collapsePageDashboard } from './dashboard.js';
import { bindEvents } from './events.js';
document.addEventListener("change", (e) => {
        const fidUlChk = e.target.closest("#fidelityIncludeUserLyricsChk");
        if (fidUlChk) {
          state.fidelityIncludeUserLyrics = Boolean(fidUlChk.checked);
          updateFidelityPromptUI();
          const ctx = getFidelityUserLyricsContext();
          if (ctx.checked && !ctx.hasLyrics) {
            showToast("已勾選帶入現成歌詞；請先點右側「前往編輯現成歌詞」貼上內容");
          } else if (ctx.active) {
            showToast(`已將現成歌詞帶入高還原 Prompt（${ctx.isPolish ? "輕修對拍 85%+" : "100% 逐字鎖定"}）`);
          } else {
            showToast("已取消帶入現成歌詞（恢復依原曲音樂架構重寫）");
          }
          return;
        }
        const evalInput = e.target.closest("#sunoEvalFileInput");
        if (evalInput && evalInput.files?.[0]) {
          const f = evalInput.files[0];
          evalInput.value = "";
          handleSunoEvalFileChosen(f);
        }
      });

      document.addEventListener("input", (e) => {
        if (e.target && e.target.id === "benchR1StylesInput") {
          state.sunoEvalRound1Styles = e.target.value;
          refreshBenchPatchPreview();
        } else if (e.target && e.target.id === "benchSubjNoteInput") {
          state.sunoEvalSubjNote = e.target.value;
          refreshBenchPatchPreview();
        }
      });

      function openManualModal() {
        if (!els.manualModal) return;
        els.manualModal.classList.remove("hidden");
        document.body.style.overflow = "hidden";
        if (els.manualBody) els.manualBody.scrollTop = 0;
        if (els.closeManualBtn) els.closeManualBtn.focus();
      }

      function closeManualModal() {
        if (!els.manualModal || els.manualModal.classList.contains("hidden")) return;
        els.manualModal.classList.add("hidden");
        document.body.style.overflow = "";
        if (els.openManualBtn) els.openManualBtn.focus();
      }

      function switchManualTab(tabKey) {
        if (!els.manualTabBtns || !els.manualSecs) return;
        els.manualTabBtns.forEach((b) => {
          b.classList.toggle("active", b.getAttribute("data-manual-tab") === tabKey);
        });
        els.manualSecs.forEach((sec) => {
          const show = tabKey === "all" || sec.getAttribute("data-manual-sec") === tabKey;
          sec.classList.toggle("hidden", !show);
        });
        if (els.manualBody) els.manualBody.scrollTop = 0;
      }

      if (els.openManualBtn) els.openManualBtn.addEventListener("click", openManualModal);
      if (els.closeManualBtn) els.closeManualBtn.addEventListener("click", closeManualModal);
      if (els.closeManualFooterBtn) els.closeManualFooterBtn.addEventListener("click", closeManualModal);
      if (els.manualModal) {
        els.manualModal.addEventListener("click", (e) => {
          if (e.target === els.manualModal) closeManualModal();
        });
      }
      if (els.manualTabBtns) {
        els.manualTabBtns.forEach((btn) => {
          btn.addEventListener("click", () => {
            switchManualTab(btn.getAttribute("data-manual-tab") || "all");
          });
        });
      }
      if (els.copyManualBtn) {
        els.copyManualBtn.addEventListener("click", () => {
          if (!els.manualBody) return;
          const prevHidden = els.manualSecs.filter((s) => s.classList.contains("hidden"));
          prevHidden.forEach((s) => s.classList.remove("hidden"));
          const txt = els.manualBody.innerText.trim();
          prevHidden.forEach((s) => s.classList.add("hidden"));
          copyText(txt, "已複製完整操作手冊文字");
        });
      }
      function openOfflineModal() {
        if (!els.offlineModal) return;
        if (els.offlineModalError) {
          els.offlineModalError.classList.add("hidden");
          els.offlineModalError.innerHTML = "";
        }
        generateExportedPrompt();
        els.offlineModal.classList.remove("hidden");
        document.body.style.overflow = "hidden";
        if (els.offlineModalBody) els.offlineModalBody.scrollTop = 0;
        if (els.closeOfflineModalBtn) els.closeOfflineModalBtn.focus();
      }

      function closeOfflineModal(restoreFocus = true) {
        if (!els.offlineModal || els.offlineModal.classList.contains("hidden")) return;
        els.offlineModal.classList.add("hidden");
        if (!els.manualModal || els.manualModal.classList.contains("hidden")) {
          document.body.style.overflow = "";
        }
        if (restoreFocus && els.openOfflineModalBtn) els.openOfflineModalBtn.focus();
      }

      if (els.openOfflineModalBtn) els.openOfflineModalBtn.addEventListener("click", openOfflineModal);
      if (els.closeOfflineModalBtn) els.closeOfflineModalBtn.addEventListener("click", () => closeOfflineModal(true));
      if (els.closeOfflineModalFooterBtn) els.closeOfflineModalFooterBtn.addEventListener("click", () => closeOfflineModal(true));
      if (els.offlineModal) {
        els.offlineModal.addEventListener("click", (e) => {
          if (e.target === els.offlineModal) closeOfflineModal(true);
        });
      }
      if (els.modalUploadJsonTriggerBtn && els.importJsonFileInput) {
        els.modalUploadJsonTriggerBtn.addEventListener("click", () => {
          els.importJsonFileInput.click();
        });
      }

      document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        if (els.offlineModal && !els.offlineModal.classList.contains("hidden")) {
          closeOfflineModal(true);
          return;
        }
        if (els.manualModal && !els.manualModal.classList.contains("hidden")) {
          closeManualModal();
        }
      });

      if (els.expandPageBtn) {
        els.expandPageBtn.addEventListener("click", () => {
          expandPageDashboard(true);
          showToast("已展開頁面");
        });
      }
      if (els.collapsePageBtn) {
        els.collapsePageBtn.addEventListener("click", collapsePageDashboard);
      }
      document.addEventListener("click", (e) => {
        if (e.target.closest('[data-action="switch-smart-montage"]')) {
          state.scope = "smart_ssm_montage";
          if (els.scopeSelect) els.scopeSelect.value = "smart_ssm_montage";
          if (els.sliceRangeField) els.sliceRangeField.classList.add("hidden");
          if (els.paidFastPrepField) els.paidFastPrepField.classList.add("hidden");
          saveState();
          updateModelHint();
          updateRouteBadge();
          showToast("已切換為 SSM 智慧精華拼貼（自動去重複段省 Token）");
          return;
        }
        const recModelBtn = e.target.closest('[data-action="switch-recommended-model"]');
        if (recModelBtn) {
          const tgtModel = recModelBtn.getAttribute("data-model-id");
          if (tgtModel && els.modelSelect) {
            state.modelId = tgtModel;
            els.modelSelect.value = tgtModel;
            saveState();
            updateModelHint();
            updateNotebookAlchemyModeUI();
            showToast(`已切換至智慧推薦模型：${tgtModel}`);
          }
          return;
        }
        if (e.target.closest('[data-action="clear-remote-files"]')) {
          const apiKey = state.apiKey.trim();
          const entries = Array.from(remoteFileCache.values());
          remoteFileCache.clear();
          updateTokenShield();
          if (apiKey && entries.length) {
            Promise.all(entries.map((item) => deleteFromFilesApi(item.name, apiKey))).catch(() => {});
          }
          showToast(`已清除 ${entries.length} 筆雲端 Files API 暫存檔`);
          return;
        }
        if (e.target.closest('[data-action="quick-upload-json"]')) {
          if (els.importJsonFileInput) els.importJsonFileInput.click();
          return;
        }
        if (e.target.closest('[data-action="jump-tab-suno"]')) {
          els.tabButtons.forEach((b) => b.classList.toggle("active", b.dataset.tab === "suno"));
          document.querySelectorAll(".tab-pane").forEach((pane) => {
            pane.classList.toggle("active", pane.id === "tab-suno");
          });
          return;
        }
        if (e.target.closest('[data-action="quick-load-demo"]')) {
          els.loadDemoBtn.click();return;
          
        }
      });

async function start(){
      document.body.inert=true;
      await initialize();
      await installCalibration();
      loadState();
      syncTierUI();
      bindEvents();
      installControls();installStudio();
      syncExpandPageBar();

      /* ========================
         v52-r18：現成歌詞配樂區 — 7 套 Suno 常用段落音樂架構下拉選單
      ======================== */
      const SUNO_SKELETON_PRESETS = {
          standard_skeleton: {
            label: "套用標準音樂架構",
            text: [
              "[Intro | soft ambient opening]",
              "",
              "[Verse 1 | intimate close-mic vocal, sparse chords]",
              "（第 1 段主歌：交代時間、場景與物件）",
              "",
              "[Pre-Chorus | rising tension, gentle build]",
              "（導歌：蓄力鋪陳情緒）",
              "",
              "[Chorus | full band lift, wide harmonies]",
              "（副歌：核心 Hook 記憶句）",
              "",
              "[Verse 2 | tighter groove, arrangement builds]",
              "（第 2 段主歌：推動劇情或空間進展）",
              "",
              "[Bridge | drums drop out, sparse contrast]",
              "（橋段：轉折與視角翻轉）",
              "",
              "[Final Chorus | emotional peak, wide harmonies]",
              "（最終副歌：最高張力收束）",
              "",
              "[Outro | fade out]",
              "[End]"
            ].join("\n")
          },
        pop_rock_std: {
          label: "標準流行／搖滾音樂架構",
          text: [
            "[Intro]", "", "[Verse 1]", "", "[Pre-Chorus]", "", "[Chorus]", "",
            "[Verse 2]", "", "[Pre-Chorus]", "", "[Chorus]", "", "[Bridge]", "",
            "[Chorus]", "", "[Outro]"
          ].join("\n")
        },
        epic_lift: {
          label: "完整拉高版（抒情／電影感／大合唱）",
          text: [
            "[Intro]", "", "[Verse 1]", "", "[Pre-Chorus]", "", "[Chorus]", "",
            "[Verse 2]", "", "[Bridge]", "", "[Final Chorus]", "", "[Outro]", "[Fade Out]"
          ].join("\n")
        },
        ballad: {
          label: "抒情歌／Ballad",
          text: [
            "[Intro]", "", "[Verse 1]", "", "[Chorus]", "", "[Verse 2]", "",
            "[Chorus]", "", "[Bridge]", "", "[Final Chorus]", "", "[Outro]"
          ].join("\n")
        },
        rock_solo: {
          label: "搖滾／樂團（加獨奏）",
          text: [
            "[Intro]", "", "[Verse 1]", "", "[Pre-Chorus]", "", "[Chorus]", "",
            "[Verse 2]", "", "[Chorus]", "", "[Guitar Solo]", "", "[Bridge]", "",
            "[Final Chorus]", "", "[Outro]"
          ].join("\n")
        },
        hiphop_trap: {
          label: "嘻哈／饒舌／Trap",
          text: [
            "[Intro]", "", "[Verse 1]", "", "[Hook]", "", "[Verse 2]", "",
            "[Hook]", "", "[Breakdown]", "", "[Final Hook]", "", "[Outro]"
          ].join("\n")
        },
        edm_drop: {
          label: "電音／舞曲（Build & Drop）",
          text: [
            "[Intro]", "", "[Build-up]", "", "[Drop]", "", "[Verse]", "",
            "[Build-up]", "", "[Drop]", "", "[Breakdown]", "", "[Final Drop]", "", "[Outro]"
          ].join("\n")
        },
        short_demo: {
          label: "短影音／Demo 精簡版",
          text: [
            "[Intro]", "", "[Verse 1]", "", "[Chorus]", "", "[Verse 2]", "",
            "[Chorus]", "", "[Outro]"
          ].join("\n")
        }
      };

      const sunoSkeletonSelect = document.getElementById("sunoSkeletonSelect");
      const reapplySkeletonBtn = document.getElementById("reapplySkeletonBtn");

      function readSavedSkeletonKey() {
        try {
          const raw = storage.getItem(STORAGE_KEY);
          const parsed = raw ? JSON.parse(raw) : null;
          return parsed && typeof parsed.sunoSkeletonPreset === "string" ? parsed.sunoSkeletonPreset : "";
        } catch {
          return "";
        }
      }

      function persistSkeletonKey(key) {
        state.sunoSkeletonPreset = key || "";
        try {
          const raw = storage.getItem(STORAGE_KEY);
          const parsed = raw ? JSON.parse(raw) : {};
          parsed.sunoSkeletonPreset = state.sunoSkeletonPreset;
          storage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        } catch {
          saveState();
        }
      }

      function syncReapplySkeletonBtn() {
        if (!reapplySkeletonBtn || !sunoSkeletonSelect) return;
        const activeKey = sunoSkeletonSelect.value;
        reapplySkeletonBtn.disabled = !(activeKey && SUNO_SKELETON_PRESETS[activeKey]);
      }

      function parseLyricsToTextBlocks(raw) {
        // 移除舊的純標籤行，保留所有歌詞本文，並以空行分段
        const normalized = String(raw || "").replace(/\r\n?/g, "\n");
        const rawBlocks = normalized.split(/\n\s*\n+/);
        const blocks = [];
        for (const blk of rawBlocks) {
          const lines = blk
            .split("\n")
            .map((line) => line.trimEnd())
            .filter((line) => {
              const t = line.trim();
              if (!t) return false;
              // 略過純 [Section] 或 [Section | ...] 標籤行
              if (/^\[[^\]]+\]$/.test(t)) return false;
              return true;
            });
          if (lines.length > 0) {
            blocks.push(lines.join("\n"));
          }
        }
        return blocks;
      }

      function getSkeletonSequenceString(key) {
        const preset = SUNO_SKELETON_PRESETS[key];
        if (!preset) return "";
        return preset.text
          .split("\n")
          .map((s) => s.trim())
          .filter((s) => /^\[[^\]]+\]$/.test(s))
          .join(" → ");
      }

      function applySkeletonPreset(key, { isReapply = false } = {}) {
        const preset = SUNO_SKELETON_PRESETS[key];
        if (!preset) return false;

        // v52-r23：不修改「貼上你的現成歌詞」輸入框，僅記錄指定音樂架構並交由 ChatGPT / Gemini 處理
        persistSkeletonKey(key);
        if (sunoSkeletonSelect) sunoSkeletonSelect.value = key;
        syncReapplySkeletonBtn();
        if (typeof updateSunoPackPreview === "function") updateSunoPackPreview();
        const seq = getSkeletonSequenceString(key);
        showToast(`${isReapply ? "已重新指定段落音樂架構" : "已指定段落音樂架構"}給 AI：${preset.label}（原詞保留不變）`);
        if (seq && els.sunoPackStats) {
          els.sunoPackStats.title = `指定音樂架構：${seq}`;
        }
        return true;
      }

      if (sunoSkeletonSelect) {
        const savedKey = readSavedSkeletonKey();
        if (savedKey && SUNO_SKELETON_PRESETS[savedKey]) {
          state.sunoSkeletonPreset = savedKey;
          sunoSkeletonSelect.value = savedKey;
        }
        syncReapplySkeletonBtn();

        sunoSkeletonSelect.addEventListener("change", () => {
          const key = sunoSkeletonSelect.value;
          if (!key || !SUNO_SKELETON_PRESETS[key]) {
            syncReapplySkeletonBtn();
            return;
          }
          applySkeletonPreset(key, { isReapply: false });
        });
      }

      if (reapplySkeletonBtn && sunoSkeletonSelect) {
        reapplySkeletonBtn.addEventListener("click", () => {
          const key = sunoSkeletonSelect.value || state.sunoSkeletonPreset || "";
          if (!key || !SUNO_SKELETON_PRESETS[key]) {
            syncReapplySkeletonBtn();
            return;
          }
          applySkeletonPreset(key, { isReapply: true });
        });
      }
}
start().catch(e=>{document.getElementById('dbState').textContent="啟動失敗："+e.message;console.error(e)}).finally(()=>{document.body.inert=false});
export { closeOfflineModal };
import './creator.js';
