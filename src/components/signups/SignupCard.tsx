import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import type { SignupAnswer, SignupPerson, SignupVakt } from '../../types'
import { Badge, Button, Card, ErrorText, Label } from '../ui'
import { message as errorText } from '../artists/shared'
import { at, SignupHistory, SOURCE } from './shared'

const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' })
const time = (t: string) => t.slice(0, 5)
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`

const STATUS = {
  waiting: { label: 'Venter', tone: 'warning' },
  approved: { label: 'Godkjent', tone: 'success' },
  denied: { label: 'Avslått', tone: 'critical' },
  cancelled: { label: 'Kansellert', tone: 'neutral' },
} as const

const small = '!px-3 !py-1.5 !text-xs'
const textarea = 'w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900'

// One person's signup: who they are, what they wish for vakt by vakt, and the planner's answer to each.
export default function SignupCard({
  person: p, eventId, open, onToggle, onChanged,
}: {
  person: SignupPerson
  eventId: number
  open: boolean
  onToggle: () => void
  onChanged: () => Promise<unknown>
}) {
  const [note, setNote] = useState(p.note)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const waiting = p.vakter.filter((v) => v.status === 'waiting')

  const run = async (work: () => Promise<unknown>, failed: string) => {
    setBusy(true)
    setError('')
    try {
      await work()
      await onChanged()
    } catch (err) {
      setError(errorText(err, failed))
    } finally {
      setBusy(false)
    }
  }

  const decide = (action: SignupAnswer, vakter: SignupVakt[]) => {
    const what = vakter.map((v) => v.title).join(', ')
    if (action === 'deny' || action === 'cancel' || action === 'release') {
      const verb = action === 'deny' ? 'Avslå' : action === 'cancel' ? 'Kansellere' : 'Melde av'
      if (!confirm(`${verb} ${what} for ${p.name}? Påmeldingen på vakten fjernes, og personen får beskjed.`)) return
    }
    run(async () => {
      await api.decideSignup(eventId, p.user, vakter.map((v) => v.shift), action, message)
      setMessage('')
    }, 'Kunne ikke svare på påmeldingen.')
  }

  return (
    <Card className="!p-4">
      {/* The name and the text open and close the card; the right side, with the time and the buttons, does not. */}
      <div
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('[data-opens]')) onToggle()
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span data-opens className="flex cursor-pointer flex-wrap items-baseline gap-x-2">
            <button aria-expanded={open} className="font-medium text-ink-900">
              {p.name}
            </button>
            <span className="text-xs text-ink-600">
              {[p.age !== null && `${p.age} år`, p.phone, p.email].filter(Boolean).join(' · ')}
            </span>
          </span>
          <span className="flex flex-wrap items-center gap-1.5 text-xs text-ink-600">
            {p.sources
              .filter((s) => s !== 'unknown' && s !== 'admin')
              .map((s) => (
                <Badge key={s} tone="neutral">
                  {SOURCE[s]}
                </Badge>
              ))}
            {p.x1 && <Badge tone="success">Vaktleder (X1)</Badge>}
            {p.vakter.length === 0 && <Badge tone="warning">Meldt av alt</Badge>}
            {p.first_at && <span>Påmeldt {at(p.first_at)}</span>}
            {p.last_at && <span>· Sist endret {at(p.last_at)}</span>}
          </span>
        </div>
        <p data-opens className="mt-1 w-fit cursor-pointer text-xs text-ink-600">
          {p.record.events > 0
            ? `Tidligere: ${many(p.record.events, 'arrangement', 'arrangementer')}, ${many(p.record.attended, 'oppmøtt vakt', 'oppmøtte vakter')}.`
            : 'Ny frivillig.'}
          {p.note && <span className="ml-2 font-medium text-ink-900">Kommentar: {p.note}</span>}
        </p>
        {[p.qualifications, p.about].filter(Boolean).map((text, i) => (
          <p key={i} data-opens className={`mt-1 w-fit cursor-pointer text-sm text-ink-600 ${open ? '' : 'line-clamp-2'}`}>
            {text}
          </p>
        ))}

        {p.vakter.map((v) => (
          <div key={v.shift} className="mt-3 flex flex-wrap items-start justify-between gap-2 border-t border-cream-200 pt-3 text-sm">
            <div data-opens className="cursor-pointer text-ink-900">
              <span className="font-medium">{v.title}</span>{' '}
              <span className="text-ink-600">
                {day(v.date)} {time(v.start_time)}–{time(v.end_time)}
              </span>
              <span className="block">
                {[...v.choices.map((c) => `${c.choice}. ${c.name}`), ...(v.fallback ? ['Hva som helst'] : [])].join(' · ')}
              </span>
              {v.message && <span className="block text-xs text-ink-600">Sendt med svaret: {v.message}</span>}
              {v.cancel_requested_at && (
                <span className="mt-1 block rounded-lg bg-gold-300/20 px-3 py-2">
                  <span className="block text-xs font-semibold text-ink-900">Vil bli meldt av · {at(v.cancel_requested_at)}</span>
                  <span className="block whitespace-pre-wrap">{v.cancel_reason}</span>
                </span>
              )}
              {!v.cancel_requested_at && v.status === 'cancelled' && v.cancel_reason && (
                <span className="block text-xs text-ink-600">Ba om å bli meldt av: {v.cancel_reason}</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={STATUS[v.status].tone}>{STATUS[v.status].label}</Badge>
              {v.status !== 'approved' && (
                <Button className={small} disabled={busy} onClick={() => decide('approve', [v])}>
                  Godkjenn
                </Button>
              )}
              {v.cancel_requested_at && (
                <>
                  <Button variant="danger" className={small} disabled={busy} onClick={() => decide('release', [v])}>
                    Meld av
                  </Button>
                  <Button variant="secondary" className={small} disabled={busy} onClick={() => decide('keep', [v])}>
                    Behold på vakten
                  </Button>
                </>
              )}
              {/* A no answers a waiting signup; an approved one is called off. */}
              {!v.cancel_requested_at && v.status === 'waiting' && (
                <Button variant="danger" className={small} disabled={busy} onClick={() => decide('deny', [v])}>
                  Avslå
                </Button>
              )}
              {!v.cancel_requested_at && v.status === 'approved' && (
                <Button variant="secondary" className={small} disabled={busy} onClick={() => decide('cancel', [v])}>
                  Kanseller
                </Button>
              )}
            </div>
          </div>
        ))}
        {waiting.length > 1 && (
          <div className="mt-3 flex justify-end">
            <Button className={small} disabled={busy} onClick={() => decide('approve', waiting)}>
              Godkjenn alle ({waiting.length})
            </Button>
          </div>
        )}
        <ErrorText>{error}</ErrorText>

        {open && (
          <div className="mt-3 flex flex-col gap-3 border-t border-cream-200 pt-3 text-sm">
            <div>
              <Label>Melding fra arrangøren (sendes med neste svar)</Label>
              <textarea aria-label="Melding fra arrangøren" rows={2} className={textarea} value={message} onChange={(e) => setMessage(e.target.value)} />
            </div>
            <div>
              <Label>Intern kommentar (vises aldri for den frivillige)</Label>
              <textarea aria-label="Intern kommentar" rows={2} className={textarea} value={note} onChange={(e) => setNote(e.target.value)} />
              {note.trim() !== p.note && (
                <Button
                  variant="secondary"
                  className={`${small} mt-1`}
                  disabled={busy}
                  onClick={() => run(() => api.saveSignupNote(eventId, p.user, note), 'Kunne ikke lagre kommentaren.')}
                >
                  Lagre kommentar
                </Button>
              )}
            </div>
            <div>
              <p className="mb-1 font-semibold text-ink-900">Historikk</p>
              {p.history.length ? <SignupHistory entries={p.history} /> : <p className="text-ink-600">Ingenting loggført.</p>}
            </div>
            <Link to={`/frivillige/${p.user}`} className="text-green-800 underline">
              Profil
            </Link>
          </div>
        )}
      </div>
    </Card>
  )
}
