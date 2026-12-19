import {Globe2,Layers3,Bookmark,MapPin,Ruler,Route,TrainFront,Building2,Hospital,GraduationCap,Trees,Factory,Plane,Zap,Car,Users,ChartNoAxesCombined,Leaf,Droplets,PanelLeftClose,House,LockKeyhole,FolderOpen,PanelLeftOpen} from 'lucide-react'
import {Icon} from '../layout/Common'
import type {Project} from '@/types/model'
const items={'City View':Globe2,'Live City':Car,'Map Layers':Layers3,'Saved Locations':Bookmark,Landmarks:MapPin,Measurements:Ruler}
export type Panel=keyof typeof items
const future={'Infrastructure':{'Roads and Highways':Route,'Metro and Railways':TrainFront,'Residential Buildings':House,'Commercial Buildings':Building2,Hospitals:Hospital,'Educational Institutions':GraduationCap,Parks:Trees,'Industrial Areas':Factory,Airports:Plane,Utilities:Zap},'Future simulations':{'Traffic forecasts':Car,Population:Users,Economy:ChartNoAxesCombined,Environment:Leaf,Electricity:Zap,'Water Supply':Droplets}}
export function Explorer({project,active,open,pick,toggle}:{project:Project,active:Panel,open:boolean,pick:(p:Panel)=>void,toggle:()=>void}){
return <aside className={'explorer '+(open?'expanded':'rail')}>
<div className="sectionTitle flex justify-between items-center"><span>City project</span><Icon icon={open?PanelLeftClose:PanelLeftOpen} label={open?'Collapse sidebar':'Expand sidebar'} onClick={toggle}/></div>
<button className="folder" title="Project overview" onClick={()=>pick('City View')}><FolderOpen/><span>{project.name}<small>Target year · {project.year}</small></span></button>
<div className="sectionTitle"><span>Explorer</span></div>
{Object.entries(items).map(([item,I])=><button title={item} aria-label={item} key={item} className={active===item?'active':''} onClick={()=>pick(item as Panel)}><I/><span>{item}</span></button>)}
{Object.entries(future).map(([group,modules])=><div key={group}><div className="sectionTitle"><span>{group}</span><LockKeyhole size={12}/></div>{Object.entries(modules).map(([item,I])=><button key={item} title={item+' · Available in a future phase'} disabled><I/><span>{item}</span></button>)}</div>)}</aside>}
