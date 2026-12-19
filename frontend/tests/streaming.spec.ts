import {expect,test} from './city'

test('streams Patia tiles and selects stable building features',async({page})=>{
 test.setTimeout(180000)
 await page.setViewportSize({width:1920,height:1080})
 const errors:string[]=[]
 page.on('pageerror',error=>errors.push(error.message))
 page.on('console',message=>{
  if(message.type()==='error'&&!message.text().includes('Failed to load resource'))errors.push(message.text())
 })
 await page.goto('/workspace/demo')
 await page.getByRole('button',{name:'Explore Patia in 3D',exact:true}).click()
 const map=page.locator('.map')
 await expect(map).toHaveAttribute('data-renderer','streamed',{timeout:60000})
 await expect.poll(()=>map.getAttribute('data-loaded-tiles')).toMatch(/[1-9]\d*/)

 const metadataResponse=await page.request.get('/tiles/patia/metadata.json')
 expect(metadataResponse.ok()).toBeTruthy()
 const metadata=await metadataResponse.json() as {featureCount:number,tileCount:number}
 expect(metadata).toMatchObject({featureCount:623,tileCount:13})
 const manifestResponse=await page.request.get('/tiles/patia/tileset.json')
 expect(manifestResponse.ok()).toBeTruthy()
 const manifest=await manifestResponse.json() as {root:{children:Array<{content:{uri:string}}>} }
 const ids=new Set<string>()
 for(const child of manifest.root.children){
  const response=await page.request.get('/tiles/patia/'+child.content.uri)
  expect(response.ok()).toBeTruthy()
  const b3dm=await response.body()
  expect(b3dm.toString('ascii',0,4)).toBe('b3dm')
  const featureTableLength=b3dm.readUInt32LE(12)
  const featureTableBinaryLength=b3dm.readUInt32LE(16)
  const batchTableLength=b3dm.readUInt32LE(20)
  const batchTableBinaryLength=b3dm.readUInt32LE(24)
  const featureTableOffset=28
  const batchTableOffset=featureTableOffset+featureTableLength+featureTableBinaryLength
  const featureTable=JSON.parse(b3dm.toString('utf8',featureTableOffset,featureTableOffset+featureTableLength)) as {BATCH_LENGTH:number}
  const batchTable=JSON.parse(b3dm.toString('utf8',batchTableOffset,batchTableOffset+batchTableLength)) as {id:string[]}
  const glbOffset=batchTableOffset+batchTableLength+batchTableBinaryLength
  expect(b3dm.toString('ascii',glbOffset,glbOffset+4)).toBe('glTF')
  expect(b3dm.readUInt32LE(glbOffset+8)).toBe(b3dm.length-glbOffset)
  const gltfLength=b3dm.readUInt32LE(glbOffset+12)
  const gltf=JSON.parse(b3dm.toString('utf8',glbOffset+20,glbOffset+20+gltfLength)) as {
   accessors:Array<{count:number}>
   meshes:Array<{primitives:Array<{attributes:Record<string,number>,material:number}>}>
   materials:Array<{pbrMetallicRoughness:{baseColorTexture?:{index:number}}}>
   textures:Array<{sampler:number,source:number}>
   samplers:Array<{magFilter:number,minFilter:number}>
   images:Array<{bufferView:number,mimeType:string}>
   bufferViews:Array<{byteOffset:number,byteLength:number}>
  }
  expect(gltf.accessors[0].count).toBeGreaterThan(0)
  expect(gltf.meshes[0].primitives[0].attributes).toHaveProperty('_BATCHID')
  expect(gltf.meshes[0].primitives[0].attributes).toHaveProperty('TEXCOORD_0')
  expect(gltf.meshes[0].primitives[0].attributes).toHaveProperty('COLOR_0')
  expect(gltf.meshes[0].primitives).toHaveLength(2)
  expect(gltf.materials[0].pbrMetallicRoughness.baseColorTexture).toEqual({index:0})
  expect(gltf.samplers[0]).toMatchObject({magFilter:9729,minFilter:9987})
  expect(gltf.images[0].mimeType).toBe('image/png')
  const imageView=gltf.bufferViews[gltf.images[0].bufferView]
  const binaryOffset=glbOffset+20+gltfLength+8
  expect(b3dm.toString('hex',binaryOffset+imageView.byteOffset,binaryOffset+imageView.byteOffset+8)).toBe('89504e470d0a1a0a')
  expect(batchTable.id).toHaveLength(featureTable.BATCH_LENGTH)
  for(const id of batchTable.id){
   expect(id).toMatch(/^(way|relation)\/\d+$/)
   expect(ids.has(id)).toBe(false)
   ids.add(id)
  }
 }
 expect(ids.size).toBe(623)
 await expect.poll(async()=>Number(await map.getAttribute('data-tile-features'))).toBeGreaterThan(0)
 await expect(page.locator('.map')).toHaveAttribute('data-urban','ready')
 await expect(page.getByTestId('height')).toHaveText('0.11 km')
 await expect(page.getByRole('button',{name:'Restore layout'})).toBeVisible()
 await page.screenshot({path:test.info().outputPath('streamed-city.png')})

 const canvas=page.locator('.canvasHost canvas')
 await canvas.click({position:{x:960,y:620}})
 await expect(page.locator('.selected')).toContainText(/way\/\d+|relation\/\d+/,{timeout:20000})
 await expect(page.locator('.selected')).toContainText('Estimated')
 await expect(page.locator('.selected a')).toHaveAttribute('href',/openstreetmap.org\/(way|relation)\/\d+/)
 await page.screenshot({path:test.info().outputPath('streamed-building-selection.png')})
 await page.getByRole('button',{name:'Clear selection',exact:true}).click()
 await expect(page.locator('.selected')).toHaveCount(0)
 await page.getByRole('button',{name:'Map Layers',exact:true}).click()
 const buildingLayer=page.getByLabel('3D Buildings',{exact:true})
 await buildingLayer.uncheck()
 await expect(map).toHaveAttribute('data-renderer','static')
 await buildingLayer.check()
 await expect(map).toHaveAttribute('data-renderer','streamed')
 await page.getByLabel('3D Buildings opacity').fill('55')
 await page.getByLabel('3D Buildings opacity').fill('100')
 await page.getByRole('button',{name:'City View',exact:true}).click()
 await page.getByLabel('Camera preset').selectOption({label:'Street Perspective'})
 await expect(page.getByTestId('height')).toHaveText('4.4 m')
 await page.screenshot({path:test.info().outputPath('streamed-street-level.png')})

 await page.getByRole('button',{name:'Measure distance',exact:true}).click()
 await canvas.click({position:{x:720,y:430}})
 await canvas.click({position:{x:960,y:420}})
 await expect(page.locator('.info')).toContainText('Segment 1')
 await expect(map).toHaveAttribute('data-renderer','streamed')

 await page.goto('/settings')
 await page.getByLabel('Developer performance overlay').check()
 await page.goto('/workspace/demo')
 await page.getByRole('button',{name:'Explore Patia in 3D',exact:true}).click()
 await expect(map).toHaveAttribute('data-renderer','streamed',{timeout:60000})
 await expect(page.locator('.perf')).toContainText(/\d+ FPS/, {timeout:30000})
 await page.screenshot({path:test.info().outputPath('performance-diagnostics.png')})
 expect(errors).toEqual([])
})

