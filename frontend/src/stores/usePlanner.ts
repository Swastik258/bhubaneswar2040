import {trafficDefaults} from '@/types/traffic'
import {create} from 'zustand'
import {localRepository,type Repository} from '@/services/repository'
import {visualDefaults,defaults,initial,type Data,type Details,type Project,type Settings} from '@/types/model'
const now=()=>new Date().toISOString()
export const demo:Details={name:"Bhubaneswar 2040",year:2040,description:"Explore Bhubaneswar, Odisha, India."}
function make(details:Details,id:string):Project{return {...details,id,created:now(),saved:now(),camera:null,traffic:trafficDefaults(),visual:visualDefaults(),layers:defaults(),bookmarks:[],recent:[]}}
interface Store extends Data{
error:string
add:(details:Details,source?:Project,isDemo?:boolean)=>string
remove:(id:string)=>void
edit:(id:string,changes:Partial<Project>)=>void
configure:(changes:Partial<Settings>)=>void
}
export function createPlanner(repo:Repository){
const fresh:Data={version:1,projects:[make(demo,'demo')],settings:initial}
let data=fresh,error='',locked=false
try{const existing=repo.load();if(existing)data=existing;else repo.save(fresh)}catch{error='Storage unavailable or incompatible. Changes are in memory only.';locked=true}
return create<Store>((set,get)=>{
function commit(changes:Partial<Data>){
const {projects,settings}=get()
const next={version:1 as const,projects,settings,...changes}
if(!locked)try{repo.save(next);error=''}catch{error='Could not save to this browser. Check local storage space.'}
set({...next,error})
}
return {...data,error,add(details,source,isDemo=false){
const id=isDemo?'demo':crypto.randomUUID()
const item=make(details,id)
commit({projects:[source?{...source,...details,id,created:item.created,saved:item.saved}:item,...get().projects]});return id
},remove(id){commit({projects:get().projects.filter(p=>p.id!==id)})},
edit(id,changes){commit({projects:get().projects.map(p=>p.id===id?{...p,...changes,saved:now()}:p)})},
configure(changes){commit({settings:{...get().settings,...changes}})}}
})
}
export const usePlanner=createPlanner(localRepository({getItem:k=>typeof window==='undefined'?null:window.localStorage.getItem(k),setItem:(k,v)=>{if(typeof window!=='undefined')window.localStorage.setItem(k,v)}}))
