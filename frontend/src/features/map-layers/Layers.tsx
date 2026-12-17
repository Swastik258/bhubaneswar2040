import {RotateCcw} from 'lucide-react'
import {defaults,layers,type Layer,type Project} from '@/types/model'
import {Icon} from '@/components/layout/Common'
const info={base:'OpenStreetMap street tiles',landmarks:'Local points of interest',saved:'Bookmarked locations',grid:'Geographic tile subdivisions',measure:'Lines, polygons and vertices'}
export function Layers({value,change}:{value:Project['layers'],change:(v:Project['layers'])=>void}){
return <>{(Object.keys(layers) as Layer[]).map(key=>{
const layer=value[key]
const update=(patch:Partial<typeof layer>)=>change({...value,[key]:{...layer,...patch}})
return <section key={key}><div className="flex items-center justify-between"><label className="flex gap-2 items-center"><input type="checkbox" checked={layer.visible} onChange={()=>update({visible:!layer.visible})}/>{layers[key]}</label><Icon label={'Reset '+layers[key]} icon={RotateCcw} onClick={()=>update(defaults()[key])}/></div>
<small>{info[key]}</small><div className="flex items-center gap-3 mt-3"><input type="range" aria-label={layers[key]+' opacity'} min={0} max={100} value={Math.round(layer.opacity*100)} onChange={e=>update({opacity:Number(e.target.value)/100})}/>{Math.round(layer.opacity*100)}%</div></section>})}
<section><h4>Available in a future phase</h4>{['3D buildings','Satellite imagery','Terrain elevation','Road networks','Metro routes','Traffic congestion','Population density','Pollution','Flood exposure','Electricity networks'].map(x=><p key={x}>{x}</p>)}</section></>}
