import {$,state,els} from './state.js'
import {showToast,copyText} from './utils.js'
import {difference54,section54} from './craft54.js'
import {readSmallTextFileWithBig5Fallback,extractDocxTextNative} from './notebook.js'
const ta=els.userLyricsInput,name=els.userLyricsTitleInput,store='studio.original.v54'
let origin='',autoTitle='',undo=[],program=false
export const baseline54=()=>origin||ta.value
export function capture54(){
 if(!origin&&ta.value.trim()){origin=ta.value;persist()}
 return origin
}
function persist(){
 try{localStorage.setItem(store,JSON.stringify({origin,autoTitle}))}
 catch{showToast('原稿未能持久保存，請下載完整專案')}
 if($('originState54'))$('originState54').textContent=origin?'原稿已留存 · '+origin.length+' 字元':'尚未留存原稿'
}
const snapshot=()=>({words:ta.value,title:name.value,origin,autoTitle})
export const lyrics54=snapshot
function apply(obj,remember=true){
 if(remember){undo.unshift(snapshot());undo.length=Math.min(undo.length,8)}
 origin=obj.origin||'';autoTitle=obj.autoTitle||''
 program=true
 ta.value=obj.words;name.value=obj.title
 state.userLyricsTitle=obj.title;state.userLyricsText=obj.words
 state.snapshot54=null
 state.fidAbort54?.abort()
 state.fidelityDirectResult=null
 if($('partial54')){$('partial54').hidden=true;$('partial54').querySelector('pre').textContent=''}
 if($('fidelityDirectOutWrap'))$('fidelityDirectOutWrap').replaceChildren()
 if($('fidelityDirectStatus'))$('fidelityDirectStatus').textContent=''
 ta.dispatchEvent(new Event('input',{bubbles:true}))
 program=false;persist()
 $('undoOrig54').disabled=!undo.length
}
export function restoreLyrics54(obj){undo=[];apply(obj,false)}
function incoming(obj){
 const words=obj?.words
 if(typeof words!=='string'||!words.trim())return showToast('沒有可匯入的文字')
 const title=obj.file&&name.value&&name.value!==autoTitle?name.value:obj.title||name.value
 if((ta.value||name.value||origin)&&!confirm('取代現成歌詞與原稿？可在本次頁面復原。\n歌名　'+title+'\n'+difference54(ta.value,words)))return
 apply({words,title,origin:words,autoTitle:obj.file&&title===obj.title?title:''})
 if(state.sunoPackLyricMode==='ai_write')document.querySelector('[data-lyric-mode=user_locked]').click()
 document.dispatchEvent(new CustomEvent('tab54',{detail:'lyrics'}))
 showToast('已帶入歌詞，原稿可復原')
}
function template(mode){
 const raw=ta.value.trim().replace(/\[End\]\s*$/i,'').trim()
 if(!raw)return showToast('請先輸入現成歌詞')
 const existing=raw.split('\n').map(section54).filter(Boolean).join(' ')
 const start=/intro|前奏/i.test(existing)?'':'[Intro]\n\n'
 const end=/outro|尾奏/i.test(existing)?'':'\n\n[Outro]'
 const middle=/instrumental|間奏|interlude/i.test(existing)?'':'\n\n[Instrumental Solo]'
 const value=mode===1?start+raw:mode===2?'[Interlude]\n\n[Bridge]\n\n[Final Chorus]\n\n[Outro]\n[End]':start+raw+middle+end+'\n[End]'
 $('layout54').value=value
 $('layoutCard54').hidden=false
 $('layoutCard54').scrollIntoView({block:'nearest'})
}
export function installOriginal54(){
 try{const data=JSON.parse(localStorage.getItem(store));if(data&&typeof data.origin==='string'){origin=data.origin;autoTitle=data.autoTitle||''}}catch{}
 $('sunoQuickTagBar').insertAdjacentHTML('beforebegin','<div class="bar5"><button id="keepOrig54">留存目前原稿</button><button id="recoverOrig54">恢復原稿</button><button disabled id="undoOrig54">撤銷上次替換</button><span class="hint" id="originState54"></span></div>')
 ta.after(Object.assign(document.createElement('div'),{id:'layoutCard54',hidden:true,innerHTML:'<label>獨立範本預覽 · 不會改動原稿<textarea readonly rows="6" id="layout54"></textarea></label><div class="bar5"><button id="layoutTo54">帶到四欄 Lyrics</button><button id="layoutCopy54">複製範本</button></div>'}))
 for(const [id,label] of [['extendTo35Btn','預覽延長編曲'],['applyPart1Btn','前段範本（不結束）'],['applyPart2Btn','後段空白範本']]){
  $(id).textContent=label;$(id).title='獨立預覽，不改原稿。實際切點請到下方 Extend 規劃。'
 }
 $('layoutCopy54').onclick=()=>copyText($('layout54').value)
 $('layoutTo54').onclick=()=>document.dispatchEvent(new CustomEvent('four54',{detail:{words:$('layout54').value}}))
 $('extendTo35Btn').onclick=()=>template(0)
 $('applyPart1Btn').onclick=()=>template(1)
 $('applyPart2Btn').onclick=()=>template(2)
 $('keepOrig54').onclick=()=>{
  if(ta.value.trim()&&(!origin||confirm('將目前歌詞設為新的比對原稿？')))apply({...snapshot(),origin:ta.value})
 }
 $('recoverOrig54').onclick=()=>{if(origin&&confirm('用已留存原稿恢復目前內容？'))apply({...snapshot(),words:origin})}
 $('undoOrig54').onclick=()=>{if(undo.length)apply(undo.shift(),false)}
 $('sunoQuickTagBar').onclick=e=>{
  const tag=e.target.closest('[data-insert-tag]')?.dataset.insertTag
  if(!tag)return
  const pos=ta.value.lastIndexOf('\n',ta.selectionStart-1)+1
  const i=ta.selectionStart===ta.value.length&&ta.selectionStart===ta.selectionEnd?ta.value.length:pos
  const prefix=ta.value.slice(0,i),insert=(prefix&&!prefix.endsWith('\n')?'\n':'')+tag+'\n'
  const snap=snapshot()
  apply({...snap,origin:origin||snap.words,words:prefix+insert+snap.words.slice(i)})
  ta.focus();ta.setSelectionRange(i+insert.length,i+insert.length)
 }
 $('openSunoTagHelpBtn').onclick=()=>{els.openManualBtn.click();document.querySelector('[data-manual-tab=suno]')?.click()}
 els.clearUserLyricsBtn.onclick=()=>{
  if(!confirm('清空下方歌詞、歌名與留存原稿？快速輸出與草稿各自保留，這次頁面可撤銷。'))return
  apply({words:'',title:''});showToast('現成歌詞已清空。請另核對四欄與草稿。')
 }
 els.userLyricsFileInput.onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  try{
   const words=/\.docx$/i.test(file.name)?await extractDocxTextNative(file):(await readSmallTextFileWithBig5Fallback(file)).text
   incoming({words,title:file.name.replace(/\.[^.]+$/,''),file:true})
  }catch(err){showToast(err.message)}
 }
 document.addEventListener('lyrics54',e=>incoming(e.detail))
 ta.addEventListener('input',()=>{
  $('layoutCard54').hidden=true;$('layout54').value=''
  if(!program&&ta.value.trim()&&!origin&&ta.value.length>1&&document.activeElement!==ta)capture54()
 })
 ta.addEventListener('change',capture54)
 name.addEventListener('input',()=>{autoTitle='';persist()})
 persist()
}
