import {canonical54,section54,bare54} from './craft54.js'
import {beats53} from './compact53.js'
import {state,$} from './state.js'
import {GEMINI_API_BASE} from './config.js'
const prefs5={title53:'作品名稱',language:'演唱語言',meter:'拍號與速度感',length:'目標時長',lufs:'目標 LUFS'}
const extra5={playing:'演奏手法',drums:'鼓組律動',bass:'Bass 低音線條',singing:'人聲與唱腔',mix:'混音與空間',prosody:'歌詞音節與押韻架構'}
const box=document.createElement('section')
box.id='composer'
box.hidden=true
$('stepCard2').after(box)
box.innerHTML=`
<header><div><small>STUDIO 05　/　CREATE</small><h2>AI 智慧創作中心</h2></div><div><button id="guide5">創作教學</button> <button id="close5">收合 ↑</button></div></header>
<div class="ref5"><b>原曲分析 · 唯讀</b>　<span id="ref5"></span> <button id="take5">帶入速度與調性</button></div>
<details class="analysisFold" id="lyricPanel5" hidden><summary>原曲歌詞架構 · 音節、押韻與氣口</summary><div id="lyricSource5"></div></details>
<div class="bar5"><button data-slot="0">A　木吉他民謠</button><button data-slot="1">B　流行樂團</button><button data-slot="2">C　電影配樂</button></div>
<div class="split5"><div>
<h3>01　目標創作</h3>
<label>主題與情緒走向<input data-f="idea" placeholder="例如 清晨出發，從孤獨走向希望"></label>
<div class="pair5"><label>速度 BPM<input data-f="tempo" type="number" min="30" max="300"></label><label>調性<input data-f="key"></label></div>
<label>參考曲風<input data-f="genre"></label><div class="pair5"><label>參考情緒<input data-f="mood"></label><label>參考樂器<input data-f="instruments"></label></div>
<label>曲風與樂器<input data-f="style"></label>
<div class="pair5"><label>演唱<select data-f="voice"><option>Soft lead vocal</option><option>Powerful lead vocal</option><option>Duet</option><option>Instrumental</option><option>Warm female alto</option><option>Clear female soprano</option><option>Warm male baritone</option><option>Bright male tenor</option><option>Rap</option></select></label><label>排除風格<input data-f="exclude"></label></div>
<details class="analysisFold" id="extra5"><summary>進階編曲與押韻參考</summary>
${Object.entries({...extra5,...prefs5}).map(([k,title])=>'<label>'+title+'<textarea rows="2" data-f="'+k+'"></textarea></label>').join('')}
<p class="hint">純配樂保留人聲與押韻設定，輸出時略過這兩欄。押韻架構會加入演唱版完整指令。</p></details>
<label>段落與編曲 · 每行一段，填寫名稱、小節和指示<textarea rows="5" data-f="form"></textarea></label>
<div class="bar5"><button id="pull5">讀取 Suno 專區歌詞</button><button id="align5">依歌詞標籤排列</button></div>
<label>歌詞 · 用 [Verse]、[Chorus] 等標記分段<textarea rows="6" data-f="words" placeholder="[Verse]"></textarea></label>
</div><div>
<h3>02　Suno 提示詞</h3>
<label>Styles · 可直接修改<textarea rows="4" id="style5"></textarea></label>
<div class="bar5"><button data-copy="style5">複製 Styles</button><button id="reset5">恢復自動組合</button><span id="count5"></span></div>
<label>Lyrics · 依編曲組合<textarea rows="7" readonly id="lyrics5"></textarea></label>
<div class="bar5"><button data-copy="lyrics5">複製 Lyrics</button><button id="neg5">複製排除風格</button></div>
<div id="check5" role="status"></div>
<h3>03　影音配樂</h3>
<div class="bar5"><label>載入影片<input type="file" accept="video/*" id="movie5"></label><label>試配音樂<input type="file" accept="audio/*" id="music5"></label></div>
<video id="vid5" controls playsinline muted hidden></video><audio id="aud5"></audio>
<div class="bar5"><button id="cue5">＋ 標記播放位置</button><span id="duration5">影片預設靜音</span></div>
<label>畫面與音樂提示 · 每行填秒數及事件<textarea rows="3" data-f="cues" placeholder="0 空景，鋼琴淡入&#10;12 人物現身，加入弦樂"></textarea></label>
</div></div>
<label>AI 編曲與配樂指令 · 僅含目前版本<textarea rows="5" readonly id="brief5"></textarea></label>
<div class="bar5"><button data-copy="brief5">複製完整指令</button><button id="ai5" class="primary">Gemini 配樂建議</button><button id="export5">匯出三版 JSON</button><span id="save5"></span></div>
<p class="hint">各版文字自動保存在此瀏覽器。影片與試配音樂共用，僅供本機預覽。Gemini 會在確認後傳送上方文字，可能產生費用。</p>
<pre id="reply5"></pre>`
const storage='studio.creator.v5'
const presets=[
 ['Acoustic folk, fingerpicked guitar, warm cello',82,'G major','Soft lead vocal','heavy drums','Intro 4 guitar\nVerse 8 intimate\nChorus 8 add cello\nOutro 4 fade'],
 ['Anthemic pop, electric guitar, live drums',118,'D major','Powerful lead vocal','distortion','Verse 8 sparse\nPre-Chorus 4 build\nChorus 8 full band\nBridge 4 breakdown\nChorus 8 lift'],
 ['Cinematic ambient, felt piano, orchestral strings',72,'A minor','Instrumental','vocals','Intro 4 stillness\nBuild 8 rising strings\nClimax 8 orchestra\nOutro 4 resolve']
]
let drafts=presets.map(([style,tempo,key,voice,exclude,form])=>({style,tempo:String(tempo),key,voice,exclude,form,words:'',idea:'',cues:'',custom:null,reply:''}))
try{
 const saved=JSON.parse(localStorage.getItem(storage))
 if(saved?.length===3&&drafts.every((d,i)=>Object.keys(d).every(k=>typeof saved[i]?.[k]==='string'||k==='custom'&&saved[i]?.[k]===null))) drafts=saved
}catch{}
for(const d of drafts)for(const k of ['genre','mood','instruments',...Object.keys(extra5),...Object.keys(prefs5)])if(typeof d[k]!=='string')d[k]=''
let index=0
try{index=[0,1,2].includes(+localStorage.getItem(storage+'.active'))?+localStorage.getItem(storage+'.active'):0}catch{}
for(const d of drafts){if(d.voice53)d.voice=d.voice53;delete d.voice53}
const current=()=>drafts[index]
const fields=[...box.querySelectorAll('[data-f]')]
const ref=()=>state.lastResult?.track_overview
function uncertain51(report){
 if(report?.web52)return true
 const a=report?.analysis51
 return a&&(a.confidence!=='high'||a.rescued||a.checks?.some?.(c=>c?.status!=='一致'))
}
function refresh(){
 if(!state.lastResult){$('lyricPanel5').hidden=true;$('lyricSource5').replaceChildren()}
 const r=ref()
 $('ref5').textContent=r?[r.duration_mmss,r.estimated_bpm?r.estimated_bpm+' BPM':'速度待確認',r.estimated_key,r.genre_primary].filter(Boolean).join(' · '):'尚無報告，可直接創作'
 $('take5').disabled=!r
}
function parse(d){
 const parts=[],warning=[]
 for(const line of d.form.split('\n').filter(x=>x.trim())){
  const m=line.trim().match(/^(.+?)\s+(\d+)(?:\s+(.*))?$/)
  if(!m||+m[2]<1||+m[2]>256){warning.push('請修正段落 '+line);continue}
  parts.push({name:m[1],bars:+m[2],note:m[3]||''})
 }
 const blocks=[]
 for(const line of d.words.split('\n')){
  const tag=line.trim().match(/^\[([^\]]+)\]$/)
  if(tag&&section54(line))blocks.push({name:tag[1].split(/[|｜·]/)[0].trim().replace(/ (\d+)$/,' #$1'),lines:[]})
  else if(blocks.length)blocks.at(-1).lines.push(line)
  else if(line.trim())blocks.push({name:'Verse',lines:[line]})
 }
 return {parts,blocks,warning}
}
const match=(a,b)=>canonical54(a.name)===canonical54(b.name)
function compose(d){
 const {parts,blocks,warning}=parse(d)
 const inst=d.voice==='Instrumental'
 const valid=+d.tempo>=30&&+d.tempo<=300
 if(!valid)warning.push('速度請填 30–300')
 if(!parts.length)warning.push('請加入編曲段落')
 const meterName=beats53(d.meter)?d.meter:'4/4（估算預設）'
 const seconds=valid?Math.round(parts.reduce((s,p)=>s+p.bars,0)*60*(beats53(d.meter)||4)/d.tempo):0
 const styles=d.custom??[d.genre,d.mood,d.instruments,d.style,d.idea,valid?d.tempo+' BPM':'',d.key,d.voice53||d.voice,inst?'':d.language,d.meter,d.playing,d.drums,d.bass,inst?'':d.singing,d.mix].filter(Boolean).join(', ')
 if(styles.length>1000)warning.push('Styles 偏長，請確認平台限制')
 if(inst&&d.words.trim())warning.push('純配樂已保留草稿並略過歌詞')
 let lyrics=parts.map(p=>{
  const i=blocks.findIndex(b=>match(p,b))
  const lines=inst||i<0?[]:blocks.splice(i,1)[0].lines
  if(lines.filter(x=>x.trim()).length>p.bars)warning.push(p.name+' 歌詞較密')
  if(!inst&&!lines.join('').trim()&&/verse|chorus|主歌|副歌/i.test(p.name))warning.push(p.name+' 尚缺歌詞')
  return '['+[p.name,p.bars+' bars',p.note].filter(Boolean).join(' · ')+']\n'+lines.join('\n')
 }).join('\n\n')
 if(!inst&&d.words.trim()&&(blocks.some(b=>b.lines.some(l=>l.trim()))||bare54(lyrics)!==bare54(d.words))){
  lyrics=d.words
  warning.push('歌詞與編曲順序或標籤未配對，保留完整歌詞。可按「依歌詞標籤排列」調整。')
 }
 let prev=-1
 for(const line of d.cues.split('\n').filter(x=>x.trim())){
  const m=line.trim().match(/^(\d+(?:\.\d+)?)\s+.+/)
  if(!m||+m[1]<=prev)warning.push('請依時間遞增填寫秒數及事件')
  else {prev=+m[1];if(prev>seconds)warning.push('標記超出編曲估計長度')}
 }
 if(prev>video.duration)warning.push("標記已超過影片長度")
 const brief=['請設計原創配樂，以繁體中文提供分段樂器、動態與轉場建議，另給英文 Suno Styles。保留所附歌詞，不補寫歌詞。',d.title53?'作品名稱 '+d.title53:'','主題 '+d.idea,d.length?'目標時長 '+d.length:'',d.lufs?'目標 LUFS '+d.lufs:'','Styles: '+styles,'Exclude: '+d.exclude,meterName+' · '+seconds+' s',lyrics,...(!inst&&d.prosody?['歌詞音節與押韻參考',d.prosody]:[]),video.duration?'影片長度 '+video.duration.toFixed(1)+' 秒，依此調整段落長度':'','畫面時間點（秒）',d.cues].join('\n')
 return {styles,lyrics,seconds,brief,warning,meterName}
}
const video=$('vid5'),audio=$('aud5')
function render(){
 const d=current(),r=compose(d)
 const sel=box.querySelector('[data-f=voice]')
 if(!Array.from(sel.options).some(o=>o.value===d.voice))sel.add(new Option(d.voice||'未指定',d.voice))
 for(const f of fields)if(f.value!==d[f.dataset.f])f.value=d[f.dataset.f]
 for(const b of box.querySelectorAll('[data-slot]'))b.setAttribute('aria-pressed',+b.dataset.slot===index)
 $('style5').value=r.styles
 $('count5').textContent=r.styles.length+' 字 · '+(d.custom===null?'自動':'手動鎖定')
 $('lyrics5').value=r.lyrics
 $('brief5').value=r.brief
 if(video.duration)r.warning.push('與影片相差 '+(r.seconds-video.duration).toFixed(1)+' 秒')
 $('check5').textContent=[r.meterName+' 預估 '+r.seconds+' 秒',...r.warning].join('　·　')
 $('reply5').textContent=d.reply
 try{localStorage.setItem(storage,JSON.stringify(drafts));localStorage.setItem(storage+'.active',index);$('save5').textContent='已存於本機';return true}catch{$('save5').textContent='儲存失敗，請匯出';return false}
}
function edit(values){if(values.voice&&!values.voice53)delete current().voice53;Object.assign(current(),values,{reply:''});return render()}
for(const f of fields)f.oninput=()=>edit({[f.dataset.f]:f.value})
$('style5').oninput=e=>edit({custom:e.target.value})
$('reset5').onclick=()=>edit({custom:null})
$('create5').onclick=()=>{
 box.hidden=false;refresh();render();box.scrollIntoView({block:'start'})
}
$('close5').onclick=()=>{video.pause();box.hidden=true;$('create5').focus()}
$('take5').onclick=()=>{
 const r=ref()
 if(!r)return
 if(uncertain51(state.lastResult)&&!confirm('速度或調性仍需核對，仍要帶入候選值嗎？'))return
 const values={}
 if(+r.estimated_bpm>0)values.tempo=String(r.estimated_bpm)
 if(r.estimated_key&&!/待確認|unknown/i.test(r.estimated_key))values.key=r.estimated_key.split('（')[0]
 edit(values)
}
$('pull5').onclick=()=>{
 const words=$('userLyricsInput').value
 if(!words.trim())return alert('Suno 專區還沒有歌詞')
 if(!current().words||confirm('取代目前版本的歌詞？'))edit({words})
}
$('align5').onclick=()=>{
 const {parts,blocks}=parse(current())
 if(!blocks.length)return alert('請先輸入歌詞')
 if(!confirm('依照歌詞重排編曲，會移除沒有歌詞標籤的段落。繼續嗎？'))return
 edit({form:blocks.map(b=>{
  const i=parts.findIndex(p=>match(b,p))
  const p=i<0?null:parts.splice(i,1)[0]
  return [b.name,p?.bars||Math.max(4,Math.ceil(b.lines.length/4)*4),p?.note].filter(Boolean).join(' ')
 }).join('\n')})
}
async function copy(text){
 try{await navigator.clipboard.writeText(text);$('save5').textContent='已複製'}
 catch{prompt('請手動複製',text)}
}
$('neg5').onclick=()=>copy(current().exclude)
box.onclick=e=>{
 const {slot,copy:id}=e.target.dataset
 if(slot!==undefined){index=+slot;render()}
 if(id)copy($(id).value)
}
$('export5').onclick=()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(drafts.map(d=>({...d,...compose(d)})),null,2)],{type:'application/json'}))
 a.download='studio-5-drafts.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
