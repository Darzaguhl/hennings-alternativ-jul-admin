import { useState } from 'react'
import { api, ApiError } from '../api/client'
import type { Standing } from '../types'
import { Badge, Button, ErrorText, Input } from './ui'
import { explainStanding, STANDING_LABEL, STANDING_TONE } from './standing'
import { useUnsavedChanges } from './unsaved'

const day = (iso: string) => new Date(iso).toLocaleDateString('no-NO', { day: 'numeric', month: 'long', year: 'numeric' })

// One volunteer's internal standing: what it's based on, and «Marker som avklart» for one to follow up (which
// needs a reason). Admin-only, never shown to the volunteer.
export default function StandingPanel({ row, onChanged }: { row: Standing; onChanged: () => void }) {
  // The reason being written; null until the button is pressed.
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useUnsavedChanges(!!note?.trim())

  const run = async (action: () => Promise<unknown>, failure: string) => {
    setBusy(true)
    setError('')
    try {
      await action()
      onChanged()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : failure)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 text-sm text-ink-900">
      <p>
        <Badge tone={STANDING_TONE[row.standing]}>{STANDING_LABEL[row.standing]}</Badge>
      </p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
        <dt className="text-ink-600">Arrangementer</dt>
        <dd>{row.events}</dd>
        <dt className="text-ink-600">Møtt</dt>
        <dd>{row.attended + row.walk_ins}</dd>
        <dt className="text-ink-600">Uteblitt</dt>
        <dd>
          {row.no_shows}
          {row.excused > 0 && ` (${row.excused} unntatt)`}
        </dd>
        <dt className="text-ink-600">Kommende</dt>
        <dd>{row.upcoming}</dd>
        <dt className="text-ink-600">Fremhevinger</dt>
        <dd>{row.commendations}</dd>
        <dt className="text-ink-600">Vurderinger</dt>
        <dd>
          Bra {row.ratings.bra} · Bekymring {row.ratings.bekymring}
        </dd>
      </dl>
      {explainStanding(row) && <p className="text-red-600">Følg opp: {explainStanding(row)}</p>}
      {row.flagged && (
        <p className="text-red-600">
          Satt for hånd {day(row.flagged.at)}
          {row.flagged.by && ` av ${row.flagged.by}`}: «{row.flagged.note}»
        </p>
      )}
      {row.cleared && (
        <p className="text-green-800">
          ✓ Avklart {day(row.cleared.at)}
          {row.cleared.by && ` av ${row.cleared.by}`}: «{row.cleared.note}»{' '}
          <button
            className="text-xs text-ink-600 underline"
            disabled={busy}
            onClick={() => run(() => api.unmarkStandingCleared(row.user), 'Kunne ikke angre.')}
          >
            Angre
          </button>
        </p>
      )}

      {row.standing === 'concern' &&
        (note === null ? (
          <Button variant="secondary" className="self-start" onClick={() => setNote('')}>
            Marker som avklart
          </Button>
        ) : (
          <div className="flex flex-col gap-2 rounded-lg bg-cream-100 p-3">
            <p className="text-xs text-ink-600">
              Det som har skjedd til nå teller ikke lenger. «Følg opp» kommer tilbake hvis det skjer noe nytt.
            </p>
            <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Hva er avklart?" autoFocus />
            <div className="flex gap-2">
              <Button
                disabled={busy || !note.trim()}
                onClick={() => run(() => api.markStandingCleared(row.user, note.trim()), 'Kunne ikke lagre.')}
              >
                Lagre
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setNote(null)}>
                Avbryt
              </Button>
            </div>
          </div>
        ))}
      <ErrorText>{error}</ErrorText>
    </div>
  )
}
