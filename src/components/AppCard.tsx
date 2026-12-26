import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import QRCode from 'qrcode'
import { api, ApiError } from '../api/client'
import type { Event } from '../types'
import { Button, Card, ErrorText, Input, Label } from './ui'

// Where volunteers get the app, and whether they see achievements. While both links are blank, nothing asks them to
// get it: not «Min side», not the placement e-mail, and there is no poster to print.
export default function AppCard({ event, onSaved }: { event: Event; onSaved: () => void }) {
  const [ios, setIos] = useState(event.app_ios_url)
  const [android, setAndroid] = useState(event.app_android_url)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setIos(event.app_ios_url)
    setAndroid(event.app_android_url)
  }, [event.id, event.app_ios_url, event.app_android_url])

  const change = async (data: Partial<Event>, done = '') => {
    setSaving(true)
    setError('')
    setStatus('')
    try {
      await api.updateEvent(event.id, data)
      setStatus(done)
      onSaved()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke lagre.')
    } finally {
      setSaving(false)
    }
  }

  const links = [
    { name: 'iPhone', url: event.app_ios_url },
    { name: 'Android', url: event.app_android_url },
  ].filter((link) => link.url)

  return (
    <Card className="mb-8 max-w-lg">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Appen</h2>
      <p className="mb-3 text-sm text-ink-600">
        Legg inn lenkene når appen ligger ute. Da ber «Min side» og plasseringsmailen de frivillige om å laste den ned, og
        du kan skrive ut en plakat til døra. Uten lenker vises ingenting av dette.
      </p>
      <div className="flex flex-col gap-3">
        <div>
          <Label>Lenke for iPhone</Label>
          <Input type="url" placeholder="https://" value={ios} onChange={(e) => setIos(e.target.value)} />
        </div>
        <div>
          <Label>Lenke for Android</Label>
          <Input type="url" placeholder="https://" value={android} onChange={(e) => setAndroid(e.target.value)} />
        </div>
        <ErrorText>{error}</ErrorText>
        {status && <p className="text-sm text-green-800">{status}</p>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={saving} onClick={() => change({ app_ios_url: ios.trim(), app_android_url: android.trim() }, 'Lagret.')}>
            Lagre lenkene
          </Button>
          {links.length > 0 && (
            <Button variant="secondary" onClick={() => window.print()}>
              Skriv ut plakat
            </Button>
          )}
        </div>
      </div>

      <div className="mt-4 border-t border-cream-200 pt-3">
        <h3 className="mb-1 text-sm font-semibold text-ink-900">Prestasjoner</h3>
        <p className="mb-3 text-sm text-ink-600">
          {event.show_achievements
            ? 'Vises: under «Julene dine» ser hver frivillig sine egne prestasjoner. Ingen kan se andres, og det finnes ingen rangering.'
            : 'Skjult: «Julene dine» viser bare vaktene.'}
        </p>
        <Button variant="secondary" disabled={saving} onClick={() => change({ show_achievements: !event.show_achievements })}>
          {event.show_achievements ? 'Skjul prestasjonene' : 'Vis prestasjonene'}
        </Button>
      </div>

      {links.length > 0 && <Poster links={links} />}
    </Card>
  )
}

// Printed only: one A4 page for the entrance, with a code to scan for each phone.
function Poster({ links }: { links: { name: string; url: string }[] }) {
  const [codes, setCodes] = useState<Record<string, string>>({})
  const wanted = links.map((link) => link.url).join(' ')

  useEffect(() => {
    let current = true
    Promise.all(wanted.split(' ').map(async (url) => [url, await QRCode.toDataURL(url, { width: 600, margin: 1 })]))
      .then((pairs) => current && setCodes(Object.fromEntries(pairs)))
      .catch(() => current && setCodes({}))
    return () => {
      current = false
    }
  }, [wanted])

  return createPortal(
    <div className="print-sheet hidden text-center font-sans text-ink-900">
      <h1 className="mt-10 font-display text-5xl font-semibold">Sjekk inn med appen</h1>
      <p className="mt-6 text-xl">Last ned, logg inn og skann koden ved inngangen.</p>
      <div className="mt-14 flex justify-center gap-16">
        {links.map((link) => (
          <div key={link.name}>
            {codes[link.url] && <img src={codes[link.url]} alt={`QR-kode til appen for ${link.name}`} className="mx-auto h-64 w-64" />}
            <p className="mt-3 text-2xl font-semibold">{link.name}</p>
          </div>
        ))}
      </div>
      <p className="mt-14 text-lg">Har du ikke telefon, eller får du det ikke til? Si fra, så sjekker vi deg inn.</p>
    </div>,
    document.body,
  )
}
