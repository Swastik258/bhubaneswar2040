import {defineConfig} from '@playwright/test'
const baseURL=process.env.PLAYWRIGHT_BASE_URL||'http://127.0.0.1:5173'
const browserArgs=process.platform==='win32'
 ? ['--enable-webgl','--enable-gpu','--use-angle=d3d11']
 : ['--enable-webgl','--enable-unsafe-swiftshader']

export default defineConfig({
testDir:'tests',testMatch:'**/*.spec.ts',workers:1,timeout:120000,expect:{timeout:20000},
use:{baseURL,channel:process.env.PLAYWRIGHT_CHANNEL,viewport:{width:1440,height:900},launchOptions:{args:browserArgs},screenshot:'only-on-failure'},
webServer:process.env.PLAYWRIGHT_BASE_URL?undefined:{command:'npm run dev -- --host 127.0.0.1 --strictPort',url:'http://127.0.0.1:5173',reuseExistingServer:true}
})
