import { useState, type FormEvent } from 'react'
import type { PlanLine } from '../../types'
import { Button, Input } from '../ui'

// «Mottatt» on a row asks how much came, already filled in with what we expected, so confirming is one more press.
export default function ReceiveForm({
  line,
  onSave,
  onCancel,
}: {
  line: PlanLine
  /** The amount as the server takes it, or null when nothing is written. */
  onSave: (quantity: string | null) => void
  onCancel: () => void
}) {
  const expected = line.quantity_received ?? line.quantity_confirmed ?? line.quantity_requested
  const [text, setText] = useState(expected === null ? '' : String(Number(expected)).replace('.', ','))
  const cleaned = text.trim().replace(',', '.')
  const valid = cleaned === '' || Number(cleaned) >= 0

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (valid) onSave(cleaned === '' ? null : cleaned)
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation() // inside a side panel, Esc closes the question, not the panel
        onCancel()
      }}
      className="flex flex-wrap items-center justify-end gap-2"
    >
      <span className="text-sm text-ink-900">Hvor mye kom av {line.item_name}?</span>
      <div className="w-24">
        <Input
          autoFocus
          onFocus={(e) => e.target.select()}
          inputMode="decimal"
          aria-label={`Hvor mye kom: ${line.item_name}`}
          aria-invalid={!valid}
          placeholder="Antall"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      {line.unit && <span className="text-xs text-ink-600">{line.unit}</span>}
      <Button type="submit" className="!px-3 !py-1 !text-xs" disabled={!valid}>
        Lagre
      </Button>
      <button type="button" className="text-xs text-ink-600 underline" onClick={onCancel}>
        Avbryt
      </button>
    </form>
  )
}
