# Architecture

## Client and storage

The Vite application lives under `frontend/`. React Router owns the combined landing page and project manager at `/`, `/settings`, `/data-sources` and project-keyed `/workspace/:projectId`. The introduction displays captures from the running app. Cesium is behind the workspace's lazy engine import. No service or account is required.

Zustand commits through the repository interface. A single `bhubaneswar.planner` document contains settings and projects. Version 1 is unchanged. Zod supplies defaults for missing guide and traffic budget fields. Balanced retains the existing stored `Medium` value. Previous quality choices and existing project shadow preferences remain readable. Invalid or unsupported data keeps its original localStorage value and opens an in-memory session with a warning. Tabs do not merge updates.

Saved state includes project year, visual options, traffic preferences, layers, bookmarks, searches and camera. Positions use degrees, orientation uses radians and heights use metres. In 2D height describes projected view width. Live traffic state, active selection, drawings and open panels are transient. GeographicLib computes WGS84 distances and polygon areas.

## Rendering

The viewer uses an ellipsoid and an HTTPS XYZ imagery provider. Decoded image promises signal map availability separately from WebGL initialization. The map always credits OpenStreetMap. The provider and the PNG export must be reviewed together if imagery changes.

`useMap` creates one viewer after the lazy import and skips disposed StrictMode probes. It saves the final pose at page hide and cleanup. The engine samples camera and cursor changes, handles layout resizing, updates diagnostics twice per second during continuous rendering and uses request-render mode. The viewer releases input handlers, observers, listeners, workers, layers and animation callbacks on teardown. The guarded Cesium 1.138 mitigation evicts this context's 16×16 and 9×9 shared ellipsoid index buffers and requests WebGL context loss when supported. Recheck these internal caches after upgrades.

Cesium's default browser-recommended resolution ignored DPR even at scale 1. The viewer now uses device pixels. A safety budget caps the drawing buffer at 3840×2160 pixels in total and 8192 pixels per axis. The overlay reports buffer dimensions, DPR, effective scale, frame interval, resident features, triangle count, configured cache and simulation time. FXAA stays off to preserve edges. MSAA requests are subject to hardware support.

| Graphics | Requested scale | MSAA | Base tile cache |
| --- | ---: | ---: | ---: |
| Low | 0.85 | 1 | 64 MiB |
| Balanced | 1.00 | 2 | 96 MiB |
| High | 1.00 | 4 | 128 MiB |
| Automatic | 1.00 to 0.85 | 2 | 96 MiB |
| Native | 1.00 | 2 | 128 MiB |
| Performance | 0.65 | 1 | 48 MiB |

Balanced is the default for new profiles. High and Native enable denser trees and order-independent translucency. New projects start with shadows off. Automatic first shortens distant tree and vehicle ranges and relaxes tile screen-space error. Ten sampled intervals averaging over 33 ms can advance the next step after a three-second cooldown. Only later steps lower scale to 0.92 then 0.85. Nine ten-frame windows averaging under 24 ms and an eight-second cooldown restore each step, resolution first. Gaps of 500 ms or more are excluded. Manual settings do not adapt.

## Patia geometry

The offline generator `scripts/generate_patita_tiles.py` uses Python 3, Node and the locked Cesium dependency tree. Run `npm run tiles` on Windows after `npm ci`, or `python3 scripts/generate_patita_tiles.py` on Linux. Hosting uses checked-in output. No remote fetch occurs.

The pipeline groups the same 623 OSM IDs into 13 cells of 0.0045 degrees. Positions use ellipsoidal WGS84 ECEF and local ENU encoded for glTF Y-up. The manifest has an empty root and spatial leaves. A single Node pass triangulates concave roofs with inner rings using Cesium's installed earcut package, checking area deviation. Each tile has separate wall and roof materials. Wall bays fit complete edges, ground and upper storeys use upright UVs in a 128×256 embedded atlas and the sampler requests linear filtering with trilinear mipmaps. The batch table carries IDs, names, kind, heights, floors, source and roof metadata.

Cesium handles frustum selection, foveated request priority, screen-space refinement, moving-camera culling and cache eviction. A move-end trim releases unselected tiles. Cache overflow is set to half the base budget. These are configured limits, not measured GPU memory. Leaves have a single mesh resolution. Detail also changes through mipmaps, globe imagery refinement, tree range and vehicle updates. There are no alternate coarse building meshes.

Only one geometry path is active. A streamed request removes the static primitive first. Failure detaches the tileset and restores the batched local primitive. Retrying reverses this switch. Map View and edits to baked material settings use local geometry. 2D hides both. Stream creation is guarded against duplicate requests and stale generations. Unload removes feature references. Selection styling and opacity reapply when content returns. Both renderers share the footprint index, metadata and camera frames.

## Streets and traffic

Mapped lines are projected into local metres. A Cesium imagery layer composites asphalt, paving, median gaps, markings and contact shading on the ground. Power-of-two textures support mipmaps and anisotropic filtering. Seeded planting runs in a module worker with a synchronous fallback. Only the latest placement result and reusable canopy sprites are cached. Cesium billboards share the canopy atlas and fade with distance.

Traffic uses a clearance-tested directed road graph, left-side offsets, fixed 30 Hz ticks and interpolated poses. Explicit direction, level and speed tags take precedence when available. This snapshot has highway classes and some names. Paired carriageways are inferred from opposed parallel lines. Otherwise travel is two-way. Widths and speeds are heuristic. Turns are sampled curves. Cars stop at blocked junctions or route ends and can recycle. A selected vehicle keeps its route until cleared to avoid a camera jump. This is illustrative motion and cannot predict congestion.

Density and vehicle limits bound the fleet to 20, 50, 100 or 150. One batched Cesium primitive reuses GLB mesh templates with per-instance pose, paint, steering and light attributes. Frustum and distance tests skip hidden updates, and far poses update less frequently. This uses Cesium batches and billboard instancing. It does not require private WebGL draw commands. Pause stops the animation loop after initialization. Manual camera input stops following.

## Source and distribution

The [OSM extract](https://api.openstreetmap.org/api/0.6/map.json?bbox=85.817,20.347,85.836,20.365) supplied the footprints and 707 highway lines. The 20 landmarks are OSM nodes, way centres and approximate reference points. The browser makes no Overpass or geocoding calls. Downloads and ODbL links are on the sources page. The height pipeline prefers mapped measurements, then floors × 3 m, then type, then 9 m. One apartment receives 15 m and 622 receive 9 m. Optional local variation changes only the illustrative extrusion.

The Vite build copies Cesium Workers, Assets, Widgets and ThirdParty, Cesium notices, Inter's license and downloadable data. It strips the package demo ion key from the production engine. GLB vehicles are generated locally by `scripts/vehicles.mjs` under CC0. Tree sprites, walls and road textures are generated locally. See [deployment](amplify-deployment.md) for the public tile provider review.
