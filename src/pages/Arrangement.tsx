import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useEvents } from '../context/EventContext'
import { api, ApiError } from '../api/client'
import type { Event } from '../types'
import IncidentAlerts from '../components/IncidentAlerts'
import AISettings from '../components/AISettings'
import VolunteerInfoCard from '../components/VolunteerInfoCard'
import CheckinTimesCard from '../components/CheckinTimesCard'
import AppCard from '../components/AppCard'
import { Badge, Button, Card, ErrorText, Input, Label, PageHeader, Segmented, Switch } from '../components/ui'
import { hasAdminAccess, isOwner } from '../utils/roles'

const eventYearLabel = (event: Event) => {
  if (event.date) {
    const parsed = new Date(event.date)
    if (!Number.isNaN(parsed.getTime())) return `${parsed.getFullYear()}`
  }
  return event.title
}

const pad = (value: number) => `${value}`.padStart(2, '0')

// <input type="datetime-local"> wants local time with no timezone suffix,
// e.g. "2026-11-01T09:00" -- Date#toISOString() is always UTC, so this
// converts using local getters instead of slicing the ISO string.
const toDatetimeLocal = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const fromDatetimeLocal = (value: string): string | null => (value ? new Date(value).toISOString() : null)

// One part is shown at a time, kept in the address (?del=) so that links can lead straight to it.
const PARTS = [
  { value: 'generelt', label: 'Generelt' },
  { value: 'pamelding', label: 'Påmelding' },
  { value: 'innsjekk', label: 'Innsjekk' },
  { value: 'varsler', label: 'Varsler og AI' },
  { value: 'arrangementer', label: 'Arrangementer' },
] as const
type Part = (typeof PARTS)[number]['value']

