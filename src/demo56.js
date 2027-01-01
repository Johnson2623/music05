import {$,state} from './state.js'
import {copyText} from './utils.js'
import {DEMO_RESULTS} from './examples.js'
import {demoReport56} from './demoReport56.js'
import {installDemoBench56} from './demoBench56.js'
import {demoData56,platform56,makePrompt56,readReply56,compare56} from './demoFlow56.js'

export function installDemo56(){
 const root=$('demo56'),el=k=>$(k+'56'),all=k=>root.querySelectorAll('[data-'+k+'56]')
 const steps=['原曲分析','AI 指令','Suno 四欄','成品對照']
 root.innerHTML=`<div class="intro56"><div><small>DEMO　／　免 API Key</small><h2>從原曲分析到 Suno 編曲</h2><span>逐段看懂 ChatGPT 與 Gemini 指令如何保留音樂特徵</span></div>
 <div class="mini56" aria-hidden="true">${demoReport56.sections.map(s=>'<i style="height:'+s.energy_level*5+'px"></i>').join('')}</div>
 <button id="open56" aria-expanded="false" aria-controls="body56">開啟 DEMO　↓</button></div>
 <div id="body56" hidden>
 <div class="row56"><label>示範來源　<select id="song56"><option value="worship">當代敬拜 · 蘆葦岸的晨禱</option></select></label><button id="down56">下載示範 JSON</button></div>
 <p id="note56" class="hint"></p>
 <nav aria-label="示範步驟">${steps.map((s,i)=>'<button data-step56="'+(i+1)+'">0'+(i+1)+'　'+s+'</button>').join('')}</nav>
 <div id="platform56" class="row56">指令平台　<button data-platform56="chatgpt">ChatGPT</button><button data-platform56="gemini">Gemini</button></div>
 <section data-panel56="1">
 <h3 id="track56"></h3><p id="palette56"></p>
 <b>段落能量</b>　<span class="hint">點選每一段，核對對應的 Suno 標籤</span>
 <div id="bars56"></div><div class="pair56" aria-live="polite"><div><strong id="label56"></strong><p id="detail56"></p></div><div><strong>Suno 段落標籤</strong><p id="tag56"></p></div></div>
 <details><summary>查看完整音樂特徵與待核對項目</summary><pre id="raw56"></pre></details></section>
 <section data-panel56="2"><h3 id="heading56"></h3><p>複製下方指令，貼到對應服務。取得回覆後，到第三步貼回 JSON，或直接看本機範例。兩個平台共用同一份分析資料。</p>
 <textarea id="prompt56" aria-label="完整 AI 指令" readonly rows="12"></textarea>
 <div class="row56"><button id="copyAI56">複製指令</button><button id="txt56">下載 TXT</button></div></section>
 <section data-panel56="3">
 <label id="paste56" for="reply56"></label><textarea id="reply56" rows="2" placeholder="貼回 JSON 或單行 Styles，可略過"></textarea>
 <div class="row56"><button id="useReply56">套用回覆</button><button id="reset56">恢復本機範例</button><select id="version56" aria-label="風格版本"><option value="a">A 核心律動</option><option value="b" selected>B 完整音色</option><option value="c">C 段落動態</option></select></div>
 <p role="status" id="origin56"></p>
 <div class="pair56">${Object.entries({title:'Title',style:'Styles',exclude:'Exclude Styles',lyrics:'Lyrics'}).map(([k,t])=>'<div><div class="row56"><label for="'+k+'56">'+t+'</label><button class="sm" data-copy56="'+k+'">複製 '+t+'</button></div><textarea readonly rows="'+(['lyrics','style'].includes(k)?6:2)+'" id="'+k+'56"></textarea></div>').join('')}</div>
 <h3>哪些特徵寫進了文字？</h3><div id="match56"></div><p class="hint">只核對 Styles 中的名稱和數值，以及 Lyrics 的段落順序。同義詞可能漏判。聲音差異請到成品對照試聽。</p></section>
 <section data-panel56="4"><div id="bench56"></div></section>
 <div class="row56"><button id="back56">← 上一步</button><button id="next56">下一步</button></div></div>`
 const bench=installDemoBench56(el('bench')),song=el('song'),body=el('body'),open=el('open')
 DEMO_RESULTS.forEach((d,i)=>song.add(new Option(d.demo_meta.style_tag+' · '+d.suno_export.title_zh,i)))
 const current=new Option('使用目前工作區報告','current');song.add(current)
 let data,step=1,platform='chatgpt',source='worship',slot
 const slots=new Map()
 function output(){
  const o=slot.result||data.sample
  for(const opt of el('version').options)opt.disabled=!o['track_'+opt.value+'_styles']
  el('version').value=slot.version
  const style=o['track_'+slot.version+'_styles']
  el('style').value=style;el('title').value=o.title_zh||o.title_en;el('lyrics').value=o.lyrics_with_tags;el('exclude').value=o.exclude_styles
  el('origin').textContent=slot.result?'已套用你貼回的 '+platform56[platform]+' 內容。空欄代表未提供。'+(o.review_zh||''):'本機示範，未呼叫外部 AI。Lyrics 僅示範結構標籤，可另加自有歌詞。'
  el('match').replaceChildren(...compare56(data.r,style,o.lyrics_with_tags).map(row=>{
   const div=document.createElement('div')
   for(const [i,v] of row.entries()){const n=document.createElement(i===1?'span':'b');n.textContent=v;div.append(n)}
   return div
  }))
 }
 function choose(p){
  platform=p
  const key=source+p
  if(!slots.has(key))slots.set(key,{version:'b',raw:''})
  slot=slots.get(key)
  for(const b of all('platform'))b.setAttribute('aria-pressed',b.dataset.platform56===p)
  el('heading').textContent=platform56[p]+' 原曲指令 · '+data.r.sections.length+' 段'
  el('paste').textContent='貼回 '+platform56[p]+' 的實際回覆（選填，僅留在本頁）'
  el('reply').value=slot.raw
  el('prompt').value=makePrompt56(data,p)
  output()
 }
 function load(){
  source=song.value
  const report=source==='current'?state.lastResult:source==='worship'?demoReport56:DEMO_RESULTS[Number(source)]
  data=demoData56(report,source!=='current')
  const {track:t,sections:ss,instruments:inst,production:p}=data.r
  el('note').textContent=(report.demo_meta?'虛構分析案例，未附原曲或 Suno 錄音。':'只讀取目前報告的音樂特徵。')+'切換來源會卸載示範區音檔，不會改動主工作區。'
  el('track').textContent=[data.name,t.genre_primary,t.estimated_bpm&&t.estimated_bpm+' BPM',t.time_signature,t.estimated_key].filter(Boolean).join('　·　')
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
    el('detail').textContent=[s.dynamic_role,s.arrangement_shift,s.chords_feel,s.transition_sfx].filter(Boolean).join(' · ')||'未提供細節'
    el('tag').textContent=data.sample.lyrics_with_tags.split('\n')[i]||''
   }
   return b
  }))
  if(ss.length)chart.firstChild.click()
  else{el('label').textContent='報告缺少段落';el('detail').textContent=el('tag').textContent=''}
  bench.setReport(report);choose(platform)
 }
 function show(n){
  if(n!==4)bench.pause()
  step=n
  for(const b of all('step'))b.setAttribute('aria-pressed',Number(b.dataset.step56)===n)
  for(const section of all('panel'))section.hidden=Number(section.dataset.panel56)!==n
  el('platform').hidden=n===1||n===4
  el('back').hidden=n===1;el('next').textContent=n===4?'完成示範':'下一步 · '+steps[n]+' →'
 }
 function sync(){
  current.disabled=!state.lastResult
  slots.delete('currentchatgpt');slots.delete('currentgemini')
  if(source==='current'){if(current.disabled)song.value='worship';load()}
 }
 document.addEventListener('studio-report',sync)
 sync();load();show(1)
 open.onclick=()=>{
  body.hidden=!body.hidden;open.setAttribute('aria-expanded',!body.hidden)
  open.textContent=body.hidden?'開啟 DEMO　↓':'收合示範　↑'
  if(body.hidden)bench.pause()
  root.scrollIntoView({block:'start'})
 }
 function go(n){show(n);root.querySelector('nav').scrollIntoView({block:'start'})}
 for(const b of all('step'))b.onclick=()=>go(+b.dataset.step56)
 for(const b of all('platform'))b.onclick=()=>choose(b.dataset.platform56)
 for(const b of all('copy'))b.onclick=()=>copyText(el(b.dataset.copy56).value)
 song.onchange=()=>{load();show(1)}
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
 el('down').onclick=()=>download('suno-demo-'+source+'.json',JSON.stringify(data.document,null,2))
 el('txt').onclick=()=>download('suno-'+platform+'.txt',el('prompt').value)
}
