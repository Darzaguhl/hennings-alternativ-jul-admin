import { useState } from 'react'
import { api } from '../../api/client'
import type { Artist } from '../../types'
import { Badge, Button, ErrorText, Label } from '../ui'
import { day, message } from './shared'

const IDENTITY = {
  sikker: { label: 'Treffene gjelder denne artisten', tone: 'success' },
  usikker: { label: 'Usikkert om dette er samme artist', tone: 'warning' },
  ingen_treff: { label: 'Fant ingenting', tone: 'neutral' },
} as const
const web = (url: string) => /^https?:\/\//i.test(url)

function Link({ url, text }: { url: string; text: string }) {
  if (!web(url)) return <span>{text}</span>
  return (
    <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="text-green-800 underline">
      {text}
    </a>
  )
}

// What the AI finds about an act on the web, on request. It cannot hear the music: this is what is written about them,
// with where it was read, for a person to check.
export default function Lookup({ artist, onChanged }: { artist: Artist; onChanged: () => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const found = artist.lookup
  const searching = found?.status === 'pending'
  const r = found?.status === 'done' ? found.result : null
  const start = async () => {
    setBusy(true)
    setError('')
    try {
      await api.lookupArtist(artist.id)
      onChanged()
    } catch (err) {
      setError(message(err, 'Kunne ikke starte søket.'))
    } finally {
      setBusy(false)
    }
  }
  const facts: [string, string | undefined][] = [
    ['Aktivitet', r?.activity],
    ['For vårt publikum', r?.audience_fit],
    ['Merk', r?.concerns],
  ]
  const toldAboutIt = artist.applications.some((a) => a.source === 'form')

  return (
    <div>
      <Label>Oppslag på nett</Label>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" disabled={busy || searching} onClick={start}>
          {searching ? 'Søker …' : found ? 'Søk på nytt' : 'Slå opp på nett'}
        </Button>
        {searching && <span className="text-xs text-ink-600">Det tar gjerne et minutt eller to. Du kan gjøre noe annet imens.</span>}
      </div>
      {!toldAboutIt && !found && (
        <p className="mt-1 text-xs text-ink-600">Disse har ikke brukt skjemaet, så de har ikke fått vite at vi kan søke dem opp.</p>
      )}
      <ErrorText>{error || (found?.status === 'failed' ? found.error : '')}</ErrorText>

      {r && found && (
        <div className="mt-2 flex flex-col gap-2 rounded-lg border border-gold-300 bg-gold-300/10 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {r.identity && <Badge tone={IDENTITY[r.identity].tone}>{IDENTITY[r.identity].label}</Badge>}
            <span className="text-xs text-ink-400">{day(found.created_at)}</span>
          </div>
          {r.summary && <p className="whitespace-pre-wrap">{r.summary}</p>}
          {!!r.platforms?.length && (
            <ul>
              {r.platforms.map((p) => (
                <li key={p.url}>
                  <Link url={p.url} text={p.site} />
                  {p.note && <span className="text-ink-600"> · {p.note}</span>}
                </li>
              ))}
            </ul>
          )}
          {!!r.experience?.length && (
            <ul className="list-disc pl-5">
              {r.experience.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          )}
          {facts
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <p key={label}>
                <span className="text-ink-600">{label}: </span>
                {value}
              </p>
            ))}
          {!!r.sources?.length && (
            <div className="text-xs">
              <p className="text-ink-600">Kilder</p>
              {r.sources.map((s) => (
                <p key={s.url} className="truncate">
                  <Link url={s.url} text={s.title} />
                </p>
              ))}
            </div>
          )}
          <p className="text-xs text-ink-600">Fra AI, ut fra det som står på nettet. Den har ikke hørt musikken. Sjekk kildene før dere bestemmer noe.</p>
        </div>
      )}
    </div>
  )
}
