import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useEvents } from '../context/EventContext'
import { api, ApiError } from '../api/client'
import type { FeedbackItem, ProfileDay, ProfileEvent, Standing, VolunteerProfile } from '../types'
import StandingPanel from '../components/StandingPanel'
import Avatar from '../components/Avatar'
import FeedbackEntry from '../components/FeedbackEntry'
import { Badge, Button, Card, ErrorText, PageHeader } from '../components/ui'
import { eventDayLabel, isoToDisplayDate } from '../utils/dates'
import { displayName } from '../utils/names'
import { canRunEvent, hasAdminAccess } from '../utils/roles'
import { ranked, SignupHistory } from '../components/signups/shared'

const STATUS = {
  attended: { label: 'Møtte', tone: 'success' },
  walk_in: { label: 'Kom uten påmelding', tone: 'neutral' },
  no_show: { label: 'Møtte ikke', tone: 'critical' },
  excused: { label: 'Unntatt', tone: 'warning' },
  upcoming: { label: 'Kommer', tone: 'neutral' },
} as const

const RATING = { bra: 'Bra', bekymring: 'Bekymring' } as const

const heading = 'mb-3 text-sm font-semibold uppercase tracking-wide text-ink-600'

// Everything about one volunteer in one place. The server decides how much of
// it the viewer gets; this page shows what it was given.
export default function Frivillig() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const { selectedEvent } = useEvents()
  const role = selectedEvent?.viewer_role
  const runsIt = canRunEvent(role)
  const [profile, setProfile] = useState<VolunteerProfile | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    setProfile(null)
    setError('')
    api
      .userProfile(id)
      .then((data) => !cancelled && setProfile(data))
      .catch((err) => {
        if (cancelled) return
        setError(
          err instanceof ApiError && err.status === 404
            ? 'Fant ikke personen, eller du har ikke tilgang til profilen.'
            : 'Kunne ikke laste profilen.',
        )
      })
    return () => {
      cancelled = true
    }
  }, [id])

  const back = (
    <button
      type="button"
      className="mb-4 text-sm font-medium text-green-800 underline"
      // Back to the list they came from, or to the volunteers if opened directly.
      onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/frivillige'))}
    >
      ← Tilbake
    </button>
  )

  if (error || !profile) {
    return (
      <div>
        {back}
        {error ? <ErrorText>{error}</ErrorText> : <p className="text-ink-600">Laster …</p>}
      </div>
    )
  }

  const person = profile.user
  const name = displayName(person)

  // Anyone may upload a picture, so an admin can take one away that shouldn't be there.
  const removePhoto = async () => {
    if (!confirm(`Fjerne bildet til ${name}?`)) return
    try {
      await api.removePhoto(person.id)
      setProfile({ ...profile, user: { ...person, photo: null } })
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : 'Kunne ikke fjerne bildet.')
    }
  }

  return (
    <div>
      {back}
      <div className="flex items-start gap-4">
        <Avatar name={name} photo={person.photo} size="h-16 w-16" onlyPhoto />
        <div className="min-w-0 flex-1">
          <PageHeader
            title={name}
            subtitle={name === person.email ? undefined : person.email}
            action={
              person.photo && hasAdminAccess(role) ? (
                <Button variant="secondary" onClick={removePhoto}>
                  Fjern bildet
                </Button>
              ) : undefined
            }
          />
        </div>
      </div>

      {/* On a phone: contact, history, then standing and notes. On a wide
          screen the history takes the left and the rest sits beside it. */}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem] xl:grid-rows-[auto_1fr]">
        <Card className="min-w-0 !p-4 xl:col-start-2 xl:row-start-1">
          <h2 className={heading}>Kontakt</h2>
          <dl className="flex flex-col gap-2 text-sm text-ink-900">
            {person.email && (
              <Field label="E-post">
                <a className="break-all text-green-800 underline" href={`mailto:${person.email}`}>
                  {person.email}
                </a>
              </Field>
            )}
            {person.phone && (
              <Field label="Telefon">
                <a className="text-green-800 underline" href={`tel:${person.phone}`}>
                  {person.phone}
                </a>
              </Field>
            )}
            {person.address && <Field label="Adresse">{person.address}</Field>}
            {person.birthdate && <Field label="Født">{isoToDisplayDate(person.birthdate)}</Field>}
            {person.experience_notes && <Field label="Erfaring">{person.experience_notes}</Field>}
            {profile.wishes.length > 0 && <Field label="Ønsker">{profile.wishes.join(', ')}</Field>}
            {person.about && <Field label="Om seg selv">{person.about}</Field>}
            {(profile.hotel?.length ?? 0) > 0 && (
              <Field label="Hotell">
                {profile.hotel.map((room) => (
                  <span key={room.id} className="block">
                    {room.hotel || 'Hotell ikke valgt'} · {isoToDisplayDate(room.check_in)} – {isoToDisplayDate(room.check_out)}
                    {room.rooms > 1 && ` · ${room.rooms} rom`}
                    {!room.confirmed && ' · ikke bekreftet'}
                  </span>
                ))}
              </Field>
            )}
          </dl>
        </Card>

        <div className="flex min-w-0 flex-col gap-4 xl:col-start-1 xl:row-span-2 xl:row-start-1">
          {profile.events.length === 0 ? (
            <Card>
              <p className="text-ink-600">Ingen påmeldinger eller oppmøte ennå.</p>
            </Card>
          ) : (
            profile.events.map((event) => <EventHistory key={event.id} event={event} />)
          )}
          {runsIt && <Feedback userId={person.id} />}
          {(profile.signup_history?.length ?? 0) > 0 && (
            <Card>
              <h2 className={heading}>Påmeldingshistorikk</h2>
              <SignupHistory entries={profile.signup_history} />
            </Card>
          )}
        </div>

        {runsIt && (
          <div className="flex min-w-0 flex-col gap-4 xl:col-start-2 xl:row-start-2">
            <Internal userId={person.id} />
            {hasAdminAccess(role) && <Erase userId={person.id} name={displayName(person)} onErased={() => navigate('/frivillige')} />}
          </div>
        )}
      </div>
    </div>
  )
}

