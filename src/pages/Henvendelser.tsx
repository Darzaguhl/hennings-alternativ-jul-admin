import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import { useEvents } from '../context/EventContext'
import type { Donor, DonorMessage, DonorMessageCategory, DonorMessageStatus } from '../types'
import PlanNewGoods from '../components/matplan/PlanNewGoods'
import PlanSuggestions from '../components/matplan/PlanSuggestions'
import { Badge, Button, Card, ErrorText, Input, Label, PageHeader, Segmented, Select } from '../components/ui'
import { hasAdminAccess } from '../utils/roles'

const CATEGORY: Record<DonorMessageCategory, { label: string; tone: 'neutral' | 'success' | 'warning' | 'critical' }> = {
  tilbud: { label: 'Tilbud', tone: 'success' },
  svar: { label: 'Svar fra giver', tone: 'neutral' },
  sporsmal: { label: 'Spørsmål', tone: 'warning' },
  avslag: { label: 'Avslag', tone: 'critical' },
  takk: { label: 'Takk', tone: 'neutral' },
  faktura: { label: 'Faktura', tone: 'neutral' },
  hotell: { label: 'Hotell', tone: 'neutral' },
  annet: { label: 'Annet', tone: 'neutral' },
}
const SOURCE = { pasted: 'Limt inn', form: 'Nettskjema', feed: 'E-post' } as const
const message = (err: unknown, fallback: string) => (err instanceof ApiError || err instanceof Error ? err.message : fallback)
const when = (iso: string) =>
  new Date(iso).toLocaleString('nb-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// The donor inbox: what donors write, matched to who they are, sorted by the AI and with a reply draft on
// request. Everything the AI says is a suggestion to check; nothing is sent from here.
export default function Henvendelser() {
  const { selectedEvent } = useEvents()
  const isAdmin = hasAdminAccess(selectedEvent?.viewer_role)
  const [filter, setFilter] = useState<DonorMessageStatus | 'all'>('new')
  const [messages, setMessages] = useState<DonorMessage[]>([])
  const [donors, setDonors] = useState<Donor[]>([])
  const [openId, setOpenId] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState('')
  const [mailbox, setMailbox] = useState('')
  const [mailboxes, setMailboxes] = useState<string[]>([])
  const [error, setError] = useState('')

  const load = useCallback(
    () =>
      api
        .donorMessages(filter === 'all' ? undefined : filter, 'donor', mailbox || undefined)
        .then((rows) => {
          setMessages(rows)
          setError('')
        })
        .catch((err) => setError(message(err, 'Kunne ikke laste henvendelsene.'))),
    [filter, mailbox],
  )

  useEffect(() => {
    if (isAdmin) load()
  }, [isAdmin, load])
  useEffect(() => {
    if (isAdmin) api.donors().then(setDonors).catch(() => setDonors([]))
    if (isAdmin) api.mailboxes().then(setMailboxes).catch(() => setMailboxes([]))
  }, [isAdmin])
  // The AI works in the background: look again while something is waiting.
  useEffect(() => {
    if (!messages.some((m) => m.ai_status === 'pending')) return
    const timer = setInterval(load, 4000)
    return () => clearInterval(timer)
  }, [messages, load])

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!isAdmin) return <p className="text-ink-600">Kun admin har tilgang til henvendelser.</p>

  const replace = (updated: DonorMessage) => {
    setMessages((all) => all.map((m) => (m.id === updated.id ? updated : m)))
    // Adding goods to the food plan can have made the giver.
    if (updated.donor && !donors.some((d) => d.id === updated.donor)) api.donors().then(setDonors).catch(() => {})
  }

  return (
    <div>
      <PageHeader
        title="Henvendelser"
        subtitle="Meldinger fra givere og mulige givere. AI-forslagene er forslag: sjekk dem, og du sender alle svar selv."
        action={<Button onClick={() => setAdding((v) => !v)}>{adding ? 'Lukk' : '+ Ny henvendelse'}</Button>}
      />
      <ConnectMail />
      {adding && (
        <NewMessage
          onCreated={(created) => {
            setAdding(false)
            setNotice(
              created.topic === 'volunteer'
                ? 'Avsenderen er en registrert frivillig, så meldingen ligger under Planlegging → Påmeldinger.'
                : '',
            )
            setFilter('new')
            setOpenId(created.id)
            load()
          }}
        />
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {mailboxes.length > 0 && (
          <div className="w-64">
            <Select aria-label="Postboks" value={mailbox} onChange={(e) => setMailbox(e.target.value)}>
              <option value="">Alle postbokser</option>
              {mailboxes.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </Select>
          </div>
        )}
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
      {notice && <p role="status" className="mb-3 text-sm text-green-800">{notice}</p>}
      <div className="flex flex-col gap-2">
        {messages.map((m) => (
          <MessageCard
            key={m.id}
            m={m}
            donors={donors}
            open={openId === m.id}
            onToggle={() => setOpenId(openId === m.id ? null : m.id)}
            onChanged={replace}
            onRemoved={() => {
              setOpenId(null)
              load()
            }}
            onHotel={() => {
              api.donors().then(setDonors).catch(() => {})
              load()
            }}
          />
        ))}
        {messages.length === 0 && !error && <p className="text-sm text-ink-600">Ingen henvendelser her.</p>}
      </div>
    </div>
  )
}

// How mail from the shared mailbox (post@) gets in without anyone pasting it. The people who set it up are the
// ones with access to the mail system and to the server settings, so this is a guide, not a form.
function ConnectMail() {
  const url = `${import.meta.env.VITE_API_BASE_URL}/api/crm/inbox/ingest/`
  const code = 'block mb-2 overflow-x-auto whitespace-pre rounded-lg bg-cream-100 px-3 py-2 text-xs text-ink-900'
  return (
    <details className="mb-4 rounded-lg border border-cream-200 bg-white px-4 py-3 text-sm text-ink-900">
      <summary className="cursor-pointer font-medium">Få e-post fra post@ inn hit automatisk</summary>
      <div className="mt-3 flex flex-col gap-3 text-ink-600">
        <p>
          Hver ny e-post til den felles postkassen kan legges inn som en henvendelse, uten at noen limer den inn. Den leses av AI
          etterpå, som for alle andre henvendelser. Det trengs to ting, og de gjøres av den som har tilgang til e-postsystemet og
          til innstillingene for tjenesten.
        </p>
        <div>
          <p className="font-medium text-ink-900">1. En hemmelig kode</p>
          <p>
            Lag en lang tilfeldig kode (for eksempel med <code>openssl rand -hex 32</code>) og legg den inn som innstillingen{' '}
            <code>DONOR_INBOX_INGEST_TOKEN</code> hos API-tjenesten. Uten den er innlegging av e-post slått av.
          </p>
        </div>
        <div>
          <p className="font-medium text-ink-900">2. En flyt i Power Automate (Microsoft 365)</p>
          <p className="mb-1">
            «Når en ny e-post kommer til en delt postboks (V2)» for post@, etterfulgt av handlingen «HTTP» med disse verdiene:
          </p>
          <code className={code}>Metode: POST{'\n'}URL: {url}</code>
          <code className={code}>Authorization: Bearer &lt;koden fra steg 1&gt;{'\n'}Content-Type: application/x-www-form-urlencoded</code>
          <p className="mb-1">
            Brødtekst: dette uttrykket, limt inn på fanen «Uttrykk». Det pakker e-posten slik at anførselstegn og linjeskift i teksten
            ikke ødelegger meldingen.
          </p>
          <code className={code}>{`concat('message_id=', uriComponent(triggerOutputs()?['body/internetMessageId']),
  '&from_email=', uriComponent(triggerOutputs()?['body/from']),
  '&subject=', uriComponent(triggerOutputs()?['body/subject']),
  '&body_html=', uriComponent(triggerOutputs()?['body/body']),
  '&received_at=', uriComponent(triggerOutputs()?['body/receivedDateTime']))`}</code>
        </div>
        <p>
          Den samme e-posten legges bare inn én gang, selv om flyten kjøres på nytt. E-post fra alternativjul.no, automatiske svar og
          tomme meldinger hoppes over. Det som sendes går bare til vår egen server.
        </p>
      </div>
    </details>
  )
}

function NewMessage({ onCreated }: { onCreated: (m: DonorMessage) => void }) {
  const [form, setForm] = useState({ from_name: '', from_email: '', organisation: '', phone: '', subject: '', body: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value })

  const add = async () => {
    setBusy(true)
    setError('')
    try {
      onCreated(await api.createDonorMessage(form))
    } catch (err) {
      setError(message(err, 'Kunne ikke legge til.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="mb-6 max-w-2xl">
      <p className="mb-3 text-sm text-ink-600">
        Lim inn en e-post eller en melding du har fått. Navnet og e-postadressen brukes til å finne giveren; selve adressen
        sendes aldri til AI.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div><Label>Fra (navn)</Label><Input value={form.from_name} onChange={set('from_name')} /></div>
        <div><Label>E-postadresse</Label><Input type="email" value={form.from_email} onChange={set('from_email')} /></div>
        <div><Label>Bedrift</Label><Input value={form.organisation} onChange={set('organisation')} /></div>
        <div><Label>Telefon</Label><Input value={form.phone} onChange={set('phone')} /></div>
      </div>
      <div className="mt-3"><Label>Emne</Label><Input value={form.subject} onChange={set('subject')} /></div>
      <div className="mt-3">
        <Label>Meldingen</Label>
        <textarea
          rows={8}
          value={form.body}
          onChange={set('body')}
          className="w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none"
        />
      </div>
      <ErrorText>{error}</ErrorText>
      <Button onClick={add} disabled={busy || !form.body.trim()} className="mt-3">
        {busy ? 'Legger til …' : 'Legg til'}
      </Button>
    </Card>
  )
}

function MessageCard({
  m, donors, open, onToggle, onChanged, onRemoved, onHotel,
}: {
  m: DonorMessage
  donors: Donor[]
  open: boolean
  onToggle: () => void
  onChanged: (m: DonorMessage) => void
  onRemoved: () => void
  onHotel: () => void
}) {
  const [instruction, setInstruction] = useState(m.draft_instruction)
  const [subject, setSubject] = useState(m.draft_subject)
  const [body, setBody] = useState(m.draft_body)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setSubject(m.draft_subject)
    setBody(m.draft_body)
  }, [m.draft_subject, m.draft_body])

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

  const sent = m.direction === 'out'
  const who = sent ? `Til ${m.to_email || 'giveren'}` : m.from_name || m.organisation || m.from_email || 'Ukjent avsender'
  const category = m.ai_category ? CATEGORY[m.ai_category] : null
  const extracted = m.ai_extracted
  const items = extracted.items ?? []
  const pickup = extracted.pickup
  const mailto = `mailto:${m.from_email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`

  return (
    <Card className="!p-4">
      <button onClick={onToggle} aria-expanded={open} className="flex w-full flex-wrap items-center justify-between gap-2 text-left">
        <div className="min-w-0">
          <p className="truncate font-medium text-ink-900">{m.subject || m.ai_summary || who}</p>
          <p className="truncate text-sm text-ink-600">
            {who} · {when(m.received_at)} · {SOURCE[m.source]}
            {m.mailbox && ` · ${m.mailbox}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {sent && <Badge tone="success">Sendt</Badge>}
          {m.ai_urgency === 'haster' && <Badge tone="critical">Haster</Badge>}
          {category && <Badge tone={category.tone}>{category.label}</Badge>}
          <Badge tone={m.donor ? 'success' : 'warning'}>{m.donor_name ?? 'Ukjent giver'}</Badge>
          {m.status !== 'new' && <Badge tone="neutral">{m.status === 'handled' ? 'Ferdig' : 'Avvist'}</Badge>}
        </div>
      </button>

      {open && (
        <div className="mt-4 flex flex-col gap-4 border-t border-cream-200 pt-4">
          <p className="text-sm text-ink-600">
            {[m.from_name, m.organisation, m.from_email, m.phone].filter(Boolean).join(' · ') || 'Ingen avsenderinformasjon'}
          </p>
          <div className="whitespace-pre-wrap rounded-lg bg-cream-50 p-3 text-sm text-ink-900">{m.body}</div>

          <div>
            <Label>Giver</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                aria-label="Giver"
                value={m.donor ?? ''}
                onChange={(e) => run('donor', () => api.updateDonorMessage(m.id, { donor: e.target.value ? Number(e.target.value) : null }))}
              >
                <option value="">Ukjent giver</option>
                {donors.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </Select>
            </div>
            {m.history && <p className="mt-1 text-xs text-ink-600">Gitt tidligere: {m.history}</p>}
          </div>

          {!sent && (
          <div className="rounded-lg border border-gold-300 bg-gold-300/10 p-3">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-600">Forslag fra AI: sjekk selv</p>
            {m.ai_status === 'pending' && <p className="text-sm text-ink-600">AI leser meldingen …</p>}
            {m.ai_status === 'off' && <p className="text-sm text-ink-600">AI er ikke slått på eller satt opp, så meldingen er ikke sortert.</p>}
            {m.ai_status === 'failed' && <p className="text-sm text-ink-600">AI klarte ikke å lese meldingen.</p>}
            {m.ai_status === 'done' && (
              <div className="flex flex-col gap-2 text-sm text-ink-900">
                <p>{m.ai_summary}</p>
                {items.length > 0 && (
                  <ul className="list-disc pl-5">
                    {items.map((it, i) => (
                      <li key={i}>
                        {it.what}
                        {it.quantity !== null && ` · ${it.quantity} ${it.unit ?? ''}`.trimEnd()}
                        {it.estimated_value_nok !== null && ` · ca. ${it.estimated_value_nok} kr`}
                      </li>
                    ))}
                  </ul>
                )}
                {pickup && Object.values(pickup).some((v) => v !== null) && (
                  <p>
                    Henting:{' '}
                    {[pickup.date, pickup.time_window, pickup.address, pickup.needs_cold ? 'trenger kjøling' : null, pickup.expiry_date ? `holdbar til ${pickup.expiry_date}` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
                {extracted.next_action && (
                  <p>Neste steg: {extracted.next_action}{extracted.next_action_date ? ` (${extracted.next_action_date})` : ''}</p>
                )}
              </div>
            )}
            {m.ai_status !== 'pending' && (
              <Button variant="secondary" disabled={!!busy} onClick={() => run('sort', () => api.sortDonorMessage(m.id))} className="mt-2">
                Sorter på nytt
              </Button>
            )}
          </div>
          )}

          {!sent && m.ai_status === 'done' && ((m.plan_suggestions?.length ?? 0) > 0 || (m.plan_new_goods?.length ?? 0) > 0) && (
          <div className="rounded-lg border border-gold-300 bg-gold-300/10 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-600">Forslag til matplanen: sjekk selv</p>
            <div className="flex flex-col gap-3">
              {m.plan_suggestions.length > 0 && (
                <PlanSuggestions messageId={m.id} suggestions={m.plan_suggestions} onChanged={onChanged} />
              )}
              {(m.plan_new_goods?.length ?? 0) > 0 && (
                <PlanNewGoods messageId={m.id} goods={m.plan_new_goods} askDonor={!m.donor} onChanged={onChanged} />
              )}
            </div>
          </div>
          )}

          {!sent && (
          <div>
            <Label>Svar</Label>
            <div className="flex flex-wrap gap-2">
              <div className="min-w-[14rem] flex-1">
                <Input
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  placeholder="Hva skal svaret gjøre? F.eks. «Takk ja, spør om hentetid»"
                  maxLength={300}
                />
              </div>
              <Button disabled={!!busy} onClick={() => run('draft', () => api.draftDonorMessage(m.id, instruction))}>
                {busy === 'draft' ? 'Skriver …' : body ? 'Lag nytt utkast' : 'Lag utkast'}
              </Button>
            </div>
            {body && (
              <div className="mt-3 flex flex-col gap-2">
                <Input aria-label="Emne" value={subject} onChange={(e) => setSubject(e.target.value)} />
                <textarea
                  aria-label="Svarutkast"
                  rows={9}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none"
                />
                <p className="text-xs text-ink-600">Utkast fra AI. Les det, rett det og skriv inn navnet ditt før du sender.</p>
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
                  <Button
                    variant="secondary"
                    disabled={!!busy || (subject === m.draft_subject && body === m.draft_body)}
                    onClick={() => run('save', () => api.updateDonorMessage(m.id, { draft_subject: subject, draft_body: body }))}
                  >
                    Lagre utkastet
                  </Button>
                </div>
              </div>
            )}
          </div>
          )}

          <ErrorText>{error}</ErrorText>
          <div className="flex flex-wrap gap-2 border-t border-cream-200 pt-3">
            {sent ? null : m.status === 'new' ? (
              <>
                <Button disabled={!!busy} onClick={() => run('status', () => api.updateDonorMessage(m.id, { status: 'handled' }))}>Marker som ferdig</Button>
                <Button variant="secondary" disabled={!!busy} onClick={() => run('status', () => api.updateDonorMessage(m.id, { status: 'dismissed' }))}>Avvis</Button>
              </>
            ) : (
              <Button variant="secondary" disabled={!!busy} onClick={() => run('status', () => api.updateDonorMessage(m.id, { status: 'new' }))}>Åpne igjen</Button>
            )}
            {!sent && (!m.donor || (m.ai_category === 'hotell' && donors.find((d) => d.id === m.donor)?.kind !== 'hotel')) && (
              <Button
                variant="secondary"
                disabled={!!busy}
                onClick={() =>
                  run('hotel', async () => {
                    const updated = await api.moveToHotel(m.id)
                    onHotel()
                    return updated
                  })
                }
              >
                Legg til som hotell
              </Button>
            )}
            {!sent && (
              <Button
                variant="secondary"
                disabled={!!busy}
                onClick={() =>
                  run('artist', async () => {
                    await api.moveToArtists(m.id)
                    onRemoved()
                  })
                }
              >
                Flytt til Artister
              </Button>
            )}
            <Button
              variant="danger"
              disabled={!!busy}
              onClick={() => {
                if (!confirm('Slette denne henvendelsen for godt?')) return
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
