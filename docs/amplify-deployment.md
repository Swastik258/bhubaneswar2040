# AWS Amplify Hosting guide

This is a static Vite application. No AWS resources, deployments or automation were created.

| Build setting | Value |
| --- | --- |
| Application root and working directory | `frontend` |
| Monorepo setting, when used | Both `appRoot` and `AMPLIFY_MONOREPO_APP_ROOT` equal `frontend` |
| Runtime | Node 22.12+ or newer compatible release and npm |
| Install | `npm ci` |
| Build | `npm run build` |
| Artifact directory relative to application root | `dist` |
| Artifact directory relative to repository root | `frontend/dist` |
| Files | `**/*`, including nested binaries |

Use one working directory convention. If building from the repository root, enter `frontend` before the npm commands and use the root-relative artifact path. See [Amplify monorepo settings](https://docs.aws.amazon.com/amplify/hosting/userguide/monorepo-configuration.html). Serve at the origin root over HTTPS. No Python or asset generation is required on the host.

## Route rewrites

Keep normal static handling and the root index document. Configure these rules for direct links and reload. Local project IDs are `demo` or generated UUIDs.

| Source | Target | Status |
| --- | --- | --- |
| `/settings` | `/index.html` | 200 |
| `/data-sources` | `/index.html` | 200 |
| `</^\/workspace\/[A-Za-z0-9_-]+\/?$/>` | `/index.html` | 200 |

Include trailing slash variants of settings and sources if used. Avoid a catch-all rewrite. Missing files must return 404 to loaders. See [Amplify rewrite examples](https://docs.aws.amazon.com/amplify/hosting/userguide/redirect-rewrite-examples.html). Vite preview does not emulate the Amplify edge rules.

## Public configuration

- Optional `VITE_TILE_URL` is a public HTTPS XYZ template with `{z}`, `{x}` and `{y}`. Never include credentials. Check CORS, zoom levels, browser cache headers and usage rights.
- The default endpoint is for light interactive use. Confirm expected volume is supported or choose a suitable provider before launch. Follow the [OSMF policy](https://operations.osmfoundation.org/policies/tiles/). Preserve Referer and caching. No bulk requests, offline packs or benchmarks against the public service.
- Keep OSM attribution. Review additional credits on the map, landing and source pages, captures and PNG export before any provider change. Default credits assume OSM.
- Cesium uses `/cesium/` with no ion imagery dependency. Local storage is per origin. Projects will not transfer from a local server to a hosted domain.

## Checks after a separately authorized deployment

1. Reload the landing page, settings, data sources and `/workspace/demo`. Test a saved project, one canvas and a clean console.
2. Check workers, fonts, `/cesium/Assets/approximateTerrainHeights.json`, `/cesium/ThirdParty/draco_decoder.wasm`, `/data/patia.json` and the Patia metadata and manifest. Workers need JavaScript and WASM needs `application/wasm`. Allow required same-origin and blob workers and approved imagery.
3. Confirm binary headers `glTF` for `/patia-fleet.glb` and `b3dm` for every tile. Test a missing B3DM for 404. Revalidate index, manifests and stable asset names on updates. Reserve immutable caching for hashed assets.
4. Confirm decoded imagery separately from WebGL, test credits and PNG export, follow a vehicle and select a building on the target device.
