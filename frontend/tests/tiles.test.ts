import {parseBuildings} from '@/features/buildings/patia'
import footprints from '@/data/patia.json'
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

it('matches every batch entry and its height provenance to a unique source footprint',()=>{
 const source=new Map(parseBuildings(footprints).map(b=>[b.id,b]))
 for(const file of readdirSync(tiles).filter(name=>name.endsWith('.b3dm'))){
  const bytes=readFileSync(resolve(tiles,file))
  const start=28+bytes.readUInt32LE(12)+bytes.readUInt32LE(16)
  const end=start+bytes.readUInt32LE(20)
  expect(end%8).toBe(0)
  const table=JSON.parse(bytes.toString('utf8',start,end))
  for(const [index,id] of table.id.entries()){
    const b=source.get(id)
    expect(b).toBeDefined()
    expect(table.height[index]).toBe(b!.metres)
    expect(table.heightSource[index]).toBe(b!.source)
    expect(table.name[index]||'Unnamed building').toBe(b!.name)
    source.delete(id)
  }
 }
 expect(source.size).toBe(0)
})

it('does not silently remove the static fallback when tiles are unavailable',()=>{
 expect(existsSync(resolve(process.cwd(),'src/data/patia.json'))).toBe(true)
 expect(existsSync(resolve(process.cwd(),'src/data/streets.json'))).toBe(true)
})
