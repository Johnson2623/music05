import {$,state} from './state.js'
import {copyText} from './utils.js'
import {sourceMeta} from './review.js'
import {analyzedFile} from './audioSource.js'
import {installDemoBench56} from './demoBench56.js'
import {demoData56,platform56,makePrompt56,readReply56,compare56} from './demoFlow56.js'

function localReport(m){
 const track_overview={duration_sec:m.durationSec,estimated_bpm:m.estBpm,estimated_key:m.estKey,
  tempo_confidence:m.tempoConfidence<35?'low':undefined,key_confidence:m.keyConfidence<35?'low':undefined,
  time_signature:m.meterConfidence>=55?m.meter:undefined}
 const sections=m.sections.map(s=>({...s,source:'DSP'}))
 return {track_overview,sections,engine4:m.engine4,
  instrumentation:{percussion_groove:m.groove?.drumPatternEn},
  analysis51:{localOnly:true,monoInput:m.channels===1,local_features:{tempo_confidence:m.tempoConfidence,key_confidence:m.keyConfidence,
   swing_pct:m.groove?.swingPct,crest_db:m.crestFactorDb,stereo_width:m.specStats.isStereo?m.specStats.stereoWidth:undefined}}}
}

export function installDemo56(){
 const root=$('demo56'),el=k=>$(k+'56'),all=k=>root.querySelectorAll('[data-'+k+'56]')
 const steps=['原曲分析','AI 指令','Suno 四欄','還原度對照']
 root.innerHTML=`<div class="intro56"><div><small>原曲 A ／ Suno 成品 B　·　本機比對</small><h2>從原曲分析到 Suno 編曲</h2><span>上傳你熟悉的原曲，再帶回 Suno 成品。切換試聽，逐項核對還原度。</span></div>
 <button id="open56" aria-expanded="false" aria-controls="body56">開始比對　↓</button></div>
 <div id="body56" hidden>
 <div class="row56"><button id="workspace56" hidden>帶入工作區原曲</button><span class="hint" id="link56"></span></div>
 <div id="audio56"></div>
 <div id="empty56"><b>還沒有 Suno 成品？</b> 先選原曲 A，依序取得 ChatGPT 或 Gemini 指令和 Suno 四欄。到 Suno 完成生成後，再回來選成品 B。已有兩份檔案可直接比對。請確認成品來源，程式無法驗證它是否由該提示詞生成。</div>
 <div id="flow56" hidden>
  <nav aria-label="原曲與成品比對步驟">${steps.map((s,i)=>'<button data-step56="'+(i+1)+'">0'+(i+1)+'　'+s+'</button>').join('')}</nav>
 <div id="platform56" class="row56">指令平台　<button data-platform56="chatgpt">ChatGPT</button><button data-platform56="gemini">Gemini</button></div>
 <section data-panel56="1">
 <div class="row56"><h3 id="track56"></h3><button id="down56">下載原曲分析 JSON</button></div><p id="note56" class="hint"></p><p id="palette56"></p>
 <b>段落能量</b>　<span class="hint">點選每一段，核對對應的 Suno 標籤</span>
 <div id="bars56"></div><div class="pair56" aria-live="polite"><div><strong id="label56"></strong><p id="detail56"></p></div><div><strong>Suno 段落標籤</strong><p id="tag56"></p></div></div>
 <details><summary>查看完整音樂特徵與待核對項目</summary><pre id="raw56"></pre></details></section>
 <section data-panel56="2"><h3 id="heading56"></h3><p>複製下方指令，貼到對應服務。取得回覆後，到第三步貼回 JSON，或使用原曲 A 的本機分析草稿。兩個平台共用同一份分析資料。</p>
 <textarea id="prompt56" aria-label="完整 AI 指令" readonly rows="12"></textarea>
 <div class="row56"><button id="copyAI56">複製指令</button><button id="txt56">下載 TXT</button></div></section>
 <section data-panel56="3">
 <label id="paste56" for="reply56"></label><textarea id="reply56" rows="2" placeholder="貼回 JSON 或單行 Styles，可略過"></textarea>
 <div class="row56"><button id="useReply56">套用回覆</button><button id="reset56">恢復原曲草稿</button><select id="version56" aria-label="風格版本"><option value="a">A 核心律動</option><option value="b" selected>B 完整音色</option><option value="c">C 段落動態</option></select></div>
 <p role="status" id="origin56"></p>
 <div class="pair56">${Object.entries({title:'Title',style:'Styles',exclude:'Exclude Styles',lyrics:'Lyrics'}).map(([k,t])=>'<div><div class="row56"><label for="'+k+'56">'+t+'</label><button class="sm" data-copy56="'+k+'">複製 '+t+'</button></div><textarea readonly rows="'+(['lyrics','style'].includes(k)?6:2)+'" id="'+k+'56"></textarea></div>').join('')}</div>
 <h3>哪些特徵寫進了文字？</h3><div id="match56"></div><p class="hint">只核對 Styles 中的名稱和數值，以及 Lyrics 的段落順序。同義詞可能漏判。聲音差異請到還原度對照試聽。</p></section>
 <section data-panel56="4"><div id="bench56"></div></section>
 <div class="row56"><button id="back56">← 上一步</button><button id="next56">下一步</button></div></div></div>`
 const body=el('body'),open=el('open')
 let data,step=1,platform='chatgpt',slot
 const slots=new Map()
 const bench=installDemoBench56(el('audio'),el('bench'),load,()=>show(4),download)
 function output(){
  const o=slot.result||data.sample
  for(const opt of el('version').options)opt.disabled=!o['track_'+opt.value+'_styles']
  el('version').value=slot.version
  const style=o['track_'+slot.version+'_styles']
  el('style').value=style;el('title').value=o.title_zh||o.title_en;el('lyrics').value=o.lyrics_with_tags;el('exclude').value=o.exclude_styles
  el('origin').textContent=slot.result?'已套用你貼回的 '+platform56[platform]+' 內容。空欄代表未提供。'+(o.review_zh||''):'依原曲 A 整理的草稿，未呼叫外部 AI。空欄可自行補充，Lyrics 僅列結構標籤。'
  el('match').replaceChildren(...compare56(data.r,style,o.lyrics_with_tags).map(row=>{
   const div=document.createElement('div')
   for(const [i,v] of row.entries()){const n=document.createElement(i===1?'span':'b');n.textContent=v;div.append(n)}
   return div
  }))
 }
 function choose(p){
  platform=p
  const key=p
  if(!slots.has(key))slots.set(key,{version:'b',raw:''})
  slot=slots.get(key)
  for(const b of all('platform'))b.setAttribute('aria-pressed',b.dataset.platform56===p)
  el('heading').textContent=platform56[p]+' 原曲指令 · '+data.r.sections.length+' 段'
  el('paste').textContent='貼回 '+platform56[p]+' 的實際回覆（選填，僅留在本頁）'
  el('reply').value=slot.raw
  el('prompt').value=makePrompt56(data,p)
  output()
 }
 function load(meta,file,report){
  slots.clear();data=slot=null
  el('flow').hidden=!meta;el('empty').hidden=!!meta
  for(const k of ['prompt','reply','style','title','lyrics','exclude'])el(k).value=''
  for(const k of ['bars','raw','track','palette','label','detail','tag','note','match','origin','heading'])el(k).replaceChildren()
  if(!meta)return
  const origin=report?'原曲 A 搭配同檔 Gemini 分析。下方指令沿用報告的分析範圍，A/B 比對採用兩份音檔的全曲量測。':'原曲 A 的本機分析。節拍、調性、律動與段落名稱為推估，樂器與人聲請自行聽辨。'
  data=demoData56(report||localReport(meta),origin)
  data.document.audio_source.filename=file.name
  const {track:t,sections:ss,instruments:inst,production:p}=data.r
  el('note').textContent=origin+(data.r.coverage.excerpt?' 此報告只涵蓋節選。':'')+(report?'':' 遇到半拍或倍速，請試聽確認。若要補充逐段配器，可在工作區分析同一音檔後按「帶入工作區原曲」。')
  el('track').textContent=[file.name,t.genre_primary,t.estimated_bpm&&t.estimated_bpm+' BPM',t.time_signature,t.estimated_key].filter(Boolean).join('　·　')
  el('palette').textContent=[t.vocal_gender_and_style,...inst.map(i=>i.name_en||i.name_zh),p.percussion_groove].filter(Boolean).join('  /  ')
  el('raw').textContent=JSON.stringify(data.r,null,2)
  const chart=el('bars')
  chart.replaceChildren(...ss.map((s,i)=>{
   const b=document.createElement('button'),bar=document.createElement('i')
   bar.style.height=Math.min(10,Math.max(0,Number(s.energy_level)||0))*5+'px'
   b.append(bar,String(i+1).padStart(2,'0'));b.title=s.label||'未標段'
   b.setAttribute('aria-label',(i+1)+' '+b.title)
   b.onclick=()=>{
    for(const other of chart.children)other.setAttribute('aria-pressed',other===b)
    el('label').textContent=[s.start_mmss,s.end_mmss,s.label,s.energy_level&&'能量 '+s.energy_level+'/10'].filter(Boolean).join('　')
    el('detail').textContent=[s.dynamic_role,s.arrangement_shift,s.chords_feel,s.transition_sfx].filter(Boolean).join(' · ')||'請試聽原曲，核對這一段的強弱變化。'
    el('tag').textContent=data.sample.lyrics_with_tags.split('\n')[i]||''
   }
   return b
  }))
  if(ss.length)chart.firstChild.click()
  else{el('label').textContent='報告缺少段落';el('detail').textContent=el('tag').textContent=''}
  choose(platform);show(1)
 }
 function show(n){
  if(n!==step)bench.pause()
  step=n
  for(const b of all('step'))b.setAttribute('aria-pressed',Number(b.dataset.step56)===n)
  for(const section of all('panel'))section.hidden=Number(section.dataset.panel56)!==n
  el('platform').hidden=n===1||n===4
  el('back').hidden=n===1;el('next').textContent=n===4?'收合比對':'下一步 · '+steps[n]+' →'
 }
 function sync(){
  const available=!!(state.file&&sourceMeta)
  el('workspace').hidden=!available
  el('link').textContent=available?'工作區 · '+state.file.name+'（帶入會重設本區，含成品 B）':'音檔只在本機處理。這裡不會自動呼叫 AI 或 Suno。'
 }
 function useWorkspace(){
  if(!sourceMeta||!state.file)return
  const report=state.lastResult&&analyzedFile.get(state.lastResult)===state.file?state.lastResult:null
  bench.use(state.file,sourceMeta,report)
 }
 el('workspace').onclick=useWorkspace
 document.addEventListener('studio-report',()=>queueMicrotask(sync))
 document.addEventListener('studio-update',sync)
 sync()
 open.onclick=()=>{
  body.hidden=!body.hidden;open.setAttribute('aria-expanded',!body.hidden)
  open.textContent=body.hidden?'開始比對　↓':'收合比對　↑'
  if(body.hidden)bench.pause()
  else if(!bench.file)useWorkspace()
  root.scrollIntoView({block:'start'})
 }
 function go(n){show(n);root.querySelector('nav').scrollIntoView({block:'start'})}
 for(const b of all('step'))b.onclick=()=>go(+b.dataset.step56)
 for(const b of all('platform'))b.onclick=()=>choose(b.dataset.platform56)
 for(const b of all('copy'))b.onclick=()=>copyText(el(b.dataset.copy56).value)
 el('next').onclick=()=>step<4?go(step+1):open.click()
 el('back').onclick=()=>go(step-1)
 el('copyAI').onclick=()=>copyText(el('prompt').value)
 el('reply').oninput=e=>slot.raw=e.target.value
 el('version').onchange=e=>{slot.version=e.target.value;output()}
 el('useReply').onclick=()=>{
  try{
   const o=readReply56(el('reply').value)
   slot.result=o;slot.version=o.track_b_styles?'b':o.track_a_styles?'a':'c';output()
  }catch(e){el('origin').textContent=e.message+' 原有四欄已保留。'}
 }
 el('reset').onclick=()=>{slot.result=null;slot.version='b';slot.raw=el('reply').value='';output()}
 function download(name,text){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:name.endsWith('json')?'application/json':'text/plain;charset=utf-8'}))
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 }
 el('down').onclick=()=>download('suno-original-A.json',JSON.stringify(data.document,null,2))
 el('txt').onclick=()=>download('suno-'+platform+'.txt',el('prompt').value)
}
