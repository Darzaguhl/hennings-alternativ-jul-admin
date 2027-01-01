import { useState } from 'react'
import type { HelpAsk, Live } from '../types'
import { Badge, Button, Card } from './ui'
import Avatar from './Avatar'
import ColourDot from './ColourDot'
import StrainBadges from './StrainBadges'
import { PRIORITY_LABEL, priorityTone } from '../utils/staffing'
import { helpCardId } from '../utils/incidents'

// «Hent hjelp»: what the leaders have asked for, who could be spared, and a way to send them.
// Eier, admin and koordinator send anyone who is there, and those still waiting; others send their own people.
export default function HelpPanel({
  live,
  busy,
  onSend,
  onClose,
}: {
  live: Live
  busy: boolean
  onSend: (ask: HelpAsk, userId: number) => void
  onClose: (ask: HelpAsk) => void
}) {
  const [open, setOpen] = useState<number | null>(null)
  if (live.help.length === 0) return null

  return (
    <div className="mb-4 flex flex-col gap-2" aria-label="Trenger hjelp">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-600">Trenger hjelp</h2>
      {live.help.map((ask) => {
        const { suggestions } = ask
        // The people the viewer may send: those there now at the oppgaver that can spare them.
        const groups = suggestions.stations
          .filter((s) => live.staff || live.stations.some((x) => x.id === s.id && x.mine))
          .map((s) => ({
            station: s,
            people: (live.stations.find((x) => x.id === s.id)?.people ?? []).filter((p) => p.on_station),
          }))
          .filter((g) => g.people.length > 0)
        const waiting = live.staff ? live.unplaced_arrived : []
        const canSend = groups.length > 0 || waiting.length > 0
        const nobody = suggestions.stations.length === 0 && suggestions.waiting === 0

        return (
          <div key={ask.id} id={helpCardId(ask.id)} tabIndex={-1} className="group outline-none">
            <Card className="!p-3 ring-1 ring-gold-500/50 group-focus:ring-4 group-focus:ring-gold-500">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 font-semibold text-green-900">
                  <ColourDot colour={ask.color} />
                  {ask.name} trenger {ask.left} til
                  <Badge tone={priorityTone(ask.priority)}>{PRIORITY_LABEL[ask.priority]}</Badge>
                </h3>
                <span className="flex items-center gap-2">
                  {ask.sent > 0 && <span className="text-xs text-ink-600">{ask.sent} av {ask.needed} sendt</span>}
                  {(ask.mine || live.staff) && (
                    <Button variant="secondary" disabled={busy} onClick={() => onClose(ask)} className="!px-2 !py-1 !text-xs">
                      Lukk
                    </Button>
                  )}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-ink-600">
                {ask.by ? `Bedt om av ${ask.by}` : 'Bedt om'}
                {ask.note && ` · «${ask.note}»`}
              </p>

              <p className="mt-2 text-sm text-ink-700">
                {nobody ? (
                  // Only staff: a leader gets the button for their own people alone.
                  `Ingen kan avvære folk akkurat nå.${live.staff ? ' «Send noen» kommer når noen blir ledige.' : ''}`
                ) : (
                  <>
                    <span className="text-ink-600">Kan hjelpe: </span>
                    {suggestions.waiting > 0 && (
                      <span>
                        <strong>{suggestions.waiting}</strong> som venter uten oppgave
                      </span>
                    )}
                    {suggestions.stations.map((s, i) => (
                      <span key={s.id}>
                        {(i > 0 || suggestions.waiting > 0) && ' · '}
                        <strong>{s.name}</strong> ({s.below_minimum ? 'går under minimum' : `${s.spare} over minimum`})
                      </span>
                    ))}
                  </>
                )}
              </p>

              {canSend && (
                <div className="mt-2">
                  <Button
                    variant="secondary"
                    aria-expanded={open === ask.id}
                    onClick={() => setOpen(open === ask.id ? null : ask.id)}
                    className="!px-3 !py-1.5 !text-xs"
                  >
                    {open === ask.id ? 'Skjul' : 'Send noen'}
                  </Button>
                  {open === ask.id && (
                    <div className="mt-2 flex flex-col gap-2">
                      {waiting.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold text-ink-600">Møtt, uten oppgave</p>
                          <ul>
                            {waiting.map((p) => (
                              <li key={p.id} className="flex items-center justify-between gap-2 border-t border-cream-200 py-1 first:border-t-0">
                                <span className="flex min-w-0 items-center gap-2">
                                  <Avatar name={p.name} photo={p.photo} onlyPhoto />
                                  <span className="truncate text-sm text-ink-900">{p.name}</span>
                                </span>
                                <Button disabled={busy} onClick={() => onSend(ask, p.id)} className="!px-2 !py-1 !text-xs">
                                  Send til {ask.name}
                                </Button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {groups.map(({ station, people }) => (
                        <div key={station.id}>
                          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-600">
                            <ColourDot colour={station.color} />
                            {station.name}
                            {station.below_minimum && <Badge tone="warning">tar fra minimum</Badge>}
                          </p>
                          <ul>
                            {people.map((p) => (
                              <li key={p.id} className="flex items-center justify-between gap-2 border-t border-cream-200 py-1 first:border-t-0">
                                <span className="flex min-w-0 items-center gap-2">
                                  <Avatar name={p.name} photo={p.photo} onlyPhoto />
                                  <span className="truncate text-sm text-ink-900">{p.name}</span>
                                </span>
                                <span className="flex flex-shrink-0 items-center gap-1.5">
                                  <StrainBadges inARow={p.in_a_row} clashes={p.clashes} max={live.max_in_a_row} />
                                  <Button disabled={busy} onClick={() => onSend(ask, p.id)} className="!px-2 !py-1 !text-xs">
                                    Send til {ask.name}
                                  </Button>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>
        )
      })}
    </div>
  )
}