// What they have written about their placements, for those who run the arrangement. The server gives it to no
// one else.
function Feedback({ userId }: { userId: number }) {
  const { selectedEvent } = useEvents()
  const [items, setItems] = useState<FeedbackItem[] | null>(null)

  const load = useCallback(() => {
    api
      .userFeedback(userId)
      .then((reply) => setItems(reply.items))
      .catch(() => setItems(null))
  }, [userId])

  useEffect(() => {
    setItems(null)
    load()
  }, [load])

  if (items === null) return null

  const waiting = items.filter((item) => item.status === 'new')
  const done = items.filter((item) => item.status !== 'new')
  const entry = (item: FeedbackItem) => (
    <FeedbackEntry
      key={item.id}
      item={item}
      onChange={load}
      // Påmeldinger shows the chosen arrangement only, and this list can go back years.
      signup={
        item.event.id === selectedEvent?.id && canRunEvent(selectedEvent.viewer_role)
          ? `/paameldinger?person=${userId}`
          : undefined
      }
      heading={
        <span className="text-ink-600">{[item.event.title, item.shift.title, item.oppgave].filter(Boolean).join(' · ')}</span>
      }
    />
  )

  return (
    <Card className="!p-4">
      <h2 className={heading}>Tilbakemeldinger</h2>
      {waiting.length > 0 ? (
        <div className="flex flex-col divide-y divide-cream-200">{waiting.map(entry)}</div>
      ) : (
        <p className="text-sm text-ink-600">
          {done.length === 0 ? 'Ingen tilbakemeldinger fra denne personen.' : 'Ingen nye.'}
        </p>
      )}
      {done.length > 0 && (
        <details className="mt-3 border-t border-cream-200 pt-3">
          <summary className="cursor-pointer text-sm font-semibold text-ink-900">Ferdige ({done.length})</summary>
          <div className="mt-3 flex flex-col divide-y divide-cream-200">{done.map(entry)}</div>
        </details>
      )}
    </Card>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-ink-400">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function EventHistory({ event }: { event: ProfileEvent }) {
  // A day with no vakt on it is someone who turned up without signing up.
  type Row = { day: ProfileDay; vakt: ProfileDay['vakter'][number] | null }
  const rows = event.days.flatMap<Row>((day) =>
    day.vakter.length ? day.vakter.map((vakt) => ({ day, vakt })) : [{ day, vakt: null }],
  )
  // Attendance is only sent to those allowed to see it.
  const showStatus = event.days.some((d) => d.status !== null || d.vakter.some((v) => v.status !== null))

  return (
    <Card className="!p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold text-green-900">{event.title}</h2>
        {event.is_active && <Badge tone="success">I år</Badge>}
        {event.x1 && <Badge tone="warning">Ønsker X1</Badge>}
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-ink-600">Ingen vakter.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-left text-sm text-ink-900">
            <thead>
              <tr className="text-xs text-ink-400">
                {['Dag', 'Vakt', 'Påmeldt', 'Tildelt', ...(showStatus ? ['Oppmøte'] : [])].map((title) => (
                  <th key={title} scope="col" className="py-1 pr-3 font-semibold">
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ day, vakt }) => {
                const status = vakt ? vakt.status : day.status
                const note = vakt ? vakt.excuse_note : day.excuse_note
                return (
                <tr key={`${day.date}-${vakt?.shift ?? 'walk-in'}`} className="border-t border-cream-200 align-top">
                  <td className="whitespace-nowrap py-2 pr-3">{eventDayLabel(day.date)}</td>
                  <td className="py-2 pr-3">{vakt?.title ?? '–'}</td>
                  <td className="py-2 pr-3">{(vakt && ranked(vakt.oppgaver)) || '–'}</td>
                  <td className="py-2 pr-3">{vakt?.assigned ?? '–'}</td>
                  {showStatus && (
                    <td className="py-2">
                      {status && <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge>}
                      {note && <p className="mt-1 text-xs italic text-ink-600">«{note}»</p>}
                    </td>
                  )}
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {event.ratings.length > 0 && (
        <div className="mt-4">
          <h3 className={heading}>Vurderinger</h3>
          <ul className="flex flex-col gap-1.5 text-sm text-ink-900">
            {event.ratings.map((r) => (
              <li key={r.id}>
                <Badge tone={r.level === 'bekymring' ? 'critical' : 'neutral'}>{RATING[r.level]}</Badge>{' '}
                {[r.shift_title, r.skill_name, r.rated_by && `av ${r.rated_by}`].filter(Boolean).join(' · ')}
                {r.note && <span className="italic"> «{r.note}»</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {event.commendations.length > 0 && (
        <div className="mt-4">
          <h3 className={heading}>Fremhevinger</h3>
          <ul className="flex flex-col gap-1.5 text-sm text-ink-900">
            {event.commendations.map((c) => (
              <li key={c.id}>
                <span className="font-medium text-green-800">★</span>{' '}
                {[c.shift_title, c.skill_name, c.flagged_by && `av ${c.flagged_by}`].filter(Boolean).join(' · ')}
                {c.note && <span className="italic"> «{c.note}»</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}

// A volunteer asking to be deleted (the app's «Slett konto» does the same by itself).
// Name, contact details, notes, ratings and sign-ins go; who turned up and where they were
// placed stays, without a name, so the numbers hold.
// Two ways of removing somebody, for eier and admin: the one a volunteer asks for, which keeps the numbers, and the
// one for a registration that should never have been there.
function Erase({ userId, name, onErased }: { userId: number; name: string; onErased: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const erase = async () => {
    if (
      !confirm(
        `Slette personopplysningene til ${name}? Navn, kontaktopplysninger, notater og vurderinger fjernes for godt. ` +
          'Oppmøte og plasseringer blir stående uten navn. Dette kan ikke angres.',
      )
    ) {
      return
    }
    setBusy(true)
    setError('')
    try {
      await api.eraseUser(userId)
      onErased()
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Kunne ikke slette.' : 'Kunne ikke slette.')
      setBusy(false)
    }
  }

  const remove = async () => {
    if (
      !confirm(
        `Er du sikker på at du vil slette ${name}? Dette fjerner brukeren og all påmeldings- og innsjekk-historikk ` +
          'permanent, også i tallene. Skal en frivillig bare slettes etter ønske (GDPR), bruk «Slett ' +
          'personopplysningene» i stedet. Dette kan ikke angres.',
      )
    ) {
      return
    }
    setBusy(true)
    setError('')
    try {
      await api.deleteUser(userId)
      onErased()
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Kunne ikke slette brukeren.' : 'Kunne ikke slette brukeren.')
      setBusy(false)
    }
  }

  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold text-green-900">Slett personopplysninger</h2>
      <p className="mb-3 text-sm text-ink-600">
        Når en frivillig ber om å bli slettet (GDPR). Oppmøte og plasseringer beholdes uten navn, så tallene holder.
      </p>
      <ErrorText>{error}</ErrorText>
      <Button variant="danger" disabled={busy} onClick={erase}>
        {busy ? 'Sletter …' : 'Slett personopplysningene'}
      </Button>
      <details className="mt-4 border-t border-cream-200 pt-3 text-sm text-ink-600">
        <summary className="cursor-pointer font-semibold text-ink-900">Slett brukeren helt</summary>
        <p className="my-2">
          Fjerner også påmeldinger og oppmøte, så tallene endres. Bare for feilregistreringer og testbrukere.
        </p>
        <Button variant="danger" disabled={busy} onClick={remove} className="!px-3 !py-1.5 !text-xs">
          Slett brukeren og all historikk
        </Button>
      </details>
    </Card>
  )
}

// Standing and notes: for admins only, never shown to the volunteer.
function Internal({ userId }: { userId: number }) {
  const [standing, setStanding] = useState<Standing | null>(null)
  const [notes, setNotes] = useState<string | null>(null)
  const [saved, setSaved] = useState('')
  // The box for notes is there once there is a note, or one is being written.
  const [writing, setWriting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // No standing row simply means there is nothing to judge by yet.
  const loadStanding = useCallback(() => {
    api
      .standing(userId)
      .then(setStanding)
      .catch(() => setStanding(null))
  }, [userId])

  useEffect(() => {
    loadStanding()
    setNotes(null)
    setWriting(false)
    setError('')
    api
      .userNotes(userId)
      .then((data) => {
        setNotes(data.admin_notes)
        setSaved(data.admin_notes)
      })
      .catch(() => setError('Kunne ikke laste notater.'))
  }, [userId, loadStanding])

  const save = async () => {
    if (notes === null) return
    setBusy(true)
    setError('')
    try {
      await api.updateUserNotes(userId, notes)
      setSaved(notes)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke lagre notater.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {standing && (
        <Card className="!p-4">
          <h2 className={heading}>Standing</h2>
          <StandingPanel
            key={`${standing.user}-${standing.standing}-${standing.cleared?.at ?? ''}`}
            row={standing}
            onChanged={loadStanding}
          />
        </Card>
      )}
      <Card className="!p-4">
        <h2 className={heading}>Interne notater</h2>
        <ErrorText>{error}</ErrorText>
        {notes === null ? (
          !error && <p className="text-sm text-ink-400">Laster …</p>
        ) : !saved && !writing ? (
          <Button variant="secondary" onClick={() => setWriting(true)}>
            + Skriv et notat
          </Button>
        ) : (
          <>
            <textarea
              aria-label="Interne notater"
              autoFocus={writing}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none"
            />
            <Button className="mt-2" disabled={busy || notes === saved} onClick={save}>
              {busy ? 'Lagrer …' : 'Lagre notater'}
            </Button>
          </>
        )}
        <p className="mt-2 text-xs text-ink-400">Bare eier, admin og koordinator ser notater og standing.</p>
      </Card>
    </>
  )
}
