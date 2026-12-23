import type { DriveRun, DriveStop } from '../../types'
import { eventDayLabel } from '../../utils/dates'
import { Badge, Button, Card } from '../ui'
import { KIND_LABEL, timeText } from './shared'

export default function RunCard({
  run,
  busy,
  onEdit,
  onDelete,
  onSend,
  onPrint,
  onAddStop,
  onEditStop,
  onDeleteStop,
  onTick,
}: {
  run: DriveRun
  busy: boolean
  onEdit: () => void
  onDelete: () => void
  onSend: () => void
  onPrint: () => void
  onAddStop: () => void
  onEditStop: (stop: DriveStop) => void
  onDeleteStop: (stop: DriveStop) => void
  onTick: (stop: DriveStop, done: boolean) => void
}) {
  const somebody = run.driver !== null || run.helpers.length > 0
  const state = !run.sent_at ? (
    <Badge>Ikke sendt</Badge>
  ) : run.needs_sending ? (
    <Badge tone="warning">Endret etter sist sendt</Badge>
  ) : (
    <Badge tone="success">Sendt</Badge>
  )

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-green-900">{run.title}</h2>
          <p className="text-sm text-ink-600">
            {eventDayLabel(run.date)}
            {run.vehicle && ` · ${run.vehicle}`}
          </p>
          <p className="mt-1 text-sm text-ink-900">
            Sjåfør: {run.driver?.name ?? <span className="text-red-600">ingen ennå</span>}
            {run.helpers.length > 0 && ` · Medhjelpere: ${run.helpers.map((h) => h.name).join(', ')}`}
          </p>
          {run.note && <p className="mt-1 whitespace-pre-line text-sm text-ink-600">{run.note}</p>}
        </div>
        {state}
      </div>

      {run.stops.length === 0 ? (
        <p className="mt-4 text-sm text-ink-600">Ingen stopp ennå.</p>
      ) : (
        <ul className="mt-4 divide-y divide-cream-200">
          {run.stops.map((stop) => (
            <li key={stop.id} className="flex items-start gap-3 py-3">
              <input
                type="checkbox"
                className="mt-1"
                checked={stop.done}
                disabled={busy}
                aria-label={`Ferdig: ${stop.place}`}
                onChange={(e) => onTick(stop, e.target.checked)}
              />
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-medium ${stop.done ? 'text-ink-400 line-through' : 'text-ink-900'}`}>
                  {timeText(stop)} · {stop.place}
                </p>
                <p className="text-sm text-ink-600">
                  {[KIND_LABEL[stop.kind], stop.address, stop.load, stop.needs_cold && 'må holdes kaldt'].filter(Boolean).join(' · ')}
                </p>
                {stop.contact && <p className="text-sm text-ink-600">Kontakt: {stop.contact}</p>}
                {stop.outdated && <Badge tone="critical">Avtalen med giver er flyttet eller avlyst</Badge>}
              </div>
              <div className="flex shrink-0 gap-1">
                <button className="rounded-lg px-2 py-1 text-sm text-green-800 hover:bg-cream-100" onClick={() => onEditStop(stop)}>
                  Endre
                </button>
                <button className="rounded-lg px-2 py-1 text-sm text-red-600 hover:bg-red-600/10" onClick={() => onDeleteStop(stop)}>
                  Fjern
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {(!run.sent_at || run.needs_sending) && (
          <Button onClick={onSend} disabled={busy || (!somebody && !run.sent_at)} title={somebody ? undefined : 'Sett opp en sjåfør først'}>
            {run.sent_at ? 'Send endringene' : 'Send til dem'}
          </Button>
        )}
        <Button variant="secondary" onClick={onAddStop}>
          + Stopp
        </Button>
        <Button variant="secondary" onClick={onEdit}>
          Endre liste og folk
        </Button>
        <Button variant="secondary" onClick={onPrint}>
          Skriv ut
        </Button>
        <Button variant="danger" onClick={onDelete} disabled={busy}>
          Slett
        </Button>
      </div>
    </Card>
  )
}