export default function Arrangement() {
  const { events, selectedEvent, loading, refresh, selectEvent } = useEvents()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [date, setDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [lifecycleBusyId, setLifecycleBusyId] = useState<number | null>(null)
  const [lifecycleError, setLifecycleError] = useState('')
  const [signupOpensAt, setSignupOpensAt] = useState('')
  const [signupClosesAt, setSignupClosesAt] = useState('')
  const [savingSignupWindow, setSavingSignupWindow] = useState(false)
  const [signupWindowError, setSignupWindowError] = useState('')
  const [signupWindowStatus, setSignupWindowStatus] = useState('')
  const [settingError, setSettingError] = useState('')
  const [params, setParams] = useSearchParams()
  const part: Part = PARTS.find((p) => p.value === params.get('del'))?.value ?? 'generelt'

  // A field is filled again only when its own stored value changes, so flipping a switch leaves what is typed alone.
  const savedTitle = selectedEvent?.title ?? ''
  const savedDescription = selectedEvent?.description ?? ''
  const savedDate = selectedEvent?.date?.slice(0, 10) ?? ''
  const savedOpensAt = toDatetimeLocal(selectedEvent?.signup_opens_at ?? null)
  const savedClosesAt = toDatetimeLocal(selectedEvent?.signup_closes_at ?? null)
  const eventId = selectedEvent?.id

  useEffect(() => setTitle(savedTitle), [eventId, savedTitle])
  useEffect(() => setDescription(savedDescription), [eventId, savedDescription])
  useEffect(() => setDate(savedDate), [eventId, savedDate])
  useEffect(() => setSignupOpensAt(savedOpensAt), [eventId, savedOpensAt])
  useEffect(() => setSignupClosesAt(savedClosesAt), [eventId, savedClosesAt])

  const handleCreated = (id: number) => {
    refresh()
    selectEvent(id)
  }

  if (!loading && !selectedEvent) {
    return (
      <div>
        <PageHeader title="Arrangement" subtitle="Opprett det første arrangementet" />
        <NewEventCard onCreated={handleCreated} />
      </div>
    )
  }

  if (!selectedEvent) return null

  if (!hasAdminAccess(selectedEvent.viewer_role)) {
    return (
      <Card>
        <p className="text-ink-600">Bare admin kan administrere arrangementet.</p>
      </Card>
    )
  }

  const viewerIsOwner = isOwner(selectedEvent.viewer_role)

  const handleSave = async () => {
    setSaving(true)
    setError('')
    setStatus('')
    try {
      await api.updateEvent(selectedEvent.id, {
        title,
        description,
        date: date ? new Date(date).toISOString() : null,
      })
      setStatus('Lagret.')
      refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke lagre.')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveSignupWindow = async () => {
    setSavingSignupWindow(true)
    setSignupWindowError('')
    setSignupWindowStatus('')
    try {
      await api.updateEvent(selectedEvent.id, {
        signup_opens_at: fromDatetimeLocal(signupOpensAt),
        signup_closes_at: fromDatetimeLocal(signupClosesAt),
      })
      setSignupWindowStatus('Lagret.')
      refresh()
    } catch (err) {
      setSignupWindowError(err instanceof ApiError ? err.message : 'Kunne ikke lagre.')
    } finally {
      setSavingSignupWindow(false)
    }
  }

  // The switches and two-way choices: saved at once.
  const changeSetting = async (data: Partial<Event>) => {
    setSettingError('')
    try {
      await api.updateEvent(selectedEvent.id, data)
      refresh()
    } catch (err) {
      setSettingError(err instanceof ApiError ? err.message : 'Kunne ikke endre innstillingen.')
    }
  }

  const handleActivate = async (event: Event) => {
    setLifecycleBusyId(event.id)
    setLifecycleError('')
    try {
      await api.activateEvent(event.id)
      await refresh()
    } catch (err) {
      setLifecycleError(err instanceof ApiError ? err.message : 'Kunne ikke aktivere arrangementet.')
    } finally {
      setLifecycleBusyId(null)
    }
  }

  const handleDeactivate = async (event: Event) => {
    setLifecycleBusyId(event.id)
    setLifecycleError('')
    try {
      await api.deactivateEvent(event.id)
      await refresh()
    } catch (err) {
      setLifecycleError(err instanceof ApiError ? err.message : 'Kunne ikke deaktivere arrangementet.')
    } finally {
      setLifecycleBusyId(null)
    }
  }

  const handleDelete = async (event: Event) => {
    if (!confirm(`Er du sikker på at du vil slette «${event.title}»? Dette fjerner permanent alle vakter, oppgaver og innsjekk-historikk for arrangementet. Dette kan ikke angres.`)) {
      return
    }
    setLifecycleBusyId(event.id)
    setLifecycleError('')
    try {
      await api.deleteEvent(event.id)
      await refresh()
    } catch (err) {
      setLifecycleError(err instanceof ApiError ? err.message : 'Kunne ikke slette arrangementet.')
    } finally {
      setLifecycleBusyId(null)
    }
  }

  const detailsChanged = title !== savedTitle || description !== savedDescription || date !== savedDate
  const windowChanged = signupOpensAt !== savedOpensAt || signupClosesAt !== savedClosesAt
  // Every part stays on the page, only hidden, so that something typed is not lost by looking at another.
  const panel = (p: Part) => (part === p ? 'flex max-w-2xl flex-col gap-6' : 'hidden')
  const heading = 'text-sm font-semibold uppercase tracking-wide text-ink-600'

  return (
    <div>
      <PageHeader title="Arrangement" subtitle={selectedEvent.title} />

      <div className="mb-6 max-w-2xl">
        <Segmented
          wrap
          label="Del av oppsettet"
          value={part}
          onChange={(del) => {
            setSettingError('')
            setParams({ del })
          }}
          options={[...PARTS]}
        />
        <ErrorText>{settingError}</ErrorText>
      </div>

      <div className={panel('generelt')}>
        <Card>
          <h2 className={`mb-3 ${heading}`}>Detaljer</h2>
          <div className="flex flex-col gap-3">
            <div>
              <Label>Tittel</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div>
              <Label>Beskrivelse</Label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none"
              />
            </div>
            <div>
              <Label>Dato</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <ErrorText>{error}</ErrorText>
            {status && !detailsChanged && <p className="text-sm text-green-800">{status}</p>}
            <Button onClick={handleSave} disabled={saving || !detailsChanged} className="self-start">
              {saving ? 'Lagrer …' : 'Lagre'}
            </Button>
          </div>
        </Card>

        <VolunteerInfoCard event={selectedEvent} onSaved={refresh} />
        <AppCard event={selectedEvent} onSaved={refresh} />
      </div>

      <div className={panel('pamelding')}>
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className={heading}>Når man kan melde seg på</h2>
            <Badge tone={selectedEvent.signups_open ? 'success' : 'neutral'}>
              {selectedEvent.signups_open ? 'Åpen' : 'Stengt'}
            </Badge>
          </div>
          <p className="mb-3 text-sm text-ink-600">Gjelder nettsiden. Et tomt felt betyr ingen grense.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Påmelding åpner</Label>
              <Input type="datetime-local" value={signupOpensAt} onChange={(e) => setSignupOpensAt(e.target.value)} />
            </div>
            <div>
              <Label>Påmelding stenger</Label>
              <Input type="datetime-local" value={signupClosesAt} onChange={(e) => setSignupClosesAt(e.target.value)} />
            </div>
          </div>
          <ErrorText>{signupWindowError}</ErrorText>
          {signupWindowStatus && !windowChanged && <p className="mt-2 text-sm text-green-800">{signupWindowStatus}</p>}
          <Button onClick={handleSaveSignupWindow} disabled={savingSignupWindow || !windowChanged} className="mt-3">
            {savingSignupWindow ? 'Lagrer …' : 'Lagre'}
          </Button>
        </Card>

        <Card>
          <h2 className={`mb-3 ${heading}`}>Tall og avmelding</h2>
          <div className="flex flex-col divide-y divide-cream-200">
            <Switch
              label="Vis antall påmeldte per vakt"
              hint={
                selectedEvent.show_vakt_counts
                  ? 'På nettsiden og i appen, med hvor mange som mangler der bemanningen har et minimum.'
                  : 'De frivillige ser ingen tall per vakt.'
              }
              checked={selectedEvent.show_vakt_counts}
              onChange={(show_vakt_counts) => changeSetting({ show_vakt_counts })}
            />
            <Switch
              label="Vis antall per oppgave"
              hint={
                selectedEvent.show_oppgave_counts
                  ? 'De frivillige ser også hvor mange det er på hver oppgave.'
                  : 'De frivillige ser ingen tall per oppgave.'
              }
              checked={selectedEvent.show_oppgave_counts}
              onChange={(show_oppgave_counts) => changeSetting({ show_oppgave_counts })}
            />
            <div className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div>
                <p className="text-sm font-semibold text-ink-900">Hva tallene teller</p>
                <p className="mt-0.5 text-sm text-ink-600">
                  {selectedEvent.vakt_counts_mode === 'approved'
                    ? 'De som venter på svar er ikke med.'
                    : 'Også de som venter på godkjenning.'}
                </p>
              </div>
              <Segmented
                label="Hva tallene teller"
                value={selectedEvent.vakt_counts_mode}
                onChange={(vakt_counts_mode) => changeSetting({ vakt_counts_mode })}
                options={[
                  { value: 'requests', label: 'Alle påmeldte' },
                  { value: 'approved', label: 'Bare godkjente' },
                ]}
              />
            </div>
            <Switch
              label="Avmelding må godkjennes"
              hint={
                selectedEvent.cancel_needs_approval
                  ? 'Påmeldingen er bindende: den frivillige sender en melding, og dere svarer under Påmeldinger.'
                  : 'Den frivillige melder seg av selv.'
              }
              checked={selectedEvent.cancel_needs_approval}
              onChange={(cancel_needs_approval) => changeSetting({ cancel_needs_approval })}
            />
          </div>
        </Card>
      </div>

      <div className={panel('innsjekk')}>
        <CheckinTimesCard event={selectedEvent} onSaved={refresh} />

        <Card>
          <h2 className={`mb-3 ${heading}`}>Slik sjekker de inn</h2>
          <div className="flex flex-col divide-y divide-cream-200">
            <Switch
              label="Koden ved inngangen skifter"
              hint={
                selectedEvent.checkin_code_rotates
                  ? 'Hvert halve minutt: vis den på en skjerm (under Innsjekk). Et bilde av den slutter å virke etter et par minutter.'
                  : 'Fast kode som kan skrives ut. Et bilde av den virker til noen lager en ny kode (under Innsjekk), så bytt den ofte.'
              }
              checked={selectedEvent.checkin_code_rotates}
              onChange={(checkin_code_rotates) => changeSetting({ checkin_code_rotates })}
            />
            <Switch
              label="Innsjekk på stasjonen"
              hint={
                selectedEvent.station_checkin
                  ? 'De frivillige melder selv ifra når de er «på plass», og en leder kan merke dem. Vises under Live.'
                  : 'Den som har sjekket inn og er plassert, regnes som på plass.'
              }
              checked={selectedEvent.station_checkin}
              onChange={(station_checkin) => changeSetting({ station_checkin })}
            />
          </div>
        </Card>
      </div>

      <div className={panel('varsler')}>
        <IncidentAlerts eventId={selectedEvent.id} />

        <Card>
          <h2 className={`mb-3 ${heading}`}>Vurderinger</h2>
          <Switch
            label="Oppgaveledere ser hverandres vurderinger"
            hint={
              selectedEvent.rating_visibility === 'team'
                ? 'En oppgaveleder ser også de andre ledernes vurderinger av folk på sine oppgaver. Den som vurderes ser aldri noe.'
                : 'En oppgaveleder ser bare sine egne. Admin ser alle. Den som vurderes ser aldri noe.'
            }
            checked={selectedEvent.rating_visibility === 'team'}
            onChange={(team) => changeSetting({ rating_visibility: team ? 'team' : 'own' })}
          />
        </Card>

        <AISettings eventId={selectedEvent.id} />
      </div>

      <div className={panel('arrangementer')}>
        <Card>
          <h2 className={`mb-3 ${heading}`}>Alle arrangementer</h2>
          <ErrorText>{lifecycleError}</ErrorText>
          <div className="flex flex-col divide-y divide-cream-200">
            {events.map((event) => (
              <div key={event.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                <button
                  onClick={() => selectEvent(event.id)}
                  className={`flex flex-1 flex-col items-start text-left ${event.id === selectedEvent.id ? 'text-green-900' : 'text-ink-700'}`}
                >
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    {event.title}
                    {event.id === selectedEvent.id && <Badge tone="neutral">Valgt</Badge>}
                  </span>
                  <span className="text-xs text-ink-400">{eventYearLabel(event)}</span>
                </button>
                {event.is_rehearsal ? (
                  <Badge tone="warning">Øvelse</Badge>
                ) : (
                  <Badge tone={event.is_active ? 'success' : 'neutral'}>{event.is_active ? 'Aktiv' : 'Inaktiv'}</Badge>
                )}
                {viewerIsOwner && (
                  <div className="flex items-center gap-2">
                    {event.is_rehearsal ? null : event.is_active ? (
                      <Button
                        variant="secondary"
                        className="!px-3 !py-1.5 !text-xs"
                        disabled={lifecycleBusyId === event.id}
                        onClick={() => handleDeactivate(event)}
                      >
                        Deaktiver
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        className="!px-3 !py-1.5 !text-xs"
                        disabled={lifecycleBusyId === event.id}
                        onClick={() => handleActivate(event)}
                      >
                        Aktiver
                      </Button>
                    )}
                    <Button
                      variant="danger"
                      className="!px-3 !py-1.5 !text-xs"
                      disabled={lifecycleBusyId === event.id}
                      onClick={() => handleDelete(event)}
                    >
                      Slett
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-ink-400">
            Kun ett arrangement er aktivt om gangen — det er det nettsiden og appen viser til frivillige. Kun eier kan
            aktivere, deaktivere eller slette et arrangement.
          </p>
        </Card>

        <NewEventCard onCreated={handleCreated} />

        <RehearsalCard
          existing={events.find((e) => e.is_rehearsal)}
          onOpen={(id) => {
            selectEvent(id)
          }}
          onStarted={handleCreated}
        />
      </div>
    </div>
  )
}

// «Øvelse»: a practice event on invented people, to try planning, publishing, check-in and the rest before the real days.
function RehearsalCard({
  existing,
  onOpen,
  onStarted,
}: {
  existing: Event | undefined
  onOpen: (id: number) => void
  onStarted: (id: number) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const start = async () => {
    setBusy(true)
    setError('')
    try {
      const made = await api.startRehearsal()
      onStarted(made.id)
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Kunne ikke starte øvelsen.' : 'Kunne ikke starte øvelsen.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Øvelse</h2>
      <p className="mb-3 text-sm text-ink-600">
        Prøv hele opplegget på oppdiktede frivillige før de ekte dagene: planlegge, publisere, sjekke inn, «Hent hjelp» og
        arbeidspakker. Ingenting sendes til noen, og nettsiden og appen viser aldri øvelsen. Den lages rundt tiden nå, så
        en vakt er nettopp over, en pågår og resten kommer. Dere kan starte på nytt så ofte dere vil.
      </p>
      {existing ? (
        <Button variant="secondary" onClick={() => onOpen(existing.id)}>
          Gå til øvelsen
        </Button>
      ) : (
        <Button onClick={start} disabled={busy}>
          {busy ? 'Lager øvelsen …' : 'Start en øvelse'}
        </Button>
      )}
      <ErrorText>{error}</ErrorText>
    </Card>
  )
}

function NewEventCard({ onCreated }: { onCreated: (id: number) => void }) {
  const [title, setTitle] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')

  const handleCreate = async () => {
    if (!title.trim()) return
    setCreating(true)
    setError('')
    try {
      const event = await api.createEvent({ title: title.trim() })
      setTitle('')
      onCreated(event.id)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke opprette arrangement.')
    } finally {
      setCreating(false)
    }
  }

  return (
    <Card>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-600">Nytt arrangement</h2>
      <div className="flex items-end gap-3">
        <div className="flex-1">
          <Label>Tittel på nytt arrangement</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Hennings Alternativ Jul 2027" />
        </div>
        <Button onClick={handleCreate} disabled={creating || !title.trim()}>
          {creating ? 'Oppretter …' : 'Opprett'}
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
      <p className="mt-2 text-xs text-ink-400">
        Nye arrangementer opprettes som inaktive — aktiver det når det er klart til å vises for frivillige.
      </p>
    </Card>
  )
}
