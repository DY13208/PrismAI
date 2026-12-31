/** Time policy shared by the share endpoints. A null end means no time limit. */
export const day=86400000
const hour=3600000
const invalid=message=>{throw Object.assign(Error(message),{status:400,public:true})}
export function shareEnd(input,now=Date.now()){
 if(input.expiresAt!==undefined){
  if(input.expiresAt===null)return null
  const n=input.expiresAt
  if(!Number.isSafeInteger(n)||n<=now||n>8640000000000000)invalid('请选择未来的有效时间')
  return new Date(n)
 }
 if(input.hours!==undefined){
  if(!Number.isInteger(input.hours)||input.hours<1||input.hours>8760)invalid('有效期为 1 至 8760 小时')
  return new Date(now+input.hours*hour)
 }
 if(input.days!==undefined){
  if(input.days===null)return null
  if(!Number.isInteger(input.days)||input.days<1||input.days>365)invalid('有效期为 1 至 365 天，或永久')
  return new Date(now+input.days*day)
 }
 return new Date(now+day)
}
export function effectiveEnd(...ends){
 const finite=ends.filter(e=>e!=null).map(Number)
 return finite.length?Math.min(...finite):null
}
/** New AI tickets inherit their parent share's current end; legacy tickets remain time-limited. */
export function ticketExpiry(ai,inherit,ends,now=Date.now()){
 const expires=ai&&inherit?null:now+(ai?day:600000)
 return {expires:expires===null?null:new Date(expires),expiresAt:effectiveEnd(expires,ends)}
}
