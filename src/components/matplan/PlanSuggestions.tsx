import { useState } from 'react'
import { api } from '../../api/client'
import type { DonorMessage, PlanSuggestion } from '../../types'
import { Button, ErrorText } from '../ui'
import { STATUS_LABEL, message, shortDate, trim, when } from './shared'

const describe = ({ changes: c, unit }: PlanSuggestion) =>
  [
    c.status && (c.status === 'declined' ? 'Takket nei' : STATUS_LABEL[c.status]),
    c.quantity_confirmed && `${trim(c.quantity_confirmed)} ${unit}`.trim(),
    c.quantity_requested && `${trim(c.quantity_requested)} ${unit}`.trim(),
    c.pickup_from && `hentes ${when(c.pickup_from)}`,
    c.delivery_date && `dato ${shortDate(c.delivery_date)}`,
    c.pickup_address,
    c.needs_cold && 'trenger kjøling',
    c.expiry_date && `holdbar til ${shortDate(c.expiry_date)}`,
  ]
    .filter(Boolean)
    .join(' · ')

// What an email would change in the food plan. Nothing changes until «Bruk» is pressed.
export default function PlanSuggestions({
  messageId,
  suggestions,
  showItem = true,
  onChanged,
}: {
  messageId: number
  suggestions: PlanSuggestion[]
  showItem?: boolean
  onChanged: (updated: DonorMessage) => void
}) {
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState('')

  const run = async (line: number, undo: boolean) => {
    setBusy(line)
    setError('')
    try {
      onChanged(await (undo ? api.undoPlanSuggestion(messageId, line) : api.applyPlanSuggestion(messageId, line)))
    } catch (err) {
      setError(message(err, 'Det gikk ikke.'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-2 text-sm text-ink-900">
      {suggestions.map((s) => (
        <div key={s.line} className="flex items-start justify-between gap-3">
          <p className="min-w-0">
            {showItem && <span className="font-medium">{s.item_name} → </span>}
            {describe(s)}
            {s.warning && <span className="block text-xs text-gold-600">{s.warning}</span>}
            {s.applied && (
              <span className="block text-xs text-ink-400">
                {s.created ? 'Lagt til' : 'Brukt'} av {s.applied.by}
                {s.created && '. «Angre» fjerner linjen.'}
              </span>
            )}
          </p>
          {s.applied ? (
            <button
              className="shrink-0 text-xs font-medium text-green-800 underline disabled:opacity-40"
              disabled={busy !== null}
              aria-label={`Angre: ${s.item_name}`}
              onClick={() => run(s.line, true)}
            >
              Angre
            </button>
          ) : (
            Object.keys(s.changes).length > 0 && (
              <Button className="shrink-0 !px-3 !py-1 !text-xs" disabled={busy !== null} aria-label={`Bruk: ${s.item_name}`} onClick={() => run(s.line, false)}>
                Bruk
              </Button>
            )
          )}
        </div>
      ))}
      <ErrorText>{error}</ErrorText>
    </div>
  )
}
