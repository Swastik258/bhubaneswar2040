import {useState} from 'react'
import {Search,MapPin} from 'lucide-react'
import {format,search,landmarks} from './search'
import type {Place,Project} from '@/types/model'
export function SearchBox({project,choose}:{project:Project,choose:(item:Place)=>void}){
const [q,query]=useState(''),[focused,focus]=useState(false),[active,select]=useState(0)
const matches=q.trim()?search(q,project.bookmarks):[...project.recent,...project.bookmarks,...landmarks]
const items=matches.filter((l,i)=>matches.findIndex(p=>p.name===l.name&&p.lat===l.lat&&p.lon===l.lon)===i).slice(0,8)
function go(item:Place){choose(project.bookmarks.find(b=>b.name===item.name&&b.lat===item.lat&&b.lon===item.lon)??item);focus(false);query('');select(0)}
return <div className="searchbox fieldIcon" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))focus(false)}}><Search size={16}/>
<input aria-label="Search location" placeholder="Search location or coordinates" value={q} onFocus={()=>focus(true)} onClick={()=>focus(true)} onChange={e=>{query(e.target.value);select(0);focus(true)}} onKeyDown={e=>{
if(e.key==='Escape'){focus(false);e.currentTarget.blur()}
if(e.key==='Enter'&&items[active]){go(items[active]);e.currentTarget.blur()}
if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();focus(true);if(items.length)select((active+(e.key==='ArrowDown'?1:-1)+items.length)%items.length)}
}}/>
{focused&&<div className="popup"><small>{q?'Search results':project.recent.length?'Recent searches & places':'Saved places & landmarks'}</small>
{items.map((item,i)=><button key={item.name+format(item)} onClick={()=>go(item)} className={active===i?'active':''}><MapPin/><span>{item.name}<small>{format(item)}</small></span></button>)}
{!items.length&&<p>No results. Try latitude, longitude.</p>}</div>}</div>}
