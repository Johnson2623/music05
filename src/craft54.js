// Lyric structure and copy checks shared by the editor, drafts and direct generation.
const part=/^(intro|verse|pre[- ]?chorus|chorus|hook|bridge|outro|ending|end|interlude|solo|instrumental(?: (?:solo|break|intro|outro|section))?|break(?:down)?|drop|build(?:[- ]?up)?|refrain|tag|vamp|post[- ]?chorus|主歌|副歌|預副歌|導歌|前奏|間奏|尾奏|尾聲|橋段|結尾|合唱|段落|禱告|敬拜)(?:\s*#?\d+)?$/i
export function section54(line){
 const m=line.trim().match(/^\[([^\]\n]+)\]$/u)
 if(!m)return ''
 const text=m[1].split(/[|｜·:：]/)[0].trim().replace(/^(final|last|repeat|double|big)\s+/i,'').replace(/^最後/,'')
 return part.test(text)?text:''
}
export function canonical54(text){
 const key=text.toLowerCase().split(/[|｜·]/)[0].trim().replace(/^(final|last|repeat|double|big)\s+/i,'').replace(/^最後/,'').replace(/\s*#?\d+$/,'').replace(/[- ]/g,'')
 return ({主歌:'verse',副歌:'chorus',導歌:'prechorus',預副歌:'prechorus',前奏:'intro',間奏:'interlude',尾聲:'outro',橋段:'bridge',尾奏:'outro'})[key]||key
}
export function bare54(s){
 return String(s||'').split(/\r?\n/).filter(x=>x.trim()&&!section54(x)).join('\n')
}
export function difference54(a,b){
 if(!a)return '尚未指定原詞'
 if(a===b)return '逐字一致（含標籤與空行）'
 const x=bare54(a),y=bare54(b)
 if(x===y)return '只有已知段落標籤、空行或換行格式不同，正文逐字一致'
 const l=x.split('\n'),r=y.split('\n')
 let i=0
 while(l[i]===r[i]&&i<Math.max(l.length,r.length))i++
 const u=Array.from(x),v=Array.from(y)
 let ratio=''
 if(u.length*v.length<=2500000&&u.length){
  const row=new Uint32Array(v.length+1)
  for(const c of u){
   let prev=0
   for(let j=1;j<=v.length;j++){
    const old=row[j]
    row[j]=v[j-1]===c?prev+1:Math.max(row[j-1],old)
    prev=old
   }
  }
  const n=row[v.length]
  ratio=' · 原文保留約 '+Math.floor(100*n/u.length)+'%（依序相同字元） · 新增 '+(v.length-n)+' / 刪除 '+(u.length-n)
 }
 return '原詞有差異'+ratio+'\n首處差異在正文第 '+(i+1)+' 行\n原文　'+(l[i]??'空白').slice(0,120)+'\n目前　'+(r[i]??'空白').slice(0,120)
}
export function units54(line){
 const clean=line.replace(/\[[^\]]+\]/g,'').replace(/[ゃゅょャュョぁぃぅぇぉァィゥェォ]/g,'')
 const count=(clean.match(/[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}ー]|[aeiouy]+|[0-9]/giu)||[]).length
 return count||null
}
const clock=x=>Math.floor(x/60)+':'+String(x%60).padStart(2,'0')
export function extend54(text,bpm,beats,time,perLine,manual){
 const lines=text.split('\n'),sections=[],rows=[]
 const m=time.trim().match(/^(\d{1,3}):([0-5]\d)$/)
 const sec=m?(+m[1]*60 + +m[2]):0
 const spb=beats&&bpm>=30&&bpm<=300?60*beats/bpm:0
 const bars=spb?Math.round(sec/spb):0
 let active,syll=0
 lines.forEach((line,i)=>{
  if(!line.trim())return
  const name=section54(line)
  if(name||!active){
   active={i,name:name||'未標段',bars:0,syll:0,end:/^(end|ending|結尾)$/i.test(name)}
   sections.push(active)
  }
  if(name||/^\s*\[[^\]]+\]\s*$/.test(line))return
  const count=units54(line)
  active.bars+=perLine
  if(count){syll+=count;active.syll+=count}
  rows.push('第 '+(i+1)+' 行　'+(count?'約 '+count+' 音節':'未估')+(beats&&count>perLine*beats*2?' · 偏密，檢查換氣':''))
 })
 let total=0
 for(const x of sections){
  x.start=total
  if(!x.bars&&!x.end)x.bars=4
  total+=x.bars
 }
 const choices=sections.filter(x=>x.start>0&&!x.end&&x.i>0&&x.bars>0)
 const options=choices.map(x=>({line:x.i,title:'第 '+(x.i+1)+' 行 '+x.name+(spb?' · 約 '+clock(Math.round(x.start*spb)):'')}))
 const target=bars?bars/2:total/2
 const best=choices.slice().sort((a,b)=>Math.abs(a.start-target)-Math.abs(b.start-target))
 const cut=choices.find(x=>String(x.i)===String(manual))||best[0]
 const note=[bars?'目標約 '+bars+' 小節 · 規劃 '+total+' 小節（約 '+clock(Math.round(total*spb))+'） · 差 '+(bars-total)+' 小節':'請確認 BPM、拍號及分:秒，切點暫按小節中點估算',
  cut?(String(manual)===String(cut.i)?'指定':'建議')+'第 '+(cut.i+1)+' 行開啟 Part 2'+(spb?' · 前段 '+clock(Math.round(cut.start*spb))+' ／ 後段 '+clock(Math.round((total-cut.start)*spb)):''):'請用獨立的段落標籤分成兩段以上',
  '小節規劃　'+sections.filter(x=>!x.end).map(x=>x.name+' '+x.bars).join(' → '),...rows].join('\n')
 return {options,note,cut:cut?.i,one:cut?lines.slice(0,cut.i).filter(x=>!/^(end|ending|結尾)$/i.test(section54(x))).join('\n'):'',two:cut?lines.slice(cut.i).join('\n'):''}
}
export const phrases=s=>[...new Map(s.split(/[,，;；\n]/).map(t=>t.trim()).filter(Boolean).map(t=>[t.toLowerCase(),t])).values()]
export function conflict54(s,t){
 const words=x=>x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\b(vocals|guitars|pianos|drums|singers)\b/g,w=>w.slice(0,-1))
 const q=words(t)
 return !!q&&phrases(s).some(x=>!/^\s*(no|without|avoid)\b/i.test(x)&&(' '+words(x)+' ').includes(' '+q+' '))
}
export function translate54(value){
 const s=String(value||'')
 const rules=[[/寬廣|寬闊|寬敞|寬音場/,'wide stereo image'],[/明亮/,'bright tone'],[/溫暖|溫潤/,'warm tone'],[/殘響|混響/,'room ambience'],[/鋼琴/,'piano'],[/木吉他/,'acoustic guitar'],[/女聲/,'female vocal'],[/男聲/,'male vocal'],[/弦樂/,'strings'],[/鼓組/,'drums'],[/切分/,'syncopated groove'],[/漸強/,'crescendo']]
 const fragments=s.split(/[,，;；。\n]/).map(t=>t.replace(/[（(][^()（）]*[）)]/g,'').trim())
 return phrases([...fragments.filter(t=>/^[\x20-\x7E]+$/.test(t)&&!/(?:\d|%)\s*(?:k?hz|db|ms|lufs|%|s\b)|\b(?:HNR|HPSS|DSP|FFT|RMS|L\/M\/H|YIN|A4|bpm|crest|centroid)\b/i.test(t)&&t.length<115),...rules.filter(([r])=>r.test(s)).map(([,v])=>v)].join(', ')).join(', ')
}
