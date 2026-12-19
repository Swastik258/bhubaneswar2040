import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import { fileURLToPath } from 'node:url'
export default defineConfig({
optimizeDeps:{include:['cesium','geographiclib-geodesic']},
plugins:[
  react(),tailwindcss(),
  {
    name:'omit-cesium-demo-key',
    enforce:'pre',
    transform(code,id) {
      if (!id.endsWith('/@cesium/engine/Source/Core/Ion.js')) return
      return code.replace(/const defaultAccessToken\s*=\s*"[^"]+";/, 'const defaultAccessToken = "";')
    },
  },
  viteStaticCopy({targets:[
    ...['Assets','Workers','ThirdParty','Widgets'].map(folder=>({src:'node_modules/cesium/Build/Cesium/'+folder,dest:'cesium'})),
    {src:'node_modules/cesium/{LICENSE.md,ThirdParty.json,ThirdParty.extra.json}',dest:'licenses/cesium'},
    {src:'node_modules/@fontsource-variable/inter/LICENSE',dest:'licenses/inter',rename:'LICENSE.txt'},
    {src:'src/data/*.json',dest:'data'},
  ]})
],
define:{CESIUM_BASE_URL:JSON.stringify('/cesium/')},
resolve:{alias:{'@':fileURLToPath(new URL('./src',import.meta.url))}},
test:{include:['tests/*.test.ts']},
})
