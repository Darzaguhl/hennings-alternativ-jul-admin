import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import type { Ready, ReadyItem } from '../types'
import { Badge, Card } from './ui'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

interface Line {
  text: string
  to?: string
  action?: string
}

// What each check says in each state, and where it is fixed. Some are fixed outside the dashboard (a setting
// at Render), and then there is no link, only what to do.
const LINES: Record<ReadyItem['key'], (i: ReadyItem) => Line> = {
  active: (i) =>
    i.status === 'ok'
      ? { text: 'Arrangementet er aktivt og synlig for frivillige' }
      : { text: 'Arrangementet er ikke aktivt ennå', to: '/arrangement?del=arrangementer', action: 'Aktiver' },
  vakter: (i) =>
    i.status === 'ok'
      ? { text: `${plural(i.count ?? 0, 'kommende vakt', 'kommende vakter')}, alle med oppgaver` }
      : (i.count ?? 0) === 0
        ? { text: 'Ingen kommende vakter er opprettet', to: '/vakter', action: 'Opprett' }
        : { text: `${plural(i.without_oppgaver ?? 0, 'vakt har', 'vakter har')} ingen oppgaver ennå`, to: '/vakter', action: 'Legg til' },
  staffing: (i) =>
    i.status === 'ok'
      ? { text: 'Bemanning er satt (minimum og mål per oppgave)' }
      : {
          text: 'Bemanning mangler: uten den vet ikke systemet når en vakt er dekket',
          to: '/oppgaver?del=bemanning',
          action: 'Sett opp',
        },
  leaders: (i) =>
    i.status === 'ok'
      ? { text: 'Alle oppgaver har en leder' }
      : { text: `${plural(i.count ?? 0, 'oppgave mangler', 'oppgaver mangler')} leder`, to: '/ledere', action: 'Sett leder' },
  placed: (i) =>
    i.status === 'ok'
      ? { text: 'Alle påmeldte er plassert' }
      : !i.any_placed
        ? { text: 'Ingen er plassert ennå', to: '/planlegging', action: 'Planlegg' }
        : { text: `${plural(i.unplaced ?? 0, 'påmelding er', 'påmeldinger er')} ikke plassert ennå`, to: '/planlegging', action: 'Plasser' },
  published: (i) =>
    i.status === 'ok'
      ? { text: 'Plasseringene er publisert til de frivillige' }
      : !i.any_placed
        ? { text: 'Ingenting å publisere ennå' }
        : {
            text: `${i.people === 1 ? '1 person har' : `${i.people} personer har`} ikke fått beskjed om plasseringen sin`,
            to: '/planlegging',
            action: 'Publiser',
          },
  email: (i) =>
    i.status === 'ok'
      ? { text: 'E-post til frivillige er satt opp' }
      : i.test_sender
        ? {
            text: 'E-post sendes fra Resends testadresse, som bare når deg selv. Bekreft domenet i Resend og sett RESEND_FROM_EMAIL hos Render',
          }
        : { text: 'E-post er ikke satt opp: RESEND_API_KEY mangler hos Render, så ingen får beskjed' },
  signup: (i) =>
    i.status === 'ok'
      ? { text: 'Påmeldingen er åpen' }
      : { text: 'Påmeldingen er stengt', to: '/arrangement?del=pamelding', action: 'Endre' },
  work: (i) =>
    i.status === 'ok'
      ? { text: 'Arbeidspakker er laget (praktiske jobber som opprigg og oppsett)' }
      : { text: 'Ingen arbeidspakker ennå: praktiske jobber som opprigg og oppsett', to: '/arbeidspakker', action: 'Lag' },
  coordinator: (i) =>
    i.status === 'ok'
      ? { text: 'En Koordinator er utpekt' }
      : { text: 'Ingen Koordinator ennå: en som kan sjekke inn og planlegge uten å være admin', to: '/roller', action: 'Inviter' },
  door: (i) =>
    i.status === 'ok'
      ? { text: 'En skjerm ved inngangen er koblet til' }
      : { text: 'Ingen skjerm ved inngangen: koden kan også vises i appen', to: '/innsjekk', action: 'Koble til' },
  ai: (i) =>
    i.status === 'ok'
      ? { text: 'AI hjelper til med å sortere tilbakemeldinger' }
      : i.status === 'warn'
        ? { text: 'AI er valgt, men nøkkelen mangler hos Render', to: '/arrangement?del=varsler', action: 'Se innstillingen' }
        : { text: 'AI er av', to: '/arrangement?del=varsler', action: 'Velg' },
}

const MARK: Record<ReadyItem['status'], { symbol: string; label: string; tone: string }> = {
  ok: { symbol: '✓', label: 'Klart', tone: 'text-green-800' },
  todo: { symbol: '○', label: 'Gjenstår', tone: 'text-gold-600' },
  warn: { symbol: '!', label: 'Obs', tone: 'text-red-600' },
  info: { symbol: '–', label: 'Valgfritt', tone: 'text-ink-400' },
}

function Row({ item }: { item: ReadyItem }) {
  const line = LINES[item.key](item)
  const mark = MARK[item.status]
  return (
    <li className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
      <span className="flex min-w-0 items-start gap-2 text-sm text-ink-900">
        <span aria-hidden className={`w-4 shrink-0 text-center font-bold ${mark.tone}`}>
          {mark.symbol}
        </span>
        <span className="sr-only">{mark.label}: </span>
        <span className={item.status === 'ok' ? 'text-ink-600' : ''}>{line.text}</span>
      </span>
      {line.to && (
        <Link to={line.to} className="shrink-0 text-xs font-semibold text-green-800 underline">
          {line.action}
        </Link>
      )}
    </li>
  )
}

// «Klar for arrangementet?»: what has to be set up before the event runs, from what the system already knows.
// For admins. Folds away to a single line once everything required is done, and disappears when the event is over.
export default function ReadyPanel({ eventId }: { eventId: number }) {
  const [ready, setReady] = useState<Ready | null>(null)
  const [showAll, setShowAll] = useState(false)

  const load = useCallback(() => {
    api.ready(eventId).then(setReady).catch(() => setReady(null))
  }, [eventId])

  useEffect(() => {
    setReady(null)
    setShowAll(false)
    load()
    const timer = setInterval(load, 60_000)
    return () => clearInterval(timer)
  }, [load])

  if (!ready || ready.over) return null

  const required = ready.items.filter((i) => i.required)
  const optional = ready.items.filter((i) => !i.required)
  const allDone = ready.required_done === ready.required_total
  const attention = optional.some((i) => i.status === 'warn')
  const open = !allDone || attention || showAll

  return (
    <Card className="mb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-green-900">Klar for arrangementet?</h2>
          <Badge tone={allDone ? 'success' : 'warning'}>
            {allDone ? 'Alt klart' : `${ready.required_done} av ${ready.required_total} klare`}
          </Badge>
        </div>
        {allDone && !attention && (
          <button className="text-xs text-ink-600 underline" aria-expanded={open} onClick={() => setShowAll(!showAll)}>
            {open ? 'Skjul' : 'Vis alle'}
          </button>
        )}
      </div>
      {open && (
        <div className="mt-3 grid gap-x-8 gap-y-4 lg:grid-cols-2">
          <ul className="flex flex-col divide-y divide-cream-200">
            {required.map((item) => (
              <Row key={item.key} item={item} />
            ))}
          </ul>
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-600">Valgfritt</h3>
            <ul className="flex flex-col divide-y divide-cream-200">
              {optional.map((item) => (
                <Row key={item.key} item={item} />
              ))}
            </ul>
          </div>
        </div>
      )}
    </Card>
  )
}
