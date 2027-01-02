// Native <input type="date"> always *stores* a locale-independent value
// (YYYY-MM-DD), but Chrome's *displayed* digit order follows the
// browser's own UI language setting, not this app's or anything a site
// controls -- a visitor with their browser set to English sees
// MM/DD/YYYY regardless. Plain text inputs using these helpers to
// display/parse DD.MM.ÅÅÅÅ sidestep that, at the cost of the native
// calendar/scroll widgets. Shared across pages that need a date field
// so the parsing rules can't drift between them.
export const isoToDisplayDate = (iso: string) => {
  if (!iso) return ''
  const [y, m, d] = iso.split('-')
  return `${d}.${m}.${y}`
}

export const displayToIsoDate = (display: string): string | null => {
  const match = display.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/)
  if (!match) return null
  const [, d, m, y] = match
  const day = Number(d)
  const month = Number(m)
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
}

// How dates are written in the dashboard: use these, not a format of one's own. A plain day (ÅÅÅÅ-MM-DD) and a
// moment (full ISO) both go in.
const asDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)

/** «søn. 20. des.»: a vakt, or another day of an arrangement. */
export const formatDay = (iso: string) =>
  asDate(iso).toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' })

/** «20. des. 2026»: where the year matters. */
export const formatDayYear = (iso: string) =>
  asDate(iso).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' })

/** «søndag 20. desember»: the heading over one day's list, and on paper. */
export const formatLongDay = (iso: string) =>
  asDate(iso).toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' })

/** «18:36» */
export const formatClock = (iso: string) => asDate(iso).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })

/** «2. jan., 18:36»: when something happened. */
export const formatMoment = (iso: string) =>
  asDate(iso).toLocaleString('nb-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** «lør. 2. jan. 18:36»: a time still to come, where the weekday helps. */
export const formatDayTime = (iso: string) => `${formatDay(iso)} ${formatClock(iso)}`
