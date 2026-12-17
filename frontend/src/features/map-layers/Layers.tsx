import {RotateCcw} from 'lucide-react'
import {defaults,layers,type Layer,type Project} from '@/types/model'
import {Icon} from '@/components/layout/Common'
import type {LoadState} from '@/features/buildings/patia'
const info={buildings:'Patia · visible in 3D only',base:'OpenStreetMap street tiles',landmarks:'Local points of interest',saved:'Bookmarked locations',grid:'Geographic tile subdivisions',measure:'Lines, polygons and vertices'}
export function Layers({value,change,status,retry,appearance}:{appearance:React.ReactNode,status:LoadState,retry:()=>void,value:Project['layers'],change:(v:Project['layers'])=>void}){
return <>{(Object.keys(layers) as Layer[]).map(key=>{
const layer=value[key]
const update=(patch:Partial<typeof layer>)=>change({...value,[key]:{...layer,...patch}})
return <div key={key}><section><div className="flex items-center justify-between"><label className="flex gap-2 items-center"><input type="checkbox" checked={layer.visible} onChange={()=>update({visible:!layer.visible})}/>{layers[key]}</label><Icon label={'Reset '+layers[key]} icon={RotateCcw} onClick={()=>update(defaults()[key])}/></div>
<small>{info[key]}</small>{key==='buildings'&&<p role="status">{typeof status==='number'?status+' buildings loaded':status==='loading'?'Loading buildings…':status==='error'?<>Buildings unavailable. <button className="link" onClick={retry}>Retry buildings</button></>:'0 buildings loaded'}</p>}<div className="flex items-center gap-3 mt-3"><input type="range" aria-label={layers[key]+' opacity'} min={0} max={100} value={Math.round(layer.opacity*100)} onChange={e=>update({opacity:Number(e.target.value)/100})}/>{Math.round(layer.opacity*100)}%</div></section>{key==='buildings'&&appearance}</div>})}
<section><h4>Available in a future phase</h4>{['Satellite imagery','Terrain elevation','Road networks','Metro routes','Traffic congestion','Population density','Pollution','Flood exposure','Electricity networks'].map(x=><p key={x}>{x}</p>)}</section></>}
