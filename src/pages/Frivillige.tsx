import { useEffect, useMemo, useState } from 'react'
import { useEvents } from '../context/EventContext'
import { api, ApiError } from '../api/client'
import type { Shift, Standing, StandingLevel, User } from '../types'
import { Badge, Button, Card, Drawer, ErrorText, Label, PageHeader, Select, SearchInput } from '../components/ui'
import PersonLink from '../components/PersonLink'
import Avatar from '../components/Avatar'
import VolunteerImport from '../components/VolunteerImport'
import StandingPanel from '../components/StandingPanel'
import { STANDING_LABEL, STANDING_TONE } from '../components/standing'
import { canRunEvent, hasAdminAccess, worksTheEvent } from '../utils/roles'

const displayName = (user: User) => {
  const name = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim()
  return name || user.email
}

export default function Frivillige() {
  const { selectedEvent } = useEvents()
  const [users, setUsers] = useState<User[]>([])
  const [shifts, setShifts] = useState<Shift[]>([])
  const [x1UserIds, setX1UserIds] = useState<Set<number>>(new Set())
  // Fremhev flags per volunteer -- admin-only (the API scopes them, and
  // they're internal: never shown to the volunteer themselves).
  const [flagCounts, setFlagCounts] = useState<Map<number, number>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const [vaktFilter, setVaktFilter] = useState('')
  // Internal standing (admin only): a badge and filter here, details and the
  // override in a side panel. It also covers people who haven't signed up
  // this time, listed separately on request.
  const [standings, setStandings] = useState<Standing[]>([])
  const [standingFilter, setStandingFilter] = useState<'' | StandingLevel>('')
  const [showPast, setShowPast] = useState(false)
  const [standingFor, setStandingFor] = useState<number | null>(null)

  const runsIt = canRunEvent(selectedEvent?.viewer_role)

  const loadStandings = () => {
    if (!runsIt) return
    api
      .standings()
      .then(setStandings)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Kunne ikke laste standing.'))
  }

  useEffect(loadStandings, [runsIt])

  const [importOpen, setImportOpen] = useState(false)
  // Bumped after an import so the list is fetched again.
  const [imports, setImports] = useState(0)

  useEffect(() => {
    if (!selectedEvent) return
    setLoading(true)
    setError('')
    Promise.all([
      api.users(selectedEvent.is_rehearsal),
      api.shifts(selectedEvent.id),
      // X1SignupViewSet scopes non-admins to their own signups only, so
      // fetching it for a plain checkin_staff/shift_leader viewer would
      // silently show an incomplete (near-empty) picture -- only ask for
      // it when the viewer can actually see everyone's.
      runsIt ? api.x1Signups({ event: selectedEvent.id }) : Promise.resolve([]),
      runsIt ? api.commendations({ event: selectedEvent.id }) : Promise.resolve([]),
    ])
      .then(([u, s, x1, flags]) => {
        setUsers(u)
        setShifts(s)
        setX1UserIds(new Set(x1.map((signup) => signup.user)))
        const counts = new Map<number, number>()
        flags.forEach((f) => counts.set(f.user, (counts.get(f.user) ?? 0) + 1))
        setFlagCounts(counts)
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Kunne ikke laste frivillige.'))
      .finally(() => setLoading(false))
  }, [selectedEvent, runsIt, imports])

  const signupsByUser = useMemo(() => {
    const map = new Map<number, Shift[]>()
    shifts.forEach((shift) => {
      shift.participants.forEach((p) => {
        const list = map.get(p.id) ?? []
        list.push(shift)
        map.set(p.id, list)
      })
    })
    return map
  }, [shifts])

  const volunteers = useMemo(() => users.filter((u) => signupsByUser.has(u.id)), [users, signupsByUser])

  const standingByUser = new Map(standings.map((r) => [r.user, r]))

  const filtered = volunteers.filter((u) => {
    const term = search.trim().toLowerCase()
    if (term && !u.email.toLowerCase().includes(term) && !displayName(u).toLowerCase().includes(term)) return false
    if (standingFilter && standingByUser.get(u.id)?.standing !== standingFilter) return false
    if (vaktFilter && !(signupsByUser.get(u.id) ?? []).some((s) => String(s.id) === vaktFilter)) return false
    return true
  })

  const signedUp = new Set(volunteers.map((u) => u.id))
  const past = standings.filter((r) => {
    const term = search.trim().toLowerCase()
    if (signedUp.has(r.user)) return false
    if (standingFilter && r.standing !== standingFilter) return false
    return !term || r.user_email.toLowerCase().includes(term) || r.user_name.toLowerCase().includes(term)
  })
  const openStanding = standingFor === null ? undefined : standingByUser.get(standingFor)

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>

  const role = selectedEvent.viewer_role
  const canView = worksTheEvent(role) || role === 'shift_leader'
  const canSeeNotes = runsIt
  // Deleting somebody, unlike the rest of the list, is for eier and admin.
  const canDelete = hasAdminAccess(role)

  const handleDelete = async (user: User) => {
    const name = displayName(user)
    if (
      !confirm(
        `Er du sikker på at du vil slette ${name}? Dette fjerner brukeren og all påmeldings- og innsjekk-historikk permanent, også i tallene. Skal en frivillig bare slettes etter ønske (GDPR), bruk «Slett personopplysninger» på personens side i stedet. Dette kan ikke angres.`
      )
    ) {
      return
    }
    try {
      await api.deleteUser(user.id)
      setUsers((prev) => prev.filter((u) => u.id !== user.id))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke slette brukeren.')
    }
  }

  if (!canView) {
    return (
      <Card>
        <p className="text-ink-600">Du har ikke tilgang til frivillig-listen.</p>
      </Card>
    )
  }

  return (
    <div>
      <PageHeader
        title="Frivillige"
        subtitle={
          !runsIt
            ? `${volunteers.length} i ditt team i ${selectedEvent.title}`
            : `${volunteers.length} som har meldt seg på en vakt i ${selectedEvent.title}`
        }
        action={runsIt ? <Button onClick={() => setImportOpen(true)}>Importer liste</Button> : undefined}
      />

      <ErrorText>{error}</ErrorText>

      <Card className="mb-6">
        <div className={`grid grid-cols-1 gap-3 ${runsIt ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
          <div>
            <Label>Finn frivillig</Label>
            <SearchInput aria-label="Finn frivillig" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Søk …" />
          </div>
          <div>
            <Label>Vakt</Label>
            <Select value={vaktFilter} onChange={(e) => setVaktFilter(e.target.value)}>
              <option value="">Alle vakter</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </Select>
          </div>
          {runsIt && (
            <div>
              <Label>Standing</Label>
              <Select value={standingFilter} onChange={(e) => setStandingFilter(e.target.value as '' | StandingLevel)}>
                <option value="">Alle</option>
                {(Object.keys(STANDING_LABEL) as StandingLevel[]).map((k) => (
                  <option key={k} value={k}>
                    {STANDING_LABEL[k]}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
        {runsIt && (
          <label className="mt-3 flex items-center gap-2 text-sm text-ink-900">
            <input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} />
            Vis også tidligere frivillige som ikke er meldt på nå
          </label>
        )}
      </Card>

      {loading ? (
        <p className="text-ink-600">Laster …</p>
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map((u) => (
            <VolunteerCard
              key={u.id}
              user={u}
              shifts={signupsByUser.get(u.id) ?? []}
              wantsX1={x1UserIds.has(u.id)}
              flagCount={flagCounts.get(u.id) ?? 0}
              standing={standingByUser.get(u.id)}
              onStanding={() => setStandingFor(u.id)}
              canSeeNotes={canSeeNotes}
              canDelete={canDelete}
              onDelete={handleDelete}
            />
          ))}
          {filtered.length === 0 && <p className="text-ink-600">Ingen frivillige matcher filteret.</p>}
        </div>
      )}

      {runsIt && showPast && !loading && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">
            Tidligere frivillige ({past.length})
          </h2>
          <div className="flex flex-col gap-2">
            {past.map((r) => (
              <Card key={r.user} className="!p-4">
                <div className="flex items-center justify-between gap-4">
                  <p className="text-sm text-ink-900">
                    <PersonLink id={r.user} name={r.user_name || r.user_email} className="font-medium" />
                    {r.user_name && <span className="ml-2 text-xs text-ink-400">{r.user_email}</span>}
                  </p>
                  <button onClick={() => setStandingFor(r.user)} aria-label={`Standing for ${r.user_name || r.user_email}`}>
                    <Badge tone={STANDING_TONE[r.standing]}>{STANDING_LABEL[r.standing]} ›</Badge>
                  </button>
                </div>
              </Card>
            ))}
            {past.length === 0 && <p className="text-ink-600">Ingen å vise.</p>}
          </div>
        </section>
      )}

      {importOpen && (
        <Drawer title="Importer frivillige" onClose={() => setImportOpen(false)}>
          <VolunteerImport eventId={selectedEvent.id} onImported={() => setImports((n) => n + 1)} />
        </Drawer>
      )}

      {openStanding && (
        <Drawer title={openStanding.user_name || openStanding.user_email} onClose={() => setStandingFor(null)}>
          <StandingPanel
            key={`${openStanding.user}-${openStanding.override ?? ''}-${openStanding.override_note}`}
            row={openStanding}
            onChanged={loadStandings}
          />
        </Drawer>
      )}
    </div>
  )
}

function VolunteerCard({
  user,
  shifts,
  wantsX1,
  flagCount,
  standing,
  onStanding,
  canSeeNotes,
  canDelete,
  onDelete,
}: {
  user: User
  shifts: Shift[]
  wantsX1: boolean
  flagCount: number
  standing: Standing | undefined
  onStanding: () => void
  canSeeNotes: boolean
  canDelete: boolean
  onDelete: (user: User) => void
}) {
  const [notesOpen, setNotesOpen] = useState(false)
  const [notes, setNotes] = useState('')
  const [notesLoaded, setNotesLoaded] = useState(false)
  const [notesLoading, setNotesLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const openNotes = () => {
    setNotesOpen(true)
    if (notesLoaded) return
    setNotesLoading(true)
    api
      .userNotes(user.id)
      .then((data) => {
        setNotes(data.admin_notes)
        setNotesLoaded(true)
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Kunne ikke laste notater.'))
      .finally(() => setNotesLoading(false))
  }

  const saveNotes = async () => {
    setSaving(true)
    setError('')
    try {
      await api.updateUserNotes(user.id, notes)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke lagre notater.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="!p-4">
      <div className="flex items-start justify-between gap-4">
        <Avatar name={displayName(user)} photo={user.photo} size="h-10 w-10" onlyPhoto />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <PersonLink id={user.id} name={displayName(user)} className="font-medium text-ink-900" />
            {wantsX1 && <Badge tone="warning">Ønsker X1</Badge>}
            {flagCount > 0 && <Badge tone="success">★ Fremhevet{flagCount > 1 ? ` ×${flagCount}` : ''}</Badge>}
            {standing && (
              <button onClick={onStanding} aria-label={`Standing for ${displayName(user)}`} title="Se standing">
                <Badge tone={STANDING_TONE[standing.standing]}>{STANDING_LABEL[standing.standing]} ›</Badge>
              </button>
            )}
          </div>
          {displayName(user) !== user.email && <p className="text-xs text-ink-400">{user.email}</p>}
          {(user.phone || user.address || user.birthdate) && (
            <p className="mt-0.5 text-xs text-ink-600">
              {[user.phone, user.address, user.birthdate].filter(Boolean).join(' · ')}
            </p>
          )}
          {user.about && <p className="mt-0.5 text-xs italic text-ink-600">«{user.about}»</p>}
          <div className="mt-2">
            {shifts.length === 0 ? (
              <p className="text-sm text-ink-400">Ikke meldt på noen vakt ennå.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {shifts.map((s) => (
                  <Badge key={s.id} tone="neutral">
                    {s.title} ({s.date})
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-shrink-0 gap-2">
          {canSeeNotes && (
            <Button variant="secondary" onClick={() => (notesOpen ? setNotesOpen(false) : openNotes())} className="!px-3 !py-1.5 !text-xs">
              {notesOpen ? 'Skjul notater' : 'Notater'}
            </Button>
          )}
          {canDelete && (
            <Button variant="danger" onClick={() => onDelete(user)} className="!px-3 !py-1.5 !text-xs">
              Slett
            </Button>
          )}
        </div>
      </div>

      {notesOpen && (
        <div className="mt-3 border-t border-cream-200 pt-3">
          <Label>Admin-notater (kun synlig for admin/eier)</Label>
          <ErrorText>{error}</ErrorText>
          {notesLoading ? (
            <p className="text-sm text-ink-400">Laster …</p>
          ) : (
            <>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="F.eks. oppmøte og oppførsel fra tidligere år …"
                className="w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none"
              />
              <Button onClick={saveNotes} disabled={saving} className="mt-2 !px-3 !py-1.5 !text-xs">
                {saving ? 'Lagrer …' : 'Lagre notater'}
              </Button>
            </>
          )}
        </div>
      )}
    </Card>
  )
}
