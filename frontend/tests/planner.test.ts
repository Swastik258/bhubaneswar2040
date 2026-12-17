import {describe,it,expect} from 'vitest'
import {createPlanner} from '@/stores/usePlanner'
import {localRepository} from '@/services/repository'
import {home,view,defaults} from '@/types/model'
import {search,coordinates,landmarks} from '@/features/city-explorer/search'
import {measure} from '@/utils/measure'
function setup(){
let raw:string|null=null
const repo=localRepository({getItem:()=>raw,setItem:(_,v)=>{raw=v}})
const store=createPlanner(repo)
return {store,read:()=>createPlanner(repo).getState(),get:()=>store.getState().projects[0]}
}
describe('project repository',()=>{
it('creates, persists, renames and deletes without reseeding',()=>{
const {store,read}=setup()
const id=store.getState().add({name:'Transit',description:'Plan',year:2035})
expect(read().projects[0].name).toBe('Transit')
store.getState().edit(id,{name:'City'})
expect(read().projects[0].name).toBe('City')
store.getState().remove(id);store.getState().remove('demo')
expect(read().projects).toHaveLength(0)
})
it('duplicates saved views under an independent ID',()=>{
const {store,get,read}=setup()
store.getState().edit('demo',{camera:home})
const id=store.getState().add({name:'Copy',description:'',year:2030},get())
expect(id).not.toBe('demo')
store.getState().edit(id,{year:2045})
expect(read().projects.map(p=>p.year)).toEqual([2045,2040])
expect(get().camera).toEqual(home)
})
it('restores preferences and collapsed sidebar',()=>{
const {store,read}=setup()
const changed={quality:'Low',theme:'System',left:false,right:false} as const
store.getState().configure(changed)
expect(read().settings).toMatchObject(changed)
})
it('round trips the full camera pose and timeline',()=>{
const {store,read}=setup()
const camera={...home,mode:'2D' as const,heading:1,pitch:-.75,roll:.01}
store.getState().edit('demo',{camera,year:2048})
expect(read().projects[0]).toMatchObject({camera,year:2048})
expect(view.safeParse({...camera,height:-100}).success).toBe(false)
})
it('saves, renames and removes bookmarks',()=>{
const {store,read}=setup()
const b={...home,name:'Centre',id:'a',created:new Date().toISOString()}
store.getState().edit('demo',{bookmarks:[b]})
expect(read().projects[0].bookmarks).toEqual([b])
store.getState().edit('demo',{bookmarks:[{...b,name:'Other'}]})
expect(read().projects[0].bookmarks[0].name).toBe('Other')
store.getState().edit('demo',{bookmarks:[]})
expect(read().projects[0].bookmarks).toHaveLength(0)
})
it('keeps layer visibility and alpha per project',()=>{
const {store,read}=setup()
const layers=defaults();layers.grid={visible:true,opacity:.33}
store.getState().edit('demo',{layers})
expect(read().projects[0].layers.grid).toEqual(layers.grid)
expect(defaults().grid.visible).toBe(false)
})
it('protects incompatible storage',()=>{
let raw='{"version":2}'
const store=createPlanner(localRepository({getItem:()=>raw,setItem:(_,value)=>{raw=value}}))
store.getState().remove('demo')
expect(raw).toBe('{"version":2}')
expect(store.getState().error).toBeTruthy()
})
})
it('searches landmarks and checks point sources',()=>{
expect(search('LINGARAJ')[0].name).toBe('Lingaraj Temple')
expect(landmarks).toHaveLength(20)
for(const l of landmarks){expect(l.source).toMatch(/^https:\/\/www.openstreetmap.org\/(node|way)\//);expect(coordinates(l.lat+' '+l.lon)).toBeTruthy()}
})
it('validates latitude and longitude including zero',()=>{
expect(coordinates('0, -180')).toMatchObject({lat:0,lon:-180})
for(const s of [' ', '91,0','0,181','1,,2','-91 13','Infinity, 0','1 2 3'])expect(coordinates(s)).toBeNull()
})
it('measures WGS84 metres and square metres',()=>{
const a={lat:0,lon:0},b={lat:0,lon:1},c={lat:1,lon:1}
const result=measure([a,b,c])
expect(result.segments[0]).toBeCloseTo(111319.49,1)
expect(result.total).toBeCloseTo(221893.88,1)
expect(measure([a,b,c,{lat:1,lon:0}]).area).toBeCloseTo(12308778361.47,0)
expect(measure([a,b]).area).toBe(0)
})
