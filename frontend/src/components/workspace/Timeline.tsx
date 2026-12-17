import {useState} from 'react'
import {CalendarDays,ChevronUp,ChevronDown} from 'lucide-react'
export function Timeline({year,change}:{year:number,change:(y:number)=>void}){
const [open,toggle]=useState(true)
return <section className="timeline"><button className="flex items-center gap-2 w-full" aria-expanded={open} onClick={()=>toggle(!open)}><CalendarDays size={16}/>Target year <b className="year">{year}</b><small className="ml-auto">Planning only · Simulation available in a future phase</small>{open?<ChevronDown size={16}/>:<ChevronUp size={16}/>}</button>
{open&&<div className="scale"><input aria-label="Target year" type="range" min="2026" max="2050" value={year} onChange={e=>change(+e.target.value)}/>{[2026,2030,2035,2040,2045,2050].map(y=><button key={y} style={{left:((y-2026)/24)*100+'%'}} className={year===y?'accent':''} onClick={()=>change(y)}>{y}</button>)}</div>}</section>}
