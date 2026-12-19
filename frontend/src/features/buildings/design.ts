import type { Building } from './patia'
import type { Settings, Visual } from '@/types/model'
export const cameras = [
  'City Overview',
  'Aerial View',
  'Street Perspective',
  'Architectural View',
  'Low Altitude View',
  'Top-Down View',
] as const
export type Preset = (typeof cameras)[number]
export function localSun(time: Visual['lighting']) {
  // Fixed equinox day in Bhubaneswar, IST (UTC+05:30).
  return new Date(
    Date.UTC(
      2026,
      2,
      20,
      { Morning: 8, Afternoon: 14, 'Golden Hour': 16, Evening: 17, Night: 21 }[time],
      -330,
    ),
  )
}
export function quality(level: Settings['quality'], v: Visual) {
  return {
    high: level === 'High' || level === 'Native',
    detail: level !== 'Low' && v.city && v.materials,
    shadow:
      v.city &&
      level !== 'Low' &&
      level !== 'Performance' &&
      level !== 'Automatic' &&
      v.shadows &&
      v.lighting !== 'Night',
  }
}
const kinds = new Map(
  Object.entries({
    house: 1,
    residential: 1,
    detached: 1,
    commercial: 2,
    office: 2,
    retail: 2,
    apartments: 3,
    hospital: 4,
    school: 5,
    university: 5,
    college: 5,
    industrial: 6,
    warehouse: 6,
  }),
)
const colors = [
  ['#e4b692', '#ebe4d3', '#c7d7cc', '#b1cbda', '#f1d39c', '#cb907d', '#dfcfb4', '#e8dbcd'],
  ['#e6d8c1', '#e9e2ce', '#d6c6b2'],
  ['#849ba7', '#99acb6'],
  ['#cec6ba', '#ddd6ca'],
  ['#e1e6e6', '#dce0df'],
  ['#d8b891', '#c68e75', '#e2c9a4'],
  ['#98a3aa', '#adb2b6'],
]
export function design(b: Pick<Building, 'id' | 'kind' | 'roof'>) {
  let seed = 0
  for (const ch of b.id) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) >>> 0
  seed = Math.imul(seed, 2654435761) >>> 0
  const row = kinds.get(b.kind) ?? 0
  const metal = b.roof
    ? ['metal', 'tin', 'steel', 'corrugated_metal', 'zinc'].includes(b.roof)
    : row === 6
  return { row, seed, metal, wall: colors[row][seed % colors[row].length] }
}
export function renderedHeight(b: Building, variation: boolean) {
  return variation && b.source === 'Estimated · fallback'
    ? b.metres + ((design(b).seed % 3) - 1) * 3
    : b.metres
}
export function grid(width: number, height: number, row: number) {
  const bays = Math.max(1, Math.round(width / (row === 6 ? 5 : row === 2 ? 2.35 : 3.25)))
  return {
    bays: width < 1.9 ? 0 : bays,
    floors: Math.max(1, Math.round(height / (row === 6 ? 4 : 3.1))),
  }
}
// Red stores diffuse shading, green glass, blue accent trim.
const atlases = new Map<number, HTMLCanvasElement>()
export function atlas(high: boolean) {
  const size = high ? 256 : 128
  const cached = atlases.get(size)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = 4 * size
  canvas.height = 8 * size
  const ctx = canvas.getContext('2d')!
  for (let row = 0; row < 7; row++)
    for (let variant = 0; variant < 4; variant++) {
      ctx.setTransform(size / 100, 0, 0, size / 100, size * variant, size * row)
      const rect = (color: string, x: number, y: number, w: number, h: number) => {
        ctx.fillStyle = color
        ctx.fillRect(x, y, w, h)
      }
      rect('#fa0000', 0, 0, 100, 100)
      rect('#9d0000', 0, 2, 100, 4)
      rect('#ff0000', 0, 0, 100, 3)
      if (row === 6) for (let i = 5; i < 100; i += 15) rect('#ca0000', i, 6, 1, 94)
      const w = row === 2 ? 92 : row === 6 ? 70 : [44, 51, 55, 41][variant]
      const h = row === 2 ? 80 : row === 6 ? 22 : row === 3 ? 62 : 50
      const x = 50 - w / 2,
        y = row === 2 ? 10 : 21
      rect('#aa0000', x - 3, y - 3, w + 6, h + 6)
      if (row !== 2 && row !== 6) {
        rect('#990000', x - 7, y - 2, w + 14, 8)
        rect('#ff0000', x - 8, y - 6, w + 16, 5)
      }
      rect('#460000', x, y, w, h)
      rect('#00ff00', x + 2, y + 2, w - 4, h - 4)
      rect('#510000', 49, y, 2, h)
      rect('#540000', x, y + h * 0.28, w, 1.8)
      rect('#ff0000', x - 3, y + h, w + 6, 2)
      if (high) {
        rect('#5e0000', x + w * 0.24, y, 1, h)
        rect('#630000', x + w * 0.76, y, 1, h)
        rect('#b30000', x - 3, y + h + 2, w + 6, 2)
      }
      if (row === 3 || (row <= 1 && variant === 1)) {
        rect('#ae0000', 6, 70, 88, 19)
        rect('#ec0000', 6, 70, 88, 13)
        rect('#520000', 6, 64, 88, 2)
        for (let rail = 8; rail < 96; rail += 8) rect('#520000', rail, 65, 1.4, 7)
      }
      if (row === 4) rect('#0000ff', 0, 77, 100, 6)
      if (row === 5) rect('#aa0000', x - 5, y - 4, w + 10, 4)
    }
  atlases.set(size, canvas)
  return canvas
}
