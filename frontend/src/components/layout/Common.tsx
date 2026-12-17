import {useRef,useEffect,type ReactNode,type ComponentProps} from 'react'
import {Link,useLocation} from 'react-router-dom'
import {Moon,Sun,Settings,X,type LucideIcon,UserRound} from 'lucide-react'
import {usePlanner} from '@/stores/usePlanner'
import {Button} from '../ui/button'
export function Icon({label,icon:I,...props}:{label:string,icon:LucideIcon}&ComponentProps<'button'>){
return <Button variant="ghost" size="icon" aria-label={label} title={label} {...props}><I size={17}/></Button>}
export function Brand(){return <Link className="brand flex items-center gap-2" to="/" aria-label="Bhubaneswar 2040 dashboard"><img src="/logo.svg" width={33} alt=""/><span>Bhubaneswar <b>2040</b></span></Link>}
export function Tools({children}:{children?:ReactNode}){
const configure=usePlanner(s=>s.configure),location=useLocation()
const theme=usePlanner(s=>s.settings.theme)
const light=theme==='Light'||(theme==='System'&&matchMedia('(prefers-color-scheme: light)').matches)
return <div className="flex items-center gap-1"><Icon icon={light?Moon:Sun} label="Toggle theme" onClick={()=>configure({theme:document.documentElement.dataset.theme==='Light'?'Dark':'Light'})}/>{children}
<Link to="/settings" state={{from:location.pathname}} title="Settings" aria-label="Settings" className="ghost size-9 rounded-lg grid place-items-center"><Settings size={18}/></Link>
<span className="profile" title="Local profile · This browser"><UserRound size={17}/></span></div>}
export function Header(){return <header className="outer"><div className="wrap flex justify-between items-center"><Brand/><Tools/></div></header>}
export function Modal({title,close,children}:{title:string,close:()=>void,children:ReactNode}){
const ref=useRef<HTMLDialogElement>(null)
useEffect(()=>{const el=ref.current!;el.showModal();el.querySelector('input')?.focus();return()=>el.close()},[])
return <dialog ref={ref} onCancel={close} aria-label={title}><div className="flex items-center justify-between mb-5"><h2>{title}</h2><Icon label="Close" icon={X} onClick={close}/></div>{children}</dialog>}
export function Actions({close,label,danger=false}:{close:()=>void,label:string,danger?:boolean}){return <div className="flex justify-end gap-2 mt-6"><Button type="button" variant="outline" onClick={close}>Cancel</Button><Button variant={danger?'destructive':'default'}>{label}</Button></div>}
export function date(iso:string){return new Date(iso).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}
