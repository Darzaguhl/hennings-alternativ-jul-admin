import { useState, type ReactNode } from 'react'
import type { ArrivalVakt, User } from '../../types'
import { displayName } from '../../utils/names'
import PersonLink from '../PersonLink'
import { Badge, Button, Card, Input, Label } from '../ui'
import { ORDER, standingOf, type Standing } from './current'

const MOST = 20

// Search and check in. With nothing typed it lists who is still to come on the vakt at the door; a search also finds
// everyone else, and says why they cannot be checked in to it.
export default function FindPerson({
  users,
  vakt,
  vakter,
  failed,
  busyUserId,
  onCheckin,
}: {
  users: User[]
  vakt: ArrivalVakt | undefined
  vakter: ArrivalVakt[] | null
  // The vakter could not be loaded: check in as before, so that the door does not stop.
  failed: boolean
  busyUserId: number | null
  onCheckin: (userId: number, shiftId?: number) => Promise<boolean>
}) {
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const searching = term.length >= 2

  const checkIn = (userId: number, shiftId?: number) =>
    onCheckin(userId, shiftId).then((done) => done && setSearch(''))

  const button = (userId: number, shiftId: number | undefined, label = 'Sjekk inn') => (
    <Button
      className="flex-shrink-0 whitespace-nowrap !py-2.5"
      disabled={busyUserId === userId}
      onClick={() => checkIn(userId, shiftId)}
    >
      {busyUserId === userId ? 'Sjekker inn …' : label}
    </Button>
  )

  const row = (userId: number, name: string, detail: ReactNode, action: ReactNode, muted = false) => (
    <li
      key={userId}
      className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg px-3 py-2 ${muted ? 'border border-cream-200' : 'bg-cream-50'}`}
    >
      <span className="min-w-0 flex-1 basis-28 text-sm text-ink-900">
        <PersonLink id={userId} name={name} className="block truncate font-medium" />
        <span className="block text-xs">{detail}</span>
      </span>
      {action}
    </li>
  )

  const warning = (text: string) => <span className="font-medium text-red-600">⚠ {text}</span>

  const found = () => {
    const matches = users
      .filter((u) => u.email.toLowerCase().includes(term) || displayName(u).toLowerCase().includes(term))
      .map((u) => ({ u, at: vakter ? standingOf(u.id, vakt, vakter) : null }))
      .sort(
        (a, b) =>
          (a.at && b.at ? ORDER.indexOf(a.at.kind) - ORDER.indexOf(b.at.kind) : 0) ||
          displayName(a.u).localeCompare(displayName(b.u), 'nb'),
      )
    if (!matches.length) return <p className="mt-3 text-sm text-ink-400">Ingen treff.</p>

    const match = (u: User, at: Standing | null) => {
      const name = displayName(u)
      const email = name !== u.email && <span className="text-ink-400">{u.email}</span>
      if (!at) return row(u.id, name, email, failed ? button(u.id, undefined) : null)
      if (at.kind === 'missing')
        return row(u.id, name, <span className="text-ink-600">{at.oppgaver.join(', ')}</span>, button(u.id, vakt?.shift))
      if (at.kind === 'here') return row(u.id, name, email, <Badge tone="success">Sjekket inn</Badge>)
      if (at.kind === 'other')
        return row(
          u.id,
          name,
          warning(`Ikke på denne vakta. Påmeldt ${at.vakt.title}.`),
          button(u.id, at.vakt.shift, `Sjekk inn til ${at.vakt.start_time.slice(0, 5)}-vakta`),
          true,
        )
      if (at.kind === 'waiting')
        return row(u.id, name, warning('Ikke godkjent ennå. Påmeldingen må godkjennes under Påmeldinger først.'), null, true)
      return row(
        u.id,
        name,
        warning(vakt ? 'Ikke på denne vakta. Må melde seg på først.' : 'Ingen vakter i dag.'),
        null,
        true,
      )
    }

    return (
      <>
        <ul className="mt-3 flex flex-col gap-2">{matches.slice(0, MOST).map(({ u, at }) => match(u, at))}</ul>
        {matches.length > MOST && (
          <p className="mt-2 text-sm text-ink-400">{matches.length - MOST} treff til. Skriv mer for å finne dem.</p>
        )}
      </>
    )
  }

  const stillToCome = vakt?.missing ?? []

  return (
    <Card>
      <Label>Søk på navn eller e-post</Label>
      <Input
        autoFocus
        autoComplete="off"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Skriv minst 2 tegn …"
        className="!py-3 !text-base"
      />
      {searching ? (
        found()
      ) : stillToCome.length > 0 ? (
        <>
          <h3 className="mt-4 text-sm font-semibold uppercase tracking-wide text-ink-600">
            {vakt?.closed ? 'Ikke møtt' : 'Ikke sjekket inn ennå'}
          </h3>
          <ul className="mt-2 flex flex-col gap-2">
            {stillToCome.map((p) =>
              row(
                p.user,
                p.name || p.email,
                <span className="text-ink-600">{p.oppgaver.join(', ')}</span>,
                button(p.user, vakt?.shift),
              ),
            )}
          </ul>
        </>
      ) : (
        vakt && vakt.expected > 0 && <p className="mt-3 text-sm font-medium text-green-800">Alle har møtt.</p>
      )}
    </Card>
  )
}
