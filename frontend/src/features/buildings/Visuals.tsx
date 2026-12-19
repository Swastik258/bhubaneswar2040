import { type RefObject } from 'react'
import { Maximize2, Minimize2, Sun, Camera, Play, Pause, Square, Building2, Map } from 'lucide-react'
import { times, type Visual, type Settings } from '@/types/model'
import type { Engine } from '@/engines/cesium/engine'
import type { Orbit } from '@/engines/cesium/buildings'
import { cameras, type Preset } from './design'
import { Icon } from '@/components/layout/Common'

type Options = { v: Visual; change: (patch: Partial<Visual>) => void }
function Modes({ v, change }: Options) {
  return (
    <div className="modes flex" role="group" aria-label="Visualization mode">
      <button aria-pressed={!v.city} onClick={() => change({ city: false })}>
        <Map size={15} />
        Map View
      </button>
      <button
        aria-label="City View visualization"
        aria-pressed={v.city}
        onClick={() => change({ city: true })}
      >
        <Building2 size={15} />
        City View
      </button>
    </div>
  )
}
function Lighting({ v, change }: Options) {
  return (
    <label className="flex items-center gap-1">
      <Sun size={15} />
      <select
        aria-label="Lighting preset"
        value={v.lighting}
        onChange={(e) => change({ lighting: e.target.value as Visual['lighting'] })}
      >
        {times.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
    </label>
  )
}
export function AppearanceSettings({ level, ...props }: Options & { level: Settings['quality'] }) {
  const { v, change } = props
  const low = level === 'Low'
  const toggles = {
    materials: 'Architectural materials',
    windows: 'Procedural windows',
    roofs: 'Roof details',
    shadows: 'Soft shadows',
    variation: 'Illustrative Height Variation',
    landscaping: 'Illustrative Landscaping',
    markers: 'Landmark markers in City View',
    muted: 'Muted map in City View',
  }
  return (
    <section className="visualSettings">
      <h4>Building appearance</h4>
      <Modes {...props} />
      <small>
        Patia roads use estimated widths. Muted map replaces rendered streets. Facades and lit windows
        are illustrative.
      </small>
      <Lighting {...props} />
      <label>
        Light intensity · {Math.round(v.intensity * 100)}%
        <input
          type="range"
          min=".5"
          max="1.4"
          step=".05"
          value={v.intensity}
          onChange={(e) => change({ intensity: +e.target.value })}
        />
      </label>
      {(Object.keys(toggles) as (keyof typeof toggles)[]).map((k) => (
        <label key={k} className="flex gap-2 items-center">
          <input
            type="checkbox"
            checked={v[k]}
            disabled={
              k === 'shadows'
                ? low || level === 'Performance' || level === 'Automatic' || v.lighting === 'Night'
                : k === 'materials'
                  ? low
                  : k === 'windows' || k === 'roofs'
                    ? low || !v.materials
                    : false
            }
            onChange={() => change({ [k]: !v[k] })}
          />
          {toggles[k]}
        </label>
      ))}
      <small>
        City materials require Medium, High or Automatic. Daylight shadows require Medium or High. Height
        variation affects fallback visuals only.
      </small>
    </section>
  )
}
type Toolbar = Options & {
  immersive: boolean
  toggle: () => void
  fly: (p: Preset) => void
  selected: boolean
  engine: RefObject<Engine | null>
  orbit: Orbit
  ready: boolean
}
export function VisualToolbar({
  immersive,
  toggle,
  fly,
  selected,
  engine,
  orbit,
  ready,
  ...props
}: Toolbar) {
  return (
    <>
      <div className="visualBar">
        <Modes {...props} />
        <label className="flex items-center gap-1">
          <Camera size={15} />
          <select
            aria-label="Camera preset"
            disabled={!ready}
            value=""
            onChange={(e) => {
              fly(e.target.value as Preset)
            }}
          >
            <option value="" disabled>
              Camera
            </option>
            {cameras.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {props.v.city && <Lighting {...props} />}
        <Icon
          label={immersive ? 'Restore workspace' : 'Immersive view'}
          icon={immersive ? Minimize2 : Maximize2}
          onClick={toggle}
        />
      </div>
      {selected && (
        <div className="orbitBar">
          Orbit selected building
          {orbit === 'Playing' ? (
            <Icon label="Pause orbit" icon={Pause} onClick={() => engine.current?.buildings.pause()} />
          ) : (
            <Icon label="Play orbit" icon={Play} onClick={() => engine.current?.buildings.play()} />
          )}
          <Icon label="Stop orbit" icon={Square} onClick={() => engine.current?.buildings.stop()} />
        </div>
      )}
      {(props.v.city || props.v.variation) && (
        <span className="visualNote">
          {props.v.city && (props.v.muted ? 'Muted map' : 'Patia · partial coverage')}
          {props.v.city
            ? props.v.landscaping
              ? ' · Illustrative trees & facades'
              : ' · Illustrative facades'
            : ''}
          {props.v.variation ? ' · Illustrative heights' : ''}
        </span>
      )}
    </>
  )
}
