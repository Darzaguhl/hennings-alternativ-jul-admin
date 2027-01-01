import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import { useEvents } from '../context/EventContext'
import { useAuth } from '../context/AuthContext'
import { answeredText, myName, signed } from '../utils/mail'
import type { DonorMessage, DonorMessageStatus, SignupPlan, SignupResult } from '../types'
import { Badge, Button, Card, ErrorText, Input, Label, PageHeader, Segmented } from '../components/ui'
import { canRunEvent } from '../utils/roles'
import AllSignups from '../components/signups/AllSignups'

const INTENT: Record<SignupPlan['intent'], string> = {
  avmelding: 'Avmelding',
  endring: 'Endring',
  ny_paamelding: 'Ny påmelding',
  sporsmal: 'Spørsmål',
  annet: 'Annet',
}
const CONFIDENCE: Record<SignupPlan['confidence'], { label: string; tone: 'success' | 'warning' | 'neutral' }> = {
  hoy: { label: 'Tydelig', tone: 'success' },
  middels: { label: 'Rimelig sikker', tone: 'warning' },
  lav: { label: 'Uklart', tone: 'neutral' },
}
const message = (err: unknown, fallback: string) => (err instanceof ApiError || err instanceof Error ? err.message || fallback : fallback)
const when = (iso: string) => new Date(iso).toLocaleString('nb-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const plan = (m: DonorMessage): SignupPlan | null => ('intent' in m.signup_plan ? (m.signup_plan as SignupPlan) : null)
const result = (m: DonorMessage): SignupResult | null => ('applied_at' in m.signup_result ? (m.signup_result as SignupResult) : null)

// Signups, however they came in: everyone's wishes and history, and apart from that the e-mails about a signup
// that still need someone.
export default function Paameldinger() {
  const { selectedEvent } = useEvents()
  const runsIt = canRunEvent(selectedEvent?.viewer_role)
  const [view, setView] = useState<'all' | 'mail'>('all')

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!runsIt) return <p className="text-ink-600">Kun eier, admin og koordinator har tilgang til påmeldingene.</p>

  return (
    <div>
      <PageHeader
        title="Påmeldinger"
        subtitle={
          view === 'all'
            ? 'Påmeldinger fra appen, nettsiden og e-post. Bare godkjente vakter teller i planlegging og innsjekk.'
            : 'E-post fra frivillige om å melde seg på, endre eller melde seg av. AI-en foreslår hva som bør gjøres, og du utfører det med ett klikk. Den frivillige får alltid beskjed.'
        }
      />
      <div className="mb-4">
        <Segmented
          label="Visning"
          value={view}
          onChange={setView}
          options={[
            { value: 'all', label: 'Alle påmeldinger' },
            { value: 'mail', label: 'E-post' },
          ]}
        />
      </div>
      {view === 'all' ? <AllSignups key={selectedEvent.id} eventId={selectedEvent.id} /> : <MailSignups />}
    </div>
  )
}

// Mail from volunteers about their signup. The AI reads each one and proposes what to do about it, picked from the
// volunteer's own signups and the oppgaver with room; one click does it (through the same rules as when a volunteer
// signs up themselves), and the volunteer is told. If the event is set to «selvstendig», clear avmeldinger and simple
// changes are done by the AI alone, and show here as done, with a way to undo.
function MailSignups() {
  const { selectedEvent } = useEvents()
  const runsIt = canRunEvent(selectedEvent?.viewer_role)
  const [filter, setFilter] = useState<DonorMessageStatus | 'all'>('new')
  const [messages, setMessages] = useState<DonorMessage[]>([])
  const [openId, setOpenId] = useState<number | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(
    () =>
      api
        .donorMessages(filter === 'all' ? undefined : filter, 'volunteer')
        .then((rows) => {
          setMessages(rows)
          setError('')
        })
        .catch((err) => setError(message(err, 'Kunne ikke laste påmeldingene.'))),
    [filter],
  )
  useEffect(() => {
    if (runsIt) load()
  }, [runsIt, load])
  // The AI works in the background: look again while a fresh mail has no proposal yet.
  useEffect(() => {
    const waiting = messages.some(
      (m) => m.status === 'new' && !plan(m) && (m.ai_status === 'pending' || Date.now() - new Date(m.received_at).getTime() < 120000),
    )
    if (!waiting) return
    const timer = setInterval(load, 4000)
    return () => clearInterval(timer)
  }, [messages, load])

  const replace = (updated: DonorMessage) => setMessages((all) => all.map((m) => (m.id === updated.id ? updated : m)))

  return (
    <div>
      <div className="mb-4">
        <Segmented
          label="Vis"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'new', label: 'Nye' },
            { value: 'handled', label: 'Ferdige' },
            { value: 'dismissed', label: 'Avviste' },
            { value: 'all', label: 'Alle' },
          ]}
        />
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-col gap-2">
        {messages.map((m) => (
          <SignupCard
            key={m.id}
            m={m}
            open={openId === m.id}
            onToggle={() => setOpenId(openId === m.id ? null : m.id)}
            onChanged={replace}
            onRemoved={() => {
              setOpenId(null)
              load()
            }}
          />
        ))}
        {messages.length === 0 && !error && <p className="text-sm text-ink-600">Ingen påmeldinger på e-post her.</p>}
      </div>
    </div>
  )
}

