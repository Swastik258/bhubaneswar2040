# Architecture

## Client

The Vite root is frontend/. BrowserRouter renders Dashboard, Settings or a project-keyed Workspace. The dashboard stays independent of Cesium's runtime. The checked-in shadcn-style Button uses the Radix Slot and class-variance-authority pattern, with aliases in components.json. Layout primitives use native buttons, forms, dialogs and range inputs. The stylesheet defines light and dark tokens, and the system theme follows a media query.

- src/pages composes the routes. src/components contains shared layout, UI components, dashboard artwork, map controls and workspace panels.
- src/features contains project editing, local search and map layers. src/data/landmarks.json contains decimal latitude and longitude, categories, descriptions and OpenStreetMap object URLs.
- src/types/model.ts defines validated models. src/stores/usePlanner.ts manages changes and src/services/repository.ts encapsulates local storage.
- src/hooks/useMap.ts owns the viewer lifecycle. src/engines/cesium handles the scene, input, imagery, drawing and PNG export. src/utils/measure.ts computes ellipsoidal distances and polygon areas via GeographicLib.

## Storage

One version 1 document at `bhubaneswar.planner` contains projects and preferences. Zod validates both reads and writes. The demo seeds only an empty repository. A missing or incompatible storage service leaves a visible warning and an in-memory session. A failed write is reported. Projects include a year, dates, recent locations, layers, camera pose and bookmarks. Each bookmark uses degrees for position, metres for height, radians for orientation and an ISO creation time. In 2D Cesium uses projected view width for height. Data is browser-local and simultaneous tabs do not merge changes. Pointer, drawing, open drawers and frame samples are transient.

For future backend work, introduce async hydration and error handling at the repository boundary, then map project IDs to FastAPI resources backed by PostgreSQL. Store spatial points in PostGIS using SRID 4326, longitude first. Add revisions for conflict detection before shared editing. Simulation results would be separate scenario records, leaving geographic observations intact.

## Cesium

Vite defines CESIUM_BASE_URL and copies Assets, Workers, Widgets and ThirdParty from the same Cesium install into /cesium/. The widgets override keeps both packages on one engine. Check npm ls @cesium/engine after upgrades. The dynamic import starts on entering the editor. A disposed flag prevents initialization after a StrictMode probe or early navigation. The hook removes pagehide listeners and captures the final camera before destroying the viewer. ResizeObserver handles sidebar changes. Camera and pointer events are sampled, with the final pose saved at movement end.

The viewer starts without a default base layer, geocoder, sky, expensive lighting effects or ion terrain. The provider factory creates a URL-template layer and observes decoded image promises and provider errors. A retry replaces only the street layer. VITE_TILE_URL may specify a compatible XYZ endpoint with {z}, {x} and {y}. Any provider change also requires reviewing map and exported image credits and cross-origin image permissions. Elevation would replace EllipsoidTerrainProvider independently of imagery or a future building geometry source.

The geographic grid uses Cesium's geographic tiling scheme. One point primitive collection holds local, saved, selected and drawing vertices. Transient entities show geodesic lines and polygon fills. The viewer renders on demand with an infinite simulation-time threshold. Rendering scale is applied relative to the browser device-pixel ratio: Performance/Low use 0.65, Medium and initial Automatic use 0.90, and High/Native use 1.00. Native is the explicit unscaled option; unlike the previous implementation, it is not capped by a second device-pixel-ratio clamp. The viewer requests 2x MSAA with FXAA disabled to avoid softening facade details or paying for supersampling. The optional overlay reports rendering scale and samples rendered frames during movement. It displays the last sample while idle.

## Scalable geographic rendering

The offline pipeline is `frontend/scripts/generate_patita_tiles.py`. It reads
the checked-in Patia GeoJSON snapshots, validates polygon rings and
coordinates, deduplicates stable OSM feature IDs and writes
`frontend/public/tiles/patia/`. The output is grouped into approximately
500 metre longitude/latitude grids and packaged as hierarchical Cesium
`1.1` 3D Tiles with region bounding volumes and B3DM building content.
Geographic vertices and tile origins use ellipsoidal WGS84 ECEF coordinates;
tile-local East/North/Up is encoded in GLTF's Y-up frame and corrected by
Cesium's default B3DM model transform.

The pipeline metadata and root tileset are source-linked: `ODbL 1.0`,
`© OpenStreetMap contributors`, stable building IDs and estimated-versus-mapped
height provenance. A future regional import should add a bounded
GeoJSON/GeoPackage conversion stage and additional root children rather than
changing the viewer or introducing a second renderer.

