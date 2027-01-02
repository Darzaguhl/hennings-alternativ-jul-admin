import { createPortal } from 'react-dom'
import type { Board } from '../types'
import { colourOf } from '../utils/tagColours'
import { formatMoment } from '../utils/dates'

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('no-NO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

// A vakt on paper: who is on each oppgave, with a box to tick when they arrive.
// It sits outside the app's layout and is only shown when printing (see
// index.css), so a long list runs over onto as many pages as it needs.
export default function PrintSheet({ board }: { board: Board }) {
  const placed = (slot: number) => board.people.filter((p) => p.slot === slot)
  const unplaced = board.people.filter((p) => p.slot === null)
  const note = (p: Board['people'][number]) =>
    [
      p.years > 0 && `${p.years} år`,
      p.in_a_row > (board.max_in_a_row ?? 2) && `${p.in_a_row} vakter på rad`,
      ...p.clashes.map((c) => `krasjer med ${c}`),
      p.experience_notes,
    ]
      .filter(Boolean)
      .join(' · ')

  const table = (people: Board['people']) => (
    <table className="w-full border-collapse text-sm">
      <tbody>
        {people.map((p) => (
          <tr key={p.id} className="border-b border-ink-400">
            <td className="w-6 py-1 align-top">☐</td>
            <td className="w-48 py-1 pr-3 align-top font-medium">{p.name}</td>
            <td className="py-1 align-top text-xs">{note(p)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )

  return createPortal(
    <div className="print-sheet hidden font-sans text-ink-900">
      <h1 className="font-display text-2xl font-semibold">{board.shift.title}</h1>
      <p className="mb-4 text-sm">
        {longDate(board.shift.date)} · {board.shift.start_time.slice(0, 5)}–{board.shift.end_time.slice(0, 5)} ·{' '}
        {board.total} påmeldt · Skrevet ut {formatMoment(new Date().toISOString())}
      </p>

      {board.slots.map((slot) => {
        const members = placed(slot.id)
        if (members.length === 0 && slot.placed === 0 && slot.min === null) return null
        return (
          <section key={slot.id} className="mb-5 break-inside-avoid">
            <h2 className="border-b-2 border-ink-900 pb-0.5 text-base font-semibold">
              {slot.name}
              {colourOf(slot.color) ? ` (${colourOf(slot.color)?.label.toLowerCase()} lapp)` : ''} — {slot.placed}
              {slot.max !== null ? ` av ${slot.max}` : ''}
              {slot.min !== null && slot.placed < slot.min ? ` (mangler ${slot.min - slot.placed})` : ''}
            </h2>
            {slot.leaders.length > 0 && <p className="text-xs">Leder: {slot.leaders.join(', ')}</p>}
            {members.length > 0 ? table(members) : <p className="py-1 text-sm">Ingen plassert.</p>}
          </section>
        )
      })}

      {unplaced.length > 0 && (
        <section className="mb-5 break-inside-avoid">
          <h2 className="border-b-2 border-ink-900 pb-0.5 text-base font-semibold">Uplassert — {unplaced.length}</h2>
          {table(unplaced)}
        </section>
      )}
    </div>,
    document.body,
  )
}
