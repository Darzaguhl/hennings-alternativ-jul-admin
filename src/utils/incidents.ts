import { formatClock } from './dates'

// A hendelse being written on Live, before it is sent.
export interface IncidentDraft {
  shift: number
  slot: number | null
  kind: string
  text: string
  urgent: boolean
}

export const emptyDraft = (shift: number): IncidentDraft => ({ shift, slot: null, kind: '', text: '', urgent: false })

export const clock = formatClock

// The card a help request has under «Trenger hjelp» on Live.
export const helpCardId = (ask: number) => `help-ask-${ask}`

// Scroll to it and give it focus, which also marks it until something else is pressed.
export function showHelpCard(ask: number) {
  const card = document.getElementById(helpCardId(ask))
  card?.focus({ preventScroll: true })
  card?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}
