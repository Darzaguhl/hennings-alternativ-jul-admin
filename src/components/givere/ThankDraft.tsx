import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { myName, signed } from '../../utils/mail'
import { message } from '../matplan/shared'
import { Button, ErrorText, Input } from '../ui'
import { useUnsavedChanges } from '../unsaved'

type Draft = Awaited<ReturnType<typeof api.thankDraft>>

// A thank-you for what arrived that year, to read, change and send from one's own mail program. Nothing is saved
// here; the sent mail is what goes into the history, when it goes from a mailbox that is fed in.
export default function ThankDraft({ donorId, year, onClose }: { donorId: number; year: number; onClose: () => void }) {
  const { user } = useAuth()
  const name = myName(user)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [instruction, setInstruction] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  // Changed by hand and not yet copied or opened: closing the panel asks first.
  const [taken, setTaken] = useState(false)
  useUnsavedChanges(!!draft && !taken && (subject !== draft.subject || body !== draft.body))

  const write = useCallback(
    async (wish: string) => {
      setBusy(true)
      setError('')
      try {
        const answer = await api.thankDraft(donorId, year, wish)
        const next = { ...answer, body: signed(answer.body, name) }
        setDraft(next)
        setSubject(next.subject)
        setBody(next.body)
        setCopied(false)
        setTaken(false)
      } catch (err) {
        setError(message(err, 'Kunne ikke lage utkastet.'))
      } finally {
        setBusy(false)
      }
    },
    [donorId, year, name],
  )
  // Once: asking the AI twice for the same draft costs money.
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    write('')
  }, [write])

  const change = (set: (value: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value)
    setCopied(false)
    setTaken(false)
  }

  return (
    <div className="mb-2 flex flex-col gap-2 rounded-lg border border-cream-200 bg-cream-50 p-3 text-sm">
      {!draft && busy && <p className="text-ink-600">Skriver utkast …</p>}
      {draft && (
        <>
          <Input aria-label="Emne" value={subject} onChange={change(setSubject)} />
          <textarea
            aria-label="Takk, utkast"
            rows={10}
            value={body}
            onChange={change(setBody)}
            className="w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none"
          />
          <p className="text-xs text-ink-600">
            {draft.ai ? 'Utkast fra AI. Les det og rett det.' : draft.ai_message ? `AI svarte ikke (${draft.ai_message}), så dette er en enkel mal.` : 'En enkel mal (AI er av).'}{' '}
            {name ? 'Send' : 'Skriv inn navnet ditt, og send'} fra en postkasse som er koblet til (post@ eller din egen), så den
            kommer med i historikken.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {draft.email ? (
              <a
                href={`mailto:${draft.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
                onClick={() => setTaken(true)}
                className="rounded-full bg-green-700 px-4 py-2 text-sm font-medium text-cream-50"
              >
                Åpne i e-postprogrammet
              </a>
            ) : (
              <span className="text-xs text-ink-600">Ingen e-postadresse på giveren: kopier teksten.</span>
            )}
            <Button
              variant="secondary"
              onClick={async () => {
                await navigator.clipboard?.writeText(`${subject}\n\n${body}`)
                setCopied(true)
                setTaken(true)
              }}
            >
              {copied ? 'Kopiert' : 'Kopier'}
            </Button>
          </div>
          {(draft.ai || draft.ai_message) && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-[10rem] flex-1">
                <Input
                  aria-label="Noe mer som skal med"
                  placeholder="Noe mer som skal med?"
                  maxLength={300}
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                />
              </div>
              <Button variant="secondary" disabled={busy} onClick={() => write(instruction)}>
                {busy ? 'Skriver …' : 'Lag nytt utkast'}
              </Button>
            </div>
          )}
        </>
      )}
      <ErrorText>{error}</ErrorText>
      <button type="button" className="self-start text-xs text-ink-600 underline" onClick={onClose}>
        Lukk utkastet
      </button>
    </div>
  )
}
