import { useState } from 'react'
import { api } from '../../api/client'
import type { ArtistApplication, ArtistStatus } from '../../types'
import { ErrorText, Input, Label, Select } from '../ui'
import { message, SOURCE, STATUS, webLinks } from './shared'

// One Christmas: what they asked for, where it stands, and everyone's stars.
export default function ApplicationView({ application: a, onChanged }: { application: ArtistApplication; onChanged: () => void }) {
  const mine = a.ratings.find((r) => r.mine)
  const [comment, setComment] = useState(mine?.comment ?? '')
  const [error, setError] = useState('')
  const run = async (action: () => Promise<unknown>) => {
    setError('')
    try {
      await action()
      onChanged()
    } catch (err) {
      setError(message(err, 'Det gikk ikke.'))
    }
  }
  const links = webLinks(a.links)
  const facts: [string, string][] = [
    ['Kom inn', SOURCE[a.source]],
    ['Antall på scenen', a.members ? String(a.members) : ''],
    ['Ønskede dager', a.preferred_days],
    ['Honorar', a.fee],
    ['Teknisk', a.technical_needs],
    ['Hotell', a.needs_hotel ? 'Trenger hotell' : ''],
  ]

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-cream-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">Julen {a.year}</p>
        <div className="w-44">
          <Select aria-label={`Status for ${a.year}`} value={a.status} onChange={(e) => run(() => api.updateArtistApplication(a.id, { status: e.target.value as ArtistStatus }))}>
            {(Object.keys(STATUS) as ArtistStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS[s].label}
              </option>
            ))}
          </Select>
        </div>
      </div>
      {a.description && <p className="whitespace-pre-wrap rounded-lg bg-cream-50 p-3">{a.description}</p>}
      {links.length > 0 && (
        <ul>
          {links.map((l) => (
            <li key={l} className="truncate">
              <a href={l} target="_blank" rel="noopener noreferrer nofollow" className="text-green-800 underline">
                {l}
              </a>
            </li>
          ))}
        </ul>
      )}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {facts
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-ink-600">{label}</dt>
              <dd className="whitespace-pre-wrap">{value}</dd>
            </div>
          ))}
      </dl>
      <div>
        <Label>Din vurdering</Label>
        <div className="flex items-center gap-1" role="group" aria-label="Stjerner">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              aria-label={`${n} stjerner`}
              aria-pressed={mine?.stars === n}
              onClick={() => run(() => api.rateArtist(a.id, mine?.stars === n ? 0 : n, comment))}
              className={`text-2xl leading-none ${mine && n <= mine.stars ? 'text-gold-500' : 'text-ink-400'}`}
            >
              ★
            </button>
          ))}
        </div>
        <Input
          aria-label="Kommentar til vurderingen"
          placeholder="Kommentar (lagres sammen med stjernene)"
          value={comment}
          maxLength={500}
          onChange={(e) => setComment(e.target.value)}
          onBlur={() => mine && comment !== mine.comment && run(() => api.rateArtist(a.id, mine.stars, comment))}
        />
        <ul className="mt-2 text-ink-600">
          {a.ratings
            .filter((r) => !r.mine)
            .map((r, i) => (
              <li key={`${r.name}-${i}`}>
                {'★'.repeat(r.stars)} {r.name}
                {r.comment && `: ${r.comment}`}
              </li>
            ))}
        </ul>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  )
}
