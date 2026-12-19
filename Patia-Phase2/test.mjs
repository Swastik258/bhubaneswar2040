import test from 'node:test'
import assert from 'node:assert/strict'
import {height} from './height.ts'
import data from './patia.json' with {type:'json'}
test('mapped metres override levels',()=>assert.equal(height({height:'12 m','building:levels':'2'}).metres,12))
test('level estimate',()=>assert.equal(height({'building:levels':'3'}).source,'Estimated from levels'))
test('invalid height',()=>assert.equal(height({height:'-8',building:'house'}).metres,6))
test('Patia polygons',()=>{
 const b=data.features.filter(f=>f.properties.building)
 assert.equal(b.length,623)
 for(const f of b){
 const parts=f.geometry.type==='MultiPolygon'?f.geometry.coordinates:[f.geometry.coordinates]
 for(const rings of parts)for(const r of rings)assert.deepEqual(r[0],r.at(-1))
 }
})
