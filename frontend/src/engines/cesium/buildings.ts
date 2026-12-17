import {
  BoundingSphere,
  Cartesian3,
  Color,
  ColorGeometryInstanceAttribute as Tint,
  GeometryInstance,
  HeadingPitchRange,
  PerInstanceColorAppearance,
  PolygonGeometry,
  PolygonHierarchy,
  Primitive,
  SceneMode,
  type Viewer,
} from 'cesium'
import { loadBuildings, type Building, type LoadState } from '@/features/buildings/patia'
import type { Project } from '@/types/model'

const palette = ['#d4c5b2', '#c8c9c6', '#e0cfb3', '#efe8dc', '#9fb4c2', '#bc9982'].map((c) =>
  Color.fromCssColorString(c),
)
const highlight = Color.fromCssColorString('#ff823d')
function material(b: Building) {
  if (b.kind === 'university') return palette[4]
  if (b.kind === 'apartments') return palette[5]
  return palette[Number(b.id.split('/')[1]) % 4]
}
export function buildingLayer(viewer: Viewer, status: (s: LoadState) => void) {
  const { scene, camera } = viewer
  const index = new Map<string, { building: Building; keys: string[]; sphere: BoundingSphere }>()
  let primitive: Primitive | undefined, bounds: BoundingSphere | undefined
  let loading = false,
    disposed = false,
    explorePending = false
  let visible = false,
    opacity = 1,
    selected: Building | null = null
  function tint(b: Building) {
    return (selected === b ? highlight : material(b)).withAlpha(opacity)
  }
  function paint(b: Building | null) {
    if (!primitive?.ready || !b) return
    for (const key of index.get(b.id)!.keys)
      primitive.getGeometryInstanceAttributes(key).color = Tint.toValue(tint(b))
  }
  function sync() {
    if (primitive) primitive.show = visible && opacity > 0 && scene.mode === SceneMode.SCENE3D
    scene.requestRender()
  }
  function focus(b?: Building) {
    const sphere = b ? index.get(b.id)?.sphere : bounds
    if (!sphere) return
    if (scene.mode !== SceneMode.SCENE3D) scene.morphTo3D(0)
    sync()
    camera.flyToBoundingSphere(sphere, {
      duration: 1.25,
      offset: new HeadingPitchRange(
        0.23,
        -0.68,
        b ? Math.max(105, sphere.radius * 4) : sphere.radius * 1.35,
      ),
    })
  }
  function build(list: Building[]) {
    const instances: GeometryInstance[] = []
    const ring = (points: number[][]) => Cartesian3.fromDegreesArray(points.flatMap(([x, y]) => [x, y]))
    for (const building of list) {
      const keys: string[] = [],
        vertices: Cartesian3[] = []
      building.parts.forEach(([outer, ...holes], i) => {
        const positions = ring(outer)
        vertices.push(...positions)
        const id = building.id + '#' + i
        keys.push(id)
        instances.push(
          new GeometryInstance({
            id,
            geometry: new PolygonGeometry({
              polygonHierarchy: new PolygonHierarchy(
                positions,
                holes.map((h) => new PolygonHierarchy(ring(h))),
              ),
              height: 0,
              extrudedHeight: building.metres,
              vertexFormat: PerInstanceColorAppearance.VERTEX_FORMAT,
            }),
            attributes: { color: Tint.fromColor(tint(building)) },
          }),
        )
      })
      index.set(building.id, { building, keys, sphere: BoundingSphere.fromPoints(vertices) })
    }
    bounds = BoundingSphere.fromBoundingSpheres([...index.values()].map((item) => item.sphere))
    primitive = scene.primitives.add(
      new Primitive({
        geometryInstances: instances,
        asynchronous: false,
        appearance: new PerInstanceColorAppearance({ translucent: opacity < 1, closed: true }),
      }),
    )
    sync()
    status(index.size)
    if (explorePending) focus()
    explorePending = false
  }
  async function load() {
    if (loading || primitive || disposed) return
    loading = true
    status('loading')
    try {
      const list = await loadBuildings()
      if (!disposed) build(list)
    } catch {
      index.clear()
      if (!disposed) status('error')
    } finally {
      loading = false
    }
  }
  function update(layer: Project['layers']['buildings'], next: Building | null) {
    const changed = opacity !== layer.opacity
    const wasOpaque = opacity === 1
    opacity = layer.opacity
    if (!layer.visible) explorePending = false
    if (!visible && layer.visible) void load()
    visible = layer.visible
    const previous = selected
    selected = next
    if (primitive && changed) {
      if (wasOpaque !== (opacity === 1))
        primitive.appearance = new PerInstanceColorAppearance({ translucent: opacity < 1, closed: true })
      for (const { building } of index.values()) paint(building)
    } else if (previous !== selected) {
      paint(previous)
      paint(selected)
    }
    sync()
  }
  return {
    update,
    sync,
    load,
    focus,
    explore() {
      if (primitive) focus()
      else {
        explorePending = true
        void load()
      }
    },
    pick: (key: unknown) =>
      typeof key === 'string' && primitive?.show ? index.get(key.split('#')[0])?.building : undefined,
    destroy() {
      disposed = true
      if (primitive) scene.primitives.remove(primitive)
      index.clear()
    },
  }
}
