import {Appearance,BoundingSphere,Cartesian3,Color,ComponentDatatype,Geometry,GeometryAttribute,GeometryAttributes,GeometryInstance,GeometryInstanceAttribute,Primitive,ShadowMode,Intersect,type Viewer} from 'cesium'
import {interpolate} from '@/features/traffic/simulation'
import {degrees,type XY} from '@/features/buildings/streets'
import type {Car,TrafficFlow} from '@/features/traffic/simulation'
import {kinds,type Kind} from '@/types/traffic'
const anchor=Cartesian3.fromDegrees(85.826,20.354)
const east=Cartesian3.normalize(Cartesian3.cross(Cartesian3.UNIT_Z,anchor,new Cartesian3()),new Cartesian3())
const up=Cartesian3.normalize(anchor,new Cartesian3())
const north=Cartesian3.cross(up,east,new Cartesian3())
const axis=(v:Cartesian3)=>'vec3('+[v.x,v.y,v.z].join(',')+')'
const vertexShaderSource=`
in vec3 position3DHigh;
in vec3 position3DLow;
in vec3 localPosition;
in vec3 pigment;
in vec4 part;
in float batchId;
out vec3 v_eye;
out vec3 v_paint;
out vec3 v_glow;
out float v_night;
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){
 vec4 anim=czm_batchTable_animation(batchId);
 if(anim.w<0.){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec4 pose=czm_batchTable_pose(batchId);
 vec4 tint=czm_batchTable_livery(batchId);
 vec3 local=vec3(localPosition.x,-localPosition.z,localPosition.y);
 if(part.x>=4.){
   local-=part.yzw;
   local.xz=turn(-anim.x/max(.2,part.w))*local.xz;
   if(part.x==5.)local.xy=turn(anim.y)*local.xy;
   local+=part.yzw;
 }
 local.xy=turn(pose.w)*local.xy;
 vec4 p=czm_computePosition();
 p.xyz+=pose.xyz+mat3(${axis(east)},${axis(north)},${axis(up)})*local;
 v_eye=(czm_modelViewRelativeToEye*p).xyz;
 gl_Position=czm_modelViewProjectionRelativeToEye*p;
 v_paint=part.x==1.?tint.rgb:pigment;
 if(anim.w>1.5)v_paint=mix(v_paint,vec3(1.,.57,.10),.46);
 v_night=mod(anim.w,2.);
 v_glow=part.x==2.?vec3(1.,.93,.71)*v_night:part.x==3.?vec3(1.,.045,.018)*max(anim.z,.45*v_night):vec3(0.);
}`
const fragmentShaderSource=`
in vec3 v_eye;
in vec3 v_paint;
in vec3 v_glow;
in float v_night;
void main(){
 vec3 n=normalize(cross(dFdx(v_eye),dFdy(v_eye)));
 float daylight=.63+.49*max(0.,dot(n,czm_sunDirectionEC));
 vec3 base=v_paint*mix(daylight,.37,v_night);
 out_FragColor=vec4(base+v_glow,1.);
}`

