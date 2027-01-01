const pick=(obj,keys,n=100)=>Object.fromEntries(keys.split(' ').flatMap(k=>{
 const v=obj?.[k]
 return typeof v==='string'&&v.trim()?[[k,v.slice(0,n)]]:typeof v==='boolean'||Number.isFinite(v)?[[k,v]]:[]
}))
export function brief53(data){
 const m=data.instrumentation,l=data.lyric_blueprint
 const sample=(arr,n,keys)=>Array.isArray(arr)?Array.from({length:Math.min(n,arr.length)},(_,i)=>pick(arr[Math.floor(i*(arr.length-1)/(Math.min(n,arr.length)-1||1))],keys,42)):[]
 const obj={
 track_overview:pick(data.track_overview,'estimated_bpm time_signature estimated_key genre_primary era_vibe duration_sec instrumental vocal_gender_and_style confidence tempo_confidence key_confidence genre_confidence'),
 emotion_arc:pick(data.emotion_arc,'overall_mood_en climax_mmss'),
 instrumentation:{...pick(m,'percussion_groove bass_behavior vocal_production_profile mix_and_space_impression harmonic_feel'),core_instruments:sample(m?.core_instruments,6,'name_en playing_style')},
 lyric_blueprint:{...pick(l,'primary_language rhyme_pattern_overall'),sections_skeleton:sample(l?.sections_skeleton,5,'section_label rhyme_scheme delivery_feel')},
 sections_sample:sample(data.sections,12,'label start_mmss end_mmss energy_level arrangement_shift'),
 suno_export:pick(data.suno_export,'style_long exclude_styles',340)
 }
 while(obj.sections_sample.length>2&&JSON.stringify(obj).length>4850)obj.sections_sample.splice(1,1)
 return obj
}
export function plain53(s){
 return s.replace(/\[[^\]\n]+\]/g,'').split(/\r?\n/).filter(x=>x.trim()).join('\n')
}
export function beats53(m){
 return {'4/4':4,'5/4':5,'7/4':7,'3/4':3,'2/4':2,'6/8':2,'12/8':4,'6/8 × 6':6}[m]||0
}
