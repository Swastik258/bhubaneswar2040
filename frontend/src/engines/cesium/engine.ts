import {Viewer,SceneMode,Cartesian3,Cartesian2,Math as C,Color,PointPrimitiveCollection,TerrainProvider,ScreenSpaceEventType,GridImageryProvider,ImageryLayer,EllipsoidTerrainProvider,MapMode2D,KeyboardEventModifier,CameraEventType} from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import {streets,type TileState} from './provider'
import {home,type View,type Settings,type Place,type Point,type Project} from '@/types/model'
import {landmarks} from '@/features/city-explorer/search'

import {urbanLayer} from './urban'
import {JulianDate,ShadowMode} from 'cesium'
import {AdaptiveQuality,presets,renderScale} from '@/features/buildings/resolution'
import {localSun,quality} from '@/features/buildings/design'
import {buildingLayer,type Orbit} from './buildings'
import type {Building,LoadState} from '@/features/buildings/patia'
import {trafficLayer} from './traffic'
import type {Live,Traffic} from '@/types/traffic'
import {tileStream} from './streaming'
export type Drawing='distance'|'area'|null
export type SceneData={traffic:Traffic,visual:Project['visual'],building:Building|null,layers:Project['layers'],bookmarks:Project['bookmarks'],points:Point[],measuring:boolean,tool:Drawing,selection:Place|null}
export interface Callbacks{
live:(live:Live)=>void
vehicle:()=>void
orbit:(state:Orbit)=>void
building:(b:Building)=>void
status:(s:LoadState)=>void
view:(value:View,save:boolean)=>void
choose:(p:Place)=>void
cursor:(value:Point)=>void
tiles:(value:TileState)=>void
renderer:(mode:'static'|'streamed',tiles:number,features:number,triangles:number,fallback?:boolean)=>void
stats:(info:string)=>void
failure:()=>void
}
const position=(p:Point)=>Cartesian3.fromDegrees(p.lon,p.lat)
const degrees=(p:{longitude:number,latitude:number})=>({lat:C.toDegrees(p.latitude),lon:C.toDegrees(C.negativePiToPi(p.longitude))})
// Cesium 1.138 shares ellipsoid mesh indices across viewers. Its per-context
// buffer cache can keep every previous canvas alive after Viewer.destroy().
// Guard the private cache shape and only evict entries owned by this canvas.
function releaseEllipsoidBuffers(canvas: HTMLCanvasElement) {
  type BufferEntry = { _gl?: WebGLRenderingContext }
  type Grid = { indices?: { indexBuffers?: Record<string, BufferEntry> } }
  const terrain = TerrainProvider as typeof TerrainProvider & {
    getRegularGridAndSkirtIndicesAndEdgeIndices?: (width: number, height: number) => Grid
  }
  // EllipsoidTerrainProvider uses 16x16 tiles. TerrainFillMesh also builds
  // 9x9 placeholders during camera moves while detailed tiles are pending.
  for (const size of [16, 9]) {
    const grid = terrain.getRegularGridAndSkirtIndicesAndEdgeIndices?.(size, size)
    const buffers = grid?.indices?.indexBuffers
    if (!buffers) continue
    for (const [id, buffer] of Object.entries(buffers)) {
      if (buffer?._gl?.canvas === canvas) delete buffers[id]
    }
  }
}

