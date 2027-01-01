import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEvents } from '../context/EventContext'
import { api, ApiError } from '../api/client'
import type { Invite, Membership, MembershipRole, OppgaveSlot, Shift, User } from '../types'
import { Badge, Button, Card, ErrorText, Input, Label, PageHeader, Select } from '../components/ui'
import { hasAdminAccess, isOwner } from '../utils/roles'

const roleLabel: Record<MembershipRole, string> = {
  owner: 'Eier',
  admin: 'Admin',
  leder: 'Leder',
  checkin_staff: 'Koordinator',
}

// Every kind of access, highest first, and where each one is given. The first four are the ones in
// the dropdowns below; the last two are not given on this page.
const levels = [
  ['Eier', 'Alt, også å gi og fjerne admin og eier, og å opprette arrangement. Høyst to.', 'Gis her'],
  ['Admin', 'Alt koordinator kan, og setter opp arrangementet og gir roller.', 'Gis her'],
  [
    'Koordinator',
    'Kjører alle systemene: påmeldinger, planlegging, publisering, innsjekk, drift, matplan, lager, booking og givere, og ser alt om de frivillige. Endrer ikke oppsettet og gir ikke roller. Kan være oppgaveleder.',
    'Gis her',
  ],
  [
    'Leder',
    'Har sin egen oppgave, før og under vakten. Ser de andre oppgavene under vakten, sjekker folk inn og melder hendelser. Kan være oppgaveleder.',
    'Gis her',
  ],
  ['Oppgaveleder', 'Leder én oppgave på en vakt. Må være leder, koordinator, admin eller eier.', 'Velges under Planlegging → Ledere'],
  ['Frivillig', 'Alle andre. Melder seg på og ser sine egne vakter.', 'Alle andre'],
]

const sectionTitle = 'mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600'

const fullName = (u: User) => `${u.first_name} ${u.last_name}`.trim()

