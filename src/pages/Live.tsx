import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEvents } from '../context/EventContext'
import { api, ApiError } from '../api/client'
import type { HelpAsk, Live as LiveData, LiveEntry, LiveResponse, LiveStation } from '../types'
import ColourDot from '../components/ColourDot'
import Avatar from '../components/Avatar'
import HelpPanel from '../components/HelpPanel'
import IncidentPanel from '../components/IncidentPanel'
import ScreenLinks from '../components/ScreenLinks'
import { emptyDraft, type IncidentDraft } from '../utils/incidents'
import StrainBadges from '../components/StrainBadges'
import { Badge, Button, Card, ErrorText, PageHeader } from '../components/ui'
import { worksTheEvent } from '../utils/roles'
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

// The vakter that are running now: who is at which station, and what the leaders tell each other.
export default function Live() {
  const { selectedEvent } = useEvents()
  const role = selectedEvent?.viewer_role
  const canSee = worksTheEvent(role) || role === 'shift_leader'

  const [data, setData] = useState<LiveResponse | null>(null)
  const [error, setError] = useState('')
  // Kept apart from the loading error: the reload after an action must not wipe what went wrong.
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<IncidentDraft | null>(null)
  // Fullscreen shows Live alone, without the menu: for a screen on the wall or a tablet on the counter.
  const page = useRef<HTMLDivElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [screens, setScreens] = useState(false)
  useEffect(() => {
    const changed = () => setFullscreen(document.fullscreenElement !== null)
    document.addEventListener('fullscreenchange', changed)
    return () => document.removeEventListener('fullscreenchange', changed)
  }, [])

  const eventId = selectedEvent?.id
  const load = useCallback(() => {
    if (eventId === undefined || !canSee) return Promise.resolve()
    return api
      .live(eventId)
      .then((d) => {
        setData(d)
        setError('')
      })
      .catch((err) => setError(message(err, 'Kunne ikke laste.')))
  }, [eventId, canSee])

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

  const vakter = data?.running ?? []

  // The same refresh after every action, so what the screen shows is what the server has.
  const act = async (action: () => Promise<unknown>, failed: string) => {
    setBusy(true)
    setActionError('')
    try {
      await action()
    } catch (err) {
      setActionError(message(err, failed))
    } finally {
      await load()
      setBusy(false)
    }
  }
  const mark = (shiftId: number, userId: number, on: boolean) =>
    act(() => api.markOnStation(shiftId, [userId], on), 'Kunne ikke lagre.')
  const askForHelp = (slot: number, needed: number, note: string) =>
    act(() => api.askForHelp(selectedEvent.id, slot, needed, note), 'Kunne ikke sende forespørselen.')
  const sendHelp = (ask: HelpAsk, userId: number) =>
    act(() => api.sendHelp(selectedEvent.id, ask.id, userId), 'Kunne ikke sende personen.')
  const closeHelp = (ask: HelpAsk) => act(() => api.closeHelp(selectedEvent.id, ask.id), 'Kunne ikke lukke forespørselen.')
  const report = () =>
    act(async () => {
      if (!draft) return
      await api.reportIncident(selectedEvent.id, { ...draft, text: draft.text.trim() })
      setDraft(null)
    }, 'Kunne ikke sende hendelsen.')
  const handle = (entry: LiveEntry, resolution: string) =>
    act(() => api.handleIncident(selectedEvent.id, entry.id, resolution), 'Kunne ikke lagre.')

  return (
    <div ref={page} className={fullscreen ? 'h-full overflow-y-auto bg-cream-100 p-6' : undefined}>
      <PageHeader
        title="Live"
        subtitle="Hvem som er hvor, mens vakten pågår"
        action={
          <div className="flex flex-wrap gap-2">
            {worksTheEvent(role) && !fullscreen && (
              <Button variant="secondary" aria-expanded={screens} onClick={() => setScreens((v) => !v)}>
                Veggskjerm
              </Button>
            )}
            {/* Not offered where the browser can't (iPhone). */}
            {document.fullscreenEnabled && (
              <Button
                variant="secondary"
                onClick={() => {
                  const change = fullscreen ? document.exitFullscreen() : page.current?.requestFullscreen()
                  change?.catch(() => setActionError('Nettleseren tillot ikke fullskjerm.'))
                }}
              >
                {fullscreen ? 'Avslutt fullskjerm' : 'Fullskjerm'}
              </Button>
            )}
          </div>
        }
      />
      {screens && !fullscreen && (
        <div className="mb-6">
          <div className="mt-6 max-w-md">
            <ScreenLinks eventId={selectedEvent.id} kind="wall" />
          </div>
        </div>
      )}
      <ErrorText>{actionError || error}</ErrorText>

      {!data && !error && <p className="text-ink-600">Laster …</p>}

      {data && vakter.length === 0 && (
        <Card>
          <p className="text-ink-600">Ingen vakt pågår, og ingen flere kommer. Hendelser finner du under Historikk.</p>
        </Card>
      )}

      {data && vakter.length > 0 && (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <aside className="min-w-0 lg:sticky lg:top-4 lg:order-2 lg:w-80 lg:flex-shrink-0 2xl:w-96" aria-label="Hendelser">
            <IncidentPanel
              vakter={vakter}
              log={data.log}
              kinds={data.incident_kinds}
              busy={busy}
              draft={draft}
              onDraft={setDraft}
              onReport={report}
              onHandle={handle}
            />
          </aside>

          <div className="flex min-w-0 flex-1 flex-col gap-6">
            {vakter.length > 1 && (
              <p className="text-sm font-semibold text-gold-600">{vakter.length} vakter pågår samtidig.</p>
            )}
            {/* A setting for the whole event, so it is said once. */}
            <p className="-mb-3 text-xs text-ink-600">
              {vakter[0].explicit
                ? 'Innsjekk på stasjonen er på: de frivillige melder selv ifra når de er på plass (æresystem), og lederen kan merke dem.'
                : 'Innsjekk på stasjonen er av: den som har sjekket inn og er plassert, regnes som på plass.'}
            </p>
            {vakter.map((live) => (
              <Vakt
                key={live.shift.id}
                live={live}
                busy={busy}
                onAsk={askForHelp}
                onSend={sendHelp}
                onClose={closeHelp}
                onReport={(slot) => setDraft({ ...(draft ?? emptyDraft(live.shift.id)), shift: live.shift.id, slot })}
                onMark={(userId, on) => mark(live.shift.id, userId, on)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// One vakt: its figures, who needs help, and its stations.
function Vakt({
  live,
  busy,
  onAsk,
  onSend,
  onClose,
  onReport,
  onMark,
}: {
  live: LiveData
  busy: boolean
  onAsk: (slot: number, needed: number, note: string) => Promise<void>
  onSend: (ask: HelpAsk, userId: number) => void
  onClose: (ask: HelpAsk) => void
  onReport: (slot: number) => void
  onMark: (userId: number, on: boolean) => void
}) {
  const when = phase(live.shift)
  const byVakt = useEvents().selectedEvent?.use_staffing_profiles
  return (
    <section aria-label={live.shift.title}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="font-display text-xl font-semibold text-green-900">{live.shift.title}</h2>
        <Badge tone={when === 'pågår nå' ? 'success' : 'neutral'}>{when}</Badge>
        <span className="text-sm text-ink-600">
          {live.shift.start_time.slice(0, 5)}–{live.shift.end_time.slice(0, 5)}
        </span>
        {byVakt && <Badge tone="neutral">{PROFILE_LABEL[live.shift.profile]} bemanning</Badge>}
        <Badge tone={standingTone(live.standing, live.stations)}>{standingText(live.standing, live.stations)}</Badge>
      </div>

      {live.sees_all && !live.staff && (
        <p className="mb-3 text-sm text-ink-600">Du ser alle oppgavene, og kan endre dem du leder.</p>
      )}

      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
        <Figure label="Forventet" value={live.expected} />
        <Figure label="Møtt" value={live.arrived} note={`${Math.max(live.expected - live.arrived, 0)} ikke møtt ennå`} />
        <Figure label="På plass" value={live.on_station} />
        <Figure label="Møtt, uten oppgave" value={live.unplaced_arrived.length} />
      </div>

      <HelpPanel live={live} busy={busy} onSend={onSend} onClose={onClose} />

      <div className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] items-start gap-3">
        {byPriority(live.stations).map((station) => (
          <Station
            key={station.id}
            station={station}
            explicit={live.explicit}
            maxInARow={live.max_in_a_row}
            busy={busy}
            canAsk={station.mine || live.staff}
            onAsk={onAsk}
            onReport={onReport}
            onMark={onMark}
          />
        ))}
        {live.stations.length === 0 && <p className="text-ink-600">Vakten har ingen oppgaver.</p>}
      </div>

      {live.unplaced_arrived.length > 0 && (
        <Card className="mt-4">
          <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-ink-600">
            Møtt, uten oppgave ({live.unplaced_arrived.length})
          </h3>
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-ink-700">
            {live.unplaced_arrived.map((p) => (
              <li key={p.id} className="flex items-center gap-1.5">
                <Avatar name={p.name} photo={p.photo} onlyPhoto />
                {p.name}
              </li>
            ))}
          </ul>
          {(live.staff || live.stations.some((s) => s.mine)) && (
            <Link to="/planlegging" className="mt-2 inline-block text-sm font-semibold text-green-800 underline">
              Plasser dem under Planlegging
            </Link>
          )}
        </Card>
      )}
    </section>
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
  onReport,
  onMark,
}: {
  station: LiveStation
  explicit: boolean
  maxInARow: number | null
  busy: boolean
  canAsk: boolean
  onAsk: (slot: number, needed: number, note: string) => Promise<void>
  onReport: (slot: number) => void
  onMark: (userId: number, on: boolean) => void
}) {
  // canAsk: one's own oppgave, or every oppgave: also who may mark people «på plass».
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
        {station.resting > 0 && <Badge tone="warning">{station.resting} på pause</Badge>}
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
      <div className="mt-2 flex flex-wrap gap-2 empty:hidden">
        {canAsk && !station.asking && !asking && (
          <Button variant="secondary" onClick={() => setAsking(true)} className="!px-3 !py-1.5 !text-xs">
            Hent hjelp
          </Button>
        )}
        <Button variant="secondary" onClick={() => onReport(station.id)} className="!px-3 !py-1.5 !text-xs">
          Meld hendelse
        </Button>
      </div>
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
              <span className="flex min-w-0 items-center gap-2">
                <Avatar name={p.name} photo={p.photo} onlyPhoto />
                <span className="truncate text-sm text-ink-900">{p.name}</span>
              </span>
              <span className="flex flex-shrink-0 flex-wrap items-center justify-end gap-1.5">
                <StrainBadges inARow={p.in_a_row} clashes={p.clashes} max={maxInARow} />
                {p.pause_id ? (
                  <Badge tone="warning">på pause</Badge>
                ) : p.on_station ? (
                  <Badge tone="success">på plass</Badge>
                ) : p.arrived ? (
                  <Badge tone="neutral">møtt</Badge>
                ) : (
                  <Badge tone="warning">ikke møtt</Badge>
                )}
                {/* Marking someone on pause «på plass» would not count them, so it isn't offered. */}
                {canAsk && explicit && !p.pause_id && (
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
