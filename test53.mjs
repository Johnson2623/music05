import assert from 'node:assert/strict'
import {combine,plan,spec,missing} from './src/plan51.js'
import {brief53,plain53,beats53} from './src/compact53.js'
const p=plan(true,2,1200)
const sample=(span53,bpm,key,genre)=>({span53,track_overview:{estimated_bpm:bpm,estimated_key:key,genre_primary:genre,confidence:'high'}})
const a=sample(15,70,'G','jazz'), b=sample(100,140,'A','pop')
const m=combine([a,b,a,b,a],p)
assert.equal(m.track_overview.estimated_bpm,140)
assert.equal(m.track_overview.estimated_key,'A')
assert.equal(m.track_overview.genre_primary,'pop')
assert.equal(m.track_overview.key_confidence,'low')
assert.ok(missing(a).includes('track_overview'))
assert.equal(beats53('6/8'),2)
assert.equal(plain53('[Verse]\na\n[End]'),'a')
assert.ok(!JSON.stringify(brief53({...a,api_tier_context:{secret:'x'},web52:{secret:'x'}})).includes('secret'))
for(let i=0;i<=3;i++)for(let paid of [true,false])assert.ok(spec(plan(paid,0,300),i).properties.track_overview.properties.tempo_confidence)
console.log('PASS')