// Who leads what, one row per person. Leaders are chosen per oppgave on a vakt.
const leadersByPerson = (slots: OppgaveSlot[], shifts: Shift[]) => {
  const order = new Map(
    [...shifts]
      .sort((a, b) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`))
      .map((s, i) => [s.id, i]),
  )
  const people = new Map<number, { user: User; leads: string[] }>()
  for (const slot of [...slots].sort((a, b) => (order.get(a.shift) ?? 0) - (order.get(b.shift) ?? 0))) {
    for (const user of slot.leaders) {
      const person = people.get(user.id) ?? { user, leads: [] }
      person.leads.push(`${slot.skill_name}, ${slot.shift_title.split(/\s[–-]\s/)[0]}`)
      people.set(user.id, person)
    }
  }
  return [...people.values()].sort((a, b) =>
    (fullName(a.user) || a.user.email).localeCompare(fullName(b.user) || b.user.email, 'no'),
  )
}

export default function Roller() {
  const { selectedEvent } = useEvents()
  const [memberships, setMemberships] = useState<Membership[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [slots, setSlots] = useState<OppgaveSlot[]>([])
  const [shifts, setShifts] = useState<Shift[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [newUserId, setNewUserId] = useState('')
  const [newRole, setNewRole] = useState<MembershipRole>('checkin_staff')
  const [saving, setSaving] = useState(false)

  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<MembershipRole>('checkin_staff')
  const [inviting, setInviting] = useState(false)

  const load = () => {
    if (!selectedEvent) return
    setLoading(true)
    setError('')
    Promise.all([
      api.memberships(selectedEvent.id),
      api.users(),
      api.invites(selectedEvent.id),
      api.oppgaveSlots({ event: selectedEvent.id }),
      api.shifts(selectedEvent.id),
    ])
      .then(([m, u, i, sl, sh]) => {
        setSlots(sl)
        setShifts(sh)
        setMemberships(m)
        setUsers(u)
        setInvites(i)
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Kunne ikke laste roller.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [selectedEvent])

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>

  if (!hasAdminAccess(selectedEvent.viewer_role)) {
    return (
      <Card>
        <p className="text-ink-600">Bare admin kan administrere roller.</p>
      </Card>
    )
  }

  const viewerIsOwner = isOwner(selectedEvent.viewer_role)
  const owners = memberships.filter((m) => m.role === 'owner').length
  const availableUsers = users.filter((u) => !memberships.some((m) => m.user.id === u.id))
  const pendingInvites = invites.filter((i) => i.is_usable)

  const staff = memberships.filter((m) => m.role === 'owner' || m.role === 'admin')
  const ledere = memberships.filter((m) => m.role === 'leder')
  const door = memberships.filter((m) => m.role === 'checkin_staff')
  const leaders = leadersByPerson(slots, shifts)

  const memberRow = (m: Membership) => {
    const canRemove = viewerIsOwner || m.role === 'checkin_staff' || m.role === 'leder'
    return (
      <Card key={m.id} className="!p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <span className="break-all text-sm font-medium text-ink-900">{m.user.email}</span>
            <Badge tone={m.role === 'owner' ? 'warning' : m.role === 'admin' ? 'success' : 'neutral'}>
              {roleLabel[m.role]}
            </Badge>
          </div>
          {canRemove && (
            <Button variant="danger" onClick={() => handleRemove(m)}>
              Fjern
            </Button>
          )}
        </div>
      </Card>
    )
  }

  const roleOptions = (
    <>
      {viewerIsOwner && (
        <>
          <option value="owner" disabled={owners >= 2}>
            {owners >= 2 ? 'Eier (det kan bare være to)' : 'Eier'}
          </option>
          <option value="admin">Admin</option>
        </>
      )}
      <option value="checkin_staff">Koordinator</option>
      <option value="leder">Leder</option>
    </>
  )

  const handleAdd = async () => {
    if (!newUserId) return
    setSaving(true)
    setError('')
    try {
      await api.addMembership(selectedEvent.id, Number(newUserId), newRole)
      setNewUserId('')
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke legge til rolle.')
    } finally {
      setSaving(false)
    }
  }

  const handleRemove = async (membership: Membership) => {
    if (!confirm(`Fjerne ${roleLabel[membership.role]} for ${membership.user.email}?`)) return
    try {
      await api.removeMembership(selectedEvent.id, membership.id)
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke fjerne rolle.')
    }
  }

  const handleInvite = async () => {
    if (!inviteEmail.trim()) return
    setInviting(true)
    setError('')
    try {
      await api.createInvite(selectedEvent.id, inviteEmail.trim(), inviteRole)
      setInviteEmail('')
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke sende invitasjon.')
    } finally {
      setInviting(false)
    }
  }

  const handleRevoke = async (invite: Invite) => {
    if (!confirm(`Trekke tilbake invitasjonen til ${invite.email}?`)) return
    try {
      await api.revokeInvite(selectedEvent.id, invite.id)
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke trekke tilbake invitasjonen.')
    }
  }

  return (
    <div>
      <PageHeader title="Roller" subtitle={`Hvem som kan hva i ${selectedEvent.title}`} />

      <ErrorText>{error}</ErrorText>

      <Card className="mb-4">
        <dl className="grid gap-x-6 gap-y-4 md:grid-cols-3 xl:grid-cols-5">
          {levels.map(([name, can, how]) => (
            <div key={name}>
              <dt className="text-sm font-semibold text-ink-900">{name}</dt>
              <dd className="text-xs text-ink-600">{can}</dd>
              <dd className={`mt-1 text-xs font-medium ${how === 'Gis her' ? 'text-green-800' : 'text-ink-400'}`}>{how}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <div className="mb-2 grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-600">
            Gi en eksisterende bruker tilgang
          </h2>
          <div className="flex flex-col gap-3">
            <div>
              <Label>Bruker</Label>
              <Select value={newUserId} onChange={(e) => setNewUserId(e.target.value)}>
                <option value="">Velg bruker …</option>
                {availableUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.email}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Tilgang</Label>
              <Select value={newRole} onChange={(e) => setNewRole(e.target.value as MembershipRole)}>
                {roleOptions}
              </Select>
            </div>
            <Button onClick={handleAdd} disabled={saving || !newUserId} className="self-start">
              Legg til
            </Button>
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-600">
            Inviter noen nye på e-post
          </h2>
          <div className="flex flex-col gap-3">
            <div>
              <Label>E-post</Label>
              <Input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="navn@epost.no"
              />
            </div>
            <div>
              <Label>Tilgang</Label>
              <Select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as MembershipRole)}>
                {roleOptions}
              </Select>
            </div>
            <Button onClick={handleInvite} disabled={inviting || !inviteEmail.trim()} className="self-start">
              {inviting ? 'Sender …' : 'Send invitasjon'}
            </Button>
          </div>
        </Card>
      </div>

      {viewerIsOwner ? (
        <div className="mb-6" />
      ) : (
        <p className="mb-6 text-xs text-ink-400">Bare eier kan gi eller invitere til admin- eller eiertilgang.</p>
      )}

      {loading ? (
        <p className="text-ink-600">Laster …</p>
      ) : (
        <>
          {pendingInvites.length > 0 && (
            <div className="mb-6">
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">
                Ventende invitasjoner
              </h2>
              <div className="flex flex-col gap-2">
                {pendingInvites.map((invite) => {
                  const canRevoke = viewerIsOwner || invite.role === 'checkin_staff' || invite.role === 'leder'
                  return (
                    <Card key={invite.id} className="!p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-medium text-ink-900">{invite.email}</span>
                          <Badge tone="neutral">{roleLabel[invite.role]}</Badge>
                          <span className="text-xs text-ink-400">
                            sendt av {invite.invited_by.email}
                          </span>
                        </div>
                        {canRevoke && (
                          <Button variant="danger" onClick={() => handleRevoke(invite)}>
                            Trekk tilbake
                          </Button>
                        )}
                      </div>
                    </Card>
                  )
                })}
              </div>
            </div>
          )}

          <section className="mb-6">
            <h2 className={sectionTitle}>Eier og admin</h2>
            <div className="flex flex-col gap-2">
              {staff.map(memberRow)}
              {staff.length === 0 && <p className="text-sm text-ink-600">Ingen ennå.</p>}
            </div>
          </section>

          <section className="mb-6">
            <h2 className={sectionTitle}>Ledere</h2>
            <div className="flex flex-col gap-2">
              {ledere.map(memberRow)}
              {ledere.length === 0 && <p className="text-sm text-ink-600">Ingen ennå.</p>}
            </div>
          </section>

          <section className="mb-6">
            <h2 className={sectionTitle}>Oppgaveledere</h2>
            <p className="mb-2 text-xs text-ink-600">
              Velges blant ledere, koordinatorer, admin og eiere, per oppgave på hver vakt, under{' '}
              <Link to="/ledere" className="font-semibold underline">
                Ledere
              </Link>
              .
            </p>
            <div className="flex flex-col gap-2">
              {leaders.map(({ user, leads }) => (
                <Card key={user.id} className="!p-4">
                  <p className="text-sm font-medium text-ink-900">
                    {fullName(user) || user.email}
                    {fullName(user) && <span className="ml-2 break-all font-normal text-ink-400">{user.email}</span>}
                  </p>
                  <p className="text-xs text-ink-600">{leads.join(' · ')}</p>
                </Card>
              ))}
              {leaders.length === 0 && <p className="text-sm text-ink-600">Ingen ennå.</p>}
            </div>
          </section>

          <section>
            <h2 className={sectionTitle}>Koordinatorer</h2>
            <p className="mb-2 text-xs text-ink-600">
              Gis her, men er ikke et nivå mellom oppgaveleder og admin: har oversikten under arrangementet, sjekker folk inn, plasserer dem og ser alle de frivillige.
            </p>
            <div className="flex flex-col gap-2">
              {door.map(memberRow)}
              {door.length === 0 && <p className="text-sm text-ink-600">Ingen ennå.</p>}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
