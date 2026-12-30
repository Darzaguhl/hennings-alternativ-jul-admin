import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError } from '../../api/client'
import type { DonorHistory as History, DonorHistoryEvent, DonorNoteKind } from '../../types'
import { Badge, Button, ErrorText, Input, Label, Select } from '../ui'
import { useUnsavedChanges } from '../unsaved'
import PlanSuggestions from '../matplan/PlanSuggestions'
import { STATUS_LABEL, STATUS_TONE, kr, trim } from '../matplan/shared'

const KIND_LABEL: Record<DonorNoteKind, string> = { note: 'Notat', call: 'Samtale', meeting: 'Møte', email: 'E-post' }
const CATEGORY_LABEL: Record<string, string> = {
  tilbud: 'Tilbud', svar: 'Svar', sporsmal: 'Spørsmål', avslag: 'Avslag', takk: 'Takk', faktura: 'Faktura', annet: 'Annet',
}
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' })
const today = () => new Date().toLocaleDateString('sv-SE')
const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message || fallback : fallback)

// The message itself, folded away, where the reader cannot go to Henvendelser without losing their place.
function Body({ text }: { text: string }) {
  if (!text) return null
  return (
    <details className="mt-0.5">
      <summary className="cursor-pointer text-xs font-medium text-green-800">Les meldingen</summary>
      <p className="mt-1 whitespace-pre-wrap text-ink-600">{text}</p>
    </details>
  )
}

function Event({ e, compact, onDeleteNote }: { e: DonorHistoryEvent; compact: boolean; onDeleteNote: (id: number) => void }) {
  if (e.type === 'message' && e.direction === 'out') {
    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="success">Sendt</Badge>
          <span className="font-medium">{e.title}</span>
        </div>
        {e.to_email && <p className="text-xs text-ink-400">Til {e.to_email}</p>}
        {compact && <Body text={e.body} />}
      </>
    )
  }
  if (e.type === 'message') {
    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">Melding</Badge>
          {e.category && <Badge tone="neutral">{CATEGORY_LABEL[e.category] ?? e.category}</Badge>}
          {e.status === 'new' && <Badge tone="warning">Ny</Badge>}
          <span className="font-medium">{e.title}</span>
        </div>
        {e.summary && e.summary !== e.title && <p className="mt-0.5 text-ink-600">{e.summary}</p>}
        {compact ? <Body text={e.body} /> : <p className="text-xs text-ink-400">Åpnes under Henvendelser</p>}
      </>
    )
  }
  if (e.type === 'note') {
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone="success">{KIND_LABEL[e.kind]}</Badge>
          <button className="text-xs text-ink-400 underline" onClick={() => onDeleteNote(e.id)}>
            Slett
          </button>
        </div>
        <p className="mt-0.5 whitespace-pre-wrap">{e.text}</p>
        {e.by && <p className="text-xs text-ink-400">{e.by}</p>}
      </>
    )
  }
  const amount = e.quantity_received ?? e.quantity_confirmed ?? e.quantity_requested
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={STATUS_TONE[e.status]}>{STATUS_LABEL[e.status]}</Badge>
        <span className="font-medium">{e.item_name}</span>
        <span className="text-ink-600">
          {amount !== null && `${trim(amount)} ${e.unit}`.trim()}
          {e.estimated_value !== null && ` · ca. ${kr(Number(e.estimated_value))}`} · {e.year}
        </span>
      </div>
      {e.status === 'delivered' && (
        <p className="text-xs text-ink-400">
          {e.thanked_on ? `takket ${day(e.thanked_on)}` : 'ikke takket'} · {e.accounted_on ? `bokført ${day(e.accounted_on)}` : 'ikke bokført'}
        </p>
      )}
      {e.next_action && <p className="text-xs text-ink-600">Neste steg: {e.next_action}</p>}
    </>
  )
}

