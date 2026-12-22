import { useState } from 'react'
import { api } from '../../api/client'
import type { Artist, ArtistContact } from '../../types'
import { Button, ErrorText, Input, Label } from '../ui'
import { message } from './shared'

const EMPTY = { name: '', role: '', email: '', phone: '' }
type Fields = typeof EMPTY

function Row({ start, onSave, onRemove, saveLabel }: { start: Fields; onSave: (f: Fields) => Promise<void>; onRemove?: () => void; saveLabel: string }) {
  const [form, setForm] = useState(start)
  const dirty = (Object.keys(EMPTY) as (keyof Fields)[]).some((k) => form[k] !== start[k])
  const set = (key: keyof Fields) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value })
  return (
    <form
      className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_1.4fr_1fr_auto]"
      onSubmit={(e) => {
        e.preventDefault()
        onSave(form).then(() => !onRemove && setForm(EMPTY), () => {})
      }}
    >
      <Input aria-label="Navn på kontakt" placeholder="Navn" value={form.name} onChange={set('name')} />
      <Input aria-label="Rolle" placeholder="Rolle" value={form.role} onChange={set('role')} />
      <Input aria-label="E-post til kontakt" type="email" placeholder="E-post" value={form.email} onChange={set('email')} />
      <Input aria-label="Telefon til kontakt" placeholder="Telefon" value={form.phone} onChange={set('phone')} />
      <div className="flex gap-2">
        <Button type="submit" variant="secondary" disabled={!dirty}>
          {saveLabel}
        </Button>
        {onRemove && (
          <Button type="button" variant="danger" onClick={onRemove}>
            Fjern
          </Button>
        )}
      </div>
    </form>
  )
}

// The people to reach about an act. Mail from any of these addresses is filed on the profile, also mail that came
// before the address was saved.
export default function ArtistContacts({ artist, onChanged }: { artist: Artist; onChanged: () => void }) {
  const [error, setError] = useState('')
  const run = async (action: () => Promise<unknown>) => {
    setError('')
    try {
      await action()
      onChanged()
    } catch (err) {
      setError(message(err, 'Kunne ikke lagre kontakten.'))
      throw err
    }
  }
  const trimmed = (f: Fields) => ({ name: f.name.trim(), role: f.role.trim(), email: f.email.trim(), phone: f.phone.trim() })
  return (
    <div>
      <Label>Kontakter</Label>
      <div className="flex flex-col gap-2">
        {artist.contacts.map((c: ArtistContact) => (
          <Row
            key={`${c.id}-${c.email}-${c.name}-${c.role}-${c.phone}`}
            start={{ name: c.name, role: c.role, email: c.email, phone: c.phone }}
            saveLabel="Lagre"
            onSave={(f) => run(() => api.updateArtistContact(c.id, trimmed(f)))}
            onRemove={() => {
              if (confirm(`Fjerne ${c.name || c.email || c.phone}?`)) run(() => api.deleteArtistContact(c.id)).catch(() => {})
            }}
          />
        ))}
        <Row start={EMPTY} saveLabel="Legg til" onSave={(f) => run(() => api.createArtistContact({ artist: artist.id, ...trimmed(f) }))} />
      </div>
      <p className="mt-1 text-xs text-ink-600">E-post fra disse adressene havner i historikken her, også e-post som kom før du la inn adressen.</p>
      <ErrorText>{error}</ErrorText>
    </div>
  )
}
