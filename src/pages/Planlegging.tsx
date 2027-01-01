import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useEvents } from '../context/EventContext'
import { api, ApiError } from '../api/client'
import type { Board, BoardPerson, BoardSlot, Shift, Suggestion, VaktProgress } from '../types'
import ColourDot from '../components/ColourDot'
import DropZone, { DropSlot, type DropHandlers, type DropState } from '../components/DropZone'
import PrintSheet from '../components/PrintSheet'
import NameTags from '../components/NameTags'
import StrainBadges from '../components/StrainBadges'
import SuggestionPanel from '../components/SuggestionPanel'
import FeedbackQueue from '../components/FeedbackQueue'
import PublishBar from '../components/PublishBar'
import VaktPicker from '../components/VaktPicker'
import { Badge, Button, Card, ErrorText, Input, PageHeader, Select, SearchInput } from '../components/ui'
import { setDragLabel } from '../utils/dragImage'
import { hasAdminAccess, worksTheEvent } from '../utils/roles'
import { PRIORITY_LABEL, PROFILE_LABEL, priorityTone, standingText, standingTone } from '../utils/staffing'

const REFRESH_MS = 30_000

const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message || fallback : fallback)

// The vakt to open on: the one running or coming next, else the first.
const defaultShift = (shifts: Shift[]) => {
  const now = Date.now()
  const ends = (s: Shift) => {
    const end = new Date(`${s.date}T${s.end_time}`).getTime()
    return s.end_time <= s.start_time ? end + 24 * 60 * 60 * 1000 : end
  }
  return (shifts.find((s) => ends(s) > now) ?? shifts[0])?.id ?? null
}

// Where each person goes on each vakt, decided before they arrive.
// Print the list or the name tags: which one is set on <body> for the print stylesheet (index.css) and cleared after.
const printWhat = (what: 'list' | 'tags') => {
  document.body.dataset.print = what
  const clear = () => {
    delete document.body.dataset.print
    window.removeEventListener('afterprint', clear)
  }
  window.addEventListener('afterprint', clear)
  window.print()
}

