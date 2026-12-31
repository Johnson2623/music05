import {loudness} from './loudness.js';
import {scores} from './genres.js';
import {fmtMMSS} from './utils.js';

// Fixed sample boundaries avoid accumulating rounding errors between workers.
export async function scanWindows(buffer,scan,progress=()=>{},signal){
  const start=performance.now(), sr=buffer.sampleRate;
  const count=buffer.duration<=480?1:Math.ceil(buffer.duration/180);
  const meter=loudness(sr,buffer.numberOfChannels);
  if(count===1){await meter.add(buffer,signal);const result=await scan(buffer,progress,signal);result.loudness=meter.result();return result}
  const items=[];
  let first=0;
  for(let i=0;i<count;i++){
    signal?.throwIfAborted();
    const end=i+1===count?buffer.length:Math.round((i+1)*buffer.duration/count)*sr;
    const view=buffer.readFrames?await buffer.readFrames(first,end,signal):{length:end-first,sampleRate:sr,numberOfChannels:buffer.numberOfChannels,
      duration:(end-first)/sr,getChannelData:c=>buffer.getChannelData(c).subarray(first,end)};
    const notify=(msg,p)=>progress('全曲 '+(i+1)+' / '+count+' · '+msg,Math.round(12+86*(i+p/100)/count));
    notify('分析中',0);
    await meter.add(view,signal);
    const data=await scan(view,notify,signal);
    signal?.throwIfAborted();
    items.push({from:first/sr,to:end/sr,data});
    first=end;
  }
  const result=merge(items,Math.round(performance.now()-start));result.loudness=meter.result();return result;
}

function merge(items,elapsedMs){
  const total=items.at(-1).to;
  const audible=items.filter(w=>w.data.avgRmsDb > -65);
  if(!audible.length){
    const quality='全曲靜音或音量過低，請檢查音檔';
    throw Object.assign(Error(quality),{quality});
  }
  const pool=audible;
  function winner(field,score,close=(a,b)=>a===b){
    const weight=w=>pool.reduce((sum,v)=>sum+(close(v.data[field],w.data[field])?(v.to-v.from)*v.data[score]:0),0);
    return [...pool].sort((a,b)=>weight(b)-weight(a)||b.data[score]-a.data[score])[0].data;
  }
  const tempo=winner('estBpm','tempoConfidence',(a,b)=>Math.abs(a-b)<=b*.03);
  const key=winner('estKey','keyConfidence');
  const out=structuredClone(tempo);
  out.cross={...tempo.cross,ks:key.cross.ks,peaks:key.cross.peaks};
  out.trend=items.flatMap(w=>w.data.trend.map(x=>({...x,time:x.time+w.from})));
  out.chordAudit=items.flatMap(w=>w.data.chordAudit.map(x=>({...x,start:x.start+w.from,end:x.end+w.from})));
  for(const k of ['estKey','keyMode','keyConfidence','keyRelative','keyTop3','keyAgreement','chords','tuning'])out[k]=key[k];
  out.durationSec=Math.round(total);
  out.elapsedMs=elapsedMs;
  out.usedWorker=items.every(w=>w.data.usedWorker);
  for(const w of pool){
    w.scores=scores(w.data);
    w.genre=Object.keys(w.scores).sort((a,b)=>w.scores[b]-w.scores[a])[0];
  }
  out.windowScores=Object.fromEntries(Object.keys(pool[0].scores).map(k=>[k,Number((pool.reduce((s,w)=>s+w.scores[k],0)/pool.length).toFixed(2))]));
  const selected=Object.keys(out.windowScores).sort((a,b)=>out.windowScores[b]-out.windowScores[a])[0];
  out.genreAgreement=pool.filter(w=>w.genre===selected).length/pool.length;
  out.windows=items.map(({from,to,data:d,genre})=>({from,to,genre,bpm:d.avgRmsDb>-65?d.estBpm:null,key:d.avgRmsDb>-65?d.estKey:null,
    rms_db:d.avgRmsDb,tempo_score:d.tempoConfidence,key_score:d.keyConfidence,worker:d.usedWorker}));
  const mean=fn=>items.reduce((s,w)=>s+fn(w.data)*(w.to-w.from),0)/total;
  const round=n=>Math.round(n*1000)/1000;
  out.avgRmsDb=round(10*Math.log10(mean(d=>10**(d.avgRmsDb/10))));
  out.peakDb=Math.max(...items.map(w=>w.data.peakDb));
  out.crestFactorDb=round(out.peakDb-out.avgRmsDb);
  for(const k of ['avgOnsetRate','dynamicRangeDb'])out[k]=round(mean(d=>d[k]));
  for(const k of ['specStats','hpss'])for(const prop in out[k]){
    if(typeof out[k][prop]==='number')out[k][prop]=round(mean(d=>d[k][prop]));
  }
  out.specStats.bands.forEach((b,i)=>b.ratio=round(mean(d=>d.specStats.bands[i].ratio)));
  out.globalChroma=out.globalChroma.map((_,i)=>round(mean(d=>d.globalChroma[i])));
  out.wavePeaks=Float32Array.from(items.flatMap(w=>Array.from(w.data.wavePeaks)));
  out.bars=items.flatMap(({data:d})=>d.bars.map(v=>Math.max(1,Math.round(v*10**((d.avgRmsDb-out.peakDb)/20)))));
  const max=Math.max(...out.bars);
  out.bars=out.bars.map(v=>Math.round(100*v/max));
  out.energyCurve32=Array.from({length:32},(_,i)=>{
    const bin=out.bars.slice(i*items.length*2,(i+1)*items.length*2);
    return round(bin.reduce((a,b)=>a+b,0)/bin.length/100);
  });
  out.climaxPosRatio=(out.bars.indexOf(100)+.5)/out.bars.length;
  out.sections=[];out.tempoShifts=[];out.keyModulations=[];
  for(const [i,{from,to,data:d}] of items.entries()){
    for(const [j,s] of d.sections.entries()){
      const order=out.sections.length+1;
      const a=j===0?from:from+s.start_sec,b=j===d.sections.length-1?Math.round(to):from+s.end_sec;
      const range=fmtMMSS(a)+'–'+fmtMMSS(b);
      const part={...s,id:'sec_'+order,order,start_sec:a,end_sec:b,start_mmss:fmtMMSS(a),end_mmss:fmtMMSS(b),repeat_group:(i+1)+s.repeat_group};
      if(d.avgRmsDb<=-65)Object.assign(part,{label:'Silence',energy_level:1,local_bpm:null,local_key:null,vocal_presence:'none',dynamic_role:'靜音',arrangement_shift:'Silence',_intensity:1});
      else {
        if(s.is_tempo_shift||Math.abs(d.estBpm-out.estBpm)>out.estBpm*.05)out.tempoShifts.push(range+' '+(s.local_bpm||d.estBpm)+' BPM');
        if(s.is_key_shift||d.estKey!==out.estKey)out.keyModulations.push(range+' '+(s.local_key||d.estKey));
      }
      out.sections.push(part);
    }
  }
  out.ssmFormString=out.sections.map(s=>s.repeat_group).join('-');
  return out;
}
