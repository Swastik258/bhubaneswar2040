import type { Building, LoadState } from './patia'
import { Button } from '@/components/ui/button'
import { format } from '@/features/city-explorer/search'
export function BuildingPanel({
  building: b,
  status,
  ready,
  explore,
  reset,
  focus,
  clear,
}: {
  building: Building | null
  status: LoadState
  ready: boolean
  explore: () => void
  reset: () => void
  focus: () => void
  clear: () => void
}) {
  if (b)
    return (
      <section className="selected" aria-label="Selected building">
        <h3>{b.name}</h3>
        <p>
          {b.kind} · {b.id}
        </p>
        <dl>
          <dt>Height</dt>
          <dd>{Number(b.metres.toFixed(2))} m</dd>
          <dt>Floors</dt>
          <dd>{b.floors ?? 'Unavailable'}</dd>
        </dl>
        <p>{b.source}</p>
        {b.name !== 'Unnamed building' && <small>Name from OpenStreetMap</small>}
        <p>Lat, lon · {format(b)}</p>
        <a href={'https://www.openstreetmap.org/' + b.id} target="_blank" rel="noreferrer">
          OpenStreetMap record ↗
        </a>
        <div className="flex flex-wrap gap-2 mt-3">
          <Button size="sm" onClick={focus}>
            Fly to building
          </Button>
          <Button size="sm" variant="outline" onClick={clear}>
            Clear selection
          </Button>
        </div>
        <button className="link" onClick={reset}>
          City overview
        </button>
      </section>
    )
  return (
    <section>
      <Button size="sm" disabled={!ready || status === 'loading'} onClick={explore}>
        Explore Patia in 3D
      </Button>
      <small role="status" className="mt-2">
        {typeof status === 'number'
          ? status + ' buildings loaded · estimated heights'
          : status === 'loading'
            ? 'Loading buildings…'
            : status === 'error'
              ? 'Buildings unavailable. Try exploring again.'
              : 'Mapped footprints · estimated heights'}
      </small>
      {status !== 'idle' && (
        <button className="link" onClick={reset}>
          Bhubaneswar overview
        </button>
      )}
    </section>
  )
}
