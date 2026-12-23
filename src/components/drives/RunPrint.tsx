import { createPortal } from 'react-dom'
import type { DriveRun } from '../../types'
import { eventDayLabel } from '../../utils/dates'
import { KIND_LABEL, timeText } from './shared'

// The day's lists on paper, to hang on the wall or take in the car. Only shown when printing (see index.css).
export default function RunPrint({ runs }: { runs: DriveRun[] }) {
  return createPortal(
    <div className="print-sheet hidden font-sans text-ink-900">
      {runs.map((run) => (
        <section key={run.id} className="mb-8 break-inside-avoid">
          <h1 className="font-display text-2xl font-semibold">
            {run.title} · {eventDayLabel(run.date)}
          </h1>
          <p className="mb-2 text-sm">
            {[run.vehicle, `Sjåfør: ${run.driver?.name ?? '________'}`, run.helpers.length > 0 && `Med: ${run.helpers.map((h) => h.name).join(', ')}`]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {run.note && <p className="mb-2 whitespace-pre-line text-sm">{run.note}</p>}
          <table className="w-full border-collapse text-sm">
            <tbody>
              {run.stops.map((stop) => (
                <tr key={stop.id} className="border-b border-ink-400 align-top">
                  <td className="w-6 py-1">{stop.done ? '☑' : '☐'}</td>
                  <td className="w-24 py-1 pr-2 font-semibold">{timeText(stop)}</td>
                  <td className="py-1 pr-2">
                    <span className="font-semibold">{stop.place}</span> ({KIND_LABEL[stop.kind].toLowerCase()})
                    {stop.address && <div>{stop.address}</div>}
                    {stop.contact && <div>{stop.contact}</div>}
                  </td>
                  <td className="py-1">
                    {stop.load}
                    {stop.needs_cold && <div>Må holdes kaldt</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>,
    document.body,
  )
}
