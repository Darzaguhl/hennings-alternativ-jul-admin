import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { api } from '../api/client'
import { Button, Card, ErrorText } from './ui'

// The code the volunteers scan at the door. It changes every half minute and is checked by the
// server when they check in, so a photo of it stops working after a couple of minutes. Show it on
// a screen at the entrance and leave the page open: it fetches the next one by itself.
export default function DoorCode({ eventId, onHide }: { eventId: number; onHide: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [left, setLeft] = useState<number | null>(null)
  const [step, setStep] = useState(30)
  const [rotates, setRotates] = useState(true)
  const [error, setError] = useState(false)
  const [renewing, setRenewing] = useState(false)
  const [renewError, setRenewError] = useState('')
  // Bumped to draw a fresh code at once (after «Lag ny kode»).
  const [round, setRound] = useState(0)

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const load = async () => {
      try {
        const next = await api.checkinCode(eventId)
        if (cancelled) return
        setError(false)
        setRotates(next.rotates)
        setStep(next.step_seconds ?? 30)
        setLeft(next.expires_in)
        if (canvas.current) await QRCode.toCanvas(canvas.current, next.code, { width: 260, margin: 1 })
        // Ask again just after this one runs out (a second late, so the timer can't fire before the change). A fixed code never does, but a change of setting or
        // a new code made on another screen is picked up now and then.
        timer = setTimeout(load, next.expires_in === null ? 60_000 : (next.expires_in + 1) * 1000)
      } catch {
        if (cancelled) return
        setError(true)
        timer = setTimeout(load, 5000)
      }
    }
    load()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [eventId, round])

  // The little countdown under the code.
  useEffect(() => {
    if (left === null) return
    const tick = setInterval(() => setLeft((n) => (n === null ? n : Math.max(n - 1, 0))), 1000)
    return () => clearInterval(tick)
  }, [left === null])

  const renew = async () => {
    if (!rotates && !confirm('Lage en ny kode? Den gamle slutter å virke med en gang, og en utskrift må byttes ut.')) return
    setRenewing(true)
    setRenewError('')
    try {
      await api.refreshCheckinCode(eventId)
      setRound((n) => n + 1)
    } catch {
      setRenewError('Kunne ikke lage en ny kode.')
    } finally {
      setRenewing(false)
    }
  }

  return (
    <Card className="max-w-md text-center">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-600">Innsjekk-kode</h2>
      <p className="mb-4 text-sm text-ink-600">
        {rotates
          ? 'Vis denne på en skjerm ved inngangen og la siden stå åpen. De frivillige skanner den i appen, og den skifter hvert halve minutt.'
          : 'Fast kode: den skifter ikke av seg selv, så den kan skrives ut og henges opp. Lag en ny kode om den er blitt delt eller fotografert.'}
      </p>
      <canvas ref={canvas} className="mx-auto" aria-label="QR-kode for innsjekk" />
      {rotates && left !== null && !error && (
        <div className="mx-auto mt-3 h-1.5 w-[260px] overflow-hidden rounded-full bg-cream-200" aria-hidden="true">
          <div className="h-full bg-green-700 transition-[width] duration-1000 ease-linear" style={{ width: `${(left / step) * 100}%` }} />
        </div>
      )}
      {error && <p className="mt-3 text-sm text-red-600">Kunne ikke hente koden. Prøver igjen …</p>}
      <ErrorText>{renewError}</ErrorText>
      <div className="mt-4 flex justify-center gap-2">
        <Button variant="secondary" disabled={renewing} onClick={renew}>
          {renewing ? 'Lager …' : 'Lag ny kode'}
        </Button>
        <Button variant="secondary" onClick={onHide}>
          Skjul koden
        </Button>
      </div>
    </Card>
  )
}
