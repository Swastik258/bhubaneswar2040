import { project, segments, type Street, type XY } from './streets'
import type { Building } from './patia'
import type { Settings } from '@/types/model'

export function planting(roads: Street[], buildings: Building[], level: Settings['quality']) {
  const lines = segments(roads)
  const lots = buildings.flatMap((b) =>
    b.parts.map(([outer]) => {
      const p = outer.map(project),
        xs = p.map((v) => v[0]),
        ys = p.map((v) => v[1])
      return [Math.min(...xs) - 3, Math.max(...xs) + 3, Math.min(...ys) - 3, Math.max(...ys) + 3]
    }),
  )
  const trees: { point: XY; size: number; seed: number }[] = []
  const gap = level === 'Low' || level === 'Performance' ? 60 : level === 'High' || level === 'Native' ? 19 : 25
  let seed = 37811
  const next = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  // This bounded extract contains no mapped water polygons or tree locations.
  for (const { road, ax, ay, dx, dy, length } of lines) {
    if (road.path || road.kind === 'service') continue
    const step = road.major ? gap * 0.71 : gap
    for (let d = step * next(); d < length; d += step) {
      const side = next() > 0.5 ? 1 : -1
      for (const sign of road.major ? [side, -side] : [side]) {
        const offset = sign * (road.width / 2 + 3.3 + next() * 2)
        const x = ax + (d * dx - offset * dy) / length,
          y = ay + (d * dy + offset * dx) / length
        if (Math.abs(x) > 1040 || Math.abs(y) > 1160) continue
        if (lots.some(([a, b, c, e]) => x > a && x < b && y > c && y < e)) continue
        if (trees.some((t) => Math.abs(t.point[0] - x) < 10 && Math.abs(t.point[1] - y) < 10)) continue
        if (
          lines.some((s) => {
            const u = x - s.ax,
              v = y - s.ay
            const t = Math.max(0, Math.min(1, (u * s.dx + v * s.dy) / (s.length * s.length)))
            return (u - t * s.dx) ** 2 + (v - t * s.dy) ** 2 < (s.road.width / 2 + 2.9) ** 2
          })
        )
          continue
        trees.push({ point: [x, y], size: 5.2 + next() * 3.5, seed: Math.floor(next() * 8) })
      }
    }
  }
  return trees
}
