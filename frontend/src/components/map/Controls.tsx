import {Plus,Minus,Navigation2,Maximize,Minimize,LocateFixed,Layers3,BookmarkPlus,Ruler,Pentagon,Eraser,Camera} from 'lucide-react'
import {Icon} from '../layout/Common'
import type {Drawing,Engine} from '@/engines/cesium/engine'
import type {View} from '@/types/model'
import type {RefObject} from 'react'
export function Controls({map,cam,tool,select,save,layers,reset,full,toggle}:{map:RefObject<Engine|null>,cam:View,tool:Drawing,select:(t:Drawing)=>void,save:()=>void,layers:()=>void,reset:()=>void,full:boolean,toggle:()=>void}){
return <div className="controls">
<div><Icon label="Zoom in" icon={Plus} onClick={()=>map.current?.zoom(.6)}/><Icon label="Zoom out" icon={Minus} onClick={()=>map.current?.zoom(1.65)}/>
<Icon label="Orient north" icon={Navigation2} style={{transform:'rotate('+-cam.heading+'rad)'}} onClick={()=>map.current?.north()}/>
<Icon label="Reset camera" icon={LocateFixed} onClick={reset}/>
<button className="ghost size-9 font-bold rounded-lg" title={'Switch to '+(cam.mode==='3D'?'2D':'3D')} onClick={()=>map.current?.mode()}>{cam.mode==='3D'?'2D':'3D'}</button>
<Icon icon={full?Minimize:Maximize} label="Fullscreen map" onClick={toggle}/></div>
<div><Icon label="Layer manager" icon={Layers3} onClick={layers}/><Icon label="Bookmark location" icon={BookmarkPlus} onClick={save}/>
<Icon label="Measure distance" icon={Ruler} aria-pressed={tool==='distance'} onClick={()=>select('distance')}/>
<Icon label="Measure area" icon={Pentagon} aria-pressed={tool==='area'} onClick={()=>select('area')}/>
<Icon label="Clear measurements" icon={Eraser} onClick={()=>select(null)}/><Icon label="Screenshot" icon={Camera} onClick={()=>map.current?.screenshot()}/></div></div>}
