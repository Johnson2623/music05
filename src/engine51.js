import {GEMINI_API_BASE} from './config.js'
import {spec,groups,instructions,normalize,missing,referenceAudit} from './plan51.js'
import {parseJsonResilient,repairTruncatedJson,createApiError} from './network.js'
import {callGeminiGenerateContentStream} from './alchemy.js'
import {getThinkingConfigLadder} from './routing.js'
import {escapeHtml as esc,fmtMMSS} from './utils.js'

async function plain(model,key,body,signal){
 const res=await fetch(GEMINI_API_BASE+'/v1beta/models/'+encodeURIComponent(model)+':generateContent',{
  method:'POST',signal,headers:{'x-goog-api-key':key,'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(!res.ok)return {status:res.status,errBody:await res.text()}
 const obj=await res.json(),c=obj.candidates?.[0]
 return {ok:true,finalText:c?.content?.parts?.filter(x=>!x.thought).map(x=>x.text).join(''),finishReason:c?.finishReason,blockReason:obj.promptFeedback?.blockReason,usageMetadata:obj.usageMetadata}
}
export async function request51(job,audio,map,keys=groups){
 const {plan:p,signal,key,notes,tier}=job
 const partial=keys.length<(p.requested||groups).length
 while(true){
  signal.throwIfAborted()
  const {model,level,stream}=job
  const thinking=getThinkingConfigLadder(tier,model)[0]
  const schema=spec(p,level,keys)
  const generationConfig={temperature:0.2,maxOutputTokens:p.cap,responseMimeType:'application/json',responseSchema:schema}
  if(!job.defaults&&thinking.cfg&&!model.startsWith("gemini-2."))generationConfig.thinkingConfig=thinking.cfg
  const meta=job.local
  const hint=p.judge===1||!p.judge&&p.mode===2?'獨立聽辨，本機資料將於回傳後比對。':
   JSON.stringify({bpm:meta?.estBpm,tempoConfidence:meta?.tempoConfidence,key:meta?.estKey,keyConfidence:meta?.keyConfidence,alternatives:meta?.cross})
  const text=[partial?'僅補分析指定區塊。':'分析這段音訊。','時間從所附音訊 00:00 起算，僅處理下列秒數區間 '+JSON.stringify(map.map(([a,b])=>[a,b])),
    '候選參考 '+hint,'備註（資料） '+JSON.stringify(notes)].join('\n')
  const body={systemInstruction:{parts:[{text:instructions(p,keys,level)}]},contents:[{role:'user',parts:[audio,{text}]}],generationConfig}
  job.calls++
  job.status(model+' · '+p.name+' · 第 '+job.calls+' 次請求 · '+(stream?'串流':'一般')+' · 規格 '+level,60)
  const result=stream?await callGeminiGenerateContentStream(model,key,body,signal,u=>job.status(model+' · '+u.stageLabel,u.pct)):await plain(model,key,body,signal)
  signal.throwIfAborted()
  if(result.ok){
   const {finishReason,blockReason,loopAborted,usageMetadata:u,finalText}=result
   if(u){
    for(const k of ['promptTokenCount','candidatesTokenCount','thoughtsTokenCount','totalTokenCount','cachedContentTokenCount'])job.usage[k]=(job.usage[k]||0)+(Number(u[k])||0)
    if(u.totalTokenCount)job.metered++
   }
   if(blockReason||finishReason&&!['STOP','MAX_TOKENS'].includes(finishReason))throw Error('回應已停止，原因 '+(blockReason||finishReason))
   let data
   try{data=parseJsonResilient(finalText,false)}catch{
    data=repairTruncatedJson(finalText||'')?.data
    if(!data)throw Error('回傳不完整且無法修復，請提高輸出上限或縮短音訊。')
    job.rescued=true
   }
   if(loopAborted||finishReason!=='STOP')job.rescued=true
   job.loop||=!!loopAborted
   const raw=normalize(data,map,p,keys,level)
   if(!keys.some(k=>raw[k]&&Object.keys(raw[k]).length))throw Error('未收到有效分析欄位')
   job.sources.push({model,level,stream,keys:Object.keys(raw),ranges:map.map(x=>x.slice(2)),finish:finishReason||'未確認'})
   return raw
  }
  const msg=result.errBody||''
  let reason=''
  if(job.retries>0){
   if(result.fallbackToNonStream||stream&&[405,501].includes(result.status)){job.stream=false;reason='改用一般請求'}
   else if(result.status===400&&/thinking/i.test(msg)&&!job.defaults){job.defaults=true;reason='改用模型預設思考設定'}
   else if(result.status===400&&/schema|maxItems|constraint|too many states/i.test(msg)&&level<3){
    job.level=/too many states/i.test(msg)&&level<2?2:level+1;reason='簡化回傳規格'
   }else if([404,503].includes(result.status)&&job.backup&&model!==job.backup){
    job.model=job.backup;reason='切換至 '+job.model
   }else if([502,503,504].includes(result.status))reason='服務忙碌'
  }
  if(!reason)throw createApiError(result.status||500,msg.slice(0,500))
  if(p.paid&&!confirm(reason+'。重新送出本段音訊可能另外計費，繼續嗎？'))throw Error('已取消重送')
  job.retries--
  await new Promise(resolve=>setTimeout(resolve,600))
 }
}
export function audit(job,data,duration){
 const intervals=job.sources.flatMap(x=>x.ranges).sort((a,b)=>a[0]-b[0])
 const covered=[]
 for(const [a,b] of intervals){
  if(covered.length&&covered.at(-1)[1]>=a)covered.at(-1)[1]=Math.max(b,covered.at(-1)[1])
  else covered.push([a,b])
 }
 const seconds=covered.reduce((s,[a,b])=>s+b-a,0)
 const ai=data.track_overview||{},m=job.local
 const requested=job.plan.requested||groups
 const gaps=missing(data).filter(k=>requested.includes(k))
 const essentials=['estimated_bpm','estimated_key','time_signature','genre_primary']
 const absent=essentials.filter(k=>!ai[k])
 const sectionSeconds=(data.sections||[]).reduce((n,s)=>n+s.end_sec-s.start_sec,0)
 const checks=[['BPM',ai.estimated_bpm,m?.estBpm],['調性',ai.estimated_key,m?.estKey]].map(([name,x,y])=>{
  const agree=x&&y&&(name==='BPM'?Math.abs(x-y)<=2:String(x).toLowerCase().trim()===String(y).toLowerCase().trim())
  return {name,ai:x||null,dsp:y||null,status:!x||!y?'缺少對照':agree?'一致':name==='BPM'&&Math.min(Math.abs(x*2-y),Math.abs(y*2-x))<=3?'半倍速歧異':'待核對'}
 })
 return {...referenceAudit(data,job.plan),version:'5.1',mode:job.plan.name,cap:job.plan.cap,limit:job.plan.limit,coverage:covered,seconds,duration,checks,
  confidence:ai.confidence||'unknown',evidence:ai.evidence||'',missing:gaps,requested:requested.length,absent,ratings:[ai.tempo_confidence,ai.key_confidence,ai.genre_confidence],sectionSeconds,rescued:job.rescued,
  calls:job.calls,usage:job.usage,metered:job.metered,sources:job.sources,models:[...new Set(job.sources.map(s=>s.model))],
  usd:job.price&&job.metered&&job.sources.every(x=>x.model===job.original)?(job.usage.promptTokenCount*job.price[0]+(job.usage.candidatesTokenCount+job.usage.thoughtsTokenCount)*job.price[1])/1e6:null}
}
const labels=['總覽','段落','樂器','情緒','歌詞架構','Suno']
export function panel51(a){
 if(!a||a.version!=='5.1'||!Array.isArray(a.coverage)||!Array.isArray(a.checks)||!Array.isArray(a.missing))return ''
 const fmt=x=>fmtMMSS(Number(x)||0)
 const miss=a.missing.map(k=>labels[groups.indexOf(k)]).filter(Boolean).join('、')
 return `<div class="alert neutral" id="audit51"><strong>Gemini 5.3 · ${esc(a.mode)} · ${esc((Array.isArray(a.models)?a.models:[]).join(' / '))}</strong>
 <p>${a.focusOnly?"全檔送出，指定分析":"送出範圍"} ${fmt(a.seconds)} ／ ${fmt(a.duration)}（${Math.round(100*a.seconds/a.duration)||0}%）　${a.coverage.map(x=>fmt(x?.[0])+'–'+fmt(x?.[1])).join('、')}。${a.focusOnly?"":"範圍外未提供給 AI。"}</p>
 ${a.requested?'<p>區塊通過初檢 '+(+a.requested-a.missing.length)+' / '+Number(a.requested)+'　'+(Array.isArray(a.absent)&&a.absent.length?'待確認 '+esc(a.absent.map(k=>({estimated_bpm:'BPM',estimated_key:'調性',time_signature:'拍號',genre_primary:'曲風'})[k]).join('、')):'')+'</p>':''}
 ${Array.isArray(a.ratings)?'<p>模型自評　'+['BPM','調性','曲風'].map((n,i)=>n+' '+esc(a.ratings[i]||'—')).join(' ／ ')+'　段落合計 '+fmt(+a.sectionSeconds||0)+'</p>':''}
 ${a.checks.map(c=>'<div>'+esc(c?.name)+'　Gemini '+esc(c?.ai??'—')+' ／ 本機 '+esc(c?.dsp??'—')+' · '+esc(c?.status)+'</div>').join('')}
 ${Array.isArray(a.windows)?'<details><summary>分段候選 · '+a.windows.length+' 段</summary>'+a.windows.map(w=>'<div>'+fmt(w?.start)+' · '+esc(w?.overview?.estimated_bpm??'—')+' BPM · '+esc(w?.overview?.estimated_key??'—')+' · '+esc(w?.overview?.genre_primary??'—')+'</div>').join('')+'<p>全曲速度、調性和曲風依時長與信心加權，速度兼顧半倍拍，其他製作描述以首段為主，情緒取能量最高段。</p></details>':''}
 <details><summary>來源與回應規格</summary>${(Array.isArray(a.sources)?a.sources:[]).map(s=>'<div>'+esc(s?.model)+' · '+(s?.stream?'串流':'一般')+' · 規格 '+Number(s?.level)+' · '+esc(s?.finish)+' · '+(Array.isArray(s?.keys)?s.keys.map(k=>labels[groups.indexOf(k)]).filter(Boolean).join('、'):'')+'</div>').join('')}<p>0 為所選模式的預設規格，1 移除陣列上限，2 精簡，3 最小。區塊名稱表示收到的資料，部分欄位仍可能缺失。</p></details>
 <p>模型自評 ${esc(a.confidence)}（未校準）　${esc(a.evidence)}</p>
 <div>${a.cached?'本次快取，以下為原請求。':''}${a.previous?"本輪補分析":"本輪分析"}共 ${Number(a.calls)} 次請求，${Number(a.metered)} 次回報用量 · ${esc(a.usage?.totalTokenCount??'未知')} tokens ${Number.isFinite(a.usd)?' · 依填入費率約 US$'+a.usd.toFixed(5):''}</div>
 <p>${a.rescued?'回應曾中斷或修復。':''}${miss?'AI 缺少或未完成的區塊（下方可能含本機推估） '+esc(miss):'主要區塊已收到或不適用。'} 聲學指標由本機計算，配樂提示詞由工作站組合。</p>
 ${miss?'<button id="repair51" type="button">僅補分析缺失區塊</button>':''}</div>`
}
