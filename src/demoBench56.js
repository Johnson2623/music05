// Measure both files with the same local engine. Never compare B to a text report.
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
function compare(a,b){
 const key=pitch(a.estKey),other=pitch(b.estKey)
 const tempo=positive(a.estBpm),measured=positive(b.estBpm)
 const rows=[]
 function row(label,x,y,delta,weak=false){
  rows.push([label,x??'—',y??'—',x==null||y==null?'無法判讀':weak?'信心偏低，請試聽':delta])
 }
 const doubled=tempo&&measured&&(Math.abs(tempo*2-measured)<=2||Math.abs(measured*2-tempo)<=2)
 const diff=(x,y,unit='')=>signed(+(y-x).toFixed(1))+unit
 row('速度 BPM',tempo,measured,doubled?'可能是半倍或倍速':diff(tempo,measured),a.tempoConfidence<35||b.tempoConfidence<35)
 const shift=key&&other?((other.pc-key.pc+18)%12)-6:0
 row('調性',key?.name,other?.name,[shift?signed(shift)+' 半音':'同主音',other?.minor===key?.minor?'':'調式不同'].filter(Boolean).join('，'),a.keyConfidence<35||b.keyConfidence<35)
 row('拍號',meter(a.meter),meter(b.meter),meter(a.meter)===meter(b.meter)?'相同':'不同',a.meterConfidence<55||b.meterConfidence<55)
 row('時長',fmtMMSS(a.durationSec),fmtMMSS(b.durationSec),diff(a.durationSec,b.durationSec,' 秒'))
 for(const [k,label] of [['integrated_lufs','整體響度 LUFS'],['lra_lu','響度範圍 LU']]){
  const x=number(a.loudness?.[k]),y=number(b.loudness?.[k])
  row(label,x,y,diff(x,y,' LU'))
 }
 for(const [i,band] of a.specStats.bands.entries()){
  const x=number(band.ratio),y=number(b.specStats.bands[i]?.ratio)
  row(band.range,x==null?null:x+'%',y==null?null:y+'%',diff(x,y,' 百分點'))
 }
 if(a.specStats.isStereo&&b.specStats.isStereo){
  const x=a.specStats.stereoWidth,y=b.specStats.stereoWidth
  row('聲場寬度 0–1',x,y,signed(+(y-x).toFixed(2)))
 }
 return rows
}

async function identical(a,b,signal){
 if(a.size!==b.size)return false
 for(let start=0;start<a.size;start+=1048576){
  signal.throwIfAborted()
  const [x,y]=await Promise.all([a,b].map(async f=>new Uint8Array(await f.slice(start,start+1048576).arrayBuffer())))
  if(x.some((v,i)=>v!==y[i]))return false
 }
 return true
}

