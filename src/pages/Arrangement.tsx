import { useEffect, useState } from 'react'
import { useEvents } from '../context/EventContext'
import { api, ApiError } from '../api/client'
import type { Event } from '../types'
import IncidentAlerts from '../components/IncidentAlerts'
import AISettings from '../components/AISettings'
import VolunteerInfoCard from '../components/VolunteerInfoCard'
import CheckinTimesCard from '../components/CheckinTimesCard'
import AppCard from '../components/AppCard'
import { Badge, Button, Card, ErrorText, Input, Label, PageHeader, Segmented } from '../components/ui'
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

  useEffect(() => {
    if (!selectedEvent) return
    setTitle(selectedEvent.title)
    setDescription(selectedEvent.description)
    setDate(selectedEvent.date ? selectedEvent.date.slice(0, 10) : '')
    setSignupOpensAt(toDatetimeLocal(selectedEvent.signup_opens_at))
    setSignupClosesAt(toDatetimeLocal(selectedEvent.signup_closes_at))
  }, [selectedEvent])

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

  const toggleCodeRotates = async () => {
    setError('')
    try {
      await api.updateEvent(selectedEvent.id, { checkin_code_rotates: !selectedEvent.checkin_code_rotates })
      refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke endre innstillingen.')
    }
  }

  // What volunteers are shown about signups, and how they leave a vakt.
  const changeSignupSetting = async (data: Partial<Event>) => {
    setSignupWindowError('')
    try {
      await api.updateEvent(selectedEvent.id, data)
      refresh()
    } catch (err) {
      setSignupWindowError(err instanceof ApiError ? err.message : 'Kunne ikke endre innstillingen.')
    }
  }

  const toggleStationCheckin = async () => {
    setError('')
    try {
      await api.updateEvent(selectedEvent.id, { station_checkin: !selectedEvent.station_checkin })
      refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke endre innstillingen.')
    }
  }

  const toggleRatingVisibility = async () => {
    const next = selectedEvent.rating_visibility === 'team' ? 'own' : 'team'
    setError('')
    try {
      await api.updateEvent(selectedEvent.id, { rating_visibility: next })
      refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke endre innstillingen.')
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

  return (
    <div>
      <PageHeader title="Arrangement" subtitle="Rediger detaljer for det valgte arrangementet" />

      <Card className="mb-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-600">Alle arrangementer</h2>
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

      <RehearsalCard
        existing={events.find((e) => e.is_rehearsal)}
        onOpen={(id) => {
          selectEvent(id)
        }}
        onStarted={handleCreated}
      />

      <Card className="mb-8 max-w-lg">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-600">Detaljer</h2>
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
          {status && <p className="text-sm text-green-800">{status}</p>}
          <Button onClick={handleSave} disabled={saving} className="self-start">
            {saving ? 'Lagrer …' : 'Lagre'}
          </Button>
        </div>
      </Card>

      <VolunteerInfoCard event={selectedEvent} onSaved={refresh} />

      <Card className="mb-8 max-w-lg">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-600">Påmelding</h2>
          <Badge tone={selectedEvent.signups_open ? 'success' : 'neutral'}>
            {selectedEvent.signups_open ? 'Åpen' : 'Stengt'}
          </Badge>
        </div>
        <p className="mb-3 text-sm text-ink-600">
          Styrer når frivillige kan melde seg på via nettsiden. La et felt stå tomt for ingen nedre/øvre grense.
        </p>
        <div className="flex flex-col gap-3">
          <div>
            <Label>Påmelding åpner</Label>
            <Input type="datetime-local" value={signupOpensAt} onChange={(e) => setSignupOpensAt(e.target.value)} />
          </div>
          <div>
            <Label>Påmelding stenger</Label>
            <Input type="datetime-local" value={signupClosesAt} onChange={(e) => setSignupClosesAt(e.target.value)} />
          </div>
          <ErrorText>{signupWindowError}</ErrorText>
          {signupWindowStatus && <p className="text-sm text-green-800">{signupWindowStatus}</p>}
          <Button onClick={handleSaveSignupWindow} disabled={savingSignupWindow} className="self-start">
            {savingSignupWindow ? 'Lagrer …' : 'Lagre'}
          </Button>
        </div>
        <div className="mt-4 border-t border-cream-200 pt-3">
          <h3 className="mb-1 text-sm font-semibold text-ink-900">Antall påmeldte per vakt</h3>
          <p className="mb-3 text-sm text-ink-600">
            {selectedEvent.show_vakt_counts
              ? 'Vises: de frivillige ser på nettsiden og i appen hvor mange det er på hver vakt, og hvor mange som mangler der bemanningen har et minimum.'
              : 'Skjult: de frivillige ser ingen tall per vakt.'}
          </p>
          <Button variant="secondary" onClick={() => changeSignupSetting({ show_vakt_counts: !selectedEvent.show_vakt_counts })}>
            {selectedEvent.show_vakt_counts ? 'Skjul antallet' : 'Vis antallet'}
          </Button>
        </div>
        <div className="mt-4 border-t border-cream-200 pt-3">
          <h3 className="mb-1 text-sm font-semibold text-ink-900">Antall per oppgave</h3>
          <p className="mb-3 text-sm text-ink-600">
            {selectedEvent.show_oppgave_counts
              ? 'Vises: de frivillige ser også hvor mange det er på hver oppgave.'
              : 'Skjult: de frivillige ser ingen tall per oppgave.'}
          </p>
          <Button variant="secondary" onClick={() => changeSignupSetting({ show_oppgave_counts: !selectedEvent.show_oppgave_counts })}>
            {selectedEvent.show_oppgave_counts ? 'Skjul antallet per oppgave' : 'Vis antallet per oppgave'}
          </Button>
        </div>
        <div className="mt-4 border-t border-cream-200 pt-3">
          <h3 className="mb-1 text-sm font-semibold text-ink-900">Hva tallene teller</h3>
          <p className="mb-3 text-sm text-ink-600">
            {selectedEvent.vakt_counts_mode === 'approved'
              ? 'Bare godkjente: de som venter på svar er ikke med.'
              : 'Alle påmeldte: også de som venter på godkjenning.'}
          </p>
          <Segmented
            label="Hva tallene teller"
            value={selectedEvent.vakt_counts_mode}
            onChange={(vakt_counts_mode) => changeSignupSetting({ vakt_counts_mode })}
            options={[
              { value: 'requests', label: 'Alle påmeldte' },
              { value: 'approved', label: 'Bare godkjente' },
            ]}
          />
        </div>
        <div className="mt-4 border-t border-cream-200 pt-3">
          <h3 className="mb-1 text-sm font-semibold text-ink-900">Avmelding</h3>
          <p className="mb-3 text-sm text-ink-600">
            {selectedEvent.cancel_needs_approval
              ? 'Påmeldingen er bindende: den frivillige sender en forespørsel med en melding, og dere svarer under Påmeldinger.'
              : 'Den frivillige melder seg av selv.'}
          </p>
          <Button variant="secondary" onClick={() => changeSignupSetting({ cancel_needs_approval: !selectedEvent.cancel_needs_approval })}>
            {selectedEvent.cancel_needs_approval ? 'La frivillige melde seg av selv' : 'Krev forespørsel'}
          </Button>
        </div>
      </Card>

      <CheckinTimesCard event={selectedEvent} onSaved={refresh} />

      <AppCard event={selectedEvent} onSaved={refresh} />

      <Card className="mb-8 max-w-lg">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Innsjekk-kode ved inngangen</h2>
        <p className="mb-3 text-sm text-ink-600">
          {selectedEvent.checkin_code_rotates
            ? 'Skifter hvert halve minutt: vis den på en skjerm ved inngangen (under Innsjekk). Et bilde av koden slutter å virke etter et par minutter.'
            : 'Fast kode: den skifter ikke av seg selv og kan skrives ut og henges opp. Et bilde av den virker helt til noen lager en ny kode (under Innsjekk), så bytt den ofte.'}
        </p>
        <Button variant="secondary" onClick={toggleCodeRotates}>
          {selectedEvent.checkin_code_rotates ? 'Bruk fast kode' : 'Bruk kode som skifter'}
        </Button>
      </Card>

      <Card className="mb-8 max-w-lg">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Innsjekk på stasjonen</h2>
        <p className="mb-3 text-sm text-ink-600">
          {selectedEvent.station_checkin
            ? 'På: de frivillige melder selv ifra når de er «på plass» på stasjonen sin (æresystem), og en leder kan merke dem. Vises under Live.'
            : 'Av: den som har sjekket inn og er plassert, regnes som på plass. Slå på hvis dere vil ha et eget innsjekk på stasjonen.'}
        </p>
        <Button variant="secondary" onClick={toggleStationCheckin}>
          {selectedEvent.station_checkin ? 'Slå av' : 'Slå på'}
        </Button>
      </Card>

      <IncidentAlerts eventId={selectedEvent.id} />

      {hasAdminAccess(selectedEvent.viewer_role) && <AISettings eventId={selectedEvent.id} />}

      <Card className="mb-8 max-w-lg">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Hvem ser vurderinger</h2>
        <p className="mb-3 text-sm text-ink-600">
          {selectedEvent.rating_visibility === 'team'
            ? 'Hele teamet — en oppgaveleder ser også de andre ledernes vurderinger av folk på sine oppgaver.'
            : 'Kun egne — en oppgaveleder ser bare vurderingene de har gitt selv. Admin ser alle. Den som vurderes ser aldri noe.'}
        </p>
        <Button variant="secondary" onClick={toggleRatingVisibility}>
          Bytt til {selectedEvent.rating_visibility === 'team' ? 'kun egne' : 'hele teamet'}
        </Button>
      </Card>

      <div className="mt-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-600">Nytt arrangement</h2>
        <NewEventCard onCreated={handleCreated} />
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
    <Card className="mb-8 max-w-lg">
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
    <Card className="max-w-lg">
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
