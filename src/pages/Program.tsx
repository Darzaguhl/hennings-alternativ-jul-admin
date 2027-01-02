import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'
import { useEvents } from '../context/EventContext'
import type { Artist, ProgrammeSlot } from '../types'
import { Button, Card, ErrorText, Input, Label, PageHeader, Segmented, Select } from '../components/ui'
import { canRunEvent } from '../utils/roles'
import { latest, message } from '../components/artists/shared'

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
// A set that ends at or before it starts runs past midnight.
const span = (s: ProgrammeSlot) => {
  const from = minutes(s.start_time)
  const to = minutes(s.end_time)
  return [from, to > from ? to : to + 24 * 60]
}
const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const dayName = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' })
const PX = 1.2 // pixels per minute
const EMPTY = { artist: '', date: '', start_time: '', end_time: '', stage: '', note: '' }

// Who plays where and when: a day at a time, one column per stage.
export default function Program() {
  const { selectedEvent } = useEvents()
  const runsIt = canRunEvent(selectedEvent?.viewer_role)
  const [slots, setSlots] = useState<ProgrammeSlot[]>([])
  const [artists, setArtists] = useState<Artist[]>([])
  const [day, setDay] = useState('')
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState<number | null>(null)
  // The form is folded away until somebody wants to add or change a performance.
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(
    () =>
      api
        .programme()
        .then(setSlots)
        .catch((err) => setError(message(err, 'Kunne ikke laste programmet.'))),
    [],
  )
  useEffect(() => {
    if (!runsIt) return
    load()
    api.artists().then(setArtists).catch(() => setArtists([]))
  }, [runsIt, load])

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!runsIt) return <p className="text-ink-600">Kun eier, admin og koordinator har tilgang til programmet.</p>

  const days = [...new Set(slots.map((s) => s.date))].sort()
  const shownDay = days.includes(day) ? day : (days[0] ?? '')
  const today = slots.filter((s) => s.date === shownDay)
  const stages = [...new Set(today.map((s) => s.stage.trim()))].sort((a, b) => a.localeCompare(b, 'nb'))
  const knownStages = [...new Set(slots.map((s) => s.stage.trim()).filter(Boolean))]
  const first = today.length ? Math.floor(Math.min(...today.map((s) => span(s)[0])) / 60) * 60 : 0
  const last = today.length ? Math.ceil(Math.max(...today.map((s) => span(s)[1])) / 60) * 60 : 0
  const hours = Array.from({ length: Math.max(0, (last - first) / 60) }, (_, i) => first + i * 60)
  // Confirmed acts first in the picker: they are the ones to put on the programme.
  const choices = [...artists].sort(
    (a, b) => Number(latest(b)?.status === 'bekreftet') - Number(latest(a)?.status === 'bekreftet') || a.name.localeCompare(b.name, 'nb'),
  )

  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value })
  const reset = () => {
    setEditing(null)
    setForm({ ...EMPTY, date: form.date, stage: form.stage })
  }
  const close = () => {
    setAdding(false)
    reset()
  }
  // Both actions, saving and removing, are sent from the form and close it.
  const run = async (action: () => Promise<unknown>) => {
    setError('')
    try {
      await action()
      await load()
      close()
    } catch (err) {
      setError(message(err, 'Det gikk ikke.'))
    }
  }
  const submit = () => {
    const data = { ...form, artist: Number(form.artist) }
    run(async () => {
      const saved = editing ? await api.updateSlot(editing, data) : await api.createSlot(data)
      setDay(saved.date)
    })
  }
  const edit = (s: ProgrammeSlot) => {
    setAdding(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    setEditing(s.id)
    setForm({ artist: String(s.artist), date: s.date, start_time: s.start_time.slice(0, 5), end_time: s.end_time.slice(0, 5), stage: s.stage, note: s.note })
  }
  const clashes = today.filter((s) => s.clashes.length)

  return (
    <div>
      <PageHeader
        title="Program"
        subtitle="Hvem som spiller hvor og når. Trykk på en opptreden for å endre den."
        action={adding ? undefined : <Button onClick={() => setAdding(true)}>+ Ny opptreden</Button>}
      />
      <ErrorText>{error}</ErrorText>
      {adding && (
        <Card className="mb-4">
          <form
            className="grid grid-cols-2 gap-3 md:grid-cols-6"
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
          >
            <div className="col-span-2">
              <Label>Artist</Label>
              <Select aria-label="Artist" required value={form.artist} onChange={set('artist')}>
                <option value="">Velg …</option>
                {choices.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {latest(a)?.status === 'bekreftet' ? ' ✓' : ''}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Dato</Label>
              <Input type="date" aria-label="Dato" required value={form.date} onChange={set('date')} />
            </div>
            <div>
              <Label>Fra</Label>
              <Input type="time" aria-label="Fra" required value={form.start_time} onChange={set('start_time')} />
            </div>
            <div>
              <Label>Til</Label>
              <Input type="time" aria-label="Til" required value={form.end_time} onChange={set('end_time')} />
            </div>
            <div>
              <Label>Scene / rom</Label>
              <Input aria-label="Scene eller rom" list="stages" maxLength={80} value={form.stage} onChange={set('stage')} />
              <datalist id="stages">
                {knownStages.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            <div className="col-span-2 md:col-span-4">
              <Label>Merknad</Label>
              <Input aria-label="Merknad" maxLength={300} value={form.note} onChange={set('note')} />
            </div>
            <div className="col-span-2 flex items-end gap-2">
              <Button type="submit">{editing ? 'Lagre' : 'Legg i programmet'}</Button>
              <Button type="button" variant="secondary" onClick={close}>
                Avbryt
              </Button>
              {editing && (
                <>
                  <Button type="button" variant="danger" onClick={() => confirm('Fjerne denne opptredenen?') && run(() => api.deleteSlot(editing))}>
                    Fjern
                  </Button>
                </>
              )}
            </div>
          </form>
        </Card>
      )}

      {days.length === 0 ? (
        <p className="text-sm text-ink-600">Ingenting i programmet ennå.</p>
      ) : (
        <>
          <div className="mb-3 overflow-x-auto">
            <Segmented label="Dag" value={shownDay} onChange={setDay} options={days.map((d) => ({ value: d, label: dayName(d) }))} />
          </div>
          {clashes.length > 0 && (
            <div className="mb-3 rounded-lg bg-red-600/10 px-4 py-2 text-sm text-red-700" role="status">
              {clashes.map((s) => (
                <p key={s.id}>
                  {s.artist_name} {s.start_time.slice(0, 5)}: {s.clashes.join(' · ')}
                </p>
              ))}
            </div>
          )}
          <Card className="overflow-x-auto !p-3">
            <div className="flex min-w-max gap-2">
              <div className="relative w-12 flex-shrink-0 pt-6" style={{ height: (last - first) * PX + 24 }}>
                {hours.map((h) => (
                  <span key={h} className="absolute text-xs text-ink-400" style={{ top: (h - first) * PX + 24 }}>
                    {clock(h)}
                  </span>
                ))}
              </div>
              {stages.map((stage) => {
                // Overlapping sets sit side by side, so neither hides the other.
                const ends: number[] = []
                const placed = today
                  .filter((s) => s.stage.trim() === stage)
                  .sort((a, b) => span(a)[0] - span(b)[0])
                  .map((s) => {
                    const [from, to] = span(s)
                    let lane = ends.findIndex((end) => end <= from)
                    if (lane === -1) lane = ends.length
                    ends[lane] = to
                    return { s, lane, from, to }
                  })
                return (
                  <div key={stage} className="w-52 flex-shrink-0">
                    <p className="h-6 truncate text-xs font-semibold uppercase tracking-wide text-ink-600">{stage || 'Uten sted'}</p>
                    <div className="relative rounded-lg bg-cream-50" style={{ height: (last - first) * PX }}>
                      {hours.map((h) => (
                        <div key={h} className="absolute w-full border-t border-cream-200" style={{ top: (h - first) * PX }} />
                      ))}
                      {placed.map(({ s, lane, from, to }) => (
                        <button
                          key={s.id}
                          onClick={() => edit(s)}
                          title={s.clashes.join(' · ') || s.note}
                          className={`absolute overflow-hidden rounded-md border px-1.5 py-0.5 text-left text-xs ${
                            s.clashes.length ? 'border-red-600 bg-red-600/10' : 'border-green-700/40 bg-white'
                          } ${editing === s.id ? 'ring-2 ring-gold-500' : ''}`}
                          style={{
                            top: (from - first) * PX,
                            height: Math.max(22, (to - from) * PX - 2),
                            left: `${(lane / ends.length) * 100}%`,
                            width: `${100 / ends.length}%`,
                          }}
                        >
                          <span className="block truncate font-semibold text-ink-900">{s.artist_name}</span>
                          <span className="block text-ink-600">
                            {clock(from)}–{clock(to)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
