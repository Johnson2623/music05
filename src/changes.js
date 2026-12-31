const fmtMMSS=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,"0")).join(":");

// Accept changes only after two overlapping windows agree on each side.
export function changes(rows,field){
  const result=[];
  const same=(a,b)=>field==='key'?a===b:Math.abs(a/b-1)<.045;
  let previous=null;
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1][field],b=rows[i][field],t=rows[i].time;
    if(!a||!b||!same(a,b)||t-rows[i-1].time>9)continue;
    const value=field==='key'?b:Math.round((a+b)/2);
    if(previous&&t-previous.t<=30&&!same(previous.value,value)){
      const ratio=value/previous.value;
      const octave=field==='bpm'&&[.5,2].some(f=>Math.abs(ratio/f-1)<.055);
      if(!octave&&(field==='key'||Math.abs(ratio-1)>=.08)){
        result.push({time:t,from:previous.value,to:value});
      }
      if(octave)continue;
    }
    previous={t,value};
  }
  return result;
}
export function summarize(meta){
  const tempo=changes(meta.trend,'bpm'),key=changes(meta.trend,'key');
  const desc=x=>fmtMMSS(x.time)+' '+x.from+' → '+x.to;
  meta.tempoShifts=tempo.map(desc);meta.keyModulations=key.map(desc);
  meta.engine4={loudness:meta.loudness,methods:meta.cross,tempo_changes:tempo,key_changes:key,
    chords:meta.chordAudit,windows:meta.trend};
  return meta;
}
