// A hendelse being written on Live, before it is sent.
export interface IncidentDraft {
  shift: number
  slot: number | null
  kind: string
  text: string
  urgent: boolean
}

export const emptyDraft = (shift: number): IncidentDraft => ({ shift, slot: null, kind: '', text: '', urgent: false })

export const clock = (iso: string) => new Date(iso).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })
