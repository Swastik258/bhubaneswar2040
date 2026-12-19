import type { Building } from './patia'

export type XY = [number, number]
// Local WGS84 radii at Patia, metres per degree. North is positive.
export const project = ([lon, lat]: number[]): XY => [(lon - 85.826) * 104424, (lat - 20.354) * 110708]
export const degrees = ([x, y]: XY): XY => [85.826 + x / 104424, 20.354 + y / 110708]
const widths = new Map(
  Object.entries({
    primary: 14,
    secondary: 10,
    tertiary: 8,
    residential: 5.5,
    living_street: 4,
    service: 4,
    footway: 1.8,
    path: 1.8,
    pedestrian: 3,
    primary_link: 6,
    secondary_link: 5,
  }),
)
type Tags = {
  highway: string
  name?: string
  oneway?: string
  maxspeed?: string
  junction?: string
  layer?: string
  bridge?: string
  tunnel?: string
  width?: string
  lanes?: string
  sidewalk?: string
}
export function width(p: Tags) {
  const value = /^(\d+(?:\.\d+)?)\s*(m|ft)?$/i.exec(p.width?.trim()??'')
  const metres = value ? +value[1] * (value[2]?.toLowerCase() === 'ft' ? 0.3048 : 1) : 0
  if (metres >= 0.5 && metres <= 60) return metres
  const lanes = Number(p.lanes)
  if (Number.isInteger(lanes) && lanes > 0 && lanes <= 12) return lanes * 3.25
  return widths.get(p.highway) ?? 4
}
export type Street = {
  id: string
  points: XY[]
  major: boolean
  path: boolean
  width: number
  kind: string
  lanes: number
  name?: string
  direction?: number
  limit?: number
  level: number
  sidewalk: boolean
}
type Feature = { id: string; properties: Tags; geometry: { type: string; coordinates: number[][] } }
export function streets(features: Feature[]) {
  const result: Street[] = [],
    seen = new Set<string>()
  for (const { id, properties: p, geometry: g } of features) {
    if (
      !p.highway ||
      g.type !== 'LineString' ||
      seen.has(id) ||
      g.coordinates.length < 2 ||
      !g.coordinates.every(([x, y]) => Number.isFinite(x + y) && Math.abs(x) <= 180 && Math.abs(y) <= 90)
    )
      continue
    const points = g.coordinates
      .map(project)
      .filter(([x, y], i, a) => !i || x !== a[i - 1][0] || y !== a[i - 1][1])
    if (points.length < 2) continue
    seen.add(id)
    const oneway = p.oneway?.trim().toLowerCase()
    const level = /^-?\d+$/.test(p.layer?.trim() ?? '')
      ? Number(p.layer)
      : p.bridge && !['no', 'false', '0'].includes(p.bridge.toLowerCase())
        ? 1
        : p.tunnel && !['no', 'false', '0'].includes(p.tunnel.toLowerCase())
          ? -1
          : 0
    const major = ['primary', 'secondary', 'tertiary'].includes(p.highway)
    result.push({
      id,
      points,
      major,
      path: ['footway', 'path', 'pedestrian'].includes(p.highway),
      width: width(p),
      kind: p.highway,
      name: p.name,
      direction:
        oneway === '-1'
          ? -1
          : ['yes', '1', 'true'].includes(oneway ?? '') ||
              (!oneway && p.junction === 'roundabout')
            ? 1
            : undefined,
      limit: /^\d+(\.\d+)?\s*(km\/h|mph)?$/i.test(p.maxspeed ?? '')
        ? parseFloat(p.maxspeed!) * (/mph/i.test(p.maxspeed!) ? 1.609344 : 1)
        : undefined,
      level,
      lanes: /^[1-9]$/.test(p.lanes??'') ? Number(p.lanes) : major ? 2 : 1,
      sidewalk: ['both', 'yes'].includes(p.sidewalk??''),
    })
  }
  // Two opposed centre lines less than one default width apart represent
  // separate carriageways. Keep a paved median between the two ribbons.
  const majors = segments(result.filter((r) => r.major))
  for (const r of result) {
    if (!r.major || r.width !== widths.get(r.kind)) continue
    const paired = majors.some(
      (a) =>
        a.road === r &&
        majors.some((b) => {
          if (b.road.kind !== r.kind || b.road === r || a.dx * b.dx + a.dy * b.dy > -0.95 * a.length * b.length) return false
          const x = a.ax + a.dx * 0.5 - b.ax,
            y = a.ay + a.dy * 0.5 - b.ay,
            t = (x * b.dx + y * b.dy) / b.length
          const separation = Math.abs(x * b.dy - y * b.dx) / b.length
          return t >= 0 && t <= b.length && separation > 6 && separation < r.width
        }),
    )
    if (
      paired &&
      !features.find((f) => f.id === r.id && ('width' in f.properties || 'lanes' in f.properties))
    )
      {
        r.width = Math.max(5.5, r.width / 2)
        if (!features.find((f) => f.id === r.id)?.properties.oneway) r.direction ??= 1
      }
  }
  return result
}
let cached: Promise<Street[]> | undefined
export function loadStreets() {
  return (cached ??= fetch(new URL('../../data/streets.json', import.meta.url))
    .then(async (r) => {
      if (!r.ok) throw Error('Street data unavailable')
      const roads = streets((await r.json()).features)
      if (!roads.length) throw Error('Missing streets')
      return roads
    })
    .catch((e) => {
      cached = undefined
      throw e
    }))
}
export function segments(roads: Street[]) {
  return roads.flatMap((road) =>
    road.points.slice(1).map(([x, y], i) => {
      const [ax, ay] = road.points[i],
        dx = x - ax,
        dy = y - ay,
        length = Math.hypot(dx, dy)
      return { road, ax, ay, dx, dy, length }
    }),
  )
}
// Score actual road positions by nearby buildings on both sides. The second
// target remains on the centreline for the street-level camera.
export function framing(list: Building[], roads: Street[]) {
  const buildings = list.map((b) => project([b.lon, b.lat]))
  let score = -1,
    street = buildings[0],
    heading = 0.4
  for (const { ax, ay, dx, dy, length } of segments(roads.filter((r) => r.major))) {
    for (let t = 0; t < length; t += 16) {
      const x = ax + (dx * t) / length,
        y = ay + (dy * t) / length
      let left = 0,
        right = 0
      for (const [a, b] of buildings) {
        const value = Math.max(0, 1 - ((x - a) ** 2 + (y - b) ** 2) / 22500)
        if (dx * (b - y) > dy * (a - x)) left += value
        else right += value
      }
      const weight = left + right + Math.min(left, right) * 0.65
      if (weight > score) {
        score = weight
        street = [x, y]
        heading = Math.atan2(dx, dy)
      }
    }
  }
  if (Math.cos(heading) < 0) heading += Math.PI
  let best = -1,
    center = street
  for (const [x, y] of buildings) {
    let nearby = 0
    for (const [a, b] of buildings) if ((x - a) ** 2 + (y - b) ** 2 < 10000) nearby++
    const rank = nearby - (score > 0 ? Math.hypot(x - street[0], y - street[1]) * 0.18 : 0)
    if (rank > best) {
      best = rank
      center = [x, y]
    }
  }
  return {
    street,
    heading,
    target: [0.66 * center[0] + 0.34 * street[0], 0.66 * center[1] + 0.34 * street[1]] as XY,
  }
}
