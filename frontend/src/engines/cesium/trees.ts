import {
  BillboardCollection,
  Cartesian3,
  Color,
  DistanceDisplayCondition,
  NearFarScalar,
  VerticalOrigin,
  type Viewer,
} from 'cesium'

import { degrees } from '@/features/buildings/streets'
import type { planting } from '@/features/buildings/planting'
import type { Settings, Visual } from '@/types/model'

const sprites = new Map<number, HTMLCanvasElement>()
function crown(id: number) {
  const cached = sprites.get(id)
  if (cached) return cached
  const image = document.createElement('canvas')
  image.width = image.height = 256
  const c = image.getContext('2d')!
  c.scale(2,2)
  let seed = 7919 * (id + 2)
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const disk = (x: number, y: number, r: number, color: string, aspect = 1) => {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(x, y, r, r * aspect, 0, 0, Math.PI * 2)
    c.fill()
  }
  disk(63, 122, 31, '#2a341c38', 0.14)
  disk(63, 122, 18, '#252b1d52', 0.22)
  c.fillStyle = '#594734'
  c.fillRect(61, 62, 6, 60)
  c.fillStyle = '#937859'
  c.fillRect(65, 68, 2, 52)
  const palette = [
    ['#273f33', '#395d3e', '#568044', '#779744', '#99b95b'],
    ['#384526', '#536838', '#7b9045', '#9eaf5d', '#bcca73'],
    ['#1e4136', '#356244', '#498651', '#70a55d', '#98ba67'],
  ][id % 3]
  const width = id % 4 === 1 ? 25 : 40
  for (let i = 0; i < 42; i++) {
    const a = random() * Math.PI * 2,
      r = Math.sqrt(random())
    const x = 64 + Math.cos(a) * r * width,
      y = 51 + Math.sin(a) * r * 32
    const radius = 10 + random() * 9
    const shade = y > 61 ? 0 : y > 39 ? 1 : 2
    disk(x, y, radius, palette[shade])
    for (let j = 0; j < 30; j++)
      disk(
        x + (random() - 0.43) * radius * 1.55,
        y + (random() - 0.7) * radius * 1.5,
        1 + random() * 3.5,
        palette[shade + (random() > 0.75 ? 2 : 1)],
      )
  }
  sprites.set(id, image)
  return image
}
export function landscape(
  viewer: Viewer,
  plants: ReturnType<typeof planting>,
  level: Settings['quality'],
) {
  const { scene } = viewer
  const collection: BillboardCollection = scene.primitives.add(new BillboardCollection({ scene }))
  const maximumDistance = level === 'Low' || level === 'Performance' ? 480 : 1300
  const limit = new DistanceDisplayCondition(0, maximumDistance)
  let built = false,
    last = ''
  return {
    update(v: Visual, failed: boolean) {
      collection.show = v.city && v.landscaping && !failed
      if (!collection.show) return
      if (!built) {
        for (const { point, size, seed } of plants) {
          const image = crown(seed)
          collection
            .add({
              position: Cartesian3.fromDegrees(...degrees(point), 0),
              sizeInMeters: true,
              width: size,
              height: size,
              verticalOrigin: VerticalOrigin.BOTTOM,
              distanceDisplayCondition: limit,
              translucencyByDistance: new NearFarScalar(maximumDistance * .72, 1, maximumDistance, 0),
            })
            .setImage('canopy-' + seed, image)
        }
        built = true
      }
      if (last !== v.lighting) {
        const tint = Color.fromCssColorString(
          v.lighting === 'Night'
            ? '#45506a'
            : v.lighting === 'Evening'
              ? '#dfad89'
              : v.lighting === 'Golden Hour'
                ? '#ffdaaa'
                : '#ffffff',
        )
        for (let i = 0; i < collection.length; i++) collection.get(i).color = tint
        last = v.lighting
      }
    },
    adjust(scale: number) {
      const current = new DistanceDisplayCondition(0, maximumDistance * Math.max(0.5, Math.min(1, scale)))
      const fade = new NearFarScalar(current.far * .72, 1, current.far, 0)
      for (let i = 0; i < collection.length; i++) {
        collection.get(i).distanceDisplayCondition = current
        collection.get(i).translucencyByDistance = fade
      }
      scene.requestRender()
    },
    destroy() {
      scene.primitives.remove(collection)
    },
  }
}
