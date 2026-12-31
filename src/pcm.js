// Parse ordinary RIFF PCM without allocating an AudioBuffer for the entire song.
export async function openPcm(file){
  const header=new DataView(await file.slice(0,65536).arrayBuffer());
  const tag=pos=>String.fromCharCode(...new Uint8Array(header.buffer,pos,4));
  if(header.byteLength<44||tag(0)!=='RIFF'||tag(8)!=='WAVE')return;
  let rate,channels,width,stride,format;
  for(let p=12;p+8<=header.byteLength;){
    const size=header.getUint32(p+4,true), at=p+8;
    if(tag(p)==='fmt '&&size>=16&&at+16<=header.byteLength){
      format=header.getUint16(at,true);channels=header.getUint16(at+2,true);
      rate=header.getUint32(at+4,true);stride=header.getUint16(at+12,true);
      width=header.getUint16(at+14,true)/8;
      if(format===65534&&size>=40&&at+40<=header.byteLength&&header.getUint32(at+24,true)===1)format=1;
    }
    if(tag(p)==='data'){
      if(format!==1||![1,2].includes(channels)||![2,3,4].includes(width)||stride!==channels*width||rate<8000||rate>192000||at+size>file.size)return;
      const length=Math.floor(size/stride);
      if(length/rate<=480)return;
      return {length,duration:length/rate,sampleRate:rate,numberOfChannels:channels,
        async readFrames(first,end,signal){
          const pcm=Array.from({length:channels},()=>new Float32Array(end-first));
          for(let pos=first;pos<end;pos+=rate*5){
            signal?.throwIfAborted();
            const stop=Math.min(end,pos+rate*5);
            const block=new DataView(await file.slice(at+pos*stride,at+stop*stride).arrayBuffer());
            for(let c=0;c<channels;c++){
              let k=width*c;
              for(let i=pos;i<stop;i++,k+=stride){
                pcm[c][i-first]=width===2?block.getInt16(k,true)/32768:width===4?block.getInt32(k,true)/2147483648:
                 (block.getInt8(k+2)*65536+block.getUint16(k,true))/8388608;
              }
            }
          }
          return {length:end-first,duration:(end-first)/rate,sampleRate:rate,numberOfChannels:channels,getChannelData:i=>pcm[i]};
        }};
    }
    p=at+size+(size%2);
  }
}
