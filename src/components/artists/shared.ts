import { ApiError } from '../../api/client'
import type { Artist, ArtistStatus } from '../../types'

export const STATUS: Record<ArtistStatus, { label: string; tone: 'neutral' | 'success' | 'warning' | 'critical' }> = {
  ny: { label: 'Ny', tone: 'warning' },
  vurderes: { label: 'Vurderes', tone: 'neutral' },
  tilbudt: { label: 'Tilbudt tid', tone: 'neutral' },
  bekreftet: { label: 'Bekreftet', tone: 'success' },
  venteliste: { label: 'Venteliste', tone: 'neutral' },
  takket_nei: { label: 'Takket nei', tone: 'critical' },
}
export const SOURCE = { form: 'Nettskjema', mail: 'E-post', manual: 'Lagt til' } as const
export const message = (err: unknown, fallback: string) => (err instanceof ApiError || err instanceof Error ? err.message || fallback : fallback)
export const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' })
// Links come from a public form and from mail: only ever a web address is made clickable.
export const webLinks = (text: string) => [...new Set(text.split(/\s+/).filter((l) => /^https?:\/\//i.test(l)))]
export const textarea = 'w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none'
// The newest application (the backend lists them newest first).
export const latest = (a: Artist) => a.applications[0]
