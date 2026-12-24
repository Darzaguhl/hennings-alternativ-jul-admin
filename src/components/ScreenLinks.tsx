import { useCallback, useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { api, ApiError } from '../api/client'
import type { DoorScreen } from '../types'
import { Button, Card, ErrorText, Input, Label, Select } from './ui'

const when = (iso: string) =>
  new Date(iso).toLocaleString('no-NO', { weekday: 'short', hour: '2-digit', minute: '2-digit' })

const KINDS = {
  door: {
    path: 'skjerm',
    hours: '24',
    title: 'Skjermer ved inngangen',
    intro:
      'Åpne lenken på en nettbrett-skjerm ved inngangen, så vises koden stor og fullskjerm. Skjermen er ikke logget inn som noen og kan bare vise koden. Lenken utløper, og du kan koble den fra her.',
    example: 'F.eks. Hovedinngang',
  },
  wall: {
    path: 'veggskjerm',
    hours: '72',
    title: 'Veggskjermer',
    intro:
      'Åpne lenken på en skjerm i pauserommet eller på kjøkkenet. Den viser bare tall og oppgaver: ingen navn og ingen tekst fra hendelsene. Skjermen er ikke logget inn som noen. Lenken utløper, og du kan koble den fra her.',
    example: 'F.eks. Pauserommet',
  },
} as const

// Screens on the wall. Each gets its own secret link that can show one thing and nothing else, so the
// screen is never signed in as a person. A link expires, and can be cut off here.
export default function ScreenLinks({ eventId, kind }: { eventId: number; kind: keyof typeof KINDS }) {
  const config = KINDS[kind]
  const [screens, setScreens] = useState<DoorScreen[]>([])
  const [label, setLabel] = useState('')
  const [hours, setHours] = useState<string>(config.hours)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // The link just made. It is shown once: only a hash of it is kept on the server.
  const [fresh, setFresh] = useState<{ link: string; label: string; expires: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const qr = useRef<HTMLCanvasElement>(null)

  const load = useCallback(() => {
    api.screens(eventId, kind).then(setScreens).catch(() => {})
  }, [eventId, kind])

  useEffect(() => {
    load()
    const timer = setInterval(load, 30_000)
    return () => clearInterval(timer)
  }, [load])

  useEffect(() => {
    if (fresh && qr.current) QRCode.toCanvas(qr.current, fresh.link, { width: 200, margin: 1 }).catch(() => {})
  }, [fresh])

  const connect = async () => {
    setBusy(true)
    setError('')
    setCopied(false)
    try {
      const made = await api.createScreen(eventId, kind, label.trim(), Number(hours))
      setFresh({ link: `${window.location.origin}/${config.path}#${made.token}`, label: made.label, expires: made.expires_at })
      setLabel('')
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Kunne ikke koble til en skjerm.' : 'Kunne ikke koble til en skjerm.')
    } finally {
      setBusy(false)
    }
  }

  const disconnect = async (screen: DoorScreen) => {
    if (!confirm(`Koble fra «${screen.label || 'skjermen'}»? Lenken slutter å virke med en gang.`)) return
    try {
      await api.disconnectScreen(eventId, kind, screen.id)
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Kunne ikke koble fra.' : 'Kunne ikke koble fra.')
    }
  }

  const copy = async () => {
    if (!fresh) return
    try {
      await navigator.clipboard.writeText(fresh.link)
      setCopied(true)
    } catch {
      setError('Kunne ikke kopiere. Marker lenken og kopier den selv.')
    }
  }

  return (
    <Card className="mt-6 max-w-md">
      <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-ink-600">{config.title}</h2>
      <p className="mb-4 text-sm text-ink-600">{config.intro}</p>

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 basis-36">
          <Label>Navn (valgfritt)</Label>
          <Input value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} placeholder={config.example} />
        </div>
        <div>
          <Label>Varer i</Label>
          <Select value={hours} onChange={(e) => setHours(e.target.value)} className="!w-auto">
            <option value="12">12 timer</option>
            <option value="24">1 døgn</option>
            <option value="72">3 døgn</option>
          </Select>
        </div>
        <Button onClick={connect} disabled={busy}>
          {busy ? 'Kobler …' : 'Koble en skjerm'}
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>

      {fresh && (
        <div className="mt-4 rounded-lg border border-gold-500/40 bg-cream-50 p-3">
          <p className="mb-2 text-sm font-semibold text-green-900">
            Lenke{fresh.label ? ` til «${fresh.label}»` : ''} — gyldig til {when(fresh.expires)}
          </p>
          <p className="mb-2 text-xs text-ink-600">
            Åpne den på skjermen, eller skann QR-koden med nettbrettet. Den vises bare nå: hver gang du kobler til en
            ny skjerm lages en ny lenke.
          </p>
          <canvas ref={qr} className="mx-auto mb-2" aria-label="QR-kode med skjermlenken" />
          <input
            readOnly
            value={fresh.link}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded-md border border-cream-300 bg-white px-2 py-1 text-xs"
            aria-label="Skjermlenke"
          />
          <div className="mt-2 flex gap-2">
            <Button variant="secondary" onClick={copy} className="!px-3 !py-1.5 !text-xs">
              {copied ? 'Kopiert' : 'Kopier lenken'}
            </Button>
            <Button variant="secondary" onClick={() => setFresh(null)} className="!px-3 !py-1.5 !text-xs">
              Skjul
            </Button>
          </div>
        </div>
      )}

      {screens.length > 0 && (
        <ul className="mt-4">
          {screens.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-2 border-t border-cream-200 py-2 first:border-t-0">
              <span className="min-w-0 text-sm text-ink-900">
                <span className="font-medium">{s.label || 'Skjerm'}</span>
                <span className="block text-xs text-ink-600">
                  Gyldig til {when(s.expires_at)} ·{' '}
                  {s.last_seen_at ? `sist sett ${when(s.last_seen_at)}` : 'ikke åpnet ennå'}
                </span>
              </span>
              <Button variant="danger" onClick={() => disconnect(s)} className="!px-3 !py-1.5 !text-xs">
                Koble fra
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
