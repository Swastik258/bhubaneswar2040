import assert from 'node:assert/strict'
import console from 'node:console'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

function files(root) {
  return readdirSync(root,{recursive:true}).filter(name=>statSync(join(root,name)).isFile())
}
const copy=(source,target)=>{
  const all=files(source)
  for(const name of all){
    assert.ok(readFileSync(join(source,name)).equals(readFileSync(join(target,name))),name)
  }
  return all.length
}
let count=0
for(const group of ['Workers','Assets','Widgets','ThirdParty']){
  count+=copy('node_modules/cesium/Build/Cesium/'+group,'dist/cesium/'+group)
}
console.log('Verified Cesium files',count,'public files',copy('public','dist'),'datasets',copy('src/data','dist/data'))
assert.equal(readFileSync('dist/patia-fleet.glb').toString('ascii',0,4),'glTF')
const manifest=JSON.parse(readFileSync('dist/tiles/patia/tileset.json','utf8'))
assert.equal(manifest.root.children.length,13)
for(const tile of manifest.root.children){
  const buf=readFileSync(join('dist/tiles/patia',tile.content.uri))
  assert.equal(buf.toString('ascii',0,4),'b3dm')
  assert.equal(buf.readUInt32LE(8),buf.length)
}
const scripts=files('dist/assets').filter(name=>name.endsWith('.js'))
assert.ok(scripts.some(name=>name.startsWith('planting.worker-')))
for(const name of scripts){
  const text=readFileSync(join('dist/assets',name),'utf8')
  // Report filenames alone to keep credentials out of build logs.
  const forbidden=/eyJ[\w-]{20,}\.[\w-]+\.[\w-]+|AKIA[A-Z0-9]{16}|[A-Za-z]:\\\\(?:Users|Citybuilder)\\\\|https?:\/\/(?:localhost|127\.0\.0\.1):\d+/
  assert.ok(!forbidden.test(text),'Review unexpected local URL, filesystem path or key pattern in '+name)
}
console.log('Checked fleet, tiles, worker and',scripts.length,'application scripts')
