import { useCallback, useEffect, useState } from 'react'
import { useEvents } from '../context/EventContext'
import { api, ApiError } from '../api/client'
import type { FeedbackItem } from '../types'
import FeedbackEntry from '../components/FeedbackEntry'
import { Card, ErrorText, PageHeader, Segmented } from '../components/ui'
import { canRunEvent, worksTheEvent } from '../utils/roles'

// Volunteers' comments on where they have been placed («Tilbakemelding» in the app and on «Min side»). If the
// event has an AI chosen (Arrangement), it has sorted each one and suggested what to do; a person reads,
// answers and decides. Nothing here changes a placement by itself.
export default function Tilbakemeldinger() {
  const { selectedEvent } = useEvents()
  const role = selectedEvent?.viewer_role
  const canSee = worksTheEvent(role) || role === 'shift_leader'
  const eventId = selectedEvent?.id
  const [items, setItems] = useState<FeedbackItem[] | null>(null)
  const [view, setView] = useState<'open' | 'all'>('open')
  const [error, setError] = useState('')

  const load = useCallback(() => {
    if (eventId === undefined || !canSee) return
    api
      .feedback(eventId, view === 'all')
      .then((reply) => {
        setItems(reply.items)
        setError('')
      })
      .catch((err) => setError(err instanceof ApiError ? err.message || 'Kunne ikke laste.' : 'Kunne ikke laste.'))
  }, [eventId, canSee, view])

  useEffect(() => {
    setItems(null)
    load()
  }, [load])

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!canSee) return <p className="text-ink-600">Du har ikke tilgang til tilbakemeldingene.</p>

  return (
    <div>
      <PageHeader
        title="Tilbakemeldinger"
        subtitle={
          canRunEvent(role)
            ? 'Det frivillige har skrevet om plasseringen sin'
            : 'Det frivillige har skrevet om plasseringen sin på oppgavene du leder'
        }
      />
      <div className="mb-4">
        <Segmented
          label="Vis"
          value={view}
          onChange={setView}
          options={[
            { value: 'open', label: 'Venter på svar' },
            { value: 'all', label: 'Alle' },
          ]}
        />
      </div>
      <ErrorText>{error}</ErrorText>
      {items === null ? (
        !error && <p className="text-ink-600">Laster …</p>
      ) : items.length === 0 ? (
        <Card>
          <p className="text-ink-600">{view === 'all' ? 'Ingen har sendt tilbakemelding ennå.' : 'Ingen venter på svar.'}</p>
        </Card>
      ) : (
        <Card className="!p-4">
          <div className="flex flex-col divide-y divide-cream-200">
            {items.map((item) => (
              <FeedbackEntry
                key={item.id}
                item={item}
                onChange={load}
                signup={canRunEvent(role) ? `/paameldinger?person=${item.volunteer.id}` : undefined}
                heading={
                  <>
                    <strong className="text-ink-900">{item.volunteer.name}</strong>
                    <span className="text-ink-600">
                      {item.oppgave ?? 'Ukjent oppgave'} · {item.shift.title}
                    </span>
                  </>
                }
              />
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
