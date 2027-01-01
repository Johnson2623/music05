import {analyzedFile} from './audioSource.js'
import {genres55} from './plan51.js'
import {referenceLabel,hasReference} from './pro55.js'
import {setCandidate} from './calibration.js';
import { $, els, state, copyStore } from './state.js';
import { fmtMMSS, showToast, hideStatus } from './utils.js';
import { yieldToUI } from './spectrum.js';
import { renderLocalAnalysisPreview } from './files.js';
import { buildOfflineSkeletonResult } from './offline.js';
import { syncExpandPageBar, renderEmptyDashboardPlaceholders, expandPageDashboard, renderResults } from './dashboard.js';
// 依檔案指紋執行完整非阻塞離線聲學分析
      const jobs={eval:0}; let activeScan, busy=false, invalidSound=false, sourceMeta, loop=null, taps=[];
      const exportsReady = ok => {
        for(const id of ['downloadJsonBtn','downloadCsvBtn','copyJsonBtn']) if($(id)) $(id).disabled=!ok;
      };
      function invalidate(){
        jobs.eval++;activeScan?.abort();
        state.abortCtrl?.abort();
        state.abortCtrl=null;
        els.abortBtn.classList.add("hidden");
        hideStatus();
        state.lastResult=null;
        document.dispatchEvent(new Event("studio-report"));
        sourceMeta=null;setCandidate(null);
        $("timelineEdit").classList.add("hidden");
        if(els.sunoPackPreviewArea)els.sunoPackPreviewArea.value="";
        if(els.pasteJsonInput)els.pasteJsonInput.value="";
        invalidSound=false;
        loop=null;taps=[];
        $("loopPlay").textContent="循環播放";
        for(const id of ["editTempo","editKey","editMeter","editGenre","exportedPromptArea"]) $(id).value="";
        $("reviewBox").classList.add("hidden");
        copyStore.length=0;
        renderEmptyDashboardPlaceholders();
        els.resultsSection.classList.add("hidden");
        syncExpandPageBar();
        exportsReady(false);
        finishScan("請選擇音檔");
      }
      function beginScan(){
        busy=true;
        $("scanNote").textContent="正在讀取與分析音檔…";
        $("stopScan").classList.remove("hidden");
        els.analyzeBtn.disabled=true;
      }
      function finishScan(msg="本機分析完成"){
        busy=false;
        if(state.tier==="no_key")els.analyzeBtn.textContent="選擇音檔";
        $("scanNote").textContent=msg;
        $("stopScan").classList.add("hidden");
        els.analyzeBtn.disabled=state.tier==="free_key" && Date.now()<state.cooldownUntil;
      }
      async function identify(file,signal){
        if(!crypto.subtle)return file.name+"|"+Date.now()+"|"+Math.random();
        if(file.size>150*1024*1024){
          const bytes=[];
          for(let i=0;i<file.size;i+=8388608){
            signal?.throwIfAborted();
            const chunk=await file.slice(i,i+8388608).arrayBuffer();
            bytes.push(...new Uint8Array(await crypto.subtle.digest("SHA-256",chunk)));
          }
          const digest=await crypto.subtle.digest("SHA-256",new Uint8Array(bytes));
          return "chunks-"+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
        }
        const hash=await crypto.subtle.digest("SHA-256",await file.arrayBuffer());
        return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
      }
      async function validateSound(buf,signal){
        const channels=Array.from({length:buf.numberOfChannels},(_,i)=>buf.getChannelData(i));
        let total=0,active=0;
        const step=Math.round(buf.sampleRate/10);
        for(let i=0;i<buf.length;i+=step){
          if(i%(step*300)===0){await yieldToUI();signal.throwIfAborted()}
          const end=Math.min(buf.length,i+step);
          let sum=0;
          for(const c of channels)for(let j=i;j<end;j++)sum+=c[j]*c[j];
          total+=sum;
          if(sum>1e-7*(end-i)*channels.length)active+=(end-i)/buf.sampleRate;
        }
        const db=10*Math.log10(total/(buf.length*channels.length));
        const quality=!total?"全曲靜音，請確認音檔":db < -65?"音量過低，請提高音量後重試":active<2.99?"有效聲音不足 3 秒，請換用較長片段":"";
        if(quality){if(signal===activeScan?.signal)invalidSound=true;throw Object.assign(new Error(quality),{quality})}
        if(active<buf.duration*.05)showToast("超過 95% 的片段接近靜音，請核對分析");
      }
      function beatsPerBar(meter){
        const m=String(meter).match(/(\d+)\s*\/\s*(\d+)/);
        return m && +m[2] ? +m[1]*4/+m[2]:4;
      }
      function prepareReview(meta){
        sourceMeta=meta;document.dispatchEvent(new Event("studio-update"));if(state.tier==="no_key")els.analyzeBtn.textContent="查看分析結果";
        $("reviewBox").classList.remove("hidden");
        $("loopA").value=0;$("loopB").value=Math.min(meta.durationSec,15);
        $("editTempo").placeholder="估計 "+meta.estBpm;
        const dur=meta.durationSec;
        $("scanNote").textContent="全曲已分析 · "+fmtMMSS(dur)+" · "+(meta.windows?.length||1)+" 個運算區段"+
          (meta.tempoConfidence<35?" · 速度待確認":"")+(meta.keyConfidence<35?" · 調性待確認":"");
      }
      function syncReview(data){
        const picker=$("partPicker");
        picker.replaceChildren();
        if(Array.isArray(data.sections))data.sections.forEach((part,i)=>picker.add(new Option((i+1)+" · "+part.label,i)));
        $("timelineEdit").classList.toggle("hidden",!picker.length);
        if(picker.length)loadPart(data);
        exportsReady(true);
        if(!state.file)$("scanNote").textContent="已載入報告或範例，未綁定音檔";
        else if(state.tier==="no_key")els.analyzeBtn.textContent="查看分析結果";
      }
      function loadPart(report){
        const part=report?.sections?.[$("partPicker").selectedIndex];
        if(!part)return;
        $("partStart").value=part.start_sec;
        $("partEnd").value=part.end_sec;
      }
      function installControls(){
        $("partPicker").onchange=()=>loadPart(state.lastResult);
        $("savePart").onclick=()=>{
          const i=$("partPicker").selectedIndex;
          if(i<0||!state.lastResult)return;
          const report=structuredClone(state.lastResult), parts=report.sections;
          const a=$("partStart").valueAsNumber,b=$("partEnd").valueAsNumber;
          const limit=Number(report.track_overview?.duration_sec)||Number(parts.at(-1).end_sec);
          if(!(a>=0 && b>a && b<=limit && (!i||a>=Number(parts[i-1].end_sec)) && (!parts[i+1]||b<=Number(parts[i+1].start_sec))))
            return showToast("起點須小於終點，且不可重疊或超出全曲");
          Object.assign(parts[i],{start_sec:a,end_sec:b,start_mmss:fmtMMSS(a),end_mmss:fmtMMSS(b),timing_edited:true});
          if(analyzedFile.has(state.lastResult))analyzedFile.set(report,analyzedFile.get(state.lastResult))
          renderResults(report);
          $("partPicker").selectedIndex=i;loadPart(report);
          showToast("已更新報告與匯出時間，原始聲學量測維持不變");
        };
        exportsReady(false);
        for(const k of "C C# D D# E F F# G G# A A# B".split(" "))for(const mode of ["major","minor"])$("editKey").add(new Option(k+" "+mode,k+" "+mode));
        $("tapTempo").onclick=()=>{
          const t=performance.now();
          if(t-taps.at(-1)>2100)taps=[];
          taps.push(t);taps=taps.slice(-9);
          if(taps.length>1)$("editTempo").value=Math.round(60000*(taps.length-1)/(t-taps[0]));
          else showToast("請跟著節奏繼續點按");
        };
        $("applyReview").onclick=()=>{
          if(!sourceMeta||busy||state.abortCtrl)return;
          const bpm=$("editTempo"),key=$("editKey").value,meter=$("editMeter").value;
          if(!bpm.reportValidity())return;
          const m=state.localMeta=structuredClone(sourceMeta);
          if(bpm.value){m.estBpm=+bpm.value;m.manualTempo=true;m.altBpmHalf=m.altBpmDouble=null}
          if(key){m.estKey=key;m.keyMode=key.split(" ")[1];m.manualKey=true;m.keyRelative="未重算"}
          m.genreOverride=$("editGenre").value;
          if(meter){m.meter=meter;m.manualMeter=true}
          renderLocalAnalysisPreview(state.file,m);
          if(hasReference(state.lastResult)){
            const report=structuredClone(state.lastResult),t=report.track_overview
            const genre=genres55[m.genreOverride]
            const next={estimated_bpm:bpm.value?+bpm.value:null,estimated_key:key,time_signature:meter,genre_primary:genre}
            const base=report.manual_base55??=Object.fromEntries(Object.keys(next).map(k=>[k,t[k]??null]))
            for(const [k,v] of Object.entries(next))t[k]=v||base[k]||null
            report.manual_edits={bpm:bpm.value,key,meter,genre:m.genreOverride}
            if(analyzedFile.has(state.lastResult))analyzedFile.set(report,analyzedFile.get(state.lastResult))
            renderResults(report)
            return showToast('已更新 '+referenceLabel(report)+' 報告、逐段參考與 Suno 提示詞，保留原始分析證據')
          }
          const data=buildOfflineSkeletonResult();
          data.manual_edits={bpm:bpm.value,key,meter,genre:m.genreOverride};
          renderResults(data);showToast("已更新離線報告，和弦與音訊特徵保留原量測值");
        };
        $("undoReview").onclick=()=>{for(const id of ["editTempo","editKey","editMeter","editGenre"])$(id).value="";$("applyReview").click()};
        const audio=els.audioPreviewPlayer;
        function stop(){loop=null;$("loopPlay").textContent="循環播放"}
        $("loopPlay").onclick=()=>{
          if(loop){stop();audio.pause();return}
          const a=+$("loopA").value,b=+$("loopB").value;
          if(!(a>=0&&b>a&&a<audio.duration&&b<=Math.ceil(audio.duration)))return showToast("請確認起點和終點在歌曲範圍內");
          loop={a,b:Math.min(audio.duration,b)};audio.currentTime=a;
          $("loopPlay").textContent="停止循環";audio.play().catch(stop);
        };
        audio.addEventListener("timeupdate",()=>{if(loop&&audio.currentTime>=loop.b)audio.currentTime=loop.a});
        audio.addEventListener("ended",()=>{if(loop){audio.currentTime=loop.a;audio.play().catch(stop)}});
        $("quickTabs").onclick=e=>{
          const tab=e.target.dataset.view;
          if(!tab)return;
          if(tab==="input")return $("stepCard2").scrollIntoView();
          expandPageDashboard(false);
          document.querySelector('.tab-btn[data-tab="'+tab+'"]').click();
          els.resultsSection.scrollIntoView();
        };
      }
export { sourceMeta, jobs, activeScan, busy, invalidSound, invalidate, beginScan, finishScan, identify, validateSound, beatsPerBar, prepareReview, syncReview, installControls };
export function startScan(){return activeScan=new AbortController()}

export function markInvalid(){invalidSound=true}
