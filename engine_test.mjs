import {dspV4EngineKernel} from './src/kernel.js';
import {changes} from './src/changes.js';
import {loudness} from './src/loudness.js';
import assert from 'node:assert/strict';
const sr=11025;
function run(mid){
 return dspV4EngineKernel().runDspV4Pipeline({mid,sr,durationSec:mid.length/sr,nativeSr:sr,channels:1,specStats:{bands:[]}});
}
function impulses(bpm,duration){
 const x=new Float32Array(sr*duration);
 for(let j=0;j<duration*bpm/60;j++){
   const i=Math.round(sr*60*j/bpm);
   for(let n=0;n<500;n++)x[i+n]=.8*Math.exp(-n/100)*Math.sin(n*.12);
 }
 return x;
}
for(const bpm of [76,100,120,156]){
 const t=run(impulses(bpm,18));
 console.log(bpm,t.estBpm,t.tempoConfidence,t.cross);
 assert.equal(t.estBpm,bpm);assert.equal(t.keyConfidence,0);assert.equal(t.chordAudit.length,0);
}
const signal=new Float32Array(sr*60);
signal.set(impulses(96,30));signal.set(impulses(132,30),30*sr);
const shifts=changes(run(signal).trend,'bpm');
console.log(shifts);
for(const [name,notes] of [['C',[60,64,67]],['Am',[57,60,64]],['G',[55,59,62]],['Dm',[62,65,69]]]){
 const y=new Float32Array(sr*8);
 for(let i=0;i<y.length;i++)for(const m of notes)y[i]+=.15*Math.sin(2*Math.PI*440*2**((m-69)/12)*i/sr);
 const r=run(y);
 console.log(name,r.chordAudit.slice(0,2),r.estKey);
 assert.equal(r.chordAudit[0].chord,name);
}
assert.equal(shifts.length,1);
assert.ok(Math.abs(shifts[0].time-30)<=6&&shifts[0].from===96&&shifts[0].to===132);
const tonal=new Float32Array(60*sr);
for(const [start,notes] of [[0,[60,64,67]],[30,[62,66,69]]]){
  for(let i=0;i<sr*30;i++)for(const note of notes)tonal[start*sr+i]+=.1*Math.sin(2*Math.PI*440*2**((note-69)/12)*i/sr);
}
const keys=changes(run(tonal).trend,'key');
console.log(keys);
assert.equal(keys.length,1);
assert.ok(Math.abs(keys[0].time-30)<=6&&keys[0].from==='C major'&&keys[0].to==='D major');
for(const rate of [44100,48000]){
 const x=Float32Array.from({length:rate*5},(_,i)=>.1*Math.sin(2*Math.PI*1000*i/rate));
 const measure=async (pcm,channels,chunk)=>{
   const meter=loudness(rate,channels);
   for(let j=0;j<pcm.length;j+=chunk){
     const part=pcm.subarray(j,j+chunk);
     await meter.add({length:part.length,getChannelData:()=>part});
   }
   return meter.result();
 };
 const l=await measure(x,1,x.length),stereo=await measure(x,2,9137);
 assert.deepEqual(l,await measure(x,1,9191));
 assert.ok(Math.abs(l.integrated_lufs+23)<.2&&Math.abs(stereo.integrated_lufs+20)<.2);
 assert.equal((await measure(new Float32Array(rate),1,rate)).integrated_lufs,null);
 console.log(rate,l.integrated_lufs,stereo.integrated_lufs);
}
console.log('Engine PASS');
