import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../../api/client'
import type { ArrivalVakt, User } from '../../types'
import { displayName } from '../../utils/names'
import { Button, ErrorText } from '../ui'
import Arrivals from '../Arrivals'
import ArrivalProgress from './ArrivalProgress'
import FindPerson from './FindPerson'
import { currentVakt, isOpen } from './current'

const REFRESH_MS = 30_000

// The desk at the door: the current vakt and the search on the left, today's vakter on the right.
export default function CheckinDesk({ eventId, rehearsal }: { eventId: number; rehearsal: boolean }) {
  const [users, setUsers] = useState<User[]>([])
  const [vakter, setVakter] = useState<ArrivalVakt[] | null>(null)
  const [loadError, setLoadError] = useState('')
  // A vakt picked on the right. Without one the clock decides.
  const [picked, setPicked] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busyUserId, setBusyUserId] = useState<number | null>(null)

  useEffect(() => {
    api.doorPeople(rehearsal).then(setUsers).catch(() => {})
  }, [rehearsal])

  const load = useCallback(
    () =>
      api
        .arrivals(eventId)
        .then((data) => {
          setVakter(data.vakter)
          setLoadError('')
        })
        .catch((err) => setLoadError(err instanceof ApiError ? err.message : 'Kunne ikke laste oppmøtet.')),
    [eventId],
  )

  // People also check themselves in with the app, so look again regularly.
  useEffect(() => {
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])

  const checkIn = async (userId: number, shiftId?: number) => {
    setBusyUserId(userId)
    setError('')
    setMessage('')
    try {
      const result = await api.checkinByUserId(eventId, userId, shiftId)
      setMessage(`${displayName(result.user)}: ${result.message}`)
      await load()
      return true
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke sjekke inn.')
      return false
    } finally {
      setBusyUserId(null)
    }
  }

  const byClock = vakter ? currentVakt(vakter) : undefined
  const current = vakter?.find((v) => v.shift === picked) ?? byClock
  // Going back to the clock's own vakt lets the clock move the desk on again.
  const pick = (shiftId: number) => setPicked(shiftId === byClock?.shift ? null : shiftId)
  // Vakter overlap: somebody can be late for one while the next is already arriving.
  const alsoOpen = (vakter ?? []).filter((v) => v.shift !== current?.shift && isOpen(v) && v.missing.length > 0)

  return (
    <div className="mb-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,17rem)]">
      <div className="flex min-w-0 flex-col gap-4">
        <ErrorText>{error || loadError}</ErrorText>
        {message && (
          <p role="status" className="rounded-lg bg-white px-3 py-2 text-sm font-medium text-green-800">
            {message}
          </p>
        )}
        {current && <ArrivalProgress key={current.shift} vakt={current} />}
        {alsoOpen.map((v) => (
          <div
            key={v.shift}
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gold-500 bg-white px-4 py-3"
          >
            <p className="text-sm text-ink-900">
              <span className="font-semibold">{v.title}</span> er også åpen for innsjekk, og {v.missing.length} mangler.
            </p>
            <Button variant="secondary" className="whitespace-nowrap" onClick={() => pick(v.shift)}>
              Bytt til den vakta
            </Button>
          </div>
        ))}
        <FindPerson
          users={users}
          vakt={current}
          vakter={vakter}
          failed={vakter === null && loadError !== ''}
          busyUserId={busyUserId}
          onCheckin={checkIn}
          onSwitch={pick}
        />
      </div>
      <div className="lg:sticky lg:top-0 lg:max-h-screen lg:overflow-y-auto">
        <Arrivals vakter={vakter} current={current?.shift} onPick={pick} />
      </div>
    </div>
  )
}
