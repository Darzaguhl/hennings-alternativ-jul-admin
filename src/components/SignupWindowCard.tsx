import { useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import type { Event } from '../types'
import { MONTHS, daysIn, toIso, toParts, windowDate, windowText, type DayParts, type Edge } from '../utils/signupWindow'
import { Card, ErrorText, Input, Label, Select, Switch } from './ui'

// The same rules as the server's (Event.signups_open), in words.
const HOW_IT_WORKS = [
  'Rører du ikke bryteren, åpner påmeldingen på åpningsdatoen (uten dato er den åpen med en gang) og stenger på stengedatoen, eller når arrangementet er over.',
  'Skrur du av før åpningsdatoen, åpner den likevel av seg selv den dagen.',
  'Skrur du av mens påmeldingen pågår, er den stengt til du skrur på igjen.',
  'Skrur du på før åpningsdatoen, åpner den med en gang og stenger som planlagt.',
  'Skrur du på etter stengedatoen eller etter arrangementet, er den åpen til du skrur av.',
  'Endrer du en dato etterpå, er det datoene som bestemmer igjen.',
  'Uten klokkeslett gjelder hele dagen.',
]

// When volunteers can sign up: a switch for right now, and two dates that open and close it by themselves.
// Everything here saves as it is chosen.
export default function SignupWindowCard({ event, onSaved }: { event: Event; onSaved: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const year = event.date ? Number(event.date.slice(0, 4)) : null

  const save = async (data: Parameters<typeof api.updateEvent>[1]) => {
    setBusy(true)
    setError('')
    try {
      await api.updateEvent(event.id, data)
      onSaved()
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Kunne ikke lagre.' : 'Kunne ikke lagre.')
    } finally {
      setBusy(false)
    }
  }

  const { signup_opens_at: opens, signup_closes_at: closes, signups_end_at: end, signups_open: open } = event
  const now = new Date()
  const next = open
    ? end && new Date(end) > now && ` Stenger av seg selv ${windowDate(end, 'closes')}.`
    : opens && new Date(opens) > now && ` Åpner av seg selv ${windowDate(opens, 'opens')}.`
  const planned = closes
    ? `Planlagt: ${windowText(opens, closes)}.`
    : end
      ? `${opens ? `Planlagt: fra ${windowDate(opens, 'opens')}. ` : ''}Stenger av seg selv når arrangementet er over, ${windowDate(end, 'closes')}.`
      : 'Ingen sluttdato: bare bryteren stenger.'

  return (
    <Card>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-600">Når man kan melde seg på</h2>
      <Switch
        label="Påmeldingen er åpen"
        hint={`${open ? 'Nettsiden tar imot påmeldinger nå.' : 'Ingen kan melde seg på nå.'}${next || ''}`}
        checked={open}
        disabled={busy}
        onChange={(set_signups_open) => save({ set_signups_open })}
      />

      <div className="mt-4 flex flex-col gap-3 border-t border-cream-200 pt-4">
        <p className="text-sm text-ink-600">Åpne og stenge av seg selv (valgfritt):</p>
        {!year && (
          <p className="text-sm text-gold-600">
            Sett datoen til arrangementet under «Generelt» først, så vet vi hvilket år det gjelder.
          </p>
        )}
        <DateRow label="Åpner" edge="opens" iso={opens} year={year} onSave={(iso) => save({ signup_opens_at: iso })} />
        <DateRow label="Stenger" edge="closes" iso={closes} year={year} onSave={(iso) => save({ signup_closes_at: iso })} />
        <ErrorText>{error}</ErrorText>
        <p className="text-sm text-ink-600">{planned}</p>
        {opens && end && new Date(end) <= new Date(opens) && (
          <p className="text-sm text-red-600">
            {closes ? 'Stengedatoen er før åpningsdatoen.' : 'Åpningsdatoen er etter at arrangementet er over.'}
          </p>
        )}
      </div>

      <details className="mt-4 border-t border-cream-200 pt-3 text-sm text-ink-600">
        <summary className="cursor-pointer font-semibold text-ink-900">Slik virker bryteren og datoene</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {HOW_IT_WORKS.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </details>
    </Card>
  )
}

function DateRow({
  label,
  edge,
  iso,
  year,
  onSave,
}: {
  label: string
  edge: Edge
  iso: string | null
  year: number | null
  onSave: (iso: string | null) => void
}) {
  const [parts, setParts] = useState<DayParts>(() => toParts(iso, edge))

  useEffect(() => setParts(toParts(iso, edge)), [iso, edge])

  const choose = (change: Partial<DayParts>) => {
    if (!year) return
    // «–» in either box takes the whole date away.
    if (change.day === '' || change.month === '') {
      setParts({ day: '', month: '', time: '' })
      if (iso) onSave(null)
      return
    }
    const chosen = { ...parts, ...change }
    if (chosen.day && chosen.month) chosen.day = `${Math.min(Number(chosen.day), daysIn(year, Number(chosen.month)))}`
    setParts(chosen)
    const value = toIso(chosen, edge, year)
    if (value) onSave(value)
  }

  // A time is typed a digit at a time, so it is saved on leaving the field.
  const saveTime = () => {
    if (year && parts.day && parts.month && parts.time !== toParts(iso, edge).time) onSave(toIso(parts, edge, year))
  }

  const days = year && parts.month ? daysIn(year, Number(parts.month)) : 31

  return (
    <div>
      <Label>{label}</Label>
      {/* Narrower sides on a phone, so the month's name fits. */}
      <div className="grid grid-cols-[4.25rem_minmax(0,1fr)_6rem] gap-2 sm:grid-cols-[5rem_minmax(0,1fr)_7rem]">
        <Select className="!px-2 sm:!px-3" aria-label={`${label}: dag`} value={parts.day} disabled={!year} onChange={(e) => choose({ day: e.target.value })}>
          <option value="">Dag</option>
          {Array.from({ length: days }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              {i + 1}.
            </option>
          ))}
        </Select>
        <Select className="!px-2 sm:!px-3" aria-label={`${label}: måned`} value={parts.month} disabled={!year} onChange={(e) => choose({ month: e.target.value })}>
          <option value="">Måned</option>
          {MONTHS.map((name, i) => (
            <option key={name} value={i + 1}>
              {name}
            </option>
          ))}
        </Select>
        <Input
          type="time"
          className="!px-2 sm:!px-3"
          aria-label={`${label}: klokkeslett (valgfritt)`}
          title="Klokkeslett (valgfritt)"
          value={parts.time}
          disabled={!year || !parts.day || !parts.month}
          onChange={(e) => setParts({ ...parts, time: e.target.value })}
          onBlur={saveTime}
          onKeyDown={(e) => e.key === 'Enter' && saveTime()}
        />
      </div>
    </div>
  )
}
