import {densities,kinds,sizes,type Kind,type Traffic} from '@/types/traffic'
import {distance,mix,path,successors,type Edge,type Network,type Sample} from './network'
import type {XY} from '@/features/buildings/streets'

const dt=1/30
export type Car={id:string,kind:Kind,length:number,width:number,speed:number,braking:boolean,route:Sample[],s:number,end:number,point:XY,yaw:number,steer:number,index:number,wait:number,age:number,previous:number,previousYaw:number,previousPoint:XY}
export function at(route:Sample[],s:number){
 let lo=0,hi=route.length-1
 while(hi-lo>1){const mid=(lo+hi)>>1;if(route[mid].s<s)lo=mid;else hi=mid}
 const a=route[lo],b=route[hi]
 return mix(a.p,b.p,Math.min(1,Math.max(0,(s-a.s)/(b.s-a.s))))
}
export function interpolate(c:Car,fraction:number,point:XY){
 const t=Math.min(1,Math.max(0,fraction/dt))
 point[0]=c.previousPoint[0]+(c.point[0]-c.previousPoint[0])*t
 point[1]=c.previousPoint[1]+(c.point[1]-c.previousPoint[1])*t
 return c.previousYaw+(c.yaw-c.previousYaw)*t
}
export function followingSpeed(gap:number,leader:number,margin:number){
 if(gap<=margin)return 0
 return Math.min((gap-margin)/dt,Math.sqrt(leader*leader+6*(gap-margin)))
}
function overlapping(a:Car,b:Car){
 const dx=b.point[0]-a.point[0],dy=b.point[1]-a.point[1]
 for(const yaw of [a.yaw,a.yaw+Math.PI/2,b.yaw,b.yaw+Math.PI/2]){
  const x=Math.cos(yaw),y=Math.sin(yaw)
  const projected=Math.abs(dx*x+dy*y)
  const radius=(c:Car)=>Math.abs(Math.cos(c.yaw)*x+Math.sin(c.yaw)*y)*c.length/2+
   Math.abs(-Math.sin(c.yaw)*x+Math.cos(c.yaw)*y)*c.width/2
  if(projected>=radius(a)+radius(b)-.05)return false
 }
 return true
}
const pattern=[0,5,1,3,6,4,2,7,3,8,0,9,5,1,2,3,4,0,1,5]
export class TrafficFlow{
 cars:Car[]=[]
 time=0
 paused=false
 fraction=0
 // A selected vehicle must never respawn under the follow camera.
 tracked?:Car
 private bins=new Map<number,Car[]>()
 private held=new Set<string>()
 private seed=2040
 private starts:Edge[]
 private local:Edge[]
 private main:Edge[]
 private locks=new Map<string,Car>()
 constructor(private graph:Network,public options:Traffic,focus:XY){
 this.starts=graph.edges.filter(e=>e.length>=11&&e.to.out.length)
 const ranked=this.starts.slice().sort((a,b)=>distance(a.a,focus)-distance(b.a,focus))
 this.local=ranked.filter(e=>distance(e.a,focus)<370)
 this.main=this.local.filter(e=>e.road.major&&distance(e.a,focus)<185)
 this.reset()
 }
 private rand(){
 this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0
 return this.seed/4294967296
 }
 reset(){
 this.tracked=undefined;this.time=this.fraction=0;this.seed=2040;this.cars=[];this.locks.clear()
 const pool=pattern.map(i=>kinds[i])
 if(!pool.length)return
 for(let i=0;i<Math.min(this.options.budget,densities[this.options.density]);i++){
 const kind=pool[i%pool.length],[length,width]=sizes[kind]
 const c:Car={id:'PT-'+String(i+1).padStart(3,'0'),length,width,kind,speed:0,age:0,wait:0,previous:0,previousYaw:0,previousPoint:[0,0],s:0,end:0,index:0,route:[],point:[0,0],braking:false,yaw:0,steer:0}
 if(this.spawn(c,i,true))this.cars.push(c)
 }
 }
 private spawn(car:Car,slot:number,initial:boolean){
 for(let attempt=0;attempt<70;attempt++){
 const candidates=(slot<14||car.length>7)&&attempt<22&&this.main.length?this.main:attempt<44&&this.local.length?this.local:this.starts
 const first=candidates[Math.floor(this.rand()*candidates.length)]
 if(!first||first.clearance<car.width/2+.03||car.length>7&&!first.road.major)continue
 const start=car.length/2+1+this.rand()*Math.max(0,first.length-car.length-3)
 const point=mix(first.a,first.b,start/first.length)
 if(this.cars.some(other=>other!==car&&distance(point,other.point)<(car.length+other.length)/2+this.options.gap+4))continue
 const edges=[first]
 let total=first.length
 for(let i=0;i<65&&total<650;i++){
 const last=edges.at(-1)!
 const candidates=successors(last,car.width,car.length)
 if(!candidates.length)break
 const terminal=candidates.filter(e=>e.to.links.size<=2)
 const straight=candidates.find(e=>e.road===last.road)
 const pool=terminal.length&&total-start>=55?terminal:candidates
 const next=pool===candidates&&straight&&this.rand()<.78?straight:pool[Math.floor(this.rand()*pool.length)]
 edges.push(next);total+=next.length
 if(total-start>=55&&next.to.links.size<=2)break
 }
 if(total-start<55)continue
 const route=path(edges,this.graph.clear,car.width,car.length)
 const terminal=route.at(-1)!
 const clearance=terminal.edge.to.links.size>2?10:0
 const end=terminal.s-car.length/2-clearance
 if(end-start<48)continue
 car.route=route;car.index=0;car.previous=car.s=start;car.end=end;car.speed=initial?Math.min(5,first.limit*.6):0
 car.age=initial?2:0;car.wait=0;car.braking=false
 car.previousPoint=car.point=at(route,start);car.previousYaw=car.yaw=Math.atan2(first.dy,first.dx)
 return true
 }
 return false
 }
 advance(seconds:number){
 if(this.paused)return 0
 this.fraction+=seconds*this.options.speed
 let steps=0
 while(this.fraction+1e-9>=dt){this.tick();this.fraction-=dt;steps++}
 return steps
 }
 private tick(){
 this.time+=dt
 const bins=this.bins
 for(const group of bins.values())group.length=0
 const hash=([x,y]:XY)=>Math.floor(x/35)*10000+Math.floor(y/35)
 for(const car of this.cars){
 const key=hash(car.point)
 if(!bins.has(key))bins.set(key,[])
 bins.get(key)!.push(car)
 }
 const held=this.held
 held.clear()
 for(const c of this.cars){
 const sample=c.route[c.index],edge=sample.edge
 const approach=distance(c.point,edge.to.point)
 const angle=c.yaw,ux=Math.cos(angle),uy=Math.sin(angle)
 let target=Math.min(edge.limit,c.kind==='Bicycle'?4.4:c.kind==='Auto-rickshaw'?8:14)
 if(sample.turn>.2)target=Math.min(target,4)
 if(edge.to.links.size>2&&approach<30){
 target=Math.min(target,3+approach*.12)
 const key=edge.to.key
 const holder=this.locks.get(key)
 if(holder&&holder!==c)target=Math.min(target,followingSpeed(approach-c.length/2,0,8))
 else {this.locks.set(key,c);held.add(key)}
 }
 const key=hash(c.point)
 for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++){
 const group=bins.get(key+x*10000+y)
 if(!group)continue
 for(const other of group){
 if(c===other)continue
 const dx=other.point[0]-c.point[0],dy=other.point[1]-c.point[1]
 const forward=dx*ux+dy*uy,side=Math.abs(dx*uy-dy*ux)
 if(forward<=0||forward>32||side>(other.width+c.width)/2+.25)continue
 const alignment=Math.cos(other.yaw-angle)
 if(alignment<-.5)continue
 if(alignment<.5&&other.id>c.id&&forward>5)continue
 target=Math.min(target,followingSpeed(forward-(other.length+c.length)/2,Math.max(0,alignment*other.speed),this.options.gap))
 }
 }
 const remaining=c.end-c.s
 target=Math.min(target,Math.sqrt(Math.max(0,5*remaining)))
 const last=c.speed
 c.speed=Math.min(c.speed+dt*1.8,Math.max(c.speed-dt*4,target))
 if(target===0&&c.speed<.4)c.speed=0
 c.braking=c.speed<last-.01||c.speed<.2
 c.wait=c.speed<.1?c.wait+dt:0
 c.previousPoint=c.point;c.previousYaw=c.yaw;c.previous=c.s;c.s=Math.min(c.end,c.s+c.speed*dt);c.age+=dt
 if(c!==this.tracked&&(c.s>=c.end-.03||c.wait>18)&&this.spawn(c,Number(c.id.slice(3))-1,false))continue
 while(c.index<c.route.length-2&&c.route[c.index+1].s<c.s)c.index++
 const a=at(c.route,c.s-c.length*.38),b=at(c.route,c.s+c.length*.38)
 const next=Math.atan2(b[1]-a[1],b[0]-a[0]),delta=Math.atan2(Math.sin(next-c.yaw),Math.cos(next-c.yaw))
 c.steer=Math.min(.5,Math.max(-.5,delta*5))
 c.yaw+=delta*.55;c.point=at(c.route,c.s)
  }
  for(const group of bins.values())group.length=0
  for(const car of this.cars){
  const key=hash(car.point)
  if(!bins.has(key))bins.set(key,[])
  bins.get(key)!.push(car)
  }
  for(let i=0;i<this.cars.length;i++){
   const a=this.cars[i],key=Math.floor(a.point[0]/35)*10000+Math.floor(a.point[1]/35)

   for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++){
   const group=bins.get(key+x*10000+y)
   if(!group)continue
   for(const b of group){
   if(b.id<=a.id||Math.abs(a.point[0]-b.point[0])>10||Math.abs(a.point[1]-b.point[1])>10)continue
  if(!overlapping(a,b))continue
  for(const c of [a,b]){
  c.s=c.previous;c.speed=0;c.braking=true;c.wait+=dt
  c.point=c.previousPoint;c.yaw=c.previousYaw
  while(c.index>0&&c.route[c.index].s>c.s)c.index--
  }
  }
  }
  }
  for(const [key,c] of this.locks)if(!held.has(key)&&distance(c.point,c.route[c.index].edge.from.point)>c.length/2+4)this.locks.delete(key)
 }
}
