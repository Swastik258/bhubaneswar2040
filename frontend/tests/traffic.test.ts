import {expect,it} from 'vitest'
import {network,successors,distance} from '@/features/traffic/network'
import {TrafficFlow,followingSpeed,interpolate} from '@/features/traffic/simulation'
import {streets,framing,degrees,project} from '@/features/buildings/streets'
import {trafficDefaults,densities,kinds,type Traffic} from '@/types/traffic'
import {parseBuildings} from '@/features/buildings/patia'
import ways from '@/data/streets.json'
import features from '@/data/patia.json'
const roads=streets(ways.features),buildings=parseBuildings(features)
const graph=network(roads,buildings),focus=framing(buildings,roads).street
function create(density:Traffic['density']='Normal'){return new TrafficFlow(graph,{...trafficDefaults(),enabled:true,density},focus)}
it('connects mapped junctions and excludes nonmotor ways',()=>{
 console.info('Graph coverage',new Set(graph.edges.map(e=>e.road.id)).size,graph.nodes,graph.edges.length,graph.components)
 expect(graph.edges.length).toBeGreaterThan(1000)
 expect(graph.edges.every(e=>!e.road.path)).toBe(true)
 expect(graph.edges.some(e=>successors(e,1.6,4).length>1)).toBe(true)
})
it('uses left lanes with one-way direction and mapped speed',()=>{
 const lines=streets([{id:'a',geometry:{type:'LineString',coordinates:[degrees([0,0]),degrees([100,0])]},properties:{highway:'residential',oneway:'-1',maxspeed:'18',lanes:'2'}}])
 const g=network(lines,[])
 expect(g.edges).toHaveLength(1)
 expect(g.edges[0].a[1]).toBeLessThan(0)
 expect(g.edges[0].limit).toBe(5)
 expect(project(degrees(g.edges[0].a))[0]).toBeCloseTo(100)
})
it('does not snap nearby endpoints or connect roads on different levels',()=>{
 const roads=streets([
  {id:'ground',geometry:{type:'LineString',coordinates:[degrees([-100,0]),degrees([0,0]),degrees([100,0])]},properties:{highway:'residential'}},
  {id:'bridge',geometry:{type:'LineString',coordinates:[degrees([0,-100]),degrees([0,0]),degrees([0,100])]},properties:{highway:'residential',bridge:'yes'}},
  {id:'nearby',geometry:{type:'LineString',coordinates:[degrees([0.00003,0]),degrees([0.00003,100])]},properties:{highway:'residential'}},
 ])
 expect(network(roads,[]).components).toBe(3)
})
it('treats explicit no-oneway tags as two-way roads',()=>{
 const roads=streets([{id:'a',geometry:{type:'LineString',coordinates:[degrees([0,0]),degrees([100,0])]},properties:{highway:'residential',oneway:'NO'}}])
 expect(network(roads,[]).edges).toHaveLength(2)
})
it('fills bounded scenarios from clear, separated spawn points',()=>{
 for(const density of Object.keys(densities) as Traffic['density'][]){
 const f=create(density)
 expect(f.cars.length).toBe(densities[density])
 for(const [i,c] of f.cars.entries()){
 expect(graph.clear(c.point)).toBeGreaterThan(c.width/2)
 expect(c.route.at(-1)!.edge.to.links.size).toBeLessThanOrEqual(2)
 for(const other of f.cars.slice(0,i))expect(distance(other.point,c.point)).toBeGreaterThan((other.length+c.length)/2)
 }
 }
})
it('keeps the selected traffic density when categories are hidden',()=>{
 const f=new TrafficFlow(graph,{...trafficDefaults(),enabled:true,density:'Normal',hidden:[...kinds]},focus)
 expect(f.cars).toHaveLength(densities.Normal)
 expect(new Set(f.cars.map(c=>c.kind))).toEqual(new Set(kinds))
})
it('steps independently of display frame rate and supports pause, resume and reset',()=>{
 const a=create('Quiet'),b=create('Quiet')
 const start=a.cars.map(c=>c.point)
 for(let i=0;i<100;i++)a.advance(.02)
 for(let i=0;i<240;i++)b.advance(1/120)
 expect(a.cars.map(c=>c.point)).toEqual(b.cars.map(c=>c.point))
 expect(a.cars.map(c=>c.point)).not.toEqual(start)
 a.paused=true;a.advance(.5);expect(a.time).toBeCloseTo(2)
 a.paused=false;a.options.speed=2;a.advance(.5);expect(a.time).toBeCloseTo(3)
 a.reset();expect(a.cars.map(c=>c.point)).toEqual(start)
})
it('interpolates on a fixed step and never relocates a tracked vehicle at route end',()=>{
 const f=create('Quiet'), car=f.cars[0]
 f.tracked=car
 const path=car.route
 f.advance(.05)
 const point:[number,number]=[0,0]
 interpolate(car,f.fraction,point)
 expect(point[0]).toBeCloseTo((car.previousPoint[0]+car.point[0])/2,6)
 expect(point[1]).toBeCloseTo((car.previousPoint[1]+car.point[1])/2,6)
 car.end=car.s
 for(let i=0;i<200;i++)f.advance(.1)
 expect(car.route).toBe(path)
 expect(car.s).toBeCloseTo(car.end)
})
it('limits speed behind slower traffic and brakes to a stop',()=>{
 expect(followingSpeed(1,0,2)).toBe(0)
 expect(followingSpeed(8,0,2)).toBeLessThan(followingSpeed(8,5,2))
})
it('keeps moving vehicles outside footprints through turns',()=>{
 const f=create()
 let clearance=Infinity,nearest=Infinity,turns=0,collisions=0
 const overlaps=(a:typeof f.cars[number],b:typeof f.cars[number])=>{
  const dx=b.point[0]-a.point[0],dy=b.point[1]-a.point[1]
  const axes=[a.yaw,a.yaw+Math.PI/2,b.yaw,b.yaw+Math.PI/2]
  return axes.every(angle=>{
   const x=Math.cos(angle),y=Math.sin(angle)
   const projected=Math.abs(dx*x+dy*y)
   const radius=(c:typeof a)=>Math.abs(Math.cos(c.yaw)*x+Math.sin(c.yaw)*y)*c.length/2+
    Math.abs(-Math.sin(c.yaw)*x+Math.cos(c.yaw)*y)*c.width/2
   return projected<radius(a)+radius(b)-.05
  })
 }
 for(let i=0;i<450;i++){
 f.advance(.1)
 for(const [j,c] of f.cars.entries()){
 clearance=Math.min(clearance,graph.clear(c.point)-c.width/2)
 if(Math.abs(c.steer)>.08)turns++
 for(const d of f.cars.slice(j+1)){
  nearest=Math.min(nearest,distance(d.point,c.point))
  if(overlaps(c,d))collisions++
 }
 }
 }
 console.info('clearance, nearest pair, turns, collision samples',clearance,nearest,turns,collisions)
 expect(clearance).toBeGreaterThan(0)
 expect(turns).toBeGreaterThan(0)
 expect(collisions).toBe(0)
})
