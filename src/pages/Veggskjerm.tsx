import { useEffect, useState } from 'react'
import type { WallFeed } from '../types'
import ColourDot from '../components/ColourDot'
import { fetchWithin } from '../utils/fetchWithin'
import { useWakeLock } from '../utils/useWakeLock'
import { PRIORITY_ORDER, standingText } from '../utils/staffing'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL as string
const WAIT_MS = 15_000
const REFRESH_MS = 20_000
// Figures older than this are taken down rather than shown as if they were now.
const STALE_MS = 90_000

const time = (t: string) => t.slice(0, 5)

// The wall screen: how the vakter going on now stand, for a room others can see into. Opened from a
// secret link (…/veggskjerm#<token>); nobody is signed in, and the server sends no names and nothing
// anyone has written.
export default function Veggskjerm() {
  const token = window.location.hash.slice(1)
  const [feed, setFeed] = useState<WallFeed | null>(null)
  const [fetchedAt, setFetchedAt] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [state, setState] = useState<'loading' | 'ok' | 'offline' | 'inactive' | 'missing'>(token ? 'loading' : 'missing')
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement)
  useWakeLock()

  useEffect(() => {
    if (!token) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const load = async () => {
      try {
        const response = await fetchWithin(WAIT_MS, `${API_BASE_URL}/api/wall-screen/`, {
          headers: { Authorization: `WallScreen ${token}` },
          cache: 'no-store',
        })
        if (cancelled) return
        if (response.status === 401) {
          setState('inactive')
          return
        }
        if (!response.ok) throw new Error('bad answer')
        const next = (await response.json()) as WallFeed
        if (cancelled) return
        setFeed(next)
        setFetchedAt(Date.now())
        setState('ok')
      } catch {
        if (cancelled) return
        setState('offline')
      }
      timer = setTimeout(load, REFRESH_MS)
    }
    load()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [token])

  useEffect(() => {
    const onFullscreen = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFullscreen)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreen)
      clearInterval(tick)
    }
  }, [])

  const fresh = state !== 'inactive' && feed && now - fetchedAt < STALE_MS ? feed : null

  return (
    <div className="min-h-screen bg-green-900 px-6 py-6 text-cream-50">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="font-display text-2xl font-semibold">{feed?.event.title ?? 'Hennings Alternativ Jul'}</p>
        <div className="flex items-center gap-4">
          <p className="text-2xl tabular-nums">{new Date(now).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })}</p>
          {!fullscreen && document.fullscreenEnabled && (
            <button
              type="button"
              onClick={() => document.documentElement.requestFullscreen().catch(() => {})}
              className="rounded-lg border border-cream-200/40 px-4 py-2 text-sm text-cream-200 hover:bg-green-800"
            >
              Fullskjerm
            </button>
          )}
        </div>
      </header>

      {state === 'missing' && <p className="text-xl">Lenken mangler. Be en ansvarlig om en ny skjermlenke.</p>}
      {state === 'inactive' && <p className="text-2xl">Skjermen er koblet fra. Be en ansvarlig om en ny lenke.</p>}
      {state === 'loading' && <p className="text-xl">Henter …</p>}
      {state === 'offline' && <p className="mb-3 text-lg text-gold-300">Mister forbindelsen …</p>}

      {fresh && fresh.incidents.open > 0 && (
        <p
          className={`mb-5 rounded-xl px-4 py-3 text-2xl font-semibold ${fresh.incidents.urgent ? 'bg-red-600 text-white' : 'bg-green-800 text-gold-300'}`}
        >
          {fresh.incidents.open} {fresh.incidents.open === 1 ? 'åpen hendelse' : 'åpne hendelser'}
          {fresh.incidents.urgent > 0 && ` · ${fresh.incidents.urgent} haster`}
          <span className="font-normal"> · se Live eller appen</span>
        </p>
      )}

      {fresh && fresh.vakter.length === 0 && <p className="text-2xl">Ingen vakt akkurat nå.</p>}

      {fresh?.vakter.map((v) => {
        const starts = new Date(`${v.shift.date}T${v.shift.start_time}`).getTime()
        return (
          <section key={v.shift.id} className="mb-8" aria-label={v.shift.title}>
            <div className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h2 className="font-display text-3xl font-semibold">{v.shift.title}</h2>
              <p className="text-xl text-cream-200">
                {starts > now ? 'starter ' : ''}
                {time(v.shift.start_time)}–{time(v.shift.end_time)}
              </p>
              <p className={`text-xl font-semibold ${v.standing.level === 'ok' ? 'text-cream-200' : 'text-gold-300'}`}>
                {standingText(v.standing, v.stations)}
              </p>
            </div>

            <div className="mb-4 flex flex-wrap gap-x-10 gap-y-2">
              <Big value={`${v.arrived} / ${v.expected}`} label="møtt" />
              <Big value={String(v.on_station)} label="på plass" />
              <Big value={String(v.waiting)} label="uten oppgave" />
            </div>

            {v.help.map((h) => (
              <p key={h.name} className="mb-2 flex items-center gap-3 rounded-xl bg-gold-300 px-4 py-3 text-3xl font-semibold text-green-900">
                <ColourDot colour={h.color} />
                {h.name} trenger {h.left} til
              </p>
            ))}

            <div className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3">
              {[...v.stations]
                .sort((a, b) => PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority) || a.rank - b.rank)
                .map((s) => (
                  <div key={s.id} className={`rounded-xl px-4 py-3 ${s.short > 0 ? 'bg-cream-50 text-green-900' : 'bg-green-800'}`}>
                    <p className="flex items-center gap-2 text-xl font-semibold">
                      <ColourDot colour={s.color} />
                      <span className="truncate">{s.name}</span>
                    </p>
                    <p className="text-4xl font-semibold tabular-nums">
                      {s.on_station} <span className="text-2xl font-normal">av {s.planned}</span>
                    </p>
                    {s.short > 0 && <p className="text-lg font-semibold text-red-600">mangler {s.short}</p>}
                  </div>
                ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

function Big({ value, label }: { value: string; label: string }) {
  return (
    <p>
      <span className="text-5xl font-semibold tabular-nums">{value}</span> <span className="text-xl text-cream-200">{label}</span>
    </p>
  )
}
