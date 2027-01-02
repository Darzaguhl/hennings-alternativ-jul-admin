// The signup window is picked as day and month; the year is the arrangement's. A clock time is optional: without
// one it opens as the first day starts and closes as the last day ends.

export type Edge = 'opens' | 'closes'
export type DayParts = { day: string; month: string; time: string }

export const NO_DATE: DayParts = { day: '', month: '', time: '' }

export const MONTHS = [
  'januar', 'februar', 'mars', 'april', 'mai', 'juni',
  'juli', 'august', 'september', 'oktober', 'november', 'desember',
]

const pad = (n: number) => `${n}`.padStart(2, '0')
const wholeDay = (edge: Edge) => (edge === 'opens' ? '00:00' : '23:59')

export const daysIn = (year: number, month: number) => new Date(year, month, 0).getDate()

// Blank when the stored clock time is just the start or end of the day.
const clock = (d: Date, edge: Edge) => {
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  return time === wholeDay(edge) ? '' : time
}

export function toParts(iso: string | null, edge: Edge): DayParts {
  if (!iso) return NO_DATE
  const d = new Date(iso)
  return { day: `${d.getDate()}`, month: `${d.getMonth() + 1}`, time: clock(d, edge) }
}

// null until both a day and a month are chosen.
export function toIso(parts: DayParts, edge: Edge, year: number): string | null {
  if (!parts.day || !parts.month) return null
  const [hours, minutes] = (parts.time || wholeDay(edge)).split(':').map(Number)
  // The last minute counts when closing at the end of a day.
  const seconds = !parts.time && edge === 'closes' ? 59 : 0
  return new Date(year, Number(parts.month) - 1, Number(parts.day), hours, minutes, seconds).toISOString()
}

// «15. desember 2026», with «kl. 12:00» only when a time was chosen.
export function windowDate(iso: string, edge: Edge): string {
  const d = new Date(iso)
  const day = d.toLocaleDateString('no-NO', { day: 'numeric', month: 'long', year: 'numeric' })
  const time = clock(d, edge)
  return time ? `${day} kl. ${time}` : day
}

// «fra 1. november 2026 til 15. desember 2026», or null without any date.
export function windowText(opens: string | null, closes: string | null): string | null {
  const parts = [opens && `fra ${windowDate(opens, 'opens')}`, closes && `til ${windowDate(closes, 'closes')}`]
  return parts.filter(Boolean).join(' ') || null
}