function SignupCard({
  m, open, onToggle, onChanged, onRemoved,
}: {
  m: DonorMessage
  open: boolean
  onToggle: () => void
  onChanged: (m: DonorMessage) => void
  onRemoved: () => void
}) {
  const p = plan(m)
  const done = result(m)
  const [picked, setPicked] = useState<Set<number>>(new Set((p?.actions ?? []).map((_, i) => i)))
  const [instruction, setInstruction] = useState(m.draft_instruction)
  const [subject, setSubject] = useState(m.draft_subject)
  const { user } = useAuth()
  const name = myName(user)
  const [body, setBody] = useState(signed(m.draft_body, name))
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => setPicked(new Set((p?.actions ?? []).map((_, i) => i))), [m.signup_plan]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setSubject(m.draft_subject)
    setBody(signed(m.draft_body, name))
  }, [m.draft_subject, m.draft_body, name])

  const run = async (what: string, action: () => Promise<DonorMessage | void>) => {
    setBusy(what)
    setError('')
    try {
      const updated = await action()
      if (updated) onChanged(updated)
    } catch (err) {
      setError(message(err, 'Det gikk ikke.'))
    } finally {
      setBusy('')
    }
  }

  const who = m.volunteer_name ?? m.from_name ?? m.from_email ?? 'Ukjent avsender'
  const applied = done && !done.undone
  const mailto = `mailto:${m.from_email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  const toggle = (i: number) => {
    const next = new Set(picked)
    if (next.has(i)) next.delete(i)
    else next.add(i)
    setPicked(next)
  }

  return (
    <Card className="!p-4">
      <button onClick={onToggle} aria-expanded={open} className="flex w-full flex-wrap items-center justify-between gap-2 text-left">
        <div className="min-w-0">
          <p className="truncate font-medium text-ink-900">{p?.summary || m.subject || who}</p>
          <p className="truncate text-sm text-ink-600">
            {who} · {when(m.received_at)}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {p && <Badge tone="neutral">{INTENT[p.intent]}</Badge>}
          {p && !applied && <Badge tone={CONFIDENCE[p.confidence].tone}>{CONFIDENCE[p.confidence].label}</Badge>}
          {!m.volunteer && <Badge tone="warning">Ikke registrert</Badge>}
          {m.answered_at && <Badge tone="success">Svart</Badge>}
          {applied && <Badge tone="success">{done.auto ? 'Gjort av AI' : 'Utført'}</Badge>}
          {done?.undone && <Badge tone="neutral">Angret</Badge>}
          {!applied && m.status !== 'new' && <Badge tone="neutral">{m.status === 'handled' ? 'Ferdig' : 'Avvist'}</Badge>}
        </div>
      </button>

      {open && (
        <div className="mt-4 flex flex-col gap-4 border-t border-cream-200 pt-4">
          <p className="text-sm text-ink-600">{[m.from_name, m.from_email, m.phone].filter(Boolean).join(' · ') || 'Ingen avsenderinformasjon'}</p>
          {m.answered_at && <p className="text-sm text-green-800">{answeredText(m)}</p>}
          <div className="whitespace-pre-wrap rounded-lg bg-cream-50 p-3 text-sm text-ink-900">{m.body}</div>

          {applied && done && (
            <div className="rounded-lg border border-green-700/30 bg-green-700/5 p-3 text-sm text-ink-900">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-600">
                {done.auto ? 'Gjort av AI' : 'Utført'} {when(done.applied_at)}
              </p>
              <ul className="list-disc pl-5">
                {done.actions.map((a, i) => (
                  <li key={i}>
                    {a.action === 'withdraw' ? 'Meldt av' : 'Meldt på'}: {a.label}
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-ink-600">Den frivillige har fått beskjed.</p>
              <Button variant="secondary" className="mt-2" disabled={!!busy} onClick={() => run('undo', () => api.undoSignupMessage(m.id))}>
                {busy === 'undo' ? 'Angrer …' : 'Angre'}
              </Button>
            </div>
          )}

          {!applied && (
            <div className="rounded-lg border border-gold-300 bg-gold-300/10 p-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-600">Forslag fra AI: sjekk selv</p>
              {!p && <p className="text-sm text-ink-600">Ikke noe forslag ennå. AI-en kan fortsatt lese e-posten, eller forslag er slått av (Oppsett → AI).</p>}
              {p && (
                <div className="flex flex-col gap-2 text-sm text-ink-900">
                  {p.unclear && <p className="text-ink-600">Uklart: {p.unclear}</p>}
                  {p.auto_refused && <p className="text-red-700">AI-en prøvde å gjøre dette selv, men reglene stoppet det: {p.auto_refused}</p>}
                  {p.actions.length === 0 && !p.unclear && <p className="text-ink-600">Ingen handling foreslått.</p>}
                  {p.actions.map((a, i) => (
                    <label key={`${a.action}-${a.slot_id}`} className="flex items-start gap-2">
                      <input type="checkbox" className="mt-1" checked={picked.has(i)} onChange={() => toggle(i)} />
                      <span>
                        <strong>{a.action === 'withdraw' ? 'Meld av' : 'Meld på'}</strong>: {a.label}
                        <span className="block text-xs text-ink-600">{a.reason}</span>
                      </span>
                    </label>
                  ))}
                  {p.actions.length > 0 && (
                    <div>
                      {!m.volunteer && (
                        <p className="mb-1 text-xs text-ink-600">
                          Avsenderen er ikke en registrert frivillig med denne adressen, så dette må gjøres for hånd.
                        </p>
                      )}
                      <Button
                        disabled={!!busy || picked.size === 0 || !m.volunteer}
                        onClick={() => run('apply', () => api.applySignupMessage(m.id, [...picked].sort()))}
                      >
                        {busy === 'apply' ? 'Utfører …' : 'Utfør valgte'}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div>
            <Label>Svar</Label>
            <div className="flex flex-wrap gap-2">
              <div className="min-w-[14rem] flex-1">
                <Input value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder="Hva skal svaret gjøre?" maxLength={300} />
              </div>
              <Button
                disabled={!!busy}
                onClick={() => run('draft', () => api.draftDonorMessage(m.id, instruction))}
              >
                {busy === 'draft' ? 'Skriver …' : body ? 'Lag nytt utkast' : 'Lag utkast'}
              </Button>
            </div>
            {body && (
              <div className="mt-3 flex flex-col gap-2">
                <Input aria-label="Emne" value={subject} onChange={(e) => setSubject(e.target.value)} />
                <textarea
                  aria-label="Svarutkast"
                  rows={7}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      await navigator.clipboard?.writeText(`${subject}\n\n${body}`)
                      setCopied(true)
                    }}
                  >
                    {copied ? 'Kopiert' : 'Kopier'}
                  </Button>
                  {m.from_email && (
                    <a href={mailto} className="rounded-full bg-green-700 px-4 py-2 text-sm font-medium text-cream-50">
                      Åpne i e-postprogrammet
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          <ErrorText>{error}</ErrorText>
          <div className="flex flex-wrap gap-2 border-t border-cream-200 pt-3">
            {m.status === 'new' ? (
              <>
                <Button variant="secondary" disabled={!!busy} onClick={() => run('status', () => api.updateDonorMessage(m.id, { status: 'handled' }))}>
                  Marker som ferdig
                </Button>
                <Button variant="secondary" disabled={!!busy} onClick={() => run('status', () => api.updateDonorMessage(m.id, { status: 'dismissed' }))}>
                  Avvis
                </Button>
              </>
            ) : (
              !applied && (
                <Button variant="secondary" disabled={!!busy} onClick={() => run('status', () => api.updateDonorMessage(m.id, { status: 'new' }))}>
                  Åpne igjen
                </Button>
              )
            )}
            <Button
              variant="danger"
              disabled={!!busy}
              onClick={() => {
                if (!confirm('Slette denne e-posten for godt?')) return
                run('delete', async () => {
                  await api.deleteDonorMessage(m.id)
                  onRemoved()
                })
              }}
            >
              Slett
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
