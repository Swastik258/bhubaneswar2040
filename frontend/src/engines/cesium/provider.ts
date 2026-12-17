import {UrlTemplateImageryProvider,ImageryLayer} from 'cesium'
export type TileState='loading'|'ready'|'error'
export function streets(report:(state:TileState)=>void){
const provider=new UrlTemplateImageryProvider({url:import.meta.env.VITE_TILE_URL||'https://tile.openstreetmap.org/{z}/{x}/{y}.png',maximumLevel:19,enablePickFeatures:false})
// Track decoded images independently from Cesium initialization or an empty tile queue.
const request=provider.requestImage.bind(provider)
let received=false
provider.requestImage=(x,y,level,req)=>{
const pending=request(x,y,level,req)
if(!pending)return
return pending.then(image=>{if(!received&&image){received=true;report('ready')}return image})
}
provider.errorEvent.addEventListener(()=>report('error'))
return new ImageryLayer(provider)
}
