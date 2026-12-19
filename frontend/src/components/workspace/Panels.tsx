import {useState} from 'react'
import {MapPin,BookmarkPlus,LocateFixed,ArrowRight,Pencil,Trash2,Ruler,Pentagon} from 'lucide-react'
import {type Project,type Point,type View,type Place,type Bookmark,layers} from '@/types/model'
import {date,Icon} from '../layout/Common'
import {Button} from '../ui/button'
import {format,landmarks} from '@/features/city-explorer/search'
import {measure} from '@/utils/measure'
import type {Drawing} from '@/engines/cesium/engine'
export function Info({p,selection,cam,save,reset,saved}:{p:Project,selection:Place|null,cam:View,save:()=>void,reset:()=>void,saved:()=>void}){
const feature=landmarks.find(l=>l.lon===selection?.lon&&l.lat===selection.lat)
const active=Object.entries(p.layers).filter(([,l])=>l.visible&&l.opacity>0)
return <>
{selection&&<section className="selected"><h3>{selection.name}</h3>
{feature&&<><p>{feature.category} · {feature.description}</p><a href={feature.source} target="_blank" rel="noreferrer">OpenStreetMap record ↗</a></>}
<p>{format(selection)}</p>
<div className="flex gap-2 mt-3 flex-wrap"><Button size="sm" onClick={save}><BookmarkPlus size={15}/>Bookmark</Button><Button size="sm" variant="outline" onClick={reset}>City overview</Button></div></section>}
<section><h4>City information</h4>
<h3 className="flex items-center gap-2"><MapPin size={17}/>Bhubaneswar</h3><p>Odisha, India</p>
<dl><dt>{selection?'Selected':'Camera'} coordinates</dt><dd>{format(selection??cam)}</dd><dt>{cam.mode==='2D'?'Map width':'Altitude'}</dt><dd data-testid="height">{cam.height<10?cam.height.toFixed(1)+' m':(cam.height/1000).toFixed(2)+' km'}</dd>
<dt>Map mode</dt><dd>{cam.mode} {cam.mode==='3D'?'globe':'map'}</dd>
<dt>Active layers</dt><dd title={active.map(([k])=>layers[k as keyof typeof layers]).join(', ')}>{active.length} / {Object.keys(layers).length}</dd></dl>
<small>WGS84 ellipsoid · No terrain elevation</small></section>
<section><h4>Project information</h4><h3>{p.name}</h3>{p.description&&<p>{p.description}</p>}
<dl><dt>Target year</dt><dd>{p.year}</dd><dt>Created</dt><dd>{date(p.created)}</dd><dt>Last saved</dt><dd title={p.saved}>{date(p.saved)}</dd></dl>
<button className="link" onClick={saved}>Saved locations ({p.bookmarks.length}) <ArrowRight size={14}/></button></section>
<section><h4>Future city indicators</h4><small>Available in a future phase</small>{['Population','Traffic congestion','Employment','Housing demand','Electricity consumption','Water consumption','Carbon emissions','Green coverage'].map(x=><p key={x}>{x} — Data unavailable</p>)}</section></>}
export function Locations({bookmarks,go,edit,remove,save}:{bookmarks?:Bookmark[],go:(p:Place)=>void,edit:(b:Bookmark)=>void,remove:(b:Bookmark)=>void,save:()=>void}){
const [q,filter]=useState('')
return <section>{bookmarks?<Button size="sm" onClick={save}><BookmarkPlus size={15}/>Bookmark location</Button>:<input type="search" placeholder="Filter landmarks" value={q} onChange={e=>filter(e.target.value)}/>}
{bookmarks?.length===0&&<p>Save a map position to return here later.</p>}
{(bookmarks??landmarks).filter(l=>l.name.toLowerCase().includes(q.toLowerCase())).map(item=><div key={item.id} className="location flex items-center"><button className="flex-1 text-left" onClick={()=>go(item)}>{item.name}<small>{'category' in item?item.category:format(item)}</small></button>
{'created' in item?<><Icon icon={Pencil} label={'Rename '+item.name} onClick={()=>edit(item)}/><Icon icon={Trash2} label={'Delete '+item.name} onClick={()=>remove(item)}/></>:<LocateFixed size={15}/>}</div>)}</section>}
export function Measurements({tool,points,set,undo,units,change}:{tool:Drawing,points:Point[],set:(t:Drawing)=>void,undo:()=>void,units:'km'|'m',change:(v:'km'|'m')=>void}){
const {segments,total,area}=measure(points)
const length=(n:number)=>(units==='km'?n/1000:n).toFixed(units==='km'?3:1)+' '+units
return <section><div className="flex gap-2"><Button size="sm" variant={tool==='distance'?'default':'outline'} onClick={()=>set('distance')}><Ruler size={15}/>Distance</Button><Button size="sm" variant={tool==='area'?'default':'outline'} onClick={()=>set('area')}><Pentagon size={15}/>Area</Button></div>
{tool?<><p>Click the map to add points. {tool==='area'?'Add at least three to form a polygon.':'Add at least two to measure a line.'}</p>
<h4 className="mt-5">Approximate {tool} · WGS84</h4>
{tool==='distance'?<><label>Units<select value={units} onChange={e=>change(e.target.value==='km'?'km':'m')}><option>km</option><option>m</option></select></label><h3 className="my-4">Total {length(total)}</h3>{segments.map((n,i)=><p key={i}>Segment {i+1} · {length(n)}</p>)}</>:<><h3>{area.toFixed(1)} m²</h3><p>{(area/1000000).toFixed(5)} km²</p><p>{(area/10000).toFixed(3)} ha</p></>}
<div className="flex gap-2 mt-5"><Button size="sm" variant="outline" disabled={!points.length} onClick={undo}>Undo</Button><Button size="sm" variant="outline" onClick={()=>set(null)}>Clear</Button></div></>:<p>Select a tool to begin measuring.</p>}</section>}
