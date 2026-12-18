import {project,segments,type Street,type XY} from '@/features/buildings/streets'
import type {Building} from '@/features/buildings/patia'

type Node={key:string,point:XY,out:Edge[],links:Set<string>}
export type Edge={from:Node,to:Node,a:XY,b:XY,road:Street,length:number,limit:number,dx:number,dy:number,clearance:number}
export const mix=(a:XY,b:XY,t:number):XY=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
export const distance=(a:XY,b:XY)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const cell=(x:number,y:number)=>Math.floor(x/24)*10000+Math.floor(y/24)
export function obstacles(list:Building[]){
 const buckets=new Map<number,XY[][]>()
 for(const building of list)for(const [outer] of building.parts){
 const ring=outer.map(project),xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1])
 for(let x=Math.min(...xs)-3;x<Math.max(...xs)+27;x+=24)
 for(let y=Math.min(...ys)-3;y<Math.max(...ys)+27;y+=24){
 const id=cell(x,y)
 if(!buckets.has(id))buckets.set(id,[])
 buckets.get(id)!.push(ring)
 }
 }
 return ([x,y]:XY)=>{
 let best=9
 for(const ring of buckets.get(cell(x,y))??[]){
 let inside=false
 for(let i=1;i<ring.length;i++){
 const [a,b]=ring[i-1],[u,v]=ring[i],dx=u-a,dy=v-b
 if((b>y)!==(v>y)&&x<a+dx*(y-b)/dy)inside=!inside
 const t=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)))
 best=Math.min(best,(x-a-t*dx)**2+(y-b-t*dy)**2)
 }
 if(inside)return 0
 }
 return Math.sqrt(best)
 }
}
export function network(roads:Street[],buildings:Building[]){
 const nodes=new Map<string,Node>(),edges:Edge[]=[],clear=obstacles(buildings)
 function node(point:XY,level:number){
 const key=`${point[0]},${point[1]}@${level}`
 if(!nodes.has(key))nodes.set(key,{point,key,out:[],links:new Set()})
 return nodes.get(key)!
 }
 function add(from:Node,to:Node,road:Street,length:number){
 const dx=(to.point[0]-from.point[0])/length,dy=(to.point[1]-from.point[1])/length
 const offset=road.direction&&road.lanes===1?0:road.width/4
 const shift=([x,y]:XY):XY=>[x-dy*offset,y+dx*offset]
 const a=shift(from.point),b=shift(to.point)
 let clearance=road.direction&&road.lanes===1?road.width/2:road.width/4
 const steps=Math.ceil(length)
 for(let i=0;i<=steps;i++)clearance=Math.min(clearance,clear(mix(a,b,i/steps))-.14)
 if(clearance<.43)return
 const kmh=road.limit&&road.limit>0?road.limit:road.kind==='primary'?42:road.major?32:road.kind==='service'?14:21
 const edge={from,to,a,b,dx,dy,length,road,limit:Math.min(60,kmh)/3.6,clearance}
 from.out.push(edge);from.links.add(to.key);to.links.add(from.key);edges.push(edge)
 }
 for(const {road,ax,ay,length,dx,dy} of segments(roads.filter(r=>!r.path&&!['steps','cycleway','bridleway','construction'].includes(r.kind)))){
 if(length<.25)continue
 const a=node([ax,ay],road.level),b=node([ax+dx,ay+dy],road.level)
 if(road.direction!==-1)add(a,b,road,length)
 if(road.direction!==1)add(b,a,road,length)
 }
 const visited=new Set<Node>(),components:Node[][]=[]
 for(const n of nodes.values()){
 if(!n.links.size||visited.has(n))continue
 const component=[n];visited.add(n)
 for(const m of component)for(const key of m.links){
 const next=nodes.get(key)!
 if(!visited.has(next)){visited.add(next);component.push(next)}
 }
 components.push(component)
 }
 const largest=new Set(components.sort((a,b)=>b.length-a.length)[0])
 return {edges:edges.filter(e=>largest.has(e.from)),clear,nodes:largest.size,components:components.length}
}
export type Network=ReturnType<typeof network>
export function successors(edge:Edge,width:number,length:number){
 return edge.to.out.filter(e=>e.to!==edge.from&&e.clearance>width*.5+.03&&
 (length<7||e.road.major)&&e.dx*edge.dx+e.dy*edge.dy>(length>7?.72:length>4.5?-.08:-.44))
}
export type Sample={p:XY,edge:Edge,s:number,turn:number}
export function path(edges:Edge[],clear:Network['clear'],width:number,length:number){
 const samples:Sample[]=[]
 let s=0
 function append(p:XY,edge:Edge,turn=0){
 if(samples.length){
 const d=distance(samples.at(-1)!.p,p)
 if(d<.001)return
 s+=d
 }
 samples.push({p,edge,s,turn})
 }
 append(edges[0].a,edges[0])
 for(let i=0;i<edges.length;i++){
 const e=edges[i],next=edges[i+1]
 if(!next){append(e.b,e);break}
 const dot=e.dx*next.dx+e.dy*next.dy,turn=Math.acos(Math.min(1,Math.max(-1,dot)))
 const trim=Math.min(5,e.length*.44,next.length*.44)
 const a=mix(e.b,e.a,trim/e.length),b=mix(next.a,next.b,trim/next.length)
 const mid=mix(e.b,next.a,.5)
 append(a,e,turn)
 for(let j=1;j<=8;j++){
 const t=j/8
 const p=mix(mix(a,mid,t),mix(mid,b,t),t)
 if(clear(p)<width/2+.1+turn*length*.07)return samples
 append(p,j<5?e:next,turn)
 }
 }
 return samples
}
