import {project55,referenceFields56,directPrompt55,style55} from './pro55.js'
import {canonical54} from './craft54.js'
const asText=x=>typeof x==='string'?x.trim():''
const fields=['title_en','title_zh','track_a_styles','track_b_styles','track_c_styles','exclude_styles','lyrics_with_tags']
const list=x=>Array.isArray(x)?x:[]
export const platform56={chatgpt:'ChatGPT',gemini:'Gemini'}
export function demoData56(report,builtin){
 const r=project55(report)
 if(builtin||report.demo_meta){
  r.review=r.review.filter(x=>!x.startsWith('舊版報告'))
  r.coverage.source='虛構編曲範例，時間與音樂特徵為示範設定，無實測音檔。'
  for(const s of r.sections)s.source='demo'
 }else if(!report.analysis51){
  r.review=r.review.filter(x=>!x.startsWith('舊版報告'))
  r.coverage.source='目前報告中的分析與推估，須聽原音檔確認。'
 }
 const raw=report.suno_export||{}
 const name=asText(raw.title_zh)||asText(raw.title_for_suno)
 const exports=referenceFields56(r,asText(raw.exclude_styles))
 const {track,production:p,sections}=r
 const long=style55(r,650)
 const short=style55(r,310)
 const entry=sections[0],peak=sections.reduce((x,y)=>!x||y.energy_level>x.energy_level?y:x,null),end=sections.at(-1)
 const progression=[...new Set([entry,peak,end])].filter(Boolean).map(s=>{
   const cue=s.instrument_delta||s.timbre_en||s.arrangement_shift||s.groove_en
   return cue&&[s.label,cue].filter(Boolean).join(' — ')
 }).filter(Boolean)
 const arc=[style55(r,235),...progression].filter(Boolean).join(', ')
 const sample={title_en:asText(raw.title_for_suno).replace(/^Untitled MIR Blueprint$/i,''),title_zh:asText(raw.title_zh),
  track_a_styles:short,track_b_styles:long,track_c_styles:arc,exclude_styles:exports.exclude_styles,lyrics_with_tags:exports.metatag_template}
 // Download only the fields displayed in the demo, never settings or private draft text.
 const document={demo_meta:{id:'walkthrough56',example:!!(builtin||report.demo_meta),description:'Suno 特徵對照用報告，未附音檔。'},
  track_overview:track,instrumentation:{...p,core_instruments:r.instruments},sections,
  emotion_arc:r.emotion,lyric_blueprint:r.phrasing?{primary_language:r.phrasing.primary_language||'',sections_skeleton:r.phrasing.sections||[]}:undefined,
  suno_reference:r,suno_export:{...exports,title_for_suno:sample.title_en,title_zh:sample.title_zh}}
 return {r,name,sample,document}
}
export function makePrompt56(d,platform){
 const inst=d.r.track.instrumental===true
 const prompt=directPrompt55(d.document,platform,{ulCtx:{},useUserLyrics:false,isInstrumental:inst})
 return [
  platform56[platform]+'　｜　Suno 原曲編曲對照練習',
  d.r.coverage.source||'以下為提供的音樂分析報告，未提供原音檔。',
  prompt,
  '為方便貼回示範區，請只回傳一個合法 JSON 物件，所有值為字串，換行以 JSON 跳脫表示。依序填入 '+fields.join('、')+'，並以 review_zh 補上檢核說明。未知欄可留空，請勿將說明文字或示例占位詞寫入 Suno 四欄。'
 ].join('\n')
}
export function readReply56(input){
 const text=asText(input)
 if(!text)throw Error('請貼上 AI 回覆的 JSON，或直接貼一行英文 Styles。')
 let o
 const block=text.match(/```(?:json)?\s*([\s\S]+?)```/i)
 const raw=block?block[1].trim():text
 if(!block&&!/[\n{}\[\]]/.test(raw)&&!/^</.test(raw))o={track_b_styles:raw}
 else{
  try{o=JSON.parse(raw)}catch{throw Error('無法讀取 JSON。請貼回完整物件，或只貼一行 Styles。')}
 }
 if(!o||typeof o!=='object'||Array.isArray(o))throw Error('請使用上一步指定的 JSON 格式。')
 const aliases={title_en:'Title',track_b_styles:'Styles',exclude_styles:'Exclude Styles',lyrics_with_tags:'Lyrics'}
 const result=Object.fromEntries([...fields,'review_zh'].map(k=>[k,asText(o[k]??o[aliases[k]])]))
 if(!['a','b','c'].some(k=>result['track_'+k+'_styles']))throw Error('找不到 Styles。請確認回覆包含 track_b_styles 或 Styles。')
 return result
}
// Check only literal evidence. No textual score is used as an acoustic measurement.
export function compare56(r,style,lyrics){
 const t=r.track, normalized=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/♭/g,'b').replace(/♯/g,'#').replace(/[^\p{Letter}\p{Number}#./]+/gu,' ').trim()
 const st=' '+normalized(style)+' '
 const has=x=>!!normalized(x)&&st.includes(' '+normalized(x)+' ')
 const bpm=[...style.matchAll(/\b(\d+(?:\.\d+)?)\s*bpm\b/ig)].map(m=>+m[1])
 const rows=[]
 for(const [label,key] of [['速度','estimated_bpm'],['拍號','time_signature'],['調性','estimated_key']]){
  const v=t[key]
  const ok=key==='estimated_bpm'?bpm.includes(+v):has(v)
  rows.push([label,v?String(v)+(key==='estimated_bpm'?' BPM':''):'無資料',!v?'—':ok?'有寫入':'待核對'])
 }
 const inst=r.instruments.map(i=>i.name_en||i.name_zh)
 const found=inst.filter(has)
 rows.push(['樂器',found.join('、')||'未找到同名樂器',inst.length?found.length+' / '+inst.length:'—'])
 const target=list(r.sections).map(s=>canonical54(String(s.label||''))).filter(x=>x&&x!=='end')
 const tags=[...lyrics.matchAll(/^\s*\[([^\]\r\n]+)\]\s*$/gm)].map(m=>canonical54(m[1])).filter(x=>x!=='end')
 // Longest ordered match counts repeated choruses independently.
 let row=new Uint32Array(tags.length+1)
 for(const label of target){
  let prev=0
  for(let j=1;j<=tags.length;j++){
   const was=row[j]
   row[j]=label===tags[j-1]?prev+1:Math.max(row[j-1],row[j])
   prev=was
  }
 }
 rows.push(['段落','按順序比對段名',target.length?row[tags.length]+' / '+target.length:'—'])
 return rows
}
