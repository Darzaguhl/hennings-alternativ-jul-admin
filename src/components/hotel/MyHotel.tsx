import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { MyHotelRequest } from '../../types'
import { Button, Card, ErrorText, Input } from '../ui'
import { message } from '../artists/shared'

const ANSWER = { waiting: 'Sendt. Vi gir beskjed når vi har svar.', pending: 'Vi har spurt hotellet. Du får beskjed når det er bekreftet.', booked: 'Du har fått rom.', declined: 'Vi kunne dessverre ikke tilby rom.' }

// A night is named by the morning after: «natt til 25.» is the one you check in on the 24th.
const nightTo = (d: string) => {
  const next = new Date(`${d}T12:00:00`)
  next.setDate(next.getDate() + 1)
  return `Natt til ${next.toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' })}`
}

// «Trenger du hotell?» for a leader, on Min profil. Volunteers have the same in the app and on «Min plan».
export default function MyHotel() {
  const [state, setState] = useState<MyHotelRequest | null>(null)
  const [nights, setNights] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const show = (s: MyHotelRequest) => {
    setState(s)
    setNights(s.request?.nights ?? [])
    setNote(s.request?.note ?? '')
  }
  useEffect(() => {
    api.myHotelRequest().then(show).catch(() => setState(null))
  }, [])

  if (!state?.can_ask) return null
  const run = async (action: () => Promise<MyHotelRequest>) => {
    setBusy(true)
    setError('')
    try {
      show(await action())
    } catch (err) {
      setError(message(err, 'Kunne ikke sende.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="mt-4 max-w-lg">
      <h2 className="mb-1 font-semibold text-ink-900">{state.request ? 'Du har bedt om rom' : 'Trenger du hotell?'}</h2>
      {state.request && <p className="mb-2 text-sm text-ink-600">{ANSWER[state.request.status]}</p>}
      <p className="mb-2 text-sm text-ink-600">Velg nettene du trenger rom.</p>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Netter">
        {state.nights.map((night) => {
          const on = nights.includes(night)
          return (
            <button
              key={night}
              aria-pressed={on}
              onClick={() => setNights(on ? nights.filter((n) => n !== night) : [...nights, night])}
              className={`rounded-full border px-3 py-1.5 text-sm ${on ? 'border-green-800 bg-green-800 text-cream-50' : 'border-cream-200 bg-white text-ink-900'}`}
            >
              {nightTo(night)}
            </button>
          )
        })}
      </div>
      <Input aria-label="Noe vi bør vite" placeholder="Noe vi bør vite? (valgfritt)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      <ErrorText>{error}</ErrorText>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={busy || nights.length === 0} onClick={() => run(() => api.saveMyHotelRequest([...nights].sort(), note))}>
          {state.request ? 'Lagre endring' : 'Be om rom'}
        </Button>
        {state.request && (
          <Button variant="secondary" disabled={busy} onClick={() => run(api.withdrawMyHotelRequest)}>
            Trekk forespørselen
          </Button>
        )}
      </div>
    </Card>
  )
}
