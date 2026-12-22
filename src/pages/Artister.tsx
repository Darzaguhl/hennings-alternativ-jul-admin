import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import { useEvents } from '../context/EventContext'
import type { Artist, ArtistStatus } from '../types'
import { Badge, Button, Card, ErrorText, Input, Label, PageHeader, Select } from '../components/ui'
import { hasAdminAccess } from '../utils/roles'

const STATUS: Record<ArtistStatus, { label: string; tone: 'neutral' | 'success' | 'warning' | 'critical' }> = {
  ny: { label: 'Ny', tone: 'warning' },
  vurderes: { label: 'Vurderes', tone: 'neutral' },
  tilbudt: { label: 'Tilbudt tid', tone: 'neutral' },
  bekreftet: { label: 'Bekreftet', tone: 'success' },
  venteliste: { label: 'Venteliste', tone: 'neutral' },
  takket_nei: { label: 'Takket nei', tone: 'critical' },
}
const SOURCE = { form: 'Nettskjema', mail: 'E-post', manual: 'Lagt til' } as const
const message = (err: unknown, fallback: string) => (err instanceof ApiError || err instanceof Error ? err.message || fallback : fallback)
const when = (iso: string) => new Date(iso).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })
// Links come from a public form and from mail: only ever a web address is made clickable.
const webLinks = (text: string) => text.split(/\s+/).filter((l) => /^https?:\/\//i.test(l))
const textarea = 'w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none'

// Everyone who wants to perform: from the website form, from mail, or added by hand. The organisers rate and decide.
export default function Artister() {
  const { selectedEvent } = useEvents()
  const isAdmin = hasAdminAccess(selectedEvent?.viewer_role)
  const [filter, setFilter] = useState<ArtistStatus | ''>('')
  const [order, setOrder] = useState<'new' | 'stars'>('new')
  const [artists, setArtists] = useState<Artist[]>([])
  const [openId, setOpenId] = useState<number | null>(null)
  const [newName, setNewName] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(
    () =>
      api
        .artists(filter || undefined)
        .then((rows) => {
          setArtists(rows)
          setError('')
        })
        .catch((err) => setError(message(err, 'Kunne ikke laste artistene.'))),
    [filter],
  )
  useEffect(() => {
    if (isAdmin) load()
  }, [isAdmin, load])

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!isAdmin) return <p className="text-ink-600">Kun admin har tilgang til artistene.</p>

  const add = async () => {
    try {
      const made = await api.createArtist({ name: newName.trim() })
      setNewName('')
      setFilter('')
      setOpenId(made.id)
      load()
    } catch (err) {
      setError(message(err, 'Kunne ikke legge til.'))
    }
  }
  const shown = order === 'stars' ? [...artists].sort((a, b) => (b.average ?? 0) - (a.average ?? 0)) : artists

  return (
    <div>
      <PageHeader title="Artister" subtitle="Alle som vil opptre: fra nettskjemaet, fra e-post og lagt til for hånd. Dere vurderer og bestemmer." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="w-48">
          <Select aria-label="Status" value={filter} onChange={(e) => setFilter(e.target.value as ArtistStatus | '')}>
            <option value="">Alle</option>
            {(Object.keys(STATUS) as ArtistStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS[s].label}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-48">
          <Select aria-label="Rekkefølge" value={order} onChange={(e) => setOrder(e.target.value as 'new' | 'stars')}>
            <option value="new">Nyeste først</option>
            <option value="stars">Flest stjerner først</option>
          </Select>
        </div>
        <form
          className="ml-auto flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (newName.trim()) add()
          }}
        >
          <Input aria-label="Navn på ny artist" placeholder="Ny artist …" value={newName} maxLength={150} onChange={(e) => setNewName(e.target.value)} />
          <Button type="submit" disabled={!newName.trim()}>
            Legg til
          </Button>
        </form>
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-col gap-2">
        {shown.map((a) => (
          <ArtistCard
            key={a.id}
            a={a}
            open={openId === a.id}
            onToggle={() => setOpenId(openId === a.id ? null : a.id)}
            onChanged={(updated) => setArtists((all) => all.map((x) => (x.id === updated.id ? updated : x)))}
            onRemoved={() => {
              setOpenId(null)
              load()
            }}
          />
        ))}
        {artists.length === 0 && !error && <p className="text-sm text-ink-600">Ingen artister her.</p>}
      </div>
    </div>
  )
}

