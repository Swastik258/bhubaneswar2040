import landmarks from '@/data/landmarks.json'
import {point,type Place} from '@/types/model'
export {landmarks}
export function coordinates(query:string):Place|null{
const match=query.trim().match(/^([+-]?(?:\d+\.?\d*|\.\d+))(?:\s*,\s*|\s+)([+-]?(?:\d+\.?\d*|\.\d+))$/)
if(!match)return null
const result=point.safeParse({lat:Number(match[1]),lon:Number(match[2])})
return result.success?{name:query.trim(),...result.data}:null
}
export function search(query:string,saved:Place[]=[]):Place[]{
const coord=coordinates(query)
if(coord)return [coord]
const q=query.toLowerCase().trim()
return [...saved,...landmarks].filter(l=>l.name.toLowerCase().includes(q))
}
export const format=({lat,lon}:Place|{lat:number,lon:number})=>lat.toFixed(5)+', '+lon.toFixed(5)
