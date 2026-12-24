import type { Priority, Profile, VaktStanding } from '../types'

export const PRIORITY_LABEL: Record<Priority, string> = {
  critical: 'Kritisk',
  important: 'Viktig',
  reducible: 'Kan reduseres',
}

export const PROFILE_LABEL: Record<Profile, string> = { low: 'Lav', medium: 'Middels', high: 'Høy' }

// The order oppgaver come in: the ones the vakt depends on most first.
export const PRIORITY_ORDER: Priority[] = ['critical', 'important', 'reducible']

export const priorityTone = (p: Priority): 'critical' | 'warning' | 'neutral' =>
  p === 'critical' ? 'critical' : p === 'important' ? 'warning' : 'neutral'

// The server calls a vakt «ok» also when no oppgave has a minimum: nothing is missing, but nothing is covered either.
type Needs = { min: number | null }[]
const unset = (needs?: Needs) => needs !== undefined && needs.every((n) => n.min === null)

// «Minimum dekket» / «6 mangler kritisk» / «2 under minimum» / «Minimum ikke satt».
export const standingText = (s: VaktStanding, needs?: Needs): string => {
  if (s.level === 'critical') return `${s.short_critical} mangler kritisk`
  if (s.level === 'short') return `${s.short} under minimum`
  return unset(needs) ? 'Minimum ikke satt' : 'Minimum dekket'
}

export const standingTone = (s: VaktStanding, needs?: Needs): 'success' | 'critical' | 'warning' | 'neutral' => {
  if (s.level === 'critical') return 'critical'
  if (s.level === 'short') return 'warning'
  return unset(needs) ? 'neutral' : 'success'
}
