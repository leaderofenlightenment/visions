// A calendar week belongs to the visible month. Split weeks at month boundaries.
export function monthWeeks(month:string) {
  const [year,m]=month.split('-').map(Number)
  const days=new Date(Date.UTC(year,m,0)).getUTCDate()
  const date=(n:number)=>month+'-'+String(n).padStart(2,'0')
  const ranges=[]
  for(let start=1;start<=days;){
    const weekday=new Date(Date.UTC(year,m-1,start)).getUTCDay()
    const end=Math.min(days,start+(7-weekday)%7)
    ranges.push({start:date(start),end:date(end),label:start===end?String(start):start+'–'+end})
    start=end+1
  }
  return ranges
}

export function planForDay(day:string, plan:Record<string,string>) {
  const week=monthWeeks(day.slice(0,7)).find(w=>day>=w.start&&day<=w.end)
  return (key:string)=>plan[week?.start+'-'+key]?.trim()||plan[key]?.trim()||''
}
