import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEvents } from '../context/EventContext'
import { api, ApiError } from '../api/client'
import type { HelpAsk, Live as LiveData, LiveResponse, LiveStation } from '../types'
import ColourDot from '../components/ColourDot'
import HelpPanel from '../components/HelpPanel'
import StrainBadges from '../components/StrainBadges'
import { Badge, Button, Card, ErrorText, PageHeader, Select } from '../components/ui'
import { hasAdminAccess } from '../utils/roles'
import {
  PRIORITY_LABEL,
  PRIORITY_ORDER,
  PROFILE_LABEL,
  priorityTone,
  standingText,
  standingTone,
} from '../utils/staffing'

const REFRESH_MS = 15_000

const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message || fallback : fallback)

// Where the vakt is in time, from its own date and times (an overnight vakt ends the next day).
const phase = (s: LiveData['shift']) => {
  const start = new Date(`${s.date}T${s.start_time}`).getTime()
  const end = new Date(`${s.date}T${s.end_time}`).getTime() + (s.end_time <= s.start_time ? 24 * 3600 * 1000 : 0)
  const now = Date.now()
  return now < start ? 'ikke startet' : now <= end ? 'pågår nå' : 'ferdig'
}

// The vakt that is running now: who is at which station.
export default function Live() {
  const { selectedEvent } = useEvents()
  const role = selectedEvent?.viewer_role
  const canSee = hasAdminAccess(role) || role === 'checkin_staff' || role === 'shift_leader'

  const [data, setData] = useState<LiveResponse | null>(null)
  const [chosen, setChosen] = useState<number | undefined>(undefined)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const eventId = selectedEvent?.id
  const load = useCallback(() => {
    if (eventId === undefined || !canSee) return Promise.resolve()
    return api
      .live(eventId, chosen)
      .then((d) => {
        setData(d)
        setError('')
      })
      .catch((err) => setError(message(err, 'Kunne ikke laste.')))
  }, [eventId, canSee, chosen])

  useEffect(() => {
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!canSee) {
    return (
      <Card>
        <p className="text-ink-600">Du har ikke tilgang til denne siden.</p>
      </Card>
    )
  }

  const live = data?.live ?? null
  const explicit = live?.explicit ?? false

  const mark = async (shiftId: number, userId: number, on: boolean) => {
    setBusy(true)
    setError('')
    try {
      await api.markOnStation(shiftId, [userId], on)
    } catch (err) {
      setError(message(err, 'Kunne ikke lagre.'))
    } finally {
      await load()
      setBusy(false)
    }
  }

  // The same refresh after every action, so what the screen shows is what the server has.
  const act = async (action: () => Promise<unknown>, failed: string) => {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(message(err, failed))
    } finally {
      await load()
      setBusy(false)
    }
  }
  const askForHelp = (slot: number, needed: number, note: string) =>
    act(() => api.askForHelp(selectedEvent.id, slot, needed, note), 'Kunne ikke sende forespørselen.')
  const sendHelp = (ask: HelpAsk, userId: number) =>
    act(() => api.sendHelp(selectedEvent.id, ask.id, userId), 'Kunne ikke sende personen.')
  const closeHelp = (ask: HelpAsk) => act(() => api.closeHelp(selectedEvent.id, ask.id), 'Kunne ikke lukke forespørselen.')

  return (
    <div>
      <PageHeader title="Live" subtitle="Hvem som er hvor, mens vakten pågår" />
      <ErrorText>{error}</ErrorText>

      {!data && !error && <p className="text-ink-600">Laster …</p>}

      {data && !live && (
        <Card>
          <p className="text-ink-600">Ingen vakter å vise.</p>
        </Card>
      )}

      {data && live && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <Select
              aria-label="Vakt"
              value={live.shift.id}
              onChange={(e) => setChosen(Number(e.target.value))}
              className="!w-auto min-w-0 max-w-full"
            >
              {data.shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </Select>
            <Badge tone={phase(live.shift) === 'pågår nå' ? 'success' : 'neutral'}>{phase(live.shift)}</Badge>
            <span className="text-sm text-ink-600">
              {live.shift.start_time.slice(0, 5)}–{live.shift.end_time.slice(0, 5)}
            </span>
            <Badge tone="neutral">{PROFILE_LABEL[live.shift.profile]} bemanning</Badge>
            <Badge tone={standingTone(live.standing)}>{standingText(live.standing)}</Badge>
          </div>

          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Figure label="Forventet" value={live.expected} />
            <Figure label="Møtt" value={live.arrived} note={`${Math.max(live.expected - live.arrived, 0)} ikke møtt ennå`} />
            <Figure label="På plass" value={live.on_station} />
            <Figure label="Møtt, uten oppgave" value={live.unplaced_arrived.length} />
          </div>

          <p className="mb-4 text-xs text-ink-600">
            {explicit
              ? 'Innsjekk på stasjonen er på: de frivillige melder selv ifra når de er på plass (æresystem), og lederen kan merke dem.'
              : 'Innsjekk på stasjonen er av: den som har sjekket inn og er plassert, regnes som på plass.'}
          </p>

          <HelpPanel live={live} busy={busy} onSend={sendHelp} onClose={closeHelp} />

          <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {byPriority(live.stations).map((station) => (
              <Station
                key={station.id}
                station={station}
                explicit={explicit}
                maxInARow={live.max_in_a_row}
                busy={busy}
                canAsk={station.mine || live.staff}
                onAsk={askForHelp}
                onMark={(userId, on) => mark(live.shift.id, userId, on)}
              />
            ))}
            {live.stations.length === 0 && <p className="text-ink-600">Vakten har ingen oppgaver.</p>}
          </div>

          {live.unplaced_arrived.length > 0 && (
            <Card className="mt-4">
              <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-ink-600">
                Møtt, uten oppgave ({live.unplaced_arrived.length})
              </h2>
              <p className="text-sm text-ink-700">{live.unplaced_arrived.map((p) => p.name).join(' · ')}</p>
              <Link to="/planlegging" className="mt-2 inline-block text-sm font-semibold text-green-800 underline">
                Plasser dem under Planlegging
              </Link>
            </Card>
          )}
        </>
      )}
    </div>
  )
}

