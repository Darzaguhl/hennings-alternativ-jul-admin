import { useEffect, useRef } from 'react'
import type { Shift, VaktProgress } from '../types'

// "Vakt 1.A – Varer inn og montering" is too long for a card: keep the first part.
const shortTitle = (title: string) => title.split(/\s[–-]\s/)[0]

const shortDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('no-NO', { weekday: 'short', day: 'numeric', month: 'short' })

// Done means everyone has a place and every oppgave has enough.
const state = (p: VaktProgress | undefined) => {
  if (!p) return { done: false, text: '' }
  if (p.unplaced > 0) return { done: false, text: `${p.unplaced} uplassert` }
  if (p.short > 0) return { done: false, text: `mangler ${p.short}` }
  if (p.people > 0) return { done: true, text: '✓ ferdig' }
  return { done: false, text: 'ingen påmeldt' }
}

// All vakter at a glance: wrapped on a wide screen, two rows to swipe on a phone.
export default function VaktPicker({
  shifts,
  selected,
  progress,
  onPick,
}: {
  shifts: Shift[]
  selected: number | null
  progress: VaktProgress[]
  onPick: (id: number) => void
}) {
  const current = useRef<HTMLButtonElement>(null)
  const byShift = new Map(progress.map((p) => [p.shift, p]))
  const done = shifts.filter((s) => state(byShift.get(s.id)).done).length

  // On a phone the chosen vakt may start out of sight.
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [selected])

  return (
    <div className="mb-4">
      {progress.length > 0 && (
        <p className="mb-1.5 text-xs text-ink-600">
          {done} av {shifts.length} vakter ferdig
        </p>
      )}
      <div
        className="grid auto-cols-[6.5rem] grid-flow-col grid-rows-2 gap-1.5 overflow-x-auto pb-1 md:grid-flow-row md:auto-cols-auto md:grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] md:grid-rows-none md:overflow-visible"
        role="group"
        aria-label="Velg vakt"
      >
        {shifts.map((s) => {
          const { done: finished, text } = state(byShift.get(s.id))
          const chosen = s.id === selected
          return (
            <button
              key={s.id}
              ref={chosen ? current : undefined}
              type="button"
              aria-pressed={chosen}
              title={`${s.title} · ${s.start_time.slice(0, 5)}–${s.end_time.slice(0, 5)}`}
              onClick={() => onPick(s.id)}
              className={`min-w-0 rounded-lg border px-2 py-1.5 text-left ${
                finished ? 'border-green-700 bg-green-700 text-cream-50' : 'border-cream-200 bg-white text-ink-900'
              } ${chosen ? 'ring-2 ring-gold-500 ring-offset-1' : ''}`}
            >
              <span className="block truncate text-sm font-semibold">{shortTitle(s.title)}</span>
              <span className={`block truncate text-xs ${finished ? 'text-cream-200' : 'text-ink-600'}`}>{shortDate(s.date)}</span>
              <span className={`block truncate text-xs ${finished ? 'text-cream-50' : 'text-ink-400'}`}>{text || ' '}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
