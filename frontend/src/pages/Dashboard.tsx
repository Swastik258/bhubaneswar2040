import {useState} from 'react'
import {useNavigate,Link} from 'react-router-dom'
import {Plus,ArrowUpRight,MapPin,CalendarDays,Globe2,LayoutGrid,List,Search,Ellipsis,Copy,Trash2,Settings2,Clock3,HardDrive,ArrowDownWideNarrow} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Header,Icon,Modal,Actions,date} from '@/components/layout/Common'
import Skyline from '@/components/dashboard/Skyline'
import {ProjectDialog} from '@/features/projects/ProjectDialog'
import {demo,usePlanner} from '@/stores/usePlanner'
import type {Project} from '@/types/model'
export default function Dashboard(){
const {projects,add,edit,remove}=usePlanner()
const navigate=useNavigate()
const [query,search]=useState(''),[list,setList]=useState(false),[sort,setSort]=useState('Last modified')
const [menu,setMenu]=useState(''),[dialog,show]=useState<Project|'create'>(),[deleting,confirm]=useState<Project>()
const filtered=projects.filter(p=>(p.name+' '+p.description).toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>sort==='Name'?a.name.localeCompare(b.name):b.saved.localeCompare(a.saved))
const create=()=>show('create')
const sample=projects.find(p=>p.id==='demo')
return <div className="dashboard" onClick={()=>setMenu('')} onKeyDown={e=>{if(e.key==='Escape')setMenu('')}}>
<Header/><main className="wrap">
<div className="flex items-center justify-between pageheading"><h1>Projects</h1><Button onClick={create}><Plus size={18}/>Create Project</Button></div>
<section className="hero"><Skyline/><div className="heroContent"><div className="badge"><Globe2 size={14}/>Demo city</div>
<h2>{sample?.name??demo.name}</h2><div className="flex items-center gap-2"><MapPin size={16}/>Odisha, India <i/><CalendarDays size={16}/> Target {sample?.year??2040}</div>
<Button variant="secondary" onClick={()=>{if(!sample)add(demo,undefined,true);navigate('/workspace/demo')}}>Open Demo City <ArrowUpRight size={17}/></Button></div></section>
<div className="recent flex items-center flex-wrap gap-3"><h2 className="mr-auto">Recent projects</h2>
<div className="flex items-center gap-3 filters"><div className="fieldIcon"><Search size={16}/><input type="search" placeholder="Search projects..." aria-label="Search projects" value={query} onChange={e=>search(e.target.value)}/></div>
<div className="fieldIcon"><ArrowDownWideNarrow size={16}/><select aria-label="Sort projects" value={sort} onChange={e=>setSort(e.target.value)}><option>Last modified</option><option>Name</option></select></div>
<div className="seg"><Icon icon={LayoutGrid} label="Grid view" aria-pressed={!list} onClick={()=>setList(false)}/><Icon icon={List} label="List view" aria-pressed={list} onClick={()=>setList(true)}/></div></div></div>
<div className={list?'cards listing':'cards'}>
{filtered.map(p=><article className="project" key={p.id}>
<Link className="open" to={'/workspace/'+p.id}>
<div className="thumb"><MapPin size={34} fill="#9261ff" color="#f5edff" strokeWidth={1.6}/></div>
<div className="cardText"><h3>{p.name}</h3><p>Bhubaneswar, India</p><div className="flex items-center gap-1.5"><Clock3 size={14}/>{date(p.saved)}<span className="year ml-auto">{p.year}</span></div></div>
</Link>
<Icon className="more" icon={Ellipsis} label={'Options for '+p.name} onClick={e=>{e.stopPropagation();setMenu(menu===p.id?'':p.id)}}/>
{menu===p.id&&<div className="popup"><button onClick={()=>show(p)}><Settings2/>Rename & settings</button><button onClick={()=>add({year:p.year,description:p.description,name:p.name.slice(0,93)+' (copy)'},p)}><Copy/>Duplicate</button><button onClick={()=>confirm(p)}><Trash2/>Delete</button></div>}</article>)}
{!query&&<button className="new" onClick={create}><span><Plus size={23}/></span>New project</button>}</div>
{!filtered.length&&query&&<p>No projects match this search.</p>}
<footer className="flex items-center justify-between gap-3"><span className="flex gap-2 items-center"><HardDrive size={15}/>Stored in this browser</span><a href="https://www.openstreetmap.org/copyright">Map data © OpenStreetMap contributors</a></footer>
</main>
{dialog&&<ProjectDialog item={dialog==='create'?undefined:dialog} close={()=>show(undefined)} save={data=>{if(dialog==='create')navigate('/workspace/'+add(data));else edit(dialog.id,data);show(undefined)}}/>}
{deleting&&<Modal title="Delete project?" close={()=>confirm(undefined)}><form onSubmit={e=>{e.preventDefault();remove(deleting.id);confirm(undefined)}}>Delete “{deleting.name}” and its saved locations from this browser? This cannot be undone.<Actions danger close={()=>confirm(undefined)} label="Delete project"/></form></Modal>}
</div>}
