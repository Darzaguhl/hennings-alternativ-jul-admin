import { useState } from 'react'
import type { LiveEntry } from '../types'
import { Badge, Button } from './ui'
import ColourDot from './ColourDot'
import { clock } from '../utils/incidents'

// One hendelse or help request: a single line, cut with «…», that opens when pressed.
export default function IncidentEntry({
  entry,
  label,
  showVakt,
  open,
  busy,
  onToggle,
  onHandle,
  onShowRequest,
}: {
  entry: LiveEntry
  label: string
  // Say which vakt it is from, when the list holds more than one.
  showVakt: boolean
  open: boolean
  busy: boolean
  onToggle: () => void
  onHandle: (entry: LiveEntry, resolution: string) => void
  // For an open help request: go to its card. Left out where there is no card on the page.
  onShowRequest?: () => void
}) {
  const [resolution, setResolution] = useState('')
  const done = entry.closed_at !== null
  const line =
    entry.type === 'help' ? `Ber om ${entry.needed} til${entry.text ? ` · ${entry.text}` : ''}` : entry.text

  return (
    <li className="border-t border-cream-200 py-2 first:border-t-0">
      <button type="button" aria-expanded={open} onClick={onToggle} className="block w-full min-w-0 text-left">
        <span className="flex flex-wrap items-center gap-1.5 text-xs text-ink-600">
          <span className="tabular-nums">{clock(entry.created_at)}</span>
          {entry.color && <ColourDot colour={entry.color} />}
          <span className="font-semibold text-green-900">{entry.name || 'Hele vakten'}</span>
          <span>· {label}</span>
          {entry.urgent && !done && <Badge tone="critical">Haster</Badge>}
          {done && <Badge tone="success">{entry.type === 'help' ? 'Lukket' : 'Løst'}</Badge>}
        </span>
        <span
          className={`mt-0.5 block text-sm ${done ? 'text-ink-600' : 'text-ink-900'} ${open ? 'whitespace-pre-wrap break-words' : 'truncate'}`}
        >
          {line}
        </span>
        <span className="block truncate text-xs text-ink-400">
          {[entry.by && `Meldt av ${entry.by}`, showVakt && entry.vakt].filter(Boolean).join(' · ')}
        </span>
      </button>

      {open && done && (
        <p className="mt-1 text-xs text-ink-600">
          {entry.type === 'help'
            ? `Lukket ${clock(entry.closed_at!)} · ${entry.sent} av ${entry.needed} sendt`
            : `Løst ${clock(entry.closed_at!)}${entry.closed_by ? ` av ${entry.closed_by}` : ''}${entry.resolution ? ` · ${entry.resolution}` : ''}`}
        </p>
      )}
      {open && !done && entry.type === 'help' &&
        (onShowRequest ? (
          <button type="button" onClick={onShowRequest} className="mt-1 text-xs font-semibold text-green-800 underline">
            Vis forespørselen
          </button>
        ) : (
          <p className="mt-1 text-xs text-ink-600">Den besvares på Live-siden mens vakten pågår.</p>
        ))}
      {open && entry.can_close && (
        <form
          className="mt-1.5 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            onHandle(entry, resolution.trim())
          }}
        >
          <input
            type="text"
            aria-label="Hva ble gjort"
            placeholder="Hva ble gjort? (valgfritt)"
            maxLength={300}
            value={resolution}
            onChange={(e) => setResolution(e.target.value)}
            className="min-w-0 flex-1 basis-40 rounded-md border border-cream-300 bg-white px-2 py-1 text-sm"
          />
          <Button type="submit" variant="secondary" disabled={busy} className="!px-3 !py-1.5 !text-xs">
            Marker som løst
          </Button>
        </form>
      )}
    </li>
  )
}