`src/engines/cesium/streaming.ts` owns one Cesium 3D Tiles primitive. It uses
camera-dependent SSE refinement, dynamic SSE, cache budgets, moving-camera
request culling and bounded tile-cache overflow. After the first building
tile is loaded, streamed buildings become primary and the static Patia
primitive is hidden;
tileset failure restores the static primitive. Both paths preserve OSM IDs,
metadata, selection and opacity. Streamed rendering, feature selection,
measurement coexistence and the static fallback are exercised in Chromium.
2D mode and Map View do not activate the streaming primitive. Teardown
removes the tileset from Cesium's primitive collection once, destroys the
static and vehicle primitives, disconnects observers and listeners, cancels
animation work, destroys the viewer and releases its WebGL context.

Each B3DM GLB now includes tiled facade UVs, per-building color variation,
separate roof material, corrected wall normals and an embedded, mipmapped
window/frame/entrance atlas. Ground and upper floors use distinct texture
regions. This restores architectural detail in the streamed renderer without
changing OSM footprints, IDs, WGS84 positions or heights. The detailed static
facade shader remains the fallback. Streamed content is still simple extruded
footprints rather than photogrammetry; texture detail fades naturally through
GPU mipmaps. Pavement texture, road markings, shared tree sprites and vehicle
materials remain in the existing Cesium layers.

The streamed tileset is configured to cast, but not receive, shadows. Cesium's
default receive behavior produced self-shadow artifacts across the flat roof
faces; cast-only mode preserves shadows on surrounding surfaces while
keeping roof materials clean. The static fallback already uses cast-only
shadows.

Automatic quality begins at 0.90 and never scales below 0.85. Six consecutive
rendered intervals above 28 ms disable shadows (already off in Automatic),
reduce the decorative-tree visibility range and vehicle render/update work,
relax tileset SSE slightly, then move resolution to 0.85. It returns to 0.90
only after 120 consecutive intervals below 18 ms and a 30-second cooldown.
Nearby building facades are not removed by this adaptation. Performance is an
explicit 0.65 resolution preset; Medium is the Balanced 0.90 preset; Native
and High are 1.00. Tileset cache budgets range from 96 MB for Performance/Low
to 384 MB for High/Native.
When developer diagnostics are enabled, the overlay reports rendered frame
rate and interval, drawing-buffer size, active tile/feature/triangle counts,
the configured cache budget and average fixed-step traffic update duration.
The cache budget is an estimate/configuration limit, not measured GPU memory.

### Production quality validation

The production run used Chrome 159 on Intel Iris Xe through ANGLE/D3D11 at
DPR 1. Medium rendered at 0.90 with 2x MSAA. At 1920×1080, the canvas CSS
viewport was 1420×923; Native used a matching drawing buffer, while
Performance rendered at 923×599 (0.65). The streamed renderer was active and
loaded 7 tiles / 496 features at that view. At 1366×768 it loaded 8 tiles /
498 features.

| Viewport | Vehicles | Average diagnostic FPS |
| --- | ---: | ---: |
| 1366×768 | 0 / 20 / 50 / 100 | 36.9 / 52.6 / 50.9 / 45.9 |
| 1920×1080 | 0 / 20 / 50 / 100 | 33.0 / 36.1 / 12.9 / 13.7 |

These are averages of 80 coarse overlay samples during camera movement in one
sequential run, not raw per-frame or monitor-present rates. Sample interval
p50/p95 were 83.7/130.8 ms at 1920×1080 with 50 vehicles, and 76.9/133.2 ms
with 100. The run therefore did not meet the 30-FPS target at the two higher
traffic densities. The overlay reported less than 1 ms per simulation tick;
the largest observed individual tile request was 27.1 ms. The captured heap
was 43.1–48.4 MiB after collection. Those figures do not isolate GPU time or
prove the source of the frame stalls. 1% lows and GPU memory were not
measured. The 96–384 MB Cesium cache settings are budgets only.

The ten-cycle browser test verified one canvas while open and WebGL context
loss/removal on close. Post-GC heap increased from 52.3 to 57.6 MiB over ten
reopens, so the short test does not rule out gradual retention. The
production 10-minute soak is tracked in `docs/progress.md`.

## Geographic sources

The 20 local entries were extracted from OpenStreetMap via Overpass. Nodes use their recorded coordinates. Ways use the bounding-box centre returned by out center. Named districts use reference points where necessary, including Sailashree Vihar, Infocity Road, Jayadev Vihar Square and Rasulgarh Square. These are navigation aids, not surveyed boundaries. The project card uses a simplified SVG rendering of OSM street geometry around the initial view. The application does not query Overpass or Nominatim at runtime.
