import { useEffect, useRef, useState, type ReactNode } from 'react'
import { api, ApiError } from '../api/client'
import type { FeedbackItem } from '../types'
import { FEEDBACK_CHANGED } from '../utils/feedback'
import { Badge, Button, ErrorText } from './ui'

const CATEGORY: Record<string, string> = {
  kan_ikke_komme: 'Kan ikke komme',
  vil_bytte: 'Vil bytte',
  helse_sikkerhet: 'Helse / sikkerhet',
  sporsmal: 'Spørsmål',
  annet: 'Annet',
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('no-NO', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })

// One tilbakemelding: what was written, what the AI made of it, the answer, and what can be done with it.
// `heading` says whose or which it is, as that depends on the page.
export default function FeedbackEntry({ item, heading, onChange }: { item: FeedbackItem; heading: ReactNode; onChange: () => void }) {
  const [answer, setAnswer] = useState<string | null>(null) // null: not writing
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Told just now, from this page, before the list has been fetched again.
  const [toldNow, setToldNow] = useState<FeedbackItem['read']>(null)
  const read = item.read ?? toldNow
  const shown = useRef<HTMLDivElement>(null)
  const readOnSight = item.auto_read && item.status === 'new' && !read && !item.reply

  // Where the event asks for it, having it on screen for a moment is reading it. Not what is further down the list.
  useEffect(() => {
    const element = shown.current
    if (!readOnSight || !element) return
    let timer: number | undefined
    const watch = new IntersectionObserver(
      ([entry]) => {
        window.clearTimeout(timer)
        if (!entry.isIntersecting) return
        timer = window.setTimeout(() => {
          watch.disconnect()
          // A failure is not worth a message here: it is tried again the next time the page is opened.
          api.readFeedback(item.event.id, item.id, true).then((reply) => setToldNow(reply.read)).catch(() => {})
        }, 1000)
      },
      { threshold: 0.6 },
    )
    watch.observe(element)
    return () => {
      window.clearTimeout(timer)
      watch.disconnect()
    }
  }, [readOnSight, item.event.id, item.id])

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try {
      await action()
      setAnswer(null)
      onChange()
      window.dispatchEvent(new Event(FEEDBACK_CHANGED))
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Kunne ikke lagre.' : 'Kunne ikke lagre.')
    } finally {
      setBusy(false)
    }
  }

  const mark = (status: 'new' | 'handled' | 'dismissed') => run(() => api.handleFeedback(item.event.id, item.id, status))
  const send = () => run(() => api.replyFeedback(item.event.id, item.id, answer ?? ''))

  return (
    <div ref={shown} className="py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {heading}
        <span className="text-xs text-ink-400">{when(item.created_at)}</span>
        {item.ai.status === 'done' && (
          <>
            <Badge tone={item.ai.category === 'helse_sikkerhet' ? 'critical' : 'neutral'}>
              {CATEGORY[item.ai.category] ?? item.ai.category}
            </Badge>
            {item.ai.urgency === 'haster' && <Badge tone="warning">Haster</Badge>}
          </>
        )}
        {item.status !== 'new' && <Badge tone="success">{item.status === 'handled' ? 'Ferdig' : 'Avvist'}</Badge>}
      </div>
      <p className="mt-1 whitespace-pre-wrap text-sm text-ink-900">{item.message}</p>
      {item.reply ? (
        <div className="mt-2 rounded-lg border-l-4 border-green-700 bg-cream-100 px-3 py-2 text-sm text-ink-900">
          <div className="text-xs text-ink-600">
            Svart {when(item.reply.at)}
            {item.reply.by && ` av ${item.reply.by}`}
          </div>
          <p className="whitespace-pre-wrap">{item.reply.text}</p>
        </div>
      ) : item.ai.status === 'done' ? (
        <div className="mt-1 rounded-lg bg-cream-100 px-3 py-2 text-xs text-ink-700">
          <div>
            <span className="font-semibold">Oppsummert:</span> {item.ai.summary}
          </div>
          {item.ai.suggestion && (
            <div>
              <span className="font-semibold">Forslag:</span> {item.ai.suggestion}
              {item.ai.wished_oppgave && ` (ønsker ${item.ai.wished_oppgave})`}
            </div>
          )}
          <div className="text-ink-400">Sortert av AI. Les selve meldingen og avgjør selv.</div>
        </div>
      ) : (
        item.ai.status === 'failed' && <p className="mt-1 text-xs text-ink-400">AI fikk ikke sortert denne. Les den selv.</p>
      )}
      {read && !item.reply && (
        <p className="mt-1 text-xs text-green-800">
          ✓ Beskjed om at den er lest sendt {when(read.at)}
          {read.by && ` (${read.by})`}
        </p>
      )}
      <ErrorText>{error}</ErrorText>
      {answer !== null ? (
        <div className="mt-2">
          <textarea
            aria-label="Svar til den frivillige"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            rows={3}
            maxLength={500}
            autoFocus
            className="w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none"
          />
          <p className="text-xs text-ink-600">
            Sendes på e-post og til «Beskjeder». Saken merkes som ferdig, og du kan bare svare én gang.
          </p>
          <div className="mt-2 flex gap-2">
            <Button className="!py-1 !text-xs" disabled={busy || !answer.trim()} onClick={send}>
              {busy ? 'Sender …' : 'Send svar'}
            </Button>
            <Button variant="secondary" className="!py-1 !text-xs" disabled={busy} onClick={() => setAnswer(null)}>
              Avbryt
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          {!item.reply && (
            <Button className="!py-1 !text-xs" disabled={busy} onClick={() => setAnswer('')}>
              Svar
            </Button>
          )}
          {!item.reply && !read && !readOnSight && (
            <Button
              variant="secondary"
              className="!py-1 !text-xs"
              disabled={busy}
              onClick={() => run(() => api.readFeedback(item.event.id, item.id))}
            >
              Si fra at den er lest
            </Button>
          )}
          {item.status === 'new' ? (
            <>
              <Button variant="secondary" className="!py-1 !text-xs" disabled={busy} onClick={() => mark('handled')}>
                Ferdig
              </Button>
              <Button variant="secondary" className="!py-1 !text-xs" disabled={busy} onClick={() => mark('dismissed')}>
                Avvis
              </Button>
            </>
          ) : (
            <Button variant="secondary" className="!py-1 !text-xs" disabled={busy} onClick={() => mark('new')}>
              Åpne igjen
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
