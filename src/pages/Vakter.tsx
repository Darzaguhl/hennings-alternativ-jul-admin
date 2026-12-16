import { useEffect, useState } from 'react'
import { useEvents } from '../context/EventContext'
import { api, ApiError } from '../api/client'
import type { Criticality, OppgaveSlot, Profile, Shift, ShiftConflict, Skill, User } from '../types'
import { Badge, Button, Card, ErrorText, Input, Label, PageHeader, Select } from '../components/ui'
import { hasAdminAccess } from '../utils/roles'
import SignupRules from '../components/SignupRules'
import SlotLeaders from '../components/SlotLeaders'
import { displayName } from '../utils/names'
import { displayToIsoDate, isoToDisplayDate } from '../utils/dates'
import { PROFILE_LABEL } from '../utils/staffing'

interface ShiftFormState {
  title: string
  date: string
  start_time: string
  end_time: string
  capacity: string
  min_capacity: string
  criticality: Criticality
  profile: Profile
  vakt_number: string
}

const emptyForm: ShiftFormState = {
  title: '',
  date: '',
  start_time: '',
  end_time: '',
  capacity: '',
  min_capacity: '',
  criticality: 'normal',
  profile: 'medium',
  vakt_number: '',
}

const toFormState = (shift: Shift): ShiftFormState => ({
  title: shift.title,
  date: shift.date,
  start_time: shift.start_time.slice(0, 5),
  end_time: shift.end_time.slice(0, 5),
  capacity: shift.capacity?.toString() ?? '',
  min_capacity: shift.min_capacity?.toString() ?? '',
  criticality: shift.criticality,
  profile: shift.profile,
  vakt_number: shift.vakt_number?.toString() ?? '',
})

// Mirrors the public website's VAKT_PHASES/phaseForShift (js/signup.js) --
// purely a display grouping, not a backend concept, so a change to the
// event's date ranges needs to be applied in both places to stay in sync.
const VAKT_PHASES = [
  { label: 'Oppsett', from: 20, to: 22 },
  { label: 'Siste innspurt', from: 23, to: 23 },
  { label: 'Julaften', from: 24, to: 24 },
  { label: 'Juledagene', from: 25, to: 26 },
  { label: 'Rydding & tilbakelevering', from: 27, to: 29 },
]

const phaseForShift = (shift: Shift) => {
  const day = Number(shift.date.split('-')[2])
  return VAKT_PHASES.find((p) => day >= p.from && day <= p.to)?.label ?? 'Andre vakter'
}

const groupShiftsByPhase = (shifts: Shift[]) => {
  const labels = [...VAKT_PHASES.map((p) => p.label), 'Andre vakter']
  return labels
    .map((label) => ({ label, shifts: shifts.filter((s) => phaseForShift(s) === label) }))
    .filter((group) => group.shifts.length > 0)
}

