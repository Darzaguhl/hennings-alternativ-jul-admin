import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { ArtistHistoryEvent, DonorNoteKind } from '../../types'
import { Badge, Button, ErrorText, Input, Label, Select } from '../ui'
import { day, message, SOURCE, STATUS, textarea } from './shared'

const KIND: Record<DonorNoteKind, string> = { note: 'Notat', call: 'Samtale', meeting: 'Møte', email: 'E-post' }
const today = () => new Date().toLocaleDateString('sv-SE')

function Event({ e, onDeleteNote }: { e: ArtistHistoryEvent; onDeleteNote: (id: number) => void }) {
  if (e.type === 'application') {
    return (
      <p>
        <Badge tone={STATUS[e.status].tone}>{STATUS[e.status].label}</Badge> Søknad for julen {e.year} · {SOURCE[e.source]}
      </p>
    )
  }
  if (e.type === 'slot') {
    return (
      <p>
        <Badge tone="success">Spiller</Badge> kl. {e.start_time}–{e.end_time}
        {e.stage && ` · ${e.stage}`}
      </p>
    )
  }
  if (e.type === 'hotel') {
    return (
      <p>
        <Badge tone={e.status === 'avbestilt' ? 'critical' : 'neutral'}>Hotell</Badge> {e.guest_name}
        {e.hotel && ` · ${e.hotel}`} · til {day(e.check_out)}
        {e.status !== 'bekreftet' && ` · ${e.status}`}
      </p>
    )
  }
  if (e.type === 'note') {
    return (
      <>
        <div className="flex items-center justify-between gap-2">
          <Badge tone="success">{KIND[e.kind]}</Badge>
          <button className="text-xs text-ink-400 underline" onClick={() => onDeleteNote(e.id)}>
            Slett
          </button>
        </div>
        <p className="mt-0.5 whitespace-pre-wrap">{e.text}</p>
        {e.by && <p className="text-xs text-ink-400">{e.by}</p>}
      </>
    )
  }
  return (
    <>
      <p>
        <Badge tone={e.direction === 'out' ? 'success' : 'neutral'}>{e.direction === 'out' ? 'Sendt' : 'Mottatt'}</Badge>{' '}
        <span className="font-medium">{e.subject || e.summary || 'Uten emne'}</span>
      </p>
      <p className="text-xs text-ink-400">
        {e.direction === 'out' ? `Til ${e.to_email}` : e.from_email}
        {e.mailbox && ` · ${e.mailbox}`}
      </p>
      <p className="mt-0.5 whitespace-pre-wrap text-ink-600">{e.body}</p>
    </>
  )
}

// Everything about an act in one place, newest first, and a box for what never came in as mail.
export default function ArtistHistory({ artistId, version }: { artistId: number; version: unknown }) {
  const [events, setEvents] = useState<ArtistHistoryEvent[] | null>(null)
  const [note, setNote] = useState({ kind: 'call' as DonorNoteKind, text: '', occurred_on: today() })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(
    () =>
      api
        .artistHistory(artistId)
        .then((h) => setEvents(h.events))
        .catch((err) => setError(message(err, 'Kunne ikke laste historikken.'))),
    [artistId],
  )
  useEffect(() => {
    load()
  }, [load, version])

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try {
      await action()
      await load()
    } catch (err) {
      setError(message(err, 'Det gikk ikke.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <Label>Historikk</Label>
      <div className="mb-3 rounded-lg bg-cream-50 p-3">
        <div className="grid grid-cols-2 gap-2">
          <Select aria-label="Type kontakt" value={note.kind} onChange={(e) => setNote({ ...note, kind: e.target.value as DonorNoteKind })}>
            {(Object.keys(KIND) as DonorNoteKind[]).map((k) => (
              <option key={k} value={k}>
                {KIND[k]}
              </option>
            ))}
          </Select>
          <Input type="date" aria-label="Dato for kontakten" value={note.occurred_on} onChange={(e) => setNote({ ...note, occurred_on: e.target.value })} />
        </div>
        <textarea aria-label="Notat om kontakt" rows={2} maxLength={2000} placeholder="Hva skjedde?" value={note.text} onChange={(e) => setNote({ ...note, text: e.target.value })} className={`${textarea} mt-2`} />
        <Button
          className="mt-2"
          disabled={busy || !note.text.trim() || !note.occurred_on}
          onClick={() =>
            run(async () => {
              await api.createArtistNote({ artist: artistId, ...note, text: note.text.trim() })
              setNote((n) => ({ ...n, text: '' }))
            })
          }
        >
          Legg til notat
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
      {!events && !error && <p className="text-ink-600">Laster …</p>}
      <ol className="flex flex-col gap-3 border-l-2 border-cream-200 pl-4">
        {events?.map((e) => (
          <li key={`${e.type}-${e.id}`}>
            <p className="text-xs text-ink-400">{day(e.date)}</p>
            <Event e={e} onDeleteNote={(id) => confirm('Slette dette notatet?') && run(() => api.deleteArtistNote(id))} />
          </li>
        ))}
      </ol>
    </div>
  )
}
