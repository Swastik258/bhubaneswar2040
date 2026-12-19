import {
  GeographicTilingScheme,
  ImageryLayer,
  Rectangle,
  TileCoordinatesImageryProvider,
  type Viewer,
} from 'cesium'
import { loadBuildings, type Building } from '@/features/buildings/patia'
import { loadStreets, project, type Street, type XY } from '@/features/buildings/streets'
import type { Settings, Visual } from '@/types/model'
import { planting } from '@/features/buildings/planting'
import { landscape } from './trees'

type Quality = Settings['quality']
function extent(points: XY[]) {
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1])
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }
}
function line(points: XY[]) {
  const path = new Path2D()
  points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)))
  return path
}

// World-space road ribbons. Composite all overlapping triangles into one
// surface on Cesium's ellipsoid mesh so junctions cannot depth-fight.
export function ribbon(points: XY[], width: number) {
  const faces: XY[][] = []
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1],
      [u, v] = points[i]
    const scale = width / (2 * Math.hypot(u - x, v - y)),
      dx = (y - v) * scale,
      dy = (u - x) * scale
    faces.push([
      [x + dx, y + dy],
      [x - dx, y - dy],
      [u - dx, v - dy],
      [u + dx, v + dy],
    ])
  }
  return faces
}
function surface(street: Street) {
  const area = new Path2D()
  for (const quad of ribbon(street.points, street.width)) {
    const polygon = line(quad)
    polygon.closePath()
    area.addPath(polygon)
  }
  for (const [x, y] of street.points) {
    area.moveTo(x + street.width / 2, y)
    area.arc(x, y, street.width / 2, 0, Math.PI * 2)
  }
  return { ...extent(street.points), ...street, area, axis: line(street.points) }
}
// Two seamless, repeating metre-scale textures, shared between all visible tiles.
let textures: HTMLCanvasElement[] | undefined
function groundTextures() {
  if (textures) return textures
  textures = [false, true].map((grain) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const ctx = canvas.getContext('2d')!
    const data = ctx.createImageData(256, 256)
    let seed = 1831
    for (let i = 0; i < 256 * 256; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const u = ((i % 256) * Math.PI) / 128,
        v = (Math.floor(i / 256) * Math.PI) / 128
      const n = seed / 4294967296 - 0.5
      const tone =
        0.48 +
        0.16 * Math.sin(u + 2 * Math.sin(v)) +
        0.14 * Math.sin(v * 2 + Math.cos(3 * u)) +
        0.09 * Math.sin(5 * u + 3 * v) +
        n * 0.2
      data.data.set(
        grain
          ? [n > 0 ? 255 : 0, n > 0 ? 255 : 0, n > 0 ? 255 : 0, Math.abs(n) * 22]
          : [157 + tone * 36, 154 + tone * 23, 123 + tone * 30, 255],
        4 * i,
      )
    }
    ctx.putImageData(data, 0, 0)

    return canvas
  })
  return textures
}
function ground(
  roads: Street[],
  buildings: Building[],
  quality: Quality,
  plants: ReturnType<typeof planting>,
) {
  const scheme = new GeographicTilingScheme()
  const size = 512,
    low = quality === 'Low' || quality === 'Performance',
    high = quality === 'High' || quality === 'Native'
  const provider = new TileCoordinatesImageryProvider({
    tilingScheme: scheme,
    tileWidth: size,
    tileHeight: size,
  })
  const ways = roads.map(surface).sort((a, b) => a.width - b.width)
  const lots = buildings.flatMap((b) =>
    b.parts.map((part) => {
      const rings = part.map((r) => r.map(project))
      const shape = new Path2D()
      rings.forEach((r) => shape.addPath(line(r)))
      return { ...extent(rings[0]), shape }
    }),
  )
  const nodes = new Map<string, number>()
  for (const r of roads) for (const p of r.points) nodes.set(p.join(), (nodes.get(p.join()) ?? 0) + 1)
  provider.requestImage = async (x, y, z) => {
    const tile = scheme.tileXYToNativeRectangle(x, y, z)
    const [west, south] = project([tile.west, tile.south]),
      [east, north] = project([tile.east, tile.north])
    const sx = size / (east - west),
      sy = size / (north - south)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(sx, 0, 0, -sy, -west * sx, north * sy)
    const visible = (b: ReturnType<typeof extent>) =>
      b.minX < east + 25 && b.maxX > west - 25 && b.minY < north + 25 && b.maxY > south - 25
    const nearby = ways.filter(visible),
      plots = lots.filter(visible)
    const stroke = (path: Path2D, color: string, width: number) => {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.stroke(path)
    }
    const texture = (index: number, metres: number) => {
      const pattern = ctx.createPattern(groundTextures()[index], 'repeat')!
      pattern.setTransform(new DOMMatrix().scale(metres / 256))
      ctx.fillStyle = pattern
      ctx.fillRect(west - 1, south - 1, east - west + 2, north - south + 2)
    }
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.fillStyle = '#afa78d'
    ctx.fillRect(west - 1, south - 1, east - west + 2, north - south + 2)
    if (!low && sx > 0.09) texture(0, 131)
    for (const p of plots) {
      stroke(p.shape, '#978d7c', 6.8)
      stroke(p.shape, '#cec4b2', 6.3)
      ctx.fillStyle = '#bbb09b'
      ctx.fill(p.shape, 'evenodd')
    }
    if(sx > 0.15) for (const {
      point: [a, b],
      size,
    } of plants) {
      if (a < west - 12 || a > east + 12 || b < south - 12 || b > north + 12) continue
      const shadow = ctx.createRadialGradient(a, b, 0, a, b, size * 0.48)
      shadow.addColorStop(0, '#46532a')
      shadow.addColorStop(0.68, '#768345a8')
      shadow.addColorStop(1, '#7d904500')
      ctx.fillStyle = shadow
      ctx.fillRect(a - size, b - size, size * 2, size * 2)
    }
    for (const r of nearby) stroke(r.axis, '#998f80', r.width + (r.major ? 5 : 2))
    for (const r of nearby)
      stroke(r.axis, r.major ? '#dfd3bf' : '#c8bbab', r.width + (r.sidewalk ? 4 : r.major ? 3.8 : 1.65))
    if (!low && sx > 0.3)
      for (const r of nearby) {
        if (r.major) {
          ctx.lineCap = 'butt'
          ctx.setLineDash([0.055, 1.4])
          stroke(r.axis, '#a69d8e', r.width + 3.6)
          ctx.setLineDash([])
          ctx.lineCap = 'round'
        }
        stroke(r.axis, '#857f77', r.width + 0.62)
        stroke(r.axis, '#e5dac6', r.width + 0.38)
      }
    for (const r of nearby) {
      ctx.fillStyle = r.path
        ? '#b59980'
        : r.major
          ? '#41474d'
          : r.kind === 'service'
            ? '#686968'
            : '#575e62'
      ctx.fill(r.area)
    }
    if (!low && sx > 0.18) {
      ctx.lineCap = 'butt'
      for (const r of nearby) {
        if (!r.major || r.width < 7 || r.lanes < 2) continue
        for (let i = 1; i < r.points.length; i++) {
          const [a, b] = r.points[i - 1],
            [c, d] = r.points[i],
            dx = c - a,
            dy = d - b,
            len = Math.hypot(dx, dy)
          const start = nodes.get(r.points[i - 1].join())! > 1 ? 5 : 0,
            end = nodes.get(r.points[i].join())! > 1 ? 5 : 0
          if (len < start + end) continue
          const mark = (offset: number, color: string, w: number) => {
            const point = (t: number): XY => [
              a + (t * dx - offset * dy) / len,
              b + (t * dy + offset * dx) / len,
            ]
            stroke(line([point(start), point(len - end)]), color, w)
          }
          for (const sign of [-1, 1]) mark(sign * (r.width / 2 - 0.36), '#f4efdb', 0.19)
          ctx.setLineDash(high ? [3, 3] : [3.25, 3.75])
          for (let lane = 1; lane < r.lanes; lane++)
            mark((lane / r.lanes - 0.5) * r.width, '#f7efcd', 0.21)
          ctx.setLineDash([])
        }
      }
    }
    if (!low && sx > 0.9) texture(1, 16)
    // Contact shading at foundations even when directional shadows are off.
    ctx.lineCap = 'round'
    for (const p of plots) {
      if (!low) {
        stroke(p.shape, '#312c241a', 2.7)
        stroke(p.shape, '#312c2438', 1.15)
      }
      stroke(p.shape, '#4f453d', 0.32)
    }
    return canvas
  }
  return new ImageryLayer(provider, { maximumAnisotropy: low ? 4 : 16, rectangle: Rectangle.fromDegrees(85.812, 20.342, 85.841, 20.369) })
}

