import { useEffect, useState } from 'react'
import { api } from '../api/client'

// Sent when a tilbakemelding has been answered or marked, so the number on the tab follows at once.
export const FEEDBACK_CHANGED = 'feedback-changed'

// How many tilbakemeldinger wait for an answer, for the number on the tab. Read again on every page change.
// `eventId` is undefined where the tab is not shown, and then nothing is asked.
export function useOpenFeedback(eventId: number | undefined, page: string): number {
  const [open, setOpen] = useState<{ eventId: number; count: number } | null>(null)

  useEffect(() => {
    if (eventId === undefined) return
    let cancelled = false
    const load = () => {
      api
        .feedback(eventId)
        // Without an answer there is no number, which the page itself will explain.
        .then((reply) => !cancelled && setOpen({ eventId, count: reply.open }))
        .catch(() => !cancelled && setOpen(null))
    }
    load()
    window.addEventListener(FEEDBACK_CHANGED, load)
    return () => {
      cancelled = true
      window.removeEventListener(FEEDBACK_CHANGED, load)
    }
  }, [eventId, page])

  // Never another arrangement's number while this one's is on its way.
  return open && open.eventId === eventId ? open.count : 0
}
