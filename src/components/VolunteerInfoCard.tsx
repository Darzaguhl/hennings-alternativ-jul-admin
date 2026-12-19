import { useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import type { Event } from '../types'
import { Button, Card, ErrorText } from './ui'

// Practical information every volunteer should know, shown on «Min plan». Saving a change tells those with a vakt
// still to come, by e-mail and in the app; untick for a typo.
export default function VolunteerInfoCard({ event, onSaved }: { event: Event; onSaved: () => void }) {
  const [text, setText] = useState(event.volunteer_info)
  const [notify, setNotify] = useState(true)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setText(event.volunteer_info)
  }, [event.id, event.volunteer_info])

  const save = async () => {
    setSaving(true)
    setError('')
    setStatus('')
    try {
      await api.updateEvent(event.id, { volunteer_info: text, notify_volunteers: notify })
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
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Informasjon til de frivillige</h2>
      <p className="mb-3 text-sm text-ink-600">Praktiske ting alle bør vite, ett punkt per linje. Vises på «Min plan».</p>
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setStatus('')
        }}
        rows={6}
        maxLength={4000}
        placeholder="Mat spises sammen med gjestene, ikke på pauserommet."
        className="w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none"
      />
      <label className="mt-2 flex items-center gap-2 text-sm text-ink-900">
        <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
        Si fra til de frivillige (e-post og app)
      </label>
      <ErrorText>{error}</ErrorText>
      {status && <p className="text-sm text-green-800">{status}</p>}
      <Button onClick={save} disabled={saving || text === event.volunteer_info} className="mt-3">
        {saving ? 'Lagrer …' : 'Lagre'}
      </Button>
    </Card>
  )
}
