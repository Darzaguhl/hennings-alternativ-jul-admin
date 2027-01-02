import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'
import type { FeedbackItem } from '../types'
import FeedbackEntry from './FeedbackEntry'
import { Card } from './ui'

// Volunteers' comments on where they have been placed («Tilbakemelding» in the app and on «Min side»). If the
// event has an AI chosen (Arrangement), it has sorted each one and suggested what to do; a person reads,
// answers and decides. Nothing here changes a placement by itself. Always shown, so that the ones dealt with
// can be found again.
export default function FeedbackQueue({ eventId, version }: { eventId: number; version: unknown }) {
  const [items, setItems] = useState<FeedbackItem[] | null>(null)
  const [showAll, setShowAll] = useState(false)

  const load = useCallback(() => {
    api
      .feedback(eventId, showAll)
      .then((reply) => setItems(reply.items))
      .catch(() => setItems(null))
  }, [eventId, showAll])

  useEffect(load, [load, version])

  if (items === null) return null

  return (
    <Card className="mb-4 !p-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-600">
          Tilbakemeldinger{!showAll && ` (${items.length})`}
        </h2>
        <button className="text-xs text-ink-600 underline" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Vis bare åpne' : 'Vis alle'}
        </button>
      </div>
      {items.length === 0 ? (
        <p className="mt-1 text-sm text-ink-600">
          {showAll ? 'Ingen har sendt tilbakemelding ennå.' : 'Ingen venter på svar.'}
        </p>
      ) : (
        <div className="mt-2 flex flex-col divide-y divide-cream-200">
          {items.map((item) => (
            <FeedbackEntry
              key={item.id}
              item={item}
              onChange={load}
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
      )}
    </Card>
  )
}
