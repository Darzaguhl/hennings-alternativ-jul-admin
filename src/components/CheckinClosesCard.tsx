import { useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import type { Event } from '../types'
import { Button, Card, ErrorText, Input } from './ui'

// When a vakt closes for check-in. After that the volunteers can't check themselves in, and those who never
// came are «ikke møtt» in their history from then on, not only when the day is over.
export default function CheckinClosesCard({ event, onSaved }: { event: Event; onSaved: () => void }) {
  const [minutes, setMinutes] = useState(event.checkin_closes_after?.toString() ?? '')
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setMinutes(event.checkin_closes_after?.toString() ?? '')
  }, [event.id, event.checkin_closes_after])

  const value = minutes.trim() === '' ? null : Number(minutes)
  const invalid = value !== null && (!Number.isInteger(value) || value < 0 || value > 720)
  const changed = value !== event.checkin_closes_after

  const save = async () => {
    if (invalid) return setError('Skriv et helt antall minutter, fra 0 til 720, eller la feltet stå tomt.')
    setSaving(true)
    setError('')
    setStatus('')
    try {
      await api.updateEvent(event.id, { checkin_closes_after: value })
      setStatus('Lagret.')
      onSaved()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke lagre.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="mb-8 max-w-lg">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Innsjekk stenger</h2>
      <p className="mb-3 text-sm text-ink-600">
        Antall minutter etter at en vakt har startet. Etter det kan ikke de frivillige sjekke seg inn selv, og de som ikke
        kom får «ikke møtt» i historikken sin med en gang. En koordinator kan fortsatt sjekke noen inn for hånd, og da
        blir det «møtt». La feltet stå tomt for å holde innsjekken åpen til vakten er over.
      </p>
      <div className="flex items-end gap-3">
        <div className="w-32">
          <Input
            type="number"
            min={0}
            max={720}
            inputMode="numeric"
            aria-label="Minutter etter vaktstart"
            placeholder="Åpen"
            value={minutes}
            onChange={(e) => {
              setMinutes(e.target.value)
              setStatus('')
            }}
          />
        </div>
        <span className="pb-2 text-sm text-ink-600">minutter etter start</span>
        <Button onClick={save} disabled={saving || !changed}>
          {saving ? 'Lagrer …' : 'Lagre'}
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
      {status && <p className="mt-2 text-sm text-green-800">{status}</p>}
    </Card>
  )
}
