import {Actions,Modal} from '@/components/layout/Common'
import type {Details,Project} from '@/types/model'
import {useState} from 'react'
export function ProjectDialog({item,save,close}:{item?:Project,save:(d:Details)=>void,close:()=>void}){
const [name,setName]=useState(item?.name??'')
return <Modal title={item?'Project settings':'Create project'} close={close}><form onSubmit={event=>{
event.preventDefault()
const data=new FormData(event.currentTarget)
if(name.trim())save({name:name.trim(),description:String(data.get('description')),year:Number(data.get('year'))})
}} className="grid gap-4">
<label>Project name<input required maxLength={100} pattern={String.raw`.*\S.*`} value={name} onChange={e=>setName(e.target.value)} placeholder="Enter project name"/></label>
<label>Description<textarea name="description" rows={3} maxLength={1000} defaultValue={item?.description} placeholder="Optional project notes"/></label>
<div className="grid grid-cols-2 gap-3"><label>City<input readOnly value="Bhubaneswar"/></label><label>Country<input readOnly value="India"/></label><label>State<input readOnly value="Odisha"/></label>
<label>Target year<input type="number" name="year" required min={2026} max={2050} defaultValue={item?.year??2040}/></label></div>
<small>Phase 1 supports Bhubaneswar, Odisha, India.</small>
<Actions close={close} label={item?'Save changes':'Create project'}/></form></Modal>}
