import { useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import type { Event } from '../types'
import { Button, Card, ErrorText, Input, Label } from './ui'

// When check-in opens and closes, for the whole event. A single vakt can have its own (under Vakter). After it
// closes the volunteers can't check themselves in, and those who never came are «ikke møtt» in their history
// from then on, not only when the day is over.
export default function CheckinTimesCard({ event, onSaved }: { event: Event; onSaved: () => void }) {
  const [opens, setOpens] = useState(event.checkin_opens_before.toString())
  const [closes, setCloses] = useState(event.checkin_closes_after?.toString() ?? '')
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setOpens(event.checkin_opens_before.toString())
    setCloses(event.checkin_closes_after?.toString() ?? '')
  }, [event.id, event.checkin_opens_before, event.checkin_closes_after])

  const opensValue = opens.trim() === '' ? NaN : Number(opens)
  const closesValue = closes.trim() === '' ? null : Number(closes)
  const opensBad = !Number.isInteger(opensValue) || opensValue < 0 || opensValue > 240
  const closesBad = closesValue !== null && (!Number.isInteger(closesValue) || closesValue < 0 || closesValue > 720)
  const changed = opensValue !== event.checkin_opens_before || closesValue !== event.checkin_closes_after

  const save = async () => {
    if (opensBad) return setError('Åpner: skriv et helt antall minutter, fra 0 til 240.')
    if (closesBad) return setError('Stenger: skriv et helt antall minutter, fra 0 til 720, eller la feltet stå tomt.')
    setSaving(true)
    setError('')
    setStatus('')
    try {
      await api.updateEvent(event.id, { checkin_opens_before: opensValue, checkin_closes_after: closesValue })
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
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Innsjekk åpner og stenger</h2>
      <p className="mb-3 text-sm text-ink-600">
        Innsjekken åpner vanligvis 30–45 minutter før vakten starter. Stenger den, kan ikke de frivillige sjekke seg inn
        selv, og de som ikke kom får «ikke møtt» i historikken sin med en gang. En koordinator kan fortsatt sjekke noen inn
        for hånd, og da blir det «møtt». Hver vakt kan ha egne tider under Vakter. Når tidene endres, får de som har fått beskjed om plass e-post og varsel i appen.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Åpner (minutter før start)</Label>
          <Input
            type="number"
            min={0}
            max={240}
            inputMode="numeric"
            value={opens}
            onChange={(e) => {
              setOpens(e.target.value)
              setStatus('')
            }}
          />
        </div>
        <div>
          <Label>Stenger (minutter etter start)</Label>
          <Input
            type="number"
            min={0}
            max={720}
            inputMode="numeric"
            placeholder="Åpen til vakten er over"
            value={closes}
            onChange={(e) => {
              setCloses(e.target.value)
              setStatus('')
            }}
          />
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
      {status && <p className="mt-2 text-sm text-green-800">{status}</p>}
      <Button onClick={save} disabled={saving || !changed} className="mt-3">
        {saving ? 'Lagrer …' : 'Lagre'}
      </Button>
    </Card>
  )
}
