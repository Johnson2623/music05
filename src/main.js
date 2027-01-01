import {installDemo56} from "./demo56.js"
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
import {open52} from './web52.js';
import { syncExpandPageBar, expandPageDashboard, collapsePageDashboard } from './dashboard.js';
import { bindEvents } from './events.js';
document.addEventListener('click',e=>{
  if(e.target.closest('[data-tier]'))queueMicrotask(updateFidelityPromptUI)
})
document.addEventListener("change", (e) => {
        if(e.target===els.modelSelect)queueMicrotask(updateFidelityPromptUI)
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
        if(e.target.id==='benchTarget54'){state.evalAbort54?.abort();state.evalTarget54=+e.target.value;return}
        const evalInput = e.target.closest("#sunoEvalFileInput");
        if (evalInput && evalInput.files?.[0]) {
          const f = evalInput.files[0];
          evalInput.value = "";
          handleSunoEvalFileChosen(f);
        }
      });

      document.addEventListener("input", (e) => {
        if(e.target.id==='benchExclude54'){
          state.evalExclude54=e.target.value
          refreshBenchPatchPreview()
        }else if (e.target && e.target.id === "benchR1StylesInput") {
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
        open52();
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
          document.getElementById('json52').click();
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
      installControls();installStudio();installDemo56();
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

      const worship54=[
        ['Contemporary Worship','Intro,Verse,Pre-Chorus,Chorus,Verse 2,Chorus,Bridge,Final Chorus,Outro'],
        ['Praise & Worship','Intro,Verse,Chorus,Interlude,Verse 2,Chorus,Bridge,Chorus,End'],
        ['Gospel Choir','Intro,Lead,Choir Response,Verse,Choir Response,Bridge,Choir Vamp,End'],
        ['Modern Hymn','Intro,Verse 1,Verse 2,Refrain,Verse 3,Final Refrain,Outro'],
        ['Acoustic Worship','Acoustic Intro,Verse,Chorus,Instrumental,Verse 2,Soft Chorus,Outro'],
        ['敬拜漸進高潮','Intro,Quiet Verse,Chorus,Build,Bridge,Full Chorus,Outro'],
        ['會眾大合唱','Intro,Lead,Call and Response,Unison Chorus,Bridge,Choir,Final Chorus,End'],
        ['自由敬拜延伸段','Intro,Verse,Chorus,Instrumental,Free Worship,Vamp,Refrain,Outro']
      ]
      const select=document.getElementById('sunoSkeletonSelect')
      const group=document.createElement('optgroup')
      group.label='3. 敬拜與讚美'
      worship54.forEach(([label,seq],i)=>{
        const key='worship_'+i
        SUNO_SKELETON_PRESETS[key]={label,text:seq.split(',').map(x=>'['+x+']').join('\n')}
        group.append(new Option(label,key))
      })
      select.append(group)
      const mirror=document.getElementById('packSkeleton54')
      mirror.replaceChildren(...Array.from(select.children,x=>x.cloneNode(true)))
      function choose54(key){
        const item=Object.hasOwn(SUNO_SKELETON_PRESETS,key)?SUNO_SKELETON_PRESETS[key]:null
        state.sunoSkeletonPreset=select.value=mirror.value=item?key:''
        state.skeleton54=item?{label:item.label,sequence:item.text.split('\n').filter(x=>/^\[.+\]$/.test(x)).join(' → ')}:null
        updateSunoPackPreview()
      }
      let saved=''
      try{saved=JSON.parse(storage.getItem(STORAGE_KEY)||'{}').sunoSkeletonPreset}catch{}
      choose54(saved)
      for(const control of [select,mirror])control.onchange=()=>{choose54(control.value);saveState();showToast(control.value?'指令已加入段落架構，原詞不變':'已恢復自動架構')}

}
start().catch(e=>{document.getElementById('dbState').textContent="啟動失敗："+e.message;console.error(e)}).finally(()=>{document.body.inert=false});
export { closeOfflineModal };
import './creator.js';
