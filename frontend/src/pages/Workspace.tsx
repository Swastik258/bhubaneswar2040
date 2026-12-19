import {useEffect,useMemo,useRef,useState} from 'react'
import {Link,Navigate,useParams} from 'react-router-dom'
import {Save,PanelRightOpen,PanelRightClose,Maximize,Minimize,Globe2,Check,Menu,ChevronDown,MapPinned} from 'lucide-react'
import {Brand,Tools,Icon,Actions,Modal} from '@/components/layout/Common'

import {QuickStart} from '@/components/workspace/QuickStart'
import {Timeline} from '@/components/workspace/Timeline'
import {Controls} from '@/components/map/Controls'
import {Explorer,type Panel} from '@/components/workspace/Explorer'
import {Info,Measurements,Locations} from '@/components/workspace/Panels'
import {Layers} from '@/features/map-layers/Layers'
import {SearchBox} from '@/features/city-explorer/SearchBox'
import {format} from '@/features/city-explorer/search'
import {usePlanner} from '@/stores/usePlanner'
import {useMap} from '@/hooks/useMap'
import type {Drawing} from '@/engines/cesium/engine'
import {home,type Project,type Point,type Place,type Bookmark} from '@/types/model'

import type {Building} from '@/features/buildings/patia'
import {BuildingPanel} from '@/features/buildings/BuildingPanel'
import {AppearanceSettings,VisualToolbar} from '@/features/buildings/Visuals'
import type {Preset} from '@/features/buildings/design'
import type {Visual} from '@/types/model'
import {LiveCity} from '@/features/traffic/LiveCity'
import type {Traffic} from '@/types/traffic'
import {Car,LocateFixed} from 'lucide-react'
export default function Workspace(){
const {projectId}=useParams()
const p=usePlanner(s=>s.projects.find(item=>item.id===projectId))
return p?<Editor key={p.id} p={p}/>:<Navigate to="/" replace/>
}

