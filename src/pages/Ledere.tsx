import { useCallback, useEffect, useState } from 'react'
import { useEvents } from '../context/EventContext'
import { api, ApiError } from '../api/client'
import type { LeaderGrid, User } from '../types'
import ColourDot from '../components/ColourDot'
import SlotLeaders from '../components/SlotLeaders'
import Avatar from '../components/Avatar'
import { Badge, Button, Card, Drawer, ErrorText, Input, PageHeader } from '../components/ui'
import { hasAdminAccess, worksTheEvent } from '../utils/roles'

const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message || fallback : fallback)

// "24.12", the day under a vakt's name.
const day = (iso: string) => {
  const [, m, d] = iso.split('-')
  return `${d}.${m}`
}

type Tone = 'ok' | 'warn' | 'over'

// A soft limit: amber when someone is on exactly that many vakter in a row, red above it.
const toneOf = (run: number, warn: number | null): Tone => (warn && run > warn ? 'over' : warn && run === warn ? 'warn' : 'ok')

const CHIP: Record<Tone, string> = {
  ok: 'bg-cream-200 text-ink-900',
  warn: 'bg-gold-500/25 text-gold-600 ring-1 ring-gold-500/60',
  over: 'bg-red-600/10 text-red-600 ring-1 ring-red-600/40',
}

const TH = 'border-b border-cream-200 bg-cream-50 px-2 py-2 text-left align-bottom text-xs font-semibold text-ink-700'
const STICKY = 'sticky left-0 z-10 bg-white'

