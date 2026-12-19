import * as C from 'cesium'
import {height} from './height'
import type {FeatureCollection} from 'geojson'

export type Info={id:string,name:string,kind:string,metres:number,source:string}
export async function addPatia(viewer:C.Viewer, inspect:(info:Info|null)=>void, signal?:AbortSignal){
  const response=await fetch(new URL('./patia.json',import.meta.url),{signal})
  if(!response.ok) throw Error('Patia data unavailable')
  const data:FeatureCollection=await response.json()
  signal?.throwIfAborted()
  const layers={Buildings:new C.CustomDataSource('Patia buildings'),Roads:new C.CustomDataSource('Patia roads'),Landscape:new C.CustomDataSource('Patia landscape')}
  const index=new Map<C.Entity,Info>()
  const colour=C.Color.fromCssColorString
  function shape(rings:number[][][]){
    const ring=(points:number[][])=>C.Cartesian3.fromDegreesArray(points.flatMap(([x,y])=>[x,y]))
    return new C.PolygonHierarchy(ring(rings[0]),rings.slice(1).map(r=>new C.PolygonHierarchy(ring(r))))
  }
  for(const f of data.features){
    const p=f.properties!, g=f.geometry
    if(g.type==='LineString'){
      const main=['primary','secondary','trunk','tertiary'].includes(p.highway)
      layers.Roads.entities.add({polyline:{positions:C.Cartesian3.fromDegreesArray(g.coordinates.flat()),width:main?4:1.6,material:colour(main?'#f2af61':'#647e8f'),arcType:C.ArcType.GEODESIC}})
      continue
    }
    const parts=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]
    for(const rings of parts){
      const hierarchy=shape(rings)
      if(!p.building){
        layers.Landscape.entities.add({polygon:{hierarchy,height:0,material:colour(p.natural==='water'?'#217997':'#347764')}})
        continue
      }
      const info={id:String(f.id),name:p.name||'Unnamed building',kind:p.building==='yes'?'Unclassified':p.building,...height(p)}
      const tint=info.metres>10?'#72dccc':'#c3d7f1'
      const e=layers.Buildings.entities.add({polygon:{hierarchy,height:0,extrudedHeight:info.metres,material:colour(tint)}})
      index.set(e,info)
    }
  }
  const sources=Object.values(layers)
  const remove=()=>{if(!viewer.isDestroyed())sources.forEach(s=>viewer.dataSources.remove(s,true))}
  await Promise.all(sources.map(s=>viewer.dataSources.add(s)))
  if(signal?.aborted||viewer.isDestroyed()){remove();throw Error('Patia load cancelled')}
  const scene=viewer.scene
  const credit=new C.Credit('<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',true)
  viewer.cesiumWidget.creditDisplay.addStaticCredit(credit)
  const handler=new C.ScreenSpaceEventHandler(scene.canvas)
  let reset=()=>{}
  function select(e?:C.Entity){
    reset()
    reset=()=>{}
    if(e && index.has(e)){
      const poly=e.polygon!, old=poly.material
      poly.material=new C.ColorMaterialProperty(colour('#ff8359'))
      reset=()=>{poly.material=old}
      inspect(index.get(e)!)
    }else inspect(null)
    scene.requestRender()
  }
  handler.setInputAction((event:{position:C.Cartesian2})=>select(scene.pick(event.position)?.id),C.ScreenSpaceEventType.LEFT_CLICK)
  function focus(){
    const target=C.Cartesian3.fromDegrees(85.8265,20.356)
    viewer.camera.flyToBoundingSphere(new C.BoundingSphere(target,1000),{duration:0.7,offset:new C.HeadingPitchRange(0,-0.83,1650)})
  }
  function dispose(){
    if(handler.isDestroyed())return
    handler.destroy()
    if(!viewer.isDestroyed()){
      viewer.cesiumWidget.creditDisplay.removeStaticCredit(credit)
      remove()
      scene.requestRender()
    }
    index.clear()
    signal?.removeEventListener('abort',dispose)
  }
  signal?.addEventListener('abort',dispose,{once:true})
  return {layers,focus,dispose,count:index.size,select}
}