const formatDate = (isoDate: string) => {
  const parsed = new Date(`${isoDate}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return isoDate
  return parsed.toLocaleDateString('no-NO', { day: 'numeric', month: 'short' })
}

// Native <input type="time"> has the same browser-language-dependent
// display problem as <input type="date"> (see utils/dates.ts) -- its
// stored value is already 24h HH:MM, so a plain text field showing that
// value directly avoids the locale mismatch without needing reformatting,
// just validation.
const isValidDisplayTime = (display: string) => {
  const match = display.trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return false
  const [, h, m] = match
  return Number(h) >= 0 && Number(h) <= 23 && Number(m) >= 0 && Number(m) <= 59
}

export default function Vakter() {
  const { selectedEvent } = useEvents()
  const [shifts, setShifts] = useState<Shift[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [conflicts, setConflicts] = useState<ShiftConflict[]>([])
  const [skills, setSkills] = useState<Skill[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState<number | 'new' | null>(null)
  const [form, setForm] = useState<ShiftFormState>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [newConflictA, setNewConflictA] = useState('')
  const [newConflictB, setNewConflictB] = useState('')
  const [conflictSaving, setConflictSaving] = useState(false)
  const [slots, setSlots] = useState<OppgaveSlot[]>([])
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [newSlotSkill, setNewSlotSkill] = useState('')
  // Which oppgave's leader picker is open, and every oppgave on the event so
  // the list can show who leads what.
  const [leadersOpenFor, setLeadersOpenFor] = useState<number | null>(null)
  const [eventSlots, setEventSlots] = useState<OppgaveSlot[]>([])
  const [newSlotCapacity, setNewSlotCapacity] = useState('')
  const [slotSaving, setSlotSaving] = useState(false)
  const [dateText, setDateText] = useState('')
  const [editingSlotId, setEditingSlotId] = useState<number | null>(null)
  const [editingSlotCapacity, setEditingSlotCapacity] = useState('')

  const isAdmin = hasAdminAccess(selectedEvent?.viewer_role)
  // Which event the lists belong to: the rules card stays mounted (and open)
  // while the same event reloads, e.g. after its rules are saved.
  const [loadedEventId, setLoadedEventId] = useState<number | null>(null)

  // The profile is set from the list, so a whole row of vakter can be done without opening each one.
  const setProfile = async (shift: Shift, profile: Profile) => {
    setError('')
    try {
      const updated = await api.updateShift(shift.id, { profile })
      setShifts((prev) => prev.map((s) => (s.id === shift.id ? { ...s, profile: updated.profile } : s)))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke endre profilen.')
    }
  }

  const load = () => {
    if (!selectedEvent) return
    setLoading(true)
    setError('')
    const eventId = selectedEvent.id
    Promise.all([
      api.shifts(selectedEvent.id),
      isAdmin ? api.users() : Promise.resolve([]),
      api.shiftConflicts(selectedEvent.id).catch(() => []),
      api.skills(),
      api.oppgaveSlots({ event: eventId }).catch(() => []),
    ])
      .then(([s, u, c, sk, sl]) => {
        setEventSlots(sl)
        setShifts([...s].sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time)))
        setUsers(u)
        setConflicts(c)
        setSkills(sk)
        setLoadedEventId(eventId)
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Kunne ikke laste vakter.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [selectedEvent, isAdmin])

  const loadSlots = (shiftId: number) => {
    setSlotsLoading(true)
    api
      .oppgaveSlots({ shift: shiftId })
      .then(setSlots)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Kunne ikke laste oppgaver for vakten.'))
      .finally(() => setSlotsLoading(false))
  }

  const handleAddSlot = async () => {
    if (editingId === 'new' || editingId === null || !newSlotSkill) return
    setSlotSaving(true)
    setError('')
    try {
      await api.createOppgaveSlot(editingId, Number(newSlotSkill), newSlotCapacity === '' ? null : Number(newSlotCapacity))
      setNewSlotSkill('')
      setNewSlotCapacity('')
      loadSlots(editingId)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke legge til oppgaven.')
    } finally {
      setSlotSaving(false)
    }
  }

  const handleDeleteSlot = async (slot: OppgaveSlot) => {
    if (!confirm(`Fjerne oppgaven «${slot.skill_name}» fra denne vakten?`)) return
    try {
      await api.deleteOppgaveSlot(slot.id)
      setSlots((prev) => prev.filter((s) => s.id !== slot.id))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke fjerne oppgaven.')
    }
  }

  const startEditSlot = (slot: OppgaveSlot) => {
    setEditingSlotId(slot.id)
    setEditingSlotCapacity(slot.capacity?.toString() ?? '')
  }

  const cancelEditSlot = () => {
    setEditingSlotId(null)
    setEditingSlotCapacity('')
  }

  const handleUpdateSlotCapacity = async (slot: OppgaveSlot) => {
    setSlotSaving(true)
    setError('')
    try {
      const updated = await api.updateOppgaveSlot(slot.id, {
        capacity: editingSlotCapacity === '' ? null : Number(editingSlotCapacity),
      })
      setSlots((prev) => prev.map((s) => (s.id === slot.id ? updated : s)))
      cancelEditSlot()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke oppdatere oppgaven.')
    } finally {
      setSlotSaving(false)
    }
  }

  const handleSetLeaders = async (slot: OppgaveSlot, leaderIds: number[]) => {
    setSlotSaving(true)
    setError('')
    try {
      const updated = await api.updateOppgaveSlot(slot.id, { leader_ids: leaderIds })
      const replace = (list: OppgaveSlot[]) => list.map((s) => (s.id === slot.id ? updated : s))
      setSlots(replace)
      setEventSlots(replace)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke lagre lederne.')
    } finally {
      setSlotSaving(false)
    }
  }

  const handleAddConflict = async () => {
    if (!selectedEvent || !newConflictA || !newConflictB || newConflictA === newConflictB) return
    setConflictSaving(true)
    setError('')
    try {
      await api.createShiftConflict(selectedEvent.id, Number(newConflictA), Number(newConflictB))
      setNewConflictA('')
      setNewConflictB('')
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke legge til konflikten.')
    } finally {
      setConflictSaving(false)
    }
  }

  const handleDeleteConflict = async (conflict: ShiftConflict) => {
    if (!confirm(`Fjerne konflikten mellom «${conflict.shift_a_title}» og «${conflict.shift_b_title}»?`)) return
    try {
      await api.deleteShiftConflict(conflict.id)
      setConflicts((prev) => prev.filter((c) => c.id !== conflict.id))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke fjerne konflikten.')
    }
  }

  const openCreate = () => {
    setForm(emptyForm)
    setSlots([])
    setLeadersOpenFor(null)
    setDateText('')
    setEditingSlotId(null)
    setEditingId('new')
  }

  const openEdit = (shift: Shift) => {
    setForm(toFormState(shift))
    setEditingId(shift.id)
    setNewSlotSkill('')
    setNewSlotCapacity('')
    setLeadersOpenFor(null)
    setDateText(isoToDisplayDate(shift.date))
    setEditingSlotId(null)
    loadSlots(shift.id)
  }

  const closeForm = () => {
    // The oppgaver may have changed while the form was open.
    if (selectedEvent) api.oppgaveSlots({ event: selectedEvent.id }).then(setEventSlots).catch(() => {})
    setEditingId(null)
  }

  const leadersOn = (shiftId: number) =>
    eventSlots
      .filter((s) => s.shift === shiftId && s.leaders.length > 0)
      .map((s) => `${s.skill_name}: ${s.leaders.map(displayName).join(', ')}`)
      .join(' · ')

  const handleSubmit = async () => {
    if (!selectedEvent) return
    if (!isValidDisplayTime(form.start_time) || !isValidDisplayTime(form.end_time)) {
      setError('Fra/til må være på formatet TT:MM, f.eks. 13:00.')
      return
    }
    setSaving(true)
    setError('')
    const payload = {
      title: form.title,
      date: form.date,
      start_time: form.start_time,
      end_time: form.end_time,
      capacity: form.capacity === '' ? null : Number(form.capacity),
      min_capacity: form.min_capacity === '' ? null : Number(form.min_capacity),
      criticality: form.criticality,
      profile: form.profile,
      vakt_number: form.vakt_number === '' ? null : Number(form.vakt_number),
    }
    try {
      if (editingId === 'new') {
        await api.createShift({ ...payload, event: selectedEvent.id })
      } else if (editingId !== null) {
        await api.updateShift(editingId, payload)
      }
      closeForm()
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke lagre vakten.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (shift: Shift) => {
    if (!confirm(`Slette «${shift.title}»?`)) return
    try {
      await api.deleteShift(shift.id)
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke slette vakten.')
    }
  }

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>

  return (
    <div>
      <PageHeader
        title="Vakter"
        subtitle={`${shifts.length} vakter i ${selectedEvent.title}`}
        action={isAdmin ? <Button onClick={openCreate}>+ Ny vakt</Button> : undefined}
      />

      <ErrorText>{error}</ErrorText>

      {loadedEventId === selectedEvent.id && (
        <SignupRules key={selectedEvent.id} event={selectedEvent} isAdmin={isAdmin} shifts={shifts} skills={skills}>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Vaktkonflikter</h3>
          <p className="mb-4 text-sm text-ink-600">
            Vakter som ikke kan kombineres i samme påmelding — f.eks. fordi de ligger for tett på hverandre til at
            noen bør ta begge. Dette er en vurdering dere gjør selv, ikke noe som regnes ut automatisk fra
            klokkeslett.
          </p>

          {conflicts.length > 0 && (
            <div className="mb-4 flex flex-col gap-2">
              {conflicts.map((conflict) => (
                <div key={conflict.id} className="flex items-center justify-between rounded-lg bg-cream-50 px-4 py-2.5">
                  <span className="text-sm text-ink-900">
                    «{conflict.shift_a_title}» ↔ «{conflict.shift_b_title}»
                  </span>
                  {isAdmin && (
                    <Button variant="danger" onClick={() => handleDeleteConflict(conflict)} className="!px-3 !py-1.5 !text-xs">
                      Slett
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
          {conflicts.length === 0 && <p className="mb-4 text-sm text-ink-600">Ingen vaktkonflikter er lagt til ennå.</p>}

          {isAdmin && (
          <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-3">
            <div>
              <Label>Vakt A</Label>
              <Select value={newConflictA} onChange={(e) => setNewConflictA(e.target.value)}>
                <option value="">Velg vakt</option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Vakt B</Label>
              <Select value={newConflictB} onChange={(e) => setNewConflictB(e.target.value)}>
                <option value="">Velg vakt</option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              onClick={handleAddConflict}
              disabled={conflictSaving || !newConflictA || !newConflictB || newConflictA === newConflictB}
            >
              {conflictSaving ? 'Legger til …' : 'Legg til'}
            </Button>
          </div>
          )}
        </SignupRules>
      )}

      {loading ? (
        <p className="text-ink-600">Laster …</p>
      ) : (
        <div className="flex flex-col gap-6">
          {groupShiftsByPhase(shifts).map((group) => (
            <div key={group.label}>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gold-600">{group.label}</h3>
              <div className="flex flex-col gap-2">
                {group.shifts.map((shift) => (
                  <Card key={shift.id} className="!p-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="min-w-0 flex-1 basis-40">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-ink-900">{shift.title}</span>
                          {shift.vakt_number !== null && <Badge tone="neutral">#{shift.vakt_number}</Badge>}
                          {shift.criticality === 'critical' && <Badge tone="critical">Krever erfaring</Badge>}
                          {shift.is_understaffed && <Badge tone="warning">Underbemannet</Badge>}
                          {shift.is_full && <Badge tone="success">Fullt</Badge>}
                          {isAdmin ? (
                            <Select
                              aria-label={`Profil for ${shift.title}`}
                              value={shift.profile}
                              onChange={(e) => setProfile(shift, e.target.value as Profile)}
                              className="!w-auto !py-0.5 !text-xs"
                            >
                              {(['low', 'medium', 'high'] as Profile[]).map((p) => (
                                <option key={p} value={p}>
                                  {PROFILE_LABEL[p]} bemanning
                                </option>
                              ))}
                            </Select>
                          ) : (
                            <Badge tone="neutral">{PROFILE_LABEL[shift.profile]} bemanning</Badge>
                          )}
                        </div>
                        <p className="mt-0.5 text-sm text-ink-600">
                          {formatDate(shift.date)} · {shift.start_time.slice(0, 5)}–{shift.end_time.slice(0, 5)}
                        </p>
                        {leadersOn(shift.id) && <p className="mt-0.5 text-xs text-ink-400">Ledere – {leadersOn(shift.id)}</p>}
                      </div>
                      <div className="flex-shrink-0 text-right text-sm">
                        <p className="font-medium text-ink-900">
                          {shift.assigned_count}
                          {shift.capacity !== null ? `/${shift.capacity}` : ''} tildelt
                        </p>
                        <p className="text-ink-600">{shift.signup_count} interesserte</p>
                      </div>
                      {isAdmin && (
                        <div className="flex flex-shrink-0 gap-2">
                          <Button variant="secondary" onClick={() => openEdit(shift)}>
                            Rediger
                          </Button>
                          <Button variant="danger" onClick={() => handleDelete(shift)}>
                            Slett
                          </Button>
                        </div>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          ))}
          {shifts.length === 0 && <p className="text-ink-600">Ingen vakter er lagt til ennå.</p>}
        </div>
      )}

      {editingId !== null && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-ink-900/40 p-4">
          {/* flex-col + a scrollable middle section, with the heading and
              Avbryt/Lagre footer pinned outside the scroll area -- a shift
              with several oppgaver/ledere can easily be taller than the
              viewport, and the save button must never end up unreachable
              below the fold with no way to scroll to it. */}
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-md">
            <h2 className="px-6 pt-6 text-lg font-semibold text-green-900">
              {editingId === 'new' ? 'Ny vakt' : 'Rediger vakt'}
            </h2>
            <div className="flex flex-col gap-3 overflow-y-auto px-6 py-4">
              <div>
                <Label>Tittel</Label>
                <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label>Dato</Label>
                  {/* Plain text, not <input type="date"> -- the native
                      widget's displayed digit order/format follows the
                      visitor's browser language, not this app's, so an
                      English-language browser shows MM/DD/YYYY no matter
                      what. Typing is parsed on every keystroke once it
                      matches DD.MM.ÅÅÅÅ; an incomplete/invalid value just
                      doesn't update form.date yet, and blur snaps the text
                      back to the last valid value instead of leaving
                      something unparseable in the field. */}
                  <Input
                    type="text"
                    placeholder="DD.MM.ÅÅÅÅ"
                    value={dateText}
                    onChange={(e) => {
                      const text = e.target.value
                      setDateText(text)
                      const iso = displayToIsoDate(text)
                      if (iso) setForm((f) => ({ ...f, date: iso }))
                    }}
                    onBlur={() => setDateText(isoToDisplayDate(form.date))}
                  />
                </div>
                <div>
                  <Label>Fra</Label>
                  {/* Same reasoning as Dato -- <input type="time"> shows
                      12h AM/PM for an English-language browser even though
                      its underlying value is always 24h HH:MM already, so
                      a plain text field displaying that value directly
                      avoids the locale mismatch without needing reformatting. */}
                  <Input
                    type="text"
                    placeholder="TT:MM"
                    value={form.start_time}
                    onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Til</Label>
                  <Input
                    type="text"
                    placeholder="TT:MM"
                    value={form.end_time}
                    onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label>Kapasitet (maks)</Label>
                  <Input
                    type="number"
                    min={0}
                    placeholder="Ubegrenset"
                    value={form.capacity}
                    onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Min. bemanning</Label>
                  <Input
                    type="number"
                    min={0}
                    placeholder="Ingen krav"
                    value={form.min_capacity}
                    onChange={(e) => setForm({ ...form, min_capacity: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Krever erfaring</Label>
                  <Select
                    value={form.criticality}
                    onChange={(e) => setForm({ ...form, criticality: e.target.value as Criticality })}
                  >
                    <option value="normal">Nei</option>
                    <option value="critical">Ja</option>
                  </Select>
                </div>
                <div>
                  <Label>Profil</Label>
                  <Select
                    value={form.profile}
                    onChange={(e) => setForm({ ...form, profile: e.target.value as Profile })}
                  >
                    {(['low', 'medium', 'high'] as Profile[]).map((p) => (
                      <option key={p} value={p}>
                        {PROFILE_LABEL[p]}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              <div>
                <Label>Vaktnummer (for X1, vakt 5–10)</Label>
                <Input
                  type="number"
                  min={0}
                  placeholder="Kun for nummererte vakter"
                  value={form.vakt_number}
                  onChange={(e) => setForm({ ...form, vakt_number: e.target.value })}
                />
                <p className="mt-1 text-xs text-ink-400">
                  Brukes til å avgjøre om vakten teller som «vakt 5–10» for vaktleder-kravet (X1).
                </p>
              </div>
              {isAdmin && editingId !== 'new' && (
                <div className="rounded-lg border border-cream-200 p-3">
                  <Label>Oppgaver for denne vakten</Label>
                  {slotsLoading ? (
                    <p className="text-sm text-ink-600">Laster …</p>
                  ) : (
                    <>
                      {slots.length > 0 && (
                        <div className="mb-3 flex flex-col gap-1.5">
                          {slots.map((slot) => (
                            <div key={slot.id} className="rounded-lg bg-cream-50 px-3 py-2">
                              <div className="flex items-center justify-between">
                                <span className="flex flex-wrap items-center text-sm text-ink-900">
                                  {slot.skill_name}
                                  {editingSlotId === slot.id ? (
                                    <input
                                      type="number"
                                      min={0}
                                      placeholder="Ubegrenset"
                                      value={editingSlotCapacity}
                                      onChange={(e) => setEditingSlotCapacity(e.target.value)}
                                      className="ml-2 w-24 rounded-md border border-cream-200 px-2 py-0.5 text-xs"
                                      autoFocus
                                    />
                                  ) : (
                                    <span className="ml-2 text-xs text-ink-600">
                                      {slot.assigned_count}
                                      {slot.capacity !== null ? `/${slot.capacity}` : ''} tildelt · {slot.signup_count} interesserte
                                    </span>
                                  )}
                                </span>
                                <div className="flex flex-shrink-0 gap-1.5">
                                  {editingSlotId === slot.id ? (
                                    <>
                                      <Button
                                        variant="secondary"
                                        onClick={cancelEditSlot}
                                        className="!px-3 !py-1.5 !text-xs"
                                      >
                                        Avbryt
                                      </Button>
                                      <Button
                                        onClick={() => handleUpdateSlotCapacity(slot)}
                                        disabled={slotSaving}
                                        className="!px-3 !py-1.5 !text-xs"
                                      >
                                        {slotSaving ? 'Lagrer …' : 'Lagre'}
                                      </Button>
                                    </>
                                  ) : (
                                    <>
                                      <Button
                                        variant="secondary"
                                        onClick={() => startEditSlot(slot)}
                                        className="!px-3 !py-1.5 !text-xs"
                                      >
                                        Rediger
                                      </Button>
                                      <Button
                                        variant="danger"
                                        onClick={() => handleDeleteSlot(slot)}
                                        className="!px-3 !py-1.5 !text-xs"
                                      >
                                        Slett
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </div>
                              <div className="mt-1 flex items-start justify-between gap-2">
                                <p className="text-xs text-ink-600">
                                  {slot.leaders.length ? `Ledere: ${slot.leaders.map(displayName).join(', ')}` : 'Ingen leder'}
                                </p>
                                <button
                                  type="button"
                                  className="flex-shrink-0 text-xs font-semibold text-green-800 underline"
                                  aria-expanded={leadersOpenFor === slot.id}
                                  onClick={() => setLeadersOpenFor(leadersOpenFor === slot.id ? null : slot.id)}
                                >
                                  {leadersOpenFor === slot.id ? 'Ferdig' : 'Velg ledere'}
                                </button>
                              </div>
                              {leadersOpenFor === slot.id && (
                                <SlotLeaders
                                  leaders={slot.leaders}
                                  users={users}
                                  busy={slotSaving}
                                  onChange={(ids) => handleSetLeaders(slot, ids)}
                                />
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {slots.length === 0 && (
                        <p className="mb-3 text-sm text-ink-600">Ingen oppgaver lagt til for denne vakten ennå.</p>
                      )}
                      <div className="grid grid-cols-[1fr_auto_auto] items-end gap-2">
                        <div>
                          <Label>Oppgave</Label>
                          <Select value={newSlotSkill} onChange={(e) => setNewSlotSkill(e.target.value)}>
                            <option value="">Velg oppgave</option>
                            {skills
                              .filter((sk) => !slots.some((s) => s.skill === sk.id))
                              .map((sk) => (
                                <option key={sk.id} value={sk.id}>
                                  {sk.name}
                                </option>
                              ))}
                          </Select>
                        </div>
                        <div className="w-28">
                          <Label>Kapasitet</Label>
                          <Input
                            type="number"
                            min={0}
                            placeholder="Ubegrenset"
                            value={newSlotCapacity}
                            onChange={(e) => setNewSlotCapacity(e.target.value)}
                          />
                        </div>
                        <Button onClick={handleAddSlot} disabled={slotSaving || !newSlotSkill} className="!px-3 !py-2 !text-xs">
                          {slotSaving ? 'Legger til …' : 'Legg til'}
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              )}
              {editingId === 'new' && (
                <p className="text-sm text-ink-600">Lagre vakten først, så kan du legge til oppgaver og ledere.</p>
              )}
            </div>

            <div className="flex flex-shrink-0 justify-end gap-2 border-t border-cream-200 px-6 py-4">
              <Button variant="secondary" onClick={closeForm}>
                Avbryt
              </Button>
              <Button onClick={handleSubmit} disabled={saving}>
                {saving ? 'Lagrer …' : 'Lagre'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
