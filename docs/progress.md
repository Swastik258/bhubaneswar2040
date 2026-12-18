# Phase 1 progress

## Implemented

- Local project dashboard with a demo, creation, management, search, sorting, two layouts and theme controls.
- Cesium explorer with 2D and 3D modes, street tiles, camera controls, location search, bookmarks, layers, distance and area tools, map export and a metadata-only timeline.
- Local preferences, graphics presets, camera restoration, responsive panels, accessible names and developer frame diagnostics.
- Source-linked OpenStreetMap data, tests and guidance for future integration. Construction, simulation and AI remain unavailable.

## Windows verification on 17 December 2026

The previous staging attempt left two empty locks. With no active Git, npm or Node jobs remaining, both locks were archived under the ignored `.verify/` directory. Reads, writes and a clean install succeeded. Free space at the recheck was 73.44 GiB on D and 9.66 GiB on C. No security settings or existing browser projects were changed.

| Check | Result |
| --- | --- |
| Node 26.13.1 and npm 12.2.3 | Manifest name, version and dependency lists exactly matched the v3 lockfile. `npm ci --prefer-offline --no-audit --no-fund` installed 284 packages. npm warned about deprecated ESLint 9 and blocked the esbuild postinstall. Vite built successfully without overriding that policy. |
| Cesium | `npm ls` confirmed Cesium 1.138.0 and the widgets 14.3.0 override share one deduplicated engine 22.3.0. |
| TypeScript, ESLint and Vitest | `npm run typecheck`, `npm run lint` and `npm run test` passed. All 10 tests passed, including storage protection, project state, search and WGS84 calculations. |
| Playwright | `npm run e2e` passed all 5 Chromium tests in 1.2 minutes. Coverage includes project CRUD, live tiles and simulated failure/retry, preferences, refresh, 2D/3D, saved views, layers, drawers, resizing, fullscreen where supported, measurement and PNG download. The added test checks WebGL context release and old canvas collection across four visits. |
| Production | `npm run build` passed. Vite built 3,790 modules in 16.34 s. The lazy engine chunk was 4,058.20 kB (1,114.52 kB gzip). Rollup stripped two misplaced Zod annotations and warned about chunk size. Compared all 389 files with the installed package byte for byte. All 110 Workers, 205 Assets, 67 Widgets and 7 ThirdParty files matched. |

[Dashboard](screenshots/dashboard.png) · [3D workspace](screenshots/workspace.png) · [2D map](screenshots/2d.png)

### Production browser checks

Playwright drove a separate Chrome profile against `npm run preview` on 127.0.0.1:4173. The development test suite can use software WebGL. The following checks used the hardware renderer listed below.

- The map reached its decoded-image ready state. The functional run observed 54 distinct successful OpenStreetMap image URLs. Screenshots and the exported PNG showed streets, landmarks and provider credits. Tab focused the dashboard link. No console errors, uncaught page errors or failed non-cancelled requests were observed in the production run.
- Chrome created workers for typed-array transfer, heightmap vertices, terrain picking, geometry creation and geometry combination. HTTP 200 responses for createGeometry.js, approximateTerrainHeights.json, widgets.css and draco_decoder.wasm matched the installed Cesium files byte for byte.
- A saved 2D view restored at 20.29610, 85.82450 and 14.70 km width after refresh. Switching back to 3D, three map clicks produced a 6.006 km line and a 3,676,411.1 m² triangle. Both results survived switching panels. The downloaded bhubaneswar.png was a readable 892 × 593 image with the polygon and attribution.

### Viewer lifetime

The production check counted one viewer and one map canvas per open project, and zero mounted viewers or map canvases on the dashboard. Heap snapshots exposed a separate problem. Cesium 1.138 cached index buffers by context on shared 16 × 16 ellipsoid tiles and 9 × 9 fill meshes. The latter showed up during camera movement. Detached canvases still referenced WebGL resources. Before cleanup, eight reopens left nine reachable canvases and the closed-page listener count grew from 285 to 355.

Teardown now uses the viewer's own input handler, disconnects it, destroys the viewer, removes only the closing canvas's buffer entries and releases WebGL via the optional context-loss extension. The cache access is guarded but uses Cesium internals. Recheck both grid sizes and run the lifetime test after Cesium upgrades.

With the final build, eight reopens left one reachable canvas and 223 event listeners after each close. Post-collection page heap rose from 17.90 to 19.21 MiB between closes 1 and 8. Backing storage stayed at 4.49 MiB. The repeated canvas and listener growth was resolved. This short run cannot exclude slow leaks or explain all heap growth.

After the full zoom, rotation and pan sequence, the six preset changes left 1, 1, 1, 1, 2 and 2 reachable canvases on the settings page. The final two closes had 284 listeners versus 238 in the first four. Canvas counts include detached objects tracked via weak references, distinct from mounted viewers. A longer soak test is still advisable.

### Performance

