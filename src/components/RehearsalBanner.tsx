import { useState } from 'react'
import { api, ApiError } from '../api/client'
import { useEvents } from '../context/EventContext'
import { isOwner } from '../utils/roles'
import { Button } from './ui'

// Shown on every page while the øvelse is the selected event, so nobody mistakes it for the real thing.
export default function RehearsalBanner() {
  const { events, selectedEvent, selectEvent, refresh } = useEvents()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!selectedEvent?.is_rehearsal) return null

  const real = events.find((e) => e.is_active) ?? events.find((e) => !e.is_rehearsal)
  const owner = isOwner(selectedEvent.viewer_role)

  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Det gikk ikke.' : 'Det gikk ikke.')
    } finally {
      setBusy(false)
    }
  }

  const startOver = () => {
    if (!confirm('Starte øvelsen på nytt? Alt dere har gjort i øvelsen forsvinner, og en ny lages rundt tiden nå.')) return
    run(async () => {
      const fresh = await api.restartRehearsal(selectedEvent.id)
      await refresh()
      selectEvent(fresh.id)
    })
  }

  const end = () => {
    if (!confirm('Avslutte øvelsen? Øvelsen og alle de oppdiktede frivillige slettes. Det ekte arrangementet røres ikke.')) return
    run(async () => {
      await api.deleteEvent(selectedEvent.id)
      if (real) selectEvent(real.id)
      await refresh()
    })
  }

  return (
    <div role="status" className="mb-6 rounded-xl border border-gold-300 bg-gold-300/30 px-4 py-3 text-sm text-ink-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>
          <strong>Øvelse.</strong> Alt her er oppdiktet, og ingenting sendes til noen: ikke e-post, ikke varsler.
        </p>
        <div className="flex flex-wrap gap-2">
          {real && (
            <Button variant="secondary" className="!px-3 !py-1.5 !text-xs" onClick={() => selectEvent(real.id)}>
              Til det ekte arrangementet
            </Button>
          )}
          {owner && (
            <>
              <Button variant="secondary" className="!px-3 !py-1.5 !text-xs" disabled={busy} onClick={startOver}>
                Start på nytt
              </Button>
              <Button variant="danger" className="!px-3 !py-1.5 !text-xs" disabled={busy} onClick={end}>
                Avslutt øvelsen
              </Button>
            </>
          )}
        </div>
      </div>
      {error && <p className="mt-2 text-red-700">{error}</p>}
    </div>
  )
}
