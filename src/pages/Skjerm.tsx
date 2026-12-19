import { useCallback, useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import type { DoorScreenFeed } from '../types'
import { fetchWithin } from '../utils/fetchWithin'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL as string
// A tablet must notice a dead connection quickly and try again.
const WAIT_MS = 15_000

// The screen at the entrance. Opened from a secret link (…/skjerm#<token>) that can show the
// check-in code and nothing else: nobody is signed in here, so a tablet left on a wall gives no
// access to the dashboard. The code changes every half minute and is fetched again by itself.
export default function Skjerm() {
  const token = window.location.hash.slice(1)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [feed, setFeed] = useState<DoorScreenFeed | null>(null)
  // When the code on screen stops being worth showing, in ms since the epoch.
  const [staleAt, setStaleAt] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [state, setState] = useState<'loading' | 'ok' | 'offline' | 'inactive' | 'missing'>(token ? 'loading' : 'missing')
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement)
  const [size, setSize] = useState(() => Math.min(window.innerWidth, window.innerHeight * 0.5))

  // Fetch the code, and again when it changes.
  useEffect(() => {
    if (!token) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const load = async () => {
      try {
        const response = await fetchWithin(WAIT_MS, `${API_BASE_URL}/api/door-screen/`, {
          headers: { Authorization: `DoorScreen ${token}` },
          cache: 'no-store',
        })
        if (cancelled) return
        if (response.status === 401) {
          setState('inactive')
          return
        }
        if (!response.ok) throw new Error('bad answer')
        const next = (await response.json()) as DoorScreenFeed
        if (cancelled) return
        setFeed(next)
        setState('ok')
        // A rotating code is good until just after it changes; a fixed one until we ask again.
        const wait = next.expires_in === null ? 60 : next.expires_in + 1
        setStaleAt(Date.now() + (wait + 60) * 1000)
        timer = setTimeout(load, wait * 1000)
      } catch {
        if (cancelled) return
        setState('offline')
        timer = setTimeout(load, 5000)
      }
    }
    load()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [token])

  // Draw the code, as large as the screen allows.
  useEffect(() => {
    if (feed && canvas.current) QRCode.toCanvas(canvas.current, feed.code, { width: size, margin: 2 }).catch(() => {})
  }, [feed, size])

  useEffect(() => {
    const onResize = () => setSize(Math.max(Math.min(window.innerWidth - 48, window.innerHeight * 0.5), 200))
    const onFullscreen = () => setFullscreen(!!document.fullscreenElement)
    window.addEventListener('resize', onResize)
    document.addEventListener('fullscreenchange', onFullscreen)
    onResize()
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => {
      window.removeEventListener('resize', onResize)
      document.removeEventListener('fullscreenchange', onFullscreen)
      clearInterval(tick)
    }
  }, [])

  // Keep the screen on while it is showing.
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

  const goFullscreen = useCallback(() => {
    document.documentElement.requestFullscreen?.().catch(() => {})
  }, [])

  // A code we haven't been able to renew is not shown: it would be out of date.
  const showCode = state !== 'inactive' && state !== 'missing' && !!feed && now < staleAt
  const left = feed && feed.expires_in !== null && feed.step_seconds ? Math.max(Math.round((staleAt - now) / 1000) - 60 - 1, 0) : null

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-green-900 px-6 py-8 text-center text-cream-50">
      {state === 'missing' && <p className="text-xl">Lenken mangler. Be en ansvarlig om en ny skjermlenke.</p>}
      {state === 'inactive' && (
        <div>
          <p className="font-display text-3xl font-semibold">Skjermen er koblet fra</p>
          <p className="mt-3 text-lg text-cream-200">Be en ansvarlig om en ny lenke i dashboardet.</p>
        </div>
      )}
      {(state === 'loading' || state === 'ok' || state === 'offline') && (
        <>
          <p className="font-display text-3xl font-semibold sm:text-5xl">Sjekk inn</p>
          {feed && <p className="mt-1 text-lg text-cream-200 sm:text-2xl">{feed.event.title}</p>}
          <div className="mt-6 rounded-2xl bg-white p-2" style={{ width: size + 16, height: size + 16 }}>
            {showCode ? (
              <canvas ref={canvas} aria-label="QR-kode for innsjekk" />
            ) : (
              <div className="flex h-full items-center justify-center text-ink-600">
                {state === 'loading' ? 'Henter koden …' : 'Venter på ny kode …'}
              </div>
            )}
          </div>
          <p className="mt-5 text-lg sm:text-2xl">Skann koden med appen</p>
          {feed?.rotates && left !== null && showCode && (
            <div className="mt-3 h-2 w-64 overflow-hidden rounded-full bg-green-700" aria-hidden="true">
              <div className="h-full bg-gold-300 transition-[width] duration-1000 ease-linear" style={{ width: `${(left / (feed.step_seconds ?? 30)) * 100}%` }} />
            </div>
          )}
          {state === 'offline' && <p className="mt-3 text-sm text-gold-300">Mister forbindelsen …</p>}
          {!fullscreen && (
            <button
              type="button"
              onClick={goFullscreen}
              className="mt-8 rounded-lg border border-cream-200/40 px-4 py-2 text-sm text-cream-200 hover:bg-green-800"
            >
              Fullskjerm
            </button>
          )}
        </>
      )}
    </div>
  )
}
