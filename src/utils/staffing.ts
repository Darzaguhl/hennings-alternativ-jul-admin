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

// «Minimum dekket» / «6 mangler kritisk» / «2 under minimum».
export const standingText = (s: VaktStanding): string =>
  s.level === 'ok' ? 'Minimum dekket' : s.level === 'critical' ? `${s.short_critical} mangler kritisk` : `${s.short} under minimum`

export const standingTone = (s: VaktStanding): 'success' | 'critical' | 'warning' =>
  s.level === 'ok' ? 'success' : s.level === 'critical' ? 'critical' : 'warning'
