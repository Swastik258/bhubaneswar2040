import {Cesium3DTileset,SceneMode,type Viewer} from 'cesium'
import type {Settings} from '@/types/model'

export type TileStreamState='loading'|'ready'|'error'

export function tileStream(
  viewer: Viewer,
  level: Settings['quality'],
  report: (state: TileStreamState, loadedTiles?: number, featureCount?: number) => void,
) {
  const {scene}=viewer
  let tileset: Cesium3DTileset|undefined
  let enabled=false
  let disposed=false
  let loadGeneration=0
  let metadataPromise: Promise<number>|undefined

  function configure() {
    if (!tileset) return
    const limits={Low:{sse:12,memory:96},Medium:{sse:9,memory:192},High:{sse:6,memory:384},Automatic:{sse:9,memory:192}}
    const limit=limits[level]
    tileset.maximumScreenSpaceError=limit.sse
    tileset.cacheBytes=limit.memory*1024*1024
    tileset.maximumCacheOverflowBytes=Math.round(limit.memory*1024*1024*.5)
    tileset.dynamicScreenSpaceError=true
    tileset.dynamicScreenSpaceErrorDensity=.002
    tileset.dynamicScreenSpaceErrorFactor=4
    tileset.dynamicScreenSpaceErrorHeightFalloff=.25
    tileset.cullRequestsWhileMoving=true
    tileset.cullRequestsWhileMovingMultiplier=60
  }

  async function load() {
    if (tileset||disposed) return
    const token=++loadGeneration
    report('loading')
    try {
      tileset=await Cesium3DTileset.fromUrl('/tiles/patia/tileset.json',{
        maximumScreenSpaceError:level==='Low'?12:level==='High'?6:9,
        cacheBytes:(level==='Low'?96:level==='High'?384:192)*1024*1024,
        maximumCacheOverflowBytes:(level==='Low'?48:level==='High'?192:96)*1024*1024,
        dynamicScreenSpaceError:true,
        dynamicScreenSpaceErrorDensity:.002,
        dynamicScreenSpaceErrorFactor:4,
        dynamicScreenSpaceErrorHeightFalloff:.25,
        cullRequestsWhileMoving:true,
        cullRequestsWhileMovingMultiplier:60,
        preloadWhenHidden:false,
        skipLevelOfDetail:false,
      })
      if(disposed||token!==loadGeneration)return
      tileset.show=enabled
      configure()
      scene.primitives.add(tileset)
      metadataPromise??=fetch('/tiles/patia/metadata.json').then(r=>{
        if(!r.ok)throw Error('Tile metadata unavailable')
        return r.json().then((value:{featureCount?:number})=>value.featureCount??623)
      })
      const featureCount=await metadataPromise
      if(disposed||token!==loadGeneration)return
      tileset.allTilesLoaded.addEventListener(()=>{
        if(disposed||!enabled)return
        report('ready',undefined,featureCount)
      })
      scene.requestRender()
    } catch(error) {
      if(disposed||token!==loadGeneration)return
      console.warn('Patia 3D Tiles unavailable; using the static fallback',error)
      tileset=undefined
      report('error')
    }
  }

  function update(next: boolean) {
    const changed=enabled!==next
    enabled=next&&scene.mode===SceneMode.SCENE3D
    if(enabled)void load()
    if(tileset&&changed)tileset.show=enabled
    scene.requestRender()
  }

  function destroy() {
    disposed=true
    ++loadGeneration
    if(tileset){
      scene.primitives.remove(tileset)
      tileset.destroy()
      tileset=undefined
    }
  }

  function hide() {
    if(tileset) tileset.show=false
  }

  return {update,destroy,adjust:configure,hide}
}
