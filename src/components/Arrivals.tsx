import type { ArrivalVakt } from '../types'
import { Badge, Card } from './ui'

// Today's vakter at the door: how many have come to each. Picking one puts it on the desk.
export default function Arrivals({
  vakter,
  current,
  onPick,
}: {
  vakter: ArrivalVakt[] | null
  current: number | undefined
  onPick: (shiftId: number) => void
}) {
  if (vakter === null) return <p className="text-sm text-ink-600">Laster oppmøtet …</p>

  return (
    <section aria-label="Oppmøte i dag">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Oppmøte i dag</h2>
      {vakter.length === 0 ? (
        <Card className="!p-4">
          <p className="text-sm text-ink-600">Ingen vakter i dag. Innsjekk registreres alltid på dagens dato.</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {vakter.map((v) => (
            <li key={v.shift}>
              <button
                type="button"
                aria-pressed={v.shift === current}
                onClick={() => onPick(v.shift)}
                className={`w-full rounded-2xl bg-white p-4 text-left shadow-sm ${
                  v.shift === current ? 'ring-2 ring-gold-500' : 'hover:bg-cream-50'
                }`}
              >
                <span className="block font-medium text-ink-900">{v.title}</span>
                <span className="mt-0.5 flex items-baseline justify-between gap-2 text-sm text-ink-600">
                  <span>
                    {v.start_time.slice(0, 5)}–{v.end_time.slice(0, 5)}
                  </span>
                  <span className="text-ink-900">
                    <span className="text-lg font-semibold">{v.arrived}</span> av {v.expected} møtt
                  </span>
                </span>
                <span className="mt-1 flex flex-wrap gap-1.5">
                  {v.missing.length > 0 && (
                    <Badge tone={v.closed ? 'critical' : 'warning'}>
                      {v.closed ? `Ikke møtt ${v.missing.length}` : `Mangler ${v.missing.length}`}
                    </Badge>
                  )}
                  {v.closed && <Badge tone="neutral">Innsjekk stengt</Badge>}
                  {v.expected > 0 && v.missing.length === 0 && <Badge tone="success">Alle har møtt</Badge>}
                  {v.minimum > 0 && v.arrived < v.minimum && (
                    <Badge tone="critical">
                      {v.minimum - v.arrived} under minimum ({v.minimum})
                    </Badge>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
