import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'
import { useEvents } from '../context/EventContext'
import type { Artist, ArtistStatus } from '../types'
import { Badge, Button, Card, ErrorText, Input, Label, PageHeader, Select, SearchInput } from '../components/ui'
import { canRunEvent } from '../utils/roles'
import ApplicationView from '../components/artists/ApplicationView'
import ArtistContacts from '../components/artists/ArtistContacts'
import ArtistHistory from '../components/artists/ArtistHistory'
import Lookup from '../components/artists/Lookup'
import { latest, message, SOURCE, STATUS, textarea, webLinks } from '../components/artists/shared'

// Everyone who plays or wants to: a profile per act, like a donor's, with an application for each Christmas.
export default function Artister() {
  const { selectedEvent } = useEvents()
  const runsIt = canRunEvent(selectedEvent?.viewer_role)
  const [filter, setFilter] = useState<ArtistStatus | ''>('')
  const [order, setOrder] = useState<'new' | 'stars' | 'name'>('new')
  const [search, setSearch] = useState('')
  const [artists, setArtists] = useState<Artist[]>([])
  const [openId, setOpenId] = useState<number | null>(null)
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(
    () =>
      api
        .artists()
        .then((rows) => {
          setArtists(rows)
          setError('')
        })
        .catch((err) => setError(message(err, 'Kunne ikke laste artistene.'))),
    [],
  )
  useEffect(() => {
    if (runsIt) load()
  }, [runsIt, load])
  // A web lookup takes a minute or two: look again while one is running.
  useEffect(() => {
    if (!artists.some((a) => a.lookup?.status === 'pending')) return
    const timer = setInterval(load, 5000)
    return () => clearInterval(timer)
  }, [artists, load])

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!runsIt) return <p className="text-ink-600">Kun eier, admin og koordinator har tilgang til artistene.</p>

  const add = async () => {
    try {
      const made = await api.createArtist({ name: newName.trim() })
      setNewName('')
      setAdding(false)
      setFilter('')
      setSearch('')
      setOpenId(made.id)
      load()
    } catch (err) {
      setError(message(err, 'Kunne ikke legge til.'))
    }
  }

  const q = search.trim().toLowerCase()
  const shown = artists
    .filter((a) => !filter || latest(a)?.status === filter)
    .filter((a) => !q || `${a.name} ${a.genre} ${a.contacts.map((c) => `${c.name} ${c.email}`).join(' ')}`.toLowerCase().includes(q))
    .sort((a, b) =>
      order === 'name'
        ? a.name.localeCompare(b.name, 'nb')
        : order === 'stars'
          ? (latest(b)?.average ?? 0) - (latest(a)?.average ?? 0)
          : (latest(b)?.created_at ?? b.created_at).localeCompare(latest(a)?.created_at ?? a.created_at),
    )

  return (
    <div>
      <PageHeader
        title="Artister"
        subtitle="Alle som spiller eller vil spille: fra nettskjemaet, fra e-post og lagt til for hånd. Dere vurderer og bestemmer."
        action={<Button onClick={() => setAdding((v) => !v)}>{adding ? 'Lukk' : '+ Ny artist'}</Button>}
      />
      {adding && (
        <form
          className="mb-4 flex max-w-md gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (newName.trim()) add()
          }}
        >
          <Input autoFocus aria-label="Navn på ny artist" placeholder="Navnet på artisten" value={newName} maxLength={150} onChange={(e) => setNewName(e.target.value)} />
          <Button type="submit" disabled={!newName.trim()} className="whitespace-nowrap">
            Legg til
          </Button>
        </form>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="w-56">
          <SearchInput aria-label="Søk" placeholder="Søk artister …" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="w-40">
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
          <Select aria-label="Rekkefølge" value={order} onChange={(e) => setOrder(e.target.value as 'new' | 'stars' | 'name')}>
            <option value="new">Nyeste først</option>
            <option value="stars">Flest stjerner først</option>
            <option value="name">Navn</option>
          </Select>
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-col gap-2">
        {shown.map((a) => (
          <ArtistCard
            key={a.id}
            artist={a}
            others={artists.filter((o) => o.id !== a.id)}
            open={openId === a.id}
            onToggle={() => setOpenId(openId === a.id ? null : a.id)}
            onChanged={load}
            onOpen={setOpenId}
          />
        ))}
        {shown.length === 0 && !error && <p className="text-sm text-ink-600">Ingen artister her.</p>}
      </div>
    </div>
  )
}

