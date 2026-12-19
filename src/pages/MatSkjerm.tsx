import { useCallback, useEffect, useRef, useState } from 'react'
import type { MatFeed, MatOrder } from '../types'
import { fetchWithin } from '../utils/fetchWithin'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL as string
// A tablet must notice a dead connection quickly and try again.
const WAIT_MS = 15_000
const POLL_MS = 4000
// While there are orders nobody has answered, the kitchen's tablet repeats its sound this often.
const REMIND_MS = 2 * 60 * 1000

// «akkurat nå» or «for 3 min siden».
const ago = (seconds: number) => {
  const m = Math.floor(seconds / 60)
  return m < 1 ? 'akkurat nå' : `for ${m} min siden`
}

// A tablet at the food service. Opened from a secret link (…/matskjerm#<token>) that is made for one role: a
// serving station (asks for more of a dish), a kitchen (sees what is asked for and says it is ready), or the
// runner (takes it across and says it is delivered). Nobody is signed in: the link can do this role's taps
// and nothing else, and stops working when it expires or is cut off.
export default function MatSkjerm() {
  const token = window.location.hash.slice(1)
  const [feed, setFeed] = useState<MatFeed | null>(null)
  const [state, setState] = useState<'loading' | 'ok' | 'offline' | 'inactive' | 'missing'>(token ? 'loading' : 'missing')
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now())
  const fetchedAt = useRef(Date.now())
  const [soundOn, setSoundOn] = useState(false)
  const audio = useRef<AudioContext | null>(null)
  const seen = useRef<Set<number> | null>(null)
  const lastBeep = useRef(0)

  const call = useCallback(
    async (path: string, body?: unknown) => {
      const response = await fetchWithin(WAIT_MS, `${API_BASE_URL}/api/matserv/screen/${path}`, {
        method: body === undefined && !path.includes('orders/') && path !== 'order/' ? 'GET' : 'POST',
        headers: { Authorization: `MatScreen ${token}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
      })
      if (response.status === 401) {
        setState('inactive')
        throw new Error('inactive')
      }
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.detail || 'Det gikk ikke.')
      return data as MatFeed
    },
    [token],
  )

  const apply = (next: MatFeed) => {
    fetchedAt.current = Date.now()
    setFeed(next)
    setState('ok')
  }

  // Poll.
  useEffect(() => {
    if (!token) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const load = async () => {
      try {
        const next = await call('')
        if (cancelled) return
        apply(next)
        timer = setTimeout(load, POLL_MS)
      } catch (err) {
        if (cancelled || (err instanceof Error && err.message === 'inactive')) return
        setState('offline')
        timer = setTimeout(load, POLL_MS)
      }
    }
    load()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [token, call])

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [])

  // Keep the screen on.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    const hold = () => {
      if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {})
    }
    hold()
    document.addEventListener('visibilitychange', hold)
    return () => {
      document.removeEventListener('visibilitychange', hold)
      lock?.release().catch(() => {})
    }
  }, [])

  const beep = useCallback(() => {
    const ctx = audio.current
    if (!ctx) return
    const play = (at: number, hz: number) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = hz
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + at)
      gain.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.35)
      osc.connect(gain).connect(ctx.destination)
      osc.start(ctx.currentTime + at)
      osc.stop(ctx.currentTime + at + 0.4)
    }
    play(0, 880)
    play(0.4, 660)
  }, [])

  // The kitchen: a sound for each new order, and again every two minutes while any is still waiting.
  useEffect(() => {
    if (feed?.role !== 'kitchen' || !feed.orders) return
    const waiting = feed.orders.filter((o) => o.status === 'ordered')
    const ids = new Set(waiting.map((o) => o.id))
    const first = seen.current === null
    const fresh = waiting.some((o) => seen.current && !seen.current.has(o.id))
    seen.current = ids
    if (first) return
    const due = waiting.length > 0 && Date.now() - lastBeep.current > REMIND_MS
    if (soundOn && (fresh || due)) {
      beep()
      lastBeep.current = Date.now()
    }
  }, [feed, soundOn, beep])

  const enableSound = () => {
    audio.current = audio.current ?? new AudioContext()
    audio.current.resume().catch(() => {})
    setSoundOn(true)
    beep()
  }

  const act = async (path: string, body?: unknown) => {
    setError('')
    try {
      apply(await call(path, body ?? {}))
    } catch (err) {
      if (err instanceof Error && err.message !== 'inactive') setError(err.message)
    }
  }

  // How long since the screen last heard from the server, so a stale screen says so.
  const stale = state === 'ok' && now - fetchedAt.current > POLL_MS * 4

  return (
    <div className="min-h-screen bg-cream-100 px-4 py-4 text-ink-900 sm:px-6">
      {state === 'missing' && <p className="mt-10 text-center text-xl">Lenken mangler. Be en ansvarlig om en ny skjermlenke.</p>}
      {state === 'inactive' && (
        <div className="mt-10 text-center">
          <p className="font-display text-3xl font-semibold text-green-900">Skjermen er koblet fra</p>
          <p className="mt-3 text-lg text-ink-600">Be en ansvarlig om en ny lenke i dashboardet.</p>
        </div>
      )}
      {feed && state !== 'inactive' && state !== 'missing' && (
        <>
          <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-600">
                {feed.role === 'serving' ? 'Servering' : feed.role === 'kitchen' ? 'Kjøkken' : 'Runner'} · {feed.event.title}
              </p>
              <h1 className="font-display text-3xl font-semibold text-green-900">{feed.name}</h1>
            </div>
            <div className="flex items-center gap-3">
              {feed.role === 'kitchen' && !soundOn && (
                <button onClick={enableSound} className="rounded-lg bg-green-700 px-4 py-2 text-sm font-medium text-cream-50">
                  Slå på lyd
                </button>
              )}
              {feed.role === 'kitchen' && soundOn && <span className="text-sm text-green-800">Lyd på</span>}
            </div>
          </header>
          {(state === 'offline' || stale) && (
            <p role="alert" className="mb-3 rounded-lg bg-red-600/10 px-4 py-2 text-red-700">
              Mistet kontakten. Det du ser kan være utdatert. Prøver igjen …
            </p>
          )}
          {error && (
            <p role="alert" className="mb-3 rounded-lg bg-red-600/10 px-4 py-2 text-red-700">
              {error}
            </p>
          )}
          {feed.role === 'serving' && <Serving feed={feed} act={act} />}
          {feed.role === 'kitchen' && <Kitchen orders={feed.orders ?? []} act={act} />}
          {feed.role === 'runner' && <Runner orders={feed.orders ?? []} coming={feed.coming ?? 0} act={act} />}
        </>
      )}
      {state === 'loading' && !feed && <p className="mt-10 text-center text-lg text-ink-600">Henter …</p>}
      {state === 'offline' && !feed && (
        <p role="alert" className="mt-10 text-center text-lg text-red-700">
          Får ikke kontakt med serveren. Sjekk nettet. Prøver igjen …
        </p>
      )}
    </div>
  )
}

type Act = (path: string, body?: unknown) => Promise<void>

// Tap a dish when it is running out. Tapping one already asked for makes it urgent.
function Serving({ feed, act }: { feed: MatFeed; act: Act }) {
  return (
    <>
      <p className="mb-3 text-ink-600">Trykk på retten når det trengs påfyll. Trykk igjen for å si at det haster.</p>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(feed.dishes ?? []).map((dish) => {
          const order = dish.order
          const tone = !order
            ? 'bg-white'
            : order.status === 'ready'
              ? 'bg-green-700/15 ring-2 ring-green-700'
              : order.urgent
                ? 'bg-red-600/15 ring-2 ring-red-600'
                : 'bg-gold-300/40 ring-2 ring-gold-500'
          return (
            <li key={dish.id} className={`rounded-2xl p-1 shadow-sm ${tone}`}>
              <button
                onClick={() => act('order/', { dish: dish.id })}
                disabled={order?.status === 'ready' || (order?.urgent ?? false)}
                className="flex min-h-24 w-full flex-col items-start justify-center gap-1 rounded-xl px-4 py-3 text-left"
              >
                <span className="text-xl font-semibold">{dish.name}</span>
                <span className="text-sm text-ink-600">
                  {!order && 'Påfyll'}
                  {order?.status === 'ordered' && !order.urgent && `Bestilt ${ago(order.waiting_seconds)}`}
                  {order?.status === 'ordered' && order.urgent && `Haster · bestilt ${ago(order.waiting_seconds)}`}
                  {order?.status === 'ready' && 'Klar, på vei til dere'}
                </span>
              </button>
              {order?.status === 'ordered' && (
                <button onClick={() => act(`orders/${order.id}/cancel/`)} className="px-4 pb-2 text-sm text-ink-600 underline">
                  Angre bestillingen
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Kitchen({ orders, act }: { orders: MatOrder[]; act: Act }) {
  const waiting = orders.filter((o) => o.status === 'ordered')
  const ready = orders.filter((o) => o.status === 'ready')
  return (
    <>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Bestillinger ({waiting.length})</h2>
      {waiting.length === 0 && <p className="mb-6 rounded-2xl bg-white p-6 text-lg text-ink-600 shadow-sm">Ingen bestillinger nå.</p>}
      <ul className="mb-8 grid gap-3 sm:grid-cols-2">
        {waiting.map((o) => (
          <li key={o.id} className={`rounded-2xl p-4 shadow-sm ${o.urgent ? 'bg-red-600/15 ring-2 ring-red-600' : 'bg-white'}`}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-semibold">{o.dish}</span>
              {o.urgent && <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-semibold text-white">Haster</span>}
            </div>
            <p className="mt-1 text-ink-600">
              Til {o.station} · bestilt {ago(o.waiting_seconds)}
            </p>
            <button
              onClick={() => act(`orders/${o.id}/ready/`)}
              className="mt-3 min-h-14 w-full rounded-xl bg-green-700 text-lg font-semibold text-cream-50 active:bg-green-800"
            >
              Klar i skapet
            </button>
          </li>
        ))}
      </ul>
      {ready.length > 0 && (
        <>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Venter på henting ({ready.length})</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {ready.map((o) => (
              <li key={o.id} className="rounded-xl bg-green-700/10 px-4 py-3">
                <span className="font-semibold">{o.dish}</span> <span className="text-ink-600">til {o.station}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

function Runner({ orders, coming, act }: { orders: MatOrder[]; coming: number; act: Act }) {
  return (
    <>
      <p className="mb-3 text-ink-600">Ett trykk når maten er levert.</p>
      {orders.length === 0 && <p className="mb-6 rounded-2xl bg-white p-6 text-lg text-ink-600 shadow-sm">Ingenting ligger klart i skapet nå.</p>}
      <ul className="mb-6 grid gap-3 sm:grid-cols-2">
        {orders.map((o) => (
          <li key={o.id} className={`rounded-2xl p-4 shadow-sm ${o.urgent ? 'bg-red-600/15 ring-2 ring-red-600' : 'bg-white'}`}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-semibold">{o.dish}</span>
              {o.urgent && <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-semibold text-white">Haster</span>}
            </div>
            <p className="mt-1 text-ink-600">
              Fra {o.kitchen} til <strong>{o.station}</strong>
            </p>
            <button
              onClick={() => act(`orders/${o.id}/deliver/`)}
              className="mt-3 min-h-14 w-full rounded-xl bg-green-700 text-lg font-semibold text-cream-50 active:bg-green-800"
            >
              Levert
            </button>
          </li>
        ))}
      </ul>
      {coming > 0 && <p className="text-ink-600">{coming} bestilling{coming === 1 ? '' : 'er'} venter på kjøkkenet.</p>}
    </>
  )
}
