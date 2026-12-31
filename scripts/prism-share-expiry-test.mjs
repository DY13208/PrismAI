import assert from 'node:assert/strict'
import {day,shareEnd,effectiveEnd,ticketExpiry} from '../apps/core-app/server/routes/prism-share-expiry.mjs'
const now=Date.UTC(2026,0,1)
const hour=3600000
assert.equal(+shareEnd({},now),now+day)
assert.equal(+shareEnd({hours:1},now),now+hour)
assert.equal(+shareEnd({hours:168},now),now+7*day)
assert.equal(+shareEnd({days:30},now),now+30*day)
assert.equal(shareEnd({days:null},now),null)
assert.equal(shareEnd({expiresAt:null},now),null)
assert.equal(+shareEnd({expiresAt:now+hour,hours:24},now),now+hour)
for(const body of [{hours:0},{hours:1.5},{days:-1},{days:366},{expiresAt:now},{expiresAt:now-1},{expiresAt:'tomorrow'},{expiresAt:Infinity}]){
 assert.throws(()=>shareEnd(body,now),{status:400})
}
assert.equal(effectiveEnd(new Date(now+day),now+hour),now+hour)
assert.equal(effectiveEnd(null,now+hour),now+hour)
assert.equal(effectiveEnd(now+day,null),now+day)
assert.equal(effectiveEnd(null,null),null)
assert.deepEqual(ticketExpiry(true,true,null,now),{expires:null,expiresAt:null})
assert.deepEqual(ticketExpiry(true,true,now+day*7,now),{expires:null,expiresAt:now+day*7})
assert.deepEqual(ticketExpiry(true,false,null,now),{expires:new Date(now+day),expiresAt:now+day})
assert.deepEqual(ticketExpiry(true,false,now+hour,now),{expires:new Date(now+day),expiresAt:now+hour})
assert.deepEqual(ticketExpiry(false,true,null,now),{expires:new Date(now+600000),expiresAt:now+600000})
assert.deepEqual(ticketExpiry(false,true,now+1000,now),{expires:new Date(now+600000),expiresAt:now+1000})
console.log('Share expiry policy passed')
