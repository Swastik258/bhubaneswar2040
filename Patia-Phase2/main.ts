import * as C from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import {addPatia} from './patia'
const el=(id:string)=>document.getElementById(id)!
async function start(){
 const v=new C.Viewer('map',{baseLayer:false,animation:false,timeline:false,baseLayerPicker:false,geocoder:false,sceneModePicker:false,selectionIndicator:false,infoBox:false,homeButton:false,navigationHelpButton:false,fullscreenButton:false,requestRenderMode:true})
 v.scene.globe.baseColor=C.Color.fromCssColorString('#152b38')
 v.scene.globe.showGroundAtmosphere=false
 const layer=await addPatia(v,i=>{el('detail').textContent=i?[i.name,i.kind,i.id,i.metres+' m · '+i.source].join('\n'):'Select a building to inspect it.'})
 el('status').textContent=layer.count+' building shapes · OSM extract'
 for(const [key,source] of Object.entries(layer.layers)){
   if(!source.entities.values.length)continue
   const row=document.createElement('label'),box=document.createElement('input')
   box.type='checkbox'
   box.checked=true
   box.onchange=()=>{source.show=box.checked;layer.select()}
   row.append(box,key+' · '+source.entities.values.length)
   el('layers').append(row)
 }
 el('reset').onclick=layer.focus
 el('mode').onclick=()=>{
   const flat=v.scene.mode===C.SceneMode.SCENE2D
   if(flat)v.scene.morphTo3D(0)
   else v.scene.morphTo2D(0)
   el('mode').textContent=flat?'2D':'3D'
   layer.focus()
 }
 layer.focus()
}
start().catch(e=>{el('status').textContent=String(e);console.error(e)})
