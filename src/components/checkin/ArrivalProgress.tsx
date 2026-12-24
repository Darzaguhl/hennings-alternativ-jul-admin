import type { ArrivalVakt } from '../../types'
import { Card } from '../ui'

// The vakt at the door: green for those who have checked in, red for those who have not.
export default function ArrivalProgress({ vakt }: { vakt: ArrivalVakt }) {
  const missing = vakt.expected - vakt.arrived
  const percent = vakt.expected ? (vakt.arrived / vakt.expected) * 100 : 0
  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-green-900">
          {vakt.title}
          <span className="ml-2 text-sm font-normal text-ink-600">
            {vakt.start_time.slice(0, 5)}–{vakt.end_time.slice(0, 5)}
          </span>
        </h2>
        <p className="text-sm text-ink-900">
          <span className="text-3xl font-semibold">{vakt.arrived}</span> av {vakt.expected} møtt
        </p>
      </div>
      <div
        role="progressbar"
        aria-label={`Oppmøte på ${vakt.title}`}
        aria-valuemin={0}
        aria-valuemax={vakt.expected}
        aria-valuenow={vakt.arrived}
        className={`mt-3 h-5 overflow-hidden rounded-full ${vakt.expected ? 'bg-red-600' : 'bg-cream-200'}`}
      >
        <div className="h-full bg-green-600 transition-[width] duration-700 ease-out" style={{ width: `${percent}%` }} />
      </div>
      {vakt.expected === 0 ? (
        <p className="mt-2 text-sm text-ink-600">Ingen er påmeldt denne vakta.</p>
      ) : (
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-900">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-green-600" aria-hidden="true" />
            {vakt.arrived} sjekket inn
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" aria-hidden="true" />
            {missing} {vakt.closed ? 'ikke møtt' : 'ikke sjekket inn'}
          </span>
        </p>
      )}
    </Card>
  )
}
