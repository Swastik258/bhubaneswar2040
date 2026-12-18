import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {expect,it} from 'vitest'

const tiles=resolve(process.cwd(),'public/tiles/patia')

it('ships a valid hierarchical Patia 3D Tiles manifest',()=>{
 const manifest=JSON.parse(readFileSync(resolve(tiles,'tileset.json'),'utf8'))
 expect(manifest.asset.version).toBe('1.1')
 expect(manifest.asset.extras.source).toBe('OpenStreetMap')
 expect(manifest.root.refine).toBe('REPLACE')
 expect(manifest.root.children.length).toBeGreaterThan(1)
 expect(manifest.root.children.every((tile:{boundingVolume:{region?:number[]}})=>tile.boundingVolume.region?.length===6)).toBe(true)
})

it('ships one B3DM for every tile and preserves 623 source features',()=>{
 const metadata=JSON.parse(readFileSync(resolve(tiles,'metadata.json'),'utf8'))
 const files=readdirSync(tiles).filter(name=>name.endsWith('.b3dm'))
 expect(metadata.featureCount).toBe(623)
 expect(metadata.tileCount).toBe(files.length)
 for(const name of files){
  const content=readFileSync(resolve(tiles,name))
  expect(content.subarray(0,4).toString('ascii')).toBe('b3dm')
  expect(content.readUInt32LE(4)).toBe(1)
  expect(content.readUInt32LE(8)).toBe(content.length)
 }
})

it('does not silently remove the static fallback when tiles are unavailable',()=>{
 expect(existsSync(resolve(process.cwd(),'src/data/patia.json'))).toBe(true)
 expect(existsSync(resolve(process.cwd(),'src/data/streets.json'))).toBe(true)
})
