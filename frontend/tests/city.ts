import {test as base,expect} from '@playwright/test'
import {Buffer} from 'node:buffer'

// Decouple repeated 3D, asset-failure and lifetime scenarios from public map traffic.
// The dedicated provider, retry, and workspace checks exercise live imagery.
export const test=base.extend({
 page:async({page},providePage)=>{
   const tile=await page.evaluate(()=>{
     const c=document.createElement('canvas')
     c.width=c.height=256
     const ctx=c.getContext('2d')!
     ctx.fillStyle='#acafaa'
     ctx.fillRect(0,0,256,256)
     return c.toDataURL().split(',')[1]
   })
   await page.route('https://tile.openstreetmap.org/**',route=>route.fulfill({contentType:'image/png',body:Buffer.from(tile,'base64')}))
   await providePage(page)
 }
})
export {expect}