type Template={points:Float32Array,colors:Float32Array,parts:Float32Array}
type Library=Map<Kind,Template>
let cache:Promise<Library>|undefined
// The local generator writes a single tightly packed non-indexed primitive per type.
export function library(){
 return cache??=fetch('/patia-fleet.glb').then(async r=>{
 if(!r.ok)throw Error('Vehicle library unavailable')
 const data=await r.arrayBuffer(),header=new Uint32Array(data,0,5)
 if(header[0]!==0x46546c67||header[1]!==2)throw Error('Invalid fleet')
 const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(data,20,header[3])))
 const read=(index:number)=>{
 const view=doc.bufferViews[doc.accessors[index].bufferView]
 return new Float32Array(data,28+header[3]+view.byteOffset,view.byteLength/4)
 }
 const meshes:Library=new Map()
 for(const mesh of doc.meshes){
 const a=mesh.primitives[0].attributes
 const name=mesh.name==='Small truck'?'Commercial truck':mesh.name
 const kind=kinds.find(value=>value===name)
 if(!kind)throw Error(`Unknown vehicle model: ${mesh.name}`)
 meshes.set(kind,{points:read(a.POSITION),colors:read(a.COLOR_0),parts:read(a._PART)})
 }
 return meshes
 }).catch(e=>{cache=undefined;throw e})
}
const palette=['#efeadd','#b13227','#20708a','#fbfaff','#34435b','#a5b3b4','#e7b047','#508376','#dce1e5'].map(x=>Color.fromCssColorString(x))
function attr(values:Float32Array,size=3){
 return new GeometryAttribute({values,componentsPerAttribute:size,componentDatatype:ComponentDatatype.FLOAT})
}
function instance(values:number[]){
 return new GeometryInstanceAttribute({value:values,componentsPerAttribute:4,componentDatatype:ComponentDatatype.FLOAT})
}
export function world(point:XY,result=new Cartesian3()){
 const [lon,lat]=degrees(point)
 return Cartesian3.fromDegrees(lon,lat,.045,undefined,result)
}
export function fleet(viewer:Viewer,flow:TrafficFlow,meshes:Library,shadows:boolean){
 const {scene,camera}=viewer
 const scratch=new Cartesian3(),sphere=new BoundingSphere(anchor,7)
 const slots=flow.cars.map((car,i)=>{
 const m=meshes.get(car.kind)!
 const pos=new Float64Array(m.points.length)
 for(let j=0;j<pos.length;j+=3){pos[j]=anchor.x;pos[j+1]=anchor.y;pos[j+2]=anchor.z}
 const attributes=Object.assign(new GeometryAttributes(),{position:new GeometryAttribute({values:pos,componentsPerAttribute:3,componentDatatype:ComponentDatatype.DOUBLE}),localPosition:attr(m.points),pigment:attr(m.colors),part:attr(m.parts,4)})
 const geometry=new Geometry({attributes,boundingSphere:new BoundingSphere(anchor,3600)})
 const paint=palette[(i*7+Math.floor(i/3))%palette.length]
 return new GeometryInstance({geometry,id:car.id,attributes:{pose:instance([0,0,0,0]),animation:instance([0,0,0,-1]),livery:instance([paint.red,paint.green,paint.blue,1])}})
 })
 const primitive:Primitive=scene.primitives.add(new Primitive({geometryInstances:slots,asynchronous:false,compressVertices:false,shadows:shadows?ShadowMode.CAST_ONLY:ShadowMode.DISABLED,appearance:new Appearance({translucent:false,closed:false,vertexShaderSource,fragmentShaderSource,renderState:{depthTest:{enabled:true}}})}))
 let last=0,detailScale=1
 const point:XY=[0,0]
 const records=flow.cars.map(()=>({pose:new Float32Array(4),animation:new Float32Array(4),visible:false}))
 function render(night:boolean,selected?:Car,force=false){
 if(!primitive.ready){scene.requestRender();return}
 const frustum=camera.frustum.computeCullingVolume(camera.positionWC,camera.directionWC,camera.upWC)
 let drawing=false
 const farUpdate=force||Math.abs(flow.time-last)>.12
 if(farUpdate)last=flow.time
 for(let i=0;i<flow.cars.length;i++){
 const c=flow.cars[i],slot=records[i]
 const yaw=interpolate(c,flow.fraction,point)
 world(point,sphere.center)
 const range=Cartesian3.distance(sphere.center,camera.positionWC)
 const visible=!flow.options.hidden.includes(c.kind)&&range<1450*detailScale&&frustum.computeVisibility(sphere)!==Intersect.OUTSIDE
 if(!visible&&!slot.visible)continue
 if(visible&&slot.visible&&range>360*detailScale&&!farUpdate)continue
 drawing=true
 slot.visible=visible
 const a=primitive.getGeometryInstanceAttributes(c.id)
 Cartesian3.subtract(sphere.center,anchor,scratch)
 slot.pose[0]=scratch.x;slot.pose[1]=scratch.y;slot.pose[2]=scratch.z;slot.pose[3]=yaw
 slot.animation[0]=range<140?c.previous+(c.s-c.previous)*flow.fraction*30:0
 slot.animation[1]=c.steer;slot.animation[2]=+c.braking
 slot.animation[3]=visible?Number(night)+(selected===c?2:0):-1
 a.pose=slot.pose;a.animation=slot.animation
 }
 return drawing
 }
 return {
 primitive,render,
 adjust(scale:number){detailScale=Math.max(.5,Math.min(1,scale))},
 setShadows(value:boolean){primitive.shadows=value?ShadowMode.CAST_ONLY:ShadowMode.DISABLED},
 destroy(){scene.primitives.remove(primitive)}
 }
}
