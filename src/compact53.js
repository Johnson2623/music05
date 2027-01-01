const pick=(obj,keys,n=100)=>Object.fromEntries(keys.split(' ').flatMap(k=>{
 const v=obj?.[k]
 return typeof v==='string'&&v.trim()?[[k,v.slice(0,n)]]:typeof v==='boolean'||Number.isFinite(v)?[[k,v]]:[]
}))
export function brief53(data,options={}){
 const m=data.instrumentation,l=data.lyric_blueprint
 const sample=(arr,n,keys)=>Array.isArray(arr)?arr.slice(0,n).map(x=>pick(x,keys,42)):[]
 const rows=Array.isArray(data.sections)?data.sections:[]
 const indices=new Set()
 function reserve(i){if(i>=0&&i<rows.length&&indices.size<12)indices.add(i)}
 reserve(0);reserve(rows.length-1)
 reserve(rows.findIndex(s=>s?.is_key_shift));reserve(rows.findIndex(s=>s?.is_tempo_shift))
 reserve(rows.findIndex(s=>s?.start_mmss===data.emotion_arc?.climax_mmss))
 reserve(rows.reduce((i,x,k)=>Number(x?.energy_level||0)>Number(rows[i]?.energy_level||0)?k:i,0))
 for(const r of [/bridge|橋段/i,/^chorus|副歌/i,/^verse|主歌/i])reserve(rows.findIndex(s=>r.test(s?.label)))
 for(const [i,s] of rows.entries())if(s?.is_key_shift||s?.is_tempo_shift)reserve(i)
 // Fill the largest remaining time gap first so trimming keeps both halves represented.
 while(indices.size<Math.min(12,rows.length)){
  const sorted=[...indices].sort((a,b)=>a-b)
  let gap=1,next=-1
  for(let i=1;i<sorted.length;i++){
   const width=sorted[i]-sorted[i-1]
   if(width>gap){gap=width;next=sorted[i-1]+Math.floor(width/2)}
  }
  if(next<0)break
  reserve(next)
 }
 const obj={
 track_overview:pick(data.track_overview,'estimated_bpm time_signature estimated_key genre_primary era_vibe duration_sec instrumental vocal_gender_and_style confidence tempo_confidence key_confidence genre_confidence'),
 emotion_arc:pick(data.emotion_arc,'overall_mood_en climax_mmss'),
 instrumentation:{...pick(m,'percussion_groove bass_behavior vocal_production_profile mix_and_space_impression harmonic_feel'),core_instruments:sample(m?.core_instruments,6,'name_en playing_style')},
 lyric_blueprint:{...pick(l,'primary_language rhyme_pattern_overall'),sections_skeleton:sample(l?.sections_skeleton,5,'section_label rhyme_scheme delivery_feel')},
 sections_sample:[],section_count:rows.length,
 suno_export:pick(data.suno_export,'style_long exclude_styles'+(options.extend?' extend_part_1_cue extend_part_2_cue':''),340)
 }
 if(options.instrumental){
  delete obj.lyric_blueprint;delete obj.track_overview.vocal_gender_and_style;delete obj.instrumentation.vocal_production_profile
  delete obj.suno_export.style_long;delete obj.suno_export.exclude_styles
 }
 for(const [i,s] of (obj.lyric_blueprint?.sections_skeleton||[]).entries()){
  const lines=l.sections_skeleton[i]?.lines
  const density=Array.isArray(lines)?lines.map(x=>Number(x?.char_or_syllable_count)).filter(n=>n>0).slice(0,12):[]
  if(density.length)s.line_density=density
 }
 const selected=[...indices]
 do{
  obj.sections_sample=selected.slice().sort((a,b)=>a-b).map(i=>pick(rows[i],'label start_mmss end_mmss energy_level arrangement_shift is_key_shift is_tempo_shift local_bpm local_key'+(options.mv?' transition_sfx':''),42))
  if(JSON.stringify(obj).length<=4850||selected.length<=9)break
  selected.pop()
 }while(true)
 return obj
}
export {bare54 as plain53} from './craft54.js'
export function beats53(m){
 return {'4/4':4,'5/4':5,'7/4':7,'3/4':3,'2/4':2,'6/8':2,'12/8':4,'6/8 × 6':6}[m]||0
}
