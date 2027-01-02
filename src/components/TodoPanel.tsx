import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import type { Todo, TodoItem, TodoVakt } from '../types'
import { eventDayLabel } from '../utils/dates'
import { standingText, standingTone } from '../utils/staffing'
import { Badge, Card } from './ui'

const REFRESH_MS = 60_000

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const vaktLink = (vakt: number | null) => (vakt ? `/planlegging?vakt=${vakt}` : '/planlegging')

// What each kind of item says and where it is dealt with.
const ITEM: Record<TodoItem['key'], (i: TodoItem) => { text: string; to: string; action: string }> = {
  cancel_requests: (i) => ({
    text: `${plural(i.count, 'forespørsel', 'forespørsler')} om å bli meldt av en vakt`,
    to: '/paameldinger?vis=avmelding',
    action: 'Svar',
  }),
  help: (i) => ({ text: `${plural(i.count, 'hjelpeforespørsel venter', 'hjelpeforespørsler venter')}`, to: '/live', action: 'Åpne Live' }),
  short_critical: (i) => ({
    text: `${plural(i.count, 'vakt mangler', 'vakter mangler')} kritisk bemanning`,
    to: vaktLink(i.vakt),
    action: 'Planlegg',
  }),
  work_late: (i) => ({
    text: `${plural(i.count, 'arbeidspakke er', 'arbeidspakker er')} forsinket`,
    to: '/arbeidspakker?status=late',
    action: 'Se',
  }),
  feedback: (i) => ({
    text: `${plural(i.count, 'tilbakemelding', 'tilbakemeldinger')} fra frivillige å lese${i.severity === 'urgent' ? ' (noe haster)' : ''}`,
    to: '/tilbakemeldinger',
    action: 'Les',
  }),
  unplaced: (i) => ({
    // Counted per vakt: someone signed up for three vakter counts three times, as that is three placements to make.
    text: `${plural(i.count, 'påmelding er', 'påmeldinger er')} ikke plassert ennå`,
    to: vaktLink(i.vakt),
    action: 'Plasser',
  }),
  short: (i) => ({
    text: `${plural(i.count, 'vakt er', 'vakter er')} under minimum`,
    to: vaktLink(i.vakt),
    action: 'Planlegg',
  }),
  unpublished: (i) => ({
    text: `${i.count === 1 ? '1 person har' : `${i.count} personer har`} ikke fått beskjed om plasseringen sin`,
    to: vaktLink(i.vakt),
    action: 'Publiser',
  }),
  work_unowned: (i) => ({
    text: `${plural(i.count, 'arbeidspakke mangler', 'arbeidspakker mangler')} ansvarlig`,
    to: '/arbeidspakker?status=unowned',
    action: 'Sett ansvarlig',
  }),
  followups: (i) => ({
    text: `${plural(i.count, 'giver', 'givere')} skal kontaktes igjen`,
    to: i.donor ? `/givere?giver=${i.donor}` : '/givere?vis=kontakt',
    action: 'Følg opp',
  }),
  no_leader: (i) => ({
    text: `${plural(i.count, 'oppgave mangler', 'oppgaver mangler')} leder`,
    to: '/ledere',
    action: 'Sett leder',
  }),
}

const time = (t: string) => t.slice(0, 5)

function VaktRow({ vakt }: { vakt: TodoVakt }) {
  const chips = [
    vakt.open_help > 0 && <Badge key="help" tone="critical">Ber om hjelp</Badge>,
    vakt.unplaced > 0 && <Badge key="unplaced" tone="warning">{vakt.unplaced} ikke plassert</Badge>,
    vakt.unpublished > 0 && <Badge key="unpublished" tone="neutral">{vakt.unpublished} ikke publisert</Badge>,
    vakt.no_leader > 0 && <Badge key="leader" tone="neutral">{vakt.no_leader} uten leder</Badge>,
    vakt.work_open > 0 && (
      <Badge key="work" tone="neutral">
        {plural(vakt.work_open, 'åpen arbeidspakke', 'åpne arbeidspakker')}
      </Badge>
    ),
  ].filter(Boolean)
  return (
    <Link
      to={vaktLink(vakt.id)}
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg bg-cream-50 px-4 py-2.5 hover:bg-cream-100"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-ink-900">{vakt.title}</span>
          {/* With no minimum set there is nothing to be "covered", so no status to claim. */}
          {(vakt.minimum > 0 || vakt.level !== 'ok') && <Badge tone={standingTone(vakt)}>{standingText(vakt)}</Badge>}
          {chips}
        </div>
        <div className="text-xs text-ink-600">
          {eventDayLabel(vakt.date)} · {time(vakt.start_time)}–{time(vakt.end_time)}
        </div>
      </div>
      <div className="text-right text-sm text-ink-700">
        <strong className="text-ink-900">{vakt.placed}</strong> plassert
        {vakt.minimum > 0 && <span className="text-ink-600"> · min {vakt.minimum}</span>}
        {vakt.target > vakt.minimum && <span className="text-ink-600"> · mål {vakt.target}</span>}
      </div>
    </Link>
  )
}

// «Oversikt»: what needs doing now, and how the coming vakter stand. Numbers only; every line goes to the
// place where it is dealt with. Admins and Koordinator see the whole event, a leader only their own oppgaver.
export default function TodoPanel({ eventId }: { eventId: number }) {
  const [todo, setTodo] = useState<Todo | null>(null)
  const [denied, setDenied] = useState(false)

  const load = useCallback(() => {
    api
      .todo(eventId)
      .then((data) => {
        setTodo(data)
        setDenied(false)
      })
      .catch(() => setDenied(true))
  }, [eventId])

  useEffect(() => {
    setTodo(null)
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])

  // Someone who only takes part (no planning role) just doesn't get this part.
  if (denied || !todo) return null
  const own = todo.scope === 'own'

  return (
    <div className="mb-8 grid gap-4 lg:grid-cols-5">
      <Card className="lg:col-span-2">
        <h2 className="mb-3 text-lg font-semibold text-green-900">Å gjøre nå</h2>
        {todo.items.length === 0 ? (
          <p className="text-sm text-green-800">
            <strong>Alt er i orden.</strong>{' '}
            <span className="text-ink-600">{own ? 'Ingenting venter på deg.' : 'Ingenting venter på planleggerne.'}</span>
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-cream-200">
            {todo.items.map((item) => {
              const line = ITEM[item.key](item)
              return (
                <li key={item.key} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <span className="flex min-w-0 items-start gap-2 text-sm text-ink-900">
                    <span
                      aria-hidden
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.severity === 'urgent' ? 'bg-red-600' : 'bg-gold-500'}`}
                    />
                    {item.severity === 'urgent' && <span className="sr-only">Haster: </span>}
                    {line.text}
                  </span>
                  <Link to={line.to} className="shrink-0 text-xs font-semibold text-green-800 underline">
                    {line.action}
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <Card className="lg:col-span-3">
        <h2 className="mb-3 text-lg font-semibold text-green-900">{own ? 'Dine kommende vakter' : 'Kommende vakter'}</h2>
        {todo.vakter.length === 0 ? (
          <p className="text-sm text-ink-600">Ingen kommende vakter.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {todo.vakter.map((vakt) => (
              <VaktRow key={vakt.id} vakt={vakt} />
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
