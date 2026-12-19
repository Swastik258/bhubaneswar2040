import {StrictMode,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {BrowserRouter,Routes,Route,Navigate} from 'react-router-dom'
import '@fontsource-variable/inter'
import '@/styles/app.css'
import DataSources from './pages/DataSources'
import Dashboard from './pages/Dashboard'
import Workspace from './pages/Workspace'
import Settings from './pages/Settings'
import {usePlanner} from './stores/usePlanner'
function App(){
const theme=usePlanner(s=>s.settings.theme),error=usePlanner(s=>s.error)
useEffect(()=>{const media=matchMedia('(prefers-color-scheme: light)')
function apply(){document.documentElement.dataset.theme=theme==='System'?(media.matches?'Light':'Dark'):theme}
apply();media.addEventListener('change',apply);return()=>media.removeEventListener('change',apply)},[theme])
return <BrowserRouter>{error&&<div role="alert" className="warning">{error}</div>}<Routes>
<Route path="/data-sources" element={<DataSources/>}/><Route path="/" element={<Dashboard/>}/><Route path="/workspace/:projectId" element={<Workspace/>}/><Route path="/settings" element={<Settings/>}/><Route path="*" element={<Navigate to="/"/>}/></Routes></BrowserRouter>}
createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>)
