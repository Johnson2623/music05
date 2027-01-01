// Local demonstration only. No active song, API client, cache or editor state is used.
import {analyzeAudioBufferCore} from './worker.js'
import {openPcm} from './pcm.js'
import {fmtMMSS} from './utils.js'

const number=x=>typeof x==='number'&&Number.isFinite(x)?x:
 typeof x==='string'&&x.trim()&&Number.isFinite(+x)?+x:null
function seconds(raw,stamp){
 const match=typeof stamp==='string'&&stamp.match(/^(\d+):([0-5]\d)$/)
 return number(raw)??(match?+match[1]*60+Number(match[2]):null)
}
const positive=n=>number(n)>0?+n:null
const signed=n=>n>0?'+'+n:String(n)
function pitch(value){
 const m=String(value||'').trim().replace(/♯/g,'#').replace(/♭/g,'b')
  .match(/^([A-G])([#b]?)\s*(major|minor|大調|小調|m)(?=\s|$|[（(])/i)
 if(!m)return
 const pc=({C:0,D:2,E:4,F:5,G:7,A:9,B:11})[m[1].toUpperCase()]+(m[2]==='#'?1:m[2]?-1:0)
 const minor=/^(minor|小調|m)$/i.test(m[3])&&m[3]!=='M'
 return {pc,minor,name:m[1].toUpperCase()+m[2]+(minor?' 小調':' 大調')}
}
function meter(v){
 return typeof v==='string'?v.match(/^\s*([1-9]\d?\/(?:2|4|8|16))(?=$|\D)/)?.[1]||null:null
}
function compare(report,b){
 const ref=report?.suno_reference, t=ref?.track||report?.track_overview||{}
 const len=positive(seconds(t.duration_sec,t.duration_mmss))
 const partial=ref?.coverage?.excerpt||['smart_ssm_montage','sliced_highlight_segment'].includes(report?.api_tier_context?.audio_scope_strategy)
 const loud=report?.engine4?.loudness||ref?.dsp_candidates?.audio_features
 const key=pitch(t.estimated_key),other=pitch(b?.estKey)
 const tempo=positive(t.estimated_bpm), measured=positive(b?.estBpm)
 const manual=Array.isArray(ref?.manual)?ref.manual:[]
 const weak=(name,field)=>!manual.includes(field)&&!report?.manual_edits?.[name]&&t[(name==='bpm'?'tempo':name)+'_confidence']==='low'
 // A weak or absent estimate is not a match. Keep the candidate visible for listening.
 const rows=[]
 function row(label,a,c,delta,uncertain=false){
  const result=a==null?'缺少基準':!b?'待分析':c==null?'無法判讀':uncertain?'信心偏低，請試聽':delta
  rows.push([label,a??'—',c??'—',result])
 }
 const doubled=tempo&&measured&&(Math.abs(tempo*2-measured)<=2||Math.abs(measured*2-tempo)<=2)
 row('速度 BPM',tempo,measured,doubled?'可能是半倍或倍速':signed(+(measured-tempo).toFixed(1)),weak('bpm','estimated_bpm')||b?.tempoConfidence<35)
 const shift=key&&other?((other.pc-key.pc+18)%12)-6:0
 row('調性',key?.name,other?.name,[shift?signed(shift)+' 半音':'同主音',other?.minor===key?.minor?'':'調式不同'].filter(Boolean).join('，'),weak('key','estimated_key')||b?.keyConfidence<35)
 row('拍號',meter(t.time_signature),meter(b?.meter),meter(t.time_signature)===meter(b?.meter)?'相同':'不同，請試聽',b?.meterConfidence<55)
 row('時長',len?fmtMMSS(len):null,b?fmtMMSS(b.durationSec):null,partial?'僅節選，不比較':signed(Math.round(b?.durationSec-len))+' 秒')
 for(const [k,label,unit] of [['integrated_lufs','整體響度 LUFS','LU'],['lra_lu','響度範圍 LU','LU']]){
  const a=number(loud?.[k]),c=number(b?.loudness?.[k])
  if(a!=null||c!=null)row(label,a,c,partial?'僅節選，不比較':signed(+(c-a).toFixed(1))+' '+unit)
 }
 return {rows,len,partial}
}

async function inspect(file,progress,signal){
 let buffer=await openPcm(file)
 signal.throwIfAborted()
 if(!buffer){
  const Context=window.AudioContext||window.webkitAudioContext
  if(!Context)throw Error('此瀏覽器無法解碼，請改用新版 Chrome 或 Edge。')
  const bytes=await file.arrayBuffer()
  signal.throwIfAborted()
  const context=new Context()
  try{buffer=await context.decodeAudioData(bytes)}
  catch{throw Error('無法解碼，請改選有效的音訊檔。')}
  finally{context.close().catch(()=>{})}
 }
 signal.throwIfAborted()
 if(buffer.duration<3)throw Error('請提供至少 3 秒的聲音。')
 // The shared windowed reader checks long PCM files. For short/decoded audio
 // reject silence before invoking the tempo and pitch estimators.
 if(!buffer.readFrames){
  const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
  const step=Math.round(buffer.sampleRate/10)
  let audible=0
  for(let from=0;from<buffer.length&&audible<2.99;from+=step){
   if(from%(step*300)===0){await new Promise(resolve=>setTimeout(resolve,0));signal.throwIfAborted()}
   const end=Math.min(buffer.length,from+step)
   let sum=0
   for(const samples of channels)for(let j=from;j<end;j++)sum+=samples[j]*samples[j]
   if(sum>1e-7*(end-from)*channels.length)audible+=(end-from)/buffer.sampleRate
  }
  if(audible<2.99)throw Error('有效聲音不足 3 秒，請檢查靜音或音量。')
 }
 const m=await analyzeAudioBufferCore(buffer,progress,signal)
 signal.throwIfAborted()
 if(m.avgRmsDb < -65)throw Error('成品音量過低，無法比較。')
 const {estBpm,estKey,tempoConfidence,keyConfidence,meter,meterConfidence,durationSec,loudness}=m
 return {estBpm,estKey,tempoConfidence,keyConfidence,meter,meterConfidence,durationSec,loudness}
}

export function installDemoBench56(host){
 const player=(id,label)=>`<div class="db56-slot" data-slot56="${id}">
   <div><strong>${label}</strong><button type="button" class="sm" data-pick>${id==='b'?'選擇成品':'選擇參考檔'}</button>
   <input type="file" hidden accept="audio/*,.m4a,.flac,.aac,.wav,.ogg,.mp3"></div>
   <div><span data-name>未選檔</span><button type="button" data-remove class="sm" hidden>移除</button></div>
   <audio aria-label="${label}" preload="metadata" controls hidden></audio></div>`
 host.insertAdjacentHTML('beforeend',`<div class="db56">
   <div class="db56-pair">${player('b','B　Suno 成品')}${player('a','A　參考音訊（選填）')}</div>
   <p class="db56-help">選擇 B 後在本機分析，不會上傳。表格以示範區選用的報告為基準，A 僅供試聽。</p>
   <div class="db56-actions"><span role="status"></span><button type="button" class="sm" data-stop hidden>取消分析</button>
   <button type="button" data-switch hidden>切換試聽</button></div>
   <p data-listen role="status" hidden></p>
   <table><caption>音訊差異</caption><thead><tr><th scope="col">項目</th><th scope="col">參考報告</th><th scope="col">成品 B</th><th scope="col">成品 − 參考</th></tr></thead><tbody></tbody></table>
   <p class="db56-help">速度、調性與拍號為估計值。差異只反映表列項目，無法代表整首歌曲的相似度。</p>
   <details><summary>試聽核對音色與編曲</summary>
    <p class="db56-help">請先調低音量。兩檔皆可播放時，可在相同播放比例切換 A / B。長度不同時，請自行對齊段落。</p>
    <div class="db56-actions"><select aria-label="試聽段落"></select><button type="button" data-seek>跳到段落</button></div>
    <p data-cue></p>
    <div class="db56-checks">${['鼓與低音的重拍位置','主奏音色與奏法','主唱聲區與和聲層次','高潮堆疊、轉場與尾奏'].map(x=>`<label>${x}<select><option>未核對</option><option>接近</option><option>有差異</option><option>無法判斷</option></select></label>`).join('')}</div>
    <p class="db56-help">人工核對僅留在本次畫面，更換檔案或報告時清除。</p>
   </details></div>`)
 const root=host.lastElementChild,find=q=>root.querySelector(q)
 const status=find('[role=status]'),cancel=find('[data-stop]'),toggle=find('[data-switch]'),listen=find('[data-listen]')
 const picker=find('.db56-actions select'),seek=find('[data-seek]'),cue=find('[data-cue]')
 const slots=['b','a'].map(id=>{
  const wrap=find('[data-slot56='+id+']')
  return {id,audio:wrap.querySelector('audio'),file:wrap.querySelector('input'),name:wrap.querySelector('[data-name]'),
   pick:wrap.querySelector('[data-pick]'),remove:wrap.querySelector('[data-remove]'),url:''}
 })
 const [product,reference]=slots
 let report=null,b=null,job=null,last=product,sections=[],len=null
 function message(text){listen.textContent=text;listen.hidden=!text}
 function draw(){
  const data=compare(report,b)
  len=data.len
  const body=find('tbody')
  body.replaceChildren()
  for(const row of data.rows){
   const tr=body.insertRow()
   row.forEach((x,i)=>{
    const c=i?tr.insertCell():document.createElement('th')
    if(!i){c.scope='row';tr.append(c)}
    c.textContent=x
   })
  }
 }
 function ready(s){return !!s.url&&!!positive(s.audio.duration)&&!s.audio.error}
 function sync(){
  toggle.hidden=!slots.every(ready)
  toggle.textContent='切換到 '+(last===product?'A 參考音訊':'B 成品')
  seek.disabled=!slots.some(ready)
 }
 function halt(){
  if(!job)return
  job.abort();job=null;cancel.hidden=true
  status.textContent='已取消分析。重新選取成品可再分析。'
 }
 function pause(){for(const s of slots)s.audio.pause()}
 function resetChecks(){
  for(const el of root.querySelectorAll('.db56-checks select'))el.selectedIndex=0
 }
 function clear(s){
  if(s===product){halt();b=null;draw();status.textContent='選擇成品後顯示差異。'}
  s.audio.pause()
  if(s.url){
   const old=s.url;s.url=''
   s.audio.removeAttribute('src');s.audio.load();URL.revokeObjectURL(old)
  }
  s.name.textContent='未選檔';s.remove.hidden=s.audio.hidden=true;s.file.value=''
  if(s===last)last=s===reference?product:reference
  resetChecks();message('');sync()
 }
 async function scan(file){
  const ctrl=job=new AbortController()
  status.textContent='正在本機解碼…';cancel.hidden=false
  try{
   const data=await inspect(file,(msg,pct)=>{
    if(job===ctrl)status.textContent='正在本機量測'+(Number.isFinite(pct)?' '+Math.floor(pct)+'%':'')+'…'
   },ctrl.signal)
   if(job!==ctrl)return
   b=data;draw();status.textContent='已完成本機分析，請核對下表。'
  }catch(err){
   if(job===ctrl)status.textContent=err.quality||err.message||'無法分析此音訊。'
  }finally{
   if(job===ctrl){job=null;cancel.hidden=true}
  }
 }
 for(const s of slots){
  s.pick.onclick=()=>s.file.click()
  s.remove.onclick=()=>clear(s)
  s.file.onchange=()=>{
   const file=s.file.files[0]
   if(!file)return
   clear(s)
   s.url=URL.createObjectURL(file);s.name.textContent=file.name
   s.audio.hidden=s.remove.hidden=false;s.audio.src=s.url
   if(s===product){last=product;scan(file)}
  }
  s.audio.onloadedmetadata=sync
  s.audio.onerror=()=>{
   if(!s.url||!s.audio.error)return
   message((s===product?'B 成品':'A 參考檔')+'無法在此瀏覽器播放。請改用 WAV 或 MP3。');sync()
  }
  s.audio.onplay=()=>{
   if(!s.url||s.audio.paused)return
   for(const other of slots)if(other!==s)other.audio.pause()
   last=s;sync()
  }
 }
 toggle.onclick=()=>{
  if(!slots.every(ready))return
  const to=last===product?reference:product
  const ratio=last.audio.ended?0:last.audio.currentTime/last.audio.duration
  pause();message('')
  to.audio.currentTime=ratio*to.audio.duration
  to.audio.play().catch(e=>{if(e.name!=='AbortError'&&to.url)message('請按音訊播放器的播放鍵。')})
 }
 cancel.onclick=halt
 const active=()=>sections[picker.selectedIndex]
 picker.onchange=()=>{
  const s=active()
  cue.textContent=[s?.instrument_delta,s?.timbre_en,s?.groove_en,s?.vocal_layers_en,s?.arrangement_shift].filter(x=>typeof x==='string').join(' · ')
 }
 seek.onclick=()=>{
  if(!len||!active())return
  pause()
  const ratio=seconds(active().start_sec,active().start_mmss)/len
  for(const s of slots)if(ready(s))s.audio.currentTime=ratio*s.audio.duration
  message('已按全曲比例定位，請按播放鍵核對。')
 }
 function setReport(d){
  report=d;b=null;halt();pause()
  for(const s of slots)clear(s)
  last=product
  const rows=d?.suno_reference?.sections||d?.sections
  sections=Array.isArray(rows)?rows.filter(s=>{
   const sec=seconds(s?.start_sec,s?.start_mmss)
   return sec!=null&&sec>=0&&sec<len
  }):[]
  picker.replaceChildren(...sections.map(s=>new Option(fmtMMSS(seconds(s.start_sec,s.start_mmss))+'　'+(typeof s.label==='string'?s.label:'段落'))))
  picker.hidden=seek.hidden=!sections.length
  picker.onchange();sync()
 }
 window.addEventListener('pagehide',()=>setReport(report))
 setReport(null)
 return {setReport,pause}
}
