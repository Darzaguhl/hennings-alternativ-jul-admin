import { useState } from 'react'
import type { User } from '../types'
import { displayName } from '../utils/names'
import { Input } from './ui'
import Avatar from './Avatar'

// Who leads one oppgave on one vakt. Ticking or unticking saves at once.
export default function SlotLeaders({
  leaders,
  users,
  busy,
  onChange,
}: {
  leaders: User[]
  users: User[]
  busy: boolean
  onChange: (ids: number[]) => void
}) {
  const [search, setSearch] = useState('')
  const chosen = new Set(leaders.map((l) => l.id))
  const term = search.trim().toLowerCase()
  const matches = users.filter((u) => `${displayName(u)} ${u.email}`.toLowerCase().includes(term))
  // The current leaders stay on top, so they can be found again to remove.
  const listed = [...matches].sort((a, b) => Number(chosen.has(b.id)) - Number(chosen.has(a.id)))

  return (
    <div className="mt-2">
      <Input
        type="text"
        aria-label="Søk etter leder"
        placeholder="Søk på navn eller e-post …"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="mb-2"
      />
      <div className="flex max-h-40 flex-col gap-0.5 overflow-y-auto rounded-lg border border-cream-200 bg-white p-1.5">
        {listed.map((u) => (
          <label key={u.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-cream-50">
            <input
              type="checkbox"
              checked={chosen.has(u.id)}
              disabled={busy}
              onChange={(e) =>
                onChange(e.target.checked ? [...chosen, u.id] : [...chosen].filter((id) => id !== u.id))
              }
              className="h-4 w-4 flex-shrink-0 accent-green-700"
            />
            <Avatar name={displayName(u)} photo={u.photo} />
            <span className="truncate text-ink-900">
              {displayName(u)}
              {displayName(u) !== u.email && <span className="ml-2 text-xs text-ink-400">{u.email}</span>}
            </span>
          </label>
        ))}
        {listed.length === 0 && <p className="px-2 py-1.5 text-sm text-ink-400">Ingen treff.</p>}
      </div>
    </div>
  )
}
