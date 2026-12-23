import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import type { SignupPerson, SignupSource } from '../../types'
import { Badge, Card, ErrorText, Input, Select } from '../ui'
import { message } from '../artists/shared'
import { at, SignupHistory, SOURCE } from './shared'

const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' })
const time = (t: string) => t.slice(0, 5)

// Everyone's signups, however they came in: what each person wants, vakt by vakt and in priority order, and what
// they have done. Whoever did something last is at the top.
export default function AllSignups({ eventId }: { eventId: number }) {
  const [people, setPeople] = useState<SignupPerson[] | null>(null)
  const [search, setSearch] = useState('')
  const [source, setSource] = useState<SignupSource | ''>('')
  const [openId, setOpenId] = useState<number | null>(null)
  const [limit, setLimit] = useState(50)
  const [error, setError] = useState('')

  const load = useCallback(
    () =>
      api
        .signups(eventId)
        .then((rows) => {
          setPeople(rows)
          setError('')
        })
        .catch((err) => setError(message(err, 'Kunne ikke laste påmeldingene.'))),
    [eventId],
  )
  useEffect(() => {
    load()
    // New signups arrive all the time: look again every half minute.
    const timer = setInterval(load, 30000)
    return () => clearInterval(timer)
  }, [load])

  if (!people) return error ? <ErrorText>{error}</ErrorText> : <p className="text-sm text-ink-600">Laster …</p>
  const q = search.trim().toLowerCase()
  const found = people
    .filter((p) => !q || `${p.name} ${p.email} ${p.phone}`.toLowerCase().includes(q))
    .filter((p) => !source || p.sources.includes(source))
  const shown = found.slice(0, limit)

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="w-64">
          <Input aria-label="Søk" placeholder="Søk navn, e-post eller telefon" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="w-44">
          <Select aria-label="Kom fra" value={source} onChange={(e) => setSource(e.target.value as SignupSource | '')}>
            <option value="">Alle kilder</option>
            {(['web', 'app', 'email', 'import'] as const).map((s) => (
              <option key={s} value={s}>
                {SOURCE[s]}
              </option>
            ))}
          </Select>
        </div>
        <p className="text-sm text-ink-600">{found.length} frivillige</p>
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-col gap-2">
        {shown.map((p) => (
          <Card key={p.user} className="!p-0">
            {/* The whole summary opens the card: the name, the vakter and the space around them. */}
            <button
              onClick={() => setOpenId(openId === p.user ? null : p.user)}
              aria-expanded={openId === p.user}
              className="block w-full cursor-pointer rounded-2xl p-4 text-left"
            >
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-ink-900">{p.name}</span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-ink-600">
                  {p.sources
                    .filter((s) => s !== 'unknown')
                    .map((s) => (
                      <Badge key={s} tone="neutral">
                        {SOURCE[s]}
                      </Badge>
                    ))}
                  {p.x1 && <Badge tone="success">Vaktleder (X1)</Badge>}
                  {p.vakter.length === 0 && <Badge tone="warning">Meldt av alt</Badge>}
                  {p.last_at && at(p.last_at)}
                </span>
              </span>
              {p.vakter.map((v) => (
                <span key={v.shift} className="mt-2 block text-sm text-ink-900">
                  <span className="font-medium">{v.title}</span>{' '}
                  <span className="text-ink-600">
                    {day(v.date)} {time(v.start_time)}–{time(v.end_time)}
                  </span>
                  <span className="block">
                    {[...v.choices.map((c) => `${c.choice}. ${c.name}`), ...(v.fallback ? ['Hva som helst'] : [])].join(' · ')}
                  </span>
                </span>
              ))}
            </button>
            {openId === p.user && (
              <div className="mx-4 flex flex-col gap-3 border-t border-cream-200 pb-4 pt-3 text-sm">
                <p className="text-ink-600">
                  {[p.email, p.phone].filter(Boolean).join(' · ')} ·{' '}
                  <Link to={`/frivillige/${p.user}`} className="text-green-800 underline">
                    Profil
                  </Link>
                </p>
                <div>
                  <p className="mb-1 font-semibold text-ink-900">Historikk</p>
                  {p.history.length ? <SignupHistory entries={p.history} /> : <p className="text-ink-600">Ingenting loggført.</p>}
                </div>
              </div>
            )}
          </Card>
        ))}
        {people.length === 0 && <p className="text-sm text-ink-600">Ingen har meldt seg på ennå.</p>}
        {found.length > shown.length && (
          <button className="text-sm text-green-800 underline" onClick={() => setLimit(limit + 50)}>
            Vis flere ({found.length - shown.length})
          </button>
        )}
      </div>
    </div>
  )
}
