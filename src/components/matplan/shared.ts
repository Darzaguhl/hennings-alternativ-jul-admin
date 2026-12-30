import { ApiError } from '../../api/client'
import type { Acquisition, ForecastRow, PipelineView, PlanKind, PlanLine, PlanOutcome, PlanStatus } from '../../types'

// Where a year's work stands. From about 18 December that Christmas is no longer something to plan; from the 27th
// it is over and what is left is to say how it went.
const lateDecember = (from: number, today: Date) => today.getMonth() === 11 && today.getDate() >= from
export const isOver = (year: number, today = new Date()) =>
  year < today.getFullYear() || (year === today.getFullYear() && lateDecember(27, today))
// The next Christmas still to be planned.
export const upcomingYear = (today = new Date()) => today.getFullYear() + (lateDecember(18, today) ? 1 : 0)

// In the order a gift goes: the status picker lists them like this.
export const STATUS_LABEL: Record<PlanStatus, string> = {
  planned: 'Planlagt',
  asked: 'Spurt',
  discussing: 'I dialog',
  confirmed: 'Bekreftet',
  pickup_booked: 'Henting avtalt',
  delivered: 'Mottatt',
  declined: 'Takket nei, spør igjen neste år',
  cancelled: 'Droppet',
}
export const STATUS_TONE: Record<PlanStatus, 'neutral' | 'warning' | 'success' | 'critical'> = {
  planned: 'neutral',
  asked: 'warning',
  discussing: 'warning',
  confirmed: 'success',
  pickup_booked: 'success',
  delivered: 'success',
  declined: 'neutral',
  cancelled: 'critical',
}
// Still waiting for a yes.
export const isUnconfirmed = (status: PlanStatus) => status === 'planned' || status === 'asked' || status === 'discussing'
// The amount a line is about just now, and what kind of figure it is.
export const amountOf = (line: PlanLine): [string, 'mottatt' | 'bekreftet' | 'ønsket'] | null => {
  if (line.quantity_received !== null) return [line.quantity_received, 'mottatt']
  if (line.quantity_confirmed !== null) return [line.quantity_confirmed, 'bekreftet']
  return line.quantity_requested === null ? null : [line.quantity_requested, 'ønsket']
}
// Off the table this year: left out of what is missing and what is still to do.
export const isClosed = (status: PlanStatus) => status === 'cancelled' || status === 'declined'
export const KIND_LABEL: Record<PlanKind, string> = { goods: 'Varer', cash: 'Penger', service: 'Tjeneste' }
export const PIPELINE_LABEL: Record<PipelineView, string> = {
  pickups_today: 'Hentes i dag',
  no_next_step: 'Mangler neste steg',
  to_thank: 'Å takke',
  to_account: 'Å bokføre',
}
export const PIPELINE_HINT: Record<PipelineView, string> = {
  pickups_today: 'Vi henter i dag og det har ikke kommet ennå',
  no_next_step: 'Spurt eller i dialog, men ingenting skrevet om hva som skjer videre',
  to_thank: 'Mottatt, men giveren er ikke takket',
  to_account: 'Mottatt, men ikke ført i regnskapet',
}

// "tor. 23. des., 09:00" for a pickup window, and back to what a datetime field wants.
export const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''
export const toLocalInput = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null)
export const shortDate = (iso: string | null) =>
  iso ? new Date(iso + 'T12:00:00').toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' }) : ''
export const OUTCOME_LABEL: Record<PlanOutcome, string> = {
  '': 'Ikke registrert',
  ran_out_early: 'Tomt tidlig',
  ran_out: 'Tomt',
  right: 'Passet',
  leftover: 'Rest igjen',
}
export const ACQ_LABEL: Record<Acquisition, string> = { gift: 'Gave', purchase: 'Kjøpt', mixed: 'Gave og kjøp', unknown: 'Ukjent' }
export const ACTION_ICON: Record<ForecastRow['action'], string> = { increase: '▲', decrease: '▼', keep: '＝', drop: '✕', none: '·' }
export const CONFIDENCE_LABEL = { high: 'sikker', medium: 'middels sikker', low: 'usikker' }

export const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message || fallback : fallback)
export const num = (v: string | number | null | undefined) => (v === null || v === undefined || v === '' ? null : Number(v))
export const trim = (v: string | number | null | undefined) => {
  const n = num(v)
  return n === null ? '—' : new Intl.NumberFormat('no-NO', { maximumFractionDigits: 2 }).format(n)
}
export const kr = (n: number) =>
  new Intl.NumberFormat('no-NO', { style: 'currency', currency: 'NOK', maximumFractionDigits: 0 }).format(n)

// A suggestion is for an item as a whole, so a line can only be compared with
// it when that line *is* the whole item (one donor) and counts in the same unit.
export const differsFromSuggestion = (line: PlanLine, suggestion: ForecastRow | undefined, linesForItem: number) =>
  !!suggestion &&
  linesForItem === 1 &&
  line.status !== 'cancelled' &&
  suggestion.action !== 'drop' &&
  suggestion.action !== 'none' &&
  suggestion.unit === line.unit &&
  num(line.quantity_requested) !== suggestion.suggested_quantity

// Copying it onto the line is narrower: only while the amount is still ours to
// choose -- not once the donor has confirmed or delivered, and never for a past
// year, whose figures later forecasts build on.
export const canApply = (
  line: PlanLine,
  suggestion: ForecastRow | undefined,
  linesForItem: number,
  thisYear = new Date().getFullYear(),
) =>
  differsFromSuggestion(line, suggestion, linesForItem) &&
  line.year >= thisYear &&
  (line.status === 'planned' || line.status === 'asked')
