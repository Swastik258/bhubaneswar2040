export function height(tags:Record<string,string>) {
  const raw=tags.height?.trim().match(/^(\d+(?:\.\d+)?)\s*(m|ft)?$/i)
  const metres=raw && Number(raw[1])*(raw[2]?.toLowerCase()==='ft'?0.3048:1)
  if(metres && metres<=1000) return {metres,source:'OSM height'}
  const levels=Number(tags['building:levels'])
  if(levels>0 && levels<200) return {metres:levels*3,source:'Estimated from levels'}
  const defaults:Record<string,number>={apartments:15,commercial:12,house:6,school:9,shed:3,roof:3,hospital:15,hotel:15}
  return {metres:Object.hasOwn(defaults,tags.building)?defaults[tags.building]:9,source:'Estimated by type'}
}
