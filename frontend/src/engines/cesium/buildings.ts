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
  Matrix4,
  ShadowMode,
  type Material,
} from 'cesium'
import { loadBuildings, type Building, type LoadState } from '@/features/buildings/patia'
import { design, quality, renderedHeight, type Preset } from '@/features/buildings/design'
import { degrees, framing, loadStreets, type Street } from '@/features/buildings/streets'
import { appearance, decorate, facadeMaterial } from './facade'
import { times, visualDefaults, type Settings, type Visual, type Project } from '@/types/model'

const palette = ['#d4c5b2', '#c8c9c6', '#e0cfb3', '#efe8dc', '#9fb4c2', '#bc9982'].map((c) =>
  Color.fromCssColorString(c),
)
const highlight = Color.fromCssColorString('#ff823d')
function material(b: Building) {
  if (b.kind === 'university') return palette[4]
  if (b.kind === 'apartments') return palette[5]
  return palette[Number(b.id.split('/')[1]) % 4]
}
export type Orbit = 'Playing' | 'Paused' | 'Stopped'
export function buildingLayer(
  viewer: Viewer,
  status: (s: LoadState) => void,
  level: Settings['quality'],
  orbitState: (state: Orbit) => void,
) {
  const { scene, camera } = viewer
  const index = new Map<string, { building: Building; keys: string[]; sphere: BoundingSphere }>()
  let primitive: Primitive | undefined, bounds: BoundingSphere | undefined
  let source: Building[] | undefined
  let loading = false,
    disposed = false,
    explorePending = false,
    streamingRequested = false,
    fallbackRequested = false
  let visible = false,
    opacity = 1,
    selected: Building | null = null
  let visual = visualDefaults(),
    atlas: Material | undefined
  let center: BoundingSphere | undefined,
    anchor: ReturnType<typeof framing> | undefined,
    roads: Street[] = [],
    preset: Preset = 'Architectural View'
  let orbit: Orbit = 'Stopped',
    frame = 0,
    heading = 0
  function stop(state: Orbit = 'Stopped') {
    cancelAnimationFrame(frame)
    if (orbit !== state) {
      orbit = state
      orbitState(state)
    }
  }
  const manual = () => stop()
  const inputs = ['pointerdown', 'wheel', 'keydown'] as const
  for (const name of inputs) scene.canvas.addEventListener(name, manual)
  function play() {
    if (!selected || orbit === 'Playing' || scene.mode !== SceneMode.SCENE3D) return
    const target = index.get(selected.id)?.sphere
    if (!target) return
    camera.cancelFlight()
    if (orbit === 'Stopped') heading = camera.heading
    orbit = 'Playing'
    orbitState(orbit)
    let last = performance.now()
    const tick = (now: number) => {
      heading += Math.min(60, now - last) * 0.00022
      last = now
      camera.lookAt(
        target.center,
        new HeadingPitchRange(heading, -0.44, Math.max(75, target.radius * 3.6)),
      )
      camera.lookAtTransform(Matrix4.IDENTITY)
      scene.requestRender()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }
  function look() {
    const { detail, high } = quality(level, visual)
    if (detail && !atlas) atlas = facadeMaterial(high)
    return appearance(opacity < 1, detail ? atlas : undefined)
  }
  function light() {
    if (primitive)
      primitive.shadows = quality(level, visual).shadow ? ShadowMode.CAST_ONLY : ShadowMode.DISABLED
    if (atlas)
      Object.assign(atlas.uniforms, {
        period: times.indexOf(visual.lighting),
        strength: visual.intensity,
        glazing: Number(visual.windows),
        roofDetail: Number(visual.roofs),
      })
  }
  function tint(b: Building) {
    return (
      selected === b
        ? highlight
        : quality(level, visual).detail
          ? Color.fromCssColorString(design(b).wall)
          : material(b)
    ).withAlpha(opacity)
  }
  let pendingPaint = false
  const afterRender = scene.postRender.addEventListener(() => {
    if (!pendingPaint || !primitive?.ready) return
    pendingPaint = false
    for (const { building } of index.values()) paint(building)
    scene.requestRender()
  })
  function paint(b: Building | null) {
    if (!b) return
    if (!primitive?.ready) {
      pendingPaint = true
      return
    }
    for (const key of index.get(b.id)!.keys)
      primitive.getGeometryInstanceAttributes(key).color = Tint.toValue(tint(b))
  }
  function sync() {
    if (primitive) primitive.show = visible && opacity > 0 && (!streamingRequested || fallbackRequested) && scene.mode === SceneMode.SCENE3D
    scene.requestRender()
  }
  function focus(b?: Building, view: Preset = 'Architectural View') {
    stop()
    const overview = view === 'City Overview' || view === 'Top-Down View'
    const sphere = b ? index.get(b.id)?.sphere : overview ? bounds : center
    if (!sphere) return
    camera.cancelFlight()
    if (scene.mode !== SceneMode.SCENE3D) scene.morphTo3D(0)
    sync()
    if (!b && view === 'Street Perspective' && anchor && roads.length) {
      camera.flyTo({
        destination: Cartesian3.fromDegrees(...degrees(anchor.street), 4.4),
        orientation: { heading: anchor.heading + Math.PI, pitch: -0.071, roll: 0 },
        duration: 1.5,
      })
      return
    }
    const low = view === 'Low Altitude View',
      aerial = view === 'Aerial View'
    const range = b
      ? Math.max(53, sphere.radius * 3.2)
      : overview
        ? sphere.radius * 3.7
        : aerial
          ? 630
          : low
            ? 92
            : 204
    const pitch = b
      ? -0.45
      : view === 'Top-Down View'
        ? -Math.PI / 2
        : overview
          ? -0.92
          : aerial
            ? -0.76
            : low
              ? -0.36
              : -0.57
    const heading = anchor ? anchor.heading + Math.PI - 0.32 : 1.2
    camera.flyToBoundingSphere(sphere, {
      duration: 1.25,
      offset: new HeadingPitchRange(view === 'Top-Down View' ? 0 : heading, pitch, range),
    })
  }
  function indexBuildings(list: Building[]) {
    source = list
    for (const building of list) {
      const keys: string[] = [],
        vertices: Cartesian3[] = []
      building.parts.forEach(([outer], i) => {
        vertices.push(...Cartesian3.fromDegreesArray(outer.flatMap(([x, y]) => [x, y])))
        keys.push(building.id + '#' + i)
      })
      index.set(building.id, { building, keys, sphere: BoundingSphere.fromPoints(vertices) })
    }
    bounds = BoundingSphere.fromBoundingSpheres([...index.values()].map((item) => item.sphere))
    if (!center) {
      anchor = framing(list, roads)
      center = new BoundingSphere(Cartesian3.fromDegrees(...degrees(anchor.target)), 15)
    }
  }
  function build(force = false) {
    if (!source || primitive || disposed || scene.mode !== SceneMode.SCENE3D || (!force && streamingRequested && !fallbackRequested)) return
    const instances: GeometryInstance[] = []
    const ring = (points: number[][]) => Cartesian3.fromDegreesArray(points.flatMap(([x, y]) => [x, y]))
    for (const building of source) {
      building.parts.forEach(([outer, ...holes], i) => {
        const positions = ring(outer)
        const id = building.id + '#' + i
        const height = renderedHeight(building, visual.variation)
        const polygon = new PolygonGeometry({
          polygonHierarchy: new PolygonHierarchy(
            positions,
            holes.map((h) => new PolygonHierarchy(ring(h))),
          ),
          height: 0,
          extrudedHeight: height,
          vertexFormat: PerInstanceColorAppearance.VERTEX_FORMAT,
        })
        instances.push(
          new GeometryInstance({
            id,
            geometry: level === 'Low' ? polygon : decorate(polygon, building, height),
            attributes: { color: Tint.fromColor(tint(building)) },
          }),
        )
      })
    }
    primitive = scene.primitives.add(
      new Primitive({
        geometryInstances: instances,
        asynchronous: false,
        appearance: look(),
        compressVertices: false,
      }),
    )
    sync()
    light()
    status(index.size)
    if (explorePending) focus(undefined, preset)
    explorePending = false
  }
  async function load() {
    if (loading || source || disposed) return
    loading = true
    status('loading')
    try {
      const [list, lines] = await Promise.all([loadBuildings(), loadStreets().catch(() => [])])
      roads = lines
      if (!disposed) {
        indexBuildings(list)
        if (!visible || !opacity || scene.mode !== SceneMode.SCENE3D || (streamingRequested && !fallbackRequested)) {
          status(index.size)
          if (explorePending) focus(undefined, preset)
          explorePending = false
        } else build(fallbackRequested)
      }
    } catch (error) {
      if (!disposed) console.warn('Patia layer unavailable', error)
      index.clear()
      source = undefined
      if (!disposed) status('error')
    } finally {
      loading = false
    }
  }
  function update(layer: Project['layers']['buildings'], next: Building | null, v: Visual) {
    const switched = quality(level, v).detail !== quality(level, visual).detail
    const rebuild = visual.variation !== v.variation
    visual = v
    if (next !== selected) stop()
    const changed = opacity !== layer.opacity
    const wasOpaque = opacity === 1
    opacity = layer.opacity
    if (!layer.visible) explorePending = false
    if (!visible && layer.visible) void load()
    visible = layer.visible
    const previous = selected
    selected = next
    if (primitive && rebuild && (!streamingRequested || fallbackRequested)) {
      const list = Array.from(index.values(), (i) => i.building)
      scene.primitives.remove(primitive)
      primitive = undefined
      source = list
      build()
    } else if (primitive && (changed || switched)) {
      if (switched || wasOpaque !== (opacity === 1)) primitive.appearance = look()
      for (const { building } of index.values()) paint(building)
    } else if (previous !== selected) {
      paint(previous)
      paint(selected)
    }
    if (visible && opacity>0 && source && !primitive && (!streamingRequested || fallbackRequested)) build(fallbackRequested)
    light()
    sync()
  }
  return {
    play,
    stop,
    pause: () => stop('Paused'),
    update,
    sync,
    load,
    focus,
    setStreamingRequested(value: boolean) {
      if (streamingRequested !== value) fallbackRequested = false
      streamingRequested = value
      if (value && !fallbackRequested && primitive) {
        scene.primitives.remove(primitive)
        primitive = undefined
        pendingPaint = false
      }
    },
    retryStream() {
      fallbackRequested = false
      this.setStreamingRequested(true)
    },
    fallback() {
      fallbackRequested = true
      if (visible && source && !primitive) build(true)
    },
    tile(id: unknown) {
      return typeof id === 'string' ? index.get(id)?.building : undefined
    },
    explore(view: Preset = 'Architectural View', useStreaming = true) {
      preset = view
      if (!source && scene.mode === SceneMode.SCENE3D) streamingRequested = useStreaming
      if (source) focus(undefined, preset)
      else {
        explorePending = true
        void load()
      }
    },
    pick: (key: unknown) =>
      typeof key === 'string' && primitive?.show ? index.get(key.split('#')[0])?.building : undefined,
    destroy() {
      disposed = true
      cancelAnimationFrame(frame)
      for (const name of inputs) scene.canvas.removeEventListener(name, manual)
      afterRender()
      if (atlas && !atlas.isDestroyed()) atlas.destroy()
      if (primitive) scene.primitives.remove(primitive)
      index.clear()
      source = undefined
    },
  }
}
