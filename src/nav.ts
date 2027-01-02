// The menu: a handful of sections, each with tabs. One place decides who sees
// what, and a section with a single visible tab is shown as just that page (no
// tab bar). Paths are the same as before the grouping, so old links work.
import type { ViewerRole } from './types'
import { canRunEvent, hasAdminAccess, worksTheEvent } from './utils/roles'

type Role = ViewerRole | undefined

interface TabDef {
  path: string
  label: string | ((role: Role) => string)
  /** Menu label when this is the only tab the viewer sees in its section. */
  soloLabel?: string
  show: (role: Role) => boolean
}

interface SectionDef {
  key: string
  label: string
  tabs: TabDef[]
}

export interface Section {
  key: string
  label: string
  tabs: { path: string; label: string }[]
}

const everyone = () => true
const admin = hasAdminAccess
const run = canRunEvent
const checkin = worksTheEvent
const pool = (r: Role) => checkin(r) || r === 'shift_leader'
const team = (r: Role) => checkin(r) || r === 'shift_leader'

const SECTIONS: SectionDef[] = [
  {
    key: 'oversikt',
    label: 'Oversikt',
    tabs: [
      { path: '/', label: 'Nå', soloLabel: 'Oversikt', show: everyone },
      { path: '/historikk', label: 'Historikk', show: run },
    ],
  },
  {
    key: 'planlegging',
    label: 'Planlegging',
    tabs: [
      { path: '/paameldinger', label: 'Påmeldinger', show: run },
      { path: '/planlegging', label: 'Planlegging', show: pool },
      { path: '/ledere', label: 'Ledere', show: pool },
      { path: '/arbeidspakker', label: 'Arbeidspakker', show: pool },
      { path: '/kjorelister', label: 'Kjørelister', show: run },
      { path: '/tilbakemeldinger', label: 'Tilbakemeldinger', show: pool },
    ],
  },
  {
    key: 'live',
    label: 'Live',
    tabs: [
      { path: '/live', label: 'Live', show: pool },
    ],
  },
  {
    key: 'innsjekk',
    label: 'Innsjekk',
    tabs: [
      { path: '/innsjekk', label: 'Innsjekk', show: checkin },
    ],
  },
  {
    key: 'frivillige',
    label: 'Frivillige',
    tabs: [
      { path: '/frivillige', label: 'Liste', soloLabel: 'Frivillige', show: pool },
      { path: '/team', label: (r) => (worksTheEvent(r) ? 'Team og vurdering' : 'Mitt team'), show: team },
    ],
  },
  {
    key: 'mat',
    label: 'Varebeholdning',
    tabs: [
      { path: '/matplan', label: 'Matplan', show: run },
      { path: '/givere', label: 'Givere', show: run },
      { path: '/henvendelser', label: 'Henvendelser', show: run },
      { path: '/lager', label: 'Lager', show: run },
    ],
  },
  {
    key: 'booking',
    label: 'Booking',
    tabs: [
      { path: '/artister', label: 'Artister', soloLabel: 'Booking', show: run },
      { path: '/program', label: 'Program', show: run },
      { path: '/hotell', label: 'Hotell', show: run },
    ],
  },
  {
    key: 'matserv',
    label: 'MatServ',
    tabs: [
      { path: '/matserv', label: 'Nå', soloLabel: 'MatServ', show: checkin },
      { path: '/matserv/oppsett', label: 'Oppsett', show: run },
    ],
  },
  {
    key: 'oppsett',
    label: 'Oppsett',
    tabs: [
      { path: '/arrangement', label: 'Arrangement', show: admin },
      { path: '/vakter', label: 'Vakter', show: everyone },
      { path: '/oppgaver', label: 'Oppgaver', show: pool },
      { path: '/kart', label: 'Kart', show: pool },
      { path: '/roller', label: 'Roller', show: admin },
    ],
  },
]

export const visibleSections = (role: Role): Section[] =>
  SECTIONS.flatMap((section) => {
    const tabs = section.tabs.filter((t) => t.show(role))
    if (tabs.length === 0) return []
    const solo = tabs.length === 1
    const resolved = tabs.map((t) => ({ path: t.path, label: typeof t.label === 'function' ? t.label(role) : t.label }))
    return [{ key: section.key, label: solo ? (tabs[0].soloLabel ?? resolved[0].label) : section.label, tabs: resolved }]
  })
