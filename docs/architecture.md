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

The geographic grid uses Cesium's geographic tiling scheme. One point primitive collection holds local, saved, selected and drawing vertices. Transient entities show geodesic lines and polygon fills. The viewer renders on demand with an infinite simulation-time threshold. Low, Medium, Automatic and High cap pixel scale at 0.7, 0.9, 1.0 and 1.35 respectively, bounded by device pixel ratio. The optional overlay samples rendered frames during movement. It displays the last sample while idle.

## Scalable geographic rendering

The offline pipeline is `frontend/scripts/generate_patita_tiles.py`. It reads
the checked-in Patia GeoJSON snapshots, validates polygon rings and
coordinates, deduplicates stable OSM feature IDs and writes
`frontend/public/tiles/patia/`. The output is grouped into approximately
500 metre longitude/latitude grids and packaged as hierarchical Cesium
`1.1` 3D Tiles with region bounding volumes and B3DM building content.

The pipeline metadata and root tileset are source-linked: `ODbL 1.0`,
`© OpenStreetMap contributors`, stable building IDs and estimated-versus-mapped
height provenance. A future regional import should add a bounded
GeoJSON/GeoPackage conversion stage and additional root children rather than
changing the viewer or introducing a second renderer.

`src/engines/cesium/streaming.ts` owns one Cesium 3D Tiles primitive. It uses
camera-dependent SSE refinement, dynamic SSE, cache budgets, moving-camera
request culling and bounded tile-cache overflow. The static Patia primitive
is retained as a fallback until streamed B3DM batching and stable feature
picking are browser-verified. 2D mode and Map View do not activate the
streaming primitive.

Automatic quality starts at a 0.80 resolution scale, uses six-sample frame
averages, and applies hysteresis and cooldown before moving to 0.65 during
sustained frame stalls. Low, Medium and High use 0.65, 0.80 and 1.00
resolution scales respectively. The tileset cache is tuned from 96 MB for Low
to 384 MB for High.

## Geographic sources

The 20 local entries were extracted from OpenStreetMap via Overpass. Nodes use their recorded coordinates. Ways use the bounding-box centre returned by out center. Named districts use reference points where necessary, including Sailashree Vihar, Infocity Road, Jayadev Vihar Square and Rasulgarh Square. These are navigation aids, not surveyed boundaries. The project card uses a simplified SVG rendering of OSM street geometry around the initial view. The application does not query Overpass or Nominatim at runtime.
