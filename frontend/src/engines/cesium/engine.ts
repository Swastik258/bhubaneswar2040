import {Viewer,SceneMode,Cartesian3,Cartesian2,Math as C,Color,PointPrimitiveCollection,TerrainProvider,ScreenSpaceEventType,GridImageryProvider,ImageryLayer,EllipsoidTerrainProvider,MapMode2D,KeyboardEventModifier,CameraEventType} from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import {streets,type TileState} from './provider'
import {home,type View,type Settings,type Place,type Point,type Project} from '@/types/model'
import {landmarks} from '@/features/city-explorer/search'

import {Material,JulianDate,ShadowMode} from 'cesium'
import {localSun,quality} from '@/features/buildings/design'
import {buildingLayer,type Orbit} from './buildings'
import type {Building,LoadState} from '@/features/buildings/patia'
export type Drawing='distance'|'area'|null
export type SceneData={visual:Project['visual'],building:Building|null,layers:Project['layers'],bookmarks:Project['bookmarks'],points:Point[],measuring:boolean,tool:Drawing,selection:Place|null}
export interface Callbacks{
orbit:(state:Orbit)=>void
building:(b:Building)=>void
status:(s:LoadState)=>void
view:(value:View,save:boolean)=>void
choose:(p:Place)=>void
cursor:(value:Point)=>void
tiles:(value:TileState)=>void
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
animation:false,timeline:false,infoBox:false,selectionIndicator:false,homeButton:false,fullscreenButton:false,sceneModePicker:false,navigationHelpButton:false,geocoder:false,baseLayerPicker:false,baseLayer:false,skyBox:false,skyAtmosphere:false,shadows:false,terrainProvider:new EllipsoidTerrainProvider(),sceneMode:initial.mode==='2D'?SceneMode.SCENE2D:SceneMode.SCENE3D,mapMode2D:MapMode2D.ROTATE,requestRenderMode:true,maximumRenderTimeChange:Infinity,msaaSamples:1,showRenderLoopErrors:false
})
const {scene,camera,imageryLayers}=viewer
const controller=scene.screenSpaceCameraController
controller.maximumZoomDistance=40000000
controller.minimumZoomDistance=40
controller.tiltEventTypes=[CameraEventType.MIDDLE_DRAG,CameraEventType.PINCH,{eventType:CameraEventType.LEFT_DRAG,modifier:KeyboardEventModifier.CTRL}]
scene.globe.showGroundAtmosphere=false
scene.globe.baseColor=Color.fromCssColorString('#233146')
scene.globe.maximumScreenSpaceError=prefs.quality==='Low'?3:2
scene.globe.preloadAncestors=false
scene.globe.preloadSiblings=false
scene.postProcessStages.fxaa.enabled=false
scene.backgroundColor=Color.fromCssColorString('#0b1018')
viewer.screenSpaceEventHandler.removeInputAction(ScreenSpaceEventType.LEFT_DOUBLE_CLICK)
const scales={Low:.7,Medium:.9,High:1.35,Automatic:1}
function resize(){
viewer.resolutionScale=Math.min(devicePixelRatio,scales[prefs.quality])
viewer.resize();scene.requestRender()
}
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
const buildings=buildingLayer(viewer,cb.status,prefs.quality,cb.orbit)
viewer.clock.shouldAnimate=false
scene.shadowMap.softShadows=true
scene.shadowMap.darkness=.61
scene.shadowMap.size=prefs.quality==='High'?2048:1024
scene.shadowMap.maximumDistance=1800
const groundMaterial=new Material({fabric:{type:'PatiaGround',uniforms:{tone:new Color()},source:`
czm_material czm_getMaterial(czm_materialInput inputData){
 czm_material m=czm_getDefaultMaterial(inputData);
 vec2 p=inputData.st*240000.;
 m.diffuse=tone.rgb*(.98+.017*sin(p.x)*cos(p.y)+.012*sin(5.*p.x+3.*p.y));
 m.alpha=tone.a;
 return m;
}`}})
function environment(v:Project['visual']){
 const {city,lighting,muted}=v
 viewer.clock.currentTime=JulianDate.fromDate(localSun(city?lighting:'Afternoon'))
 const shadow=quality(prefs.quality,v).shadow
 scene.shadowMap.enabled=shadow
 scene.globe.shadows=shadow?ShadowMode.RECEIVE_ONLY:ShadowMode.DISABLED
 scene.backgroundColor=Color.fromCssColorString(city?({Morning:'#ded6c9',Afternoon:'#b8cedc',Evening:'#eab390',Night:'#0b1325'})[lighting]:'#0b1018')
 scene.globe.material=city?groundMaterial:undefined
 const ground=Color.fromCssColorString(({Morning:'#b5afa1',Afternoon:'#b7b4aa',Evening:'#9f8878',Night:'#252e40'})[lighting])
 Color.multiplyByScalar(ground,.8+.2*v.intensity,ground)
 ground.alpha=muted?.72:1
 groundMaterial.uniforms.tone=ground
}
let data:SceneData
function draw(next:SceneData){
if(data?.visual!==next.visual)environment(next.visual)
data=next
buildings.update(data.layers.buildings,data.building,data.visual)
const {layers,bookmarks,selection,points,tool}=data
base.show=layers.base.visible&&(!data.visual.city||data.visual.muted);base.alpha=layers.base.opacity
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
if(!p)return
const place=!data?.measuring&&scene.pick(xy)?.id
const building=buildings.pick(place)
if(building)return cb.building(building)
cb.choose(place?.name?place:{...p,name:'Map point'})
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
const failed=scene.renderError.addEventListener((_,error)=>{console.error(error);cb.failure()})
let last=0,frames=0,start=0
const stats=scene.postRender.addEventListener(()=>{
if(!prefs.perf)return
const time=performance.now()
if(time-last>400){start=time;frames=0}
last=time;frames++
if(time-start>=500){
const ms=(time-start)/(frames-1)
cb.stats(Math.round(1000/ms)+' FPS · '+ms.toFixed(1)+' ms · '+scene.drawingBufferWidth+'×'+scene.drawingBufferHeight+' · '+viewer.entities.values.length+' entities · '+dots.length+' points')
frames=1;start=time
}
})
return {draw,view,go,buildings,
reset:()=>go({...home,mode:view().mode}),
mode:()=>{
const current=view()
const center=ground(new Cartesian2(scene.canvas.clientWidth/2,scene.canvas.clientHeight/2))
go({...current,...center,mode:current.mode==='3D'?'2D':'3D',pitch:home.pitch,roll:0},0)
},
zoom:(factor:number)=>go({...view(),height:C.clamp(view().height*factor,50,39000000)},.32),
north:()=>go({...view(),heading:0,roll:0},.4),
retry:()=>{imageryLayers.remove(base);base=baseMap();draw(data)},
screenshot:()=>{
const off=scene.postRender.addEventListener(()=>{
off()
const canvas=document.createElement('canvas')
canvas.width=scene.canvas.width;canvas.height=scene.canvas.height
const ctx=canvas.getContext('2d')!
ctx.drawImage(scene.canvas,0,0)
ctx.fillStyle='#101827';ctx.fillRect(0,canvas.height-23,219,23)
ctx.fillStyle='white';ctx.font='12px sans-serif';ctx.fillText('© OpenStreetMap contributors',8,canvas.height-7)
const a=document.createElement('a');a.href=canvas.toDataURL();a.download='bhubaneswar.png';a.click()
})
scene.requestRender()
},
destroy(){
  generation++
  observer.disconnect()
  buildings.destroy()
  scene.globe.material=undefined;groundMaterial.destroy()
  events.destroy()
  changed();stopped();stats();failed()
  const canvas=scene.canvas
  const context=canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')
  viewer.destroy()
  releaseEllipsoidBuffers(canvas)
  context?.loseContext()
}
}
}
export type Engine=ReturnType<typeof createMap>
