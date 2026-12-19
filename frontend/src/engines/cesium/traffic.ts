import {Cartesian3,HeadingPitchRange,Matrix4,SceneMode,type Viewer} from 'cesium'
import {loadBuildings} from '@/features/buildings/patia'
import {framing,loadStreets,type XY} from '@/features/buildings/streets'
import {network} from '@/features/traffic/network'
import {TrafficFlow,interpolate,type Car} from '@/features/traffic/simulation'
import {idle,type Live,type Traffic} from '@/types/traffic'
import {fleet,library,world} from './fleet'
import type {Settings,Visual} from '@/types/model'

async function prepare(){
 const [roads,buildings,models]=await Promise.all([loadStreets(),loadBuildings(),library()])
 return {graph:network(roads,buildings),focus:framing(buildings,roads).street,models}
}
let cache:Promise<Awaited<ReturnType<typeof prepare>>>|undefined
export function trafficLayer(viewer:Viewer,report:(live:Live)=>void,inspect:()=>void,level:Settings['quality']){
 const {scene,camera}=viewer
 let flow:TrafficFlow|undefined,batch:ReturnType<typeof fleet>|undefined,selected:Car|undefined
 const followPoint:XY=[0,0],target=new Cartesian3(),offset=new HeadingPitchRange()
 let lastReport=0
 let updateDuration=0
 let version=0,running=0,prior=0,frames=0,start=0,fps=0,night=false,following=false,heading=0,signature='',disposed=false
 let detailScale=1,visualState:Visual|undefined
 let options:Traffic
 function shadowsEnabled(){
 return !!visualState?.city&&visualState.shadows&&visualState.lighting!=='Night'&&level!=='Low'&&level!=='Performance'&&level!=='Automatic'
 }
 function publish(){
 const c=selected,e=c?.route[c.index].edge
 report({time:flow?.time??0,active:flow?.cars.length??0,moving:flow?.cars.filter(v=>v.speed>.2).length??0,fps,paused:flow?.paused??false,following,
 selected:c&&e?{id:c.id,kind:c.kind,speed:c.speed*3.6,road:e.road.name??e.road.id,heading:(450-c.yaw*180/Math.PI)%360,braking:c.braking,route:Math.round(c.end-c.s)+' m left · '+c.route.at(-1)!.edge.road.id}:undefined})
 }
 function refresh(){
 batch?.render(night,selected,true)
 scene.requestRender();publish()
 }
 function stopFollow(){
 if(following){following=false;publish()}
 }
 function clear(){
 if(!selected)return
 if(flow)flow.tracked=undefined
 selected=undefined;following=false;refresh()
 }
 function cancel(){
 cancelAnimationFrame(running);running=0;prior=0;frames=0;fps=0
 }
 function frame(now:number){
 running=0
 if(!flow||!batch||disposed)return
 const dt=prior?Math.min(.25,(now-prior)/1000):0
 prior=now
 if(!flow.paused&&batch.primitive.ready){
 const updateStart=performance.now()
 const steps=flow.advance(dt)
 if(steps)updateDuration=(performance.now()-updateStart)/steps
 if(following&&selected){
 const difference=Math.PI/2-interpolate(selected,flow.fraction,followPoint)-heading
 heading+=Math.atan2(Math.sin(difference),Math.cos(difference))*(1-Math.exp(-dt*5))
 offset.heading=heading;offset.pitch=-.36;offset.range=Math.max(13,selected.length*2.4)
 camera.lookAt(world(followPoint,target),offset)
 camera.lookAtTransform(Matrix4.IDENTITY)
 }
 }
 if(batch.render(night,selected)||following)scene.requestRender()
 else if(now-lastReport>1000){fps=0;frames=0;publish();lastReport=now}
 if(!flow.paused||!batch.primitive.ready)running=requestAnimationFrame(frame)
 }
 const post=scene.postRender.addEventListener(()=>{
 if(!flow||flow.paused)return
 const now=performance.now()
 if(!frames)start=now
 frames++
 if(now-start>=500){fps=Math.round(1000*(frames-1)/(now-start));frames=0;publish();lastReport=now}
 })
 const moved=camera.changed.addEventListener(()=>{if(flow?.paused)batch?.render(night,selected,true)})
 const manual=['pointerdown','wheel','keydown'] as const
 for(const type of manual)scene.canvas.addEventListener(type,stopFollow)
 function release(){
 version++;cancel();following=false;selected=undefined;flow=undefined;batch?.destroy();batch=undefined
 scene.requestRender()
 }
 function update(next:Traffic,visual:Visual){
 options=next
 visualState=visual
 night=visual.lighting==='Night'
 batch?.setShadows(shadowsEnabled())
 batch?.adjust(detailScale)
 const key=next.enabled&&visual.city?next.density+next.budget:''
 if(key===signature){
 if(flow){flow.options=next;refresh()}
 return
 }
 const paused=flow?.paused??false
 signature=key;release();report(idle)
 if(!key)return
 const token=version
 cache??=prepare().catch(err=>{cache=undefined;throw err})
 cache.then(({graph,focus,models})=>{
 if(disposed||version!==token)return
 flow=new TrafficFlow(graph,options,focus)
 flow.paused=paused
 if(flow.cars.length){batch=fleet(viewer,flow,models,shadowsEnabled());batch.adjust(detailScale);running=requestAnimationFrame(frame)}
 publish()
 }).catch(error=>{
 if(version===token&&!disposed){console.warn('Traffic unavailable',error);release();report({...idle,error:true})}
 })
 }
 return {update,retry(){if(visualState&&!flow){signature='';update(options,visualState)}},stopFollow,clear,updateDuration:()=>updateDuration,adjust:(scale:number)=>{detailScale=Math.max(.5,Math.min(1,scale));batch?.adjust(detailScale)},
 pick(id:unknown){
 const car=flow?.cars.find(c=>c.id===id)
 if(!car||!flow)return false
 flow.tracked=car;following=false;selected=car;inspect();refresh();return true
 },
 selectFirst(){const car=flow?.cars[0];if(car)this.pick(car.id)},
 follow(){
 if(!selected||!flow||scene.mode!==SceneMode.SCENE3D)return
 if(following){stopFollow();return}
 camera.cancelFlight();heading=Math.PI/2-interpolate(selected,flow.fraction,followPoint);following=true
 offset.heading=heading;offset.pitch=-.36;offset.range=Math.max(13,selected.length*2.4)
 camera.lookAt(world(followPoint,target),offset)
 camera.lookAtTransform(Matrix4.IDENTITY);refresh()
 },
 pause(){
 if(!flow)return
 flow.paused=!flow.paused
 cancel()
 if(batch&&(!flow.paused||!batch.primitive.ready))running=requestAnimationFrame(frame)
 refresh()
 },
 restart(){
 if(!flow)return
 clear();flow.reset();prior=0;refresh()
 },
 destroy(){
 disposed=true;release();post();moved()
 for(const type of manual)scene.canvas.removeEventListener(type,stopFollow)
 }}
}
