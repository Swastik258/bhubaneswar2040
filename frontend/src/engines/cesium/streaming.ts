import {Cesium3DTileFeature,Cesium3DTileset,Color,SceneMode,ShadowMode,type Cesium3DTile,type Viewer} from 'cesium'
import {presets} from '@/features/buildings/resolution'
import type {Settings} from '@/types/model'

export type TileStreamState='loading'|'active'|'inactive'|'ready'|'progress'|'error'
export type FeaturePick={id:string,feature:Cesium3DTileFeature}

export function tileStream(
  viewer: Viewer,
  level: Settings['quality'],
  report: (state: TileStreamState, loadedTiles?: number, featureCount?: number, triangles?: number, error?: string) => void,
) {
  const {scene}=viewer
  let tileset: Cesium3DTileset|undefined
  let enabled=false
  let disposed=false
  let failed=false
  let generation=0
  let activeTiles=0
  let activeFeatures=0
  let activeTriangles=0
  let featureCount=0
  let selectedId:string|undefined
  let opacity=1
  const loaded=new Set<Cesium3DTile>()
  const features=new Map<string,Cesium3DTileFeature>()
  const removeListeners:Array<()=>void>=[]
  const limit=presets[level]
  let pending=false
  let controller:AbortController|undefined
  let detailScale=1

  function configure() {
    if (!tileset) return
    tileset.maximumScreenSpaceError=Math.round(limit.sse/detailScale)
    tileset.cacheBytes=limit.cache*1024*1024
    tileset.maximumCacheOverflowBytes=Math.round(limit.cache*1024*1024*.5)
    tileset.dynamicScreenSpaceError=true
    tileset.dynamicScreenSpaceErrorDensity=.002
    tileset.dynamicScreenSpaceErrorFactor=4
    tileset.dynamicScreenSpaceErrorHeightFalloff=.25
    tileset.cullRequestsWhileMoving=true
    tileset.cullRequestsWhileMovingMultiplier=60
  }

  function style(feature:Cesium3DTileFeature,id:string) {
    feature.color=Color.fromCssColorString(id===selectedId?'#ff823d':'#ffffff').withAlpha(opacity)
  }

  function applyTile(tile:Cesium3DTile) {
    const content=tile.content
    activeTiles=loaded.size
    for(let i=0;i<content.featuresLength;i++){
      const feature=content.getFeature(i)
      const id=feature.getProperty('id')
      if(typeof id!=='string') continue
      features.set(id,feature)
      style(feature,id)
    }
  }

  function removeTileset() {
    for(const remove of removeListeners.splice(0)) remove()
    loaded.clear()
    features.clear()
    activeTiles=0
    activeFeatures=0
    activeTriangles=0
    if(tileset){
      if(scene.primitives.contains(tileset)) scene.primitives.remove(tileset)
      else if(!tileset.isDestroyed()) tileset.destroy()
      tileset=undefined
    }
  }

  function fail(error:string) {
    if(disposed||failed)return
    failed=true
    removeTileset()
    report('error',0,0,0,error)
    scene.requestRender()
  }

  async function load() {
    if(tileset||disposed||failed||pending)return
    pending=true
    controller=new AbortController()
    const token=++generation
    report('loading',0,0,0)
    let created:Cesium3DTileset|undefined
    try {
      const metadata=await fetch('/tiles/patia/metadata.json',{signal:controller.signal}).then(response=>{
        if(!response.ok) throw Error(`Tile metadata request failed (${response.status})`)
        return response.json() as Promise<{featureCount?:number}>
      })
      if(disposed||token!==generation)return
      featureCount=metadata.featureCount??0
      if(featureCount!==623) throw Error(`Expected 623 building features; found ${featureCount}`)
      created=await Cesium3DTileset.fromUrl('/tiles/patia/tileset.json',{
        show:false,
        maximumScreenSpaceError:limit.sse,
        cacheBytes:limit.cache*1024*1024,
        maximumCacheOverflowBytes:limit.cache*1024*1024*.5,
        shadows:ShadowMode.CAST_ONLY,
        dynamicScreenSpaceError:true,
        dynamicScreenSpaceErrorDensity:.002,
        dynamicScreenSpaceErrorFactor:4,
        dynamicScreenSpaceErrorHeightFalloff:.25,
        cullRequestsWhileMoving:true,
        cullRequestsWhileMovingMultiplier:60,
        foveatedScreenSpaceError:true,
        foveatedTimeDelay:.15,
        preloadWhenHidden:false,
        skipLevelOfDetail:false,
      })
      if(disposed||token!==generation){
        created.destroy()
        return
      }
      tileset=created
      configure()
      removeListeners.push(viewer.camera.moveEnd.addEventListener(()=>{
        if(!tileset||!enabled)return
        tileset.trimLoadedTiles()
        scene.requestRender()
      }))
      removeListeners.push(tileset.tileLoad.addEventListener((tile:Cesium3DTile)=>{
        if(disposed||!tileset)return
        if(loaded.has(tile))return
        loaded.add(tile)
        activeFeatures+=tile.content.featuresLength
        activeTriangles+=tile.content.trianglesLength
        applyTile(tile)
        report('progress',activeTiles,activeFeatures,activeTriangles)
      }))
      removeListeners.push(tileset.tileUnload.addEventListener((tile:Cesium3DTile)=>{
        if(!loaded.delete(tile))return
        activeFeatures-=tile.content.featuresLength
        activeTriangles-=tile.content.trianglesLength
        for(let i=0;i<tile.content.featuresLength;i++){
          const feature=tile.content.getFeature(i)
          const id=feature.getProperty('id')
          if(typeof id==='string'&&features.get(id)===feature) features.delete(id)
        }
        activeTiles=loaded.size
        if(!disposed) report('progress',activeTiles,activeFeatures,activeTriangles)
      }))
      removeListeners.push(tileset.tileFailed.addEventListener((event:{url:string,message:string})=>{
        queueMicrotask(()=>{if(token===generation)fail(`Tile load failed: ${event.message} (${event.url})`)})
      }))
      const complete=()=>{
        if(disposed||!enabled||failed)return
        report('ready',activeTiles,activeFeatures,activeTriangles)
      }
      removeListeners.push(tileset.initialTilesLoaded.addEventListener(complete))
      removeListeners.push(tileset.allTilesLoaded.addEventListener(complete))
      report('active',activeTiles,activeFeatures,activeTriangles)
      scene.primitives.add(tileset)
      tileset.show=enabled
      scene.requestRender()
    } catch(error) {
      if(created&&created!==tileset&&!created.isDestroyed()) created.destroy()
      if(disposed||token!==generation)return
      console.warn('Patia 3D Tiles unavailable; using the static fallback',error)
      fail(error instanceof Error?error.message:String(error))
    } finally {
      if(token===generation)pending=false
    }
  }

  function update(next:boolean) {
    const wasEnabled=enabled
    enabled=next&&scene.mode===SceneMode.SCENE3D
    if(!enabled&&wasEnabled){
      ++generation
      controller?.abort()
      pending=false
      removeTileset()
      report('inactive',0,0,0)
    }
    if(enabled&&!wasEnabled&&failed)failed=false
    if(enabled)void load()
    if(tileset)tileset.show=enabled
    scene.requestRender()
  }

  function select(id:string|undefined) {
    if(selectedId===id)return
    const previous=selectedId
    selectedId=id
    if(previous){
      const feature=features.get(previous)
      if(feature)style(feature,previous)
    }
    if(id){
      const feature=features.get(id)
      if(feature)style(feature,id)
    }
    scene.requestRender()
  }

  function pick(value:unknown):FeaturePick|undefined {
    if(!(value instanceof Cesium3DTileFeature)||value.tileset!==tileset)return
    const id=value.getProperty('id')
    return typeof id==='string'?{id,feature:value}:undefined
  }

  function setOpacity(value:number) {
    if(opacity===value)return
    opacity=value
    for(const [id,feature] of features)style(feature,id)
    scene.requestRender()
  }

  function adjust(scale:number) {
    detailScale=Math.max(.5,Math.min(1,scale))
    configure()
    scene.requestRender()
  }

  function destroy() {
    disposed=true
    controller?.abort()
    ++generation
    removeTileset()
  }

  function status() {
    return `${activeTiles} loaded tiles · ${activeFeatures}/${featureCount} loaded features · ${activeTriangles} loaded triangles · cache ${limit.cache} MB`
  }

  return {update,destroy,adjust,select,pick,setOpacity,status,retry(){
    if(enabled&&failed){failed=false;void load()}
  }}
}
