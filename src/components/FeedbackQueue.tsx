import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import type { FeedbackItem } from '../types'
import { Badge, Button, Card, ErrorText } from './ui'

const CATEGORY: Record<string, string> = {
  kan_ikke_komme: 'Kan ikke komme',
  vil_bytte: 'Vil bytte',
  helse_sikkerhet: 'Helse / sikkerhet',
  sporsmal: 'Spørsmål',
  annet: 'Annet',
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('no-NO', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })

// Volunteers' comments on where they have been placed («Tilbakemelding» in the app). If the event has an
// AI chosen (Arrangement), it has sorted each one and suggested what to do; a person reads and decides.
// Nothing here changes a placement by itself.
export default function FeedbackQueue({ eventId, version }: { eventId: number; version: unknown }) {
  const [items, setItems] = useState<FeedbackItem[] | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api
      .feedback(eventId, showAll)
      .then((reply) => setItems(reply.items))
      .catch(() => setItems(null))
  }, [eventId, showAll])

  useEffect(load, [load, version])

  const mark = async (item: FeedbackItem, status: 'new' | 'handled' | 'dismissed') => {
    setError('')
    try {
      await api.handleFeedback(eventId, item.id, status)
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Kunne ikke lagre.' : 'Kunne ikke lagre.')
    }
  }

  if (items === null || (items.length === 0 && !showAll)) return null

  return (
    <Card className="mb-4 !p-3">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-600">
          Tilbakemeldinger{!showAll && ` (${items.length})`}
        </h2>
        <button className="text-xs text-ink-600 underline" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Vis bare åpne' : 'Vis alle'}
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-col divide-y divide-cream-200">
        {items.map((item) => (
          <div key={item.id} className={`py-3 first:pt-0 last:pb-0 ${item.status !== 'new' ? 'opacity-60' : ''}`}>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <strong className="text-ink-900">{item.volunteer.name}</strong>
              <span className="text-ink-600">
                {item.oppgave ?? 'Ukjent oppgave'} · {item.shift.title}
              </span>
              <span className="text-xs text-ink-400">{when(item.created_at)}</span>
              {item.ai.status === 'done' && (
                <>
                  <Badge tone={item.ai.category === 'helse_sikkerhet' ? 'critical' : 'neutral'}>
                    {CATEGORY[item.ai.category] ?? item.ai.category}
                  </Badge>
                  {item.ai.urgency === 'haster' && <Badge tone="warning">Haster</Badge>}
                </>
              )}
              {item.status !== 'new' && <Badge tone="success">{item.status === 'handled' ? 'Ferdig' : 'Avvist'}</Badge>}
            </div>
            <p className="mt-1 whitespace-pre-wrap text-sm text-ink-900">{item.message}</p>
            {item.ai.status === 'done' ? (
              <div className="mt-1 rounded-lg bg-cream-100 px-3 py-2 text-xs text-ink-700">
                <div>
                  <span className="font-semibold">Oppsummert:</span> {item.ai.summary}
                </div>
                {item.ai.suggestion && (
                  <div>
                    <span className="font-semibold">Forslag:</span> {item.ai.suggestion}
                    {item.ai.wished_oppgave && ` (ønsker ${item.ai.wished_oppgave})`}
                  </div>
                )}
                <div className="text-ink-400">Sortert av AI. Les selve meldingen og avgjør selv.</div>
              </div>
            ) : (
              item.ai.status === 'failed' && (
                <p className="mt-1 text-xs text-ink-400">AI fikk ikke sortert denne. Les den selv.</p>
              )
            )}
            <div className="mt-2 flex gap-2">
              {item.status === 'new' ? (
                <>
                  <Button className="!py-1 !text-xs" onClick={() => mark(item, 'handled')}>
                    Ferdig
                  </Button>
                  <Button variant="secondary" className="!py-1 !text-xs" onClick={() => mark(item, 'dismissed')}>
                    Avvis
                  </Button>
                </>
              ) : (
                <Button variant="secondary" className="!py-1 !text-xs" onClick={() => mark(item, 'new')}>
                  Åpne igjen
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}
