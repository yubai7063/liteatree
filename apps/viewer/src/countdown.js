// Upstream data.js dateCountdown, extended with an explicit ISO target.
export function countdown(now, target) {
  if(target!=='christmas') {
    const end=new Date(target)
    const seconds=Math.max(0,Math.ceil((end-now)/1000))
    return { festive:seconds===0, values:split(seconds) }
  }
  const y=now.getFullYear()
  const holiday=new Date(y,11,25)
  const festive=now>=holiday && now<new Date(y,11,26)
  if(now>=new Date(y,11,26))holiday.setFullYear(y+1)
  const seconds=Math.max(0,Math.ceil((holiday-now)/1000))
  return { festive, values:split(seconds) }
}
const split=seconds=>[Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60]

// Time since start (纪念日 elapsed mode); a start still in the future counts as zero.
// days: whole days; years: whole calendar years since start plus the days since the last anniversary
// (a 29 February start falls on 1 March in other years); clock: days, hours, minutes, seconds.
export function elapsed(now, start) {
  const from=new Date(start)
  const seconds=Math.max(0,Math.floor((now-from)/1000))
  let years=0, anniversary=from
  if(seconds>0) {
    years=now.getFullYear()-from.getFullYear()
    anniversary=shift(from,years)
    if(anniversary>now)anniversary=shift(from,--years)
  }
  return { days:Math.floor(seconds/86400), years, yearDays:Math.max(0,Math.floor((now-anniversary)/86400000)), clock:split(seconds) }
}
const shift=(date,years)=>{const out=new Date(date);out.setFullYear(date.getFullYear()+years);return out}
