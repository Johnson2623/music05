import {hasReference} from './pro55.js'
import {state,$,els} from './state.js'
import {copyText,showToast} from './utils.js'
import {read53,commit53} from './creator.js'
import {beats53} from './compact53.js'
import {baseline54,capture54} from './original54.js'
import {phrases,conflict54,translate54,bare54,extend54,difference54} from './craft54.js'

const root=$('work53'),get=k=>$('w53'+k),v=k=>get(k).value
const names={genre:'主曲風',mood:'情緒',tempo:'BPM',meter:'拍號',key:'調性',voice:'人聲',instruments:'樂器',drums:'律動',mix:'混音空間',extra:'其他特徵'}
const outputs={title:'Title',style:'Styles',exclude:'Exclude Styles',words:'Lyrics'}
const tabs={quick:'快速輸出',style:'風格編輯',lyrics:'歌詞配樂',ai:'AI 創作',materials:'素材工坊',bench:'成品回測'}
const btn=(k,t,cls='')=>'<button type="button" class="'+cls+'" id="w53'+k+'">'+t+'</button>'
const field=(k,t)=>'<label>'+t+'<input id="w53'+k+'"></label>'
const options=a=>a.map(x=>'<option>'+x+'</option>').join('')
root.innerHTML=`<div class="head54"><div><small>聲譜 STUDIO　/　5.4.4</small><h3>Suno 智慧創作</h3></div><div id="badge54" role="status"></div></div>
<nav id="nav54" aria-label="Suno 工具">${Object.entries(tabs).map(([k,t])=>'<button type="button" data-sub54="'+k+'">'+t+'</button>').join('')}</nav>
<div class="bar5" id="shared54">
<label>草稿 <select id="w53slot">${options(['A','B','C'])}</select></label>${btn('draft','讀取草稿')+btn('source','讀取原曲')+btn('mixIn','混合原曲樂器')+btn('save','存回所選草稿','primary')+btn('undo','復原上次操作')+btn('backup','下載專案')}
</div>
<p id="protect54" role="status"></p>
<div id="recover54" hidden>有先前保留的編輯。回復後請核對歌曲來源。 ${btn('recover','取回編輯')+btn('discard','刪除保留內容')}</div>
<section data-pane54="quick">
<div id="proCard55" hidden>
<div class="head54"><strong id="refTitle57">原曲音樂特徵</strong><span id="count55"></span></div>
<p id="sound55"></p>
<div class="bar5"><button type="button" id="chat55">複製 ChatGPT 原曲指令</button><button type="button" id="gem55">複製 Gemini 原曲指令</button><button type="button" id="json55">下載分析 JSON</button></div>
<p class="hint" id="notice55"></p>
<details><summary>核對逐段音色、律動與轉場</summary><pre id="sections55"></pre></details>
</div>
<p class="hint">逐欄複製到 Suno。選擇 A／B／C 只切換目標，按讀取後才會換稿。要交給對話 AI，請到「AI 創作」套用四欄快照。</p>
<details><summary>比較三份草稿</summary><pre id="w53compare"></pre></details>
<div id="quickHost54"></div>
<div class="bar5">${btn('all','複製四欄筆記')+btn('original','從現成歌詞區帶入')+btn('direct','讀取 Gemini 對應方案')+btn('composer','開啟創作中心')}</div>
<div id="refs54"></div></section>
<section data-pane54="style" hidden>
<p class="hint">編輯特徵後可重建 Styles。勾選要優先保留的特徵再精簡，編輯前後可復原。聲學量測保留在原曲報告。</p>
<div class="grid53">${Object.entries(names).map(([k,t])=>'<div>'+field(k,t)+'<label class="lock54"><input type="checkbox" id="lock54'+k+'"> 必留'+t+'</label></div>').join('')}</div>
<div id="styleHost54"></div></section>
<section data-pane54="lyrics" hidden>
<div id="lyricsHost54"></div>
<h3>原稿比對與 Extend</h3><p class="hint">先在上方留存原稿，再於下方編輯四欄的 Lyrics。估時依每句小節與無詞段各 4 小節試算。6/8 預設兩大拍，若 BPM 按八分音符計請填 6/8 × 6。日文按假名近估，漢字、韓文音節塊及英語母音群僅供參考。</p>
<div class="bar5">${btn('pull','帶入目前現成歌詞')+btn('restore','取回留存原稿')}</div>
<div id="lyricHost54"></div>
<div class="grid53">${field('duration','目標分:秒')}<label>每句小節<select id="w53per">${options([1,2,3,4,6,8])}</select></label><label>Part 2 起點<select id="w53cut"></select></label></div>
<div class="bar5">${btn('one','複製 Part 1')+btn('two','複製 Part 2')}</div>
<pre id="w53plan"></pre></section>
<section data-pane54="ai" hidden><div id="aiHost54"></div></section>
<section data-pane54="materials" hidden><p class="hint">AI 原創寫詞時可選用素材卡。切換模式會套用到 AI 創作頁。</p>
<div id="enableMat54">${btn('enable','切換至 AI 原創寫詞')}</div><div id="matHost54"></div></section>
<section data-pane54="bench" hidden><p class="hint">選擇比較基準後載入成品。回測在瀏覽器內執行，不會呼叫 API。</p><div id="benchHost54"></div></section>
<div id="four54">
<div class="grid53">${Object.entries(outputs).map(([k,t])=>'<div class="out54"><label for="w53'+k+'">'+t+'</label>'+btn('copy'+k,'複製 '+t)+'<textarea rows="'+(k==='words'?5:k==='style'?4:2)+'" id="w53'+k+'"></textarea></div>').join('')}</div>
<p id="w53health" role="status"></p>
<div class="bar5"><label>Styles 目標字元 <select id="w53limit">${options([120,200,350,600,900])}</select></label>
${btn('build','依特徵重建 Styles')+btn('trim','去重並精簡')+btn('clean','移除衝突排除詞')}</div></div>
<div id="bar54" class="bar5">${btn('home','回快速輸出 ↑')+btn('help','操作說明')}</div>`
get('duration').value='3:30';get('limit').value='350';get('per').value='2'
const slot=()=>get('slot').selectedIndex
const keys=[...Object.keys(names),...Object.keys(outputs),'duration','limit','per']
const local='studio.pending54'
let report,edited=false,stale=false,label='空白',past=[],recovery=null,view='quick',plan
const locks=()=>Object.keys(names).filter(k=>$('lock54'+k).checked)
const form=()=>({...Object.fromEntries(keys.map(k=>[k,v(k)])),pins:locks(),cut:v('cut'),label,stale,slot:slot()})
export function session54(){return form()}
export function check54(s){
 if(!s||typeof s.stale!=='boolean'||typeof s.cut!=='string'||!['per','limit'].every(k=>Array.from(get(k).options).some(o=>o.value===s[k]))||!keys.every(k=>typeof s[k]==='string')||!Array.isArray(s.pins)||!s.pins.every(k=>Object.hasOwn(names,k))||typeof s.label!=='string'||![0,1,2].includes(s.slot))throw Error('工作區格式錯誤')
 return s
}
function restore(s){
 for(const k of keys)get(k).value=s[k]
 for(const k in names)$('lock54'+k).checked=s.pins.includes(k)
 label=s.label;stale=!!s.stale;get('slot').selectedIndex=s.slot;update(s.cut)
}
export function prepareRestore54(){past=[];edited=false;report=undefined}
export function restore54(s){past=[];edited=false;restore(s);mode54();compare();cache()}
function checkpoint(){past.unshift(form());past.length=Math.min(8,past.length)}
function cache(){
 try{
  localStorage.setItem(local,JSON.stringify({current:edited?form():null,recovery}))
  $('protect54').textContent=''
 }catch{$('protect54').textContent='暫存失敗，請立即下載完整專案。'}
 $('recover54').hidden=!recovery
}
function compare(){
 get('compare').textContent=[0,1,2].map(i=>{
  const d=read53(i)
  return 'ABC'[i]+' · '+[d.title53,d.tempo&&d.tempo+' BPM',d.meter,d.key,d.voice,d.length,d.styles].filter(Boolean).join(' / ')
 }).join('\n')
}
function stylesFor(k){
 const value=v(k).trim()
 if(k==='tempo')return +value>=30&&+value<=300?value+' BPM':''
 if(k==='meter')return value.split(' ×')[0].replace(/（.*$/,'')
 if(k==='key')return value.replace(/（.*$/,'').replace('大調',' major').replace('小調',' minor')
 return translate54(value)
}
const compose=()=>phrases(Object.keys(names).map(stylesFor).join(', ')).join(', ')
function read(mode){
 if(mode!=='draft'&&!report)return showToast('請先載入原曲或範例')
 if(edited&&!confirm('取代本頁未存回的編輯？可用「復原上次操作」取回。'))return false
 checkpoint()
 const d=read53(slot()),t=report?.track_overview||{},s=report?.suno_export||{},m=report?.instrumentation||{}
 const instruments=(m.core_instruments||[]).map(x=>x?.name_en||x?.name_zh).filter(Boolean).join(', ')
 const src={genre:t.genre_primary,mood:report?.emotion_arc?.overall_mood_en,tempo:t.estimated_bpm,meter:t.time_signature?.split('（')[0],key:t.estimated_key?.split('（')[0],voice:t.instrumental?'Instrumental':t.vocal_gender_and_style,instruments,drums:m.percussion_groove,mix:m.mix_and_space_impression,title:/^Untitled MIR Blueprint$/i.test(s.title_for_suno)?'':s.title_for_suno,style:s.style_short||s.style_long,exclude:s.exclude_styles,words:s.metatag_template}
 if(hasReference(report)&&mode==='source'){
  const r=report.suno_reference,x=r.track,p=r.production
  Object.assign(src,{genre:x.genre_primary,mood:r.emotion.overall_mood_en,tempo:x.estimated_bpm,meter:x.time_signature,key:x.estimated_key,
    voice:x.instrumental?'Instrumental':x.vocal_gender_and_style,instruments:r.instruments.map(i=>i.name_en||i.name_zh).join(', '),
    drums:p.percussion_groove||p.micro_groove_pattern,mix:p.mix_and_space_impression,style:s.style_long,limit:'900'})
 }
 const obj=mode==='source'?src:{...d,title:d.title53,extra:d.style,style:d.styles,duration:d.length}
 if(mode==='mixIn'){
  if(!instruments)return showToast('此報告沒有樂器資料')
  obj.instruments=instruments
 }
 for(const k of keys)get(k).value=obj[k]||({duration:'3:30',per:'2',limit:'350'}[k]||'')
 for(const k in names)$('lock54'+k).checked=false
 if(!v('style')||mode==='mixIn'&&(d.custom===null||confirm('草稿的 Styles 已鎖定，重建會取代手寫內容。取消可保留原文字。')))get('style').value=compose()
 label=mode==='source'?'原曲參考':(mode==='mixIn'?'混合草稿 ':'草稿 ')+v('slot')
 edited=mode==='mixIn';stale=edited&&v('style')!==compose()
 update('');cache()
}
function update(cut=v('cut')){
 const s=v('style'),alerts=[]
 if(stale)alerts.push('特徵與手寫 Styles 尚未同步，請核對或重建')
 if(s.length>+v('limit'))alerts.push('超過字元目標')
 if(phrases(v('exclude')).some(t=>conflict54(s,t)))alerts.push('排除詞與 Styles 重疊')
 if(/instrumental/i.test(s)&&(/vocal|singer|choir/i.test(s.replace(/no vocals?/ig,''))||bare54(v('words'))))alerts.push('純音樂與人聲或歌詞並存')
 if(/slow/i.test(s)&&/fast|upbeat/i.test(s))alerts.push('快慢描述並存')
 if(v('tempo')&&!(+v('tempo')>=30&&+v('tempo')<=300))alerts.push('BPM 超出 30–300')
 const bpms=[...s.matchAll(/(\d+(?:\.\d+)?)\s*bpm/ig)].map(x=>+x[1])
 if(new Set(bpms).size>1)alerts.push('多個速度')
 if(v('tempo')&&bpms.some(x=>+v('tempo')!==x))alerts.push('BPM 與 Styles 不同'+(bpms.some(x=>x*2===+v('tempo')||x===2*v('tempo'))?'（半倍速候選）':''))
 if(v('meter')&&[...s.matchAll(/\b\d+\/\d+\b/g)].some(x=>!v('meter').includes(x[0])))alerts.push('拍號不同')
 if(v('key')&&[...s.matchAll(/\b[A-G][#b]?\s*(?:major|minor)\b/ig)].some(x=>x[0].toLowerCase()!==stylesFor('key').toLowerCase()))alerts.push('調性不同')
 if((/\bfemale\b/i.test(v('voice'))&&/\bmale\b/i.test(s))||(/\bmale\b/i.test(v('voice'))&&/\bfemale\b/i.test(s)))alerts.push('聲線有差異')
 if(stub())alerts.push('Lyrics 含示範或分析說明，請改成定稿')
 get('health').textContent=[s.length+' / '+v('limit')+' 字元',...alerts].join('　·　')
 $('badge54').textContent=label+(edited?' · 未存回草稿':'')+'　→　'+v('slot')
 get('undo').disabled=!past.length
 for(const k in outputs)get('copy'+k).disabled=!v(k).trim()
 const orig=els.userLyricsInput.value
 plan=extend54(v('words'),+v('tempo'),beats53(v('meter').trim()),v('duration'),+v('per')||2,cut)
 get('cut').replaceChildren(new Option('自動',''),...plan.options.map(x=>new Option(x.title,x.line)))
 get('cut').value=plan.options.some(x=>String(x.line)===cut)?cut:''
 get('plan').textContent=[(v('tempo')||'未填')+' BPM　·　拍號 '+(v('meter')||'未填')+'　·　在風格編輯調整','與現成詞比對　'+difference54(orig,v('words')),baseline54()&&baseline54()!==orig?'與留存原稿比對　'+difference54(baseline54(),v('words')):'',plan.note].filter(Boolean).join('\n')
 get('one').disabled=get('two').disabled=!plan.cut
 return alerts
}
function stub(){return /示範|實測約|（可於此|（請貼|（貼上|（導歌|（橋段/.test(v('words'))}
function changed(){edited=true;update();cache()}
function replace(values,from){
 const entries=Object.entries(values).filter(([k,x])=>Object.hasOwn(outputs,k)&&typeof x==='string'&&x.trim())
 if(!entries.length)return showToast('沒有可帶入的欄位')
 if(entries.some(([k,x])=>v(k)&&v(k)!==x)&&!confirm(from+'將取代 '+entries.map(([k])=>outputs[k]).join('、')+'，其餘保留。可復原。'))return
 checkpoint()
 for(const [k,x] of entries)get(k).value=x
 if(values.style)stale=true
 label=from;changed();show('quick')
}
function mode54(){
 const buttons=[...$('lyricModeBar').querySelectorAll('[data-lyric-mode]')]
 for(const b of buttons){
  const active=b.dataset.lyricMode===state.sunoPackLyricMode
  b.setAttribute('role','radio');b.setAttribute('aria-checked',String(active));b.tabIndex=active?0:-1
 }
 $('enableMat54').hidden=state.sunoPackLyricMode==='ai_write'
}
function show(id,scroll=true){
 if(!Object.hasOwn(tabs,id))return
 view=id
 for(const b of root.querySelectorAll('[data-sub54]'))b.setAttribute('aria-pressed',String(id===b.dataset.sub54))
 for(const pane of root.querySelectorAll('[data-pane54]'))pane.hidden=pane.dataset.pane54!==id
 $('shared54').hidden=!['quick','style','lyrics'].includes(id)
 if(!$('shared54').hidden)$({quick:'quickHost54',style:'styleHost54',lyrics:'lyricHost54'}[id]).append($('four54'))
 if(id==='ai'||id==='lyrics')$(id==='ai'?'aiHost54':'lyricsHost54').prepend($('lyricModeBar'))
 get('home').hidden=id==='quick'
 if(id==='materials'&&state.sunoPackLyricMode==='ai_write')$('notebookDetails').open=true
 mode54();compare();update()
 if(scroll)root.scrollIntoView({block:'start'})
}
function arrange(){
 if(state.lastResult&&!$('tab-suno-fields').querySelector('#benchLabWrap')&&$('benchHost54').querySelector('#benchLabWrap'))return
 $('refs54').replaceChildren()
 $('benchHost54').replaceChildren()
 const container=$('tab-suno-fields')
 const bench=container.querySelector('#benchLabWrap'),fields=container.querySelector('#sourceFields54')
 if(bench)$('benchHost54').append(bench)
 else $('benchHost54').textContent='請先載入音軌分析或範例報告。'
 if(fields)$('refs54').append(fields)
}
function init(){
 $('lyricsHost54').append($('lyricModeBar'),$('userLyricsPanel'))
 $('matHost54').append($('notebookDetails'))
 $('aiHost54').append($('sunoPackCard'),$('tab-suno-fields'))
 $('lyricModeBar').addEventListener('click',()=>queueMicrotask(mode54))
 $('lyricModeBar').onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
  e.preventDefault()
  const list=[...$('lyricModeBar').querySelectorAll('button')]
  const b=list[(list.indexOf(e.target)+(/Right|Down/.test(e.key)?1:2))%3];b.click();b.focus()
 }
 try{
  const obj=JSON.parse(localStorage.getItem(local))
  if(obj?.current||obj?.recovery)recovery=check54(obj.current||obj.recovery)
 }catch{}
 $('recover54').hidden=!recovery
 root.querySelector('details').ontoggle=compare
 for(const k in names)$('lock54'+k).onchange=changed
 show('quick',false)
}
function button(k){
 if(k==='home')return show('quick')
 if(k==='enable'){$('lyricModeBar').querySelector('button').click();$('notebookDetails').open=true;return}
 if(k==='help'){$('openManualBtn').click();document.querySelector('[data-manual-tab=suno]')?.click();return}
 if(k==='backup')return $('saveProject').click()
 if(k==='composer')return $('create5').click()
 if(k==='recover'&&recovery){
  const val=recovery;recovery=edited?form():null
  checkpoint();restore(val);changed();show('quick');return
 }
 if(k==='discard'&&confirm('刪除已保留的上一份編輯？')){recovery=null;cache();return}
 if(k==='undo'){if(past.length){restore(past.pop());changed()}return}
 if(['source','draft','mixIn'].includes(k))return read(k)
 if(k.startsWith('copy')||['one','two','all'].includes(k)){
  const item=k.slice(4),alerts=update()
  if(alerts.length&&(!item||item==='style'||item==='words')&&!confirm(alerts.join('\n')+'\n仍依目前欄位複製？'))return
  return copyText(k==='all'?Object.entries(outputs).map(([n,t])=>t+'\n'+v(n)).join('\n\n'):item?v(item):plan[k])
 }
 if(k==='original'||k==='pull'||k==='restore'){
  const words=k==='restore'?capture54():els.userLyricsInput.value
  if(!words.trim()){show('lyrics');return showToast('請先選原詞模式並填寫歌詞')}
  checkpoint()
  if(v('words')&&v('words')!==words&&!confirm('取代四欄內的 Lyrics？可復原。'))return
  get('words').value=words;label=k==='restore'?'留存原稿':'現成歌詞';changed();return
 }
 if(k==='direct'){
  const r=state.fidelityDirectResult
  if(!r){show('ai');return showToast('尚未生成 Gemini 方案')}
  const style=r['track_'+'abc'[slot()]+'_styles']
  if(!style)return showToast('此方案沒有完整 Styles')
  return replace(confirm('要同時帶入共用歌名、歌詞和排除詞嗎？取消只帶入 Styles。')?{style,title:r.title_en||r.title_zh,words:r.lyrics_with_tags,exclude:r.exclude_styles}:{style},'Gemini '+v('slot'))
 }
 if(k==='save'){
  const alerts=update(),dest=slot()
  const old=read53(dest)
  if(!confirm('覆寫草稿 '+v('slot')+' 的四欄及特徵？原編曲表保留，Styles 將鎖定。\n'+(old.title53||'未命名')+' → '+(v('title')||'未命名')+'\n'+difference54(old.words,v('words'))+'\n'+alerts.join('\n')))return
  const obj=Object.fromEntries(Object.keys(names).map(n=>[n,v(n)]))
  obj.style=obj.extra;delete obj.extra
  if(!commit53(dest,{...obj,title53:v('title'),custom:v('style'),exclude:v('exclude'),words:v('words'),length:v('duration')})){
   edited=true;update();$('protect54').textContent='儲存失敗，編輯仍在。請下載專案或重試。'
   return
  }
  edited=false;label='草稿 '+v('slot');cache();compare();update();return showToast('已存回草稿 '+v('slot'))
 }
 if(k==='clean'){
  const items=phrases(v('exclude')),remove=items.filter(t=>conflict54(v('style'),t)&&confirm('移除排除詞「'+t+'」？\n取消可保留此詞。'))
  if(!remove.length)return
  checkpoint();get('exclude').value=items.filter(x=>!remove.includes(x)).join(', ');changed();return
 }
 if(k==='build'||k==='trim'){
  let next=compose()
  if(k==='trim'){
   const keep=phrases(locks().map(stylesFor).join(', '))
   if(keep.join(', ').length>+v('limit'))return showToast('必留片語已超過目標，請調高長度或取消部分必留')
   const list=[...keep],skipped=[]
   for(const x of phrases(v('style'))){
    if(list.some(y=>x.toLowerCase()===y.toLowerCase()))continue
    if([...list,x].join(', ').length<=+v('limit'))list.push(x)
    else skipped.push(x)
   }
   next=list.join(', ')
   if(skipped.length&&!confirm('精簡將略過 '+skipped.join(', ')+'\n預覽\n'+next))return
  }else if(v('style')&&!confirm('依可用特徵重建？將替換手寫 Styles，可復原。\n'+next))return
  if(!next)return showToast('沒有可用片語，請手動輸入或提高長度')
  checkpoint();get('style').value=next;if(k==='build')stale=false;changed()
 }
}
root.addEventListener('input',e=>{
 const id=e.target.id
 if(!id.startsWith('w53'))return
 const k=id.slice(3)
 if(k==='slot'){update();return}
 if(Object.hasOwn(names,k))stale=true
 changed()
})
root.addEventListener('click',e=>{
 const target=e.target.closest('button')
 if(target?.dataset.sub54)show(target.dataset.sub54)
 else if(target?.id.startsWith('w53'))button(target.id.slice(3))
})
document.addEventListener('tab54',e=>show(e.detail))
document.addEventListener('four54',e=>replace(e.detail,'帶入選取內容'))
document.addEventListener('studio-report',()=>queueMicrotask(arrange))
els.userLyricsInput.addEventListener('input',()=>update())
window.addEventListener('beforeunload',e=>{if(edited&&$('protect54').textContent){e.preventDefault();e.returnValue=true}})
export function refresh53(data){
 if(data===report)return
 // Invalidation precedes a new report. Keep edits until a replacement is actually ready.
 if(!data&&edited){report=null;label='保留先前編輯';update();return}
 if(edited){
  if(!confirm('分析來源已改變。載入新的四欄並將目前編輯暫存為可取回版本？\n取消可保留目前編輯。')){
   report=data;label='保留先前編輯';update();return
  }
  recovery=form()
  try{localStorage.setItem(local,JSON.stringify({recovery}))}
  catch{report=data;$('protect54').textContent='無法暫存，保留目前編輯。請下載專案。';return}
 }
 report=data;edited=false
 if(data)read('source')
 else{
  for(const k of keys)get(k).value=({duration:'3:30',per:'2',limit:'350'}[k]||'')
  for(const k in names)$('lock54'+k).checked=false
  stale=false;label='空白';queueMicrotask(arrange);cache()
 }
 compare();update()
}
init()
