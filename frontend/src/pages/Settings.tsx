import {Link,useLocation} from 'react-router-dom'
import {ArrowLeft,RotateCcw} from 'lucide-react'
import {Header} from '@/components/layout/Common'
import {Button} from '@/components/ui/button'
import {usePlanner} from '@/stores/usePlanner'
import {initial,home,type Settings as Pref} from '@/types/model'
export default function Settings(){
const {settings:s,configure}=usePlanner()
const back=useLocation().state?.from||'/'
return <><Header/><main className="settings mx-auto"><Link to={back} className="flex items-center gap-2"><ArrowLeft size={16}/>Back to {back==='/'?'projects':'workspace'}</Link>
<h1 className="my-6">Settings</h1>
<section>{([['theme','Theme',['Dark','Light','System']],['quality','Graphics quality',['Low','Medium','High','Automatic','Native','Performance']],['units','Measurement units',['km','m']],['mode','Default map mode',['2D','3D']]] as const).map(([key,label,options])=><label key={key}>{label}<select value={key==='mode'?s.home.mode:s[key]} onChange={e=>configure(key==='mode'?{home:{...s.home,mode:e.target.value as Pref['home']['mode']}}:{[key]:e.target.value})}>{options.map(o=><option key={o} value={o}>{o==='Medium'?'Balanced':o}</option>)}</select></label>)}
<p className="qualityTip">{{
Low:'85% resolution with fewer trees and no shadows.',
Medium:'Balanced uses native resolution and 2× antialiasing where supported. Recommended for integrated graphics.',
High:'Native resolution, denser landscaping and up to 4× antialiasing.',
Automatic:'Reduces distant detail first, then resolution to 85% if needed. Restores native resolution as performance improves.',
Native:'Native resolution with detailed landscaping and up to 2× antialiasing.',
Performance:'65% resolution for slower devices. Fine details will look softer.'
}[s.quality]} Large displays are capped at 8.3 million pixels.</p>
{([['left','Show explorer sidebar'],['right','Show information panel'],['perf','Developer performance overlay']] as const).map(([key,label])=><label key={key}>{label}<input type="checkbox" checked={s[key]} onChange={()=>configure({[key]:!s[key]})}/></label>)}</section>
<h2 className="mt-7 mb-2">Default camera</h2><p>Applies to new projects. Saved views take precedence.</p>
<form key={JSON.stringify(s.home)} onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget);configure({home:{...home,mode:s.home.mode,lat:Number(d.get('lat')),lon:Number(d.get('lon')),height:Number(d.get('height'))}});e.currentTarget.querySelector('output')!.textContent='Saved'}}><section className="mt-4">
{([['lat','Latitude',-90,90],['lon','Longitude',-180,180],['height','Altitude (m)',50,30000000]] as const).map(([key,label,min,max])=><label key={key}>{label}<input type="number" name={key} step="any" min={min} max={max} required defaultValue={s.home[key]}/></label>)}</section>
<div className="flex items-center gap-3 mt-5"><Button type="button" variant="outline" onClick={e=>{e.currentTarget.form?.reset();configure(initial)}}><RotateCcw size={15}/>Reset preferences</Button><output className="ml-auto"/><Button>Save camera</Button></div></form></main></>}
