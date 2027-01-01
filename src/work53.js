import {state,$,els} from './state.js'
import {copyText,showToast} from './utils.js'
import {read53,commit53} from './creator.js'
import {plain53,beats53} from './compact53.js'
const root=$('work53'),get=id=>$('w53'+id),v=id=>get(id).value
const names={genre:'主曲風',mood:'情緒',tempo:'BPM',meter:'拍號',key:'調性',voice:'人聲',instruments:'樂器',drums:'律動',mix:'混音空間',extra:'其他特徵'}
const outputs={title:'Title',style:'Styles',exclude:'Exclude Styles',words:'Lyrics'}
const field=(k,title)=>'<label>'+title+'<input id="w53'+k+'"></label>'
const btn=(k,title)=>'<button type="button" id="w53'+k+'">'+title+'</button>'
root.innerHTML=`<h3>Suno 智慧提示詞中心</h3><p class="hint">原曲與草稿分開編輯。下方四欄可直接複製，舊版 AI 指令包仍使用原曲報告與其專屬設定。切換前請先存回草稿。</p>
<div class="bar5"><select aria-label="創作版本" id="w53slot"><option>A</option><option>B</option><option>C</option></select>
${btn('source','讀取原曲')+btn('draft','讀取草稿')+btn('mixIn','混合原曲樂器與草稿')+btn('save','存回所選草稿')}</div>
<details><summary>比較 A／B／C</summary><pre id="w53compare"></pre></details>
<details open><summary>風格特徵與精簡設定</summary><div class="grid53">${Object.entries(names).map(([k,t])=>field(k,t)).join('')}</div>
<div class="bar5"><label>Styles 字元目標<select id="w53limit">${[120,200,350,600,900].map(n=>'<option '+(n===350?'selected':'')+'>'+n+'</option>').join('')}</select></label>
${btn('build','依特徵重建 Styles')+btn('trim','去重並精簡')+btn('clean','移除衝突排除詞')}</div></details>
<div class="grid53">${Object.entries(outputs).map(([k,t])=>'<div><label>'+t+'<textarea rows="'+(k==='words'?6:3)+'" id="w53'+k+'"></textarea></label>'+btn('copy'+k,'複製 '+t)+'</div>').join('')}</div>
<p id="w53health" role="status"></p><div class="bar5">${btn('all','複製四欄')+btn('original','從現成歌詞區帶入')+btn('direct','讀取 Gemini 對應版本')}</div>
<details><summary>原詞比對、逐行密度與 Extend</summary>
<p class="hint">與下方現成歌詞區比對，略過方括號標籤與空行。密度按每行兩小節估算。6/8 預設每小節兩大拍，若 BPM 按八分音符計，拍號請填 6/8 × 6。</p>
<div class="bar5">${field('duration','目標分:秒')+btn('restore','還原現成原詞')+btn('one','複製 Part 1')+btn('two','複製 Part 2')}</div>
<pre id="w53plan"></pre></details>`
get('duration').value='3:30'
const slot=()=>get('slot').selectedIndex
let report,edited=false
const unique=s=>[...new Map(s.split(/[,，;；\n]/).map(t=>t.trim()).filter(Boolean).map(t=>[t.toLowerCase(),t])).values()]
function compare(){
 get('compare').textContent=[0,1,2].map(i=>{
  const d=read53(i)
  return 'ABC'[i]+' · '+[d.title53,d.tempo+' BPM',d.key,d.voice,d.styles].filter(Boolean).join(' / ')
 }).join('\n')
}
function read(mode){
 if(edited&&!confirm('取代本頁尚未儲存的內容？'))return
 const d=read53(slot()),t=report?.track_overview||{},s=report?.suno_export||{}
 const instruments=(report?.instrumentation?.core_instruments||[]).map(x=>x?.name_en).filter(Boolean).join(', ')
 const src={genre:t.genre_primary,mood:report?.emotion_arc?.overall_mood_en,tempo:t.estimated_bpm,meter:t.time_signature?.split('（')[0],key:t.estimated_key?.split('（')[0],voice:t.instrumental?'Instrumental':t.vocal_gender_and_style,instruments,drums:report?.instrumentation?.percussion_groove,mix:report?.instrumentation?.mix_and_space_impression,title:s.title_for_suno,style:s.style_short||s.style_long,exclude:s.exclude_styles,words:s.metatag_template}
 const obj=mode==='source'?src:{...d,title:d.title53,extra:d.style,style:d.styles,voice:d.voice53||d.voice,words:d.words}
 if(mode==='mixIn')obj.instruments=instruments||d.instruments
 for(const k of [...Object.keys(names),...Object.keys(outputs)])get(k).value=obj[k]??''
 if(mode==='mixIn'||!v('style'))build()
 edited=mode==='mixIn';update()
}
function build(){
 const parts=Object.keys(names).map(k=>k==='tempo'?(v(k)?v(k)+' BPM':''):v(k))
 get('style').value=unique(parts.join(', ')).join(', ')
}
function plan(){
 const lines=v('words').split('\n'),original=plain53(els.userLyricsInput.value),actual=plain53(v('words'))
 const b=beats53(v('meter').trim()),tempo=+v('tempo'),m=v('duration').match(/^(\d+):([0-5]\d)$/)
 const bars=m&&b&&tempo>=30&&tempo<=300?Math.round((+m[1]*60 + +m[2])*tempo/(60*b)):0
 let units=0,breaks=[],rows=[]
 lines.forEach((line,i)=>{
  if(/^\s*\[/.test(line)&&units&& !/\[end\]/i.test(line))breaks.push([i,units])
  const text=plain53(line)
  if(!text)return
  const count=(text.match(/[\u3400-\u9fff]|[aeiouy]+|\d+/gi)||[]).length
  rows.push('第 '+(i+1)+' 行 · 約 '+count+' 音節'+(b&&count>4*b?' · 偏密':''))
  units+=Math.max(1,count)
 })
 const cut=breaks.filter(x=>x[1]<units).sort((a,b)=>Math.abs(a[1]-units/2)-Math.abs(b[1]-units/2))[0]?.[0]
 const mismatch=original&&original!==actual
 get('plan').textContent=[!original?'現成歌詞區尚無原詞':mismatch?'原詞有差異，請檢查或還原':'逐字一致',bars?'目標約 '+bars+' 小節，含前後奏':'請確認 BPM、拍號及目標時間',cut?'建議第 '+(cut+1)+' 行開啟 Part 2':'請加入至少兩段含歌詞的標籤',...rows].join('\n')
 for(const k of ['one','two'])get(k).disabled=!cut
 return [lines.slice(0,cut).join('\n').replace(/\[end\]/gi,''),lines.slice(cut).join('\n')]
}
const conflict=t=>v('style').toLowerCase().includes(t.toLowerCase())
function update(){
 const s=v('style'),alerts=[]
 if(s.length>+v('limit'))alerts.push('超過目標長度')
 if(unique(v('exclude')).some(conflict))alerts.push('排除詞與 Styles 重疊')
 if(/instrumental/i.test(s)&&(/vocal|singer|choir/i.test(s)||plain53(v('words'))))alerts.push('純音樂與人聲或歌詞並存')
 if(/slow/i.test(s)&&/fast|upbeat/i.test(s))alerts.push('快慢描述並存')
 if(v('tempo')&&(+v('tempo')<30||+v('tempo')>300||!Number.isFinite(+v('tempo'))))alerts.push('BPM 超出 30–300')
 if(new Set(s.match(/\d+\s*BPM/gi)?.map(x=>parseInt(x))).size>1)alerts.push('多個速度')
 get('health').textContent=[s.length+' / '+v('limit')+' 字元',...alerts].join('　·　')
 plan()
}
root.oninput=e=>{if(e.target!==get('slot'))edited=true;update()}
root.onclick=e=>{
 const k=e.target.id?.slice(3)
 if(!k||e.target.tagName!=='BUTTON')return
 if(['source','draft','mixIn'].includes(k))return read(k)
 if(k.startsWith('copy'))return copyText(v(k.slice(4)))
 if(k==='all')return copyText(Object.entries(outputs).map(([k,t])=>t+'\n'+v(k)).join('\n\n'))
 if(k==='one'||k==='two')return copyText(plan()[+(k==='two')])
 if(k==='build')build()
 if(k==='trim'){
  const out=[]
  for(const x of unique(v('style')))if([...out,x].join(', ').length<=+v('limit'))out.push(x)
  if(!out.length)return showToast('沒有可完整保留的短語，請提高長度')
  get('style').value=out.join(', ')
 }
 if(k==='clean')get('exclude').value=unique(v('exclude')).filter(t=>!conflict(t)).join(', ')
 if(k==='restore'||k==='original'){
  if(!els.userLyricsInput.value.trim())return showToast('現成歌詞區尚無原詞')
  get('words').value=els.userLyricsInput.value
 }
 if(k==='direct'){
  const r=state.fidelityDirectResult
  if(!r)return showToast('請先在下方生成 Gemini 版本')
  get('style').value=r['track_'+'abc'[slot()]+'_styles']||''
  get('title').value=r.title_en||r.title_zh||''
  get('words').value=r.lyrics_with_tags||''
  get('exclude').value=r.exclude_styles||''
 }
 edited=true
 if(k==='save'){
  if(!confirm('覆寫草稿 '+'ABC'[slot()]+' 的風格、歌詞與特徵並鎖定目前 Styles？原有編曲表保留，請核對段落。'))return
  const obj=Object.fromEntries(Object.keys(names).map(k=>[k,v(k)]))
  obj.voice53=obj.voice;obj.style=obj.extra;delete obj.extra
  if(![...document.querySelectorAll('[data-f=voice] option')].some(o=>o.value===obj.voice))obj.voice='Soft lead vocal'
  commit53(slot(),{...obj,title53:v('title'),custom:v('style'),exclude:v('exclude'),words:v('words')})
  edited=false;compare();showToast('已更新草稿')
 }
 update()
}
els.userLyricsInput.addEventListener('input',update)
root.querySelector('details').ontoggle=compare
export function refresh53(data){
 if(data===report)return
 if(!data){report=null;root.hidden=true;return}
 root.hidden=false
 report=data;edited=false;read('source');compare()
}
