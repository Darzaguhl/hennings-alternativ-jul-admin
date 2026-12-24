import type { ArrivalVakt } from '../../types'

export function isOpen(vakt: ArrivalVakt, now = Date.now()): boolean {
  return Date.parse(vakt.opens) <= now && now < Date.parse(vakt.closes)
}

/** The vakt people are arriving for: the one open for check-in that started last, else the next to open, else
 *  the last of the day. */
export function currentVakt(vakter: ArrivalVakt[], now = Date.now()): ArrivalVakt | undefined {
  const byOpening = [...vakter].sort((a, b) => Date.parse(a.opens) - Date.parse(b.opens))
  const open = byOpening.filter((v) => isOpen(v, now))
  return open[open.length - 1] ?? byOpening.find((v) => Date.parse(v.opens) > now) ?? byOpening[byOpening.length - 1]
}

/** Where someone found by search stands, seen from the vakt at the door. In the order they are listed. */
export type Standing =
  | { kind: 'missing'; oppgaver: string[] }
  | { kind: 'here' }
  | { kind: 'other'; vakt: ArrivalVakt }
  | { kind: 'waiting' }
  | { kind: 'none' }

export const ORDER: Standing['kind'][] = ['missing', 'here', 'other', 'waiting', 'none']

export function standingOf(userId: number, vakt: ArrivalVakt | undefined, vakter: ArrivalVakt[]): Standing {
  if (!vakt) return { kind: 'none' }
  if (vakt.here.includes(userId)) return { kind: 'here' }
  const expected = vakt.missing.find((p) => p.user === userId)
  if (expected) return { kind: 'missing', oppgaver: expected.oppgaver }
  if (vakt.waiting.includes(userId)) return { kind: 'waiting' }
  const elsewhere = vakter.filter((v) => v.shift !== vakt.shift && v.missing.some((p) => p.user === userId))
  const other = elsewhere.find((v) => !v.closed) ?? elsewhere[0]
  return other ? { kind: 'other', vakt: other } : { kind: 'none' }
}