for(const [id,media] of [['movie5',video],['music5',audio]]){
 $(id).onchange=e=>{
  const f=e.target.files[0];if(!f)return
  video.pause();audio.pause()
  if(media.src)URL.revokeObjectURL(media.src)
  media.src=URL.createObjectURL(f)
  video.hidden=!video.src
 }
 media.onerror=()=>$('duration5').textContent='瀏覽器無法解碼，請更換檔案'
}
video.onloadedmetadata=()=>{$('duration5').textContent='影片 '+video.duration.toFixed(1)+' 秒';render()}
function sync(){
 if(!audio.readyState||!video.src)return
 if(Math.abs(audio.currentTime-video.currentTime)>.18)audio.currentTime=Math.min(audio.duration,video.currentTime)
 if(!video.paused&&audio.paused&&video.currentTime<audio.duration)audio.play().catch(()=>$('duration5').textContent='請重新按影片播放鍵')
}
video.onplay=video.onseeked=audio.onloadedmetadata=sync
video.ontimeupdate=()=>{if(!video.paused)sync()}
video.onpause=video.onwaiting=()=>audio.pause()
video.onplaying=sync
video.onratechange=()=>audio.playbackRate=video.playbackRate
$('cue5').onclick=()=>{
 edit({cues:[current().cues.trim(),video.currentTime.toFixed(2)+' '].filter(Boolean).join('\n')})
 const f=box.querySelector('[data-f=cues]');f.focus();f.setSelectionRange(f.value.length,f.value.length)
}
$('ai5').onclick=async()=>{
 const key=state.apiKey.trim(),model=state.modelId
 if(!key||!model)return alert('請先在分析設定選擇 Gemini 模型並輸入 API Key')
 if(!confirm('將目前完整指令（含已配對歌詞和時間點）送交 '+model+'，可能計費。繼續嗎？'))return
 const d=current(),text=compose(d).brief,button=$('ai5')
 button.disabled=true;button.textContent='正在產生建議…'
 try{
  const res=await fetch(GEMINI_API_BASE+'/v1beta/models/'+encodeURIComponent(model)+':generateContent',{
   method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},
   body:JSON.stringify({contents:[{role:'user',parts:[{text}]}]}),signal:AbortSignal.timeout(65000)
  })
  if(!res.ok)throw Error()
  const reply=(await res.json()).candidates?.[0]?.content?.parts?.map(p=>p.text).join('\n')
  if(!reply)throw Error()
  if(compose(d).brief===text){d.reply=reply;render()}else alert('草稿已變更，請重新產生建議')
 }catch{alert('未取得 Gemini 建議，請檢查模型、金鑰、網路及額度')}
 finally{button.disabled=false;button.textContent='Gemini 配樂建議'}
}
document.addEventListener('studio-report',refresh)
$('guide5').onclick=()=>{
 $('openManualBtn').click()
 const tab=document.querySelector('[data-manual-tab="creator"]')
 tab.click()
 tab.focus()
}

const chooser=document.createElement('dialog')
chooser.id='import5'
chooser.setAttribute('aria-labelledby','importTitle5')
chooser.innerHTML=`<h2 id="importTitle5">選取原曲特徵</h2>
<label>目標草稿 <select id="dest5"><option>A</option><option>B</option><option>C</option></select></label>
<p>只取代勾選欄位，並清除該版舊的 Gemini 建議。歌詞、畫面標記和手動 Styles 保留。</p>
<div id="options5"></div><p id="warn5" role="status"></p>
<div class="bar5"><button id="cancel5">取消</button><button class="primary" id="apply5">確認帶入</button></div>`
document.body.append(chooser)
const clean5=x=>typeof x==='string'&&!/待確認|unknown|unspecified|不確定|^N\/A$/i.test(x)?x.replace(/\s+/g,' ').trim():''
const list5=x=>Array.isArray(x)?x:[]
function showTransfer(report){
 const r=report.track_overview||{},arc=report.emotion_arc||{}
 const inst=report.instrumentation||{},lb=report.lyric_blueprint||{}
 const join=(items,sep=' · ')=>items.map(clean5).filter(Boolean).join(sep)
 const prosody=join([lb.rhyme_pattern_overall,...list5(lb.sections_skeleton).map(s=>{
  const lines=list5(s?.lines).map(l=>join([l?.char_or_syllable_count==null?'':String(l.char_or_syllable_count),l?.end_rhyme_vowel_hint,l?.phrasing_note],'/'))
  const info=join([s?.rhyme_scheme,s?.syllable_density,s?.delivery_feel,join(lines,'、')])
  return info?join([s?.section_label,info]):''
 })],'\n')
 const values={
  playing:join(list5(inst.core_instruments).map(i=>clean5(i?.playing_style)?join([clean5(i?.name_en)||i?.name_zh,i.playing_style],' — '):'')),
  drums:clean5(inst.percussion_groove),bass:clean5(inst.bass_behavior),
  singing:r.instrumental?"":join([r.vocal_gender_and_style,inst.vocal_production_profile,inst.vocal_register_shift,inst.vocal_technique_detail]),
  mix:join([inst.mix_and_space_impression,inst.mix_depth_layering,inst.mastering_and_reverb_profile]),prosody,
  genre:clean5(r.genre_primary),mood:clean5(arc.overall_mood_en)||clean5(arc.overall_mood_zh),
  instruments:[...new Set(list5(report.instrumentation?.core_instruments).map(i=>clean5(i?.name_en)||clean5(i?.name_zh)||clean5(i)).filter(Boolean))].join(', '),
  tempo:r.estimated_bpm>=30&&r.estimated_bpm<=300?String(+r.estimated_bpm):'',
  key:clean5(r.estimated_key).split('（')[0],form:''
 }
 const sections=list5(report.sections).filter(s=>clean5(s?.label)&&s.end_sec>s.start_sec)
 const dest=$('dest5'),root=$('options5'),checks={}
 dest.selectedIndex=index
 root.replaceChildren()
 for(const [k,title] of Object.entries({genre:'曲風',mood:'情緒',instruments:'樂器',tempo:'速度 BPM',key:'調性',form:'編曲段落 · 依草稿拍號估算',...extra5})){
  const label=document.createElement('label'),input=document.createElement('input'),span=document.createElement('span')
  input.type='checkbox';input.value=k;checks[k]=input
  span.textContent=values[k]||'資料不足或待確認'
  label.append(input,title,span);root.append(label)
  input.disabled=!values[k]
  input.onchange=preview
 }
 function preview(){
  const d=drafts[dest.selectedIndex],bpm=+(checks.tempo.checked?values.tempo:d.tempo)
  const lines=sections.map(s=>{
   const bars=Math.max(1,Math.round((s.end_sec-s.start_sec)*bpm/(60*(beats53(d.meter)||4))))
   const name=clean5(s.label).replace(/ (\d+)(?= |$)/g,' #$1')
   return bars>256?'':[name,bars,clean5(s.arrangement_shift)||clean5(s.dynamic_role)].join(' ').trim()
  })
  values.form=bpm>=30&&bpm<=300&&lines.every(Boolean)?lines.join('\n'):''
  checks.form.disabled=!values.form
  if(!values.form)checks.form.checked=false
  checks.form.nextElementSibling.textContent=values.form||'請確認速度、段落時間與長度'
  $('warn5').textContent=[d.custom!==null?'Styles 已手動鎖定，帶入後可恢復自動組合。':'',checks.form.checked?'將取代原編曲，請核對歌詞配對。':''].join(' ')
  $('apply5').disabled=!Object.values(checks).some(c=>c.checked)
 }
 dest.onchange=preview
 $('cancel5').onclick=()=>chooser.close()
 $('apply5').onclick=()=>{
  if(report!==state.lastResult){chooser.close();return alert('原曲報告已更新，請重新選取')}
  if(uncertain51(report)&&(checks.tempo.checked||checks.key.checked)&&!confirm('本機與模型尚未充分確認，仍要帶入所選速度或調性嗎？'))return
  index=dest.selectedIndex
  edit(Object.fromEntries(Object.entries(values).filter(([k])=>checks[k].checked&&!checks[k].disabled)))
  $('extra5').open=Object.keys(extra5).some(k=>checks[k].checked)
  chooser.close();$('create5').click()
 }
 preview();chooser.showModal();chooser.scrollTop=0
}
document.addEventListener('click',e=>{
 if(e.target.id==='transfer5'&&state.lastResult)showTransfer(state.lastResult)
})

