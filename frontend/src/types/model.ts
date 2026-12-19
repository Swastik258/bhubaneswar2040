import {trafficSchema,trafficDefaults} from './traffic'
import {z} from 'zod'
export const point=z.object({lat:z.number().min(-90).max(90),lon:z.number().min(-180).max(180)})
export type Point=z.infer<typeof point>
export const view=point.extend({height:z.number().min(1).max(100000000),heading:z.number(),pitch:z.number(),roll:z.number(),mode:z.enum(['2D','3D'])})
export type View=z.infer<typeof view>
export const home:View={lat:20.2961,lon:85.8245,height:24500,heading:0,pitch:-Math.PI/2,roll:0,mode:'3D'}
export const layers={base:'Base map',buildings:'3D Buildings',landmarks:'Landmark markers',saved:'Saved locations',grid:'Coordinate grid',measure:'Measurements'}
export type Layer=keyof typeof layers
const layer=z.object({visible:z.boolean(),opacity:z.number().min(0).max(1)})
const layerSet=z.strictObject({base:layer,buildings:layer.default({visible:false,opacity:1}),landmarks:layer,saved:layer,grid:layer,measure:layer})
export const defaults=():z.infer<typeof layerSet>=>Object.fromEntries(Object.keys(layers).map(id=>[id,{visible:id!=='grid'&&id!=='buildings',opacity:id==='grid'?.55:1}])) as z.infer<typeof layerSet>
const title=z.string().trim().min(1).max(100)
const bookmark=view.extend({id:z.string(),name:title,created:z.string()})
export type Bookmark=z.infer<typeof bookmark>
export const place=point.extend({name:z.string()})
export type Place=z.infer<typeof place>
export const times=['Morning','Afternoon','Golden Hour','Evening','Night'] as const
const visualSchema=z.object({
 city:z.boolean().default(false), materials:z.boolean().default(true), windows:z.boolean().default(true),
 roofs:z.boolean().default(true),variation:z.boolean().default(false),shadows:z.boolean().default(false),
 lighting:z.enum(times).default('Golden Hour'),intensity:z.number().min(.5).max(1.4).default(1),
 landscaping:z.boolean().default(true),muted:z.boolean().default(false),markers:z.boolean().default(false)
})
export type Visual=z.infer<typeof visualSchema>
export const visualDefaults=()=>visualSchema.parse({})
const project=z.object({traffic:trafficSchema.default(trafficDefaults),visual:visualSchema.default(visualDefaults),id:z.string(),name:title,description:z.string(),year:z.number().int().min(2026).max(2050),created:z.string(),saved:z.string(),camera:view.nullable(),bookmarks:bookmark.array(),recent:place.array(),layers:layerSet})
export type Project=z.infer<typeof project>
export type Details=Pick<Project,'name'|'description'|'year'>
const settings=z.object({guideSeen:z.boolean().default(false),theme:z.enum(['Dark','Light','System']),quality:z.enum(['Automatic','Performance','Low','Medium','High','Native']),units:z.enum(['km','m']),left:z.boolean(),right:z.boolean(),perf:z.boolean(),home:view})
export type Settings=z.infer<typeof settings>
export const initial:Settings={guideSeen:false,theme:'Dark',quality:'Medium',units:'km',left:true,right:true,perf:false,home}
export const schema=z.object({version:z.literal(1),projects:project.array(),settings})
export type Data=z.infer<typeof schema>
