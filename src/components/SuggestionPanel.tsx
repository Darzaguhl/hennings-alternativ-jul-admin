import { useState, type DragEvent } from 'react'
import type { BoardPerson, BoardSlot, Suggestion } from '../types'
import { setDragLabel } from '../utils/dragImage'
import ColourDot from './ColourDot'
import { Badge, Button, Card } from './ui'

interface Row {
  user: number
  name: string
  // The oppgave proposed for them; null: left unplaced.
  slot: number | null
  why: string
  wishes: string[]
}

// What planning would do, to look over before anything is saved. Names can be dragged between the oppgaver (or out
// of the proposal) first; what is saved is what is on the screen.
export default function SuggestionPanel({
  suggestion,
  slots,
  people,
  busy,
  onAccept,
  onCancel,
}: {
  suggestion: Suggestion
  slots: BoardSlot[]
  people: BoardPerson[]
  busy: boolean
  onAccept: (placements: { user_id: number; slot: number }[]) => void
  onCancel: () => void
}) {
  // Only what the planner has changed; the rest is as proposed.
  const [moved, setMoved] = useState<Map<number, number | null>>(new Map())
  const [dragging, setDragging] = useState<number | null>(null)
  const [over, setOver] = useState<number | null | undefined>(undefined)

  const original: Row[] = [
    ...suggestion.placements.map((p) => ({ user: p.user, name: p.name, slot: p.slot, why: p.why, wishes: [] })),
    ...suggestion.left.map((p) => ({ user: p.user, name: p.name, slot: null, why: '', wishes: p.wishes })),
  ]
  // Whether someone moved by hand is put somewhere they didn't ask for.
  const whyOf = (user: number, slot: number | null) => {
    const person = people.find((p) => p.id === user)
    const name = slots.find((s) => s.id === slot)?.name
    const unwished = person && name && !person.flexible && person.wishes.length > 0 && !person.wishes.includes(name)
    return unwished ? 'ikke ønsket' : ''
  }
  const rows = original.map((r) => {
    const to = moved.get(r.user)
    if (to === undefined || to === r.slot) return r
    return { ...r, slot: to, why: whyOf(r.user, to), wishes: people.find((p) => p.id === r.user)?.wishes ?? r.wishes }
  })

  const placements = rows.flatMap((r) => (r.slot === null ? [] : [{ user_id: r.user, slot: r.slot }]))
  const inSlot = (id: number | null) => rows.filter((r) => r.slot === id)
  const left = inSlot(null)
  const unwanted = rows.filter((r) => r.why === 'ikke ønsket').length
  const short = slots.flatMap((s) => {
    const missing = s.min === null ? 0 : s.min - s.placed - inSlot(s.id).length
    return missing > 0 ? [{ name: s.name, missing }] : []
  })

  // The ones in the proposal stay where they are; the rest come after them, the empty ones only while dragging.
  const proposed = new Set(suggestion.placements.map((p) => p.slot))
  const boxes = [
    ...slots.filter((s) => proposed.has(s.id)),
    ...slots.filter((s) => !proposed.has(s.id) && (dragging !== null || inSlot(s.id).length > 0)),
  ]

  const full = (slot: number | null) => {
    const found = slots.find((s) => s.id === slot)
    return !!found && found.max !== null && found.placed + inSlot(slot).length >= found.max
  }
  const elsewhere = (slot: number | null) => dragging !== null && rows.find((r) => r.user === dragging)?.slot !== slot

  const endDrag = () => {
    setDragging(null)
    setOver(undefined)
  }
  const dropProps = (slot: number | null) => {
    const accept = (e: DragEvent) => {
      if (!elsewhere(slot)) return
      setOver(slot)
      if (full(slot)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
    }
    return {
      onDragEnter: accept,
      onDragOver: accept,
      onDragLeave: (e: DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((now) => (now === slot ? undefined : now))
      },
      onDrop: (e: DragEvent) => {
        e.preventDefault()
        if (dragging !== null) setMoved((prev) => new Map(prev).set(dragging, slot))
        endDrag()
      },
    }
  }
  const look = (slot: number | null) => {
    if (!elsewhere(slot)) return 'outline-transparent'
    if (over !== slot) return 'outline-dashed outline-green-700/30'
    return full(slot) ? 'outline-solid outline-red-600' : 'outline-solid outline-green-700 bg-green-700/5'
  }

  const chip = (row: Row) => (
    <li
      key={row.user}
      draggable={!busy}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', String(row.user))
        e.dataTransfer.effectAllowed = 'move'
        setDragLabel(e, row.name)
        // Chrome drops a drag if the page changes while it starts.
        setTimeout(() => setDragging(row.user), 0)
      }}
      onDragEnd={endDrag}
      className={`flex cursor-grab flex-wrap items-center gap-1.5 rounded-md border px-2 py-0.5 active:cursor-grabbing ${
        row.slot === null ? 'border-gold-500 bg-gold-300/45' : 'border-green-700/60 bg-green-700/20'
      } ${dragging === row.user ? 'opacity-40' : ''}`}
    >
      {row.name}
      {row.slot === null && row.wishes.length > 0 && <span className="text-xs text-ink-600">{row.wishes.join(', ')}</span>}
      {row.why === 'ikke ønsket' && <Badge tone="warning">ikke ønsket</Badge>}
    </li>
  )

  return (
    <Card className="mb-4 border-2 border-gold-500">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-[16rem] flex-1">
          <h2 className="font-semibold text-green-900">
            {placements.length > 0 ? `Forslag: ${placements.length} plasseres` : 'Ingen forslag å gi'}
          </h2>
          <p className="text-sm text-ink-600">
            Ingenting er lagret ennå. Dra et navn til en annen oppgave hvis du vil endre forslaget.
            {left.length > 0 && ` ${left.length} blir stående uplassert.`}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Avbryt
          </Button>
          {placements.length > 0 && (
            <Button onClick={() => onAccept(placements)} disabled={busy}>
              {busy ? 'Plasserer …' : 'Bruk forslaget'}
            </Button>
          )}
        </div>
      </div>

      {short.length > 0 && (
        <p className="mt-3 text-sm text-red-600">Mangler fortsatt: {short.map((s) => `${s.name} (${s.missing})`).join(', ')}</p>
      )}
      {unwanted > 0 && (
        <p className="mt-1 text-xs text-ink-600">{unwanted} er satt på en oppgave de ikke har bedt om.</p>
      )}

      <div className="mt-3 grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {boxes.map((s) => {
          const members = inSlot(s.id)
          return (
            <div key={s.id} className={`rounded-md p-1 outline-2 ${look(s.id)}`} {...dropProps(s.id)}>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
                <ColourDot colour={s.color} />
                {s.name} <span className="font-normal text-ink-600">({members.length})</span>
                {full(s.id) && <Badge tone="neutral">full</Badge>}
              </h3>
              <ul className="mt-1 flex flex-col gap-1 text-sm text-ink-700">
                {members.map(chip)}
                {members.length === 0 && <li className="px-2 py-0.5 text-ink-400">Ingen</li>}
              </ul>
            </div>
          )
        })}
      </div>

      {(left.length > 0 || dragging !== null) && (
        <div className="mt-3 border-t border-cream-200 pt-3">
          <div className={`rounded-md p-1 outline-2 ${look(null)}`} {...dropProps(null)}>
            <h3 className="text-sm font-semibold text-ink-900">Uplassert etter forslaget</h3>
            <ul className="mt-1 flex flex-wrap gap-1 text-sm text-ink-700">
              {left.map(chip)}
              {left.length === 0 && <li className="px-2 py-0.5 text-ink-400">Slipp her for å holde noen utenfor</li>}
            </ul>
          </div>
        </div>
      )}
    </Card>
  )
}
