import { useEffect, useRef, useState } from 'react'
import type { IncidentKind, Live, LiveEntry } from '../types'
import { Badge, Button, Card, Select } from './ui'
import IncidentEntry from './IncidentEntry'
import { emptyDraft, showHelpCard, type IncidentDraft } from '../utils/incidents'

// «Hendelser»: what the leaders tell each other during the vakt. One line each; a long one is cut with «…»
// and opens when pressed.
export default function IncidentPanel({
  vakter,
  log,
  kinds,
  busy,
  draft,
  onDraft,
  onReport,
  onHandle,
}: {
  // The vakter on the screen.
  vakter: Live[]
  log: LiveEntry[]
  kinds: IncidentKind[]
  busy: boolean
  draft: IncidentDraft | null
  onDraft: (draft: IncidentDraft | null) => void
  onReport: () => void
  onHandle: (entry: LiveEntry, resolution: string) => void
}) {
  const [open, setOpen] = useState<string | null>(null)
  const unfinished = log.filter((e) => e.closed_at === null).length
  const shown = vakter.map((v) => v.shift.id)
  const newest = shown[shown.length - 1]
  // The help requests that have a card on the screen.
  const asked = new Set(vakter.flatMap((v) => v.help.map((h) => h.id)))

  return (
    <Card className="!p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-ink-600">
          Hendelser
          {unfinished > 0 && <Badge tone="warning">{unfinished} åpne</Badge>}
        </h2>
        {!draft && (
          <Button onClick={() => onDraft(emptyDraft(newest))} className="!px-3 !py-1.5 !text-xs">
            Meld hendelse
          </Button>
        )}
      </div>

      {draft && <ReportForm vakter={vakter} kinds={kinds} busy={busy} draft={draft} onDraft={onDraft} onReport={onReport} />}

      {log.length === 0 ? (
        <p className="mt-2 text-sm text-ink-600">Ingenting er meldt.</p>
      ) : (
        <ul className="mt-2 max-h-80 overflow-y-auto lg:max-h-[70vh]">
          {log.map((entry) => (
            <IncidentEntry
              key={entry.key}
              entry={entry}
              label={kinds.find((k) => k.value === entry.kind)?.label ?? 'Hent hjelp'}
              showVakt={vakter.length > 1 || !shown.includes(entry.shift)}
              open={open === entry.key}
              busy={busy}
              onToggle={() => setOpen(open === entry.key ? null : entry.key)}
              onHandle={onHandle}
              onShowRequest={entry.type === 'help' && asked.has(entry.id) ? () => showHelpCard(entry.id) : undefined}
            />
          ))}
        </ul>
      )}
    </Card>
  )
}

function ReportForm({
  vakter,
  kinds,
  busy,
  draft,
  onDraft,
  onReport,
}: {
  vakter: Live[]
  kinds: IncidentKind[]
  busy: boolean
  draft: IncidentDraft
  onDraft: (draft: IncidentDraft | null) => void
  onReport: () => void
}) {
  const text = useRef<HTMLTextAreaElement>(null)
  // Also when another card's «Meld hendelse» is pressed while the form is open.
  useEffect(() => {
    text.current?.focus()
  }, [draft.shift, draft.slot])

  // What it can be about: each vakt on the screen as a whole, or one of its oppgaver.
  const where = vakter.flatMap((v) => {
    const suffix = vakter.length > 1 ? ` – ${v.shift.title}` : ''
    return [
      { value: `${v.shift.id}:`, label: `Hele vakten${suffix}` },
      ...v.stations.map((s) => ({ value: `${v.shift.id}:${s.id}`, label: `${s.name}${suffix}` })),
    ]
  })
  const chosen = `${draft.shift}:${draft.slot ?? ''}`

  return (
    <form
      className="mt-2 flex flex-col gap-2 rounded-lg bg-cream-100 p-2"
      onSubmit={(e) => {
        e.preventDefault()
        onReport()
      }}
    >
      <Select
        aria-label="Hvor"
        value={chosen}
        onChange={(e) => {
          const [shift, slot] = e.target.value.split(':')
          onDraft({ ...draft, shift: Number(shift), slot: slot ? Number(slot) : null })
        }}
      >
        {/* The vakt ended while this was being written: it still belongs to that one. */}
        {!where.some((w) => w.value === chosen) && <option value={chosen}>Vakten som nettopp sluttet</option>}
        {where.map((w) => (
          <option key={w.value} value={w.value}>
            {w.label}
          </option>
        ))}
      </Select>
      <Select aria-label="Hva gjelder det" required value={draft.kind} onChange={(e) => onDraft({ ...draft, kind: e.target.value })}>
        <option value="" disabled>
          Hva gjelder det?
        </option>
        {kinds.map((k) => (
          <option key={k.value} value={k.value}>
            {k.label}
          </option>
        ))}
      </Select>
      <label className="text-xs text-ink-600">
        Hva har skjedd?
        <textarea
          ref={text}
          required
          rows={3}
          maxLength={1000}
          value={draft.text}
          onChange={(e) => onDraft({ ...draft, text: e.target.value })}
          className="mt-0.5 block w-full rounded-md border border-cream-300 bg-white px-2 py-1 text-sm text-ink-900"
        />
      </label>
      <p className="text-xs text-ink-600">Alle ledere på vakten kan lese det. Ikke skriv navn på gjester eller frivillige.</p>
      <label className="flex items-center gap-2 text-sm text-ink-900">
        <input type="checkbox" checked={draft.urgent} onChange={(e) => onDraft({ ...draft, urgent: e.target.checked })} />
        Haster
      </label>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || !draft.text.trim()} className="!px-3 !py-1.5 !text-xs">
          Send
        </Button>
        <Button type="button" variant="secondary" onClick={() => onDraft(null)} className="!px-3 !py-1.5 !text-xs">
          Avbryt
        </Button>
      </div>
    </form>
  )
}
