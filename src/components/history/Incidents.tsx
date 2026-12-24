import { useCallback, useEffect, useState } from 'react'
import { useEvents } from '../../context/EventContext'
import { api, ApiError } from '../../api/client'
import type { IncidentKind, LiveEntry } from '../../types'
import IncidentEntry from '../IncidentEntry'
import { Card, ErrorText } from '../ui'
import { canRunEvent } from '../../utils/roles'

const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message || fallback : fallback)
const day = (iso: string) => new Date(iso).toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' })

// Everything reported during the event, vakt by vakt, newest first. What was left open can be closed here.
export default function Incidents() {
  const { selectedEvent } = useEvents()
  const [log, setLog] = useState<LiveEntry[] | null>(null)
  const [kinds, setKinds] = useState<IncidentKind[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const eventId = selectedEvent?.id
  const allowed = canRunEvent(selectedEvent?.viewer_role)
  const load = useCallback(() => {
    if (eventId === undefined || !allowed) return Promise.resolve()
    return api
      .incidents(eventId)
      .then((reply) => {
        setLog(reply.log)
        setKinds(reply.incident_kinds)
      })
      .catch((err) => setError(message(err, 'Kunne ikke laste hendelsene.')))
  }, [eventId, allowed])

  useEffect(() => {
    setLog(null)
    load()
  }, [load])

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!allowed) return <p className="text-ink-600">Kun ledere og admin har tilgang til hendelsene.</p>

  const handle = async (entry: LiveEntry, resolution: string) => {
    setBusy(true)
    setError('')
    try {
      await api.handleIncident(selectedEvent.id, entry.id, resolution)
    } catch (err) {
      setError(message(err, 'Kunne ikke lagre.'))
    } finally {
      await load()
      setBusy(false)
    }
  }

  const newestFirst = [...(log ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))
  const vakter = [...new Set(newestFirst.map((e) => e.shift))].map((id) => newestFirst.filter((e) => e.shift === id))

  return (
    <div>
      <ErrorText>{error}</ErrorText>
      {!log && !error && <p className="text-ink-600">Laster …</p>}
      {log && log.length === 0 && (
        <Card>
          <p className="text-ink-600">Ingen hendelser er meldt.</p>
        </Card>
      )}
      <div className="flex flex-col gap-4">
        {vakter.map((entries) => (
          <Card key={entries[0].shift}>
            <h3 className="font-semibold text-green-900">
              {entries[0].vakt}{' '}
              <span className="text-sm font-normal text-ink-600">{day(entries[entries.length - 1].created_at)}</span>
            </h3>
            <ul className="mt-1">
              {entries.map((entry) => (
                <IncidentEntry
                  key={entry.key}
                  entry={entry}
                  label={kinds.find((k) => k.value === entry.kind)?.label ?? 'Hent hjelp'}
                  showVakt={false}
                  open={open === entry.key}
                  busy={busy}
                  onToggle={() => setOpen(open === entry.key ? null : entry.key)}
                  onHandle={handle}
                />
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  )
}
