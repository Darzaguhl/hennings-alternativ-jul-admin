import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../api/client'
import type { SignupPerson, SignupSource } from '../../types'
import { ErrorText, Segmented, Select, SearchInput } from '../ui'
import { message } from '../artists/shared'
import { SOURCE } from './shared'
import SignupCard from './SignupCard'

type Answer = 'waiting' | 'leaving' | 'approved' | 'refused' | 'all'
const has = (p: SignupPerson, answer: Answer) =>
  answer === 'all' ||
  p.vakter.some((v) => {
    if (answer === 'leaving') return v.cancel_requested_at !== null
    if (answer === 'refused') return v.status === 'denied' || v.status === 'cancelled'
    return v.status === answer
  })

// Everyone's signups, however they came in: what each person wants, vakt by vakt and in priority order, and the
// answer to it. Those still waiting come first to hand; whoever did something last is at the top.
export default function AllSignups({ eventId }: { eventId: number }) {
  const [people, setPeople] = useState<SignupPerson[] | null>(null)
  // Opens on everyone; «?vis=venter» (the link on Planlegging) opens those waiting for an answer, and
  // «?vis=avmelding» (the link on Oversikt) those asking to be taken off.
  // «?person=» (the link on a tilbakemelding) shows that one person, with their card open.
  const [params, setParams] = useSearchParams()
  const only = Number(params.get('person')) || null
  const [answer, setAnswer] = useState<Answer>(
    params.get('vis') === 'venter' ? 'waiting' : params.get('vis') === 'avmelding' ? 'leaving' : 'all',
  )
  const [search, setSearch] = useState('')
  const [source, setSource] = useState<SignupSource | ''>('')
  const [openId, setOpenId] = useState<number | null>(only)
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
  // A search looks through everyone, whatever their answer.
  const found = only
    ? people.filter((p) => p.user === only)
    : people
        .filter((p) => (q ? `${p.name} ${p.email} ${p.phone}`.toLowerCase().includes(q) : has(p, answer)))
        .filter((p) => !source || p.sources.includes(source))
  const shown = found.slice(0, limit)
  const count = (a: Answer) => people.filter((p) => has(p, a)).length

  return (
    <div>
      {only ? (
        <p className="mb-3 text-sm text-ink-600">
          Viser én frivillig.{' '}
          <button className="text-green-800 underline" onClick={() => setParams({})}>
            Vis alle
          </button>
        </p>
      ) : (
        <>
          <div className="mb-3">
            <Segmented
              label="Svar"
              value={answer}
              onChange={setAnswer}
              options={[
                { value: 'waiting', label: `Venter (${count('waiting')})` },
                { value: 'leaving', label: `Vil bli meldt av (${count('leaving')})` },
                { value: 'approved', label: `Godkjent (${count('approved')})` },
                { value: 'refused', label: `Avslått / kansellert (${count('refused')})` },
                { value: 'all', label: 'Alle' },
              ]}
            />
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <div className="w-64">
              <SearchInput aria-label="Søk" placeholder="Søk påmeldinger …" value={search} onChange={(e) => setSearch(e.target.value)} />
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
        </>
      )}
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-col gap-2">
        {shown.map((p) => (
          <SignupCard
            key={p.user}
            person={p}
            eventId={eventId}
            open={openId === p.user}
            onToggle={() => setOpenId(openId === p.user ? null : p.user)}
            onChanged={load}
          />
        ))}
        {found.length === 0 && (
          <p className="text-sm text-ink-600">
            {only
              ? 'Denne personen har ingen påmelding.'
              : people.length === 0 ? 'Ingen har meldt seg på ennå.' : !q && answer === 'waiting' ? 'Ingen venter på svar.' : 'Ingen treff.'}
          </p>
        )}
        {found.length > shown.length && (
          <button className="text-sm text-green-800 underline" onClick={() => setLimit(limit + 50)}>
            Vis flere ({found.length - shown.length})
          </button>
        )}
      </div>
    </div>
  )
}