function Editor({p}:{p:Project}){
const {settings,projects,configure,edit,error}=usePlanner()
const root=useRef<HTMLDivElement>(null),container=useRef<HTMLDivElement>(null)
const [cam,setCam]=useState(p.camera??settings.home),[cursor,setCursor]=useState<Point>(cam)
const [small,compact]=useState(innerWidth<1140),[drawer,show]=useState<'left'|'right'|null>(null)
const [full,expanded]=useState(false),[saved,mark]=useState(false)
const [wide,widen]=useState(false)
const [immersive,immerse]=useState(false)
useEffect(()=>{
 if(!immersive)return
 const exit=(e:KeyboardEvent)=>{if(e.key==='Escape')immerse(false)}
 window.addEventListener('keydown',exit)
 return()=>window.removeEventListener('keydown',exit)
},[immersive])
const [building,inspect]=useState<Building|null>(null)
const [panel,setPanel]=useState<Panel>('City View')
const [tool,setTool]=useState<Drawing>(null),[points,setPoints]=useState<Point[]>([]),[selection,select]=useState<Place|null>(null)
const [modal,ask]=useState<{action:'Rename'|'Delete',item:Bookmark}|{action:'Save',item:Bookmark}>()
const left=small?drawer==='left':settings.left,right=small?drawer==='right':settings.right
const patch=(changes:Partial<Project>)=>edit(p.id,changes)
const toggleLeft=()=>small?show(left?null:'left'):configure({left:!left})
const toggleRight=()=>small?show(right?null:'right'):configure({right:!right})
function open(which:Panel){
if(which!=='Live City')engine.current?.traffic.clear()
if(which==='Live City'){inspect(null);select(null)}
setPanel(which);widen(false)

if(small)show('right');else if(!right)configure({right:true})
}
function draw(t:Drawing){
inspect(null);setTool(t);setPoints([]);select(null)
if(t){open('Measurements');if(small)show(null)
if(!p.layers.measure.visible||!p.layers.measure.opacity)patch({layers:{...p.layers,measure:{visible:true,opacity:1}}})}
}
function choose(place:Place,record=false){
inspect(null);select(place);open('City View')
if(record)patch({recent:[{name:place.name,lat:place.lat,lon:place.lon},...p.recent.filter(l=>l.name!==place.name)].slice(0,6)})
const bookmark=p.bookmarks.find(b=>b===place)
if(bookmark)engine.current?.go(bookmark)
else if(place.name!=='Map point')engine.current?.go({...home,...place,height:3400,mode:cam.mode})
}
const measuring=!!tool&&panel==='Measurements'&&p.layers.measure.visible&&p.layers.measure.opacity>0
const visual=useMemo(()=>cam.mode==='2D'?{...p.visual,city:false}:p.visual,[cam.mode,p.visual])
const data=useMemo(()=>({traffic:p.traffic,visual,building,layers:p.layers,bookmarks:p.bookmarks,tool,measuring,points,selection}),[p.traffic,visual,building,p.layers,p.bookmarks,tool,measuring,points,selection])
const {live,orbit,status,engine,failed,ready,tiles,stats,renderer}=useMap(container,cam,settings,data,{
view:(v,done)=>{if(v.mode==='2D'&&building)inspect(null);setCam(v);if(done){const last=usePlanner.getState().projects.find(item=>item.id===p.id)?.camera
if(!last||last.mode!==v.mode||(['lat','lon','height','heading','pitch','roll'] as const).some(k=>Math.abs(last[k]-v[k])>1e-6))patch({camera:v})}},cursor:setCursor,
vehicle:()=>{inspect(null);select(null);immerse(false);open('Live City')},
building:b=>{immerse(false);select(null);inspect(b);open('City View')},
choose:point=>{if(measuring)setPoints(list=>[...list,point]);else choose(point)}
})
const options={v:visual,change:(changes:Partial<Visual>)=>{
 if(changes.city&&!visual.city&&(!p.layers.buildings.visible||cam.height>3500)){explore();return}
 if(changes.city&&cam.mode==='2D')engine.current?.mode()
 if(changes.city===false)widen(false)
 patch({visual:{...p.visual,...changes}})
}}
function liveChange(value:Partial<Traffic>){
 if(value.enabled&&(!visual.city||cam.height>3500)){explore('Architectural View');if(small)show('right');patch({visual:{...p.visual,city:true},traffic:{...p.traffic,...value}})}
 else patch({traffic:{...p.traffic,...value}})
}
function explore(preset?:Preset){
engine.current?.traffic.clear()
if(!preset)widen(true)
inspect(null);select(null)
patch({visual:{...p.visual,city:preset?p.visual.city:true},layers:{...p.layers,buildings:{visible:true,opacity:p.layers.buildings.opacity||1}}})
engine.current?.buildings.explore(preset,!preset||p.visual.city)
if(small)show(null)
}
useEffect(()=>{
if((!building&&!live.selected?.id)||modal||immersive)return
const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){engine.current?.traffic.clear();inspect(null)}}
window.addEventListener('keydown',escape)
return()=>window.removeEventListener('keydown',escape)
},[building,modal,immersive,engine,live.selected?.id])
function reset(){inspect(null);select(null);open('City View');engine.current?.reset();if(small)show(null)}
function save(atSelection=true){
const target=atSelection?selection:null
const v=engine.current?.view()??cam
ask({action:'Save',item:{...v,lat:target?.lat??v.lat,lon:target?.lon??v.lon,id:crypto.randomUUID(),name:target?.name??'Saved view '+(p.bookmarks.length+1),created:new Date().toISOString()}})
}
function finish(name:string){
if(!modal||!name.trim())return
const {action,item}=modal
const changed={...item,name:name.trim()}
patch({bookmarks:action==='Delete'?p.bookmarks.filter(b=>b.id!==item.id):action==='Rename'?p.bookmarks.map(b=>b.id===item.id?changed:b):[changed,...p.bookmarks]})
ask(undefined);select(null);open('Saved Locations')
}
async function fullscreen(){
if(document.fullscreenElement)await document.exitFullscreen()
else if(root.current?.requestFullscreen)await root.current.requestFullscreen()
}
useEffect(()=>{
const update=()=>{compact(innerWidth<1140);expanded(!!document.fullscreenElement)}
window.addEventListener('resize',update);document.addEventListener('fullscreenchange',update)
return()=>{window.removeEventListener('resize',update);document.removeEventListener('fullscreenchange',update)}
},[])
useEffect(()=>{if(saved){const timer=setTimeout(()=>mark(false),1800);return()=>clearTimeout(timer)}},[saved])
const fullProps={full,toggle:fullscreen}

