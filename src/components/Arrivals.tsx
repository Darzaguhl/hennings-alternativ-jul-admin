import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import type { ArrivalVakt } from '../types'
import PersonLink from './PersonLink'
import { Badge, Button, Card, ErrorText } from './ui'

const REFRESH_MS = 30_000

// Today's vakter at the door: how many have come, and who is still missing.
// `version` changes when someone is checked in elsewhere on the page.
export default function Arrivals({
  eventId,
  version,
  busyUserId,
  onCheckin,
}: {
  eventId: number
  version: number
  busyUserId: number | null
  onCheckin: (userId: number, shiftId: number) => void
}) {
  const [vakter, setVakter] = useState<ArrivalVakt[] | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(
    () =>
      api
        .arrivals(eventId)
        .then((data) => {
          setVakter(data.vakter)
          setError('')
        })
        .catch((err) => setError(err instanceof ApiError ? err.message : 'Kunne ikke laste oppmøtet.')),
    [eventId],
  )

  // People also check themselves in with the app, so look again regularly.
  useEffect(() => {
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => clearInterval(timer)
  }, [load, version])

  if (error) return <ErrorText>{error}</ErrorText>
  if (vakter === null) return <p className="mb-6 text-sm text-ink-600">Laster oppmøtet …</p>

  return (
    <section className="mb-6" aria-label="Oppmøte i dag">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Oppmøte i dag</h2>
      {vakter.length === 0 ? (
        <Card className="!p-4">
          <p className="text-sm text-ink-600">Ingen vakter i dag. Innsjekk registreres alltid på dagens dato.</p>
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {vakter.map((v) => (
            <Card key={v.shift} className="!p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium text-ink-900">
                  {v.title}
                  <span className="ml-2 text-sm font-normal text-ink-600">
                    {v.start_time.slice(0, 5)}–{v.end_time.slice(0, 5)}
                  </span>
                </p>
                <p className="text-sm text-ink-900">
                  <span className="text-lg font-semibold">{v.arrived}</span> av {v.expected} møtt
                </p>
              </div>
              <div className="mt-1 flex flex-wrap gap-1.5">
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
              </div>
              {v.missing.length > 0 && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm text-green-800">Vis hvem som mangler</summary>
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {v.missing.map((p) => (
                      <li key={p.user} className="flex items-center justify-between gap-3 rounded-lg bg-cream-50 px-3 py-2">
                        <span className="min-w-0 text-sm text-ink-900">
                          <PersonLink id={p.user} name={p.name || p.email} className="block truncate" />
                          <span className="block truncate text-xs text-ink-400">{p.oppgaver.join(', ')}</span>
                        </span>
                        <Button className="flex-shrink-0 !py-2.5" disabled={busyUserId === p.user} onClick={() => onCheckin(p.user, v.shift)}>
                          Sjekk inn
                        </Button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </Card>
          ))}
        </div>
      )}
    </section>
  )
}
