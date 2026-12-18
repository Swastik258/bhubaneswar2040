import { it, expect } from 'vitest'
import { streets, width, project, degrees, framing } from '@/features/buildings/streets'
import { planting } from '@/features/buildings/planting'
import { parseBuildings } from '@/features/buildings/patia'
import { design, grid, localSun } from '@/features/buildings/design'
import { ribbon } from '@/engines/cesium/urban'
import ways from '@/data/streets.json'
import footprints from '@/data/patia.json'
const roads = streets(ways.features)
const buildings = parseBuildings(footprints)

it('preserves highway IDs, coordinates and valid widths', () => {
  expect(roads).toHaveLength(707)
  expect(new Set(roads.map((r) => r.id)).size).toBe(707)
  expect(degrees(roads[0].points[0])).toEqual(ways.features[0].geometry.coordinates[0])
  expect(width({ highway: 'residential', width: '6.1 m', lanes: '3' })).toBe(6.1)
  expect(width({ highway: 'primary', lanes: '2' })).toBe(6.5)
  expect(width({ highway: 'primary', width: 'bad' })).toBe(14)
  expect(width({ highway: 'footway' })).toBe(1.8)
  expect(roads.filter((r) => r.kind === 'primary').every((r) => r.width === 7)).toBe(true)
  const [quad] = ribbon(
    [
      [0, 0],
      [3, 4],
    ],
    8,
  )
  expect(Math.hypot(quad[0][0] - quad[1][0], quad[0][1] - quad[1][1])).toBeCloseTo(8)
})
it('frames a street inside a dense mapped cluster', () => {
  const { street, target } = framing(buildings, roads)
  expect(Math.hypot(target[0] - street[0], target[1] - street[1])).toBeLessThan(45)
  const near = buildings.filter((b) => {
    const [x, y] = project([b.lon, b.lat])
    return Math.hypot(x - target[0], y - target[1]) < 110
  })
  expect(near.length).toBeGreaterThan(40)
  expect(localSun('Golden Hour').toISOString()).toContain('T10:30')
  expect(grid(13, 9, design(near[0]).row)).toMatchObject({ floors: 3, bays: 4 })
})
it('limits illustrative street planting and keeps deterministic density by preset', () => {
  const low = planting(roads, buildings, 'Low'),
    medium = planting(roads, buildings, 'Medium'),
    high = planting(roads, buildings, 'High')
  console.info('Patia canopy counts', low.length, medium.length, high.length)
  expect(low.length).toBeGreaterThan(0)
  expect(medium.length).toBeGreaterThan(low.length)
  expect(high.length).toBeGreaterThan(medium.length)
  expect(planting(roads, buildings, 'Low')).toEqual(low)
})