test('falls back to static buildings if the tileset manifest fails',async({page})=>{
 await page.setViewportSize({width:1920,height:1080})
 await page.route('**/tiles/patia/tileset.json',route=>route.abort())
 await page.goto('/workspace/demo')
 await page.getByRole('button',{name:'Explore Patia in 3D',exact:true}).click()
 await expect(page.locator('.map')).toHaveAttribute('data-renderer','static')
 await expect(page.getByRole('button',{name:'Retry 3D Tiles'})).toBeVisible()
 await expect(page.getByTestId('height')).toHaveText('0.11 km')
 const restore=page.getByRole('button',{name:'Restore layout',exact:true})
 if(await restore.isVisible()) await restore.click()
 await expect(page.getByText(/623 buildings loaded/)).toBeVisible()
 await page.screenshot({path:test.info().outputPath('static-fallback.png')})
 await page.unroute('**/tiles/patia/tileset.json')
 await page.getByRole('button',{name:'Retry 3D Tiles'}).click()
 await expect(page.locator('.map')).toHaveAttribute('data-renderer','streamed')
 await expect(page.getByRole('button',{name:'Retry 3D Tiles'})).toHaveCount(0)
})

test('automatic quality reduces resolution under sustained frame pressure',async({page})=>{
 test.setTimeout(120000)
 await page.setViewportSize({width:1920,height:1080})
 await page.goto('/settings')
 await page.getByLabel('Graphics quality').selectOption('Automatic')
 await page.getByLabel('Developer performance overlay').check()
 await page.goto('/workspace/demo')
 await page.getByRole('button',{name:'Explore Patia in 3D',exact:true}).click()
 const map=page.locator('.map')
 await expect(map).toHaveAttribute('data-renderer','streamed',{timeout:60000})
 const live=page.getByRole('button',{name:'Live City controls',exact:true})
 if(await live.count())await live.click()
 else await page.getByRole('button',{name:'Live City',exact:true}).click()
 await page.getByLabel('Enable traffic').check()
 await page.getByLabel('Traffic density').selectOption('Normal')
 await expect(page.getByTestId('fleet-count')).toHaveText('50',{timeout:60000})
 const session=await page.context().newCDPSession(page)
 await session.send('Emulation.setCPUThrottlingRate',{rate:8})
 await expect(page.locator('.perf')).toContainText('Auto 0.85',{timeout:60000})
 await expect(page.locator('.perf')).toContainText('Scale 0.85')
 for(let i=0;i<4;i++){
  await page.waitForTimeout(500)
  await expect(page.locator('.perf')).toContainText('Auto 0.85')
  await expect(page.locator('.perf')).toContainText('Scale 0.85')
 }
 await page.goto('/settings')
 await expect(page.getByLabel('Graphics quality')).toHaveValue('Automatic')
 await session.detach()
})
