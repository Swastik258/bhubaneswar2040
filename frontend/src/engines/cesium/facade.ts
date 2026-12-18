import {
  Cartesian3,
  ComponentDatatype,
  GeometryAttribute,
  Material,
  PerInstanceColorAppearance,
  PolygonGeometry,
} from 'cesium'
import { atlas, design, grid } from '@/features/buildings/design'
import type { Building } from '@/features/buildings/patia'

// Cesium 1.138 emits each wall as two triangles (UL, LL, UR), (UR, LL, LR).
// Roof vertices have geodetic normals and keep the negative face sentinel.
export function decorate(polygon: PolygonGeometry, b: Building, height: number) {
  const mesh = PolygonGeometry.createGeometry(polygon)!
  const { indices, attributes } = mesh
  if (!indices) throw Error('Missing extrusion indices')
  const xyz = attributes.position!.values,
    norm = attributes.normal!.values
  const count = xyz.length / 3
  const face = new Float32Array(count * 4),
    style = new Float32Array(count * 4)
  const origin = pos(0),
    up = Cartesian3.normalize(origin, new Cartesian3())
  const east = Cartesian3.normalize(
    Cartesian3.cross(Cartesian3.UNIT_Z, up, new Cartesian3()),
    new Cartesian3(),
  )
  const north = Cartesian3.cross(up, east, new Cartesian3())
  const { row, seed, metal } = design(b)
  function pos(i: number) {
    return new Cartesian3(xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2])
  }
  for (let i = 0; i < count; i++) {
    const local = Cartesian3.subtract(pos(i), origin, new Cartesian3())
    face.set([Cartesian3.dot(local, east), Cartesian3.dot(local, north), 0, -1], i * 4)
    style.set([row, seed % 4, metal ? 1 : 0, seed % 997], i * 4)
  }
  const rim: number[] = [],
    rimIndices: number[] = []
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      p = pos(a)
    if (Math.abs(Cartesian3.dot(p, new Cartesian3(norm[3 * a], norm[3 * a + 1], norm[3 * a + 2]))) > 3e6)
      continue
    const bottom = indices[i + 1],
      right = indices[i + 2],
      corner = indices[i + 5]
    const width = Cartesian3.distance(p, pos(right))
    const { bays, floors } = grid(width, height, row)
    face.set([0, floors, floors, bays], 4 * a)
    face.set([0, 0, floors, bays], 4 * bottom)
    face.set([bays, floors, floors, bays], 4 * right)
    face.set([bays, 0, floors, bays], 4 * corner)
    // A narrow top coping follows the actual outer and courtyard edges.
    const base = count + rim.length / 3
    const inward = Cartesian3.multiplyByScalar(
      new Cartesian3(norm[a * 3], norm[a * 3 + 1], norm[a * 3 + 2]),
      -0.27,
      new Cartesian3(),
    )
    for (const point of [p, pos(right)]) {
      const top = Cartesian3.add(
        point,
        Cartesian3.multiplyByScalar(up, 0.085, new Cartesian3()),
        new Cartesian3(),
      )
      const inside = Cartesian3.add(top, inward, new Cartesian3())
      rim.push(top.x, top.y, top.z, inside.x, inside.y, inside.z)
    }
    rimIndices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3)
    i += 3
  }
  const attr = (values: Float32Array) =>
    new GeometryAttribute({
      values,
      componentDatatype: ComponentDatatype.FLOAT,
      componentsPerAttribute: 4,
    })
  const total = count + rim.length / 3
  Object.assign(mesh, {
    indices:
      total > 65535
        ? new Uint32Array([...indices, ...rimIndices])
        : new Uint16Array([...indices, ...rimIndices]),
  })
  attributes.position!.values = new Float64Array([...xyz, ...rim])
  const normals = new Float32Array(total * 3),
    faces = new Float32Array(total * 4),
    styles = new Float32Array(total * 4)
  normals.set(norm)
  faces.set(face)
  styles.set(style)
  for (let i = count; i < total; i++) {
    normals.set([up.x, up.y, up.z], 3 * i)
    faces[4 * i + 3] = -2
    styles.set(style.subarray(0, 4), 4 * i)
  }
  attributes.normal!.values = normals
  Object.assign(attributes, { facadeUV: attr(faces), buildingStyle: attr(styles) })
  return mesh
}
const vertex = `
in vec3 position3DHigh;
in vec3 position3DLow;
in vec3 normal;
in vec4 color;
in float batchId;
in vec4 facadeUV;
in vec4 buildingStyle;
out vec4 v_face;
out vec4 v_style;
out vec4 v_color;
out vec3 v_positionEC;
out vec3 v_normalEC;
void main(){
 vec4 p=czm_computePosition();
 v_positionEC=(czm_modelViewRelativeToEye*p).xyz;
 v_normalEC=czm_normal*normal;
 v_face=facadeUV; v_style=buildingStyle; v_color=color;
 gl_Position=czm_modelViewProjectionRelativeToEye*p;
}`
const source = `
in vec4 v_face;
in vec4 v_style;
in vec4 v_color;
in vec3 v_positionEC;
in vec3 v_normalEC;
vec4 architecture(){
 vec3 wall=v_color.rgb;
 float seed=v_style.w;
 float night=step(3.5,period);
 float sun=max(0.,dot(normalize(v_normalEC),czm_sunDirectionEC));
 vec3 lightColor=period<0.5?vec3(1.,.92,.80):period<1.5?vec3(1.,.98,.93):vec3(1.,.68,.40);
 vec3 light=mix(vec3(.55,.59,.66)+lightColor*sun*.56,vec3(.16,.22,.36),night)*strength;
 float detail=1.-smoothstep(355.,1020.,length(v_positionEC));
 vec3 emission=vec3(0.);
 if(v_face.w<0.){
   vec3 roof=mix(mix(wall,vec3(.74,.71,.65),.72)*.86,vec3(.49,.55,.59),v_style.z);
   float seam=step(.956,fract(v_face.x*.51))*v_style.z;
   roof*=1.-detail*(.095*seam+.018*sin(v_face.x*1.8)*sin(v_face.y*2.4));
   wall=mix(wall,roof*(.94+.12*fract(seed*.173)),roofDetail);
 }else{
   vec2 tile=fract(v_face.xy);
   float rnd=fract(sin(dot(floor(v_face.xy),vec2(17.1,43.3))+seed)*4375.);
   wall*=mix(.71,1.,smoothstep(0.,1.1,v_face.y));
   if(detail>0. && glazing>.5 && v_face.w>.5){
     vec2 uv=(vec2(v_style.y,7.-v_style.x)+clamp(tile,.007,.993))/vec2(4.,8.);
     vec3 mask=texture(facadeAtlas,uv).rgb;
     vec3 glass=mix(vec3(.035,.10,.145),vec3(.35,.54,.62),.42*rnd+.53*tile.y);
     vec3 finish=wall*mask.r+glass*mask.g+vec3(.16,.45,.63)*mask.b;
     // Recessed entry and corner trim. Decorative only, never used as GIS metadata.
     if(v_face.y<1. && floor(v_face.x)==floor(v_face.w*.5) && v_style.x!=6. && abs(tile.x-.5)<.205 && tile.y<.79){
       finish=tile.y>.73||abs(tile.x-.5)>.175?wall*.62:mix(vec3(.16,.11,.08),vec3(.32,.21,.13),tile.y);
       mask.g=0.;
     }
     if(min(v_face.x,v_face.w-v_face.x)<.05)finish*=.80;
     wall=mix(wall,finish,detail);
     emission=vec3(1.,.71,.37)*mask.g*night*step(.54,rnd)*(.45+.5*rnd)*detail;
   }
   float edge=v_face.z-v_face.y;
   if(roofDetail>.5 && edge<.096)wall*=edge<.058?1.12:.53;
 }
 vec3 lit=wall*light+emission;
 if(roofDetail>.5 && v_face.w< -1.5)lit=wall*light*1.34;
 if(roofDetail<.5 && v_face.w< -1.5)discard;
 return vec4(mix(lit,mix(vec3(.77,.79,.80),vec3(.09,.13,.20),night),smoothstep(300.,2000.,length(v_positionEC))*.47),v_color.a);
}`
export function facadeMaterial(high: boolean) {
  // Cesium deep-clones cached Fabric templates when a project reopens.
  // Bind the canvas only on the live instance, never in the template.
  const material = new Material({
    translucent: false,
    fabric: {
      type: high ? 'PatiaHigh' : 'PatiaMedium',
      uniforms: {
        facadeAtlas: Material.DefaultImageId,
        period: 1,
        glazing: 1,
        roofDetail: 1,
        strength: 1,
      },
      source,
    },
  })
  material.uniforms.facadeAtlas = atlas(high)
  return material
}
export function appearance(translucent: boolean, material?: Material) {
  const basic = new PerInstanceColorAppearance({
    translucent,
    closed: true,
    ...(material
      ? {
          vertexShaderSource: vertex,
          fragmentShaderSource: 'void main(){out_FragColor=architecture();}',
        }
      : {}),
  })
  if (material) {
    basic.material = material
    basic.isTranslucent = () => translucent
  }
  return basic
}
