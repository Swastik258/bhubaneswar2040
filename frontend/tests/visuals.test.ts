import { it, expect } from 'vitest'
import { design, renderedHeight, grid, quality, localSun } from '@/features/buildings/design'
import { parseBuildings } from '@/features/buildings/patia'
import { visualDefaults, schema, initial, defaults } from '@/types/model'
import data from '@/data/patia.json'
import { Cartesian3, PolygonGeometry, PolygonHierarchy, PerInstanceColorAppearance } from 'cesium'
import { decorate } from '@/engines/cesium/facade'

const buildings = parseBuildings(data)
it('uses stable neutral variants and distinct mapped category rows', () => {
  const b = buildings[0]
  expect(design(b)).toEqual(design({ ...b }))
  expect(
    ['yes', 'residential', 'office', 'apartments', 'hospital', 'school', 'warehouse'].map(
      (kind) => design({ ...b, kind }).row,
    ),
  ).toEqual([0, 1, 2, 3, 4, 5, 6])
  expect(design({ ...b, roof: 'metal' }).metal).toBe(true)
})
it('limits visual variation to fallback estimates', () => {
  const b = buildings[0]
  expect(renderedHeight(b, false)).toBe(9)
  for (const source of ['Mapped OSM height', 'Estimated · category', 'Estimated · 3 m per floor'])
    expect(renderedHeight({ ...b, source }, true)).toBe(9)
  expect(new Set(buildings.filter((b) => b.metres === 9).map((b) => renderedHeight(b, true)))).toEqual(
    new Set([6, 9, 12]),
  )
})
it('fits whole bays to wall lengths and keeps roof vertices separate including courtyard holes', () => {
  expect(grid(12.8, 9, 0)).toEqual({ bays: 4, floors: 3 })
  expect(grid(1, 9, 0).bays).toBe(0)
  const ring = (lo: number, hi: number) =>
    Cartesian3.fromDegreesArray([85 + lo, 20 + lo, 85 + hi, 20 + lo, 85 + hi, 20 + hi, 85 + lo, 20 + hi])
  const polygon = new PolygonGeometry({
    polygonHierarchy: new PolygonHierarchy(ring(0, 0.0003), [
      new PolygonHierarchy(ring(0.0001, 0.0002)),
    ]),
    height: 0,
    extrudedHeight: 9,
    vertexFormat: PerInstanceColorAppearance.VERTEX_FORMAT,
  })
  const mesh = decorate(polygon, buildings[0], 9)
  const uv = (mesh.attributes as unknown as { facadeUV: { values: Float32Array } }).facadeUV.values
  let walls = 0,
    flat = 0
  for (let i = 0; i < uv.length; i += 4) {
    if (uv[i + 3] < 0) {
      flat++
      continue
    }
    walls++
    expect([0, 3]).toContain(uv[i + 1])
    expect([0, uv[i + 3]]).toContain(uv[i])
  }
  expect(walls).toBe(32)
  expect(flat).toBeGreaterThanOrEqual(16)
})
it('converts IST to UTC and applies quality constraints', () => {
  expect(localSun('Morning').toISOString()).toContain('T02:30')
  expect(localSun('Night').toISOString()).toContain('T15:30')
  const v = { ...visualDefaults(), city: true, shadows: true }
  expect(quality('Low', v)).toMatchObject({ detail: false, shadow: false })
  expect(quality('Medium', v).detail).toBe(true)
  expect(quality('High', v).shadow).toBe(true)
  expect(quality('High', { ...v, lighting: 'Night' }).shadow).toBe(false)
  expect(quality('Automatic', v).shadow).toBe(false)
})
it('defaults existing projects to Map View without replacing bookmark data', () => {
  const p = {
    id: '1',
    name: 'City',
    description: '',
    created: '',
    saved: '',
    camera: null,
    year: 2040,
    layers: defaults(),
    bookmarks: [{ ...initial.home, id: 'b', name: 'View', created: '' }],
    recent: [],
  }
  const value = schema.parse({ version: 1, projects: [p], settings: initial }).projects[0]
  expect(value.visual).toEqual(visualDefaults())
  expect(value.bookmarks).toEqual(p.bookmarks)
  expect(value.visual.variation || value.visual.city).toBe(false)
})
