import type { DonorMessage, User } from '../types'

// What the logged-in person's login means for mail: their name under a draft, and their address as their mailbox.
export const myName = (user: User | null) => (user ? `${user.first_name} ${user.last_name}`.trim() : '')
export const myAddress = (user: User | null) => (user?.email ?? '').trim().toLowerCase()

// Drafts are written with «[ditt navn]»; whoever reads one is the one who will send it.
export const signed = (text: string, name: string) => (name ? text.split('[ditt navn]').join(name) : text)

/** «Svart 19. des. av Ola Nord», when a sent mail fed in from a mailbox answered this one. */
export const answeredText = (m: DonorMessage) => {
  if (!m.answered_at) return ''
  const day = new Date(m.answered_at).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })
  const by = m.answered_by_name ? ` av ${m.answered_by_name}` : m.answered_from ? ` fra ${m.answered_from}` : ''
  return `Svart ${day}${by}`
}