function ArtistCard({
  a, open, onToggle, onChanged, onRemoved,
}: {
  a: Artist
  open: boolean
  onToggle: () => void
  onChanged: (a: Artist) => void
  onRemoved: () => void
}) {
  const mine = a.ratings.find((r) => r.mine)
  const [comment, setComment] = useState(mine?.comment ?? '')
  const [notes, setNotes] = useState(a.notes)
  const [error, setError] = useState('')

  const run = async (action: () => Promise<Artist | void>) => {
    setError('')
    try {
      const updated = await action()
      if (updated) onChanged(updated)
    } catch (err) {
      setError(message(err, 'Det gikk ikke.'))
    }
  }
  const links = webLinks(a.links)
  const facts: [string, string][] = [
    ['Sjanger', a.genre],
    ['Antall på scenen', a.members ? String(a.members) : ''],
    ['Ønskede dager', a.preferred_days],
    ['Honorar', a.fee],
    ['Teknisk', a.technical_needs],
    ['Hotell', a.needs_hotel ? 'Trenger hotell' : ''],
  ]

  return (
    <Card className="!p-4">
      <button onClick={onToggle} aria-expanded={open} className="flex w-full flex-wrap items-center justify-between gap-2 text-left">
        <div className="min-w-0">
          <p className="truncate font-medium text-ink-900">{a.name}</p>
          <p className="truncate text-sm text-ink-600">
            {[a.genre, SOURCE[a.source], when(a.created_at)].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {a.average !== null && (
            <span className="text-sm text-ink-900">
              ★ {a.average.toLocaleString('nb-NO')} <span className="text-ink-400">({a.ratings.length})</span>
            </span>
          )}
          {a.needs_hotel && <Badge tone="neutral">Hotell</Badge>}
          <Badge tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Badge>
        </div>
      </button>

      {open && (
        <div className="mt-4 flex flex-col gap-4 border-t border-cream-200 pt-4 text-sm text-ink-900">
          <p className="text-ink-600">{[a.contact_name, a.email, a.phone].filter(Boolean).join(' · ') || 'Ingen kontaktinformasjon'}</p>
          {a.description && <p className="whitespace-pre-wrap rounded-lg bg-cream-50 p-3">{a.description}</p>}
          {links.length > 0 && (
            <ul>
              {links.map((l) => (
                <li key={l} className="truncate">
                  <a href={l} target="_blank" rel="noopener noreferrer nofollow" className="text-green-800 underline">
                    {l}
                  </a>
                </li>
              ))}
            </ul>
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {facts
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-ink-600">{label}</dt>
                  <dd className="whitespace-pre-wrap">{value}</dd>
                </div>
              ))}
          </dl>

          <div className="w-56">
            <Label>Status</Label>
            <Select aria-label="Status for artisten" value={a.status} onChange={(e) => run(() => api.updateArtist(a.id, { status: e.target.value as ArtistStatus }))}>
              {(Object.keys(STATUS) as ArtistStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS[s].label}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label>Din vurdering</Label>
            <div className="flex items-center gap-1" role="group" aria-label="Stjerner">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  aria-label={`${n} stjerner`}
                  aria-pressed={mine?.stars === n}
                  onClick={() => run(() => api.rateArtist(a.id, mine?.stars === n ? 0 : n, comment))}
                  className={`text-2xl leading-none ${mine && n <= mine.stars ? 'text-gold-500' : 'text-ink-400'}`}
                >
                  ★
                </button>
              ))}
            </div>
            <Input
              aria-label="Kommentar til vurderingen"
              placeholder="Kommentar (lagres sammen med stjernene)"
              value={comment}
              maxLength={500}
              onChange={(e) => setComment(e.target.value)}
              onBlur={() => mine && comment !== mine.comment && run(() => api.rateArtist(a.id, mine.stars, comment))}
            />
            <ul className="mt-2 text-ink-600">
              {a.ratings
                .filter((r) => !r.mine)
                .map((r) => (
                  <li key={r.name}>
                    {'★'.repeat(r.stars)} {r.name}
                    {r.comment && `: ${r.comment}`}
                  </li>
                ))}
            </ul>
          </div>

          <div>
            <Label>Notater</Label>
            <textarea
              aria-label="Notater om artisten"
              rows={3}
              maxLength={2000}
              className={textarea}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => notes !== a.notes && run(() => api.updateArtist(a.id, { notes }))}
            />
          </div>

          {a.messages.length > 0 && (
            <div>
              <Label>E-post</Label>
              <ol className="flex flex-col gap-2 border-l-2 border-cream-200 pl-4">
                {a.messages.map((m) => (
                  <li key={m.id}>
                    <p className="text-xs text-ink-400">
                      {when(m.received_at)} · {m.direction === 'out' ? 'Sendt' : 'Mottatt'}
                      {m.mailbox && ` · ${m.mailbox}`}
                    </p>
                    <p className="font-medium">{m.subject || m.ai_summary || 'Uten emne'}</p>
                    <p className="whitespace-pre-wrap text-ink-600">{m.body}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}

          <ErrorText>{error}</ErrorText>
          <div className="flex flex-wrap gap-2 border-t border-cream-200 pt-3">
            {a.email && (
              <a href={`mailto:${a.email}`} className="rounded-full bg-green-700 px-4 py-2 text-sm font-medium text-cream-50">
                Skriv e-post
              </a>
            )}
            <Button
              variant="danger"
              onClick={() => {
                if (!confirm(`Slette ${a.name} og e-posten fra dem for godt?`)) return
                run(async () => {
                  await api.deleteArtist(a.id)
                  onRemoved()
                })
              }}
            >
              Slett
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
