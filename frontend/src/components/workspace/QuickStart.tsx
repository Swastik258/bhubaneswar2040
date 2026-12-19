import { usePlanner } from '@/stores/usePlanner'
import { Link } from 'react-router-dom'

export function QuickStart(){
  const seen = usePlanner(s=>s.settings.guideSeen)
  const configure = usePlanner(s=>s.configure)
  return <section className="quickStart">
    <details open={!seen} onToggle={event=>{
      if(!event.currentTarget.open&&!seen)configure({guideSeen:true})
    }}>
      <summary>Getting started</summary>
      <ol>
        <li>Drag to pan and scroll to zoom. In 3D, hold Ctrl while dragging to tilt or rotate.</li>
        <li>Choose Explore Patia in 3D. Click a building to see its map record and estimated height.</li>
        <li>Open Live City and check Enable traffic to see simulated vehicles.</li>
      </ol>
      <div className="flex items-center justify-between">
        <Link to="/data-sources">Data sources</Link>
        <button className="accent" onClick={()=>configure({guideSeen:true})}>Got it</button>
      </div>
    </details>
  </section>
}
