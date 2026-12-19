import {Pause,Play,RotateCcw,LocateFixed} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Icon} from '@/components/layout/Common'
import {densities,kinds,type Traffic,type Live} from '@/types/traffic'
import type {Engine} from '@/engines/cesium/engine'
import type {RefObject} from 'react'
type Props={options:Traffic,live:Live,city:boolean,engine:RefObject<Engine|null>,change:(value:Partial<Traffic>)=>void,follow:()=>void}
export function LiveCity({options:o,live,city,engine,change,follow}:Props){
 const car=live.selected
 const clock=new Date(live.time*1000).toISOString().slice(11,19)
 return <>
 <section className="livePanel">
 <label className="flex items-center gap-2"><input type="checkbox" checked={o.enabled} onChange={()=>change({enabled:!o.enabled})}/>Enable traffic</label>
 <small>Illustrative simulation on mapped Patia streets. No live traffic feed.</small>
 {o.enabled&&!city&&<Button size="sm" onClick={()=>change({enabled:true})}>Return to City View</Button>}
 {live.error&&<p role="alert">Traffic unavailable. <button className="link" onClick={()=>engine.current?.traffic.retry()}>Retry traffic</button></p>}
 {o.enabled&&city&&!live.error&&live.active===0&&<small role="status">Loading vehicles and street connections…</small>}
 {o.enabled&&city&&<><div className="flex items-center gap-2">
 <Icon label={live.paused?'Play traffic':'Pause traffic'} icon={live.paused?Play:Pause} onClick={()=>engine.current?.traffic.pause()}/>
 <Icon label="Restart simulation" icon={RotateCcw} onClick={()=>engine.current?.traffic.restart()}/>
 <output data-testid="traffic-clock" className="tabular-nums">{clock}</output>
 <b className="ml-auto">{live.paused?'Paused':live.fps+' FPS'}</b></div>
 <dl><dt>Active vehicles</dt><dd data-testid="fleet-count">{live.active}</dd><dt>Moving vehicles</dt><dd>{live.moving}</dd></dl>
 {!car&&live.active>0&&<Button size="sm" variant="outline" onClick={()=>engine.current?.traffic.selectFirst()}>Inspect first vehicle</Button>}
 </>}
 </section>
 {car&&<section className="livePanel selected">
 <h3>{car.kind} · {car.id}</h3><small>Illustrative vehicle</small>
 <dl><dt>Speed</dt><dd>{car.speed.toFixed(1)} km/h</dd><dt>Heading</dt><dd>{Math.round(car.heading)}°</dd><dt>Status</dt><dd>{live.paused?'Paused':car.speed<.7?'Waiting':car.braking?'Braking':'Moving'}</dd></dl>
 <p>Road · {car.road}</p><p>Route · {car.route}</p>
 <Button size="sm" onClick={follow}><LocateFixed size={15}/>{live.following?'Stop following':'Follow Vehicle'}</Button>
 <button className="link" onClick={()=>engine.current?.traffic.clear()}>Clear vehicle</button></section>}
 <section className="livePanel">
 <label>Traffic density<select value={o.density} onChange={e=>change({density:e.target.value as Traffic['density']})}>{Object.entries(densities).map(([name,count])=><option key={name} value={name}>{name} · {count}</option>)}</select></label>
 <label>Vehicle limit<select value={o.budget} onChange={e=>change({budget:Number(e.target.value) as Traffic['budget']})}>{[20,50,100,150].map(v=><option key={v} value={v}>{v} vehicles</option>)}</select></label>
 <label>Simulation speed<select value={o.speed} onChange={e=>change({speed:Number(e.target.value) as Traffic['speed']})}>{[.5,1,2,5].map(v=><option key={v} value={v}>{v}×</option>)}</select></label>
 <label>Following distance · {o.gap} m<input type="range" min="1" max="6" step=".5" value={o.gap} onChange={e=>change({gap:+e.target.value})}/></label>
 <h4>Vehicle categories</h4>
 {kinds.map(kind=><label key={kind} className="flex gap-2"><input type="checkbox" checked={!o.hidden.includes(kind)} onChange={e=>change({hidden:e.target.checked?o.hidden.filter(k=>k!==kind):[...o.hidden,kind]})}/>{kind}</label>)}
 </section></>
}
