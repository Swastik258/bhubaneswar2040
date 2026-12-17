import {defineConfig} from '@playwright/test'
export default defineConfig({
testDir:'tests',testMatch:'**/*.spec.ts',workers:1,timeout:120000,expect:{timeout:20000},
use:{baseURL:'http://127.0.0.1:5173',viewport:{width:1440,height:900},launchOptions:{args:['--enable-webgl','--enable-unsafe-swiftshader']},screenshot:'only-on-failure'},
webServer:{command:'npm run dev -- --host 127.0.0.1 --strictPort',url:'http://127.0.0.1:5173',reuseExistingServer:true}
})
