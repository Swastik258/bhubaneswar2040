import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, MapPin, Layers, Ruler, Route } from 'lucide-react'
import { Button } from '@/components/ui/button'

const views = [
  { label: 'Patia in 3D', image: 'patia', alt: 'An oblique view of the mapped Patia buildings and streets in City Explorer' },
  { label: 'Street view', image: 'street', alt: 'Street perspective with illustrative trees and building finishes' },
  { label: 'Traffic', image: 'traffic', alt: 'Simulated vehicles on the Patia road network' },
]

export function Introduction({ launch }: { launch: () => void }) {
  const [view, setView] = useState(0)
  const current = views[view]
  return (
    <section className="intro" aria-labelledby="product">
      <div>
        <span className="badge"><MapPin size={15}/> Odisha, India <span>Early access</span></span>
        <h1 id="product">Bhubaneswar <b>2040</b></h1>
        <p>Explore Bhubaneswar on a street map, then step into a 3D model of part of Patia. Save views and take measurements for your own urban planning projects.</p>
        <Button onClick={launch}>Launch City Explorer <ArrowRight size={17}/></Button>
        <Link to="/data-sources" className="accent">Data sources &amp; limitations</Link>
      </div>
      <figure>
        <img width="1366" height="768" src={'/preview/' + current.image + '.jpg'} alt={current.alt}/>
        <figcaption aria-label="City Explorer screenshots">
          {views.map(({label}, i) => <button key={label} aria-pressed={i === view} onClick={() => setView(i)}>{label}</button>)}
        </figcaption>
      </figure>
    </section>
  )
}

export function ReleaseNotes() {
  return (
    <section className="releaseNotes">
      <h2>What you can explore</h2>
      <div>
        <section><Layers/><h3>City map and Patia model</h3><p>Search 20 landmarks or enter coordinates. Inspect 623 mapped buildings in Patia. Heights are estimates and facades are illustrative.</p></section>
        <section><Route/><h3>Street perspectives</h3><p>Switch lighting, enable simulated traffic and follow a vehicle along mapped roads. Traffic is illustrative. The year slider only labels your project.</p></section>
        <section><Ruler/><h3>Local planning projects</h3><p>Measure distances and areas, bookmark locations and export a map image. Projects stay in this browser. Clearing site data removes them.</p></section>
      </div>
      <p>Use a current WebGL 2 browser with hardware acceleration and an internet connection for map tiles. Start with Balanced on a laptop with Intel Iris Xe or similar graphics.</p>
    </section>
  )
}