export function createMap(container:HTMLDivElement,initial:View,prefs:Settings,cb:Callbacks){
const viewer=new Viewer(container,{
animation:false,timeline:false,infoBox:false,selectionIndicator:false,homeButton:false,fullscreenButton:false,sceneModePicker:false,navigationHelpButton:false,geocoder:false,baseLayerPicker:false,baseLayer:false,skyBox:false,shadows:false,terrainProvider:new EllipsoidTerrainProvider(),sceneMode:initial.mode==='2D'?SceneMode.SCENE2D:SceneMode.SCENE3D,mapMode2D:MapMode2D.ROTATE,requestRenderMode:true,maximumRenderTimeChange:Infinity,orderIndependentTranslucency:prefs.quality==='High'||prefs.quality==='Native',
useBrowserRecommendedResolution:false,msaaSamples:presets[prefs.quality].samples,showRenderLoopErrors:false
})
const {scene,camera,imageryLayers}=viewer
const controller=scene.screenSpaceCameraController
controller.maximumZoomDistance=40000000
controller.minimumZoomDistance=4
controller.enableCollisionDetection=true
controller.tiltEventTypes=[CameraEventType.MIDDLE_DRAG,CameraEventType.PINCH,{eventType:CameraEventType.LEFT_DRAG,modifier:KeyboardEventModifier.CTRL}]
scene.globe.showGroundAtmosphere=false
scene.globe.baseColor=Color.fromCssColorString('#233146')
scene.globe.maximumScreenSpaceError=prefs.quality==='Low'?3:2
scene.globe.tileCacheSize=64
scene.globe.preloadAncestors=false
scene.globe.preloadSiblings=false
scene.postProcessStages.fxaa.enabled=false
scene.backgroundColor=Color.fromCssColorString('#0b1018')
viewer.screenSpaceEventHandler.removeInputAction(ScreenSpaceEventType.LEFT_DOUBLE_CLICK)
const adaptive = new AdaptiveQuality()
let requestedScale: number = presets[prefs.quality].scale
function resize(){
viewer.resolutionScale=renderScale(requestedScale,container.clientWidth,container.clientHeight,window.devicePixelRatio)
viewer.resize();scene.requestRender()
}
window.addEventListener('resize',resize)
const observer=new ResizeObserver(resize)
observer.observe(container);resize()
let generation=0
function baseMap(){
const token=++generation
cb.tiles('loading')
const layer=streets(status=>{if(token===generation)cb.tiles(status)})
imageryLayers.add(layer,0);return layer
}
let base=baseMap()
const grid=new ImageryLayer(new GridImageryProvider({cells:4,color:Color.CYAN,glowWidth:0,backgroundColor:Color.TRANSPARENT}))
imageryLayers.add(grid)
const dots=scene.primitives.add(new PointPrimitiveCollection()) as PointPrimitiveCollection
const buildings=buildingLayer(viewer,status=>{cb.status(status);if(typeof status==='number')urban.retry()},prefs.quality,cb.orbit)
viewer.clock.shouldAnimate=false
scene.shadowMap.softShadows=true
scene.shadowMap.darkness=.61
scene.shadowMap.size=prefs.quality==='High'||prefs.quality==='Native'?2048:1024
scene.shadowMap.maximumDistance=1800
const urban=urbanLayer(viewer,prefs.quality)
const traffic=trafficLayer(viewer,cb.live,cb.vehicle,prefs.quality)
const streaming=tileStream(viewer,prefs.quality,(state,tiles=0,features=0,triangles=0,error)=>{
  if (state==='error') {
    buildings.fallback()
    console.warn('Using static Patia buildings after tile failure',error)
  }
  cb.renderer(features>0?'streamed':'static',tiles,features,triangles,state==='error')
})
function environment(v:Project['visual']){
 const {city,lighting}=v
 if(scene.skyAtmosphere)scene.skyAtmosphere.show=city&&lighting!=='Night'
 scene.fog.enabled=city
 scene.fog.density=.00013
 scene.globe.maximumScreenSpaceError=city?(prefs.quality==='Low'?2.5:quality(prefs.quality,v).high?1.3:1.7):(prefs.quality==='Low'?3:2)
 urban.update(v)
 viewer.clock.currentTime=JulianDate.fromDate(localSun(city?lighting:'Afternoon'))
 const shadow=quality(prefs.quality,v).shadow
 scene.shadowMap.enabled=shadow
 scene.globe.shadows=shadow?ShadowMode.RECEIVE_ONLY:ShadowMode.DISABLED
 scene.backgroundColor=Color.fromCssColorString(city?({Morning:'#ded6c9',Afternoon:'#b8cedc','Golden Hour':'#f4c38d',Evening:'#eab390',Night:'#0b1325'})[lighting]:'#0b1018')
 base.saturation=city?.36:1
 base.brightness=city?(lighting==='Night'?.32:.8):1
}
let data:SceneData
function draw(next:SceneData){
if(data?.visual!==next.visual)environment(next.visual)
if(data?.traffic!==next.traffic||data?.visual!==next.visual)traffic.update(next.traffic,next.visual)
data=next
const {city,windows,materials,roofs,variation,intensity}=data.visual
// The offline facades are baked. Edited materials use the local shader instead.
const stream=data.layers.buildings.visible&&data.layers.buildings.opacity>0&&city&&windows&&materials&&roofs&&!variation&&intensity===1&&scene.mode===SceneMode.SCENE3D
if(!stream)streaming.update(false)
buildings.setStreamingRequested(stream)
buildings.update(data.layers.buildings,data.building,data.visual)
if(stream)streaming.update(true)
streaming.select(data.building?.id)
streaming.setOpacity(data.layers.buildings.opacity)
const {layers,bookmarks,selection,points,tool}=data
base.show=layers.base.visible||data.visual.city;base.alpha=data.visual.city?.78:layers.base.opacity
grid.show=layers.grid.visible;grid.alpha=layers.grid.opacity
dots.removeAll()
function dot(p:Point,id:Place|undefined,color:string,size:number,opacity:number){
if(opacity===0)return
dots.add({position:position(p),id,pixelSize:size,color:Color.fromCssColorString(color).withAlpha(opacity),outlineWidth:2,outlineColor:Color.WHITE.withAlpha(opacity),disableDepthTestDistance:Infinity})
}
if(layers.landmarks.visible&&(!data.visual.city||data.visual.markers))landmarks.forEach(l=>dot(l,l,'#7343e7',11,layers.landmarks.opacity))
if(layers.saved.visible)bookmarks.forEach(l=>dot(l,l,'#f59e0b',14,layers.saved.opacity))
if(selection)dot(selection,selection,'#087eff',19,1)
viewer.entities.removeAll()
if(layers.measure.visible&&points.length){
const opacity=layers.measure.opacity
points.forEach(p=>dot(p,undefined,'#0369a1',10,opacity))
const coords=points.map(position)
if(tool==='area'&&coords.length>=3){
viewer.entities.add({polygon:{hierarchy:coords,material:Color.DEEPSKYBLUE.withAlpha(.32*opacity)}})
coords.push(coords[0])
}
if(coords.length>1)viewer.entities.add({polyline:{positions:coords,width:4,material:Color.fromCssColorString('#0369a1').withAlpha(opacity)}})
}
scene.requestRender()
}
function view():View{
const p=camera.positionCartographic
return {...degrees(p),height:Math.max(1,p.height),heading:camera.heading||0,pitch:camera.pitch||0,roll:camera.roll||0,mode:scene.mode===SceneMode.SCENE2D?'2D':'3D'}
}
function go(v:View,duration=.95){
traffic.stopFollow()
buildings.stop()
camera.cancelFlight()
if(v.mode!==view().mode){
if(v.mode==='2D')scene.morphTo2D(0);else scene.morphTo3D(0)
buildings.sync()
}
const options={destination:Cartesian3.fromDegrees(v.lon,v.lat,v.height),orientation:{heading:v.heading,pitch:v.pitch,roll:v.roll}}
if(duration)camera.flyTo({...options,duration})
else {camera.setView(options);cb.view(view(),true)}
scene.requestRender()
}
go(initial,0)
const ground=(xy:Cartesian2)=>{
const cart=camera.pickEllipsoid(xy,scene.globe.ellipsoid)
return cart?degrees(scene.globe.ellipsoid.cartesianToCartographic(cart)):null
}
const events=viewer.screenSpaceEventHandler
let lastPointer=0, lastCamera=0
events.setInputAction(({endPosition}:{endPosition:Cartesian2})=>{
if(performance.now()-lastPointer<85)return
lastPointer=performance.now()
const p=ground(endPosition);if(p)cb.cursor(p)
},ScreenSpaceEventType.MOUSE_MOVE)
events.setInputAction(({position:xy}:{position:Cartesian2})=>{
const p=ground(xy)
const picked=!data?.measuring?scene.pick(xy):undefined
const place=picked?.id
if(!data?.measuring&&traffic.pick(place))return
traffic.clear()
const feature=streaming.pick(picked)
if(feature){
streaming.select(feature.id)
const tiled=buildings.tile(feature.id)
if(tiled)return cb.building(tiled)
if(p)cb.choose({...p,name:'Map point'})
return
}
streaming.select(undefined)
const building=buildings.pick(place)
if(building)return cb.building(building)
if(p)cb.choose(place?.name?place:{...p,name:'Map point'})
},ScreenSpaceEventType.LEFT_CLICK)
events.setInputAction(({position:xy}:{position:Cartesian2})=>{
const p=ground(xy)
if(p&&!data?.measuring)go({...home,...p,mode:view().mode,height:Math.max(50,view().height*.45)})
},ScreenSpaceEventType.LEFT_DOUBLE_CLICK)
camera.percentageChanged=.002
const changed=camera.changed.addEventListener(()=>{
if(performance.now()-lastCamera<100)return
lastCamera=performance.now();cb.view(view(),false)
})
const stopped=camera.moveEnd.addEventListener(()=>cb.view(view(),true))
const lost=()=>cb.failure()
scene.canvas.addEventListener('webglcontextlost',lost)
const failed=scene.renderError.addEventListener((_,error)=>{console.error(error);cb.failure()})
let last=0,frames=0,start=0
const stats=scene.postRender.addEventListener(()=>{
const time=performance.now()
if(!last||time-last>=500){last=time;start=time;frames=0}
const frameMs=time-last
last=time
if(prefs.quality==='Automatic'){
const step=adaptive.sample(time,frameMs)
if(step){
  if(step.scale===requestedScale){
    urban.adjust(step.detail);traffic.adjust(step.detail);streaming.adjust(step.detail)
  }else{
    requestedScale=step.scale;resize()
  }
}
}
frames++
if(time-start>=500&&frames>1){
const ms=(time-start)/(frames-1)
if(prefs.perf)cb.stats(Math.round(1000/ms)+' FPS · '+ms.toFixed(1)+' ms · '+scene.drawingBufferWidth+'×'+scene.drawingBufferHeight+' · Scale '+viewer.resolutionScale.toFixed(2)+(prefs.quality==='Automatic'?' · Auto '+requestedScale:'')+' · '+viewer.entities.values.length+' entities · DPR '+window.devicePixelRatio+' · '+streaming.status()+' · sim '+traffic.updateDuration().toFixed(2)+' ms/tick')
frames=1;start=time
}
})
return {draw,view,go,buildings,traffic,
retryStream:()=>{buildings.retryStream();streaming.retry()},
retryStreets:()=>urban.retry(),
reset:()=>go({...home,mode:view().mode}),
mode:()=>{
const current=view()
const center=ground(new Cartesian2(scene.canvas.clientWidth/2,scene.canvas.clientHeight/2))
go({...current,...center,mode:current.mode==='3D'?'2D':'3D',pitch:home.pitch,roll:0},0)
},
zoom:(factor:number)=>go({...view(),height:C.clamp(view().height*factor,4,39000000)},.32),
north:()=>go({...view(),heading:0,roll:0},.4),
retry:()=>{imageryLayers.remove(base);base=baseMap();environment(data.visual);draw(data)},
screenshot:()=>{
const off=scene.postRender.addEventListener(()=>{
off()
const canvas=document.createElement('canvas')
canvas.width=scene.canvas.width;canvas.height=scene.canvas.height
const ctx=canvas.getContext('2d')!
ctx.drawImage(scene.canvas,0,0)
ctx.fillStyle='#101827';ctx.fillRect(0,canvas.height-37,233,37)
ctx.fillStyle='white';ctx.font='12px sans-serif';ctx.fillText('© OpenStreetMap contributors',8,canvas.height-21)
ctx.fillText('www.openstreetmap.org/copyright',8,canvas.height-6)
const a=document.createElement('a');a.href=canvas.toDataURL();a.download='bhubaneswar.png';a.click()
})
scene.requestRender()
},
destroy(){
  generation++
  observer.disconnect()
  window.removeEventListener('resize',resize)
  traffic.destroy()
  streaming.destroy()
  buildings.destroy()
  urban.destroy()
  scene.canvas.removeEventListener('webglcontextlost',lost)
  events.destroy()
  changed();stopped();stats();failed()
  const canvas=scene.canvas
  const gl=canvas.getContext('webgl2')
  const context=gl&&!gl.isContextLost()?gl.getExtension('WEBGL_lose_context'):null
  viewer.destroy()
  releaseEllipsoidBuffers(canvas)
  context?.loseContext()
}
}
}
export type Engine=ReturnType<typeof createMap>
