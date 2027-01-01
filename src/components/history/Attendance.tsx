import { Fragment, useEffect, useMemo, useState } from 'react'
import { useEvents } from '../../context/EventContext'
import { api, ApiError } from '../../api/client'
import type { AttendanceDay, AttendancePerson, AttendanceStatus } from '../../types'
import PersonLink from '../PersonLink'
import { Badge, Button, Card, ErrorText, Input, SearchInput } from '../ui'
import { canRunEvent } from '../../utils/roles'

const STATUS: Record<AttendanceStatus, { label: string; tone: 'success' | 'critical' | 'neutral' | 'warning' }> = {
  attended: { label: 'Møtt', tone: 'success' },
  walk_in: { label: 'Møtt uten påmelding', tone: 'neutral' },
  no_show: { label: 'Uteblitt', tone: 'critical' },
  excused: { label: 'Unntatt', tone: 'neutral' },
  upcoming: { label: 'Kommende', tone: 'neutral' },
}

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('no-NO', { weekday: 'long', day: 'numeric', month: 'long' })

// «uteblitt» and «unntatt» are what somebody has to look at; the rest is folded away.
const isAbsence = (p: AttendancePerson) => p.status === 'no_show' || p.status === 'excused'

// Attendance so far, newest day first. This is the record behind "uteblitt" in
// Standing. Check-in is expected every day, so a past signup with no check-in is
// an absence -- unless an admin excuses it (one person, or every absentee that
// day at once), e.g. a late sick call. Excused absences don't count against
// anyone. What is still to come is left out: it is not history yet.
export default function Attendance() {
  const { selectedEvent } = useEvents()
  const isAdmin = canRunEvent(selectedEvent?.viewer_role)

  const [days, setDays] = useState<AttendanceDay[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  // The days where those who came are shown too.
  const [open, setOpen] = useState<string[]>([])
  const [search, setSearch] = useState('')

  // Which person-day's excuse note box is open (key = `${date}-${user}`).
  const [excusing, setExcusing] = useState<string | null>(null)
  const [excuseNote, setExcuseNote] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const load = () => {
    if (!selectedEvent || !isAdmin) return
    setLoading(true)
    setError('')
    api
      .eventAttendance(selectedEvent.id)
      .then((res) => setDays([...res.days].reverse())) // newest first
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Kunne ikke laste oppmøte.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [selectedEvent, isAdmin])

  const totals = useMemo(
    () => ({
      noShows: days.reduce((n, d) => n + d.no_shows, 0),
      excused: days.reduce((n, d) => n + d.excused, 0),
    }),
    [days],
  )

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!isAdmin) return <p className="text-ink-600">Kun eier, admin og koordinator har tilgang til oppmøtet.</p>

  const today = new Date().toLocaleDateString('sv-SE')
  const term = search.trim().toLowerCase()
  const found = (p: AttendancePerson) => `${p.user_name} ${p.user_email}`.toLowerCase().includes(term)
  const past = days.filter((d) => d.date <= today)
  const shown = term ? past.filter((d) => d.people.some((p) => p.status !== 'upcoming' && found(p))) : past

  // Apply an excuse/un-excuse to the list in place (no reload, so the page
  // doesn't jump): `userId` undefined = every current absentee that day,
  // otherwise that person on that vakt.
  const applyLocally = (
    date: string,
    userId: number | undefined,
    shift: number | null,
    to: 'excused' | 'no_show',
    note = '',
  ) => {
    setDays((prev) =>
      prev.map((d) => {
        if (d.date !== date) return d
        const from = to === 'excused' ? 'no_show' : 'excused'
        const people = d.people.map((p) =>
          p.status === from && (userId === undefined || (p.user === userId && p.shift === shift))
            ? { ...p, status: to, excuse_note: to === 'excused' ? note : '' }
            : p,
        )
        return {
          ...d,
          people,
          no_shows: people.filter((p) => p.status === 'no_show').length,
          excused: people.filter((p) => p.status === 'excused').length,
        }
      }),
    )
  }

  const run = async (key: string, action: () => Promise<unknown>, onDone: () => void, failure: string) => {
    setBusy(key)
    setError('')
    try {
      await action()
      onDone()
      setExcusing(null)
      setExcuseNote('')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : failure)
    } finally {
      setBusy(null)
    }
  }

  const excuseOne = (date: string, userId: number, shift: number | null) =>
    run(
      `${date}-${shift}-${userId}`,
      () =>
        api.excuseAbsence(selectedEvent.id, {
          date,
          user_id: userId,
          shift: shift ?? undefined,
          note: excuseNote.trim(),
        }),
      () => applyLocally(date, userId, shift, 'excused', excuseNote.trim()),
      'Kunne ikke unnta fraværet.',
    )

  const unexcuse = (date: string, userId: number, shift: number | null) =>
    run(
      `${date}-${shift}-${userId}`,
      () => api.unexcuseAbsence(selectedEvent.id, userId, date, shift ?? undefined),
      () => applyLocally(date, userId, shift, 'no_show'),
      'Kunne ikke fjerne unntaket.',
    )

  const excuseAll = (day: AttendanceDay) => {
    if (!confirm(`Unnta alle ${day.no_shows} som uteble ${formatDate(day.date)}? De teller da ikke mot standing.`)) return
    run(
      `${day.date}-all`,
      () => api.excuseAbsence(selectedEvent.id, { date: day.date, all: true }),
      () => applyLocally(day.date, undefined, null, 'excused'),
      'Kunne ikke unnta fraværet.',
    )
  }

  return (
    <div>
      <div className="mb-4">
        <ErrorText>{error}</ErrorText>
      </div>

      {loading ? (
        <p className="text-ink-600">Laster …</p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <p className="text-sm text-ink-600">
              {totals.noShows} uteblitt totalt
              {totals.excused > 0 ? ` · ${totals.excused} unntatt` : ''}
            </p>
            <div className="w-64">
              <SearchInput aria-label="Søk frivillig" placeholder="Søk frivillig …" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>

          {shown.length === 0 ? (
            <Card>
              <p className="text-ink-600">{term ? 'Ingen treff.' : 'Ingen dager å vise ennå.'}</p>
            </Card>
          ) : (
            <div className="flex flex-col gap-4">
              {shown.map((day) => {
                const happened = day.people.filter((p) => p.status !== 'upcoming')
                const all = term !== '' || open.includes(day.date)
                const listed = happened.filter((p) => (term ? found(p) : all || isAbsence(p)))
                const folded = happened.length - happened.filter(isAbsence).length
                return (
                <Card key={day.date}>
                  <p className="font-medium capitalize text-ink-900">
                    {formatDate(day.date)}{' '}
                    <span className="text-sm font-normal normal-case text-ink-600">
                      {day.signed_up} påmeldinger · {day.checked_in} møtt
                      {day.no_shows > 0 ? ` · ${day.no_shows} uteblitt` : ''}
                      {day.excused > 0 ? ` · ${day.excused} unntatt` : ''}
                    </span>
                  </p>
                  {day.checked_in === 0 && day.no_shows > 0 && (
                    <p className="mt-1 text-sm text-gold-600">
                      Ingen sjekket inn denne dagen — alle påmeldte står som uteblitt. Ble innsjekk ikke brukt, kan du
                      unnta dem alle.
                    </p>
                  )}
                  {day.no_shows > 1 && (
                    <Button
                      variant="secondary"
                      className="mt-2"
                      disabled={busy === `${day.date}-all`}
                      onClick={() => excuseAll(day)}
                    >
                      Unnta alle uteblitte
                    </Button>
                  )}
                  <div className="mt-3 flex flex-col gap-1">
                    {listed
                      .sort((x, y) => (x.shift_title ?? '').localeCompare(y.shift_title ?? '', 'no', { numeric: true }))
                      .map((p, index, people) => {
                        const key = `${day.date}-${p.shift}-${p.user}`
                        return (
                          <Fragment key={key}>
                          {(index === 0 || people[index - 1].shift !== p.shift) && (
                            <h3 className="mt-2 text-xs font-semibold uppercase tracking-wide text-ink-600">
                              {p.shift_title ?? 'Uten vakt'}
                            </h3>
                          )}
                          <div className="rounded-lg bg-cream-100 px-3 py-2">
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <PersonLink id={p.user} name={p.user_name || p.user_email} className="text-sm font-medium text-ink-900" />
                                {(p.assigned || p.oppgaver.length > 0) && (
                                  <span className="ml-2 text-xs text-ink-600">{p.assigned ?? p.oppgaver.join(', ')}</span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
                                {p.status === 'no_show' && (
                                  <Button
                                    variant="secondary"
                                    disabled={busy === key}
                                    onClick={() => {
                                      setExcusing(excusing === key ? null : key)
                                      setExcuseNote('')
                                    }}
                                  >
                                    Unnta
                                  </Button>
                                )}
                                {p.status === 'excused' && (
                                  <Button variant="danger" disabled={busy === key} onClick={() => unexcuse(day.date, p.user, p.shift)}>
                                    Fjern unntak
                                  </Button>
                                )}
                              </div>
                            </div>
                            {p.status === 'excused' && p.excuse_note && (
                              <p className="mt-1 text-sm italic text-ink-600">«{p.excuse_note}»</p>
                            )}
                            {excusing === key && (
                              <div className="mt-2 flex gap-2">
                                <Input
                                  value={excuseNote}
                                  onChange={(e) => setExcuseNote(e.target.value)}
                                  maxLength={300}
                                  placeholder="Valgfritt: hvorfor? (f.eks. syk, ringte)"
                                />
                                <Button disabled={busy === key} onClick={() => excuseOne(day.date, p.user, p.shift)}>
                                  Lagre
                                </Button>
                              </div>
                            )}
                          </div>
                          </Fragment>
                        )
                      })}
                  </div>
                  {!term && folded > 0 && (
                    <button
                      type="button"
                      className="mt-2 text-sm text-green-800 underline-offset-2 hover:underline"
                      aria-expanded={all}
                      onClick={() => setOpen((o) => (all ? o.filter((d) => d !== day.date) : [...o, day.date]))}
                    >
                      {all ? 'Skjul de som møtte' : `Vis de som møtte (${folded})`}
                    </button>
                  )}
                </Card>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
