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
