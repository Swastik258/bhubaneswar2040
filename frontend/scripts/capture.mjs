/* global document */
import { URL } from 'node:url'
import console from 'node:console'
import { chromium, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import process from 'node:process'

const cards=process.argv.includes('--cards')
const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'
const out=cards?'public/preview':'../docs/screenshots/mvp'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu',...(process.platform==='win32'?['--use-angle=d3d11']:[])]})
try{
 const page=await browser.newPage({baseURL,viewport:{width:1366,height:768}})
 page.setDefaultTimeout(60000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|WebGL:|shader compilation failed/i.test(m.text()))errors.push(m.text())})
 const images=new Set(),workers=new Set()
 page.on('response',r=>{
   const url=new URL(r.url())
   if(url.hostname==='tile.openstreetmap.org'&&r.ok())images.add(url.pathname)
   if(url.pathname.includes('/Workers/')&&r.ok())workers.add(url.pathname)
   if(r.status()>=400)errors.push([url.pathname,r.status()])
 })
 const button=name=>page.getByRole('button',{name,exact:true})
 const map=page.locator('.map'), canvas=page.locator('.canvasHost canvas')
 const shot=async(name,fullPage=false)=>{
   await page.waitForTimeout(500)
   await page.mouse.move(0,0)
   await page.screenshot({path:out+'/'+name+(cards?'.jpg':'.png'),...(cards?{type:'jpeg',quality:89}:{}),fullPage})
   console.log(name,await canvas.count(),await map.count()?await map.getAttribute('data-loaded-tiles'):'')
 }
 const fly=async(label)=>{
   await page.getByLabel('Camera preset').selectOption({label})
   await page.waitForTimeout(3300)
 }
 if(!cards){
   await page.goto('/')
   await expect(page.getByRole('heading',{name:'Projects',exact:true})).toBeVisible()
   await page.evaluate(async()=>Promise.all([...document.images].map(img=>img.decode())))
   await shot('landing',true)
   await page.goto('/data-sources')
   await shot('sources',true)
   await page.goto('/settings')
   await shot('graphics',true)
 }
 await page.goto('/workspace/demo')
 await expect(map).toHaveAttribute('data-ready','true',{timeout:60000})
 await expect(map).toHaveAttribute('data-tiles','ready',{timeout:45000})
 await expect(canvas).toHaveCount(1)
 if(!cards){
   await page.waitForTimeout(1800)
   await shot('overview')
   await button('2D').click()
   await expect(map).toHaveAttribute('data-mode','2D')
   await page.waitForTimeout(1700)
   await shot('2d')
   await button('3D').click()
   await expect(map).toHaveAttribute('data-mode','3D')
 }
 const guide=button('Got it')
 if(await guide.isVisible())await guide.click()
 await button('Explore Patia in 3D').click()
 await expect(map).toHaveAttribute('data-renderer','streamed',{timeout:60000})
 await expect(map).toHaveAttribute('data-urban','ready',{timeout:45000})
 await page.waitForTimeout(3500)
 await shot('patia')
 await fly('Street Perspective')
 await shot('street')
 await button('Live City controls').click()
 await page.getByLabel('Enable traffic').check()
 await expect(page.getByTestId('fleet-count')).toHaveText('50',{timeout:45000})
 await fly('Architectural View')
 await page.getByRole('button',{name:'Inspect first vehicle'}).click()
 await page.getByRole('complementary').getByRole('button',{name:'Follow Vehicle'}).click()
 await page.waitForTimeout(2300)
 await shot('traffic')
 if(!cards){
   await page.getByLabel('Enable traffic').uncheck()
   await page.setViewportSize({width:1920,height:1080})
   await button('City View').click()
   await fly('Architectural View')
   await canvas.click({position:{x:720,y:430}})
   await expect(page.locator('.selected')).toContainText('Estimated',{timeout:10000})
   await shot('selection')
   await button('Fly to building').click()
   await page.waitForTimeout(2200)
   await button('Clear selection').click()
   await shot('close-up')
   await page.setViewportSize({width:820,height:800})
   await fly('Aerial View')
   await button('Explorer menu').click()
   await shot('responsive')
   await page.keyboard.press('Escape')
   await expect(canvas).toHaveCount(1)
   console.log('WebGL error',await canvas.evaluate(c=>c.getContext('webgl2').getError()))
 }
 console.log({liveTiles:images.size,workers:workers.size,errors:errors.slice(0,12)})
 if(errors.length)process.exitCode=1
}finally{
 await browser.close()
}