Chrome 159.0.8154.59 ran headless with GPU enabled on Windows. The workspace WebGL 2 canvas reported **ANGLE on Intel Iris Xe Graphics (0x00009A49), Direct3D 11, vs_5_0 ps_5_0**, driver 32.0.101.7088. Hardware acceleration was active.

For each viewport at device pixel ratio 1, both panels stayed open. The camera started at the default 3D view and reset between gestures. Playwright drove a right drag for zoom, Ctrl + left drag for rotation and left drag for pan, about 2.4 seconds each. The saved altitude, heading and longitude confirmed movement. FPS counts distinct animation timestamps with WebGL clears on the mounted map, using the elapsed time between first and last frame. This measures rendering activity, not monitor presentation. Heap is used JavaScript memory from Chrome DevTools after forced collection, sampled with the map open after each set of gestures.

| Viewport | Graphics | Drawing buffer | Zoom FPS | Rotation FPS | Pan FPS | Heap MiB |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| 1366×768 | Low | 624×415 | 48.3 | 53.2 | 53.7 | 18.85 |
| 1366×768 | Medium | 802×533 | 54.2 | 51.2 | 45.6 | 20.29 |
| 1366×768 | High | 892×593 | 52.5 | 54.1 | 53.3 | 20.18 |
| 1920×1080 | Low | 984×633 | 54.2 | 53.3 | 53.7 | 20.56 |
| 1920×1080 | Medium | 1265×814 | 55.8 | 53.3 | 40.1 | 22.92 |
| 1920×1080 | High | 1406×905 | 54.6 | 53.3 | 52.9 | 23.22 |

These are short, sequential observations from a single browser session with caching enabled. They do not establish sustained frame rates, total browser RAM, GPU memory or performance with buildings. Other browsers, Linux and WSL were not measured.

## Phase 2.4 — Scalable 3D Tiles foundation

An offline, standard-library Python pipeline now validates the bundled Patia
OpenStreetMap GeoJSON, removes duplicate building IDs and rejects invalid
footprints. It generated 13 hierarchical B3DM tiles containing 623 stable
building features, with a 500 metre-class geographical subdivision and
`tileset.json` metadata. The generated data retains feature IDs, mapped or
estimated heights, building kinds, names and height-source attribution.

Cesium has a streaming tileset module for bounded cache budgets, progressive
loading, cancellation of obsolete requests, dynamic screen-space error and
request culling. The original single-primitive Patia renderer remains the
verified runtime fallback. The tileset handoff is intentionally conservative:
it is loaded and validated without replacing the fallback until browser-side
batch and stable-feature verification passes.

The live traffic implementation uses a 30 Hz fixed simulation, 10 Hz visual
publish cadence, 10-12 Hz batch updates, a distance-capped render volume,
shared livery/material work and camera-follow controls. Density starts at 20,
50 or 100 moving vehicles. Rush Hour 150 remains available only as a bounded
stress case.

Browser verification on this checkpoint:

- TypeScript, ESLint and 35 Vitest tests passed.
- Production build passed and copied 13 generated tiles and `tileset.json`
  into `dist/tiles/patia/`.
- Traffic, workspace, provider, and reopening Playwright checks passed.
- The visual Playwright test found the existing selection/presentation
  regression; streamed feature rendering could not be marked verified, so the
  static renderer remains primary.

The workload must not be reported as a measured FPS target. Sustained Iris Xe
benchmarks, frame stalls, heap growth and GPU memory for 20/50/100 vehicles
remain unmeasured in this checkpoint. Full-Bhubaneswar expansion requires
licensed regional data, adjacent-region ingestion and a successful runtime
B3DM/picking comparison before the static renderer is removed.

## Remaining limitations and Phase 2 readiness

The Phase 1 acceptance checks passed on this Windows machine. The local checkpoint is ready for Phase 2 planning. No Phase 2 features are enabled. Establish rendering budgets and obtain licensed footprints with coverage and missing-height checks before adding buildings.

Street imagery depends on provider availability. The public endpoint is for light development. Local search covers the bundled landmarks, saved points and coordinates. Landmark reference points are approximate. WGS84 measurements exclude elevation and are unsuitable for surveying. Drawings are transient. Projects are local to the current browser origin and simultaneous tabs do not merge changes.

## Phase 2.1 — Patia buildings

The existing Cesium viewer lazy-loads 623 unique OSM buildings in one primitive. Explore Patia frames the extract. Selection, per-project visibility and opacity, retry and camera restoration work in the workspace. Extrusions hide in 2D. See [Patia](screenshots/phase-2-1/patia-3d.png) and [selection](screenshots/phase-2-1/building-selection.png).

