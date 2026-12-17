import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import type { PlacementsUnpublished, PracticeLink } from '../types'
import { useEvents } from '../context/EventContext'
import { Button, Card, ErrorText } from './ui'

const when = (iso: string) =>
  new Date(iso).toLocaleString('no-NO', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })

// «Publiser»: tells the volunteers where they are placed, by e-mail (and a notification in the app).
// Planning is a draft until then. A later publish sends only what has changed since the last one.
export default function PublishBar({ eventId, version, onPublished }: { eventId: number; version: unknown; onPublished: () => void }) {
  const { selectedEvent } = useEvents()
  const practice = selectedEvent?.id === eventId && selectedEvent.is_rehearsal
  const [shown, setShown] = useState<PracticeLink[]>([])
  const [state, setState] = useState<PlacementsUnpublished | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api.unpublishedPlacements(eventId).then(setState).catch(() => setState(null))
  }, [eventId])

  // Reload whenever the planning has changed (a placement was made or moved).
  useEffect(load, [load, version])

  if (!state) return null
  const changes = state.new + state.changed + state.removed

  const publish = async () => {
    const parts = [
      state.new ? `${state.new} nye` : '',
      state.changed ? `${state.changed} endret` : '',
      state.removed ? `${state.removed} fjernet` : '',
    ].filter(Boolean)
    if (
      !practice &&
      !confirm(
        `Sende e-post til ${state.people} ${state.people === 1 ? 'person' : 'personer'} (${parts.join(', ')})? ` +
          'Bare det som har endret seg siden sist blir sendt. Det kan ikke angres.',
      )
    ) {
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const sent = await api.publishPlacements(eventId)
      if (sent.practice_links) {
        setShown(sent.practice_links)
        setMessage(`Øvelse: ingenting er sendt. Slik ville ${sent.people} ${sent.people === 1 ? 'person' : 'personer'} fått det.`)
      } else {
        setMessage(`Sendt til ${sent.people} ${sent.people === 1 ? 'person' : 'personer'}.`)
      }
      load()
      onPublished()
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Kunne ikke publisere.' : 'Kunne ikke publisere.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="mb-4 !p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 text-sm text-ink-700">
          {changes > 0 ? (
            <>
              <strong className="text-ink-900">Ikke publisert:</strong>{' '}
              {[
                state.new ? `${state.new} nye` : '',
                state.changed ? `${state.changed} endret` : '',
                state.removed ? `${state.removed} fjernet` : '',
              ]
                .filter(Boolean)
                .join(' · ')}{' '}
              <span className="text-ink-600">
                ({state.people} {state.people === 1 ? 'person' : 'personer'})
              </span>
            </>
          ) : (
            <>
              <strong className="text-green-800">Alt er publisert.</strong>{' '}
              <span className="text-ink-600">
                {state.last_published_at ? `Sist ${when(state.last_published_at)}.` : 'Ingen plassert ennå.'}
              </span>
            </>
          )}
          {message && <span className="ml-2 text-green-800">{message}</span>}
        </div>
        <Button onClick={publish} disabled={busy || changes === 0} className="!py-1.5 !text-xs">
          {busy ? 'Sender …' : practice ? 'Publiser (øvelse)' : 'Publiser på e-post'}
        </Button>
      </div>
      <p className="mt-1 text-xs text-ink-400">
        {practice
          ? 'Dette er en øvelse: ingen e-post eller varsler sendes. Dere ser hva hver person ville fått.'
          : 'Frivillige får e-post (og varsel i appen) om hvor de er satt opp. Før det er planen et utkast bare dere ser.'}
      </p>
      <ErrorText>{error}</ErrorText>
      {shown.length > 0 && (
        <div className="mt-3 border-t border-cream-200 pt-3">
          <p className="mb-2 text-xs font-semibold text-ink-700">
            Det de oppdiktede frivillige ville fått. «Min plan» åpner siden de ville sett:
          </p>
          <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto text-sm">
            {shown.map((item) => (
              <li key={item.link ?? item.name} className="rounded-lg bg-cream-50 px-3 py-2">
                <div className="flex items-center justify-between gap-3">
                  <strong className="text-ink-900">{item.name}</strong>
                  {item.link && (
                    <a href={item.link} target="_blank" rel="noreferrer" className="text-xs text-green-800 underline">
                      Åpne Min plan
                    </a>
                  )}
                </div>
                <ul className="mt-1 list-disc pl-5 text-xs text-ink-600">
                  {item.lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}
