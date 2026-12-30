import { Fragment, useEffect, useMemo, useState } from 'react'
import { useEvents } from '../context/EventContext'
import { api } from '../api/client'
import type { CrmSummary, Donor, ForecastRow, GuestCount, PipelineView, PlanLine, PlanOutcome } from '../types'
import { Badge, Button, Card, Drawer, ErrorText, Input, Menu, PageHeader, Select, SearchInput } from '../components/ui'
import AddLineForm from '../components/matplan/AddLineForm'
import GuestsPanel from '../components/matplan/GuestsPanel'
import ImportPanel from '../components/matplan/ImportPanel'
import LineDrawer from '../components/matplan/LineDrawer'
import ReceiveForm from '../components/matplan/ReceiveForm'
import { isGiver } from '../utils/donors'
import {
  ACTION_ICON,
  canApply,
  isClosed,
  isOver,
  kr,
  message,
  OUTCOME_LABEL,
  PIPELINE_HINT,
  PIPELINE_LABEL,
  shortDate,
  STATUS_LABEL,
  STATUS_TONE,
  trim,
  upcomingYear,
  when,
} from '../components/matplan/shared'
import { hasAdminAccess } from '../utils/roles'

type Panel = 'import' | 'guests' | 'add' | null

const categoryOf = (l: PlanLine) => l.category || 'Uten kategori'

