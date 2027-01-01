import {analyzedFile} from './audioSource.js'
import {INLINE_SAFE_LIMIT_BYTES,API_TIER_OPTIONS} from './config.js'
import {plan,ranges,groups,missing,combine} from './plan51.js'
import {request51,audit} from './engine51.js'
import { $, els, state, apiResultCache, API_CACHE_MAX, remoteFileCache, REMOTE_FILE_TTL_MS } from './state.js';
import { fmtMB, showToast, setStatus, hideStatus, showError, hideError } from './utils.js';
import { saveState } from './preferences.js';
import { getApiCacheKey, getEffectiveDurationSec, updateTokenShield, syncTierUI, startCooldown } from './routing.js';
import { busy, invalidSound } from './review.js';
import { sliceAudioToWavBlob, buildSmartSsmMontageWavBlob, preparePaidFullTrackAudio, blobToBase64 } from './encoding.js';
import { fuseGeminiWithLocalMirV4 } from './prompts.js';
import { uploadToFilesApi, deleteFromFilesApi, formatFriendlyErrorHtml } from './network.js';
import { buildOfflineSkeletonResult } from './offline.js';
import { expandPageDashboard, renderResults } from './dashboard.js';
document.addEventListener('click',e=>{
 if(e.target.id==='repair51')handleAnalyzeClick('repair')
})
async function handleAnalyzeClick(action) {
        const repair=action==='repair'
        if(repair&&(!state.file||state.tier==='no_key'))return showToast('請保留原檔並選用原分析層級')

        if(busy || state.abortCtrl)return;
        if(state.file&&state.mimeType==="video/mp4"&&state.tier!=="no_key"){
          showError("MP4 影片只在本機分析音軌。使用 Gemini 前請改選純音訊檔。");return;
        }
        if(!state.file){els.audioFileInput.click();return}
        if(invalidSound || (state.tier==="no_key" && !state.localMeta)){els.audioFileInput.click();return}
        
        hideError();

        if (state.tier === "no_key") {
          if(!state.localMeta){showToast("請選擇可解碼的音檔");return}
          if(!state.lastResult)renderResults(buildOfflineSkeletonResult());
          expandPageDashboard(true);
          return;








        }

        if (!state.file) {
          showError("請先上傳一份音訊檔案再開始分析。");
          return;
        }
        const apiKey = state.apiKey.trim();
        if (!apiKey) {
          showError("請先輸入你的 Gemini API Key，或切換為「1. 沒有 Gemini API Key」。");
          els.apiKeyInput.focus();
          return;
        }

        const tierObj = API_TIER_OPTIONS[state.tier];
        const isFree = state.tier === "free_key";
        const isPaid = state.tier === "paid_key";

        const cacheKey = getApiCacheKey();
        const prior=cacheKey&&apiResultCache.get(cacheKey)
        const goal=$('goal53').selectedIndex
        const requested=([[0,1,2,3,4,5],[0,3],[0,1,2,3,5],[0,1,2,4],[0,1,2,3],[0,1,2,3,4,5]][goal]).map(i=>groups[i])
        const keys=repair&&prior?missing(prior.rawJson).filter(k=>requested.includes(k)):requested
        if(repair){
          if(!prior||!keys.length||prior.ctx.analysis51?.id!==state.lastResult?.analysis51?.id)return showToast('補分析需要本次原始快取，請確認檔案、模型與設定相同')
          if(!confirm('將重新送出相同範圍的音訊，僅補分析 '+keys.join('、')+'。會另耗額度，繼續嗎？'))return
        }
        const bypassCache=repair||Boolean($("bypassCacheChk")?.checked)
        if (cacheKey && !bypassCache && apiResultCache.has(cacheKey)) {
          const cached = apiResultCache.get(cacheKey);
          const hydratedCached = fuseGeminiWithLocalMirV4(cached.rawJson, state.localMeta, {
            ...cached.ctx,
            fromCache: true
          });
          if(state.localMeta?.engine4)hydratedCached.engine4=state.localMeta.engine4;
          analyzedFile.set(hydratedCached,state.file);
          renderResults(hydratedCached);
          updateTokenShield();
          showToast(`⚡ 已從本機指紋快取秒載入（0 API Token${isFree ? " · 免冷卻" : ""}）`);
          return;
        }

        if (isFree && Date.now() < state.cooldownUntil) {
          showToast("免費層節流冷卻中，請稍候再送出");
          return;
        }

        const duration=Number(state.localMeta?.durationSec||els.audioPreviewPlayer.duration)
        if(!(duration>0&&Number.isFinite(duration)))return showError('請先等候本機取得音訊長度')
        const model=$('model51').value.trim()||state.modelId
        if(!/^[a-zA-Z0-9._-]+$/.test(model))return showError('模型 ID 僅填模型名稱，不含路徑')
        const p=plan(isPaid,+$('mode51').value,getEffectiveDurationSec()||duration,$('cap51').value)
        if(state.scope==='sliced_highlight_segment'){
          const start=+els.sliceStartInput.value,end=+els.sliceEndInput.value
          if(!(start>=0&&start<duration&&end>start))return showError('請檢查切片時間，起點必須在音檔內且早於終點。')
        }
        const batch=isPaid&&p.mode===2&&duration>900&&state.scope==='full_track'
        if(batch&&!confirm('錄音室模式將全曲分為 '+Math.ceil(duration/360)+' 段，各自送交 Gemini 計費。繼續嗎？'))return
        if(state.scope==='sliced_highlight_segment'&&!state.localTrim&&!confirm('本機裁切已關閉，會送出完整音檔並只分析選定區間。繼續嗎？'))return
        state.abortCtrl = new AbortController();
        const signal = state.abortCtrl.signal;
        els.analyzeBtn.disabled = true;
        els.abortBtn.classList.remove("hidden");

        let uploadedRemoteFileName = null;
        let reusedRemoteFile = false;
        let didCallApi = false;
        Object.assign(p,{goal,requested,judge:$('judge53').selectedIndex})
        p.name+=' · '+$('goal53').value
        const job={key:apiKey,model,original:model,plan:p,signal,tier:state.tier,notes:els.userNotesInput.value.trim(),local:state.localMeta,
          status:setStatus,calls:0,metered:0,retries:+$('retry51').value,backup:$('backup51').value,stream:true,level:0,usage:{},sources:[],
          price:$('in51').value&&$('out51').value&&+$('in51').value>=0&&+$('out51').value>=0?[+$('in51').value,+$('out51').value]:null}
        const locked=[$('stepCard1'),$('simpleView'),$('options51'),els.scopeSelect.closest('.form-grid')]
        locked.forEach(el=>el.inert=true)
        try {
          let payloadBlob = state.file;
          let payloadMime = state.mimeType;
          let payloadName = state.file.name;
          let clippedInfo = { trimmed: false, isMontage: false, isSilenceTrimmed: false };

          if (state.scope === "smart_ssm_montage" && state.localMeta) {
            setStatus("正在依 SSM 結構拼貼各不重複代表段落（16 kHz WAV）...", 10);
            try {
              const montage = await buildSmartSsmMontageWavBlob(state.file, state.localMeta);
              if (montage && montage.blob.size > 1000) {
                payloadBlob = montage.blob;
                payloadMime = montage.mimeType;
                payloadName = montage.name;
                clippedInfo = {
                  trimmed: true,
                  isMontage: true,
                  isSilenceTrimmed: false,
                  totalMontageSec: montage.totalMontageSec,
                  origDurationSec: montage.origDurationSec,
                  savedPct: montage.savedPct,
                  segments: montage.segments,
                  mapLine: montage.mapLine
                };
              }
            } catch {
              setStatus("SSM 拼貼失敗...", 12);
            }
          } else if (state.scope === "sliced_highlight_segment" && state.localTrim) {
            setStatus("正在於本機裁切重點段落為 16 kHz 單聲道 WAV...", 8);
            try {
              const sStart = Number(els.sliceStartInput.value) || 0;
              const sEnd = Number(els.sliceEndInput.value) || sStart + 60;
              const trimmed = await sliceAudioToWavBlob(state.file, sStart, sEnd);
              if (trimmed && trimmed.blob.size > 1000) {
                payloadBlob = trimmed.blob;
                payloadMime = trimmed.mimeType;
                payloadName = trimmed.name;
                clippedInfo = { trimmed: true, isMontage: false, isSilenceTrimmed: false, startSec: trimmed.startSec, endSec: trimmed.endSec };
              }
            } catch {
              setStatus("無法裁切此音訊...", 10);
            }
          } else if (!batch && isPaid && state.scope === "full_track" && state.paidFastPrep) {
            setStatus("付費全曲前處理：檢查頭尾靜音與大檔快速編碼...", 10);
            try {
              const prepped = await preparePaidFullTrackAudio(state.file, state.localMeta);
              if (prepped && prepped.blob.size > 1000) {
                payloadBlob = prepped.blob;
                payloadMime = prepped.mimeType;
                payloadName = prepped.name;
                clippedInfo = {
                  trimmed: false,
                  isMontage: false,
                  isSilenceTrimmed: prepped.totalTrimmedSec >= 1.5,
                  trimLeadSec: prepped.trimLeadSec,
                  trimTailSec: prepped.trimTailSec,
                  totalTrimmedSec: prepped.totalTrimmedSec,
                  origDurationSec: prepped.origDurationSec,
                  trimmedDurationSec: prepped.trimmedDurationSec,
                  targetSr: prepped.targetSr,
                  wasLargeShrink: prepped.wasLargeShrink
                };
              }
            } catch {
              setStatus("全曲前處理略過，直接沿用原檔送出...", 12);
            }
          }

          signal.throwIfAborted()
          if(state.scope==='smart_ssm_montage'&&!clippedInfo.isMontage)throw Error('無法製作精華拼貼，未送出原檔。請改選全曲或手動切片。')
          if(state.scope==='sliced_highlight_segment'&&state.localTrim&&!clippedInfo.trimmed)throw Error('裁切失敗，未送出原檔。')
          let rawParsed=repair?structuredClone(prior.rawJson):{}
          const portions=[]
          const file=state.file
          const count=batch?Math.ceil(duration/360):1
          for(let part=0;part<count;part++){
          signal.throwIfAborted()
          if(batch){
            const clip=await sliceAudioToWavBlob(file,part*360,Math.min(duration,(part+1)*360))
            signal.throwIfAborted()
            if(!clip)throw Error('分段解碼失敗，已停止傳送')
            payloadBlob=clip.blob;payloadMime=clip.mimeType;payloadName=clip.name
            clippedInfo={trimmed:true,startSec:clip.startSec,endSec:clip.endSec}
          }
          let audioPart = null;
          if (payloadBlob.size > INLINE_SAFE_LIMIT_BYTES) {
            const rKey = `${cacheKey}|${payloadName}|${payloadBlob.size}`;
            const cachedRemote = isPaid && state.reuseRemoteFile ? remoteFileCache.get(rKey) : null;
            if (cachedRemote && (Date.now() - cachedRemote.uploadedAt) < REMOTE_FILE_TTL_MS) {
              reusedRemoteFile = true;
              setStatus("⚡ 重用雲端 Files API 音檔連結（免重傳，直呼模型）...", 42);
              audioPart = {
                fileData: {
                  mimeType: cachedRemote.mimeType || payloadMime,
                  fileUri: cachedRemote.uri
                }
              };
            } else {
              const remoteFile = await uploadToFilesApi(payloadBlob, payloadMime, payloadName, apiKey, signal);
              uploadedRemoteFileName = remoteFile.name;
              if (isPaid && state.reuseRemoteFile) {
                remoteFileCache.set(rKey, {
                  name: remoteFile.name,
                  uri: remoteFile.uri,
                  mimeType: remoteFile.mimeType || payloadMime,
                  uploadedAt: Date.now()
                });
              }
              audioPart = {
                fileData: {
                  mimeType: remoteFile.mimeType || payloadMime,
                  fileUri: remoteFile.uri
                }
              };
            }
          } else {
            setStatus(`音訊 ${fmtMB(payloadBlob.size)}，正在編碼為 inlineData (Base64)...`, 28);
            const b64 = await blobToBase64(payloadBlob);
          signal.throwIfAborted();
            audioPart = {
              inlineData: {
                mimeType: payloadMime,
                data: b64
              }
            };
          }

          p.monoInput=!!(clippedInfo.trimmed||clippedInfo.targetSr||state.localMeta?.channels===1)
          const map=ranges(clippedInfo,duration)
          if(state.scope==='sliced_highlight_segment'&&!state.localTrim){
            const a=+els.sliceStartInput.value,b=Math.min(duration,+els.sliceEndInput.value)
            if(!(b>a&&a>=0))throw Error('請確認切片起訖時間')
            map[0]=[a,b,a,b]
          }
          didCallApi=true
          const portion=await request51(job,audioPart,map,keys)
          portion.span53=map.reduce((s,[a,b])=>s+b-a,0)
          portions.push(portion)
          }
          const result=batch?combine(portions,p):portions[0]
          for(const k of keys)if(result[k])rawParsed[k]=repair&&rawParsed[k]&&!Array.isArray(result[k])?{...rawParsed[k],...Object.fromEntries(Object.entries(result[k]).filter(([,v])=>Array.isArray(v)?v.length:v!==''))}:result[k]
          if(rawParsed.track_overview?.instrumental)rawParsed.lyric_blueprint={sections_skeleton:[]}
          signal.throwIfAborted()
          const analysis51=audit(job,rawParsed,duration)
          analysis51.id=crypto.randomUUID?.()||String(Date.now())
          if(batch)analysis51.windows=portions.map((x,i)=>{
            const before=repair?prior.ctx.analysis51?.windows?.[i]:null
            const merged={
              start:i*360,end:Math.min((i+1)*360,duration),
              overview:x.track_overview||before?.overview,
              instrumentation:x.instrumentation||before?.instrumentation,
              emotion_arc:x.emotion_arc||before?.emotion_arc,
              missing:[...(before?.missing||[]).filter(k=>!keys.includes(k)),...missing(x).filter(k=>keys.includes(k))]
            }
            return merged
          })
          analysis51.focusOnly=state.scope==='sliced_highlight_segment'&&!state.localTrim
          if(repair){
            const prev=prior.ctx.analysis51
            analysis51.previous=prev.id
            analysis51.sources=[...prev.sources,...analysis51.sources]
            analysis51.models=[...new Set([...prev.models,...analysis51.models])]
            if(prev.windows&&!analysis51.windows)analysis51.windows=prev.windows
          }
          const {rescued:wasRescued,loop:loopAborted,usage:usageMetadata}=job
          const fusionCtx={tierKey:job.tier,modelId:job.model,scope:state.scope,clippedInfo,usageMetadata,usedStream:job.stream,
             thinkingModeUsed:job.defaults?'模型預設':'自動',reusedRemoteFile,wasRescued,loopAborted,fromCache:false,analysis51}
          const finalJson=fuseGeminiWithLocalMirV4(rawParsed,state.localMeta,fusionCtx)

          if (cacheKey) {
            signal.throwIfAborted();
            if (apiResultCache.size >= API_CACHE_MAX) {
              const oldest = apiResultCache.keys().next().value;
              apiResultCache.delete(oldest);
            }
            apiResultCache.set(cacheKey, { rawJson: rawParsed, ctx: fusionCtx });
          }

          const totTok = usageMetadata?.totalTokenCount;
          const cachedTok = usageMetadata?.cachedContentTokenCount;
          setStatus(wasRescued?"部分回應已修復，請查看缺失區塊":"分析完成",100);
          setTimeout(()=>{if(!signal.aborted&&!busy)hideStatus()}, 1000);
          signal.throwIfAborted();
          if(state.localMeta?.engine4)finalJson.engine4=state.localMeta.engine4;
          analyzedFile.set(finalJson,file);
          renderResults(finalJson);
          updateTokenShield();
          showToast(
            loopAborted
              ? "🛡️ 已偵測重複迴圈並自動熔斷救援（無須重跑花 Token）"
              : wasRescued
              ? "已保留可解析內容，請核對缺失區塊"
              : totTok
              ? `分析完成（實測 ${totTok.toLocaleString()} tokens${cachedTok ? `｜快取命中 ${cachedTok.toLocaleString()}` : ""}｜已融合 MIR v4）`
              : "雙引擎融合分析完成，已更新第 3 區儀表板"
          );
        } catch (err) {
          if(signal.aborted)return;
          hideStatus();
          showError(formatFriendlyErrorHtml(err));
          const quickBtn = $("quickSwitchFreeBtn");
          if (quickBtn) {
            quickBtn.addEventListener("click", () => {
              state.tier = "free_key";
              state.modelId = "gemini-4-hydrogen";
              saveState();
              syncTierUI();
              hideError();
              showToast("已切換為免費層並重設為 gemini-4-hydrogen");
            });
          }
        } finally {
          if(!state.abortCtrl||state.abortCtrl.signal===signal)locked.forEach(el=>el.inert=false)
          $('meter51').textContent='本次已嘗試 '+job.calls+' 次，回報用量 '+(job.usage.totalTokenCount??'未知')+' tokens（未回報部分不計）'
          const shouldKeepRemote = isPaid && state.reuseRemoteFile;
          if (uploadedRemoteFileName && state.autoDeleteRemoteFile && !shouldKeepRemote) {
            await deleteFromFilesApi(uploadedRemoteFileName, apiKey);
          }
          if(state.abortCtrl?.signal!==signal)return;
          els.abortBtn.classList.add("hidden");
          state.abortCtrl = null;
          if (isFree && didCallApi) {
            startCooldown(tierObj.minCooldownMs);
          } else {
            els.analyzeBtn.disabled = false;
          }
          updateTokenShield();
        }
      }
export { handleAnalyzeClick };
