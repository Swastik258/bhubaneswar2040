# Bhubaneswar 2040 · Patia
Standalone preview and TypeScript adapter for the Phase 1 Cesium viewer.
Use Node 24 and npm. Extract separately, then run npm ci, npm test,
npm run build and npm run preview. Open the printed URL. No token or
external tiles needed. The install script copies Cesium static assets.

## Integrating in the existing Vite frontend
Copy patia.ts, height.ts and patia.json together into src/engines/cesium/patia/.
Use the host's existing Cesium viewer and asset configuration. Do not copy
the demo entry point or replace the host dependencies. Example React effect
with viewer, enabled and a stable setBuilding state setter in scope:

```tsx
import { addPatia } from './engines/cesium/patia/patia'
import type { Info } from './engines/cesium/patia/patia'
// const [building, setBuilding] = useState<Info | null>(null)
useEffect(() => {
  if (!viewer || viewer.isDestroyed() || !enabled) return
  const controller = new AbortController()
  addPatia(viewer, setBuilding, controller.signal)
    .then(layer => { if (!controller.signal.aborted) layer.focus() })
    .catch(error => { if (!controller.signal.aborted) console.error(error) })
  return () => controller.abort()
}, [viewer, enabled])
```

Render building.name, kind, id, metres and source as text in the inspector.
For each layer set layer.layers.Buildings.show (or Roads, Landscape) and
call viewer.scene.requestRender(). Disable selection during measurement
using the host's active-tool check in the click handler. Remove focus() if
restoring a saved camera. Recheck selection, credits, performance and cleanup
on the host before merging. No host project was included in this package.

## Geography and limitations
patia.json is a derived database © OpenStreetMap contributors, ODbL 1.0.
https://www.openstreetmap.org/copyright
https://opendatacommons.org/licenses/odbl/1-0/
Source https://api.openstreetmap.org/api/0.6/map.json?bbox=85.817,20.347,85.836,20.365
Converted using osmtogeojson, filtered to mapped building polygons, roads,
water, grass and parks. Boundary-crossing ways can extend beyond the box.
No vertex-only level tags were assigned to polygons. All included building
heights are illustrative type defaults (9 m when unspecified). See height.ts.
Road widths are symbolic. Ellipsoid surface only. This bounded extract
does not model all of Patia or predict development in 2040.