// The oppgaver the vakt depends on most come first.
const byPriority = (stations: LiveStation[]) =>
  [...stations].sort(
    (a, b) => PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority) || a.rank - b.rank,
  )

function Figure({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <Card className="!p-3">
      <p className="text-xs uppercase tracking-wide text-ink-600">{label}</p>
      <p className="font-display text-2xl font-semibold text-green-900">{value}</p>
      {note && <p className="text-xs text-ink-600">{note}</p>}
    </Card>
  )
}

function Station({
  station,
  explicit,
  maxInARow,
  busy,
  canAsk,
  onAsk,
  onMark,
}: {
  station: LiveStation
  explicit: boolean
  maxInARow: number | null
  busy: boolean
  canAsk: boolean
  onAsk: (slot: number, needed: number, note: string) => Promise<void>
  onMark: (userId: number, on: boolean) => void
}) {
  const [asking, setAsking] = useState(false)
  const [howMany, setHowMany] = useState('2')
  const [note, setNote] = useState('')
  const wanted = Math.floor(Number(howMany))
  const ask = async () => {
    await onAsk(station.id, wanted, note.trim())
    setAsking(false)
    setNote('')
  }
  const needed = Math.max(station.min ?? 0, station.planned)
  const share = (n: number) => (needed > 0 ? `${Math.min((n / needed) * 100, 100)}%` : '0%')
  const missing = station.short

  return (
    <Card className="min-w-0 !p-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="flex min-w-0 items-center gap-1.5 font-semibold text-green-900">
          <ColourDot colour={station.color} />
          <span className="truncate">{station.name}</span>
        </h2>
        <span className="flex-shrink-0 font-semibold tabular-nums text-ink-900">
          {station.on_station} / {station.planned}
        </span>
      </div>
      <div
        className="mt-1.5 h-2 overflow-hidden rounded-full bg-cream-200"
        role="img"
        aria-label={`${station.on_station} på plass, ${station.arrived} møtt, ${station.planned} planlagt`}
      >
        <div className="relative h-full">
          <div className="absolute inset-y-0 left-0 bg-gold-300" style={{ width: share(station.arrived) }} />
          <div className="absolute inset-y-0 left-0 bg-green-700" style={{ width: share(station.on_station) }} />
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {missing > 0 && <Badge tone={station.priority === 'critical' ? 'critical' : 'warning'}>mangler {missing}</Badge>}
        {station.priority !== 'important' && (
          <Badge tone={priorityTone(station.priority)}>{PRIORITY_LABEL[station.priority]}</Badge>
        )}
        {station.target !== null && station.target > (station.min ?? 0) && (
          <span className="text-xs text-ink-400">mål {station.target}</span>
        )}
        {station.planned - station.arrived > 0 && <Badge tone="warning">{station.planned - station.arrived} ikke møtt</Badge>}
        {missing <= 0 && station.min !== null && <Badge tone="success">minst {station.min} ✓</Badge>}
      </div>
      {station.leaders.length > 0 && <p className="mt-1 text-xs text-ink-400">Leder: {station.leaders.join(', ')}</p>}

      {canAsk && station.asking && <p className="mt-2 text-xs font-semibold text-gold-600">Ber om hjelp (se øverst)</p>}
      {canAsk && !station.asking && !asking && (
        <Button variant="secondary" onClick={() => setAsking(true)} className="mt-2 !px-3 !py-1.5 !text-xs">
          Hent hjelp
        </Button>
      )}
      {canAsk && asking && (
        <form
          className="mt-2 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            ask()
          }}
        >
          <label className="text-xs text-ink-600">
            Hvor mange trenger du?
            <input
              type="number"
              min={1}
              max={50}
              value={howMany}
              onChange={(e) => setHowMany(e.target.value)}
              className="mt-0.5 block w-20 rounded-md border border-cream-300 bg-white px-2 py-1 text-sm"
              autoFocus
            />
          </label>
          <label className="min-w-0 flex-1 basis-40 text-xs text-ink-600">
            Hva skjer? (valgfritt)
            <input
              type="text"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="F.eks. kø ved inngangen"
              className="mt-0.5 block w-full rounded-md border border-cream-300 bg-white px-2 py-1 text-sm"
            />
          </label>
          <Button type="submit" disabled={busy || !(wanted >= 1 && wanted <= 50)} className="!px-3 !py-1.5 !text-xs">
            Be om hjelp
          </Button>
          <Button variant="secondary" onClick={() => setAsking(false)} className="!px-3 !py-1.5 !text-xs">
            Avbryt
          </Button>
        </form>
      )}

      {station.people && (
        <ul className="mt-2">
          {station.people.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 border-t border-cream-200 py-1.5 first:border-t-0">
              <span className="min-w-0 truncate text-sm text-ink-900">{p.name}</span>
              <span className="flex flex-shrink-0 flex-wrap items-center justify-end gap-1.5">
                <StrainBadges inARow={p.in_a_row} clashes={p.clashes} max={maxInARow} />
                {p.on_station ? (
                  <Badge tone="success">på plass</Badge>
                ) : p.arrived ? (
                  <Badge tone="neutral">møtt</Badge>
                ) : (
                  <Badge tone="warning">ikke møtt</Badge>
                )}
                {explicit && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => onMark(p.id, !p.on_station)}
                    className="!px-2 !py-1 !text-xs"
                  >
                    {p.on_station ? 'Angre' : 'På plass'}
                  </Button>
                )}
              </span>
            </li>
          ))}
          {station.people.length === 0 && <li className="py-1.5 text-sm text-ink-400">Ingen plassert.</li>}
        </ul>
      )}
    </Card>
  )
}