// The yearly food plan: who gives what, how much, and how far it has come. One list, with the next step as a
// button on the row; the suggested amounts and guest numbers come out only when planning. Admin-only.
export default function Matplan() {
  const { selectedEvent } = useEvents()
  const isAdmin = hasAdminAccess(selectedEvent?.viewer_role)

  const [summary, setSummary] = useState<CrmSummary | null>(null)
  const [year, setYear] = useState<number | null>(null)
  // Planning shows the suggested amounts and what goes with them. `cameFrom` is the year to return to.
  const [planning, setPlanning] = useState(false)
  const [cameFrom, setCameFrom] = useState<number | null>(null)
  const [onlyMissing, setOnlyMissing] = useState(false)
  const [lines, setLines] = useState<PlanLine[]>([])
  const [forecast, setForecast] = useState<ForecastRow[]>([])
  const [guests, setGuests] = useState<GuestCount[]>([])
  const [donors, setDonors] = useState<Donor[]>([])
  const [loadedYear, setLoadedYear] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState('')
  // One of the working lists (hentes i dag, mangler neste steg ...): the server works out which lines are on it.
  const [list, setList] = useState<PipelineView | null>(null)
  const [listIds, setListIds] = useState<Set<number> | null>(null)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [panel, setPanel] = useState<Panel>(null)
  // The line being edited, and the order to step through: fixed when the
  // panel opens, so a line that stops matching the filter doesn't jump away.
  const [editing, setEditing] = useState<{ id: number; order: number[] } | null>(null)
  const [expectedInput, setExpectedInput] = useState('')
  const [expectedGuests, setExpectedGuests] = useState<number | undefined>(undefined)
  // The guest figure the suggestions on screen were calculated with.
  const [forecastGuests, setForecastGuests] = useState<number | undefined>(undefined)
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null)

  const reload = () => setReloadKey((k) => k + 1)

  // The row that is asking how much came, and what rows marked «Mottatt» here were before, for «Angre».
  const [receiving, setReceiving] = useState<number | null>(null)
  const [undo, setUndo] = useState<Record<number, Pick<PlanLine, 'status' | 'quantity_received'>>>({})
  const forgetReceiving = () => {
    setReceiving(null)
    setUndo({})
  }

  const showAll = () => {
    forgetReceiving()
    setList(null)
    setSearch('')
    setOnlyMissing(false)
  }

  // Which list is chosen is cleared together with its ids, so another list never shows the last one's lines.
  const chooseList = (v: PipelineView | null) => {
    forgetReceiving()
    setList(v)
    setListIds(null)
  }

  const chooseYear = (y: number) => {
    forgetReceiving()
    setYear(y)
    setPlanning(false)
    setOnlyMissing(false)
    setList(null)
    setEditing(null)
    setInfo('')
  }

  useEffect(() => {
    if (!isAdmin || year !== null) return
    api
      .crmSummary()
      .then((s) => {
        const first = s.years.length ? s.year : new Date().getFullYear()
        setYear(first)
      })
      .catch((err) => setError(message(err, 'Kunne ikke laste matplanen.')))
  }, [isAdmin, year])

  useEffect(() => {
    if (!isAdmin || year === null) return
    let cancelled = false
    Promise.all([api.planLines({ year }), api.crmForecast(year, expectedGuests), api.guestCounts(year), api.crmSummary(year), api.donors()])
      .then(([l, f, g, s, d]) => {
        if (cancelled) return
        setLines(l)
        setForecast(f.items)
        setForecastGuests(expectedGuests)
        setGuests(g)
        setSummary(s)
        setDonors(d.filter(isGiver))
        setLoadedYear(year)
      })
      .catch((err) => !cancelled && setError(message(err, 'Kunne ikke laste matplanen.')))
    return () => {
      cancelled = true
    }
  }, [isAdmin, year, expectedGuests, reloadKey])

  useEffect(() => {
    if (!isAdmin || year === null || list === null) return setListIds(null)
    let cancelled = false
    api
      .planLines({ year, view: list })
      .then((rows) => !cancelled && setListIds(new Set(rows.map((r) => r.id))))
      .catch((err) => !cancelled && setError(message(err, 'Kunne ikke laste listen.')))
    return () => {
      cancelled = true
    }
  }, [isAdmin, year, list, reloadKey, lines])

  const years = useMemo(() => {
    const set = new Set<number>(summary?.years ?? [])
    const base = new Date().getFullYear()
    set.add(base)
    set.add(base + 1)
    if (summary?.years.length) set.add(Math.max(...summary.years) + 1)
    return [...set].sort((a, b) => b - a)
  }, [summary])

  const suggestionByItem = useMemo(() => new Map(forecast.map((f) => [f.item, f])), [forecast])
  const linesPerItem = useMemo(() => {
    const m = new Map<number, number>()
    lines.forEach((l) => m.set(l.item, (m.get(l.item) ?? 0) + 1))
    return m
  }, [lines])
  const unplanned = forecast.filter((f) => !linesPerItem.has(f.item) && f.action !== 'drop')

  const sorted = useMemo(
    () => [...lines].sort((a, b) => categoryOf(a).localeCompare(categoryOf(b), 'no') || a.item_name.localeCompare(b.item_name, 'no')),
    [lines],
  )
  const thisYear = new Date().getFullYear()
  const over = year !== null && isOver(year)
  const unconfirmed = (l: PlanLine) => l.status === 'planned' || l.status === 'asked' || l.status === 'discussing'
  // What is still missing depends on where the year stands: an answer, the goods, or how it went.
  const isMissing = (l: PlanLine) => {
    if (isClosed(l.status)) return false
    if (planning) return unconfirmed(l)
    return over ? !l.outcome : l.status !== 'delivered'
  }
  const applicable = (l: PlanLine) => canApply(l, suggestionByItem.get(l.item), linesPerItem.get(l.item) ?? 0)
  const matches = (l: PlanLine) => {
    const q = search.trim().toLowerCase()
    if (q && !`${l.item_name} ${l.donor_name ?? ''}`.toLowerCase().includes(q)) return false
    const justReceived = l.id in undo
    if (list && !justReceived && (!listIds || !listIds.has(l.id))) return false
    return justReceived || !onlyMissing || isMissing(l)
  }
  const visible = sorted.filter(matches)
  const categories = [...new Set(visible.map(categoryOf))]
  // Suggestions are per item: show each once, on the item's first line.
  const firstOfItem = new Set<number>()
  const seen = new Set<number>()
  sorted.forEach((l) => {
    if (!seen.has(l.item)) firstOfItem.add(l.id)
    seen.add(l.item)
  })
  const toApply = visible.filter(applicable)
  // Suggestions still being recalculated for a new guest figure must not be applied.
  const forecastStale = forecastGuests !== expectedGuests
  const editingLine = editing && lines.find((l) => l.id === editing.id)

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!isAdmin) return <p className="text-ink-600">Kun admin har tilgang til matplanen.</p>

  const patchLine = async (id: number, patch: Record<string, unknown>) => {
    setError('')
    try {
      const updated = await api.updatePlanLine(id, patch)
      setLines((prev) => prev.map((l) => (l.id === id ? updated : l)))
      api.crmSummary(year ?? undefined).then(setSummary).catch(() => {})
      return true
    } catch (err) {
      setError(message(err, 'Kunne ikke lagre endringen.'))
      reload() // show what the server actually has
      return false
    }
  }

  const receive = async (line: PlanLine, quantity: string | null) => {
    setReceiving(null)
    const before = { status: line.status, quantity_received: line.quantity_received }
    if (await patchLine(line.id, { status: 'delivered', quantity_received: quantity })) {
      setUndo((prev) => ({ ...prev, [line.id]: before }))
    }
  }

  const undoReceive = async (id: number) => {
    if (!(await patchLine(id, { ...undo[id] }))) return
    setUndo((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
  }

  const deleteLine = async (line: PlanLine) => {
    if (!confirm(`Slette linjen for ${line.item_name}?`)) return
    try {
      await api.deletePlanLine(line.id)
      setEditing(null)
      reload()
    } catch (err) {
      setError(message(err, 'Kunne ikke slette linjen.'))
    }
  }

  const applyAll = async () => {
    if (
      !confirm(
        `Sette «ønsket» til forslaget på ${toApply.length} linjer som ikke er bekreftet ennå? Tallene som står der nå blir overskrevet.`,
      )
    )
      return
    setError('')
    setInfo('')
    setBulk({ done: 0, total: toApply.length })
    let done = 0
    try {
      // One at a time: gentle on the server, and a failure stops cleanly.
      for (const line of toApply) {
        setBulk({ done, total: toApply.length })
        const suggestion = suggestionByItem.get(line.item)
        if (suggestion) await api.updatePlanLine(line.id, { quantity_requested: String(suggestion.suggested_quantity) })
        done += 1
      }
      setInfo(`Brukte forslaget på ${done} linjer.`)
    } catch (err) {
      setError(`${message(err, 'Noe gikk galt.')} (${done} av ${toApply.length} ble oppdatert.)`)
    } finally {
      setBulk(null)
      reload()
    }
  }

  const planYear = async () => {
    if (year === null) return
    setError('')
    setInfo('')
    try {
      const r = await api.crmPlanYear(year, expectedGuests)
      setInfo(
        r.created === 0
          ? 'Ingen nye linjer: alt fra tidligere år er allerede planlagt.'
          : `Opprettet ${r.created} linjer for ${year}${r.skipped_dropped ? ` (${r.skipped_dropped} droppet utelatt)` : ''}.`,
      )
      reload()
    } catch (err) {
      setError(message(err, 'Kunne ikke planlegge året.'))
    }
  }

  const target = Math.max(year ?? 0, upcomingYear())
  const startPlanning = () => {
    setCameFrom(year)
    if (target !== year) chooseYear(target)
    setPlanning(true)
  }
  const stopPlanning = () => {
    if (cameFrom !== null && cameFrom !== year) chooseYear(cameFrom)
    setPlanning(false)
    setCameFrom(null)
  }

  const step = (delta: 1 | -1) => {
    if (!editing) return
    const next = editing.order[editing.order.indexOf(editing.id) + delta]
    if (next === undefined) return
    setError('')
    setEditing({ ...editing, id: next })
  }

  const confirmedCount = (summary?.by_status.confirmed ?? 0) + (summary?.by_status.pickup_booked ?? 0) + (summary?.by_status.delivered ?? 0)
  const loading = loadedYear !== year

  const columns = ['Matvare', 'Giver', 'Mengde', ...(planning ? ['Forslag'] : []), 'Status', ...(over ? ['Hvordan gikk det?'] : []), '']

  // One button for what happens next: an unconfirmed line is confirmed, a confirmed one received.
  const nextStep = (l: PlanLine) => {
    if (isClosed(l.status)) return null
    const today = () => new Date().toLocaleDateString('sv-SE')
    const button = (label: string, onPress: () => void) => (
      <Button
        variant="secondary"
        className="!px-3 !py-1 !text-xs"
        aria-label={`${label}: ${l.item_name}`}
        onClick={(e) => {
          e.stopPropagation()
          onPress()
        }}
      >
        {label}
      </Button>
    )
    const action = (label: string, patch: Record<string, unknown>) => button(label, () => patchLine(l.id, patch))
    if (l.status === 'delivered') {
      const follow =
        list === 'to_thank' && !l.thanked_on
          ? action('Takket', { thanked_on: today() })
          : list === 'to_account' && !l.accounted_on
            ? action('Bokført', { accounted_on: today() })
            : null
      if (!(l.id in undo)) return follow
      return (
        <span className="flex items-center justify-end gap-2">
          <button
            className="text-xs font-medium text-green-800 underline"
            aria-label={`Angre: ${l.item_name}`}
            onClick={(e) => {
              e.stopPropagation()
              undoReceive(l.id)
            }}
          >
            Angre
          </button>
          {follow}
        </span>
      )
    }
    if (l.year < thisYear) return null
    if (unconfirmed(l)) return action('Bekreft', { status: 'confirmed' })
    // The question comes on its own line under the row, so the table doesn't grow wider.
    return button('Mottatt', () => setReceiving(receiving === l.id ? null : l.id))
  }

  // The best figure there is, saying which one it is.
  const amount = (l: PlanLine) => {
    const [value, kind] =
      l.quantity_received !== null
        ? [l.quantity_received, 'mottatt']
        : l.quantity_confirmed !== null
          ? [l.quantity_confirmed, 'bekreftet']
          : [l.quantity_requested, 'ønsket']
    if (value === null) return <span className="text-ink-400">—</span>
    return (
      <>
        {trim(value)} <span className="text-xs text-ink-400">{kind}</span>
      </>
    )
  }

  // Under the status, only what there is to say: the next thing to do, or when it is picked up.
  const note = (l: PlanLine) => {
    if (l.status === 'delivered' || isClosed(l.status)) return ''
    return [
      l.next_action,
      l.next_action_on && shortDate(l.next_action_on),
      l.pickup_from && `henting ${when(l.pickup_from)}`,
      l.pickup_driver,
      l.needs_cold && 'kjøling',
    ]
      .filter(Boolean)
      .join(' · ')
  }

  const cells = (l: PlanLine) => {
    const s = planning && firstOfItem.has(l.id) ? suggestionByItem.get(l.item) : undefined
    return (
      <>
        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{amount(l)}</td>
        {planning && (
          <td className="px-3 py-2">
            {s ? (
              <span className="flex items-center gap-2" title={s.reasons.join(' · ')}>
                <span className="tabular-nums">
                  {ACTION_ICON[s.action]} {s.action === 'drop' ? 'Dropp?' : `${trim(s.suggested_quantity)} ${s.unit}`}
                  {(linesPerItem.get(l.item) ?? 0) > 1 && <span className="ml-1 text-xs text-ink-400">samlet</span>}
                </span>
                {applicable(l) && (
                  <button
                    className="text-xs font-medium text-green-800 underline disabled:opacity-40"
                    disabled={forecastStale}
                    onClick={(e) => {
                      e.stopPropagation()
                      patchLine(l.id, { quantity_requested: String(s.suggested_quantity) })
                    }}
                  >
                    Bruk
                  </button>
                )}
              </span>
            ) : (
              <span className="text-ink-400">—</span>
            )}
          </td>
        )}
        <td className="px-3 py-2">
          <Badge tone={STATUS_TONE[l.status]}>{l.status === 'declined' ? 'Takket nei' : STATUS_LABEL[l.status]}</Badge>
          {note(l) && (
            <p className="mt-0.5 w-fit max-w-[14rem] truncate text-xs text-ink-600" title={note(l)}>
              {note(l)}
            </p>
          )}
        </td>
        {over && (
          <td className="px-3 py-2">
            {isClosed(l.status) ? (
              <span className="text-ink-400">—</span>
            ) : (
              <span className="flex items-center gap-2">
                <select
                  aria-label={`Hvordan gikk det: ${l.item_name}`}
                  className="rounded-lg border border-cream-200 bg-white px-2 py-1 text-sm text-ink-900"
                  value={l.outcome}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => patchLine(l.id, { outcome: e.target.value })}
                >
                  {(Object.keys(OUTCOME_LABEL) as PlanOutcome[]).map((o) => (
                    <option key={o} value={o}>
                      {OUTCOME_LABEL[o]}
                    </option>
                  ))}
                </select>
                {l.outcome_source === 'imported' && (
                  <button
                    className="text-xs font-medium text-gold-600 underline"
                    title="Gjettet fra gamle kommentarer"
                    onClick={(e) => {
                      e.stopPropagation()
                      patchLine(l.id, { outcome: l.outcome })
                    }}
                  >
                    Stemmer
                  </button>
                )}
              </span>
            )}
          </td>
        )}
        <td className="px-3 py-2 text-right">{nextStep(l)}</td>
      </>
    )
  }

  return (
    <>
    {bulk && (
      // Covers the whole window while many lines are updated, so nothing can
      // be edited underneath and then overwritten.
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-green-900/30" role="alert">
        <p className="rounded-xl bg-white px-6 py-4 text-sm font-medium text-ink-900 shadow-lg">
          Oppdaterer {Math.min(bulk.done + 1, bulk.total)} av {bulk.total} …
        </p>
      </div>
    )}
    <div inert={!!bulk}>
      <PageHeader
        title="Matplan"
        subtitle="Mat og drikke år for år. Kun admin."
        action={
          <div className="flex items-center gap-2">
            <div className="w-28">
              <Select
                aria-label="År"
                value={year ?? ''}
                onChange={(e) => {
                  setCameFrom(null)
                  chooseYear(Number(e.target.value))
                }}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </div>
            {!planning && year !== null && (
              <Button variant="secondary" onClick={startPlanning}>
                Planlegg {target}
              </Button>
            )}
            <Menu
              label="Mer"
              items={[
                { label: 'Legg til linje', onSelect: () => setPanel('add') },
                { label: 'Importer fra Excel', onSelect: () => setPanel('import') },
              ]}
            />
          </div>
        }
      />

      {summary && !loading && (
        <p className="mb-3 text-sm text-ink-600">
          {summary.lines} linjer · {confirmedCount} bekreftet · {summary.by_status.delivered ?? 0} mottatt
          {planning && ` · anslått ${kr(summary.estimated_cost)}`}
          {planning && summary.unpriced_purchase_lines > 0 && ` (${summary.unpriced_purchase_lines} kjøp uten pris)`}
          {planning && summary.guests ? ` · ${summary.guests} gjester` : ''}
        </p>
      )}

      {planning && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-gold-500/10 px-4 py-3">
          <p className="mr-auto text-sm font-semibold text-ink-900">Planlegger julen {year}</p>
          <div className="w-44">
            <Input
              aria-label="Forventede gjester"
              inputMode="numeric"
              placeholder="Forventede gjester"
              value={expectedInput}
              onChange={(e) => setExpectedInput(e.target.value)}
              onBlur={() => setExpectedGuests(Number(expectedInput) > 0 ? Number(expectedInput) : undefined)}
            />
          </div>
          {!loading && toApply.length > 0 && (
            <Button variant="secondary" disabled={!!bulk || forecastStale} onClick={applyAll}>
              Bruk alle forslag ({toApply.length})
            </Button>
          )}
          <Button variant="secondary" onClick={() => setPanel('guests')}>
            Gjester per dag
          </Button>
          <Button onClick={stopPlanning}>Ferdig</Button>
        </div>
      )}

      {summary && !loading && (Object.keys(PIPELINE_LABEL) as PipelineView[]).some((v) => (summary.pipeline?.[v] ?? 0) > 0 || list === v) && (
        <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Arbeidslister">
          <button
            aria-pressed={list === null}
            onClick={() => chooseList(null)}
            className={`rounded-full border px-3 py-1 text-sm font-medium transition-colors ${
              list === null ? 'border-green-800 bg-green-800 text-cream-50' : 'border-cream-200 bg-white text-ink-900 hover:bg-cream-50'
            }`}
          >
            Alle linjer · {summary.lines}
          </button>
          {(Object.keys(PIPELINE_LABEL) as PipelineView[])
            .filter((v) => (summary.pipeline?.[v] ?? 0) > 0 || list === v)
            .map((v) => (
              <button
                key={v}
                aria-pressed={list === v}
                title={PIPELINE_HINT[v]}
                onClick={() => chooseList(list === v ? null : v)}
                className={`rounded-full border px-3 py-1 text-sm font-medium transition-colors ${
                  list === v
                    ? 'border-green-800 bg-green-800 text-cream-50'
                    : 'border-gold-500 bg-gold-500/10 text-ink-900 hover:bg-gold-500/20'
                }`}
              >
                {PIPELINE_LABEL[v]} · {summary.pipeline?.[v] ?? 0}
              </button>
            ))}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="w-64">
          <SearchInput aria-label="Søk" placeholder="Søk matvare eller giver" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm text-ink-900">
          <input type="checkbox" checked={onlyMissing} onChange={(e) => {
              forgetReceiving()
              setOnlyMissing(e.target.checked)
            }} />
          Vis bare det som mangler
        </label>
        {categories.length > 1 && (
          <button
            className="ml-auto text-sm text-ink-600 underline"
            onClick={() => setCollapsed(collapsed.size ? new Set() : new Set(categories))}
          >
            {collapsed.size ? 'Vis alle kategorier' : 'Skjul alle kategorier'}
          </button>
        )}
      </div>

      <div className="mb-2">
        <ErrorText>{error}</ErrorText>
        {info && <p className="text-sm text-green-800">{info}</p>}
      </div>

      {planning && !loading && lines.length > 0 && unplanned.length > 0 && (
        <p className="mb-3 rounded-lg bg-gold-500/10 px-4 py-2 text-sm text-ink-900">
          {unplanned.length} {unplanned.length === 1 ? 'vare' : 'varer'} fra tidligere år er ikke planlagt for {year}.{' '}
          <button className="font-medium text-green-800 underline" onClick={planYear}>
            Legg dem til
          </button>
        </p>
      )}

      {loading || (list && !listIds && !error) ? (
        <p className="text-ink-600">Laster …</p>
      ) : lines.length === 0 ? (
        <Card>
          <p className="mb-3 text-ink-600">Ingen linjer for {year} ennå.</p>
          {summary && summary.years.length === 0 ? (
            <Button onClick={() => setPanel('import')}>Importer fra Excel</Button>
          ) : (
            <Button onClick={planYear}>Planlegg {year} fra tidligere år</Button>
          )}
        </Card>
      ) : visible.length === 0 ? (
        <Card>
          <p className="mb-3 text-ink-600">
            {list && !search.trim() && !onlyMissing ? `Ingenting igjen på «${PIPELINE_LABEL[list]}».` : 'Ingen linjer matcher.'}
          </p>
          <Button variant="secondary" onClick={showAll}>
            Vis alle linjer
          </Button>
        </Card>
      ) : (
        <Card className="overflow-x-auto !p-0">
          <table className="w-full text-sm text-ink-900">
            <thead>
              <tr className="border-b border-cream-200 text-xs uppercase tracking-wide text-ink-600">
                {columns.map((c) => (
                  <th
                    key={c}
                    className={`px-3 py-3 font-semibold ${c === 'Mengde' ? 'text-right' : 'text-left'} ${c === 'Giver' ? 'hidden lg:table-cell' : ''}`}
                  >
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {categories.map((category) => {
                const rows = visible.filter((l) => categoryOf(l) === category)
                const closed = collapsed.has(category)
                return (
                  <Fragment key={category}>
                    <tr className="border-b border-cream-200 bg-cream-100">
                      <td colSpan={columns.length} className="px-3 py-2">
                        <button
                          aria-expanded={!closed}
                          className="text-xs font-semibold uppercase tracking-wide text-ink-600"
                          onClick={() => {
                            const next = new Set(collapsed)
                            if (closed) next.delete(category)
                            else next.add(category)
                            setCollapsed(next)
                          }}
                        >
                          {closed ? '▸' : '▾'} {category} ({rows.length})
                        </button>
                      </td>
                    </tr>
                    {!closed &&
                      rows.map((l) => (
                        <Fragment key={l.id}>
                          <tr
                            className={`cursor-pointer border-b border-cream-200 last:border-0 hover:bg-cream-50 ${l.status === 'cancelled' ? 'opacity-50' : ''}`}
                            onClick={() => {
                              setError('')
                              setEditing({ id: l.id, order: visible.map((v) => v.id) })
                            }}
                          >
                            <td className="px-3 py-2">
                              <button className="text-left font-medium">{l.item_name}</button>
                              {l.unit && <span className="ml-1 text-xs text-ink-400">({l.unit})</span>}
                              {/* A narrow window has no room for its own column. */}
                              {l.donor_name && <span className="block text-xs text-ink-600 lg:hidden">{l.donor_name}</span>}
                            </td>
                            <td className="hidden px-3 py-2 text-ink-600 lg:table-cell">
                              {l.donor_name ?? '—'}
                              {l.via_donor_name && <span className="text-xs text-ink-400"> via {l.via_donor_name}</span>}
                            </td>
                            {cells(l)}
                          </tr>
                          {receiving === l.id && l.status !== 'delivered' && (
                            <tr className="border-b border-cream-200 bg-cream-50">
                              <td colSpan={columns.length} className="px-3 py-2">
                                <ReceiveForm line={l} onSave={(quantity) => receive(l, quantity)} onCancel={() => setReceiving(null)} />
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      ))}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </Card>
      )}

      {editing && editingLine && (
        <LineDrawer
          key={editingLine.id}
          line={editingLine}
          planning={planning}
          over={over}
          suggestion={suggestionByItem.get(editingLine.item)}
          linesForItem={linesPerItem.get(editingLine.item) ?? 1}
          donors={donors}
          error={error}
          forecastStale={forecastStale}
          position={{ index: editing.order.indexOf(editing.id), total: editing.order.length }}
          onStep={step}
          onPatch={patchLine}
          onPlanChanged={reload}
          onDelete={deleteLine}
          onClose={() => setEditing(null)}
        />
      )}

      {panel && year !== null && (
        <Drawer
          title={panel === 'import' ? 'Importer fra Excel' : panel === 'guests' ? `Gjester ${year}` : `Ny linje ${year}`}
          onClose={() => setPanel(null)}
        >
          {panel === 'import' && <ImportPanel onImported={reload} />}
          {panel === 'guests' && <GuestsPanel year={year} guests={guests} onChanged={reload} />}
          {panel === 'add' && (
            <AddLineForm
              year={year}
              donors={donors}
              onAdded={() => {
                setPanel(null)
                reload()
              }}
            />
          )}
        </Drawer>
      )}
    </div>
    </>
  )
}
