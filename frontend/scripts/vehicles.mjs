// Original Patia low-poly fleet, CC0-1.0. Run node scripts/vehicles.mjs to regenerate.
// Each mesh uses one material. _PART stores animation ID and wheel pivot.
import {Buffer} from 'node:buffer'
import {URL} from 'node:url'
import {writeFileSync} from 'node:fs'
const doc={asset:{version:'2.0',generator:'Bhubaneswar 2040',copyright:'CC0-1.0'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],buffers:[],bufferViews:[],accessors:[],materials:[{doubleSided:true,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.75}}]}
const chunks=[]
let bytes=0
function buffer(values,n,bounds=false){
 const data=Buffer.from(new Float32Array(values).buffer)
 chunks.push(data)
 const index=doc.bufferViews.push({buffer:0,byteOffset:bytes,byteLength:data.length,target:34962})-1
 bytes+=data.length
 const a={bufferView:index,componentType:5126,count:values.length/n,type:'VEC'+n}
 if(bounds){
 const axes=[0,1,2].map(i=>values.filter((_,j)=>j%3===i))
 a.min=axes.map(axis=>Math.min(...axis));a.max=axes.map(axis=>Math.max(...axis))
 }
 return doc.accessors.push(a)-1
}
function vehicle(name,L,W,H){
 const positions=[],colors=[],parts=[],dark='17202b',glass='264456',paint='ffffff',rim='bdc7cb',rubber='16191e'
 let pivot=[0,0,0]
 function tri(a,b,c,color,k){
 for(const [x,y,z] of [a,b,c]){
 positions.push(x,z,-y)
 colors.push(...color.match(/../g).map(v=>parseInt(v,16)/255))
 parts.push(k,...pivot)
 }
 }
 function face(a,b,c,d,color,k=0){tri(a,b,c,color,k);tri(a,c,d,color,k)}
 function shell(x,y,z,l,w,h,color,k=0,topL=l,topW=w,shift=0){
 function ring(length,width,height,move){
 const a=length/2,b=width/2,s=Math.min(a*.23,b*.22,.18)
 return [[a,b-s],[a-s,b],[-a+s,b],[-a,b-s],[-a,-b+s],[-a+s,-b],[a-s,-b],[a,-b+s]].map(([u,v])=>[x+u+move,y+v,height])
 }
 const base=ring(l,w,z,0),top=ring(topL,topW,z+h,shift)
 for(let i=0;i<8;i++){const j=(i+1)%8;face(base[i],base[j],top[j],top[i],color,k);tri([x+shift,y,z+h],top[i],top[j],color,k)}
 }
 const box=(x,y,z,l,w,h,color,k=0)=>shell(x,y,z,l,w,h,color,k)
 function wheel(x,y,r,t,front){
 const k=front?5:4
 pivot=[x,y,r]
 const point=(i,dy,radius=r)=>[x+Math.sin(i*Math.PI/6)*radius,y+dy,r+Math.cos(i*Math.PI/6)*radius]
 for(let i=0;i<12;i++){
 face(point(i,-t/2),point(i+1,-t/2),point(i+1,t/2),point(i,t/2),rubber,k)
 for(const side of [-t/2,t/2]){
 face(point(i,side),point(i+1,side),point(i+1,side,r*.62),point(i,side,r*.62),rubber,k)
 tri(point(i,side,r*.62),point(i+1,side,r*.62),[x,y+side,r],i%3===0?dark:rim,k)
 }
 }
 pivot=[0,0,0]
 }
 const bike=W<1,auto=name==='Auto-rickshaw',bus=name==='City bus',truck=name==='Small truck',van=name==='Delivery van'
 const r=bus?.49:truck?.38:auto?.24:bike?.29:.31
 for(const sign of [-1,1]){
 const x=sign*L*(bike?.34:bus?.32:.315)
 if(bike||auto&&sign===1)wheel(x,0,r,bike?.12:.17,sign===1)
 else for(const side of [-1,1])wheel(x,side*(W/2-.067),r,bus?.26:.205,sign===1)
 }
 if(bike){
 const cycle=name==='Bicycle'
 shell(0,0,.37,L*.72,cycle?.09:.34,.29,paint,1,L*.68,cycle?.06:.42)
 box(-.21,0,.67,.6,.31,.095,dark)
 box(.51,0,.4,.09,.12,.64,paint,1)
 box(.5,0,1,.09,.67,.07,dark)
 if(name==='Scooter')shell(.47,0,.25,.25,.46,.72,paint,1,.14,.37,.04)
 // Seated rider with helmet and visor.
 shell(-.08,0,.76,.37,.44,.51,paint,1,.34,.49,.11)
 shell(.06,0,1.29,.34,.33,.31,dark,0,.27,.29)
 box(.214,0,1.39,.07,.29,.1,'7da3ae')
 for(const s of [-1,1]){
 box(.24,s*.22,1.04,.51,.102,.115,'815541')
 box(.12,s*.152,.65,.44,.14,.16,'253249')
 box(.28,s*.152,.31,.14,.135,.39,'253249')
 }
 }else if(auto){
 shell(-.07,0,.24,2.31,W,.66,'f3b41d',0,2.16,W,-.06)
 shell(-.14,0,.9,2.17,W,.76,glass,0,1.84,W-.09,-.12)
 shell(-.26,0,1.66,1.96,W,.18,dark,0,1.77,W-.06)
 box(-.97,0,.76,.42,W+.02,.92,dark)
 for(const s of [-1,1])box(.04,s*W*.5,.83,.1,.045,.82,'ffa623')
 }else if(bus||truck||van){
 const cab=truck?1.65:L
 shell(0,0,.37,L,W,.7,bus?'188482':paint,bus?0:1)
 shell((L-cab)/2,0,1.07,cab,W,H-1.19,bus?'f2ad32':paint,bus?0:1,cab-.14,W-.08,-.06)
 box(L/2-.06,0,1.28,.1,W-.25,H-1.75,glass)
 if(truck)box(-.86,0,1,L-1.84,W,1.56,'b8b4a7')
 for(const s of [-1,1]){
 const count=bus?10:1
 for(let i=0;i<count;i++)box(L/2-.69-i*.86,s*(W/2-.025),1.36,bus?.78:.93,.07,H-1.86,glass)
 box(0,s*W/2,.96,L-.2,.032,.14,bus?'f0f2da':'414b52')
 }
 box((L-cab)/2-.06,0,H-.12,cab-.1,W,.12,bus?'eee6ca':paint,bus?0:1)
 if(bus){box(-.35,0,H,3.2,1.46,.18,'b9c2be');box(L/2-.07,0,H-.43,.13,W-.44,.27,'132433')}
 }else{
 const sedan=name==='Sedan'
 shell(0,0,.27,L-.17,W-.11,.17,dark,0,L,W)
 shell(0,0,.44,L,W,.49,paint,1,L-.09,W-.04)
 shell(-.23,0,.93,L*.72,W-.07,H-1.05,glass,0,L*(sedan?.40:.52),W-.31,-.08)
 shell(-.31,0,H-.12,L*(sedan?.41:.53),W-.29,.12,paint,1,L*(sedan?.37:.48),W-.39)
 for(const s of [-1,1]){
 box(-.27,s*(W/2-.09),.93,.092,.127,H-1.04,dark)
 box(.59,s*W/2,.95,.2,.17,.12,dark)
 for(const x of [-.97,.02])box(x,s*W/2,.806,.18,.027,.04,rim)
 }
 if(name==='SUV')for(const s of [-1,1])box(-.32,s*.58,H,1.92,.05,.06,dark)
 }
 for(const sign of [-1,1]){
 const x=sign*(bike?.65:auto?1.119:L/2-.02)
 const z=bike?.77:auto?.59:bus?.74:.64
 for(const side of bike?[0]:[-1,1])box(x,side*W*.329,z,.12,W*.185,.154,sign===1?'f2dfbb':'b01f23',sign===1?2:3)
 if(!bike){box(x,0,z-.18,.105,.38,.106,'ffe49b');if(sign>0)box(x,0,z,.087,W*.34,.17,dark)}
 }
 const attributes={POSITION:buffer(positions,3,true),COLOR_0:buffer(colors,3),_PART:buffer(parts,4)}
 const mesh=doc.meshes.push({name,primitives:[{attributes,material:0}]})-1
 doc.scenes[0].nodes.push(doc.nodes.push({name,mesh,translation:[0,0,mesh*4]})-1)
}
vehicle('Hatchback',3.65,1.65,1.51)
vehicle('Sedan',4.45,1.76,1.49)
vehicle('SUV',4.5,1.86,1.81)
vehicle('Motorcycle',2,.75,1.6)
vehicle('Scooter',1.8,.72,1.6)
vehicle('Auto-rickshaw',2.65,1.34,1.84)
vehicle('City bus',9.2,2.38,3.18)
vehicle('Delivery van',4.6,1.83,2.19)
vehicle('Small truck',5.2,1.96,2.25)
vehicle('Bicycle',1.8,.58,1.6)
doc.buffers.push({byteLength:bytes})
const json=Buffer.from(JSON.stringify(doc))
const padding=Buffer.alloc((4-json.length%4)%4,32)
const size=json.length+padding.length
const words=(...numbers)=>Buffer.from(new Uint32Array(numbers).buffer)
writeFileSync(new URL('../public/patia-fleet.glb',import.meta.url),Buffer.concat([words(0x46546c67,2,28+size+bytes,size,0x4e4f534a),json,padding,words(bytes,0x004e4942),...chunks]))
