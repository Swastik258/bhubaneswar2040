import {expect,test} from './city'

test('early access page, sources, first-run guidance and local preferences survive navigation',async({page})=>{
 await page.goto('/')
 await expect(page.getByRole('heading',{name:'Bhubaneswar 2040',level:1})).toBeVisible()
 for(const name of ['Street view','Traffic','Patia in 3D']){
   await page.getByRole('button',{name,exact:true}).click()
   await expect.poll(()=>page.locator('.intro img').evaluate(img=>(img as HTMLImageElement).naturalWidth)).toBeGreaterThan(1000)
 }
 await page.getByRole('link',{name:/Data sources/}).click()
 await page.reload()
 await expect(page.getByRole('heading',{name:/Data sources/})).toBeVisible()
 await expect(page.locator('main')).toContainText('623 buildings')
 await page.getByText('Back to projects').click()
 await page.getByRole('button',{name:'Launch City Explorer'}).click()
 await expect(page.getByText('Getting started')).toBeVisible()
 await page.getByRole('button',{name:'Got it'}).click()
 await page.reload()
 await expect(page.getByText('Getting started')).toBeVisible()
 await expect(page.getByRole('button',{name:'Got it'})).toBeHidden()
 await page.keyboard.press('Tab')
 await expect(page.getByLabel('Bhubaneswar 2040 dashboard')).toBeFocused()
 await page.setViewportSize({width:820,height:800})
 await page.getByLabel('Explorer menu').click()
 await page.keyboard.press('Escape')
 await expect(page.locator('.explorer')).toHaveCount(0)
})
test('handles a missing fleet and a missing building tile with independent retries',async({page})=>{
 const file='**/patia-fleet.glb', tiles=/\/tiles\/patia\/[^/]+\.b3dm(?:\?.*)?$/
 await page.route(file,r=>r.abort())
 await page.route(tiles,r=>r.abort())
 await page.goto('/workspace/demo')
 await page.getByRole('button',{name:'Explore Patia in 3D'}).click()
 const retry=page.getByRole('button',{name:'Retry 3D Tiles'})
 await expect(retry).toBeVisible({timeout:45000})
 const map=page.locator('.map')
 await expect(map).toHaveAttribute('data-renderer','static')
 await expect(map).toHaveAttribute('data-loaded-tiles','0')
 await page.unroute(tiles)
 await retry.click()
 await expect(map).toHaveAttribute('data-renderer','streamed',{timeout:45000})
 await page.getByRole('button',{name:'Live City controls'}).click()
 await page.getByLabel('Enable traffic').check()
 const fleetRetry=page.getByRole('button',{name:'Retry traffic'})
 await expect(fleetRetry).toBeVisible()
 await page.unroute(file)
 await fleetRetry.click()
 await expect(page.getByTestId('fleet-count')).toHaveText('50')
 await page.getByLabel('Vehicle limit').selectOption('20')
 await expect(page.getByTestId('fleet-count')).toHaveText('20')
 await page.getByLabel('Bhubaneswar 2040 dashboard').click()
 await expect(page.locator('.canvasHost canvas')).toHaveCount(0)
 await page.getByRole('button',{name:'Open Demo City'}).click()
 await expect(map).toHaveAttribute('data-vehicles','20')
 await expect(page.locator('.canvasHost canvas')).toHaveCount(1)
})

test('reports a WebGL initialization failure with a usable retry',async({page})=>{
 await page.addInitScript(()=>{
   const original=HTMLCanvasElement.prototype.getContext
   Object.defineProperty(HTMLCanvasElement.prototype,'getContext',{value:function(type:string,...args:unknown[]){
     if(type.includes('webgl'))return null
     return Reflect.apply(original,this,[type,...args])
   }})
 })
 await page.goto('/workspace/demo')
 await expect(page.getByRole('alert')).toContainText('WebGL 2')
 await expect(page.getByRole('button',{name:'Retry'})).toBeEnabled()
 await page.getByLabel('Bhubaneswar 2040 dashboard').click()
 await expect(page.locator('.canvasHost canvas')).toHaveCount(0)
})

test.describe('physical rendering resolution',()=>{
 test.use({deviceScaleFactor:1.5})
 test('switches Low, Balanced and High on a high-DPI display',async({page})=>{
   for(const [label,expected] of [['Low',.85],['Balanced',1],['High',1]] as const){
     await page.goto('/settings')
     await page.getByLabel('Graphics quality').selectOption({label})
     await page.goto('/workspace/demo')
     await expect(page.locator('.map')).toHaveAttribute('data-ready','true')
     await expect.poll(()=>page.locator('.canvasHost canvas').evaluate(c=>
       (c as HTMLCanvasElement).width/c.clientWidth/window.devicePixelRatio
     )).toBeCloseTo(expected,2)
   }
 })
})
