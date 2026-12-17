import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { api, ApiError } from '../api/client'
import { useEvents } from '../context/EventContext'
import type { MatLayout } from '../types'
import { Button, Card, ErrorText, Input, Label, PageHeader, Select } from '../components/ui'
import { hasAdminAccess } from '../utils/roles'

let counter = 0
const fresh = () => `new-${++counter}`

// Setting up MatServ: the kitchens, the dishes (each made at one kitchen), and the serving stations with the dishes
// they offer, in the order they stand on the table. Saved all at once.
export default function MatServOppsett() {
  const { selectedEvent } = useEvents()
  const [layout, setLayout] = useState<MatLayout | null>(null)
  const [saved, setSaved] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const eventId = selectedEvent?.id
  useEffect(() => {
    if (!eventId) return
    api.matserv(eventId).then((d) => setLayout(d.layout)).catch(() => setError('Kunne ikke laste oppsettet.'))
  }, [eventId])

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!hasAdminAccess(selectedEvent.viewer_role)) return <Navigate to="/matserv" replace />
  if (!layout) return <ErrorText>{error}</ErrorText>

  const change = (next: MatLayout) => {
    setLayout(next)
    setSaved('')
  }

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      setLayout(await api.saveMatLayout(selectedEvent.id, layout))
      setSaved('Lagret.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Kunne ikke lagre.' : 'Kunne ikke lagre.')
    } finally {
      setBusy(false)
    }
  }

  const demo = async () => {
    setBusy(true)
    setError('')
    try {
      setLayout(await api.loadMatDemo(selectedEvent.id))
      setSaved('Eksemplet er lagt inn. Rett det slik det er hos dere.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke legge inn eksemplet.')
    } finally {
      setBusy(false)
    }
  }

  const dishName = (id: number | string) => layout.dishes.find((d) => d.id === id)?.name ?? '?'
  const empty = !layout.kitchens.length && !layout.dishes.length && !layout.stations.length

  const move = (list: (number | string)[], index: number, by: number) => {
    const next = [...list]
    const to = index + by
    if (to < 0 || to >= next.length) return next
    ;[next[index], next[to]] = [next[to], next[index]]
    return next
  }

  return (
    <div>
      <PageHeader
        title="MatServ: oppsett"
        subtitle="Kjøkken, retter og serveringssteder. Det dere setter opp her er det nettbrettene viser."
        action={
          <div className="flex items-center gap-3">
            {saved && <span className="text-sm text-green-800">{saved}</span>}
            <Button onClick={save} disabled={busy}>
              Lagre
            </Button>
          </div>
        }
      />
      <ErrorText>{error}</ErrorText>

      {empty && (
        <Card className="mb-6">
          <p className="mb-3 text-ink-700">
            Ingenting er satt opp ennå. Start fra et eksempel (Marmorsalen, Restauranten og to kjøkken) og rett det, eller bygg det selv under.
          </p>
          <Button variant="secondary" onClick={demo} disabled={busy}>
            Start fra eksemplet
          </Button>
        </Card>
      )}

      <Card className="mb-6">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-600">Kjøkken</h2>
        <ul className="flex max-w-lg flex-col gap-2">
          {layout.kitchens.map((k, i) => (
            <li key={k.id} className="flex gap-2">
              <Input
                value={k.name}
                maxLength={80}
                aria-label="Navn på kjøkken"
                onChange={(e) => change({ ...layout, kitchens: layout.kitchens.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
              />
              <Button
                variant="danger"
                className="!px-3"
                onClick={() => change({ ...layout, kitchens: layout.kitchens.filter((_, j) => j !== i), dishes: layout.dishes.filter((d) => d.kitchen !== k.id) })}
              >
                Fjern
              </Button>
            </li>
          ))}
        </ul>
        <Button variant="secondary" className="mt-3" onClick={() => change({ ...layout, kitchens: [...layout.kitchens, { id: fresh(), name: '' }] })}>
          Legg til kjøkken
        </Button>
      </Card>

      <Card className="mb-6">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-600">Retter</h2>
        <p className="mb-3 text-sm text-ink-600">Hver rett lages på ett kjøkken, og bestillingene går dit.</p>
        <ul className="flex max-w-2xl flex-col gap-2">
          {layout.dishes.map((d, i) => (
            <li key={d.id} className="flex gap-2">
              <Input
                value={d.name}
                maxLength={80}
                aria-label="Navn på rett"
                onChange={(e) => change({ ...layout, dishes: layout.dishes.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
              />
              <Select
                value={d.kitchen}
                aria-label={`Kjøkken for ${d.name}`}
                onChange={(e) =>
                  change({
                    ...layout,
                    dishes: layout.dishes.map((x, j) =>
                      j === i ? { ...x, kitchen: layout.kitchens.find((k) => String(k.id) === e.target.value)?.id ?? x.kitchen } : x,
                    ),
                  })
                }
                className="max-w-56"
              >
                {layout.kitchens.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name || '(uten navn)'}
                  </option>
                ))}
              </Select>
              <Button
                variant="danger"
                className="!px-3"
                onClick={() =>
                  change({
                    ...layout,
                    dishes: layout.dishes.filter((_, j) => j !== i),
                    stations: layout.stations.map((s) => ({ ...s, dishes: s.dishes.filter((x) => x !== d.id) })),
                  })
                }
              >
                Fjern
              </Button>
            </li>
          ))}
        </ul>
        <Button
          variant="secondary"
          className="mt-3"
          disabled={!layout.kitchens.length}
          onClick={() => change({ ...layout, dishes: [...layout.dishes, { id: fresh(), name: '', kitchen: layout.kitchens[0].id }] })}
        >
          Legg til rett
        </Button>
      </Card>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-600">Serveringssteder</h2>
        <Button variant="secondary" onClick={() => change({ ...layout, stations: [...layout.stations, { id: fresh(), name: '', dishes: [] }] })}>
          Legg til serveringssted
        </Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {layout.stations.map((s, i) => {
          const rest = layout.dishes.filter((d) => !s.dishes.includes(d.id))
          const setStation = (patch: Partial<typeof s>) =>
            change({ ...layout, stations: layout.stations.map((x, j) => (j === i ? { ...x, ...patch } : x)) })
          return (
            <Card key={s.id}>
              <div className="mb-3 flex gap-2">
                <div className="flex-1">
                  <Label>Navn</Label>
                  <Input value={s.name} maxLength={80} onChange={(e) => setStation({ name: e.target.value })} />
                </div>
                <Button
                  variant="danger"
                  className="mt-5 !px-3"
                  onClick={() => change({ ...layout, stations: layout.stations.filter((_, j) => j !== i) })}
                >
                  Fjern
                </Button>
              </div>
              <Label>Rekkefølge på bordet</Label>
              <ol className="mb-3 flex flex-col gap-1">
                {s.dishes.map((id, at) => (
                  <li key={id} className="flex items-center justify-between gap-2 rounded-lg bg-cream-50 px-3 py-1.5 text-sm">
                    <span>
                      {at + 1}. {dishName(id)}
                    </span>
                    <span className="flex gap-1">
                      <button aria-label="Flytt opp" className="px-1 text-ink-600" onClick={() => setStation({ dishes: move(s.dishes, at, -1) })}>
                        ↑
                      </button>
                      <button aria-label="Flytt ned" className="px-1 text-ink-600" onClick={() => setStation({ dishes: move(s.dishes, at, 1) })}>
                        ↓
                      </button>
                      <button
                        aria-label={`Fjern ${dishName(id)}`}
                        className="px-1 text-red-600"
                        onClick={() => setStation({ dishes: s.dishes.filter((x) => x !== id) })}
                      >
                        ✕
                      </button>
                    </span>
                  </li>
                ))}
              </ol>
              {rest.length > 0 && (
                <Select
                  value=""
                  aria-label={`Legg en rett til ${s.name || 'serveringsstedet'}`}
                  onChange={(e) => {
                    const dish = layout.dishes.find((d) => String(d.id) === e.target.value)
                    if (dish) setStation({ dishes: [...s.dishes, dish.id] })
                  }}
                >
                  <option value="">Legg til rett …</option>
                  {rest.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name || '(uten navn)'}
                    </option>
                  ))}
                </Select>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}
