import { createPortal } from 'react-dom'
import type { Board } from '../types'
import { colourOf } from '../utils/tagColours'

// Black or white text, whichever reads better on this colour.
const textOn = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111111' : '#ffffff'
}

// A person's name as the collator of Norwegian sorts it, so «Ø» comes after «Z» as it should.
const byName = (a: string, b: string) => a.localeCompare(b, 'nb')

// The name tags for one vakt, printed in the colour of each oppgave, alphabetical, and starting a new page for
// each oppgave so that each can go on its own paper. Everyone is shown by their short name (worked out across the
// whole event on the server, api/names.py), so a tag and a list always agree. It sits outside the app's layout and
// is only shown when printing (see index.css).
export default function NameTags({ board }: { board: Board }) {
  const groups = board.slots
    .map((slot) => ({
      slot,
      people: board.people
        .filter((p) => p.slot === slot.id)
        .sort((a, b) => byName(a.short_name, b.short_name)),
    }))
    .filter((group) => group.people.length > 0)

  return createPortal(
    <div className="print-tags hidden font-sans">
      {groups.map(({ slot, people }) => {
        const colour = colourOf(slot.color)
        const background = colour?.hex ?? '#ffffff'
        const ink = textOn(background)
        return (
          <section key={slot.id} className="tag-page">
            <p className="tag-caption">
              {slot.name}
              {colour ? ` · ${colour.label.toLowerCase()}` : ''} · {board.shift.title} · {people.length} lapper
            </p>
            <div className="tag-grid">
              {people.map((p) => (
                <div key={p.id} className="tag" style={{ background, color: ink, borderColor: ink === '#ffffff' ? '#ffffff' : '#999' }}>
                  <span className="tag-name">{p.short_name}</span>
                  <span className="tag-oppgave">{slot.name}</span>
                </div>
              ))}
            </div>
          </section>
        )
      })}
    </div>,
    document.body,
  )
}