// Retain only the most recent preset's CPU placements across project reopens.
type Plants = ReturnType<typeof planting>
let placements: { level: Quality; value: Plants } | undefined
export function urbanLayer(viewer: Viewer, level: Quality) {
  const { scene, imageryLayers } = viewer
  const host = scene.canvas.closest('main')
  let layer: ImageryLayer | undefined, trees: ReturnType<typeof landscape> | undefined
  let loading = false,
    disposed = false,
    failed = false
  let current: Visual,
    planted = false
  let detailScale = 1
  let cancelWorker: (() => void) | undefined
  function preparePlants(streets: Street[], list: Building[]): Promise<Plants> {
    if (placements?.level === level) return Promise.resolve(placements.value)
    return new Promise((resolve) => {
      let worker: Worker
      const finish = (value: Plants) => {
        worker?.terminate()
        cancelWorker = undefined
        if (!disposed) placements = { level, value }
        resolve(value)
      }
      try {
        worker = new Worker(new URL('../../features/buildings/planting.worker.ts', import.meta.url), { type: 'module' })
        cancelWorker = () => finish([])
        worker.onmessage = ({data}: MessageEvent<Plants>) => finish(data)
        worker.onerror = () => finish(planting(streets, list, level))
        worker.postMessage([streets, list, level])
      } catch {
        finish(planting(streets, list, level))
      }
    })
  }
  let region: { roads: Street[]; list: Building[]; plants: ReturnType<typeof planting> } | undefined
  function surfaceLayer() {
    if (!region) return
    if (layer) {
      layer.imageryProvider.errorEvent.removeEventListener(failure)
      imageryLayers.remove(layer, true)
    }
    planted = current.landscaping
    layer = ground(region.roads, region.list, level, planted ? region.plants : [])
    layer.imageryProvider.errorEvent.addEventListener(failure)
    imageryLayers.add(layer, 1)
  }
  function show() {
    if (layer) {
      layer.show = current.city && !current.muted && !failed
      layer.alpha = 1
      layer.brightness = { Morning: 1, Afternoon: 1, 'Golden Hour': 0.92, Evening: 0.78, Night: 0.27 }[
        current.lighting
      ]
    }
    if (host)
      host.dataset.urban = !current.city
        ? 'off'
        : failed
          ? 'fallback'
          : current.muted
            ? 'muted'
            : layer
              ? 'ready'
              : 'loading'
    trees?.update(current, failed)
    scene.requestRender()
  }
  function failure() {
    if (disposed) return
    failed = true
    show()
  }
  async function init() {
    loading = true
    try {
      const [streets, list] = await Promise.all([loadStreets(), loadBuildings()])
      if (disposed) return
      const plants = await preparePlants(streets, list)
      if (disposed) return
      region = { roads: streets, list, plants }
      surfaceLayer()
      trees?.destroy()
      trees = landscape(viewer, region.plants, level)
      trees.adjust(detailScale)
      failed = false
      show()
    } catch {
      failure()
    } finally {
      loading = false
    }
  }
  return {
    retry() {
      if (failed && !loading && current.city) void init()
    },
    update(v: Visual) {
      current = v
      if (v.city && layer && planted !== v.landscaping) surfaceLayer()
      if (v.city && !layer && !loading) void init()
      show()
    },
    adjust(scale: number) {
      detailScale = Math.max(0.5, Math.min(1, scale))
      trees?.adjust(detailScale)
    },
    destroy() {
      disposed = true
      cancelWorker?.()
      if (host) delete host.dataset.urban
      if (layer) {
        layer.imageryProvider.errorEvent.removeEventListener(failure)
        imageryLayers.remove(layer, true)
      }
      trees?.destroy()
    },
  }
}
