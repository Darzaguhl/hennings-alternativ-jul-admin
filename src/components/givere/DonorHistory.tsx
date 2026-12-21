import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../../api/client'
import type { DonorHistory as History, DonorHistoryEvent, DonorNoteKind } from '../../types'
import { Badge, Button, ErrorText, Input, Label, Select } from '../ui'
import { STATUS_LABEL, STATUS_TONE, kr, trim } from '../matplan/shared'

const KIND_LABEL: Record<DonorNoteKind, string> = { note: 'Notat', call: 'Samtale', meeting: 'Møte', email: 'E-post' }
const CATEGORY_LABEL: Record<string, string> = {
  tilbud: 'Tilbud', svar: 'Svar', sporsmal: 'Spørsmål', avslag: 'Avslag', takk: 'Takk', faktura: 'Faktura', annet: 'Annet',
}
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' })
const today = () => new Date().toLocaleDateString('sv-SE')
const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message || fallback : fallback)

function Event({ e, onDeleteNote }: { e: DonorHistoryEvent; onDeleteNote: (id: number) => void }) {
  if (e.type === 'message' && e.direction === 'out') {
    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="success">Sendt</Badge>
          <span className="font-medium">{e.title}</span>
        </div>
        {e.to_email && <p className="text-xs text-ink-400">Til {e.to_email}</p>}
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
        <p className="text-xs text-ink-400">Åpnes under Henvendelser</p>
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
export default function DonorHistory({ donorId, onNoteAdded }: { donorId: number; onNoteAdded: () => void }) {
  const [history, setHistory] = useState<History | null>(null)
  const [error, setError] = useState('')
  const [note, setNote] = useState({ kind: 'call' as DonorNoteKind, text: '', occurred_on: today() })
  const [busy, setBusy] = useState(false)
  const [showAll, setShowAll] = useState(false)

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
  }, [load])

  const add = async () => {
    setBusy(true)
    setError('')
    try {
      await api.createDonorNote({ donor: donorId, ...note, text: note.text.trim() })
      setNote({ ...note, text: '' })
      await load()
      onNoteAdded()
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

  const events = history?.events ?? []
  const shown = showAll ? events : events.slice(0, 12)

  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Historikk</h3>

      <div className="mb-4 rounded-lg bg-cream-50 p-3">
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
      </div>
      <ErrorText>{error}</ErrorText>

      {history && history.years.length > 0 && (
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
      {history && events.length === 0 && <p className="text-sm text-ink-600">Ingenting registrert ennå.</p>}
      <ol className="flex flex-col gap-3 border-l-2 border-cream-200 pl-4 text-sm text-ink-900">
        {shown.map((e) => (
          <li key={`${e.type}-${e.id}`}>
            <p className="text-xs text-ink-400">{day(e.date)}</p>
            <Event e={e} onDeleteNote={removeNote} />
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