async function inspect(file,progress,signal){
 let buffer=await openPcm(file)
 signal.throwIfAborted()
 if(!buffer){
  if(file.size>150*1024*1024)throw Error('檔案超過 150 MB，請改用較小檔案或 PCM WAV。')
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
 if(m.avgRmsDb < -65)throw Error('音量過低，無法比較。')
 return m
}

export function installDemoBench56(host,results,onOriginal,onPair,download){
 const player=(id,label)=>`<div class="db56-slot" data-slot56="${id}">
  <div><strong>${label}</strong><button data-pick>${id==='a'?'上傳原曲 A':'上傳成品 B'}</button>
  <input type="file" hidden accept="audio/*,.m4a,.flac,.aac,.wav,.ogg,.mp3,.mp4"></div>
  <div><span data-name>${id==='a'?'選擇你熟悉的原曲':'請先完成原曲分析'}</span><button data-remove class="sm" hidden>移除</button></div>
  <audio aria-label="${label}" preload="metadata" controls hidden></audio></div>`
 host.className=results.className='db56'
 host.innerHTML=`<div class="db56-pair">${player('a','A　你的原曲')}${player('b','B　Suno 成品')}</div>
 <div class="db56-actions"><span role="status"></span><button class="sm" data-stop hidden>取消分析</button>
 <button data-switch hidden>切換試聽</button></div>
 <p data-listen role="status" hidden></p>`
 const checks=['鼓與低音的重拍','主奏音色與奏法','主唱與和聲層次','高潮、轉場與尾奏']
 results.innerHTML=`<p data-wait>請載入由原曲 A 的提示詞生成的 Suno 成品 B。尚未比對。</p>
 <div data-comparison hidden>
 <h3>全曲強弱對照</h3>
 <p class="db56-help">各自按全曲長度分成 32 格，柱高代表該曲相對能量。點選任一格定位兩首歌，再按播放器或切換試聽。不同長度的歌曲可能需要手動對齊段落。</p>
 <div class="energy58"></div><div class="scale58"><span>開始</span><span>50%</span><span>結尾</span></div>
 <div class="db56-actions"><select aria-label="原曲段落"></select><button data-seek>跳到段落</button></div>
 <div class="db56-actions"><button data-play="a">播放原曲 A</button><button data-play="b">播放成品 B</button><button data-pause>暫停</button>
 <label><input type="checkbox" data-lock> 切換時保留各自播放位置</label></div>
 <p data-position aria-live="polite"></p>
 <table><caption>兩份音檔的本機量測</caption><thead><tr><th scope="col">項目</th><th scope="col">原曲 A</th><th scope="col">成品 B</th><th scope="col">B − A</th></tr></thead><tbody></tbody></table>
 <p class="db56-help">速度、調性、拍號為估計值。頻段百分比表示抽樣頻譜能量占比。聲場寬度僅比較雙聲道檔案。這些數據無法判斷旋律或整體相似度。</p>
 <h3>你的試聽判斷</h3>
 <div class="db56-checks">${checks.map(x=>`<label>${x}<select><option>未核對</option><option>接近</option><option>有差異</option><option>無法判斷</option></select></label>`).join('')}</div>
 <p class="db56-help">請先調低音量。試聽判斷只在本頁暫存，換檔前可匯出含檔名的比對結果。</p>
 <button data-export>下載 A/B 比對 JSON</button></div>`
 const find=q=>host.querySelector(q),result=q=>results.querySelector(q)
 const status=find('[role=status]'),cancel=find('[data-stop]'),toggle=find('[data-switch]'),listen=find('[data-listen]')
 const picker=result('select'),seek=result('[data-seek]'),chart=result('.energy58')
 const independent=result('[data-lock]'),position=result('[data-position]')
 const slots=['a','b'].map(id=>{
  const wrap=find('[data-slot56='+id+']')
  return {id,audio:wrap.querySelector('audio'),input:wrap.querySelector('input'),name:wrap.querySelector('[data-name]'),
   pick:wrap.querySelector('[data-pick]'),remove:wrap.querySelector('[data-remove]'),url:''}
 })
 const [a,b]=slots
 let job,last=a,rows=[],sections=[]
 function message(text){listen.textContent=text;listen.hidden=!text}
 function ready(s){return !!s.url&&!!positive(s.audio.duration)&&!s.audio.error}
 function sync(){
  b.pick.disabled=!a.meta
  if(!b.file)b.name.textContent=a.meta?'選擇由這首原曲的提示詞生成的音檔':'請先完成原曲分析'
  toggle.hidden=!b.meta||!slots.every(ready)
  toggle.textContent='切換到 '+(last===b?'原曲 A':'成品 B')
  seek.disabled=toggle.hidden
  for(const btn of results.querySelectorAll('[data-play],[data-pause]'))btn.disabled=toggle.hidden
 }
 function pause(){for(const s of slots)s.audio.pause()}
 function clear(s){
  job?.abort();job=null;cancel.hidden=true
  pause();message('')
  for(const x of s===a?slots:[b]){
   if(x.url){
    x.audio.removeAttribute('src');x.audio.load();URL.revokeObjectURL(x.url)
   }
   x.url='';x.file=x.meta=null;x.input.value=''
   x.name.textContent='選擇你熟悉的原曲';x.remove.hidden=x.audio.hidden=true
  }
  last=a;rows=[];sections=[];position.textContent='';independent.checked=false
  chart.replaceChildren();picker.replaceChildren();result('tbody').replaceChildren()
  for(const select of results.querySelectorAll('.db56-checks select'))select.selectedIndex=0
  result('[data-comparison]').hidden=true;result('[data-wait]').hidden=false
  if(s===a)onOriginal(null)
  status.textContent=a.meta?'原曲已就緒，等待成品 B。尚未比對。':'請先選原曲 A。兩份音檔都在本機分析。'
  sync()
 }
 function locate(ratio){
  if(!slots.every(ready))return message('請等候音訊載入，或改用瀏覽器可播放的格式。')
  pause()
  for(const s of slots)s.audio.currentTime=ratio*s.audio.duration
  position.textContent='已定位至原曲 A '+fmtMMSS(a.audio.currentTime)+' ／ 成品 B '+fmtMMSS(b.audio.currentTime)+'。請按播放鍵試聽。'
 }
 function draw(){
  rows=compare(a.meta,b.meta)
  for(const row of rows){
   const tr=result('tbody').insertRow()
   row.forEach((x,i)=>{
    const c=i?tr.insertCell():document.createElement('th')
    if(!i){c.scope='row';tr.append(c)}
    c.textContent=x
   })
  }
  for(const s of slots){
   const label=document.createElement('b')
   label.textContent=s.id.toUpperCase();chart.append(label)
   const curve=s.meta.energyCurve32, max=Math.max(.001,...curve)
   curve.forEach((v,i)=>{
    const btn=document.createElement('button')
    btn.style.setProperty('--height',Math.max(3,100*v/max)+'%')
    btn.title=label.textContent+' · '+fmtMMSS(s.meta.durationSec*i/32)
    btn.setAttribute('aria-label','定位 '+btn.title)
    btn.onclick=()=>locate(i/32)
    chart.append(btn)
   })
  }
  sections=a.meta.sections.filter(s=>seconds(s.start_sec,s.start_mmss)!=null&&s.start_sec<a.meta.durationSec)
  picker.replaceChildren(...sections.map(s=>new Option('A '+fmtMMSS(s.start_sec)+'　'+s.label)))
  picker.hidden=seek.hidden=!sections.length
  result('[data-comparison]').hidden=false;result('[data-wait]').hidden=true
  status.textContent='已比對兩份音檔。請切換 A / B 聽相同位置，核對下方差異。'
  sync();onPair()
 }
 seek.onclick=()=>locate(sections[picker.selectedIndex].start_sec/a.meta.durationSec)
 result('[data-export]').onclick=()=>{
  if(!a.meta||!b.meta)return
  const listening=Object.fromEntries([...results.querySelectorAll('.db56-checks select')].map((el,i)=>[checks[i],el.value]))
  const track=s=>({filename:s.file.name,energy32:s.meta.energyCurve32})
  download('suno-ab.json',JSON.stringify({source:'本機量測，B 由使用者指定。未驗證生成來源或整曲相似度。',A:track(a),B:track(b),columns:['項目','原曲 A','成品 B','B − A'],rows,listening},null,2))
 }
 async function load(s,file,cached,report){
  if(!file||s===b&&!a.meta)return
  clear(s)
  const ctrl=job=new AbortController(),id=s.id.toUpperCase()
  s.file=file;s.name.textContent=file.name;s.remove.hidden=false
  status.textContent='正在讀取 '+id+'…';cancel.hidden=false
  try{
   if(s===b&&await identical(a.file,file,ctrl.signal))throw Error('兩個檔案內容完全相同。請選擇實際的 Suno 成品。')
   ctrl.signal.throwIfAborted()
   s.url=URL.createObjectURL(file);s.audio.hidden=false;s.audio.src=s.url
   const meta=cached||await inspect(file,(msg,pct)=>{
    if(job===ctrl)status.textContent='本機分析 '+id+(Number.isFinite(pct)?' · '+Math.floor(pct)+'%':'')+'…'
   },ctrl.signal)
   if(job!==ctrl)return
   s.meta=meta
   if(s===a){
    status.textContent='原曲 A 已完成分析。尚未比對，請載入 Suno 成品 B。'
    onOriginal(meta,file,report)
   }else draw()
  }catch(err){
   if(job===ctrl){clear(s);status.textContent=id+' · '+(err.quality||err.message||'讀取失敗')+' 尚未比對。'}
  }finally{
   if(job===ctrl){job=null;cancel.hidden=true;sync()}
  }
 }
 for(const s of slots){
  s.pick.onclick=()=>s.input.click()
  s.remove.onclick=()=>clear(s)
  s.input.onchange=()=>load(s,s.input.files[0])
  s.audio.onloadedmetadata=sync
  s.audio.onerror=()=>{
   if(!s.url||!s.audio.error)return
   message('無法在此瀏覽器播放 '+s.id.toUpperCase()+'，請改用 WAV 或 MP3。');sync()
  }
  s.audio.onpause=()=>{if(s===last&&s.audio.paused&&b.meta)position.textContent='暫停於 '+s.id.toUpperCase()+' '+fmtMMSS(s.audio.currentTime)}
  s.audio.onplay=()=>{
   if(!s.url||s.audio.paused)return
   for(const other of slots)if(other!==s)other.audio.pause()
   last=s;position.textContent='播放中 · '+(s===a?'原曲 A':'成品 B');sync()
  }
 }
 result('[data-pause]').onclick=pause
 for(const s of slots)result('[data-play='+s.id+']').onclick=()=>play(s)
 toggle.onclick=()=>play(last===b?a:b)
 function play(to){
  if(!b.meta||!slots.every(ready))return
  const ratio=last.audio.ended?0:last.audio.currentTime/last.audio.duration
  pause();message('')
  if(!independent.checked)to.audio.currentTime=ratio*to.audio.duration
  to.audio.play().catch(e=>{if(e.name!=='AbortError'&&to.url)message('請按播放器的播放鍵。')})
 }
 cancel.onclick=()=>{clear(a.meta?b:a);status.textContent='已取消分析。請重新選檔。'}
 window.addEventListener('pagehide',()=>clear(a))
 sync()
 status.textContent='請先選原曲 A。兩份音檔都在本機分析。'
 return {pause,use:(file,meta,report)=>load(a,file,meta,report),get file(){return a.file}}
}
