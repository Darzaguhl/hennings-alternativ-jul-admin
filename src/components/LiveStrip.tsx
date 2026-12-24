import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import type { Live } from '../types'
import { standingText, standingTone } from '../utils/staffing'
import { Badge, Card } from './ui'

const REFRESH_MS = 15_000
// A vakt that starts within this is worth showing before it has begun.
const SOON_MS = 3 * 60 * 60 * 1000

const startOf = (v: Live['shift']) => new Date(`${v.date}T${v.start_time}`)
const endOf = (v: Live['shift']) => {
  const end = new Date(`${v.date}T${v.end_time}`)
  // One that ends before it starts runs past midnight.
  return v.end_time <= v.start_time ? new Date(end.getTime() + 24 * 60 * 60 * 1000) : end
}
const time = (t: string) => t.slice(0, 5)

const inText = (ms: number) => {
  const minutes = Math.max(Math.round(ms / 60_000), 1)
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} t${minutes % 60 ? ` ${minutes % 60} min` : ''}`
}

function Tile({ value, label, tone = 'text-green-800' }: { value: number; label: string; tone?: string }) {
  return (
    <div className="rounded-lg bg-cream-50 px-3 py-2 text-center">
      <p className={`text-2xl font-semibold ${tone}`}>{value}</p>
      <p className="text-xs text-ink-600">{label}</p>
    </div>
  )
}

// During the event days: the vakt that is running now (or about to start), at a glance, with a way into Live.
// Numbers only; the people and the stations are on Live. Shows nothing between vakter.
export default function LiveStrip({ eventId }: { eventId: number }) {
  const [live, setLive] = useState<Live | null>(null)

  const load = useCallback(() => {
    api
      .live(eventId)
      .then((reply) => setLive(reply.live))
      .catch(() => setLive(null))
  }, [eventId])

  useEffect(() => {
    setLive(null)
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])

  if (!live) return null
  const now = Date.now()
  const start = startOf(live.shift).getTime()
  const end = endOf(live.shift).getTime()
  const running = start <= now && now <= end
  const soon = !running && start > now && start - now <= SOON_MS
  if (!running && !soon) return null

  const short = live.stations
    .filter((s) => s.short > 0)
    .sort((a, b) => a.rank - b.rank || b.short - a.short)
  const waiting = live.unplaced_arrived.length

  return (
    <Card className="mb-6 border-l-4 border-l-green-700">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold text-green-900">{live.shift.title}</h2>
          <Badge tone={running ? 'success' : 'neutral'}>{running ? 'Pågår nå' : `Starter om ${inText(start - now)}`}</Badge>
          <span className="text-sm text-ink-600">
            {time(live.shift.start_time)}–{time(live.shift.end_time)}
          </span>
          {running && <Badge tone={standingTone(live.standing, live.stations)}>{standingText(live.standing, live.stations)}</Badge>}
        </div>
        <Link to="/live" className="text-sm font-semibold text-green-800 underline">
          Åpne Live
        </Link>
      </div>

      <div className={`grid gap-3 ${running ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-2'}`}>
        <Tile value={live.expected} label="Forventet" />
        <Tile value={live.arrived} label="Møtt opp" />
        {running && (
          <>
            <Tile value={live.on_station} label="På plass" />
            <Tile value={waiting} label="Venter uten oppgave" tone={waiting > 0 ? 'text-gold-600' : 'text-green-800'} />
            <Tile value={live.help.length} label="Ber om hjelp" tone={live.help.length > 0 ? 'text-red-600' : 'text-green-800'} />
          </>
        )}
      </div>

      {running && short.length > 0 && (
        <p className="mt-3 text-sm text-ink-700">
          <span className="font-semibold">Mangler folk:</span>{' '}
          {short
            .slice(0, 5)
            .map((s) => `${s.name} (${s.short})`)
            .join(', ')}
          {short.length > 5 && ` og ${short.length - 5} til`}
        </p>
      )}
    </Card>
  )
}