// Who leads which oppgave on which vakt, and who is on too many vakter in a row.
// Admins can change leaders; an oppgave leader sees who is where.
export default function Ledere() {
  const { selectedEvent, refresh } = useEvents()
  const role = selectedEvent?.viewer_role
  const canSee = worksTheEvent(role) || role === 'shift_leader'
  const isAdmin = hasAdminAccess(role)
  const eventId = selectedEvent?.id

  const [data, setData] = useState<LeaderGrid | null>(null)
  const [users, setUsers] = useState<User[]>([])
  // Only ledere, admins and eiere can be made oppgaveleder.
  const [mayLead, setMayLead] = useState<Set<number>>(new Set())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // One leader picked out in both tables.
  const [focus, setFocus] = useState<number | null>(null)
  const [editing, setEditing] = useState<{ slot: number; oppgave: string; vakt: string } | null>(null)
  const [warnText, setWarnText] = useState<string | null>(null)

  const load = useCallback(() => {
    if (eventId === undefined || !canSee) return Promise.resolve()
    return api
      .leaderGrid(eventId)
      .then((d) => {
        setData(d)
        setError('')
      })
      .catch((err) => setError(message(err, 'Kunne ikke laste.')))
  }, [eventId, canSee])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!isAdmin) return
    api.users(selectedEvent?.is_rehearsal).then(setUsers).catch(() => setUsers([]))
    if (eventId === undefined) return
    api
      .memberships(eventId)
      .then((all) => setMayLead(new Set(all.filter((m) => m.role !== 'checkin_staff').map((m) => m.user.id))))
      .catch(() => setMayLead(new Set()))
  }, [isAdmin, eventId, selectedEvent?.is_rehearsal])

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!canSee) {
    return (
      <Card>
        <p className="text-ink-600">Du har ikke tilgang til denne siden.</p>
      </Card>
    )
  }

  const warn = data?.warn_in_a_row ?? null
  const editingCell = editing && data?.oppgaver.flatMap((o) => o.cells).find((c) => c?.slot === editing.slot)

  const setLeaders = async (slot: number, ids: number[]) => {
    setBusy(true)
    setError('')
    try {
      await api.updateOppgaveSlot(slot, { leader_ids: ids })
      await load()
    } catch (err) {
      setError(message(err, 'Kunne ikke lagre lederne.'))
    } finally {
      setBusy(false)
    }
  }

  const saveWarn = async () => {
    if (warnText === null) return
    const text = warnText.trim()
    const value = text === '' ? null : Number(text)
    if (value !== null && (!Number.isInteger(value) || value < 1)) return setError('Bruk et helt tall, minst 1.')
    setBusy(true)
    setError('')
    try {
      await api.updateEvent(selectedEvent.id, { warn_consecutive_shifts: value })
      await refresh()
      await load()
      setWarnText(null)
    } catch (err) {
      setError(message(err, 'Kunne ikke lagre.'))
    } finally {
      setBusy(false)
    }
  }

  const chip = (leader: { id: number; name: string; run: number; photo: string | null }) => {
    const tone = toneOf(leader.run, warn)
    return (
      <button
        key={leader.id}
        type="button"
        onClick={() => setFocus(focus === leader.id ? null : leader.id)}
        title={`${leader.name}: ${leader.run} ${leader.run === 1 ? 'vakt' : 'vakter'} på rad som leder`}
        aria-pressed={focus === leader.id}
        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full py-0.5 pl-0.5 pr-2 text-xs font-medium ${CHIP[tone]} ${
          focus === leader.id ? 'outline outline-2 outline-green-700' : ''
        }`}
      >
        <Avatar name={leader.name} photo={leader.photo} size="h-5 w-5 text-[9px]" />
        {leader.name}
        {tone !== 'ok' && <span className="ml-1 font-semibold">· {leader.run}</span>}
      </button>
    )
  }

  const unled = data ? data.oppgaver.flatMap((o) => o.cells).filter((c) => c && c.leaders.length === 0).length : 0
  const heavy = data ? data.leaders.filter((l) => warn && l.longest_run >= warn).length : 0

  return (
    <div>
      <PageHeader
        title="Ledere"
        subtitle={isAdmin ? 'Hvem som leder hvilken oppgave på hver vakt' : 'Hvem som leder hva, og når'}
      />
      <ErrorText>{error}</ErrorText>
      {!data && !error && <p className="text-ink-600">Laster …</p>}

      {data && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-ink-600">
            <Badge tone={unled > 0 ? 'warning' : 'success'}>
              {unled > 0 ? `${unled} uten leder` : 'Alle har leder'}
            </Badge>
            <Badge tone={heavy > 0 ? 'warning' : 'success'}>
              {heavy > 0 ? `${heavy} ${heavy === 1 ? 'leder' : 'ledere'} på ${warn}+ vakter på rad` : 'Ingen på for mange på rad'}
            </Badge>
            <span>
              {warn
                ? `Gult ved ${warn} vakter på rad, rødt over. Bare en advarsel – ingenting stoppes.`
                : 'Ingen varsel for vakter på rad er satt.'}
            </span>
          </div>

          {isAdmin && (
            <div className="mb-4 flex max-w-sm items-end gap-2">
              <div className="flex-1">
                <label htmlFor="warn" className="mb-1 block text-xs font-medium text-ink-600">
                  Varsle ved så mange vakter på rad
                </label>
                <Input
                  id="warn"
                  type="number"
                  min={1}
                  placeholder="ingen varsel"
                  value={warnText ?? (data.warn_in_a_row?.toString() ?? '')}
                  onChange={(e) => setWarnText(e.target.value)}
                />
              </div>
              <Button disabled={busy || warnText === null} onClick={saveWarn}>
                Lagre
              </Button>
            </div>
          )}

          <Card className="mb-6 !p-0">
            <div className="px-5 pb-1 pt-4">
              <h2 className="text-lg font-semibold text-green-900">Hvem leder hva</h2>
              <p className="text-xs text-ink-600">Trykk på et navn for å følge den lederen gjennom vaktene.</p>
            </div>
            <div className="overflow-x-auto px-2 pb-3">
              <table className="w-full border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th className={`${TH} ${STICKY} min-w-[9rem]`}>Oppgave</th>
                    {data.vakter.map((v) => (
                      <th key={v.id} className={`${TH} min-w-[7rem]`} title={v.full_title}>
                        <div className="text-sm text-green-900">{v.title}</div>
                        <div className="font-normal text-ink-600">
                          {day(v.date)} · {v.start_time.slice(0, 5)}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.oppgaver.map((row) => (
                    <tr key={row.skill.id}>
                      <th className={`${STICKY} border-b border-cream-200 px-2 py-2 text-left font-medium text-ink-900`}>
                        <span className="flex items-center gap-2">
                          <ColourDot colour={row.skill.color} />
                          {row.skill.name}
                        </span>
                      </th>
                      {row.cells.map((cell, i) => (
                        <td
                          key={data.vakter[i].id}
                          className={`border-b border-cream-200 px-2 py-2 align-top ${cell ? '' : 'bg-cream-50'}`}
                        >
                          {cell && (
                            <div className="flex min-h-[2.25rem] flex-col items-start gap-1">
                              {cell.leaders.length === 0 ? (
                                <span className="rounded-full border border-dashed border-gold-500 px-2 py-0.5 text-xs text-gold-600">
                                  ingen leder
                                </span>
                              ) : (
                                cell.leaders.map(chip)
                              )}
                              {isAdmin && (
                                <button
                                  type="button"
                                  className="text-xs text-ink-600 underline hover:text-green-800"
                                  onClick={() =>
                                    setEditing({ slot: cell.slot, oppgave: row.skill.name, vakt: data.vakter[i].title })
                                  }
                                >
                                  Endre
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {data.oppgaver.length === 0 && (
                    <tr>
                      <td className="px-3 py-4 text-ink-600" colSpan={data.vakter.length + 1}>
                        Ingen oppgaver er lagt på vaktene ennå.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="!p-0">
            <div className="px-5 pb-1 pt-4">
              <h2 className="text-lg font-semibold text-green-900">Per leder</h2>
              <p className="text-xs text-ink-600">Hver leders vakter, med den lengste rekka først.</p>
            </div>
            <div className="overflow-x-auto px-2 pb-3">
              <table className="w-full border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th className={`${TH} ${STICKY} min-w-[11rem]`}>Leder</th>
                    {data.vakter.map((v) => (
                      <th key={v.id} className={`${TH} min-w-[6rem]`} title={v.full_title}>
                        <div className="text-sm text-green-900">{v.title}</div>
                        <div className="font-normal text-ink-600">{day(v.date)}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.leaders.map((l) => {
                    const tone = toneOf(l.longest_run, warn)
                    return (
                      <tr key={l.id} className={focus === l.id ? 'bg-green-700/5' : ''}>
                        <th className={`${STICKY} border-b border-cream-200 px-2 py-2 text-left font-medium text-ink-900`}>
                          <button
                            type="button"
                            className="text-left"
                            aria-pressed={focus === l.id}
                            onClick={() => setFocus(focus === l.id ? null : l.id)}
                          >
                            {l.name}
                            {l.me && <span className="ml-1 text-xs font-normal text-ink-600">(deg)</span>}
                          </button>
                          <div className="mt-1 flex flex-wrap items-center gap-1 font-normal">
                            <Badge tone={tone === 'over' ? 'critical' : tone === 'warn' ? 'warning' : 'neutral'}>
                              {l.longest_run} på rad
                            </Badge>
                            {l.longest_span && <span className="text-xs text-ink-600">{l.longest_span}</span>}
                            {l.doubled.length > 0 && <Badge tone="warning">to oppgaver {l.doubled.join(', ')}</Badge>}
                          </div>
                        </th>
                        {l.cells.map((c) => (
                          <td key={c.shift} className="border-b border-cream-200 px-1 py-1.5 align-top">
                            {c.oppgaver.length > 0 && (
                              <div className={`rounded-md px-1.5 py-1 text-xs ${CHIP[toneOf(c.run, warn)]}`}>
                                {c.oppgaver.join(', ')}
                              </div>
                            )}
                          </td>
                        ))}
                      </tr>
                    )
                  })}
                  {data.leaders.length === 0 && (
                    <tr>
                      <td className="px-3 py-4 text-ink-600" colSpan={data.vakter.length + 1}>
                        Ingen ledere er satt ennå.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {editing && editingCell && (
        <Drawer title={`${editing.oppgave} – ${editing.vakt}`} onClose={() => setEditing(null)}>
          <p className="mb-2 text-sm text-ink-600">
            Hvem leder denne oppgaven på denne vakten? Endringer lagres med en gang. Listen viser ledere, admin og eiere; gi
            rollen under Oppsett → Roller.
          </p>
          <SlotLeaders
            leaders={editingCell.leaders.map((l) => ({ id: l.id }) as User)}
            users={users.filter((u) => mayLead.has(u.id) || editingCell.leaders.some((l) => l.id === u.id))}
            busy={busy}
            onChange={(ids) => setLeaders(editing.slot, ids)}
          />
        </Drawer>
      )}
    </div>
  )
}
