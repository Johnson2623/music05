import assert from 'node:assert/strict'
import {spec,plan,normalize,ranges,combine,missing} from './src/plan51.js'
for(const paid of [false,true])for(const mode of [0,1,2])for(const level of [0,1,2,3]){
 const p=plan(paid,mode,500)
 const schema=spec(p,level)
 assert.equal(p.limit,paid?36:18)
 assert.equal(schema.properties.sections.maxItems,level?undefined:p.limit)
 assert.equal(schema.required.length,6)
 assert.equal(spec(p,level,['sections']).required.length,1)
}
const p=plan(true,2,1000),raw={track_overview:{estimated_bpm:84,instrumental:true},sections:[{label:'Intro',start_mmss:'00:01',end_mmss:'00:12'}],emotion_arc:{climax_mmss:'00:07'}}
const map=ranges({isMontage:true,segments:[{montageStart:0,montageEnd:5,origStart:8,origEnd:13},{montageStart:5.25,montageEnd:14,origStart:60,origEnd:68.75}]},120)
const m=normalize(raw,map,p)
assert.deepEqual(m.sections.map(x=>[x.start_sec,x.end_sec]),[[9,13],[60,66.75]])
assert.equal(m.emotion_arc.climax_mmss,'01:01')
assert.equal(normalize(raw,ranges({trimLeadSec:5},100),p).sections[0].start_sec,6)
const batch=[0,360,720].map((startSec,i)=>normalize({...raw,track_overview:{estimated_bpm:i?96:84,instrumental:true}},ranges({trimmed:true,startSec,endSec:startSec+360},1080),p))
const r=combine(batch,p)
assert.equal(r.sections[2].start_sec,721)
assert.equal(r.track_overview.estimated_bpm,96)
assert.equal(r.track_overview.confidence,'low')
assert(!missing(r).includes('lyric_blueprint'))
console.log('PASS 24 schema combinations, montage, trim, 18-minute windows, votes, instrumental')
