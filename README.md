# Bhubaneswar 2040

An early-access 3D explorer for local urban planning projects in Bhubaneswar, Odisha. Search the city map, inspect 623 mapped buildings in part of Patia and save views in this browser. All heights are estimates. Facades, landscaping and traffic are illustrative.

![Landing page](docs/screenshots/mvp/landing.png)

## Run locally

Use Node 22.12+ or newer compatible Node, npm and a hardware-accelerated WebGL 2 browser. Install dependencies separately per OS. Use `npm.cmd` and `npx.cmd` if PowerShell restricts script wrappers.

```sh
cd frontend
npm ci
npm run dev
```

Open the [dashboard](http://localhost:5173), [demo](http://localhost:5173/workspace/demo), [settings](http://localhost:5173/settings) or [data sources](http://localhost:5173/data-sources). Keep the same origin for saved data. Clearing site data removes projects. Street imagery requires internet access.

## Explore

- Launch City Explorer and choose Explore Patia in 3D in the information panel. Drag to pan, scroll to zoom, or Ctrl-drag to rotate and tilt. Try Street Perspective from Camera. Restore layout brings back the panels.
- Select a building to see its OSM record and orbit controls. Escape clears selection. 2D temporarily hides 3D layers. Live City enables simulated traffic with density, vehicle limit, pause, inspect and follow controls. Manual navigation stops following.
- Search a landmark, saved location or coordinates such as `20.2961, 85.8245`. Arrow keys and Enter choose a result. Bookmark a point or save the camera. Saved Locations allows renaming and deletion.
- Click successive points to measure distance or area. WGS84 estimates exclude terrain. Drawings are transient. The year slider records planning metadata only.
- Start with Balanced. Automatic reduces distant detail before lowering resolution. The optional performance overlay shows scale and buffer size. See [measurements](docs/performance-benchmarks.md).

![Street perspective](docs/screenshots/mvp/street.png)

## Validation

```sh
npm run lint
npm run typecheck
npm run test
npx playwright install chromium --only-shell
npm run e2e
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Linux may need `npx playwright install --with-deps chromium --only-shell`. In another PowerShell terminal under `frontend` run the following against preview.

```powershell
$env:PLAYWRIGHT_BASE_URL='http://127.0.0.1:4173'
$env:PLAYWRIGHT_CHANNEL='chrome'
npm.cmd run e2e
node scripts/capture.mjs
node scripts/benchmark.mjs
node scripts/benchmark.mjs --soak
```

The Chrome channel and scripts require installed Chrome. Omit the channel for Playwright Chromium tests. Live tile tests need provider access. Benchmarks substitute local imagery. Run them in isolation. `node scripts/capture.mjs --cards` refreshes landing images from preview before building.

## Data and hosting

Street imagery, map previews, landmarks, roads and buildings use [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). [Landmarks](frontend/src/data/landmarks.json), [footprints](frontend/src/data/patia.json), [street lines](frontend/src/data/streets.json) and [derived tiles](frontend/public/tiles/patia/) are distributed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The original fleet generator declares CC0. Other materials are procedural.

Follow the [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/). Confirm a suitable public provider and review credits before launch. Optional `VITE_TILE_URL` is public. No secret or token is required.

Static hosting uses **frontend/**, `npm ci`, `npm run build` and **frontend/dist/**. See [Amplify rewrites](docs/amplify-deployment.md), [architecture](docs/architecture.md), [evidence](docs/progress.md), [release checklist](docs/mvp-release-checklist.md) and [roadmap](docs/roadmap.md).
