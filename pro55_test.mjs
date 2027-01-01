// Run with node pro55_test.mjs. No upload, live model or audio is needed.
import assert from 'node:assert/strict'
import {spec,plan,normalize,ranges,groups,combine,instructions,proCues55,observed55,referenceAudit,applyManual55} from './src/plan51.js'
const p=plan(true,1,220)
p.monoInput=true
for(const paid of [true,false])for(const mode of [0,1,2])for(const level of [0,1,2,3]){
 const current=plan(paid,mode,220)
 const schema=spec(current,level).properties.sections.items
 for(const k of proCues55){
  assert.equal(Object.hasOwn(schema.properties,k),mode>0&&level<2)
  assert(!schema.required.includes(k))
 }
}
assert(instructions(p,groups).includes('單聲道'))
assert(instructions(p,groups).includes('vocal_layers_en'))
assert(!instructions(p,groups,2).includes('vocal_layers_en'))
assert(!instructions(p,['instrumentation']).includes('groove_en'))
const free=referenceAudit({},plan(false,1,220))
assert.equal(free.freeDetailVersion,1)
assert(!free.proDetailVersion)
assert.deepEqual(free.observed.sections,undefined)
assert.deepEqual(observed55({x:'UNKNOWN',f:false,g:0,i:[{}],j:[{name:'未知'}],k:[],s:'',a:'none'}),['f','g'])
const sample={
 track_overview:{estimated_bpm:112,estimated_key:'B minor',time_signature:'4/4',genre_primary:'folk',instrumental:false,era_vibe:'unknown',genre_blend:['N/A']},
 instrumentation:{core_instruments:[{name_en:'unknown'},{name_en:'Piano',active_sections:['Intro'],timbre_note:'soft'}],bass_behavior:'未知',mix_and_space_impression:'dry'},
 lyric_blueprint:{primary_language:'Mandarin',rhyme_pattern_overall:'unknown'},
 sections:[{label:'Verse',start_mmss:'00:02',end_mmss:'00:14',energy_level:5,vocal_presence:'lead_with_backing',groove_en:'straight eighths',timbre_en:'soft piano',vocal_layers_en:'low harmony',space_en:'short room',transition_sfx:'snare fill'}]
}
const map=ranges({trimmed:true,startSec:20,endSec:80},100)
const raw=normalize(sample,map,p)
assert.equal(raw.sections[0].start_sec,22)
assert.equal(raw.sections[0].end_sec,34)
for(const k of proCues55)assert.equal(raw.sections[0][k],sample.sections[0][k])
assert.deepEqual(raw.instrumentation.core_instruments,[sample.instrumentation.core_instruments[1]])
const a=referenceAudit(raw,p)
assert.equal(a.proDetailVersion,1)
assert(a.monoInput)
assert.deepEqual(a.observed.lyric_blueprint,['primary_language'])
assert(!a.observed.track_overview.includes('era_vibe'))
assert(!a.observed.track_overview.includes('genre_blend'))
assert(a.observed.track_overview.includes('instrumental'))
assert(!a.observed.instrumentation.includes('bass_behavior'))
const montage=normalize(sample,[[0,6,10,16],[7,15,34,42]],p)
assert.deepEqual(montage.sections.map(x=>[x.start_sec,x.end_sec]),[[12,16],[34,41]])
assert.equal(montage.sections[0].transition_sfx,undefined)
assert.equal(montage.sections[1].transition_sfx,'snare fill')
const repair=normalize(sample,map,p,['sections'],3)
assert.deepEqual(Object.keys(repair),['sections'])
assert(!repair.sections[0].vocal_layers_en&&!repair.sections[0].energy_level)
const inst=normalize({...sample,track_overview:{...sample.track_overview,instrumental:true}},map,p)
assert(!inst.sections[0].vocal_layers_en&&!inst.sections[0].vocal_presence)
assert.deepEqual(referenceAudit(inst,p).observed.lyric_blueprint,[])
const next=normalize({track_overview:{estimated_bpm:112},instrumentation:{core_instruments:[{name_en:'piano',active_sections:['Outro'],playing_style:'light touch'}],bass_behavior:'sustained'}},map,p)
const joined=combine([inst,next],p)
assert.equal(joined.track_overview.instrumental,undefined)
assert.equal(joined.instrumentation.core_instruments.length,1)
assert.deepEqual(joined.instrumentation.core_instruments[0].active_sections,['Intro','Outro'])
assert.equal(joined.instrumentation.core_instruments[0].timbre_note,'soft')
assert.equal(joined.instrumentation.bass_behavior,'sustained')
assert.deepEqual(inst.instrumentation.core_instruments[0].active_sections,['Intro'])
applyManual55(raw,{manualTempo:true,estBpm:96,manualKey:true,estKey:'A major',manualMeter:true,meter:'6/8',genreOverride:'rock'})
assert.deepEqual(raw.manual_base55,{estimated_bpm:112,estimated_key:'B minor',time_signature:'4/4',genre_primary:'folk'})
assert.equal(raw.track_overview.estimated_bpm,96)
assert.equal(raw.track_overview.estimated_key,'A major')
assert.equal(raw.track_overview.time_signature,'6/8')
assert.equal(raw.track_overview.genre_primary,'Rock')
console.log('PASS Pro optional cues, repair, mono, montage, merge, provenance, manual overrides')