// A donor's whole story in one place: what they wrote, the calls and meetings we noted down, and every gift,
// newest first, with a total per year. Notes are for what never came in as a message.
// `compact` is the short form beside a food line: only the mail and the notes, and the note form on request.
export default function DonorHistory({
  donorId,
  onNoteAdded,
  compact = false,
  lineId,
  onPlanChanged,
  onDirtyChange,
  version = 0,
}: {
  donorId: number
  onNoteAdded?: () => void
  compact?: boolean
  // The food line it sits beside: what the mail suggests for it is shown on top.
  lineId?: number
  onPlanChanged?: () => void
  onDirtyChange?: (dirty: boolean) => void
  // Raise it to have the history read again, after something changed outside it.
  version?: number
}) {
  const [history, setHistory] = useState<History | null>(null)
  const [error, setError] = useState('')
  const [note, setNote] = useState({ kind: 'call' as DonorNoteKind, text: '', occurred_on: today() })
  const [busy, setBusy] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [writing, setWriting] = useState(!compact)
  const dirty = note.text.trim() !== ''
  useUnsavedChanges(dirty)
  useEffect(() => {
    onDirtyChange?.(dirty)
    return () => onDirtyChange?.(false)
  }, [dirty, onDirtyChange])

  const load = useCallback(
    () =>
      api
        .donorHistory(donorId)
        .then((h) => {
          setHistory(h)
          setError('')
        })
        .catch((err) => setError(message(err, 'Kunne ikke laste historikken.'))),
    [donorId],
  )
  useEffect(() => {
    load()
  }, [load, version])

  const add = async () => {
    setBusy(true)
    setError('')
    try {
      await api.createDonorNote({ donor: donorId, ...note, text: note.text.trim() })
      setNote({ ...note, text: '' })
      await load()
      onNoteAdded?.()
      if (compact) setWriting(false)
    } catch (err) {
      setError(message(err, 'Kunne ikke legge til notatet.'))
    } finally {
      setBusy(false)
    }
  }

  const removeNote = async (id: number) => {
    if (!confirm('Slette dette notatet?')) return
    try {
      await api.deleteDonorNote(id)
      await load()
    } catch (err) {
      setError(message(err, 'Kunne ikke slette notatet.'))
    }
  }

  const events = (history?.events ?? []).filter((e) => !compact || e.type !== 'line')
  const shown = showAll ? events : events.slice(0, compact ? 4 : 12)
  // Newest first. An older mail's suggestion is not offered once a newer one is about the same line.
  const aboutLine = events.flatMap((e) =>
    e.type === 'message' ? (e.plan_suggestions ?? []).filter((s) => s.line === lineId).map((s) => ({ mail: e, s })) : [],
  )
  const offered = aboutLine.filter(({ s }, i) => i === 0 || s.applied)

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-600">{compact ? 'Historikk med giveren' : 'Historikk'}</h3>
        {compact && (
          <Link
            to={`/givere?giver=${donorId}`}
            className="text-xs font-medium text-green-800 underline"
            onClick={(e) => {
              if (dirty && !confirm('Du har noe som ikke er lagret. Gå videre likevel?')) e.preventDefault()
            }}
          >
            Alt om giveren
          </Link>
        )}
      </div>

      {offered.map(({ mail, s }) => (
        <div key={mail.id} className="mb-3 rounded-lg border border-gold-300 bg-gold-300/10 p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-600">
            {s.applied ? 'Brukt fra' : 'Forslag fra'} e-post {day(mail.date)}
          </p>
          <PlanSuggestions
            messageId={mail.id}
            suggestions={[s]}
            showItem={false}
            onChanged={() => {
              load()
              onPlanChanged?.()
            }}
          />
          <Body text={mail.body} />
        </div>
      ))}

      {!writing && (
        <Button variant="secondary" className="mb-3 !px-3 !py-1 !text-xs" onClick={() => setWriting(true)}>
          Noter en samtale
        </Button>
      )}
      {writing && <div className="mb-4 rounded-lg bg-cream-50 p-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label>Type</Label>
            <Select aria-label="Type kontakt" value={note.kind} onChange={(e) => setNote({ ...note, kind: e.target.value as DonorNoteKind })}>
              {(Object.keys(KIND_LABEL) as DonorNoteKind[]).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Dato</Label>
            <Input type="date" aria-label="Dato for kontakten" value={note.occurred_on} onChange={(e) => setNote({ ...note, occurred_on: e.target.value })} />
          </div>
        </div>
        <textarea
          aria-label="Notat om kontakt"
          rows={3}
          maxLength={2000}
          placeholder="Hva skjedde? F.eks. «Ringte, de tenker på 300 kg poteter, svarer innen fredag»"
          value={note.text}
          onChange={(e) => setNote({ ...note, text: e.target.value })}
          className="mt-2 w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none"
        />
        <Button className="mt-2" onClick={add} disabled={busy || !note.text.trim() || !note.occurred_on}>
          {busy ? 'Legger til …' : 'Legg til notat'}
        </Button>
      </div>}
      <ErrorText>{error}</ErrorText>

      {!compact && history && history.years.length > 0 && (
        <div className="mb-3 flex flex-col gap-1 text-sm">
          {history.years.map((y) => (
            <p key={y.year} className="text-ink-900">
              <span className="font-medium">{y.year}</span> · {y.delivered} av {y.lines} mottatt
              {Number(y.kg_received) > 0 && ` · ${trim(y.kg_received)} kg`}
              {Number(y.value_received) > 0 && ` · ca. ${kr(Number(y.value_received))}`}
              {y.declined > 0 && <span className="text-ink-400"> · {y.declined} takket nei</span>}
            </p>
          ))}
        </div>
      )}

      {!history && !error && <p className="text-sm text-ink-600">Laster …</p>}
      {history && events.length === 0 && (
        <p className="text-sm text-ink-600">{compact ? 'Ingen e-poster eller notater ennå.' : 'Ingenting registrert ennå.'}</p>
      )}
      <ol className="flex flex-col gap-3 border-l-2 border-cream-200 pl-4 text-sm text-ink-900">
        {shown.map((e) => (
          <li key={`${e.type}-${e.id}`}>
            <p className="text-xs text-ink-400">{day(e.date)}</p>
            <Event e={e} compact={compact} onDeleteNote={removeNote} />
          </li>
        ))}
      </ol>
      {events.length > shown.length && (
        <button className="mt-3 text-sm font-medium text-green-800 underline" onClick={() => setShowAll(true)}>
          Vis alle ({events.length})
        </button>
      )}
    </div>
  )
}