export {showTransfer}
export function preferences52(slot,values){
 index=slot;edit(values);$('extra5').open=true;$('create5').click()
}
export function read53(i){
 const d=drafts[i]
 return {...d,styles:compose(d).styles}
}
export function commit53(i,values){
 const old=drafts[i],oldIndex=index
 index=i;drafts[i]={...old}
 if(edit(values))return true
 drafts[i]=old;index=oldIndex;render();return false
}

export const versions54=()=>({active:index,items:structuredClone(drafts)})
export function checkVersions54(obj){
 if(!obj||!Array.isArray(obj.items)||obj.items.length!==3||![0,1,2].includes(obj.active))throw Error('版本資料無效')
 return {active:obj.active,items:obj.items.map(item=>{
  const keys=['style','tempo','key','voice','exclude','form','words','idea','cues','reply','genre','mood','instruments',...Object.keys(extra5),...Object.keys(prefs5)]
  if(!item||keys.some(k=>typeof item[k]!=='string')||!(item.custom===null||typeof item.custom==='string'))throw Error('創作草稿格式不完整')
  return Object.fromEntries([...keys,'custom'].map(k=>[k,item[k]]))
 })}
}
export function replaceVersions54(data){
 const prev=versions54()
 drafts=data.items;index=data.active
 if(render())return
 drafts=prev.items;index=prev.active;render();throw Error('儲存空間不足')
}
