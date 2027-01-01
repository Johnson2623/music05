import assert from 'node:assert/strict'
import {plan,spec,referenceAudit,normalize,groups,instructions} from './src/plan51.js'
import {prepare55,refPrompt55} from './src/pro55.js'

function report(p,data,level=0,scope='full_track'){
 const d=normalize(data,[[0,14,0,14]],p,groups,level)
 d.analysis51=referenceAudit(d,p)
 d.api_tier_context={user_api_tier:'free_key',audio_scope_strategy:scope}
 prepare55(d)
 return d
}
const intro={label:'Intro',start_mmss:'00:00',end_mmss:'00:07',energy_level:2,arrangement_shift:'felt piano',groove_en:'quiet pulse',instrument_delta:'strings enter',vocal_layers_en:'lead vocal',chords_feel:'open voicing'}
const data={
 track_overview:{estimated_bpm:72,estimated_key:'D major',time_signature:'4/4',genre_primary:'folk',instrumental:true},
 sections:[intro,{label:'Chorus',start_mmss:'00:07',end_mmss:'00:14',energy_level:8}],
 suno_export:{style_long:'warm folk',exclude_styles:'metal'}
}
for(const mode of [0,1,2]){
 const p=plan(false,mode,14)
 p.monoInput=true
 assert.equal(p.cap,[4096,8192,16384][mode])
 assert.equal(p.inst,5)
 assert(instructions(p,groups).includes('單聲道'))
 assert(!instructions(p,['track_overview']).includes('groove_en'))
 for(const level of [0,1,2,3]){
  const item=spec(p,level).properties.sections.items
  const detailed=mode>0&&level<2
  for(const key of ['groove_en','instrument_delta','chords_feel','space_en','vocal_layers_en','timbre_en']){
   assert.equal(key in item.properties,detailed)
   assert(!item.required.includes(key))
   assert.equal(instructions(p,groups,level).includes(key),detailed)
  }
  const d=report(p,data,level)
  assert.equal(d.free_suggestions.style_long,'warm folk')
  assert(d.suno_reference.coverage.monoInput)
  assert.equal(d.suno_reference.track.estimated_bpm,72)
  const tags=d.suno_export.metatag_template
  for(const k of ['felt piano','subdued','dynamic lift'])assert.equal(tags.includes(k),level<3)
  assert.equal(tags.includes('quiet pulse'),detailed)
  assert(tags.endsWith('[End]'))
  for(const platform of ['chatgpt','gemini']){
   const prompt=refPrompt55(d,platform,true)
   assert(prompt.includes('免費 Key'))
   assert.equal(prompt.includes('strings enter'),detailed)
   assert(!/付費 Pro|lead vocal/.test(prompt))
  }
 }
}
const p=plan(false,1,14)
p.goal=1
const empty=report(p,{track_overview:{estimated_key:'unknown',estimated_bpm:0}},0,'sliced_highlight_segment')
empty.sections=[{label:'Whole',source:'DSP',start_sec:0,end_sec:140}]
empty.track_overview.estimated_bpm=120
prepare55(empty)
assert(empty.suno_reference.coverage.excerpt)
assert.deepEqual(empty.suno_reference.track,{})
assert.deepEqual(empty.suno_reference.sections,[])
assert.equal(empty.suno_export.metatag_template,'')
assert.equal(empty.suno_export.style_long,'')
const excerpt=report(p,data,0,'sliced_highlight_segment')
assert(!excerpt.suno_export.metatag_template.includes('[End]'))
assert(!excerpt.suno_export.metatag_template.includes('quiet pulse'))
console.log('PASS free modes, repair schema, evidence, instrumental and excerpt filtering')
