import {installBatch} from './batch.js';
import {all,put,remove} from './database.js';
import {DEMO_RESULTS} from './examples.js';
import {$,state} from './state.js';
import {showToast} from './utils.js';

const categories={ballad:'抒情',pop:'流行',rock:'搖滾',electronic:'電音',hiphop:'嘻哈／R&B',acoustic:'原聲民謠',cinematic:'電影配樂',worship:'敬拜讚美'};
const demoGroups=['ballad','ballad','pop','electronic','acoustic','rock','hiphop','hiphop','pop','cinematic'];
let labels=[],current;
const matches=(a,b)=>Math.abs(a/b-1)<=.04;
const notes='C C# D Eb E F F# G Ab A Bb B'.split(' ');
const modes=notes.flatMap(n=>[n+' major',n+' minor']);
function vector(m){
  return [...m.specStats.bands.map(b=>b.ratio/30),m.hpss.percussiveRatio,m.specStats.stereoWidth,
    m.crestFactorDb/20,m.dynamicRangeDb/20,m.groove.tempoStabilityPct/100,m.estBpm/150];
}
// Only promote a correction with a local consensus, excluding the file being tested.
export function predict(raw,rows){
  const nearest=rows.filter(r=>r.id!==raw.id).map(r=>({...r,d:Math.hypot(...r.x.map((v,i)=>v-raw.x[i]))}))
    .filter(r=>r.d<1.1).sort((a,b)=>a.d-b.d).slice(0,5);
  const out={...raw.base};
  if(nearest.length<3)return out;
  const votes=fn=>{
    const values=nearest.map(fn);
    return values.find(v=>values.filter(x=>x===v).length>=Math.ceil(.75*values.length));
  };
  const genre=votes(r=>r.target.genre);
  const factor=votes(r=>[1,.5,2].find(f=>matches(r.base.bpm*f,r.target.bpm)));
  const swap=votes(r=>r.target.key===r.relative);
  if(genre)out.genre=genre;
  if(factor&&raw.base.bpm*factor>=30&&raw.base.bpm*factor<=300)out.bpm=Math.round(raw.base.bpm*factor);
  if(swap&&modes.includes(raw.relative))out.key=raw.relative;
  return out;
}
export function evaluateTrack(m,scores,id=state.fileFingerprint,filename=state.file?.name){
  const sorted=Object.entries(scores).sort((a,b)=>b[1]-a[1]);
  const base={bpm:m.estBpm,key:m.estKey,genre:sorted[0][0]};
  const input={id,x:vector(m),base,relative:m.keyRelative};
  const suggestion=predict(input,labels);
  const context=/敬拜|讚美之泉|\bworship\b/i.test(filename||'')?'敬拜讚美（檔名提示）':'';
  return {input,suggestion,context,ranked:sorted.slice(0,3),key_candidates:m.keyTop3,tempo_candidates:[m.estBpm,m.altBpmHalf,m.altBpmDouble].filter(Boolean)};
}
const describe=v=>v.bpm+' BPM · '+v.key+' · '+categories[v.genre];
export function setCandidate(measurement){
  current=measurement;
  $('calSave').disabled=!current;
  $('applyLearned').disabled=!current;
  for(const id of ['referenceDemo','refKey','refBpm','refGenre'])$(id).value='';
  $('calSource').textContent=current?'原始候選（含低評分） · '+describe(current.input.base)+'｜校準建議 · '+describe(current.suggestion):'請先完成本機分析。';
}
function stats(){
  const n=labels.length;
  $('labelList').replaceChildren(...labels.map(r=>new Option(r.name+' · '+describe(r.target),r.id)));
  if(!n){$('labelStats').textContent='尚無音檔標註，無法估計準確率。';return}
  const tests=labels.map(r=>({...r,held:predict(r,labels)}));
  const rate=(k,fn)=>Math.round(100*tests.filter(r=>fn(r[k],r.target)).length/n)+'%';
  const summary=k=>[rate(k,(a,b)=>matches(a.bpm,b.bpm)),rate(k,(a,b)=>a.key===b.key),rate(k,(a,b)=>a.genre===b.genre)].join(' ／ ');
  $('labelStats').textContent=n+' 首 · BPM（±4%，倍拍另計）／調性／曲風命中率\n原始 '+summary('base')+'\n留一驗證 '+summary('held')+'\n含半拍與倍拍的速度命中率 '+rate('held',(a,b)=>[1,.5,2].some(f=>matches(a.bpm*f,b.bpm)))+(n<4?' · 至少需要 4 首才能交叉校準':'');
}
export async function installCalibration(){
  DEMO_RESULTS.forEach(({demo_meta:d,track_overview:o},i)=>$('referenceDemo').add(new Option(d.style_tag+' · '+o.estimated_bpm+' BPM · '+o.estimated_key,i)));
  for(const k of modes)$('refKey').add(new Option(k,k));
  for(const [id,text] of Object.entries(categories))for(const field of ['refGenre','editGenre'])$(field).add(new Option(text,id));
  $('referenceDemo').onchange=()=>{
    const index=$('referenceDemo').value;
    const o=DEMO_RESULTS[index]?.track_overview;
    $('refBpm').value=o?.estimated_bpm??'';$('refKey').value=o?.estimated_key??'';$('refGenre').value=demoGroups[index]??'';
  };
  async function reload(){
    labels=await all('labels');stats();
    if(current)setCandidate({...current,suggestion:predict(current.input,labels)});
  }
  $('calSave').onclick=async()=>{
    const target={bpm:$('refBpm').valueAsNumber,key:$('refKey').value,genre:$('refGenre').value};
    if(!current||current.input.id!==state.fileFingerprint||!target.genre||!target.key||!(target.bpm>=30&&target.bpm<=300))return showToast('請填妥 30–300 BPM、調性與曲風');
    if(!confirm('確認這是目前音檔的已知答案？同檔舊標註將被取代。'))return;
    try{await put('labels',current.input.id,{...current.input,target,name:state.file.name});await reload();showToast('標註已存於本機')}catch{showToast('無法儲存標註')}
  };
  $('calDelete').onclick=async()=>{
    if($('labelList').value&&confirm('刪除選取的標註？'))try{await remove('labels',$('labelList').value);await reload()}catch{showToast('無法刪除')}
  };
  $('applyLearned').onclick=()=>{
    if(!current)return;
    const v=current.suggestion;
    if(!confirm('將建議套用為本曲校正，並重建離線報告？'))return;
    $('editTempo').value=v.bpm;
    $('editKey').value=v.key.replace(/^Eb/,'D#').replace(/^Ab/,'G#').replace(/^Bb/,'A#');
    $('editGenre').value=v.genre;$('applyReview').click();
  };
  installBatch({evaluateTrack,reload,categories,modes});
  setCandidate(null);
  try{await reload()}catch{$('labelStats').textContent='標註資料庫無法使用'}
}
