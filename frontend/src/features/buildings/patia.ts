import { z } from 'zod'
const defaults = new Map(
  Object.entries({
    house: 6,
    residential: 9,
    apartments: 15,
    commercial: 12,
    office: 18,
    hospital: 15,
    school: 9,
    industrial: 8,
    warehouse: 8,
  }),
)
type Tags = Record<string, unknown>
export function height(tags: Tags) {
  const levels = String(tags['building:levels']).trim()
  const floors = /^\d+$/.test(levels) && +levels > 0 && +levels < 200 ? +levels : null
  const raw = String(tags.height)
    .trim()
    .match(/^(\d+(?:\.\d+)?)\s*(m|metres?|meters?|ft|feet|foot|')?$/i)
  const metres = raw && Number(raw[1]) * (/^(ft|feet|foot|')$/i.test(raw[2]) ? 0.3048 : 1)
  if (metres && metres <= 1000) return { metres, floors, source: 'Mapped OSM height' }
  if (floors) return { metres: floors * 3, floors, source: 'Estimated · 3 m per floor' }
  const category = defaults.get(String(tags.building))
  return {
    metres: category ?? 9,
    floors,
    source: category ? 'Estimated · category' : 'Estimated · fallback',
  }
}

const position = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]).rest(z.number())
const polygon = position.array().min(4).array().min(1)
const feature = z.object({
  type: z.literal('Feature'),
  id: z.string().regex(/^(way|relation)\/[1-9]\d*$/),
  properties: z
    .object({ building: z.string().trim().min(1), name: z.string().optional() })
    .passthrough(),
  geometry: z.discriminatedUnion('type', [
    z.object({ type: z.literal('Polygon'), coordinates: polygon }),
    z.object({ type: z.literal('MultiPolygon'), coordinates: polygon.array().min(1) }),
  ]),
})
type XY = z.infer<typeof position>
const cross = (a: XY, b: XY, c: XY) => (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
function validRing(r: XY[]) {
  const [x, y] = r[0],
    end = r[r.length - 1]
  if (x !== end[0] || y !== end[1]) return false
  let area = 0
  for (let i = 1; i < r.length; i++) {
    const a = r[i - 1],
      b = r[i]
    if (a[0] === b[0] && a[1] === b[1]) return false
    area += cross(r[0], a, b)
    for (let j = i + 2; j < r.length; j++) {
      if (i === 1 && j === r.length - 1) continue
      const c = r[j - 1],
        d = r[j]
      if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return false
    }
  }
  return Math.abs(area) > 1e-15
}
export function parseBuildings(input: unknown) {
  const { features } = z
    .object({ type: z.literal('FeatureCollection'), features: z.unknown().array() })
    .parse(input)
  const seen = new Set<string>()
  return features.flatMap((item) => {
    const result = feature.safeParse(item)
    if (!result.success) return []
    const { id, properties: p, geometry: g } = result.data
    if (seen.has(id) || p.building === 'no') return []
    const parts = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
    if (!parts.every((part) => part.every(validRing))) return []
    seen.add(id)
    const points = parts.flatMap((part) => part[0])
    const bounds = (axis: number) => {
      const values = points.map((v) => v[axis])
      return (Math.min(...values) + Math.max(...values)) / 2
    }
    return [
      {
        id,
        parts,
        lon: bounds(0),
        lat: bounds(1),
        name: p.name?.trim() || 'Unnamed building',
        kind: p.building === 'yes' ? 'Unclassified' : p.building,
        roof:typeof p['roof:material']==='string'?p['roof:material']:undefined,
        ...height(p),
      },
    ]
  })
}
export type Building = ReturnType<typeof parseBuildings>[number]
export type LoadState = 'idle' | 'loading' | 'error' | number
let cached: Promise<Building[]> | undefined
export function loadBuildings() {
  return (cached ??= fetch(new URL('../../data/patia.json', import.meta.url))
    .then(async (response) => {
      if (!response.ok) throw Error('Patia unavailable')
      const buildings = parseBuildings(await response.json())
      if (!buildings.length) throw Error('No valid footprints')
      return buildings
    })
    .catch((error) => {
      cached = undefined
      throw error
    }))
}
