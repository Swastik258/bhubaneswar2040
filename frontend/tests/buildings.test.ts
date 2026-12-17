import { it, expect } from 'vitest'
import { height, parseBuildings } from '@/features/buildings/patia'
import data from '@/data/patia.json'
import { defaults, schema, initial } from '@/types/model'

it('prioritizes mapped metric and imperial height over floors', () => {
  expect(height({ height: '12.5 m', 'building:levels': 7 }).metres).toBe(12.5)
  expect(height({ height: '30 ft' }).metres).toBeCloseTo(9.144)
  expect(height({ height: '10 feet' }).source).toMatch(/Mapped/)
})
it('rejects malformed or implausible heights and uses deterministic estimates', () => {
  for (const value of ['-1', 'NaN', '12m?', '1001', '0', null]) {
    expect(height({ height: value, 'building:levels': '4', building: 'house' }).metres).toBe(12)
  }
  expect(height({ building: 'house', 'building:levels': '-2' }).metres).toBe(6)
  expect(height({ building: 'office' }).metres).toBe(18)
  expect(height({}).metres).toBe(9)
})
it('keeps closed holes and multipart features once and rejects bad geometry', () => {
  const ring = [
    [0, 0],
    [5, 0],
    [0, 5],
    [0, 0],
  ]
  const hole = [
    [1, 1],
    [1, 2],
    [2, 1],
    [1, 1],
  ]
  const feature = {
    type: 'Feature',
    id: 'relation/2',
    properties: { building: 'yes' },
    geometry: { type: 'MultiPolygon', coordinates: [[ring, hole], [ring.map(([x, y]) => [x + 6, y])]] },
  }
  const features = [
    feature,
    feature,
    ...[
      [],
      ring.slice(1),
      [
        [0, 0],
        [1, 1],
        [2, 2],
        [0, 0],
      ],
      [[181, 0], ...ring],
    ].map((r, i) => ({
      ...feature,
      id: 'way/' + (i + 1),
      geometry: { type: 'Polygon', coordinates: [r] },
    })),
  ]
  const result = parseBuildings({ type: 'FeatureCollection', features })
  expect(result).toHaveLength(1)
  expect(result[0].parts).toEqual(feature.geometry.coordinates)
})
it('processes the local Polygon extract with no mapped heights', () => {
  const buildings = parseBuildings(data)
  expect(buildings).toHaveLength(623)
  expect(buildings.filter((b) => b.source.startsWith('Estimated'))).toHaveLength(623)
})
it('loads older project layers with buildings disabled', () => {
  const layers = { ...defaults(), buildings: undefined }
  const project = {
    id: 'demo',
    name: 'Demo',
    year: 2040,
    description: '',
    camera: null,
    created: '',
    saved: '',
    bookmarks: [],
    recent: [],
    layers,
  }
  expect(
    schema.parse({ version: 1, settings: initial, projects: [project] }).projects[0].layers.buildings
      .visible,
  ).toBe(false)
})
