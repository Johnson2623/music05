import {read,put,remove} from './database.js'
import {$,els,state} from './state.js'
import {copyText,fmtMMSS as fmt,showToast} from './utils.js'
import {sliceAudioToWavBlob,buildSmartSsmMontageWavBlob} from './encoding.js'
import {parseJsonResilient,repairTruncatedJson} from './network.js'
import {renderResults} from './dashboard.js'
import {buildOfflineSkeletonResult} from './offline.js'
import {busy} from './review.js'
import {normalize,plan,ranges} from './plan51.js'
import {fuseGeminiWithLocalMirV4} from './prompts.js'
import {preferences52,showTransfer} from './creator.js'

const val=id=>$(id+'52').value,idx=id=>$(id+'52').selectedIndex
const names=['速度、調性與曲風','段落與情緒','樂器及奏法','鼓組與低音','人聲唱腔','歌詞格律','混音與空間','創作標籤']
const prefs={meter:'拍號與速度感',length:'目標時長',idea:'情緒與高潮',instruments:'主奏及伴奏',playing:'奏法與樂器進出',drums:'鼓組律動',bass:'低音線條',singing:'音域與和聲',prosody:'歌詞密度及押韻',mix:'音場、殘響與動態',lufs:'目標 LUFS'}
const body=els.offlineModalBody
let activeReport,source,prepared,candidate,base,history=[],corrections={},clearAudio,close
const duration=()=>Number(state.localMeta?.durationSec)||0
const ref=()=>/^(chunks-)?[a-f0-9]{64}$/.test(state.fileFingerprint)?state.fileFingerprint.slice(-16):'session-'+String(state.fileFingerprint||'').split('|').at(-1)
const select=(id,title,items)=>'<label>'+title+'<select id="'+id+'52">'+items.map(x=>'<option>'+x+'</option>').join('')+'</select></label>'
const field=(id,title,n=false)=>'<label>'+title+'<input id="'+id+'52" '+(n?'type="number"':'')+'></label>'
function tab(i){
 body.querySelectorAll('[data-page]').forEach((el,j)=>el.hidden=i!==j)
 $('tabs52').querySelectorAll('button').forEach((b,j)=>{b.classList.toggle('active',i===j);b.setAttribute('aria-pressed',i===j)})
 body.scrollTop=0
 if(i===0)generate()
 if(i===3)compare()
}
function warn(message=''){
 els.offlineModalError.textContent=message
 els.offlineModalError.classList.toggle('hidden',!message)
 if(message)body.scrollTop=0
}
function on(id,fn){
 $(id).onclick=async()=>{warn();try{await fn()}catch(e){warn(e.message)}}
}
export function install52(reset,shut){
 clearAudio=reset;close=shut
 const nav=document.createElement('nav')
 nav.className='manual-tabs';nav.id='tabs52'
 const labels=['AI 分析指令','音訊準備','貼回與預覽','比對與校正','創作偏好']
 labels.forEach((x,i)=>{
  const b=document.createElement('button')
  b.className='manual-tab-btn';b.textContent=(i+1)+'　'+x;b.onclick=()=>{warn();tab(i)}
  nav.append(b)
 })
 body.before(nav)
 const old=body.querySelectorAll('.offline-modal-sec')
 const fields=old[1].querySelectorAll('.field')
 const holder=document.createElement('div')
 holder.innerHTML=`<p id="source52" class="hint"></p>
 <section data-page>
 <div class="controls51">
 ${select('platform','目標平台',['通用','Gemini','ChatGPT','其他 AI','僅使用 DSP 資料'])}
 ${select('mode','分析模式',['快速分析','標準分析','專業分析','錄音室分階段','僅分析差異'])}
 ${select('strategy','分析策略',['DSP 輔助分析','AI 獨立分析','雙引擎交叉驗證'])}
 ${select('stage','分析階段',['總覽與段落','樂器與編曲','人聲與格律','混音與製作'])}
 </div><div id="groups52" class="bar5">${names.map((n,i)=>'<label><input type="checkbox" value="'+i+'"> '+n+'</label>').join('')}</div>
 <p class="hint">全曲可附原音檔。切片請先到「音訊準備」下載。獨立與交叉驗證模式均不預填候選，交叉驗證會在檢查後自動開啟比對。</p>
 <div class="bar5" id="copy52"><span id="length52"></span></div></section>
 <section data-page><div class="controls51">
 ${select('scope','分析範圍',['全曲','指定秒數','SSM 精華拼貼','長曲分段（每段 5 分鐘）'])}
 ${field('from','起點（秒）',true)}${field('to','終點（秒）',true)}${select('chunk','段落',[])}
 </div><p>製作單聲道 16 kHz WAV，再複製對應指令。長曲請逐段下載、貼回並融合。短曲可能無法製作精華。</p>
 <div class="bar5"><button id="wav52" class="primary">製作並下載 WAV</button><button id="map52">下載時間對照 JSON</button><button id="back52">回到指令</button></div><pre id="times52"></pre>
 <details open><summary>長曲分段進度</summary><label><input type="checkbox" id="autosave53"> 每次融合後將報告與校正存在此瀏覽器（不含音檔）</label><div class="bar5"><button id="load53">續接相同音檔</button><button id="next53">選下一個待處理片段</button><button id="forget53">刪除此檔進度</button></div><pre id="queue53"></pre></details></section>
 <section data-page><label for="pasteJsonInput">貼上 AI 回覆或選取 JSON</label><div id="paste52"></div>
 <div id="checkRow52" class="bar5"><button class="primary" id="check52">檢查與預覽</button><input id="json52" type="file" accept=".json,application/json" hidden><button id="fix52">嘗試修復截斷</button></div>
 <pre id="preview52"></pre><div class="bar5"><button id="compare52">前往比對與校正</button><button id="other52">獨立載入其他歌曲</button></div></section>
 <section data-page><pre id="diff52"></pre>
 <div class="controls51">${field('bpm','人工校正 BPM',true)}${field('key','人工校正調性')}${field('genre','人工校正曲風')}</div>
 <p class="hint">空白沿用原值。速度、調性有歧異時優先保留本機值。可只做人工校正。融合後可繼續貼回不同階段或不同片段。</p>
 <div class="bar5" id="apply52"><button id="more52">產生缺失項目指令</button><button id="restore52">回到原始分析</button><button id="transfer52">帶入創作中心</button></div></section>
 <section data-page><p>只更新指定版本有填寫的欄位。拍號可填 3/4、4/4、6/8 等。無法辨識時以 4/4 估時。</p><div class="controls51" id="prefs52">
 ${select('slot','目標草稿',['A','B','C'])}${field('target','速度 BPM',true)}${field('tonic','調性')}
 ${Object.entries(prefs).map(([k,v])=>field('pref'+k,v)).join('')}</div></section>`
 body.append(holder)
 $('copy52').before(els.exportedPromptArea)
 $('copy52').prepend(els.exportPromptBtn,els.copyExportedBtn)
 els.exportPromptBtn.textContent='複製分析指令';els.copyExportedBtn.textContent='下載指令 TXT'
 $('paste52').append(els.pasteJsonInput)
 $('checkRow52').append(els.modalUploadJsonTriggerBtn)
 $('apply52').prepend(els.applyPastedJsonBtn)
 els.applyPastedJsonBtn.textContent='融合目前音檔分析'
 $('prefs52').prepend(...[...fields].slice(0,3))
 $('prefs52').after(els.recomputeOfflineBtn)
 els.recomputeOfflineBtn.textContent='套用至 AI 智慧創作中心'
 old.forEach(el=>el.remove())
 $('mode52').selectedIndex=1;$('strategy52').selectedIndex=2
 for(const k of ['mode','stage'])$(k+'52').onchange=choose
 for(const k of ['scope','from','to','chunk'])$(k+'52').oninput=resetMap
 for(const k of ['platform','strategy','groups'])$(k+'52').onchange=()=>generate()
 els.pasteJsonInput.oninput=invalidate
 $('json52').onchange=async e=>{
  const file=e.target.files[0];if(!file)return
  e.target.value=''
  try{invalidate();els.pasteJsonInput.value=await file.text();check(false)}catch(err){warn(err.message)}
 }
 on('load53',resume53)
 on('forget53',async()=>{if(confirm('刪除這首歌在本機儲存的分段進度？')){await remove(idStore,sessionKey53());showToast('已刪除進度')}})
 on('next53',()=>{const i=progress53();ensure(i>=0,'所有片段已有回覆');$('scope52').selectedIndex=3;$('chunk52').selectedIndex=i;resetMap()})
 on('wav52',makeWave)
 on('map52',()=>download('time-map.json',JSON.stringify(context(),null,2)))
 on('back52',()=>tab(0))
 on('exportPromptBtn',()=>copyText(generate(true),'已複製分析指令'))
 on('copyExportedBtn',()=>download('analysis-prompt.txt',generate(true)))
 on('check52',()=>check(false))
 on('fix52',()=>check(true))
 on('compare52',()=>tab(3))
 on('applyPastedJsonBtn',apply)
 on('other52',other)
 on('more52',()=>{$('mode52').selectedIndex=4;choose();tab(0)})
 on('restore52',()=>{
  if(!base||source!==state.file)throw Error('沒有可回復的原始報告')
  if(!confirm('回復至首次融合前的報告？'))return
  renderResults(base);history=[];corrections={};base=null;resetInputs();close(false)
 })
 on('transfer52',()=>{if(!state.lastResult)throw Error('請先套用分析結果');close(false);showTransfer(state.lastResult)})
 on('recomputeOfflineBtn',sendPrefs)
}
function invalidate(){candidate=null;$('preview52').textContent=''}
function resetInputs(){
 invalidate();els.pasteJsonInput.value=''
 for(const k of ['key','genre','bpm'])$(k+'52').value=''
}
export function open52(){
 warn()
 if(source!==state.file||activeReport!==state.lastResult){
  activeReport=state.lastResult
  source=state.file;prepared=null;base=null;history=[];corrections={}
  resetInputs();$('scope52').selectedIndex=0;$('from52').value=0;$('to52').value=duration()
  $('chunk52').replaceChildren()
  for(let t=0;t<duration();t+=300)$('chunk52').add(new Option(fmt(t)+' – '+fmt(Math.min(t+300,duration())),t))
  resetMap();choose()
 }
 if(!checks().some(x=>x.checked))choose()
 progress53();generate();tab(0)
}
function download(name,content){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(content instanceof Blob?content:new Blob([content],{type:'text/plain;charset=utf-8'}))
 a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function resetMap(){
 prepared=null;invalidate()
 for(const k of ['from','to','chunk'])$(k+'52').parentElement.hidden=idx('scope')!==(k==='chunk'?3:1)
 generate()
}
function context(){
 if(!source||source!==state.file||!duration()||busy)throw Error('請先載入音檔並等待本機分析完成。')
 const scope=idx('scope'),d=duration()
 let start=scope===1?+val('from'):scope===3?+val('chunk'):0
 let end=scope===1?+val('to'):scope===3?Math.min(d,start+300):d
 if(!(start>=0&&end<=d&&end-start>=1))throw Error('請檢查起訖秒數，範圍至少一秒且不可超出原曲。')
 if(scope===2&&!prepared)throw Error('請先製作精華拼貼。')
 const map=prepared||[[0,end-start,start,end]]
 return {track_id:ref(),duration_sec:d,scope:val('scope'),map,clip_id:ref()+'-'+scope+'-'+map.map(x=>x.slice(2).join('_')).join('-')}
}
async function makeWave(){
 const file=source,scope=idx('scope')
 if(!file||!duration())throw Error('請先選取音檔')
 const m=scope===2?null:context().map[0]
 $('wav52').disabled=true;$('times52').textContent='正在本機解碼…'
 try{
  const wav=m?await sliceAudioToWavBlob(file,m[2],m[3]):await buildSmartSsmMontageWavBlob(file,state.localMeta)
  if(!wav)throw Error('此音檔無法產生所選格式，請改用全曲或指定秒數。')
  if(file!==state.file||scope!==idx('scope')||m&&String(m)!==String(context().map[0]))throw Error('範圍已改變，請重新製作')
  prepared=ranges(m?{trimmed:true,startSec:wav.startSec,endSec:wav.endSec}:{isMontage:true,segments:wav.segments},duration())
  download('analysis-'+ref()+'-'+scope+'-'+prepared[0][2]+'.wav',wav.blob)
  generate()
 }finally{$('wav52').disabled=false}
}
const checks=()=>[...$('groups52').querySelectorAll('input')]
function choose(){
 const mode=idx('mode')
 const chosen=[[0,1,2],names.map((_,i)=>i),names.map((_,i)=>i),[[0,1],[2,3],[4,5],[6,7]][idx('stage')],gaps()][mode]
 checks().forEach((c,i)=>c.checked=chosen.includes(i))
 generate()
}
function gaps(){
 const set=history.filter(h=>h.id===safeID()).map(h=>h.data)
 if(candidate?.id===safeID()&&candidate)set.push(candidate.data)
 return names.map((_,i)=>i).filter(i=>!set.some(d=>has(d,i)))
}
function safeID(){try{return context().clip_id}catch{return ''}}
function has(d,i){
 const r=d.track_overview||{},m=d.instrumentation||{}
 return !![r.estimated_bpm&&r.estimated_key&&r.genre_primary,d.sections?.length&&d.emotion_arc?.overall_mood_en,m.core_instruments?.length,m.percussion_groove&&m.bass_behavior,r.instrumental||m.vocal_production_profile||r.vocal_gender_and_style,r.instrumental||d.lyric_blueprint?.sections_skeleton?.length||d.lyric_blueprint?.rhyme_pattern_overall,m.mix_and_space_impression,d.suno_export?.style_long][i]
}
function generate(strict=false){
 $('stage52').parentElement.hidden=idx('mode')!==3
 const dsp=idx('platform')===4
 $('strategy52').disabled=dsp
 let c
 try{c=context()}catch(e){
  $('source52').textContent=$('times52').textContent=e.message
  els.exportedPromptArea.value='';$('length52').textContent=''
  if(strict)throw e
  return ''
 }
 const m=state.localMeta
 $('source52').textContent=source.name+' · '+fmt(duration())+' · '+c.scope+' · '+c.map.map(x=>fmt(x[2])+'–'+fmt(x[3])).join('、')
 $('times52').textContent=c.map.map(([a,b,x,y])=>'音檔 '+a+'–'+b+' 秒 → 原曲 '+x+'–'+y+' 秒').join('\n')
 const sel=checks().map(x=>x.checked)
 if(!sel.some(Boolean)){
  els.exportedPromptArea.value='';$('length52').textContent='沒有缺項或尚未勾選，請選擇分析項目'
  if(strict)throw Error($('length52').textContent)
  return ''
 }
 const pro=[2,3].includes(idx('mode'))
 const t={confidence:'high/medium/low/unknown',evidence:'判斷依據'},ins={}
 const sample={track_id:c.track_id,clip_id:c.clip_id,duration_sec:c.duration_sec,audio_access:dsp?'dsp_only':'audio/dsp_only/unavailable',track_overview:t}
 if(sel[0])Object.assign(t,{estimated_bpm:null,estimated_key:'音名 major/minor',time_signature:'拍號',genre_primary:'曲風'})
 if(sel[1]){
  sample.sections=[{label:'段型',start_mmss:'mm:ss',end_mmss:'mm:ss',energy_level:null,arrangement_shift:'變化',...(pro?{chords_feel:'和聲色彩',instrument_delta:'樂器進出'}:{})}]
  sample.emotion_arc={overall_mood_en:'情緒英文',climax_mmss:'mm:ss'}
 }
 if(sel[2])ins.core_instruments=[{name_en:'樂器',role:'角色',playing_style:'奏法',timbre_note:'音色',active_sections:['段型']}]
 if(sel[3])Object.assign(ins,{percussion_groove:'鼓組',bass_behavior:'低音線條'})
 if(sel[4]||sel[5])t.instrumental=null
 if(sel[4])Object.assign(ins,{vocal_production_profile:'唱腔',vocal_register_shift:'音區與和聲'})
 if(sel[5])sample.lyric_blueprint={primary_language:'語言',rhyme_pattern_overall:'押韻',sections_skeleton:[{section_label:'段型',rhyme_scheme:'韻式',delivery_feel:'氣口',lines:['字數|韻母|切分|功能']}]}
 if(sel[6])Object.assign(ins,{mix_and_space_impression:'混音空間',mix_depth_layering:'音場分層'})
 if(Object.keys(ins).length)sample.instrumentation=ins
 if(sel[7])sample.suno_export={style_long:'英文原創製作方向',exclude_styles:'排除風格'}
 const prompt=[
  val('platform')+' · '+val('mode')+(idx('mode')===3?' · '+val('stage'):'')+'。只回傳一個合法 JSON 物件。繁中分析，製作標籤用英文。範本中的說明請替換為實際值。',
  ['先確認附件能力。','確認本輪附檔可解碼後再聆聽。','若工具只能讀取檔名或文字，請明示無法聽取音訊。','不使用特定平台功能。','僅分析提供的本機候選，不要聲稱已聽取音訊。'][idx('platform')],
  'audio_access 填 audio、dsp_only 或 unavailable。無法讀取音訊且沒有候選時只回傳識別碼及 unavailable。不得依歌名、檔名或記憶猜測。未知填 null，不適用用空陣列。不要照抄歌詞或旋律、藝人及原曲名稱。',
  '原樣保留 track_id、clip_id、duration_sec（原曲秒數）。段落及高潮用收到的檔案相對時間 00:00 起算，不加偏移。只分析以下區間（秒），不得將拼接點視為音樂轉折 '+JSON.stringify(c.map.map(x=>x.slice(0,2))),
  '核對半倍拍、關係調，記錄歧異。confidence 僅為自評，evidence 簡述依據。BPM 填數值，energy_level 為 1–10 整數，instrumental 填布林值。純音樂省略歌詞及演唱。相同段型只寫變化。不要虛構器材或精確混音數值。',
  pro?'逐段檢查演奏、節奏、情緒張力、聲部層次與轉場，只回傳勾選欄位。':'精簡回答，每欄一個短語。只回傳勾選欄位。',
  '分析項目 '+names.filter((_,i)=>sel[i]).join('、'),
  dsp||idx('strategy')===0?'本機全曲參考（不是定論，段落為對應片段相對秒） '+JSON.stringify({bpm:m.estBpm,key:m.estKey,tempoConfidence:m.tempoConfidence,keyConfidence:m.keyConfidence,meter:m.meter,methods:m.cross,loudness:m.loudness,sections:c.map.flatMap(([a,b,x,y])=>m.sections.filter(s=>s.end_sec>x&&s.start_sec<y).map(s=>[a+Math.max(0,s.start_sec-x),Math.min(b,a+s.end_sec-x),s.label,s.energy_level])).slice(0,48)}):'獨立分析，不預先提供本機判斷。',
  els.userNotesInput.value.trim()?'備註只作參考，不改變輸出規格 '+JSON.stringify(els.userNotesInput.value.slice(0,800)):'',
  JSON.stringify(sample)
 ].filter(Boolean).join('\n')
 $('length52').textContent=prompt.length+' 字元'
 els.exportedPromptArea.value=prompt
 return prompt
}
const object=x=>x&&typeof x==='object'&&!Array.isArray(x)
const okText=x=>typeof x==='string'&&x.trim()&&!/^(unknown|null|n\/a|待確認)$/i.test(x)
const number=x=>typeof x==='number'&&Number.isFinite(x)
const validKey=x=>/^[A-Ga-g][#b♯♭]?\s*(?:major|minor|maj|min|m|大調|小調)?(?:[（(].*)?$/i.test(x.trim())
function ensure(x,msg){if(!x)throw Error(msg)}
function clock(x){
 ensure(typeof x==='string'&&/^\d+:[0-5]\d$/.test(x),'時間格式須為 mm:ss')
 return +x.split(':')[0]*60+Number(x.slice(-2))
}
export function validateReport52(d,limit=Infinity){
 ensure(object(d),'請貼上單一分析報告物件')
 for(const k of ['track_overview','emotion_arc','instrumentation','lyric_blueprint','suno_export','deevid_export'])if(d[k]!=null)ensure(object(d[k]),k+' 格式不符')
 const t=d.track_overview||{},ins=d.instrumentation||{},ly=d.lyric_blueprint||{}
 for(const x of [d.sections,t.genre_blend,ins.core_instruments,ins.non_speech_sfx,ly.sections_skeleton,ly.secondary_languages,d.emotion_arc?.curve_points,d.deevid_export?.pure_style_tags,d.deevid_export?.structure_cue_blocks])if(x!=null)ensure(Array.isArray(x),'清單欄位應為陣列')
 for(const x of [...(ins.core_instruments||[]),...(ly.sections_skeleton||[]),...(d.deevid_export?.structure_cue_blocks||[]),...(d.emotion_arc?.curve_points||[])])ensure(object(x)&&(!x.lines||Array.isArray(x.lines)&&x.lines.every(l=>object(l)||typeof l==='string'))&&(!x.active_sections||Array.isArray(x.active_sections)),'樂器或段落內容異常')
 if(t.estimated_bpm!=null)ensure(number(t.estimated_bpm)&&t.estimated_bpm>=30&&t.estimated_bpm<=300,'BPM 須為 30–300 的數值，未知請填 null')
 if(okText(t.estimated_key)&&!/^待確認[（(]/.test(t.estimated_key))ensure(validKey(t.estimated_key),'調性請用 G major 或 A minor 等格式')
 if(t.estimated_key!=null)ensure(typeof t.estimated_key==='string','調性須為文字')
 if(t.instrumental!=null)ensure(typeof t.instrumental==='boolean','instrumental 須填 true 或 false')
 const dur=d.duration_sec??t.duration_sec
 if(dur!=null)ensure(number(dur)&&dur>0,'原曲秒數不正確')
 let last=0
 for(const s of d.sections||[]){
  ensure(object(s)&&okText(s.label),'請填段落名稱')
  const a=number(s.start_sec)?s.start_sec:clock(s.start_mmss),b=number(s.end_sec)?s.end_sec:clock(s.end_mmss)
  ensure(a>=last&&b>a&&b<=Math.ceil(limit)+0.01,'段落時間重疊、倒置或超出分析範圍')
  if(s.energy_level!=null)ensure(Number.isInteger(s.energy_level)&&s.energy_level>=1&&s.energy_level<=10,'段落能量應為 1–10')
  last=b
 }
 ensure(t.estimated_bpm||okText(t.estimated_key)||okText(t.genre_primary)||d.sections?.length||okText(d.emotion_arc?.overall_mood_en)||ins.core_instruments?.some(x=>okText(x.name_en)||okText(x.name_zh))||Object.values(ins).some(okText)||okText(ly.rhyme_pattern_overall)||ly.sections_skeleton?.some(x=>x.lines?.length)||okText(d.suno_export?.style_long)||okText(t.vocal_gender_and_style)||t.instrumental===true,'沒有有效的音樂分析欄位，未修改目前報告。')
}
function check(repair){
 invalidate()
 const text=els.pasteJsonInput.value.trim()
 let raw,repaired=false
 try{raw=parseJsonResilient(text)}catch{
  ensure(repair,'回覆格式不完整，請檢查 JSON 或嘗試修復截斷。')
  raw=repairTruncatedJson(text)?.data;repaired=true
 }
 ensure(raw?.audio_access!=='unavailable','平台未能讀取音訊，請改用 DSP 資料模式。')
 const id=safeID(),match=!!id&&raw?.clip_id===id&&raw?.track_id===ref()
 const c=match?context():null
 const dur=raw?.duration_sec??raw?.track_overview?.duration_sec
 const max=c?.map.at(-1)[1]||dur||Infinity
 validateReport52(raw,max)
 if(raw.audio_access!=null)ensure(['audio','dsp_only'].includes(raw.audio_access),'音訊存取聲明請填 audio 或 dsp_only')
 const isFull=!!raw.api_tier_context&&!raw.clip_id
 const legacy=!raw.track_id&&!raw.clip_id&&source&&idx('scope')===0&&dur&&Math.abs(dur-duration())<=1
 const allowed=!!(match&&number(dur)&&Math.abs(dur-duration())<=1||legacy)
 const map=c?.map||[[0,max,0,max]]
 const input=structuredClone(raw)
 for(const s of input.sections||[]){
  if(number(s.start_sec))s.start_mmss=fmt(s.start_sec)
  if(number(s.end_sec))s.end_mmss=fmt(s.end_sec)
 }
 for(const s of input.lyric_blueprint?.sections_skeleton||[])if(s.lines)s.lines=s.lines.map(l=>object(l)?[l.char_or_syllable_count,l.end_rhyme_vowel_hint,l.phrasing_note,l.imagery_function_zh].join('|'):l)
 const data=normalize(input,map,{...plan(true,2,max),limit:500,types:100,lines:100,inst:64})
 validateReport52(data,dur||Infinity)
 candidate={data,raw,isFull,allowed,legacy,repaired,id,text,access:raw.audio_access||'unverified',platform:val('platform')}
 const t=data.track_overview||{}
 $('preview52').textContent=[repaired?'已修復部分資料，請逐項確認。':'格式有效',allowed?(match?'音檔與範圍識別碼相符':'舊版無識別碼，僅長度相符'):'無法配對目前音檔或範圍，禁止融合', '平台自述 '+candidate.access+' · 自評 '+(t.confidence||'未知')+'（未驗證）',t.evidence||'',textSummary(data),...(data.sections||[]).map(s=>s.start_mmss+'–'+s.end_mmss+' '+s.label)].join('\n')
 if(allowed&&idx('strategy')===2&&!repaired)tab(3)
}
function textSummary(d){
 const t=d?.track_overview||{}
 return [t.estimated_bpm?t.estimated_bpm+' BPM':'速度未知',t.estimated_key||'調性未知',t.genre_primary||'曲風未知'].join(' · ')
}
function compare(){
 const t=candidate?.data.track_overview||{},m=state.localMeta
 const delta=Math.abs(m?.estBpm-t.estimated_bpm)
 const diff=delta<=2?'速度接近':Math.min(Math.abs(m?.estBpm*2-t.estimated_bpm),Math.abs(m?.estBpm-t.estimated_bpm*2))<=3?'半倍速歧異':delta>2?'速度有差異':'速度缺少對照'
 $('diff52').textContent=[
 '本機 DSP　'+(m?.estBpm||'—')+' BPM · '+(m?.estKey||'—'),
 '目前報告　'+textSummary(state.lastResult),
 candidate?'本次回覆　'+textSummary(candidate.data)+'　'+diff+'\n'+$('preview52').textContent:'尚未貼回新資料',
 '本區間缺項　'+(gaps().map(i=>names[i]).join('、')||'無'),
 ...history.map(h=>h.platform+' · '+h.access+' · '+textSummary(h.data)),
 '已融合 '+history.length+' 次'].join('\n')
}
function merge(target,d){
 for(const key of ['track_overview','instrumentation','lyric_blueprint','emotion_arc','suno_export']){
  if(!d[key])continue
  target[key]??={}
  for(const [k,v] of Object.entries(d[key]))if(v!=null&&v!==''&&(!Array.isArray(v)||v.length))target[key][k]=structuredClone(v)
 }
 if(d.sections?.length){
  const keep=[]
  for(const old of target.sections||[]){
   let parts=[old]
   for(const s of d.sections){
    parts=parts.flatMap(o=>{
     if(o.end_sec<=s.start_sec||s.end_sec<=o.start_sec)return [o]
     const rest=[]
     if(o.start_sec<s.start_sec)rest.push({...o,end_sec:s.start_sec,end_mmss:fmt(s.start_sec)})
     if(o.end_sec>s.end_sec)rest.push({...o,start_sec:s.end_sec,start_mmss:fmt(s.end_sec)})
     return rest
    })
   }
   keep.push(...parts)
  }
  target.sections=[...keep,...structuredClone(d.sections)].sort((a,b)=>a.start_sec-b.start_sec)
  target.sections.forEach((s,i)=>{s.id='sec_'+(i+1);s.order=i+1})
  delete target.emotion_arc?.curve_points
 }
}
function finish(data,local,provider,access){
 const report=fuseGeminiWithLocalMirV4(data,local,{tierKey:'no_key',analysis51:{missing:[],mode:'手動'},scope:'manual_web_ai'})
 delete report.analysis51
 const privacy='工作站未呼叫 API。外部網站的音訊處理與資料政策依平台而定。'
 Object.assign(report.api_tier_context,{execution_mode:'manual_web_ai',selected_model_id:'使用者選擇 · '+provider,data_training_policy:'provider_dependent',audio_access:access,tier_recommendation_zh:'V5.3 手動匯入 · 音訊存取為平台自述，未經驗證。'})
 Object.assign(report.compliance_and_confidence,{billing_privacy_warning_zh:privacy,quota_budget_note_zh:'手動貼回，不計本程式 API 用量',estimated_fields_note_zh:'本機候選與網頁回覆，請試聽核對。',audio_analysis_limitations_zh:'外部音訊存取 '+access})
 if(local?.engine4)report.engine4=local.engine4
 return report
}
async function apply(){
 ensure(source&&state.file===source&&state.localMeta&&!busy&&!state.abortCtrl,'請先完成本機分析。')
 const c=candidate
 if(els.pasteJsonInput.value.trim())ensure(c&&c.text===els.pasteJsonInput.value.trim()&&c.allowed&&c.id===safeID(),'請先檢查回覆並確認歌曲、長度與分析區間一致。')
 const updates={}
 if(val('bpm')){ensure(+val('bpm')>=30&&+val('bpm')<=300,'校正 BPM 須為 30–300');updates.estimated_bpm=+val('bpm')}
 if(val('key').trim()){ensure(validKey(val('key')),'調性請用 G major 等格式');updates.estimated_key=val('key').trim()}
 if(val('genre').trim())updates.genre_primary=val('genre').trim()
 ensure(c||Object.keys(updates).length,'請先檢查 AI 結果或填入校正值')
 if(c&&(c.legacy||c.repaired||c.access==='unverified')&&!confirm('資料經修復或來源不完整，請確認是目前歌曲。繼續融合？'))return
 ensure(!base||activeReport===state.lastResult,'報告已更新，請重新開啟分析中心。')
 const original=base||structuredClone(state.lastResult||buildOfflineSkeletonResult())
 const next=c?[...history,{id:c.id,platform:c.platform,access:c.access,repaired:c.repaired,data:c.data}]:history
 const raw=structuredClone(original)
 const manual={...corrections,...updates}
 for(const item of next)merge(raw,item.data)
 const t=raw.track_overview,m=state.localMeta
 if(next.length){
  if(m.estBpm&&Math.abs(m.estBpm-t.estimated_bpm)>2)t.estimated_bpm=original.track_overview.estimated_bpm
  if(m.estKey&&t.estimated_key&&m.estKey.toLowerCase()!==t.estimated_key.toLowerCase())t.estimated_key=original.track_overview.estimated_key
 }
 Object.assign(t,manual)
 delete raw.deevid_export
 if(raw.suno_export){delete raw.suno_export.style_short;delete raw.suno_export.metatag_template}
 const latest=next.at(-1)
 const report=latest?finish(raw,m,latest.platform,latest.access):raw
 if(!latest){report.deevid_export=original.deevid_export;report.suno_export=original.suno_export}
 const final=report.track_overview
 Object.assign(final,manual)
 if(Object.keys(manual).length){
  const tags=[final.genre_primary,final.estimated_bpm&&final.estimated_bpm+' BPM',final.time_signature,final.estimated_key?.split('（')[0],report.emotion_arc?.overall_mood_en,...(report.instrumentation?.core_instruments||[]).map(i=>i.name_en)].filter(Boolean)
  const styles=tags.join(', ')
  report.suno_export={...report.suno_export,style_short:styles.slice(0,240),style_long:styles}
  report.deevid_export={...report.deevid_export,pure_style_tags:tags,bpm_key_tag:tags.slice(0,4).join(', '),combined_prompt_en:styles}
 }
 report.web52={source_analysis:original.track_overview,user_corrections:manual,rounds:next}
 for(const s of report.sections||[])s.source=next.some(x=>x.data.sections?.some(y=>y.start_sec===s.start_sec&&y.end_sec===s.end_sec))?'網頁回覆':'原報告'
 renderResults(report)
 activeReport=state.lastResult;base=original;history=next;corrections=manual
 resetInputs();close(false);$('quickTabs').querySelector('[data-view=overview]').click()
 if($('autosave53').checked){
  try{await put(idStore,sessionKey53(),{duration:duration(),base,report})}
  catch{return showToast('已融合，但本機進度保存失敗，請匯出報告')}
 }
 showToast('已更新分析，原始音訊保留')
}
function other(){
 ensure(candidate&&candidate.text===els.pasteJsonInput.value.trim(),'請先檢查與預覽')
 ensure(candidate.isFull||candidate.raw.duration_sec,'請提供完整報告或原曲長度')
 ensure(!candidate.raw.clip_id||candidate.raw.clip_id.includes('-0-'),'切片或拼貼需搭配原曲及時間對照，請使用融合')
 if(state.file&&!confirm('獨立載入會解除目前的音訊關聯，繼續嗎？'))return
 const report=candidate.isFull?candidate.raw:finish({...candidate.data,track_overview:{...candidate.data.track_overview,duration_sec:candidate.raw.duration_sec}},null,candidate.platform,candidate.access)
 clearAudio();close(false);renderResults(report)
}
function sendPrefs(){
 const values={}
 if(val('target')){ensure(+val('target')>=30&&+val('target')<=300,'速度須為 30–300');values.tempo=val('target')}
 if(val('tonic')){ensure(validKey(val('tonic')),'請確認目標調性');values.key=val('tonic')}
 for(const k in prefs)if(val('pref'+k).trim())values[k]=val('pref'+k).trim()
 const lang=els.offLangSelect,v=els.offVocalSelect,g=els.offGenreSelect
 if(g.selectedIndex>0)values.genre=g.selectedOptions[0].textContent
 if(lang.value==='instrumental'||v.value==='instrumental')values.voice='Instrumental'
 else{
  if(v.selectedIndex>0)values.voice=['','Warm female alto','Clear female soprano','Warm male baritone','Bright male tenor','Duet','Rap'][v.selectedIndex]
  if(lang.selectedIndex>0)values.language=lang.selectedOptions[0].textContent
 }
 ensure(Object.keys(values).length,'請至少填一項偏好')
 if(!confirm('若草稿已自訂 Styles，請另行核對內容。更新草稿 '+val('slot')+' 的指定欄位並清除舊的 Gemini 建議？'))return
 close(false);preferences52(idx('slot'),values)
}

function progress53(){
 const items=[...$('chunk52').options].map(o=>{
  const start=+o.value,end=Math.min(duration(),start+300)
  return [o.text,history.some(h=>h.id===ref()+'-3-'+start+'_'+end)]
 })
 $('queue53').textContent=items.map(([name,done])=>(done?'✓ 已有回覆　':'○ 待處理　')+name).join('\n')
 return items.findIndex(i=>!i[1])
}
function sessionKey53(){
 const key=state.fileFingerprint
 ensure(source&&source===state.file&&/^(chunks-)?[a-f0-9]{64}$/.test(key),'請先載入可辨識的原音檔')
 return 'web53:'+key
}
async function resume53(){
 const id=sessionKey53(),before=state.lastResult
 const saved=await read(idStore,id)
 ensure(saved?.report?.web52&&saved.duration===duration(),'找不到此音檔的進度')
 ensure(before===state.lastResult&&id===sessionKey53(),'目前音軌已更新')
 if(!confirm('以本機保存的融合報告取代目前報告並繼續？'))return
 base=saved.base
 history=saved.report.web52.rounds
 corrections=saved.report.web52.user_corrections
 renderResults(saved.report);activeReport=state.lastResult;resetInputs()
 $('scope52').selectedIndex=3
 $('chunk52').selectedIndex=Math.max(0,progress53())
 resetMap();tab(1)
}
const idStore='settings'
