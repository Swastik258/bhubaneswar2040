# Bhubaneswar 2040 development guide

Phase 1 delivers a real geographical explorer and local project manager for Bhubaneswar. Keep work within this scope until a later phase is requested.

- Work in frontend/. React Router owns the dashboard, settings and workspace pages. Use strict TypeScript, small functional components, accessible controls, Tailwind utilities and shared CSS variables. UI source components live under src/components/ui.
- Use the Zod models in src/types, the Zustand store and the repository interface. Migrate stored data explicitly before changing the version. Preserve unknown records on validation failure.
- Keep Cesium inside the lazy engine import. Maintain one viewer, on-demand rendering, bounded resolution, throttled events and cleanup. Never ship access tokens. Keep provider credits visible and honor caching, identification and usage rules. Use source-linked points and WGS84 calculations.
- Keep camera, map and controls responsive when panels change size. Verify live tiles separately from WebGL initialization. Exercise refresh, tab navigation, drawer layouts and teardown.
- Run npm ci, npm run lint, npm run typecheck, npm run test, npm run build and npm run e2e in frontend/. See README.md for Playwright installation. Update docs/progress.md with evidence and limitations. Refresh screenshots after visible changes.
- Future modules are disabled. Do not add building generation, editable infrastructure, simulation, backend services, auth, billing, AI integrations or fabricated datasets in Phase 1.
