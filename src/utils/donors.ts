import type { Donor } from '../types'

// A hotel is kept apart from the givers, unless it also gives (sponsors) something.
export const isGiver = (d: Donor) => d.kind !== 'hotel' || d.relationship === 'sponsor' || d.relationship === 'both'
