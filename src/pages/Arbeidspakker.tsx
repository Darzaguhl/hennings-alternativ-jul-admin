import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useEvents } from '../context/EventContext'
import { api, ApiError } from '../api/client'
import type { LeaderGrid, Shift, Skill, WorkPackage } from '../types'
import WorkPackageCard from '../components/WorkPackageCard'
import WorkPackageForm from '../components/WorkPackageForm'
import { Button, Card, Drawer, ErrorText, PageHeader, Segmented, Select, SearchInput } from '../components/ui'
import { eventDayLabel } from '../utils/dates'
import { worksTheEvent } from '../utils/roles'

type Filter = 'all' | 'open' | 'in_progress' | 'done' | 'late' | 'unowned'

const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message || fallback : fallback)
const byTime = (a: Shift, b: Shift) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`)
const NO_AREA = 'Uten overområde'
const FILTERS: Filter[] = ['all', 'open', 'in_progress', 'done', 'late', 'unowned']

const matches = (pkg: WorkPackage, filter: Filter) =>
  filter === 'all' ||
  (filter === 'late' ? pkg.late : filter === 'unowned' ? pkg.unowned && pkg.status !== 'done' : pkg.status === filter)

// Arbeidspakker: the practical jobs that are part of the vakter (rigging, setting up, taking down), done by the
// volunteers on an oppgave and led by its leader. A package can run over several vakter. Admins and Koordinator
// manage all of them; a leader manages the ones on their own oppgave and ticks off the tasks.
export default function Arbeidspakker() {
  const { selectedEvent, events } = useEvents()
  const role = selectedEvent?.viewer_role
  const isAdmin = role === 'owner' || role === 'admin'
  const isStaff = worksTheEvent(role)
  const eventId = selectedEvent?.id

  const [packages, setPackages] = useState<WorkPackage[] | null>(null)
  const [shifts, setShifts] = useState<Shift[]>([])
  const [skills, setSkills] = useState<Skill[]>([])
  const [grid, setGrid] = useState<LeaderGrid | null>(null)
  const [error, setError] = useState('')
  // «?status=late» and «?vakt=ID» open the page already filtered (the links on Oversikt).
  const [params] = useSearchParams()
  const [shiftFilter, setShiftFilter] = useState(params.get('vakt') ?? '')
  const [filter, setFilter] = useState<Filter>(FILTERS.find((f) => f === params.get('status')) ?? 'all')
  const [search, setSearch] = useState('')
  const [form, setForm] = useState<{ pkg: WorkPackage | null } | null>(null)
  const [copyFrom, setCopyFrom] = useState('')
  const [copyResult, setCopyResult] = useState('')

  const load = useCallback(() => {
    if (eventId === undefined) return
    Promise.all([api.workPackages(eventId), api.shifts(eventId), api.skills(), api.leaderGrid(eventId).catch(() => null)])
      .then(([p, s, sk, g]) => {
        setPackages(p)
        setShifts([...s].sort(byTime))
        setSkills(sk)
        setGrid(g)
      })
      .catch((err) => setError(message(err, 'Kunne ikke laste arbeidspakkene.')))
  }, [eventId])

  // A different event starts with no vakt chosen; the first load keeps what the link asked for.
  const loadedFor = useRef<number | undefined>(undefined)
  useEffect(() => {
    setPackages(null)
    if (loadedFor.current !== undefined && loadedFor.current !== eventId) setShiftFilter('')
    loadedFor.current = eventId
    load()
  }, [load, eventId])

  // Which oppgaver a leader may make packages for: the ones they lead somewhere. Staff: any, and the whole vakt.
  const allowedSkills = useMemo(() => {
    if (isStaff) return null
    const me = grid?.leaders.find((l) => l.me)?.id
    return new Set((grid?.oppgaver ?? []).filter((o) => o.cells.some((c) => c?.leaders.some((l) => l.id === me))).map((o) => o.skill.id))
  }, [isStaff, grid])

  const leaders = useMemo(() => (grid?.leaders ?? []).map((l) => ({ id: l.id, name: l.name })), [grid])
  const areas = useMemo(() => [...new Set((packages ?? []).map((p) => p.area).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nb')), [packages])

  const counts = useMemo(() => {
    const all = packages ?? []
    const n = (f: Filter) => all.filter((p) => matches(p, f)).length
    return { all: n('all'), open: n('open'), in_progress: n('in_progress'), done: n('done'), late: n('late'), unowned: n('unowned') }
  }, [packages])

  const shown = useMemo(() => {
    const text = search.trim().toLowerCase()
    return (packages ?? []).filter(
      (p) =>
        matches(p, filter) &&
        (!shiftFilter || p.shifts.some((s) => String(s.id) === shiftFilter)) &&
        (!text || `${p.title} ${p.area} ${p.skill_name ?? ''} ${p.description}`.toLowerCase().includes(text)),
    )
  }, [packages, filter, shiftFilter, search])

  const groups = useMemo(() => {
    const map = new Map<string, WorkPackage[]>()
    for (const p of shown) map.set(p.area || NO_AREA, [...(map.get(p.area || NO_AREA) ?? []), p])
    return [...map.entries()].sort(([a], [b]) => (a === NO_AREA ? 1 : b === NO_AREA ? -1 : a.localeCompare(b, 'nb')))
  }, [shown])

  const replace = (pkg: WorkPackage) =>
    setPackages((prev) => (prev ?? []).map((p) => (p.id === pkg.id ? pkg : p)))

  const saved = (pkg: WorkPackage) => {
    setPackages((prev) => {
      const list = prev ?? []
      return list.some((p) => p.id === pkg.id) ? list.map((p) => (p.id === pkg.id ? pkg : p)) : [...list, pkg]
    })
    setForm(null)
  }

  const copy = async () => {
    if (eventId === undefined || !copyFrom) return
    const from = events.find((e) => String(e.id) === copyFrom)
    if (!confirm(`Kopiere arbeidspakkene fra «${from?.title}» til dette arrangementet? De legges på vakter med samme navn, uten avkryssinger og uten ansvarlig.`)) return
    setError('')
    setCopyResult('')
    try {
      const done = await api.copyWorkPackages(eventId, Number(copyFrom))
      setCopyResult(
        `Kopierte ${done.copied} ${done.copied === 1 ? 'arbeidspakke' : 'arbeidspakker'}` +
          (done.skipped ? `. ${done.skipped} ble hoppet over: fant ikke en vakt med samme navn, eller de fantes fra før.` : '.'),
      )
      load()
    } catch (err) {
      setError(message(err, 'Kunne ikke kopiere.'))
    }
  }

  if (!selectedEvent) return <p className="text-ink-600">Velg et arrangement først.</p>
  const others = events.filter((e) => e.id !== selectedEvent.id)
  const canMake = isStaff || (allowedSkills?.size ?? 0) > 0

  return (
    <div>
      <PageHeader
        title="Arbeidspakker"
        subtitle="Praktiske jobber som er en del av vaktene: hvem gjør hva, i hvilken rekkefølge"
        action={canMake ? <Button onClick={() => setForm({ pkg: null })}>+ Ny arbeidspakke</Button> : undefined}
      />
      <ErrorText>{error}</ErrorText>

      {packages === null ? (
        <p className="text-ink-600">Laster …</p>
      ) : (
        <>
          <Card className="mb-4 !p-3">
            <p className="text-sm text-ink-600">
              En arbeidspakke er en jobb som hører til vaktene, for eksempel «Opprigg av matservering». Den gjøres av de som er på en oppgave,
              og lederen deres følger den opp. Den kan gå over flere vakter, også forberedelsesdager, og består av deloppgaver som krysses av.
            </p>
          </Card>

          {packages.length > 0 && (
            <div className="mb-4 flex flex-col gap-3">
              <div className="overflow-x-auto">
                <Segmented
                  label="Vis"
                  value={filter}
                  onChange={setFilter}
                  options={[
                    { value: 'all', label: `Alle ${counts.all}` },
                    { value: 'open', label: `Åpne ${counts.open}` },
                    { value: 'in_progress', label: `Under arbeid ${counts.in_progress}` },
                    { value: 'done', label: `Ferdige ${counts.done}` },
                    { value: 'late', label: `Forsinket ${counts.late}` },
                    { value: 'unowned', label: `Uten ansvarlig ${counts.unowned}` },
                  ]}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="min-w-[12rem] flex-1">
                  <SearchInput aria-label="Søk" placeholder="Søk i arbeidspakker …" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <div className="w-full sm:w-64">
                  <Select aria-label="Vakt" value={shiftFilter} onChange={(e) => setShiftFilter(e.target.value)}>
                    <option value="">Alle vakter</option>
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} · {eventDayLabel(s.date)}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            </div>
          )}

          {packages.length === 0 ? (
            <Card>
              <p className="text-sm text-ink-600">
                {canMake ? 'Ingen arbeidspakker er laget for dette arrangementet ennå.' : 'Du har ingen arbeidspakker på oppgavene du leder ennå.'}
              </p>
            </Card>
          ) : shown.length === 0 ? (
            <p className="text-sm text-ink-600">Ingen arbeidspakker passer med valget.</p>
          ) : (
            <div className="flex flex-col gap-6">
              {groups.map(([area, list]) => (
                <section key={area} aria-label={area}>
                  <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">{area}</h2>
                  <div className="flex flex-col gap-2">
                    {list.map((pkg) => (
                      <WorkPackageCard
                        key={pkg.id}
                        pkg={pkg}
                        shifts={shifts}
                        onChanged={replace}
                        onDeleted={(id) => setPackages((prev) => (prev ?? []).filter((p) => p.id !== id))}
                        onEdit={(p) => setForm({ pkg: p })}
                        onError={setError}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {isAdmin && others.length > 0 && (
            <Card className="mt-8 !p-4">
              <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-ink-600">Kopier fra et tidligere arrangement</h2>
              <p className="mb-3 text-sm text-ink-600">
                Samme jobber kommer igjen hvert år. Pakkene og deloppgavene legges på vakter med samme navn, uten avkryssinger og uten ansvarlig.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-64">
                  <Select aria-label="Arrangement å kopiere fra" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
                    <option value="">Velg arrangement</option>
                    {others.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.title}
                      </option>
                    ))}
                  </Select>
                </div>
                <Button variant="secondary" onClick={copy} disabled={!copyFrom}>
                  Kopier
                </Button>
              </div>
              {copyResult && <p className="mt-2 text-sm text-green-800">{copyResult}</p>}
            </Card>
          )}
        </>
      )}

      {form && (
        <Drawer title={form.pkg ? 'Rediger arbeidspakke' : 'Ny arbeidspakke'} onClose={() => setForm(null)}>
          <WorkPackageForm
            key={form.pkg?.id ?? 'new'}
            pkg={form.pkg}
            shifts={shifts}
            skills={skills}
            allowedSkills={allowedSkills}
            leaders={leaders}
            areas={areas}
            defaultShift={shiftFilter ? Number(shiftFilter) : null}
            onSaved={saved}
            onCancel={() => setForm(null)}
          />
        </Drawer>
      )}
    </div>
  )
}
