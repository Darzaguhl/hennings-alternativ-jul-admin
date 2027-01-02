import { useCallback, useEffect, useState } from 'react'
import { useEvents } from '../context/EventContext'
import { api } from '../api/client'
import type { DriveRun, DriveStop } from '../types'
import RunCard from '../components/drives/RunCard'
import RunForm from '../components/drives/RunForm'
import RunPrint from '../components/drives/RunPrint'
import StopForm from '../components/drives/StopForm'
import { message } from '../components/drives/shared'
import { Button, Card, Drawer, ErrorText, Input, Label, PageHeader, Select } from '../components/ui'
import { displayToIsoDate, eventDayLabel, isoToDisplayDate } from '../utils/dates'
import { canRunEvent } from '../utils/roles'

const todayIso = () => new Date().toLocaleDateString('sv-SE')

type Panel = { type: 'generate' } | { type: 'run'; run: DriveRun | null } | { type: 'stop'; run: DriveRun; stop: DriveStop | null }

// Kjørelister: who drives what and where, on which day. Made from the pickups and deliveries agreed with the
// givers (Varebeholdning), and by hand for other errands. Those on a list see it on «Min plan» once it is sent.
export default function Kjorelister() {
  const { selectedEvent } = useEvents()
  const eventId = selectedEvent?.id
  const [runs, setRuns] = useState<DriveRun[] | null>(null)
  const [date, setDate] = useState(() => isoToDisplayDate(todayIso()))
  const [waiting, setWaiting] = useState<number | null>(null)
  const [shownDay, setShownDay] = useState('')
  const [panel, setPanel] = useState<Panel | null>(null)
  const [printing, setPrinting] = useState<DriveRun[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const iso = displayToIsoDate(date)

  const load = useCallback(() => {
    if (eventId === undefined) return Promise.resolve()
    return api
      .driveRuns(eventId)
      .then(setRuns)
      .catch((err) => setError(message(err, 'Kunne ikke laste kjørelistene.')))
  }, [eventId])

  useEffect(() => {
    setRuns(null)
    setShownDay('')
    void load()
  }, [load])

  const countWaiting = useCallback(() => {
    setWaiting(null)
    if (eventId === undefined || !iso) return
    api
      .driveWaiting(eventId, iso)
      .then((r) => setWaiting(r.waiting))
      .catch(() => setWaiting(null))
  }, [eventId, iso])
  useEffect(countWaiting, [countWaiting])

  useEffect(() => {
    if (!printing) return
    window.print()
    setPrinting(null)
  }, [printing])

  // Every change is followed by a fresh read: «needs sending» and the flags on the stops come from the server.
  const act = async (work: () => Promise<unknown>, fallback: string) => {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await work()
    } catch (err) {
      setError(message(err, fallback))
    }
    await load()
    setBusy(false)
  }

  const generate = () =>
    act(async () => {
      if (eventId === undefined || !iso) return
      const { added } = await api.generateDriveRuns(eventId, iso)
      setNotice(`La ${added} ${added === 1 ? 'avtale' : 'avtaler'} på kjørelister. Sett opp sjåfør og send.`)
      setShownDay(iso)
      setPanel(null)
      countWaiting()
    }, 'Kunne ikke lage kjørelistene.')

  if (!selectedEvent) return <p className="text-ink-600">Velg et arrangement først.</p>
  if (!canRunEvent(selectedEvent.viewer_role)) return <p className="text-ink-600">Bare eier, admin og koordinator lager kjørelister.</p>

  const days = [...new Set((runs ?? []).map((r) => r.date))].sort()
  const shown = (runs ?? []).filter((r) => !shownDay || r.date === shownDay)
  const closed = () => {
    setPanel(null)
    void load()
  }

  return (
    <div>
      <PageHeader
        title="Kjørelister"
        subtitle="Henting og levering: hvem kjører, med hvilken bil, og hvor de skal"
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setError('')
                countWaiting()
                setPanel({ type: 'generate' })
              }}
            >
              Lag fra avtaler
            </Button>
            <Button onClick={() => setPanel({ type: 'run', run: null })}>+ Ny kjøreliste</Button>
          </div>
        }
      />
      <ErrorText>{error}</ErrorText>
      {notice && <p className="mb-2 text-sm text-green-800">{notice}</p>}

      {runs === null ? (
        <p className="text-ink-600">Laster …</p>
      ) : runs.length === 0 ? (
        <Card>
          <p className="text-sm text-ink-600">Ingen kjørelister er laget for dette arrangementet ennå.</p>
        </Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-64">
              <Select aria-label="Vis dag" value={shownDay} onChange={(e) => setShownDay(e.target.value)}>
                <option value="">Alle dager</option>
                {days.map((d) => (
                  <option key={d} value={d}>
                    {eventDayLabel(d)}
                  </option>
                ))}
              </Select>
            </div>
            <Button variant="secondary" onClick={() => setPrinting(shown)} disabled={shown.length === 0}>
              Skriv ut det som vises
            </Button>
          </div>
          <div className="flex flex-col gap-4">
            {shown.map((run) => (
              <RunCard
                key={run.id}
                run={run}
                busy={busy}
                onEdit={() => setPanel({ type: 'run', run })}
                onPrint={() => setPrinting([run])}
                onAddStop={() => setPanel({ type: 'stop', run, stop: null })}
                onEditStop={(stop) => setPanel({ type: 'stop', run, stop })}
                onDeleteStop={(stop) => {
                  if (confirm(`Fjerne «${stop.place}» fra kjørelisten?`)) void act(() => api.deleteDriveStop(stop.id), 'Kunne ikke fjerne stoppet.')
                }}
                onTick={(stop, done) => void act(() => api.updateDriveStop(stop.id, { done }), 'Kunne ikke krysse av.')}
                onDelete={() => {
                  const warning = run.sent_at ? ' De som står på den får beskjed om at den er avlyst.' : ''
                  if (confirm(`Slette «${run.title}»?${warning}`)) void act(() => api.deleteDriveRun(run.id), 'Kunne ikke slette.')
                }}
                onSend={() => {
                  if (!confirm('Sende e-post og varsel til dem som står på kjørelisten?')) return
                  void act(async () => {
                    const { told } = await api.sendDriveRun(run.id)
                    setNotice(told === 0 ? 'Ingen å varsle.' : `Varslet ${told} ${told === 1 ? 'person' : 'personer'}.`)
                  }, 'Kunne ikke sende.')
                }}
              />
            ))}
          </div>
        </>
      )}

      {panel?.type === 'generate' && (
        <Drawer title="Lag fra avtaler med givere" onClose={() => setPanel(null)}>
          <p className="mb-3 text-sm text-ink-600">
            Hentinger og leveringer med dato under Varebeholdning settes på kjørelister: én per kjøretøy, og én for det som
            leveres til oss. Det som allerede står på en liste, legges ikke til igjen.
          </p>
          <div className="mb-3 w-40">
            <Label>Dato</Label>
            <Input aria-label="Dato for avtaler" value={date} onChange={(e) => setDate(e.target.value)} placeholder="DD.MM.ÅÅÅÅ" />
          </div>
          <p className="mb-3 text-sm text-ink-600">
            {!iso
              ? 'Skriv datoen som DD.MM.ÅÅÅÅ.'
              : waiting === null
                ? ''
                : waiting === 0
                  ? 'Ingen nye avtaler denne dagen.'
                  : `${waiting} ${waiting === 1 ? 'avtale' : 'avtaler'} er ikke på en liste.`}
          </p>
          <ErrorText>{error}</ErrorText>
          <Button onClick={() => void generate()} disabled={busy || !iso || !waiting}>
            Lag kjørelister
          </Button>
        </Drawer>
      )}
      {panel?.type === 'run' && (
        <Drawer title={panel.run ? 'Endre kjøreliste' : 'Ny kjøreliste'} onClose={() => setPanel(null)}>
          <RunForm eventId={selectedEvent.id} run={panel.run} defaultDate={shownDay || iso || todayIso()} onSaved={closed} onCancel={() => setPanel(null)} />
        </Drawer>
      )}
      {panel?.type === 'stop' && (
        <Drawer title={panel.stop ? 'Endre stopp' : `Nytt stopp · ${panel.run.title}`} onClose={() => setPanel(null)}>
          <StopForm runId={panel.run.id} stop={panel.stop} onSaved={closed} onCancel={() => setPanel(null)} />
        </Drawer>
      )}
      {printing && <RunPrint runs={printing} />}
    </div>
  )
}
