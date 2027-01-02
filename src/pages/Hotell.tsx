import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'
import { useEvents } from '../context/EventContext'
import type { Artist, Donor, HotelBooking, HotelGuestType, HotelRequest, HotelStatus, User } from '../types'
import { Button, Card, ErrorText, Input, Label, PageHeader, Select } from '../components/ui'
import { canRunEvent } from '../utils/roles'
import { latest, message } from '../components/artists/shared'
import { displayName } from '../utils/names'
import HotelMail from '../components/hotel/HotelMail'

const GUEST: Record<HotelGuestType, string> = { volunteer: 'Frivillig', leader: 'Leder', artist: 'Artist', other: 'Annet' }
const STATUS: Record<HotelStatus, string> = { forespurt: 'Forespurt', bekreftet: 'Bekreftet', avbestilt: 'Avbestilt' }
const CELL: Record<HotelStatus, string> = { forespurt: 'bg-gold-500/40', bekreftet: 'bg-green-700/70', avbestilt: 'bg-cream-200' }
const PAYMENT = { ukjent: 'Ikke avklart', sponset: 'Sponset', betalt: 'Vi betaler' } as const
const EMPTY = {
  guest: '', guest_name: '', guest_type: 'volunteer' as HotelGuestType, artist: '', hotel: '', rooms: '1', check_in: '', check_out: '',
  status: 'forespurt' as HotelStatus, cancel_by: '', payment: 'ukjent' as HotelBooking['payment'], price: '', sponsor: '', notes: '',
}
const iso = (d: Date) => d.toLocaleDateString('sv-SE')
const short = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'numeric' })
// Every night from the first check-in to the last check-out.
const nightsBetween = (from: string, to: string) => {
  const found: string[] = []
  for (const d = new Date(`${from}T12:00:00`); iso(d) < to && found.length < 90; d.setDate(d.getDate() + 1)) found.push(iso(d))
  return found
}
// Still possible to cancel for free, but not for long.
const cancelSoon = (b: HotelBooking) => {
  if (!b.cancel_by || b.status === 'avbestilt') return false
  const soon = new Date()
  soon.setDate(soon.getDate() + 3)
  return b.cancel_by >= iso(new Date()) && b.cancel_by <= iso(soon)
}

