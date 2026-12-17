import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import { fileURLToPath } from 'node:url'
export default defineConfig({
optimizeDeps:{include:['cesium','geographiclib-geodesic']},
plugins:[react(),tailwindcss(),viteStaticCopy({targets:['Assets','Workers','ThirdParty','Widgets'].map(folder=>({src:'node_modules/cesium/Build/Cesium/'+folder,dest:'cesium'}))})],
define:{CESIUM_BASE_URL:JSON.stringify('/cesium/')},
resolve:{alias:{'@':fileURLToPath(new URL('./src',import.meta.url))}},
test:{include:['tests/*.test.ts']},
})
