import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { Donor, DonorHistoryEvent } from '../../types'
import { Badge, Button, Card, ErrorText, Input } from '../ui'
import { message } from '../artists/shared'

type Mail = Extract<DonorHistoryEvent, { type: 'message' }>
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })

// The mail to and from one hotel, next to its bookings. It is filed by the hotel's addresses, so it is about the
// hotel, not about one particular booking.
export default function HotelMail({ hotel, onContactAdded }: { hotel: Donor; onContactAdded: () => void }) {
  const [mail, setMail] = useState<Mail[] | null>(null)
  const [email, setEmail] = useState('')
  const [all, setAll] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(
    () =>
      api
        .donorHistory(hotel.id)
        .then((h) => setMail(h.events.filter((e): e is Mail => e.type === 'message')))
        .catch((err) => setError(message(err, 'Kunne ikke laste e-posten.'))),
    [hotel.id],
  )
  useEffect(() => {
    load()
  }, [load])

  const addresses = hotel.contacts.map((c) => c.email).filter(Boolean)
  const add = async () => {
    setError('')
    try {
      await api.createDonorContact({ donor: hotel.id, email: email.trim() })
      setEmail('')
      onContactAdded()
      await load()
    } catch (err) {
      setError(message(err, 'Kunne ikke legge til adressen.'))
    }
  }
  const shown = all ? (mail ?? []) : (mail ?? []).slice(0, 5)

  return (
    <Card className="mb-4">
      <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-ink-600">E-post med {hotel.name}</h2>
      <p className="mb-2 text-xs text-ink-600">
        {addresses.length ? addresses.join(' · ') : 'Ingen e-postadresse lagt inn ennå, så e-post fra hotellet havner ikke her.'}
      </p>
      <form
        className="mb-3 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (email.trim()) add()
        }}
      >
        <div className="w-64">
          <Input type="email" aria-label="E-postadresse til hotellet" placeholder="Legg til e-postadresse" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <Button type="submit" variant="secondary" disabled={!email.trim()}>
          Legg til adresse
        </Button>
      </form>
      <ErrorText>{error}</ErrorText>
      {mail && mail.length === 0 && <p className="text-sm text-ink-600">Ingen e-post ennå.</p>}
      <ol className="flex flex-col gap-2">
        {shown.map((m) => (
          <li key={m.id} className="border-l-2 border-cream-200 pl-3 text-sm">
            <p>
              <Badge tone={m.direction === 'out' ? 'success' : 'neutral'}>{m.direction === 'out' ? 'Sendt' : 'Mottatt'}</Badge>{' '}
              <span className="font-medium">{m.title}</span> <span className="text-xs text-ink-400">{day(m.date)}</span>
            </p>
            <p className="line-clamp-3 whitespace-pre-wrap text-ink-600">{m.body}</p>
          </li>
        ))}
      </ol>
      {mail && mail.length > shown.length && (
        <button className="mt-2 text-sm text-green-800 underline" onClick={() => setAll(true)}>
          Vis alle ({mail.length})
        </button>
      )}
    </Card>
  )
}
