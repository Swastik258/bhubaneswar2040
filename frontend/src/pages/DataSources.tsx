import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Header } from '@/components/layout/Common'

export default function DataSources() {
  return <>
    <Header/>
    <main className="sources wrap">
      <Link className="inline-flex gap-2 items-center" to="/"><ArrowLeft size={16}/> Back to projects</Link>
      <h1>Data sources &amp; limitations</h1>
      <h2>What is mapped</h2>
      <p>Street imagery, the project map preview, landmarks, footprints and road lines use <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>. The download files and derived Patia database are available under the <a href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License 1.0</a>.</p>
      <p>3D coverage is limited to a <a href="https://www.openstreetmap.org/#map=15/20.356/85.826">partial Patia extract</a> with 623 buildings and 707 highway lines. Seven building records include names. Names may be outdated. Landmark reference points can be approximate.</p>
      <div className="flex flex-wrap gap-4">
        <a download href="/data/patia.json">Building footprints</a>
        <a download href="/data/streets.json">Street lines</a>
        <a download href="/data/landmarks.json">Landmarks</a>
        <a href="/tiles/patia/tileset.json">3D Tiles manifest</a>
      </div>
      <h2>What is estimated</h2>
      <p>No footprint in this extract includes height or floor count. One apartment building uses a 15 m category estimate and the other 622 use a 9 m fallback. Optional variation changes the illustration only.</p>
      <p>Road widths, lane placement, medians and footpaths are inferred. Traffic assumes left-hand travel, two-way roads and one-way travel on inferred paired carriageways where tags are missing. Speeds, vehicle demand and movements are simulated. There is no live traffic feed.</p>
      <h2>What the model leaves out</h2>
      <p>Facades, entrances, roof finishes, trees, lighting and vehicles are illustrative. The model has no terrain elevations. WGS84 measurements are estimates for exploration. Changing the planning year does not predict construction or traffic.</p>
      <p>The 3D viewer uses <a href="/licenses/cesium/LICENSE.md">CesiumJS</a> and its <a href="/licenses/cesium/ThirdParty.json">third-party resources</a>. The interface uses <a href="/licenses/inter/LICENSE.txt">Inter</a>.</p>
    </main>
  </>
}