function ArtistCard({
  artist: a, others, open, onToggle, onChanged, onOpen,
}: {
  artist: Artist
  others: Artist[]
  open: boolean
  onToggle: () => void
  onChanged: () => void
  onOpen: (id: number | null) => void
}) {
  const [form, setForm] = useState({ name: a.name, genre: a.genre, links: a.links, notes: a.notes })
  const [mergeInto, setMergeInto] = useState('')
  const [error, setError] = useState('')
  useEffect(() => setForm({ name: a.name, genre: a.genre, links: a.links, notes: a.notes }), [a.name, a.genre, a.links, a.notes])

  const run = async (action: () => Promise<unknown>) => {
    setError('')
    try {
      await action()
      onChanged()
    } catch (err) {
      setError(message(err, 'Det gikk ikke.'))
    }
  }
  const save = (key: keyof typeof form) => () => {
    if (form[key] !== a[key] && (key !== 'name' || form.name.trim())) run(() => api.updateArtist(a.id, { [key]: form[key] }))
  }
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value })
  const current = latest(a)
  const thisYear = new Date().getFullYear()
  const mail = a.contacts.find((c) => c.email)?.email

  return (
    <Card className="!p-4">
      <button onClick={onToggle} aria-expanded={open} className="flex w-full flex-wrap items-center justify-between gap-2 text-left">
        <div className="min-w-0">
          <p className="truncate font-medium text-ink-900">{a.name}</p>
          <p className="truncate text-sm text-ink-600">
            {[a.genre, current && `Julen ${current.year}`, current && SOURCE[current.source]].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {current?.average != null && (
            <span className="text-sm text-ink-900">
              ★ {current.average.toLocaleString('nb-NO')} <span className="text-ink-400">({current.ratings.length})</span>
            </span>
          )}
          {current?.needs_hotel && <Badge tone="neutral">Hotell</Badge>}
          {current && <Badge tone={STATUS[current.status].tone}>{STATUS[current.status].label}</Badge>}
        </div>
      </button>

      {open && (
        <div className="mt-4 flex flex-col gap-5 border-t border-cream-200 pt-4 text-sm text-ink-900">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <Label>Navn</Label>
              <Input aria-label="Navn på artisten" value={form.name} maxLength={150} onChange={set('name')} onBlur={save('name')} />
            </div>
            <div>
              <Label>Sjanger</Label>
              <Input aria-label="Sjanger" value={form.genre} maxLength={100} onChange={set('genre')} onBlur={save('genre')} />
            </div>
            <div>
              <Label>Lenker (én per linje)</Label>
              <textarea aria-label="Lenker" rows={3} maxLength={2000} className={textarea} value={form.links} onChange={set('links')} onBlur={save('links')} />
              {webLinks(a.links).map((l) => (
                <a key={l} href={l} target="_blank" rel="noopener noreferrer nofollow" className="block truncate text-green-800 underline">
                  {l}
                </a>
              ))}
            </div>
            <div>
              <Label>Notater</Label>
              <textarea aria-label="Notater om artisten" rows={3} maxLength={2000} className={textarea} value={form.notes} onChange={set('notes')} onBlur={save('notes')} />
            </div>
          </div>

          <ArtistContacts artist={a} onChanged={onChanged} />

          <Lookup artist={a} onChanged={onChanged} />

          <div className="flex flex-col gap-2">
            {a.applications.map((application) => (
              <ApplicationView key={application.id} application={application} onChanged={onChanged} />
            ))}
            {!a.applications.some((x) => x.year === thisYear) && (
              <div>
                <Button variant="secondary" onClick={() => run(() => api.createArtistApplication(a.id))}>
                  + Søknad for julen {thisYear}
                </Button>
              </div>
            )}
          </div>

          <ArtistHistory artistId={a.id} version={JSON.stringify([a.contacts, a.applications])} />

          <ErrorText>{error}</ErrorText>
          <div className="flex flex-wrap items-center gap-2 border-t border-cream-200 pt-3">
            {mail && (
              <a href={`mailto:${mail}`} className="rounded-full bg-green-700 px-4 py-2 text-sm font-medium text-cream-50">
                Skriv e-post
              </a>
            )}
            {others.length > 0 && (
              <>
                <div className="w-52">
                  <Select aria-label="Slå sammen med" value={mergeInto} onChange={(e) => setMergeInto(e.target.value)}>
                    <option value="">Slå sammen med …</option>
                    {others.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <Button
                  variant="secondary"
                  disabled={!mergeInto}
                  onClick={() => {
                    const target = others.find((o) => o.id === Number(mergeInto))
                    if (!target || !confirm(`Flytte alt fra ${a.name} over på ${target.name}?`)) return
                    run(async () => {
                      await api.mergeArtist(a.id, target.id)
                      onOpen(target.id)
                    })
                  }}
                >
                  Slå sammen
                </Button>
              </>
            )}
            <Button
              variant="danger"
              className="ml-auto"
              onClick={() => {
                if (!confirm(`Slette ${a.name}, historikken og e-posten fra dem for godt?`)) return
                run(async () => {
                  await api.deleteArtist(a.id)
                  onOpen(null)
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
