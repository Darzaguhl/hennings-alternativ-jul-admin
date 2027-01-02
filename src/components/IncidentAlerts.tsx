import { useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import type { IncidentAlerts as Alerts } from '../types'
import { Card, ErrorText, Switch } from './ui'

const message = (err: unknown) => (err instanceof ApiError ? err.message || 'Kunne ikke lagre.' : 'Kunne ikke lagre.')

// Who gets a push on the phone when a leader marks a hendelse «haster».
export default function IncidentAlerts({ eventId }: { eventId: number }) {
  const [data, setData] = useState<Alerts | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setData(null)
    api.incidentAlerts(eventId).then(setData).catch((err) => setError(message(err)))
  }, [eventId])

  const toggle = async (value: string, on: boolean) => {
    if (!data) return
    setBusy(true)
    setError('')
    try {
      setData(await api.setIncidentAlerts(eventId, on ? [...data.to, value] : data.to.filter((v) => v !== value)))
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Varsel ved hastehendelser</h2>
      <p className="mb-3 text-sm text-ink-600">
        Når noen melder en hendelse som haster, får disse et varsel på telefonen. Det når bare dem som har appen med
        varsler slått på. Teksten i hendelsen er ikke med i varselet.
      </p>
      <div className="flex flex-col divide-y divide-cream-200">
        {data?.groups.map((g) => (
          <Switch
            key={g.value}
            label={g.label}
            hint={`${g.people} ${g.people === 1 ? 'person' : 'personer'} · ${g.with_app} med varsler på telefonen`}
            checked={data.to.includes(g.value)}
            disabled={busy}
            onChange={(on) => toggle(g.value, on)}
          />
        ))}
      </div>
      {data && data.to.length === 0 && <p className="mt-2 text-sm font-semibold text-gold-600">Ingen får varsel nå.</p>}
      <ErrorText>{error}</ErrorText>
    </Card>
  )
}