export default function Planlegging() {
  const { selectedEvent } = useEvents()
  const role = selectedEvent?.viewer_role
  const isAdmin = hasAdminAccess(role)
  const canPlan = worksTheEvent(role) || role === 'shift_leader'

  // «?vakt=ID» opens that vakt (the links on Oversikt).
  const [params] = useSearchParams()
  const wantedVakt = Number(params.get('vakt')) || null
  const [shifts, setShifts] = useState<Shift[] | null>(null)
  const [shiftId, setShiftId] = useState<number | null>(null)
  const [board, setBoard] = useState<Board | null>(null)
  const [progress, setProgress] = useState<VaktProgress[]>([])
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null)
  // Who is being dragged: the ref is what a drop reads, the state is what the board shows.
  const dragged = useRef<number[]>([])
  const [dragging, setDragging] = useState<number[]>([])
  // The card under the pointer: an oppgave id, null for «Uplassert», undefined for none.
  const [over, setOver] = useState<number | null | undefined>(undefined)
  // Dropped and waiting for the server, then marked for a moment where they landed.
  const [moving, setMoving] = useState<{ ids: number[]; slot: number | null } | null>(null)
  const [landed, setLanded] = useState<Set<number>>(new Set())
  // Only the newest request may fill the board.
  const latest = useRef(0)

  useEffect(() => {
    if (!selectedEvent || !canPlan) return
    let cancelled = false
    setShifts(null)
    setBoard(null)
    setShiftId(null)
    api
      .shifts(selectedEvent.id)
      .then((list) => {
        if (cancelled) return
        // A leader plans only the vakter where they lead something.
        const mine = list
          .filter((s) => role !== 'shift_leader' || s.is_led_by_viewer)
          .sort((a, b) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`))
        setShifts(mine)
        setShiftId(mine.some((s) => s.id === wantedVakt) ? wantedVakt : defaultShift(mine))
      })
      .catch((err) => !cancelled && setError(message(err, 'Kunne ikke laste vaktene.')))
    return () => {
      cancelled = true
    }
  }, [selectedEvent, canPlan, role, wantedVakt])

  // Every vakt's status, for the overview. Without it the cards just stay plain.
  const eventId = selectedEvent?.id
  const loadProgress = useCallback(() => {
    if (eventId === undefined || !canPlan) return
    api
      .planning(eventId)
      .then(setProgress)
      .catch(() => setProgress([]))
  }, [eventId, canPlan])

  const load = useCallback(() => {
    loadProgress()
    if (shiftId === null) return Promise.resolve()
    const request = ++latest.current
    return api
      .board(shiftId)
      .then((data) => {
        if (request !== latest.current) return
        setBoard(data)
        // Forget marks on people who are no longer shown.
        setSelected((prev) => new Set([...prev].filter((id) => data.people.some((p) => p.id === id))))
      })
      .catch((err) => request === latest.current && setError(message(err, 'Kunne ikke laste vakten.')))
  }, [shiftId, loadProgress])

  // People check in while this is open, so look again regularly.
  useEffect(() => {
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])

  useEffect(() => {
    if (!landed.size) return
    const timer = setTimeout(() => setLanded(new Set()), 1800)
    return () => clearTimeout(timer)
  }, [landed])

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!canPlan) {
    return (
      <Card>
        <p className="text-ink-600">Du har ikke tilgang til planleggingen.</p>
      </Card>
    )
  }

  const pickShift = (id: number) => {
    latest.current += 1
    setBoard(null)
    setSelected(new Set())
    setSuggestion(null)
    setError('')
    setMoving(null)
    setLanded(new Set())
    setShiftId(id)
  }

  const place = async (ids: number[], slot: number | null) => {
    if (!ids.length || shiftId === null) return
    setBusy(true)
    setError('')
    setMoving({ ids, slot })
    let moved = false
    try {
      await api.place(shiftId, ids, slot)
      moved = true
      setSelected(new Set())
    } catch (err) {
      setError(message(err, 'Kunne ikke flytte.'))
    } finally {
      await load()
      setMoving(null)
      if (moved) setLanded(new Set(ids))
      setBusy(false)
    }
  }

  const suggestPlacement = async () => {
    if (shiftId === null) return
    setBusy(true)
    setError('')
    try {
      setSuggestion(await api.suggest(shiftId))
    } catch (err) {
      setError(message(err, 'Kunne ikke lage et forslag.'))
    } finally {
      setBusy(false)
    }
  }

  const acceptSuggestion = async (placements: { user_id: number; slot: number }[]) => {
    if (shiftId === null) return
    setBusy(true)
    setError('')
    try {
      await api.applySuggestion(shiftId, placements)
    } catch (err) {
      setError(message(err, 'Kunne ikke bruke forslaget.'))
    } finally {
      setSuggestion(null)
      await load()
      setBusy(false)
    }
  }

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })

  const removeCheckin = async (person: BoardPerson) => {
    if (!board || !confirm(`Fjerne innsjekkingen til ${person.name}?`)) return
    setBusy(true)
    setError('')
    try {
      await api.removeCheckin(selectedEvent.id, person.id, board.shift.date, board.shift.id)
    } catch (err) {
      setError(message(err, 'Kunne ikke fjerne innsjekkingen.'))
    } finally {
      await load()
      setBusy(false)
    }
  }

  const people = board?.people ?? []
  const names = new Map(board?.slots.map((s) => [s.id, s.name]))
  const unplaced = people.filter((p) => p.slot === null)
  const term = search.trim().toLowerCase()
  const shown = unplaced.filter((p) => {
    if (term && !p.name.toLowerCase().includes(term)) return false
    if (filter === 'experienced') return p.years > 0 || p.has_experience === true
    if (filter === 'flexible') return p.flexible
    if (filter === 'arrived') return p.checked_in
    if (filter.startsWith('wish:')) return p.wishes.includes(filter.slice(5))
    return true
  })
  const targets = board ? board.slots.filter((s) => board.can_place_anyone || s.mine) : []
  const marked = people.filter((p) => selected.has(p.id))
  const one = marked.length === 1 ? marked[0] : null

  const nameOf = (ids: number[]) =>
    ids.length === 1 ? (people.find((p) => p.id === ids[0])?.name ?? '1 person') : `${ids.length} personer`
  // Those of the dragged who aren't on this card already.
  const newTo = (ids: number[], slot: number | null) => ids.filter((id) => people.find((p) => p.id === id)?.slot !== slot)
  const mayDropOn = (slot: number | null) =>
    slot === null || !!board?.can_place_anyone || !!board?.slots.find((s) => s.id === slot)?.mine
  // Someone on an oppgave one doesn't lead can be looked at, but only moved by those who may move anyone.
  const mayMove = (person: BoardPerson) => person.slot === null || mayDropOn(person.slot)
  // Places left when those coming don't fit, else null. The server refuses the same move.
  const noRoom = (ids: number[], slot: number | null) => {
    const found = board?.slots.find((s) => s.id === slot)
    if (!found || found.max === null || found.placed + newTo(ids, slot).length <= found.max) return null
    return Math.max(found.max - found.placed, 0)
  }
  const dropState = (slot: number | null): DropState => {
    if (!dragging.length) return 'idle'
    if (!mayDropOn(slot)) return 'off'
    if (!newTo(dragging, slot).length) return 'idle'
    if (over !== slot) return 'ready'
    return noRoom(dragging, slot) === null ? 'over' : 'blocked'
  }

  const endDrag = () => {
    dragged.current = []
    setDragging([])
    setOver(undefined)
  }
  const dragProps = (person: BoardPerson) => ({
    draggable: mayMove(person),
    onDragStart: (e: DragEvent) => {
      // Dragging a marked person takes everyone marked (who can be moved) along.
      dragged.current = selected.has(person.id)
        ? people.filter((p) => selected.has(p.id) && mayMove(p)).map((p) => p.id)
        : [person.id]
      e.dataTransfer.setData('text/plain', String(person.id))
      e.dataTransfer.effectAllowed = 'move'
      setDragLabel(e, nameOf(dragged.current))
      // Chrome drops a drag if the page changes while it starts.
      setTimeout(() => setDragging(dragged.current), 0)
    },
    onDragEnd: endDrag,
  })
  const dropProps = (slot: number | null): DropHandlers => {
    if (!mayDropOn(slot)) return {}
    // Accepting is what makes the browser show the move cursor; a full card shows «not allowed» instead.
    const accept = (e: DragEvent) => {
      if (!newTo(dragged.current, slot).length) return
      setOver(slot)
      if (noRoom(dragged.current, slot) !== null) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
    }
    return {
      onDragEnter: accept,
      onDragOver: accept,
      onDragLeave: (e: DragEvent) => {
        // Moving between things inside the card is not leaving it.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((now) => (now === slot ? undefined : now))
      },
      onDrop: (e: DragEvent) => {
        e.preventDefault()
        const ids = newTo(dragged.current, slot)
        endDrag()
        place(ids, slot)
      },
    }
  }

  // What the card under the pointer, or the one being filled, says.
  const dropSlot = (slot: number | null, state: DropState) => {
    if (moving && moving.slot === slot) return <DropSlot>Flytter {nameOf(moving.ids)} …</DropSlot>
    if (state === 'blocked') {
      const free = noRoom(dragging, slot)
      return <DropSlot tone="stop">{free === 0 ? 'Fullt – det er ikke plass' : `Det er bare plass til ${free} til`}</DropSlot>
    }
    if (state !== 'over') return null
    const coming = newTo(dragging, slot)
    const name = board?.slots.find((s) => s.id === slot)?.name
    const unwished = people.filter(
      (p) => coming.includes(p.id) && name && !p.flexible && p.wishes.length > 0 && !p.wishes.includes(name),
    ).length
    return (
      <DropSlot note={unwished ? (coming.length === 1 ? 'Utenfor ønske' : `${unwished} utenfor ønske`) : undefined}>
        {slot === null ? `Slipp for å ta ${nameOf(coming)} av oppgaven` : `Slipp for å plassere ${nameOf(coming)} her`}
      </DropSlot>
    )
  }

  // Gold while someone still waits for a place, green once they are on a card.
  const tint = (person: BoardPerson) =>
    person.slot === null
      ? 'border-gold-500 bg-gold-300/45 hover:bg-gold-300/65'
      : 'border-green-700/60 bg-green-700/20 hover:bg-green-700/25'

  const row = (person: BoardPerson) => (
    <li key={person.id}>
      <button
        type="button"
        aria-pressed={selected.has(person.id)}
        onClick={() => toggle(person.id)}
        {...dragProps(person)}
        className={`flex w-full flex-col gap-1 rounded-md border px-3 py-1.5 text-left transition-opacity ${mayMove(person) ? 'cursor-grab active:cursor-grabbing' : ''} ${tint(person)} ${
          selected.has(person.id) ? 'ring-2 ring-inset ring-green-900' : ''
        } ${dragging.includes(person.id) ? 'opacity-40' : ''} ${landed.has(person.id) ? 'animate-[landed_1.8s_ease-out]' : ''}`}
      >
        <span className="text-sm font-medium text-ink-900">{person.name}</span>
        <span className="flex flex-wrap items-center gap-1">
          {person.slot === null ? (
            <span className="text-xs text-ink-600">
              {[
                  // First choice first; «Hva som helst» is the fallback after them.
                  ...person.wishes.map((wish, i) => (person.wishes.length > 1 ? `${i + 1}. ${wish}` : wish)),
                  ...(person.flexible ? ['Hva som helst'] : []),
                ].join(', ') || 'Ikke påmeldt noen oppgave'}
            </span>
          ) : (
            !person.flexible &&
            person.wishes.length > 0 &&
            !person.wishes.includes(names.get(person.slot) ?? '') && <Badge tone="warning">utenfor ønske</Badge>
          )}
          <StrainBadges inARow={person.in_a_row} clashes={person.clashes} max={board?.max_in_a_row ?? null} />
          {person.years > 0 && <Badge tone="success">{person.years} år</Badge>}
          {person.has_experience !== null && (
            <Badge tone={person.has_experience ? 'success' : 'warning'}>{person.has_experience ? 'erfaren' : 'uerfaren'}</Badge>
          )}
          {person.checked_in && <Badge tone="neutral">møtt</Badge>}
        </span>
      </button>
    </li>
  )

  return (
    <div>
      <PageHeader title="Planlegging" subtitle="Plasser de påmeldte i oppgaver, vakt for vakt" />

      {(isAdmin || role === 'checkin_staff') && selectedEvent && (
        <PublishBar eventId={selectedEvent.id} version={progress} onPublished={loadProgress} />
      )}
      {canPlan && selectedEvent && <FeedbackQueue eventId={selectedEvent.id} version={progress} />}

      {shifts === null ? (
        !error && <p className="text-ink-600">Laster …</p>
      ) : shifts.length === 0 ? (
        <Card>
          <p className="text-ink-600">
            {role === 'shift_leader' ? 'Du leder ingen oppgaver ennå.' : 'Arrangementet har ingen vakter ennå.'}
          </p>
        </Card>
      ) : (
        <VaktPicker shifts={shifts} selected={shiftId} progress={progress} onPick={pickShift} />
      )}

      <ErrorText>{error}</ErrorText>

      {shiftId !== null && !board && !error && <p className="text-ink-600">Laster vakten …</p>}

      {board && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-ink-600">
              <strong className="text-ink-900">{board.shift.title}</strong> —{' '}
              <strong className="text-ink-900">{board.total}</strong> på vakten ·{' '}
              <strong className="text-ink-900">{board.total - board.unplaced}</strong> plassert ·{' '}
              <strong className="text-ink-900">{board.unplaced}</strong> uplassert
              {board.waiting > 0 && (
                <>
                  {' '}·{' '}
                  <Link to="/paameldinger?vis=venter" className="text-green-800 underline">
                    {board.waiting} venter på godkjenning
                  </Link>
                </>
              )}
            </p>
            <span className="flex items-center gap-1.5">
              <Badge tone="neutral">{PROFILE_LABEL[board.shift.profile]} bemanning</Badge>
              <Badge tone={standingTone(board.standing, board.slots)}>{standingText(board.standing, board.slots)}</Badge>
            </span>
            <div className="flex gap-2">
              {board.can_place_anyone && board.unplaced > 0 && !suggestion && (
                <Button onClick={suggestPlacement} disabled={busy} className="!py-1.5 !text-xs">
                  Foreslå plassering
                </Button>
              )}
              <Button variant="secondary" onClick={() => printWhat('list')} className="!py-1.5 !text-xs">
                Skriv ut
              </Button>
              <Button variant="secondary" onClick={() => printWhat('tags')} className="!py-1.5 !text-xs">
                Skriv ut navnelapper
              </Button>
            </div>
          </div>

          {suggestion && (
            <SuggestionPanel
              suggestion={suggestion}
              slots={board.slots}
              people={board.people}
              busy={busy}
              onAccept={acceptSuggestion}
              onCancel={() => setSuggestion(null)}
            />
          )}

          <PrintSheet board={board} />
          <NameTags board={board} />

          {board.sees_all && !board.can_place_anyone && (
            <p className="mb-3 text-sm text-ink-600">
              Vakten er i gang. Nå flytter eier, admin og koordinator folk, og oppgavelederen på sin oppgave.
            </p>
          )}

          {board.slots.length === 0 && (
            <Card className="mb-4">
              <p className="text-ink-600">
                Vakten har ingen oppgaver ennå.{' '}
                {isAdmin && (
                  <Link to="/vakter" className="underline">
                    Legg dem til under Vakter
                  </Link>
                )}
              </p>
            </Card>
          )}

          <div className="grid items-start gap-3 lg:grid-cols-[18rem_minmax(0,1fr)]">
            {/* Stays in view while the cards scroll, so there is always someone to drag. */}
            <DropZone state={dropState(null)} handlers={dropProps(null)} className="lg:sticky lg:top-3">
                <h2 className="mb-2 flex justify-between text-sm font-semibold uppercase tracking-wide text-ink-600">
                  <span>Uplassert</span>
                  <span>{unplaced.length}</span>
                </h2>
                <div className="flex flex-col gap-2">
                  <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Søk frivillig" aria-label="Søk frivillig" />
                  <Select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Vis">
                    <option value="all">Alle uplasserte</option>
                    <option value="arrived">Har møtt</option>
                    <option value="experienced">Med erfaring</option>
                    <option value="flexible">Hva som helst</option>
                    {board.slots.map((s) => (
                      <option key={s.id} value={`wish:${s.name}`}>
                        Ønsker {s.name}
                      </option>
                    ))}
                  </Select>
                  {shown.length > 1 && (
                    <button
                      type="button"
                      className="self-start text-xs font-semibold text-green-800 underline"
                      onClick={() => setSelected(new Set(shown.map((p) => p.id)))}
                    >
                      Merk alle {shown.length}
                    </button>
                  )}
                </div>
                {dropSlot(null, dropState(null))}
                <ul
                  className={`mt-2 max-h-80 space-y-1.5 overflow-y-auto ${
                    // Shorter while the bar for the marked covers the bottom of the screen.
                    marked.length ? 'lg:max-h-[max(8rem,calc(100vh-26rem))]' : 'lg:max-h-[max(8rem,calc(100vh-14rem))]'
                  }`}
                >
                  {shown.map(row)}
                  {shown.length === 0 && (
                    <li className="px-2 py-2 text-sm text-ink-400">{unplaced.length ? 'Ingen treff.' : 'Ingen uplasserte.'}</li>
                  )}
                </ul>
            </DropZone>

            <div className="grid min-w-0 items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {board.slots.map((slot) => {
                const members = people.filter((p) => p.slot === slot.id)
                const state = dropState(slot.id)
                const incoming = state === 'over' ? newTo(dragging, slot.id).length : 0
                return (
                  <DropZone key={slot.id} state={state} handlers={dropProps(slot.id)}>
                    <SlotHeader
                      key={`${slot.id}-${slot.min_own}-${slot.max}`}
                      slot={slot}
                      incoming={incoming}
                      editable={isAdmin}
                      onSaved={load}
                    />
                    {dropSlot(slot.id, state)}
                    <ul className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">
                      {members.map(row)}
                      {members.length === 0 && !incoming && moving?.slot !== slot.id && (
                        <li className="px-2 py-2 text-sm text-ink-400">
                          {slot.placed > 0 ? `${slot.placed} plassert` : 'Ingen ennå.'}
                        </li>
                      )}
                    </ul>
                  </DropZone>
                )
              })}
            </div>
          </div>

          {marked.length > 0 && (
            <div className="sticky bottom-0 z-20 mt-4 max-h-[55vh] overflow-y-auto rounded-2xl border-2 border-gold-500 bg-white p-3 shadow-lg">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-ink-900">{one ? one.name : `${marked.length} merket`}</p>
                <div className="flex flex-wrap items-center gap-2">
                  {one && (board.sees_all || one.slot !== null) && (
                    <Link to={`/frivillige/${one.id}`} className="text-sm font-semibold text-green-800 underline">
                      Åpne profil
                    </Link>
                  )}
                  {one?.checked_in && board.sees_all && (
                    <Button variant="danger" disabled={busy} onClick={() => removeCheckin(one)} className="!py-1.5 !text-xs">
                      Fjern innsjekk
                    </Button>
                  )}
                  <Button variant="secondary" onClick={() => setSelected(new Set())} className="!py-1.5 !text-xs">
                    Fjern merking
                  </Button>
                </div>
              </div>
              {one && (one.experience_notes || one.last) && (
                <p className="mt-1 text-sm text-ink-600">
                  {[one.last && `Sist: ${one.last}`, one.experience_notes].filter(Boolean).join(' · ')}
                </p>
              )}
              {marked.every(mayMove) ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-sm text-ink-600">Flytt til:</span>
                  {targets.map((s) => (
                    <Button
                      key={s.id}
                      variant="secondary"
                      disabled={busy}
                      onClick={() => place([...selected], s.id)}
                      className="!px-3 !py-2 !text-xs"
                    >
                      {s.name}
                    </Button>
                  ))}
                  <Button variant="secondary" disabled={busy} onClick={() => place([...selected], null)} className="!px-3 !py-2 !text-xs">
                    Uplassert
                  </Button>
                </div>
              ) : (
                <p className="mt-2 text-sm text-ink-600">Du kan ikke flytte noen fra en oppgave du ikke leder.</p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// An oppgave's numbers. An admin can change what's needed and what fits.
function SlotHeader({
  slot,
  incoming,
  editable,
  onSaved,
}: {
  slot: BoardSlot
  incoming: number
  editable: boolean
  onSaved: () => void
}) {
  const [open, setOpen] = useState(false)
  const [min, setMin] = useState(slot.min_own?.toString() ?? '')
  const [max, setMax] = useState(slot.max?.toString() ?? '')
  const [error, setError] = useState('')
  const short = slot.min !== null ? slot.min - slot.placed : 0

  const save = async () => {
    const number = (v: string) => (v.trim() === '' ? null : Number(v))
    if ([min, max].some((v) => v.trim() !== '' && !(Number.isInteger(Number(v)) && Number(v) >= 0))) {
      return setError('Bruk hele tall.')
    }
    try {
      await api.updateOppgaveSlot(slot.id, { min_count: number(min), capacity: number(max) })
      setOpen(false)
      onSaved()
    } catch (err) {
      setError(message(err, 'Kunne ikke lagre.'))
    }
  }

  return (
    <div className="border-b border-cream-200 pb-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="flex min-w-0 items-center gap-1.5 truncate font-semibold text-green-900">
          <ColourDot colour={slot.color} />
          <span className="truncate">{slot.name}</span>
        </h2>
        <span className="flex-shrink-0 font-semibold tabular-nums text-ink-900">
          {slot.placed}
          {incoming > 0 && <span className="text-green-700"> → {slot.placed + incoming}</span>}
          {slot.max !== null ? ` / ${slot.max}` : ''}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        {short > 0 && <Badge tone={slot.priority === 'critical' ? 'critical' : 'warning'}>mangler {short}</Badge>}
        {slot.min !== null && short <= 0 && <Badge tone="success">minst {slot.min} ✓</Badge>}
        {slot.priority !== 'important' && <Badge tone={priorityTone(slot.priority)}>{PRIORITY_LABEL[slot.priority]}</Badge>}
        {slot.target !== null && slot.target > (slot.min ?? 0) && <span className="text-xs text-ink-400">mål {slot.target}</span>}
        {slot.max !== null && slot.placed >= slot.max && <Badge tone="neutral">full</Badge>}
        {editable && (
          <button type="button" className="text-xs text-green-800 underline" aria-expanded={open} onClick={() => setOpen(!open)}>
            {slot.min === null && slot.max === null ? 'Sett antall' : 'Endre antall'}
          </button>
        )}
      </div>
      {slot.leaders.length > 0 && <p className="mt-1 text-xs text-ink-400">Leder: {slot.leaders.join(', ')}</p>}
      {open && (
        <div className="mt-2 flex items-end gap-2">
          <label className="text-xs text-ink-600">
            Minst
            <Input
              type="number"
              min={0}
              placeholder={slot.min !== null ? `${slot.min} (profil)` : ''}
              value={min}
              onChange={(e) => setMin(e.target.value)}
            />
          </label>
          <label className="text-xs text-ink-600">
            Maks
            <Input type="number" min={0} value={max} onChange={(e) => setMax(e.target.value)} />
          </label>
          <Button className="!py-2 !text-xs" onClick={save}>
            Lagre
          </Button>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
    </div>
  )
}
