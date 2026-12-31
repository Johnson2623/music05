import {$} from './state.js';
import {put} from './database.js';
import {validateSound,identify} from './review.js';
import {analyzeAudioBufferCore} from './worker.js';
import {scores} from './genres.js';
import {openPcm} from './pcm.js';

async function extract(file,signal,notify){
  const pcm=await openPcm(file);
  if(pcm)return analyzeAudioBufferCore(pcm,notify,signal);
  if(file.size>150*1024*1024)throw Error('非串流格式超過 150 MiB');
  const context=new AudioContext();
  let audio;
  try{audio=await context.decodeAudioData(await file.arrayBuffer())}
  finally{await context.close()}
  signal.throwIfAborted();
  await validateSound(audio,signal);
  return analyzeAudioBufferCore(audio,notify,signal);
}
export function installBatch({evaluateTrack,reload,categories,modes}){
  let controller,rows=[];
  const status=$('batchStatus');
  $('batchStop').onclick=()=>controller?.abort();
  $('batchExport').onclick=()=>{
    const blob=new Blob([JSON.stringify(rows,null,2)],{type:'application/json'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='studio4-comparison.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  };
  $('batchStart').onclick=async()=>{
    if(controller)return;
    const files=[...$('batchInput').files];
    if(!files.length){status.textContent='請先選擇音檔';return}
    const labels=$('batchLabels').files[0];
    controller=new AbortController();
    const {signal}=controller;
    rows=[];$('batchReport').replaceChildren();
    $('batchStart').disabled=$('batchExport').disabled=true;$('batchStop').disabled=false;
    let saved=0;
    try{
      const answers=labels?JSON.parse(await labels.text()):[];
      if(!Array.isArray(answers)||answers.some(a=>!a||!a.name||!Number.isFinite(a.bpm)||a.bpm<30||a.bpm>300||!modes.includes(a.key)||!Object.hasOwn(categories,a.genre)))throw Error('請依範例檢查標註格式');
      if(new Set(answers.map(x=>x.name)).size!==answers.length||new Set(files.map(x=>x.name)).size!==files.length)throw Error('檔名重複，請先改名');
      if(answers.length&&!confirm('依完整檔名配對，將符合的已知答案寫入本機標註庫並取代同檔舊標註。繼續嗎？')){status.textContent='已取消';return}
      for(const file of files){
        signal.throwIfAborted();
        const prefix=(rows.length+1)+' / '+files.length+' · '+file.name;
        status.textContent=prefix;
        const row={name:file.name};
        try{
          const meta=await extract(file,signal,(_,p)=>status.textContent=prefix+' · '+p+'%');
          const id=await identify(file,signal);
          signal.throwIfAborted();
          const result=evaluateTrack(meta,meta.windowScores||scores(meta),id,file.name);
          row.base=result.input.base;
          row.methods=meta.cross;
          row.loudness=meta.loudness;
          row.tempoChanges=meta.engine4.tempo_changes;
          row.keyChanges=meta.engine4.key_changes;
          const answer=answers.find(a=>a.name===file.name);
          if(answer){
            const {bpm,key,genre}=answer;
            row.target={bpm,key,genre};
            await put('labels',id,{...result.input,target:row.target,name:file.name});
            saved++;
          }
        }catch(e){if(signal.aborted)break;row.error=e.message}
        rows.push(row);
        const line=document.createElement('li');
        line.textContent=file.name+' · '+(row.error||[row.base.bpm+' BPM',row.base.key,categories[row.base.genre],(row.loudness.integrated_lufs??'—')+' LUFS',row.target?'已標註':'未標註'].join(' · '));
        $('batchReport').append(line);
      }
      status.textContent=(signal.aborted?'已停止':'已完成')+' · 成功 '+rows.filter(r=>!r.error).length+' / '+files.length+' · 已寫入 '+saved+' 筆標註';
    }catch(e){status.textContent=signal.aborted?'已停止':e.message}
    finally{
      controller=null;$('batchStart').disabled=false;$('batchStop').disabled=true;$('batchExport').disabled=!rows.length;
      if(saved)await reload().catch(()=>status.textContent+=' · 請重新整理標註庫');
    }
  };
}