The building-only subset of the supplied osmtogeojson [extract](https://api.openstreetmap.org/api/0.6/map.json?bbox=85.817,20.347,85.836,20.365) is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Coverage is partial. Height priority is mapped metres or feet, floors × 3 m, category, then 9 m. No features have mapped heights or levels. All 623 heights are estimates, one apartment building at 15 m and 622 fallbacks at 9 m.

Typecheck, lint, 15 Vitest tests, production build and 6 Playwright tests passed. All 6 also passed against the production preview in Chrome. Live imagery, picking, opacity, camera refresh, bookmarks and PNG export were checked. A development file watcher reported EBUSY on a concurrent preview test download at teardown.

Chrome on Intel Iris Xe via D3D11 at 1920×1080 Medium measured 57.5 FPS zoom, 52.9 rotation and 35.8 pan in isolation. Samples counted distinct WebGL clear frames over ~2.4 seconds per gesture. Rotation fell to 20.9 FPS during concurrent build and test load. Sustained performance and larger datasets remain unverified.

## Phase 2.2 — Architectural visualization

Map View retains OSM and layer preferences. City View adds neutral or muted ground, four fixed IST lighting presets, optional daylight ground shadows, density-based camera presets, selected-building orbit and immersive controls. Existing version 1 projects default to Map View. 2D temporarily uses Map View.

One Cesium primitive batches all 623 footprints. Wall coordinates fit whole bays and floors to each edge, including courtyards. A cached canvas atlas supplies facade, glass and trim masks. Roof vertices bypass the windows. Low retains simple extrusions. Automatic suppresses shadows and fades distant detail. Facades and night illumination are illustrative. Optional 6/9/12 m variation changes only fallback rendering, leaving all source estimates intact.

Typecheck, lint, 20 unit tests, build and 7 Playwright tests passed, including a second run of all 7 against production. [Nine screenshots](screenshots/phase-2-2/) were inspected. The selection test follows the new 148 m camera framing.

| Isolated 1920×1080 Medium on Iris Xe | Zoom FPS | Rotate FPS | Pan FPS |
| --- | ---: | ---: | ---: |
| Phase 2.1 | 57.5 | 52.9 | 35.8 |
| Phase 2.2 City View at the prior 891 m camera | 52.5 | 55.4 | 36.3 |
| Phase 2.2 Architectural View | 49.5 | 57.9 | 35.0 |

Chrome D3D11, 1265×814 buffer, shadows off, same ~2.4 s gestures and WebGL clear sampling as Phase 2.1. After collection, JS heap grew from 19.67 MiB to 23.74 on reopen 1 and 25.30 on reopen 8. One active canvas, old contexts released, listener count settled at 302. Long-session memory and GPU allocations remain unverified. Future checks should cover close-range clipping, shadow edges and wall indexing after Cesium upgrades.

## Visual quality recovery

The [baseline](screenshots/visual-recovery/before-city-view.png) reproduced the empty ground at 148 m. City View hid OSM behind a uniform surface, and cluster scoring ignored roads. All 623 supplied building polygons were present. [Explore Patia](screenshots/visual-recovery/after-city-view.png) now opens near a busy mapped corridor at 110 m and 32.7° below horizontal. It temporarily collapses panels and the timeline. Aerial and street presets complement the restored layout and immersive controls.

The same attributed OSM extract supplied 707 highway lines. Metre-width ribbons with rounded joins are composited into georeferenced Cesium imagery tiles. Muted OSM remains underneath for loading and failure recovery. No width, lane or sidewalk tags were supplied. Widths, pavement, inferred medians on opposed carriageways and major-road markings are illustrative. The extract contains no mapped parks, water or tree points. Optional deterministic landscaping uses eight shared billboard sprites with 1,128 / 2,601 / 3,337 placements on Low / Medium / High. Automatic uses Medium density. Facade masks, entrances, roof coping, shadows and golden-hour light improve depth. All heights remain estimates.

Typecheck, ESLint, 23 unit tests, production build and all seven Playwright tests on both development and production passed. Inspected [nine production screenshots](screenshots/visual-recovery/) and checked muted-map recovery with the street request blocked.

| Intel Iris Xe, 1920×1080 Medium | Zoom FPS | Rotate FPS | Pan FPS |
| --- | ---: | ---: | ---: |
| Phase 2.1 baseline | 57.5 | 52.9 | 35.8 |
| Recovery at prior 891 m camera | 32.9 | 26.9 | 37.7 |
| Recovery at new 110 m camera | 51.7 | 52.1 | 40.1 |

Isolated Chrome D3D11 production run with panels restored, 1278×830 drawing buffer and ~2.4 s gestures. Mean intervals between WebGL clear frames at 110 m were 19.4 / 19.2 / 24.9 ms. Wide-view rotation missed 30 FPS. Playwright click to visible selection controls took 951 ms initially and 78–135 ms on five repeats. After garbage collection, JS heap measured 35.88 MiB initially, 45.84 after one reopen and 47.81 after eight. Listener counts settled at 302, one canvas remained active and sampled WebGL errors were zero. Teardown tests verified context loss and old canvas collection. Longer-term heap growth, GPU memory, exact junction geometry and close-range collision avoidance remain limitations.
