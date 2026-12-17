import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import QRCode from 'qrcode'
import { api, ApiError } from '../api/client'
import { useEvents } from '../context/EventContext'
import type { MatOrder, MatOverview, MatRole } from '../types'
import { Badge, Button, Card, ErrorText, Input, Label, PageHeader, Select } from '../components/ui'

const minutes = (seconds: number) => (seconds < 60 ? 'under 1 min' : `${Math.round(seconds / 60)} min`)
const when = (iso: string) => new Date(iso).toLocaleString('no-NO', { weekday: 'short', hour: '2-digit', minute: '2-digit' })
const ROLE: Record<MatRole, string> = { serving: 'Servering', kitchen: 'Kjøkken', runner: 'Runner' }
const STATUS: Record<string, string> = { ordered: 'Bestilt', ready: 'Klar i skapet', delivered: 'Levert', cancelled: 'Avbrutt' }

// MatServ for the people running the event: what is asked for right now, how long it takes, and the tablets.
export default function MatServ() {
  const { selectedEvent } = useEvents()
  const eventId = selectedEvent?.id
  const [data, setData] = useState<MatOverview | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    if (!eventId) return
    api.matserv(eventId).then((d) => {
      setData(d)
      setError('')
    }).catch((err) => setError(err instanceof ApiError ? err.message : 'Kunne ikke laste MatServ.'))
  }, [eventId])

  useEffect(() => {
    load()
    const timer = setInterval(load, 5000)
    return () => clearInterval(timer)
  }, [load])

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>

  const act = async (order: MatOrder, what: 'cancel' | 'ready' | 'deliver') => {
    try {
      await api.matOrderAction(selectedEvent.id, order.id, what)
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Det gikk ikke.')
    }
  }

  const empty = data && data.layout.stations.length === 0
  const open = data?.open ?? []
  const urgent = open.filter((o) => o.urgent).length
  const delivered = data?.delivered ?? []
  const average = delivered.length ? delivered.reduce((sum, o) => sum + o.waiting_seconds, 0) / delivered.length : null

  return (
    <div>
      <PageHeader title="MatServ" subtitle="Påfyll av mat mens det serveres: bestilt, klar i skapet, levert" />
      <ErrorText>{error}</ErrorText>

      {empty && (
        <Card className="mb-6">
          <p className="mb-3 text-ink-700">Ingen serveringssteder er satt opp ennå.</p>
          <Link to="/matserv/oppsett" className="text-sm font-medium text-green-800 underline">
            Sett opp serveringssteder, kjøkken og retter
          </Link>
        </Card>
      )}

      {!empty && data && (
        <div className="mb-6 flex flex-wrap gap-3">
          <Stat label="Åpne bestillinger" value={open.length} />
          <Stat label="Haster" value={urgent} tone={urgent ? 'red' : undefined} />
          <Stat label="Snitt ventetid, siste leverte" value={average === null ? '–' : minutes(average)} />
        </div>
      )}

      {!empty && (
        <Card className="mb-6">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-600">Åpne bestillinger</h2>
          {open.length === 0 ? (
            <p className="text-sm text-ink-600">Ingen åpne bestillinger.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-cream-200">
              {open.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <span className="font-semibold text-ink-900">{o.dish}</span>{' '}
                    <span className="text-sm text-ink-600">
                      til {o.station} fra {o.kitchen} · {minutes(o.waiting_seconds)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {o.urgent && <Badge tone="critical">Haster</Badge>}
                    <Badge tone={o.status === 'ready' ? 'success' : 'warning'}>{STATUS[o.status]}</Badge>
                    {o.status === 'ordered' && (
                      <Button variant="secondary" className="!px-3 !py-1 !text-xs" onClick={() => act(o, 'ready')}>
                        Klar
                      </Button>
                    )}
                    {o.status === 'ready' && (
                      <Button variant="secondary" className="!px-3 !py-1 !text-xs" onClick={() => act(o, 'deliver')}>
                        Levert
                      </Button>
                    )}
                    {o.status === 'ordered' && (
                      <Button variant="danger" className="!px-3 !py-1 !text-xs" onClick={() => act(o, 'cancel')}>
                        Avbryt
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {delivered.length > 0 && (
        <Card className="mb-6">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-600">Sist leverte</h2>
          <ul className="flex flex-col gap-1 text-sm text-ink-700">
            {delivered.map((o) => (
              <li key={o.id}>
                {o.dish} til {o.station}: {minutes(o.waiting_seconds)} fra bestilling til levering
              </li>
            ))}
          </ul>
        </Card>
      )}

      {!empty && data && <Screens eventId={selectedEvent.id} data={data} reload={load} />}
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: 'red' }) {
  return (
    <div className="min-w-32 rounded-2xl bg-white px-5 py-3 shadow-sm">
      <p className={`text-3xl font-semibold ${tone === 'red' ? 'text-red-600' : 'text-green-900'}`}>{value}</p>
      <p className="text-xs text-ink-600">{label}</p>
    </div>
  )
}

// The tablets. Each gets its own secret link for one role, so no tablet is ever signed in as a person.
function Screens({ eventId, data, reload }: { eventId: number; data: MatOverview; reload: () => void }) {
  const [role, setRole] = useState<MatRole>('serving')
  const [place, setPlace] = useState('')
  const [label, setLabel] = useState('')
  const [hours, setHours] = useState('24')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fresh, setFresh] = useState<{ link: string; title: string; expires: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const qr = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (fresh && qr.current) QRCode.toCanvas(qr.current, fresh.link, { width: 200, margin: 1 }).catch(() => {})
  }, [fresh])

  const options = role === 'serving' ? data.layout.stations : role === 'kitchen' ? data.layout.kitchens : []
  const chosen = place || String(options[0]?.id ?? '')

  const connect = async () => {
    setBusy(true)
    setError('')
    setCopied(false)
    try {
      const made = await api.createMatScreen(eventId, {
        role,
        station: role === 'serving' ? Number(chosen) : undefined,
        kitchen: role === 'kitchen' ? Number(chosen) : undefined,
        label: label.trim(),
        hours: Number(hours),
      })
      setFresh({ link: `${window.location.origin}/matskjerm#${made.token}`, title: made.title, expires: made.expires_at })
      setLabel('')
      reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Kunne ikke koble til.' : 'Kunne ikke koble til.')
    } finally {
      setBusy(false)
    }
  }

  const cut = async (id: number, title: string) => {
    if (!confirm(`Koble fra «${title}»? Lenken slutter å virke med en gang.`)) return
    try {
      await api.disconnectMatScreen(eventId, id)
      reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke koble fra.')
    }
  }

  return (
    <Card>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Nettbrett</h2>
      <p className="mb-4 text-sm text-ink-600">
        Hvert nettbrett får sin egen lenke, laget for én jobb: et serveringssted, et kjøkken eller runner. Ingen logger inn,
        og lenken kan bare gjøre den jobbens trykk. Den utløper, og kan kobles fra her.
      </p>
      <div className="mb-4 grid max-w-2xl gap-3 sm:grid-cols-4">
        <div>
          <Label>Til</Label>
          <Select
            value={role}
            onChange={(e) => {
              setRole(e.target.value as MatRole)
              setPlace('')
            }}
          >
            {(Object.keys(ROLE) as MatRole[]).map((r) => (
              <option key={r} value={r}>
                {ROLE[r]}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label>{role === 'serving' ? 'Serveringssted' : role === 'kitchen' ? 'Kjøkken' : 'Sted'}</Label>
          <Select value={chosen} disabled={role === 'runner'} onChange={(e) => setPlace(e.target.value)}>
            {role === 'runner' && <option>Hele arrangementet</option>}
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Navn (valgfritt)</Label>
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="iPad 3" maxLength={60} />
        </div>
        <div>
          <Label>Varer i (timer)</Label>
          <Input type="number" min={1} max={72} value={hours} onChange={(e) => setHours(e.target.value)} />
        </div>
      </div>
      <Button onClick={connect} disabled={busy || (role !== 'runner' && !chosen)}>
        {busy ? 'Kobler til …' : 'Lag lenke'}
      </Button>
      <ErrorText>{error}</ErrorText>

      {fresh && (
        <div className="mt-4 rounded-xl border border-gold-300 bg-gold-300/20 p-4">
          <p className="mb-2 text-sm font-semibold text-ink-900">
            {fresh.title}: åpne denne lenken på nettbrettet. Den vises bare nå.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <canvas ref={qr} aria-label="QR-kode for lenken" />
            <div className="min-w-0 flex-1">
              <p className="break-all rounded-lg bg-white p-2 text-xs text-ink-700">{fresh.link}</p>
              <div className="mt-2 flex gap-2">
                <Button
                  variant="secondary"
                  className="!px-3 !py-1 !text-xs"
                  onClick={() => navigator.clipboard.writeText(fresh.link).then(() => setCopied(true)).catch(() => {})}
                >
                  {copied ? 'Kopiert' : 'Kopier lenken'}
                </Button>
                <Button variant="secondary" className="!px-3 !py-1 !text-xs" onClick={() => setFresh(null)}>
                  Skjul
                </Button>
              </div>
              <p className="mt-2 text-xs text-ink-600">Gyldig til {when(fresh.expires)}.</p>
            </div>
          </div>
        </div>
      )}

      {data.screens.length > 0 && (
        <ul className="mt-5 flex flex-col divide-y divide-cream-200">
          {data.screens.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <div>
                <span className="font-semibold text-ink-900">{s.title}</span>{' '}
                <span className="text-sm text-ink-600">
                  · {ROLE[s.role]} · til {when(s.expires_at)} ·{' '}
                  {s.last_seen_at ? `sist sett ${when(s.last_seen_at)}` : 'ikke åpnet ennå'}
                </span>
              </div>
              <Button variant="danger" className="!px-3 !py-1 !text-xs" onClick={() => cut(s.id, s.title)}>
                Koble fra
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