// Hotel rooms for volunteers, leaders and artists: who stays which nights.
export default function Hotell() {
  const { selectedEvent } = useEvents()
  const runsIt = canRunEvent(selectedEvent?.viewer_role)
  const [bookings, setBookings] = useState<HotelBooking[]>([])
  const [artists, setArtists] = useState<Artist[]>([])
  const [donors, setDonors] = useState<Donor[]>([])
  const [shown, setShown] = useState('')
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState<number | null>(null)
  // The form is folded away until somebody wants to add or change a booking.
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const [newHotel, setNewHotel] = useState('')
  const [people, setPeople] = useState<User[]>([])
  const [requests, setRequests] = useState<HotelRequest[]>([])

  const load = useCallback(
    () =>
      Promise.all([api.hotelBookings().then(setBookings), api.hotelRequests().then(setRequests)])
        .then(() => {})
        .catch((err) => setError(message(err, 'Kunne ikke laste bookingene.'))),
    [],
  )
  useEffect(() => {
    if (!runsIt) return
    load()
    api.artists().then(setArtists).catch(() => setArtists([]))
    api.donors().then(setDonors).catch(() => setDonors([]))
    api.users().then(setPeople).catch(() => setPeople([]))
  }, [runsIt, load])

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!runsIt) return <p className="text-ink-600">Kun eier, admin og koordinator har tilgang til hotellbookingene.</p>

  const years = [...new Set(bookings.map((b) => b.check_in.slice(0, 4)))].sort().reverse()
  const shownYear = years.includes(shown) ? shown : (years[0] ?? '')
  const rows = bookings.filter((b) => b.check_in.startsWith(shownYear))
  const nights = rows.length
    ? nightsBetween(rows.map((b) => b.check_in).sort()[0], rows.map((b) => b.check_out).sort().reverse()[0])
    : []
  const stays = (b: HotelBooking, night: string) => b.check_in <= night && night < b.check_out
  const total = (night: string) => rows.filter((b) => b.status !== 'avbestilt' && stays(b, night)).reduce((sum, b) => sum + b.rooms, 0)
  const soon = rows.filter(cancelSoon)
  // Acts that asked for a room for a Christmas they are still in the running for, and have no booking.
  const year = new Date().getFullYear()
  const without = artists.filter((a) => {
    const application = latest(a)
    return (
      application?.needs_hotel &&
      application.year >= year &&
      ['tilbudt', 'bekreftet'].includes(application.status) &&
      !bookings.some((b) => b.artist === a.id && b.status !== 'avbestilt')
    )
  })

  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value })
  const reset = () => {
    setEditing(null)
    setForm({ ...EMPTY, hotel: form.hotel, check_in: form.check_in, check_out: form.check_out })
  }
  const close = () => {
    setAdding(false)
    reset()
  }
  // `done` closes the form, for what was sent from it. Other actions leave what is being typed alone.
  const run = async (action: () => Promise<unknown>, done = false) => {
    setError('')
    try {
      await action()
      await load()
      if (done) close()
    } catch (err) {
      setError(message(err, 'Det gikk ikke.'))
    }
  }
  const submit = () => {
    const data = {
      ...form,
      guest: form.guest_type !== 'artist' && form.guest ? Number(form.guest) : null,
      artist: form.guest_type === 'artist' && form.artist ? Number(form.artist) : null,
      hotel: form.hotel ? Number(form.hotel) : null,
      rooms: Number(form.rooms) || 1,
      cancel_by: form.cancel_by || null,
      price: form.price.trim().replace(',', '.') || null,
      sponsor: form.payment === 'sponset' && form.sponsor ? Number(form.sponsor) : null,
    }
    run(async () => {
      const saved = editing ? await api.updateHotelBooking(editing, data) : await api.createHotelBooking(data)
      setShown(saved.check_in.slice(0, 4))
    }, true)
  }
  const edit = (b: HotelBooking) => {
    setAdding(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    setEditing(b.id)
    setForm({
      guest: b.guest ? String(b.guest) : '', guest_name: b.guest_name, guest_type: b.guest_type, artist: b.artist ? String(b.artist) : '', hotel: b.hotel ? String(b.hotel) : '', rooms: String(b.rooms),
      check_in: b.check_in, check_out: b.check_out, status: b.status, cancel_by: b.cancel_by ?? '', payment: b.payment,
      price: b.price ?? '', sponsor: b.sponsor ? String(b.sponsor) : '', notes: b.notes,
    })
  }
  const hotels = donors.filter((d) => d.kind === 'hotel')
  const chosenHotel = hotels.find((d) => String(d.id) === form.hotel)
  const addHotel = async () => {
    setError('')
    try {
      const made = await api.createDonor({ name: newHotel.trim(), kind: 'hotel' })
      setNewHotel('')
      setDonors(await api.donors())
      setForm((f) => ({ ...f, hotel: String(made.id) }))
    } catch (err) {
      setError(message(err, 'Kunne ikke legge til hotellet.'))
    }
  }
  const select = (key: keyof typeof EMPTY, label: string, options: [string, string][]) => (
    <div>
      <Label>{label}</Label>
      <Select aria-label={label} value={form[key]} onChange={set(key)}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </Select>
    </div>
  )
  const input = (key: keyof typeof EMPTY, label: string, extra: Record<string, unknown> = {}) => (
    <div>
      <Label>{label}</Label>
      <Input aria-label={label} value={form[key]} onChange={set(key)} {...extra} />
    </div>
  )

  return (
    <div>
      <PageHeader
        title="Hotell"
        subtitle="Rom til frivillige, ledere og artister. Trykk på et navn for å endre bookingen."
        action={adding ? undefined : <Button onClick={() => setAdding(true)}>+ Ny booking</Button>}
      />
      <ErrorText>{error}</ErrorText>
      {adding && (
        <Card className="mb-4">
          <form
            className="grid grid-cols-2 gap-3 md:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
          >
            {select('guest_type', 'Hvem', Object.entries(GUEST) as [string, string][])}
            {form.guest_type !== 'artist' &&
              select('guest', 'Registrert person', [
                ['', 'Ikke registrert, skriv navn'],
                ...[...people]
                  .sort((a, b) => displayName(a).localeCompare(displayName(b), 'nb'))
                  .map((u) => [String(u.id), displayName(u)] as [string, string]),
              ])}
            {(form.guest_type === 'artist' || !form.guest) && input('guest_name', 'Navn', { required: true, maxLength: 150 })}
            {form.guest_type === 'artist' && select('artist', 'Artist', [['', 'Velg …'], ...artists.map((a) => [String(a.id), a.name] as [string, string])])}
            {select('hotel', 'Hotell', [['', 'Velg hotell …'], ...hotels.map((d) => [String(d.id), d.name] as [string, string])])}
            {input('check_in', 'Innsjekk', { type: 'date', required: true })}
            {input('check_out', 'Utsjekk', { type: 'date', required: true })}
            {input('rooms', 'Antall rom', { type: 'number', min: 1, required: true })}
            {select('status', 'Status', Object.entries(STATUS) as [string, string][])}
            {input('cancel_by', 'Siste frist for avbestilling', { type: 'date' })}
            {select('payment', 'Betaling', Object.entries(PAYMENT) as [string, string][])}
            {form.payment === 'sponset' && select('sponsor', 'Sponsor', [['', 'Velg giver …'], ...donors.map((d) => [String(d.id), d.name] as [string, string])])}
            {input('price', 'Pris (kr)', { inputMode: 'decimal' })}
            <div className="col-span-2">{input('notes', 'Merknad', { maxLength: 500 })}</div>
            <div className="col-span-2 flex items-end gap-2">
              <Button type="submit">{editing ? 'Lagre' : 'Legg til booking'}</Button>
              <Button type="button" variant="secondary" onClick={close}>
                Avbryt
              </Button>
              {editing && (
                <>
                  <Button type="button" variant="danger" onClick={() => confirm('Slette denne bookingen?') && run(() => api.deleteHotelBooking(editing), true)}>
                    Slett
                  </Button>
                </>
              )}
            </div>
          </form>
          <form
            className="mt-4 flex flex-wrap gap-2 border-t border-cream-200 pt-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (newHotel.trim()) addHotel()
            }}
          >
            <div className="w-64">
              <Input aria-label="Navn på nytt hotell" placeholder="Nytt hotell …" maxLength={150} value={newHotel} onChange={(e) => setNewHotel(e.target.value)} />
            </div>
            <Button type="submit" variant="secondary" disabled={!newHotel.trim()}>
              Legg til hotell
            </Button>
          </form>
        </Card>
      )}

      {adding && chosenHotel && <HotelMail key={chosenHotel.id} hotel={chosenHotel} onContactAdded={() => api.donors().then(setDonors).catch(() => {})} />}

      {requests.some((r) => r.status === 'waiting') && (
        <Card className="mb-4">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Har bedt om rom</h2>
          <ul className="flex flex-col gap-2">
            {requests
              .filter((r) => r.status === 'waiting')
              .map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>
                    <strong>{r.name}</strong> · {short(r.check_in)} – {short(r.check_out)}
                    {r.note && <span className="block text-xs text-ink-600">{r.note}</span>}
                  </span>
                  <span className="flex gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setAdding(true)
                        setEditing(null)
                        setForm({ ...EMPTY, guest: String(r.user), check_in: r.check_in, check_out: r.check_out, hotel: form.hotel })
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }}
                    >
                      Lag booking
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => confirm(`Si til ${r.name} at vi ikke kan tilby rom?`) && run(() => api.declineHotelRequest(r.id))}
                    >
                      Kan ikke tilby
                    </Button>
                  </span>
                </li>
              ))}
          </ul>
        </Card>
      )}

      {without.length > 0 && (
        <div className="mb-3 rounded-lg bg-gold-500/10 px-4 py-2 text-sm text-ink-900" role="status">
          Har bedt om hotell, men har ikke fått rom: {without.map((a) => a.name).join(', ')}
        </div>
      )}

      {soon.length > 0 && (
        <div className="mb-3 rounded-lg bg-gold-500/10 px-4 py-2 text-sm text-ink-900" role="status">
          {soon.map((b) => (
            <p key={b.id}>
              Fristen for å avbestille {b.guest_name}
              {b.hotel_name && ` (${b.hotel_name})`} går ut {short(b.cancel_by!)}
            </p>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <p className="text-sm text-ink-600">Ingen bookinger ennå.</p>
      ) : (
        <>
          {years.length > 1 && (
            <div className="mb-3 w-32">
              <Select aria-label="År" value={shownYear} onChange={(e) => setShown(e.target.value)}>
                {years.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </Select>
            </div>
          )}
          <Card className="overflow-x-auto !p-0">
            <table className="w-full text-sm text-ink-900">
              <thead>
                <tr className="border-b border-cream-200 text-xs text-ink-600">
                  <th className="px-3 py-2 text-left font-semibold">Hvem</th>
                  {nights.map((n) => (
                    <th key={n} className="whitespace-nowrap px-1 py-2 font-semibold">
                      {short(n)}
                    </th>
                  ))}
                  <th className="px-3 py-2 text-left font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.id} className={`border-b border-cream-200 ${editing === b.id ? 'bg-gold-500/10' : ''}`}>
                    <td className="px-3 py-2">
                      <button className="text-left font-medium underline-offset-2 hover:underline" onClick={() => edit(b)}>
                        {b.guest_name}
                      </button>
                      <span className="block text-xs text-ink-600">
                        {[GUEST[b.guest_type], b.guest ? 'ser det selv' : '', b.artist_name, b.hotel_name, b.rooms > 1 ? `${b.rooms} rom` : ''].filter(Boolean).join(' · ')}
                      </span>
                    </td>
                    {nights.map((n) => (
                      <td key={n} className="px-1 py-2">
                        {stays(b, n) && <span className={`block h-5 min-w-8 rounded ${CELL[b.status]}`} aria-label={`${b.guest_name} bor ${short(n)}`} />}
                      </td>
                    ))}
                    <td className="px-3 py-2 text-xs text-ink-600">
                      {STATUS[b.status]}
                      {b.artist_email && b.status === 'bekreftet' && (
                        <span className="block">
                          {b.told_at ? `E-post sendt ${short(b.told_at.slice(0, 10))}` : 'E-post ikke sendt'}{' '}
                          <button className="text-green-800 underline" title={b.artist_email} onClick={() => run(() => api.sendHotelMail(b.id))}>
                            {b.told_at ? 'Send igjen' : 'Send nå'}
                          </button>
                        </span>
                      )}
                      <span className="block">
                        {PAYMENT[b.payment]}
                        {b.sponsor_name && `: ${b.sponsor_name}`}
                      </span>
                    </td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td className="px-3 py-2">Rom per natt</td>
                  {nights.map((n) => (
                    <td key={n} className="px-1 py-2 text-center">
                      {total(n)}
                    </td>
                  ))}
                  <td />
                </tr>
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  )
}
