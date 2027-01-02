import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { api, ApiError } from '../api/client'
import { useEvents } from '../context/EventContext'
import { isOwner } from '../utils/roles'
import { Button, Card, ErrorText, PageHeader } from '../components/ui'

const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message || fallback : fallback)

// The 3D map of the house. The page itself comes from the server and runs in a sandboxed frame, where it cannot reach
// the dashboard or the login: it only says what was placed, moved or removed, and that is saved here.
export default function Kart() {
  const { selectedEvent } = useEvents()
  const eventId = selectedEvent?.id
  const frame = useRef<HTMLIFrameElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const [html, setHtml] = useState('')
  const [canEdit, setCanEdit] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)

  const load = useCallback(async () => {
    if (!eventId) return
    try {
      const map = await api.eventMap(eventId)
      setHtml(map.html)
      setCanEdit(map.can_edit)
      setNotice('')
    } catch (err) {
      setHtml('')
      // Not uploaded yet is an ordinary state, not a fault.
      if (err instanceof ApiError && err.status === 404) setNotice(err.message)
      else setError(message(err, 'Kunne ikke hente kartet.'))
    }
  }, [eventId])

  useEffect(() => {
    setError('')
    setHtml('') // never leave another arrangement's map open to changes while this one loads
    load()
  }, [load])

  useEffect(() => {
    if (!eventId || !canEdit) return
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || typeof event.data !== 'string') return
      let said: { type?: string; coll?: 'places' | 'rooms'; id?: string; item?: { id: string } }
      try {
        said = JSON.parse(event.data)
      } catch {
        return
      }
      const { type, coll, item, id } = said
      if (!coll) return
      let change: (() => Promise<unknown>) | null = null
      if (type === 'lagre' && item?.id) change = () => api.saveMapItem(eventId, coll, item.id, item)
      else if (type === 'slett' && id) change = () => api.removeMapItem(eventId, coll, id)
      if (!change) return
      // One at a time and in order, so a drag never lands after the delete that followed it.
      queue.current = queue.current.then(change).then(
        () => setError(''),
        async (err) => {
          await load() // show what is really saved
          setError(message(err, 'Endringen ble ikke lagret. Prøv igjen.'))
        }
      )
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [eventId, canEdit, load])

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length) return
    setUploading(true)
    setError('')
    try {
      await api.uploadVenueMap(files)
      await load()
    } catch (err) {
      setError(message(err, 'Kunne ikke laste opp kartet.'))
    } finally {
      setUploading(false)
    }
  }

  return (
    <div>
      <PageHeader title="Kart over huset" subtitle="Hvor oppgavene, lagrene og områdene er" />
      <p className="mb-3 max-w-2xl text-sm text-ink-600">
        {canEdit
          ? 'Trykk «Rediger» for å sette ut oppgaver, lager og områder. Det lagres for dette arrangementet. Frivillige med godkjent vakt ser kartet, men ikke lagrene.'
          : 'Dra for å snu, knip eller rull for å zoome.'}
      </p>
      {error && <ErrorText>{error}</ErrorText>}
      {notice && <p className="mb-3 text-sm text-ink-600">{notice}</p>}
      {html && (
        <iframe
          ref={frame}
          title="Kart over huset"
          srcDoc={html}
          sandbox="allow-scripts"
          className="mb-4 h-[70vh] min-h-[420px] w-full rounded-xl border border-cream-200"
        />
      )}
      {isOwner(selectedEvent?.viewer_role) && (
        <Card className="max-w-lg">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">Last opp kartet</h2>
          <p className="mb-3 text-sm text-ink-600">
            Velg index.html og alle .js-filene til kartet samtidig. Det erstatter kartet som ligger der, men ikke det dere
            har satt ut på det.
          </p>
          <input ref={picker} type="file" multiple accept=".html,.js" onChange={upload} className="hidden" />
          <Button type="button" disabled={uploading} onClick={() => picker.current?.click()}>
            {uploading ? 'Laster opp …' : 'Velg filene'}
          </Button>
        </Card>
      )}
    </div>
  )
}
