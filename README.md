# Bhubaneswar 2040

A Phase 1 city planning workspace for Bhubaneswar, Odisha, India. Open the demonstration project to explore a live street map with a native Cesium 3D globe or 2D map. All projects stay in the current browser profile and origin.

![Dashboard](docs/screenshots/dashboard.png)

## Run locally

Use Node.js 22.12+ or a newer supported release, npm, and a WebGL 2 browser. Run the same commands from PowerShell, WSL or Linux. Install dependencies separately for each operating system. On PowerShell systems that restrict script wrappers, use `npm.cmd` and `npx.cmd`.

```sh
cd frontend
npm ci
npm run dev
```

Open [the dashboard](http://localhost:5173) or [the demo](http://localhost:5173/workspace/demo). Keep the same hostname and port to see saved data. A connection is needed for street imagery. No API key or server account is needed. Preferences are at [/settings](http://localhost:5173/settings).

## Explore

![Workspace](docs/screenshots/workspace.png)

- Drag to pan, scroll to zoom, double-click to move closer. In 3D, hold Ctrl while dragging horizontally or vertically to rotate or tilt. Middle-drag also works. Use the compass for north and the crosshair for the city overview.
- Type a landmark name or latitude and longitude such as `20.2961, 85.8245`. Use arrow keys and Enter. The local index includes 20 places. No keystrokes go to a geocoding service.
- Click a point or marker to inspect it. Bookmark the selected location from its details, or save the current camera with the floating bookmark button. Use Saved Locations to revisit, rename or delete it.
- Choose a measurement tool and click successive points. Check the right panel for WGS84 estimates. Switch to Layers to adjust visibility or opacity. Return to Measurements to resume. Clear removes the drawing. On tablets, dismiss the drawer to place points, then tap View results.
- The year slider updates planning metadata only. The map shows current provider imagery for every year. The globe uses a smooth ellipsoid with no building extrusions or terrain elevations.
- Projects and preferences save automatically. Save project records the current camera immediately. Clearing site data removes all projects. The demo launcher can recreate a deleted demo.

## Check the frontend

```sh
npm run lint
npm run typecheck
npm run test
npx playwright install chromium --only-shell
npm run e2e
npm run build
npm run preview
```

Linux or WSL may need Playwright's system dependencies via `npx playwright install --with-deps chromium --only-shell`. The browser suite uses a single worker and the Vite dev server. Live imagery checks need the public provider. See [progress](docs/progress.md) for observations. Production files in `frontend/dist` require a root-mounted static host with SPA fallback to index.html and regular file handling for /cesium/.

## Data and attribution

Street tiles, landmark records and the [street preview](frontend/public/roads.svg) use [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the Open Database License. The local [landmark database](frontend/src/data/landmarks.json) is distributed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The dashboard skyline is a decorative illustration.

Use the default OSM tile endpoint only for light interactive development following the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/). Do not prefetch, bulk download or run load tests against it. For wider deployment choose a suitable provider, configure the URL and update the on-screen and exported attribution. See [architecture](docs/architecture.md) and [roadmap](docs/roadmap.md).
