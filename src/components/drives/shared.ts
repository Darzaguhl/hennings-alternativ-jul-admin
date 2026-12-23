import { ApiError } from '../../api/client'
import type { DriveStop, DriveStopKind } from '../../types'

export const KIND_LABEL: Record<DriveStopKind, string> = { pickup: 'Hente', delivery: 'Ta imot', other: 'Annet' }

export const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message || fallback : fallback)

const clock = (t: string) => t.slice(0, 5)

export const timeText = (stop: DriveStop) =>
  stop.time_from ? clock(stop.time_from) + (stop.time_to ? `–${clock(stop.time_to)}` : '') : 'Uten tid'

// 24-hour HH:MM as a text field, like the vakt times: the native time input follows the browser's language.
export const validTime = (text: string) => {
  const match = text.trim().match(/^(\d{1,2}):(\d{2})$/)
  return !!match && Number(match[1]) <= 23 && Number(match[2]) <= 59
}
