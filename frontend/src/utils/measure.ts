import {Geodesic} from 'geographiclib-geodesic'
import type {Point} from '@/types/model'
export function measure(points:Point[]){
const earth=Geodesic.WGS84
const polygon=earth.Polygon(false)
const segments:number[]=[]
points.forEach(({lat,lon},i)=>{
polygon.AddPoint(lat,lon)
if(i){const prev=points[i-1];segments.push(earth.Inverse(prev.lat,prev.lon,lat,lon).s12!)}
})
return {segments,total:segments.reduce((sum,n)=>sum+n,0),area:points.length<3?0:Math.abs(polygon.Compute(false,true).area!)}
}