const expandedMap=wide&&typeof status==='number'&&!immersive
useEffect(()=>{
  if(!drawer)return
  const close=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!modal)show(null)}
  window.addEventListener('keydown',close)
  return()=>window.removeEventListener('keydown',close)
},[drawer,modal])
return <div className={immersive?'workspace immersive':expandedMap?'workspace wideMap':'workspace'} ref={root}>
<header className="top flex items-center">
{small&&<Icon label="Explorer menu" icon={Menu} onClick={()=>{widen(false);toggleLeft()}}/>}<Brand/>
<details className="projectMenu" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false}}><summary title="Switch project"><span>{p.name}</span><ChevronDown size={15}/></summary><div className="popup"><Link to="/">All projects</Link>{projects.map(item=><Link key={item.id} to={'/workspace/'+item.id}>{item.name}</Link>)}</div></details>
<Icon label="Save project" icon={saved?Check:Save} onClick={()=>{patch({camera:engine.current?.view()??cam});mark(true)}}/>
<nav className="flex items-center"><button className="current" onClick={()=>open('City View')}><Globe2 size={16}/>City Explorer</button>{['City Builder','Simulations','Analytics','AI Planner'].map(name=><button key={name} disabled title="Available in a future phase">{name}<sup>SOON</sup></button>)}</nav>
<Tools>{expandedMap&&<button className="restoreLayout" onClick={()=>widen(false)}>Restore layout</button>}<Icon label="Fullscreen" icon={full?Minimize:Maximize} onClick={fullscreen}/></Tools></header>
<div className="body">
{small&&drawer&&<button aria-label="Close drawer" className="scrim" onClick={()=>show(null)}/>}
{(!small||left)&&<Explorer open={left} active={panel} project={p} pick={open} toggle={toggleLeft}/>}
<div className="middle"><main className={'map '+(measuring?'drawing':'')} data-ready={ready} data-tiles={tiles} data-mode={cam.mode} data-vehicles={live.active} data-renderer={renderer.mode} data-loaded-tiles={renderer.tiles} data-tile-features={renderer.features} data-tile-triangles={renderer.triangles}>
<div ref={container} className="canvasHost"/>
<SearchBox project={p} choose={l=>choose(l,true)}/>
{!right&&<Icon label="Show information panel" className="panelToggle" icon={PanelRightOpen} onClick={toggleRight}/>}
{(expandedMap||!left||immersive)&&<button className="liveChip" aria-label={live.following?'Stop following':(!left&&live.selected)?'Follow Vehicle':'Live City controls'} onClick={()=>{if(live.following){engine.current?.traffic.follow();return}if(!left&&live.selected)engine.current?.traffic.follow();immerse(false);open('Live City')}}>{live.following||(!left&&live.selected)?<LocateFixed size={15}/>:<Car size={15}/>} {live.following?'Stop following':(!left&&live.selected)?'Follow Vehicle':<>Live City {live.active>0&&<b>{live.active}</b>}</>}</button>}
<VisualToolbar {...options} immersive={immersive} toggle={()=>immerse(!immersive)} fly={explore} selected={!!building} engine={engine} orbit={orbit} ready={ready}/>
<Controls map={engine} cam={cam} tool={measuring?tool:null} select={draw} save={()=>save(false)} layers={()=>open('Map Layers')} reset={reset} {...fullProps}/>
{failed?<div className="notice" role="alert">Cesium could not render. Enable WebGL 2 and hardware acceleration, then try again. <button onClick={()=>location.reload()}>Retry</button></div>:!ready?<div role="status" className="notice">Starting Cesium…</div>:p.layers.base.visible&&(!visual.city||visual.muted)&&tiles!=='ready'&&<div className="notice">{tiles==='loading'?'Loading street tiles…':<>Some map tiles failed to load. <button onClick={()=>engine.current?.retry()}>Retry</button></>}</div>}
{renderer.fallback&&visual.city&&<div className="fallback" role="status">Showing local buildings <button onClick={()=>engine.current?.retryStream()}>Retry 3D Tiles</button></div>}
{visual.city&&<button className="retryStreets" onClick={()=>engine.current?.retryStreets()}>Retry local streets</button>}
{status==='loading'&&visual.city&&<div role="status" className="loadingBadge">Loading Patia buildings…</div>}
{settings.perf&&<div className="perf">{stats||'Move the camera to sample FPS'}</div>}
{measuring&&<button className="drawingTip" onClick={()=>open('Measurements')}>{tool==='distance'?'Distance':'Area'} · {points.length} points · View results</button>}
<a className="credit" target="_blank" rel="noreferrer" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
</main>
<Timeline year={p.year} change={year=>patch({year})}/></div>
{right&&<aside className="info"><div className="flex items-center justify-between panelHead"><h3>{panel==='City View'?'Overview':panel}</h3><Icon label="Hide information panel" icon={PanelRightClose} onClick={toggleRight}/></div>
{panel==='Live City'?<LiveCity engine={engine} live={live} city={visual.city} options={p.traffic} change={liveChange} follow={()=>engine.current?.traffic.follow()}/>:panel==='City View'?<><BuildingPanel building={building} status={status} ready={ready} explore={()=>explore()} reset={reset} clear={()=>inspect(null)} focus={()=>{if(building)engine.current?.buildings.focus(building);if(small)show(null)}}/>{!building&&!selection&&<QuickStart/>}<Info p={p} selection={selection} cam={cam} save={()=>save()} reset={reset} saved={()=>open('Saved Locations')}/></>:panel==='Map Layers'?<Layers appearance={<AppearanceSettings level={settings.quality} {...options}/>} status={status} retry={()=>engine.current?.buildings.load()} value={p.layers} change={layers=>{if(!layers.buildings.visible||!layers.buildings.opacity)inspect(null);patch({layers})}}/>:panel==='Measurements'?<Measurements tool={tool} points={points} set={draw} undo={()=>setPoints(list=>list.slice(0,-1))} units={settings.units} change={units=>configure({units})}/>:<Locations key={panel} bookmarks={panel==='Saved Locations'?p.bookmarks:undefined} go={choose} save={()=>save(false)} edit={item=>ask({action:'Rename',item})} remove={item=>ask({action:'Delete',item})}/>}</aside>}</div>
<div className="status flex items-center gap-5"><MapPinned size={14}/><span>{format(cursor)}</span><span>{cam.height<10?cam.height.toFixed(1)+' m':(cam.height/1000).toFixed(2)+' km'}</span><b>{cam.mode}</b><span className="hint">Drag to pan · Scroll to zoom · Ctrl + drag to tilt or rotate in 3D</span><span className="ml-auto">{error?'Storage error':saved?'Project saved':'● Local project'}</span></div>
{modal&&<Modal title={modal.action+' location'} close={()=>ask(undefined)}><form onSubmit={e=>{e.preventDefault();finish(String(new FormData(e.currentTarget).get('name')??modal.item.name))}}>
{modal.action==='Delete'?<p>Delete “{modal.item.name}”?</p>:<label>Location name<input name="name" required pattern={String.raw`.*\S.*`} maxLength={100} defaultValue={modal.item.name} onFocus={e=>e.target.select()}/></label>}<Actions label={modal.action+' location'} danger={modal.action==='Delete'} close={()=>ask(undefined)}/></form></Modal>}
</div>}
