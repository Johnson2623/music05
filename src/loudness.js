// BS.1770 K-weighting. Keep filter delay and fractional block positions across PCM chunks.
function filter(rate,shelf){
  const k=Math.tan(Math.PI*(shelf?1681.974450955533:38.13547087602444)/rate);
  const q=shelf?.7071752369554196:.5003270373238773;
  const a=1+k/q+k*k, v=10**(3.999843853973347/20), b=v**.4996667741545416;
  const b0=shelf?(v+b*k/q+k*k)/a:1;
  const b1=shelf?2*(k*k-v)/a:-2;
  const b2=shelf?(v-b*k/q+k*k)/a:1;
  const a1=2*(k*k-1)/a, a2=(1-k/q+k*k)/a;
  let s=0,t=0;
  return x=>{const y=b0*x+s;s=b1*x-a1*y+t;t=b2*x-a2*y;return y};
}
const db=x=>x>0?-.691+10*Math.log10(x):-Infinity;
const mean=a=>a.reduce((sum,x)=>sum+x,0)/a.length;
const tenth=n=>Number.isFinite(n)?Math.round(n*10)/10:null;
export function loudness(rate,channels){
  const supported=channels===1||channels===2;
  const paths=Array.from({length:channels},()=>[filter(rate,true),filter(rate,false)]);
  const blocks=[];
  let position=0,energy=0,start=0,next=Math.round(rate/10);
  return {
    async add(buf,signal){
      if(!supported)return;
      const data=paths.map((_,i)=>buf.getChannelData(i));
      for(let offset=0;offset<buf.length;){
        signal?.throwIfAborted();
        const n=Math.min(next-position,buf.length-offset);
        for(let c=0;c<channels;c++){
          const [pre,hp]=paths[c],x=data[c];
          for(let i=offset;i<offset+n;i++){const y=hp(pre(x[i]));energy+=y*y}
        }
        offset+=n;position+=n;
        if(position===next){
          blocks.push(energy/(position-start));energy=0;start=position;
          next=Math.round((blocks.length+1)*rate/10);
          if(blocks.length%200===0)await new Promise(r=>setTimeout(r,0));
        }
      }
    },
    result(){
      if(!supported)return {reason:'目前支援單聲道及雙聲道'};
      function windows(n){
        const a=[];
        for(let i=n;i<=blocks.length;i++)a.push(mean(blocks.slice(i-n,i)));
        return a;
      }
      const m=windows(4),s=windows(30),valid=m.filter(x=>db(x)>=-70);
      const gate=Math.max(-70,db(mean(valid))-10);
      const integrated=db(mean(valid.filter(x=>db(x)>=gate)));
      const abs=s.filter(x=>db(x)>=-70);
      const range=abs.filter(x=>x>=mean(abs)*.01).map(db).sort((a,b)=>a-b);
      const percentile=p=>range[Math.round((range.length-1)*p)];
      const peak=a=>tenth(db(a.reduce((x,y)=>Math.max(x,y),0)));
      return {integrated_lufs:tenth(integrated),momentary_max_lufs:peak(m),short_term_max_lufs:peak(s),
        lra_lu:range.length>=2?tenth(percentile(.95)-percentile(.10)):null,gate_lufs:tenth(gate),
        sample_rate:rate,channels,blocks_100ms:blocks.length};
    }
  };
}
