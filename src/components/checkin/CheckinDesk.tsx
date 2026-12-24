import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../../api/client'
import type { ArrivalVakt, User } from '../../types'
import { displayName } from '../../utils/names'
import { ErrorText } from '../ui'
import Arrivals from '../Arrivals'
import ArrivalProgress from './ArrivalProgress'
import FindPerson from './FindPerson'
import { currentVakt } from './current'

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
    api.users(rehearsal).then(setUsers).catch(() => {})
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

  const current = vakter ? (vakter.find((v) => v.shift === picked) ?? currentVakt(vakter)) : undefined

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
        <FindPerson
          users={users}
          vakt={current}
          vakter={vakter}
          failed={vakter === null && loadError !== ''}
          busyUserId={busyUserId}
          onCheckin={checkIn}
        />
      </div>
      <div className="lg:sticky lg:top-0 lg:max-h-screen lg:overflow-y-auto">
        <Arrivals vakter={vakter} current={current?.shift} onPick={setPicked} />
      </div>
    </div>
  )
}
