import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Shift, VaktProgress } from '../types'

// "Vakt 1.A – Varer inn og montering" is too long for a small card: keep the first part.
const shortTitle = (title: string) => title.split(/\s[–-]\s/)[0]

const asDate = (iso: string) => new Date(`${iso}T12:00:00`)
const shortDate = (iso: string) =>
  `${asDate(iso).toLocaleDateString('no-NO', { weekday: 'short' })} ${asDate(iso).getDate()}.${asDate(iso).getMonth() + 1}.`
const longDate = (iso: string) => asDate(iso).toLocaleDateString('no-NO', { weekday: 'short', day: 'numeric', month: 'short' })

// Done means everyone has a place and every oppgave has enough.
const isDone = (p: VaktProgress | undefined) => !!p && p.people > 0 && p.unplaced === 0 && p.short === 0

const status = (p: VaktProgress | undefined) => {
  if (!p) return ''
  if (p.unplaced > 0) return `${p.unplaced} uplassert`
  if (p.short_critical > 0) return `${p.short_critical} mangler kritisk`
  if (p.short > 0) return `mangler ${p.short}`
  return p.people > 0 ? '✓ ferdig' : 'ingen ennå'
}

// Widths used to decide how many cards go on a line.
const CARD = 84
const OPEN = 164
const GAP = 6
const PHONE = 640

// Cards per line: two lines when they fit, more on a narrow window. A phone
// keeps two lines and swipes sideways.
const perLine = (count: number, width: number) => {
  const half = Math.ceil(count / 2)
  if (width < PHONE) return half
  const fits = Math.floor((width - OPEN) / (CARD + GAP)) + 1
  return count <= Math.min(8, fits) ? count : Math.min(half, fits)
}

// All vakter at a glance. The chosen one opens up to show everything about it.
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
  const box = useRef<HTMLDivElement>(null)
  const current = useRef<HTMLButtonElement>(null)
  const [width, setWidth] = useState(0)
  const byShift = new Map(progress.map((p) => [p.shift, p]))
  const done = shifts.filter((s) => isDone(byShift.get(s.id))).length
  // Not measured yet counts as wide, so nothing animates into place on load.
  const phone = width > 0 && width < PHONE

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setWidth(el.clientWidth)
    measure()
    const watcher = new ResizeObserver(measure)
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [])

  // On a phone the chosen vakt may start out of sight.
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [selected, width])

  const size = Math.max(perLine(shifts.length, width), 1)
  const lines: Shift[][] = []
  for (let i = 0; i < shifts.length; i += size) lines.push(shifts.slice(i, i + size))

  const card = (s: Shift) => {
    const p = byShift.get(s.id)
    const finished = isDone(p)
    const open = s.id === selected
    const soft = finished ? 'text-cream-200' : 'text-ink-600'
    const sizing = phone
      ? `shrink-0 ${open ? 'w-52' : 'w-24'}`
      : `min-w-0 basis-0 transition-[flex-grow,max-width] duration-200 ${open ? 'max-w-56 grow-[2.2]' : 'max-w-32 grow'}`
    return (
      <button
        key={s.id}
        ref={open ? current : undefined}
        type="button"
        aria-pressed={open}
        title={`${s.title} · ${s.start_time.slice(0, 5)}–${s.end_time.slice(0, 5)}`}
        onClick={() => onPick(s.id)}
        // The same height open or closed, so choosing a vakt never moves the rows below it. Tall enough for the open
        // card's two lines of title and two of numbers.
        className={`flex h-[6.5rem] flex-col overflow-hidden rounded-lg border px-1.5 py-1.5 text-left ${sizing} ${
          finished ? 'border-green-700 bg-green-700 text-cream-50' : 'border-cream-200 bg-white text-ink-900'
        } ${open ? 'px-2.5 ring-2 ring-gold-500 ring-offset-1' : ''}`}
      >
        {open ? (
          <>
            <span className="line-clamp-2 shrink-0 text-sm font-semibold leading-snug">{s.title}</span>
            <span className={`shrink-0 truncate text-xs ${soft}`}>
              {longDate(s.date)} · {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}
            </span>
            {p && (
              <span className="line-clamp-2 shrink-0 text-xs font-semibold">
                {p.people} påmeldt
                {p.unplaced > 0 && ` · ${p.unplaced} uplassert`}
                {p.short_critical > 0 ? ` · ${p.short_critical} mangler kritisk` : p.short > 0 && ` · mangler ${p.short}`}
                {p.unpublished > 0 && ` · ${p.unpublished} ikke publisert`}
                {finished && ' · ✓ ferdig'}
              </span>
            )}
          </>
        ) : (
          <>
            <span className="truncate text-sm font-semibold">{shortTitle(s.title)}</span>
            <span className={`truncate text-xs ${soft}`}>{shortDate(s.date)}</span>
            <span className={`truncate text-xs ${finished ? 'text-cream-50' : 'text-ink-400'}`}>{status(p) || ' '}</span>
          </>
        )}
      </button>
    )
  }

  return (
    <div className="mb-4">
      {progress.length > 0 && (
        <p className="text-xs text-ink-600">
          {done} av {shifts.length} vakter ferdig
        </p>
      )}
      <div ref={box} className="overflow-x-auto py-1" role="group" aria-label="Velg vakt">
        <div className={`flex flex-col gap-1.5 px-0.5 ${phone ? 'w-max' : ''}`}>
          {lines.map((line) => (
            <div key={line[0].id} className="flex" style={{ gap: GAP }}>
              {line.map(card)}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
