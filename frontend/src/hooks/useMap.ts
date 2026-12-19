import {useEffect,useRef,useState,type RefObject} from 'react'
import type {Callbacks,Engine,SceneData} from '@/engines/cesium/engine'
import type {View,Settings} from '@/types/model'
import type {TileState} from '@/engines/cesium/provider'
import type {LoadState} from '@/features/buildings/patia'
import type {Orbit} from '@/engines/cesium/buildings'
import {idle} from '@/types/traffic'
export function useMap(container:RefObject<HTMLDivElement|null>,initial:View,prefs:Settings,data:SceneData,callbacks:Pick<Callbacks,'vehicle'|'building'|'choose'|'cursor'|'view'>){
const [live,setLive]=useState(idle)
const [orbit,setOrbit]=useState<Orbit>('Stopped')
const [status,setStatus]=useState<LoadState>('idle')
const engine=useRef<Engine|null>(null)
const [failed,fail]=useState(false),[ready,markReady]=useState(false),[tiles,setTiles]=useState<TileState>('loading'),[stats,setStats]=useState('')
const [renderer,setRenderer]=useState({mode:'static' as 'static'|'streamed',tiles:0,features:0,triangles:0,fallback:false})
const current=useRef({callbacks,data})
const config=useRef({initial,prefs})
useEffect(()=>{current.current={callbacks,data}},[callbacks,data])
useEffect(()=>{
let disposed=false
const {initial,prefs}=config.current
const save=()=>{if(engine.current)current.current.callbacks.view(engine.current.view(),true)}
window.addEventListener('pagehide',save)
// The StrictMode probe unmounts before this import resolves.
import('@/engines/cesium/engine').then(({createMap})=>{
if(disposed||!container.current)return
engine.current=createMap(container.current,initial,prefs,{
live:setLive,vehicle:()=>current.current.callbacks.vehicle(),orbit:setOrbit,status:setStatus,building:b=>current.current.callbacks.building(b),choose:p=>current.current.callbacks.choose(p),view:(v,done)=>current.current.callbacks.view(v,done),cursor:p=>current.current.callbacks.cursor(p),
tiles:setTiles,renderer:(mode,tiles,features,triangles,fallback=false)=>setRenderer(prev=>prev.mode===mode&&prev.tiles===tiles&&prev.features===features&&prev.triangles===triangles&&prev.fallback===fallback?prev:{mode,tiles,features,triangles,fallback}),stats:setStats,failure:()=>fail(true)})
engine.current.draw(current.current.data)
markReady(true)
}).catch(error=>{if(!disposed){console.error(error);fail(true)}})
return()=>{disposed=true;window.removeEventListener('pagehide',save);save();engine.current?.destroy();engine.current=null}
},[container])
useEffect(()=>engine.current?.draw(data),[data])
return {live,orbit,status,engine,failed,ready,tiles,stats,renderer}
}
