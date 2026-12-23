import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { DrivePerson, DriveRun } from '../../types'
import { displayToIsoDate, isoToDisplayDate } from '../../utils/dates'
import { Button, ErrorText, Input, Label, Select } from '../ui'
import { useUnsavedChanges } from '../unsaved'
import { message } from './shared'

// Making or changing a kjøreliste: the day, the vehicle and who is on it. Stops are handled on the card.
export default function RunForm({
  eventId,
  run,
  defaultDate,
  onSaved,
  onCancel,
}: {
  eventId: number
  run: DriveRun | null
  defaultDate: string
  onSaved: (run: DriveRun) => void
  onCancel: () => void
}) {
  const start = {
    date: isoToDisplayDate(run?.date ?? defaultDate),
    title: run?.title ?? '',
    vehicle: run?.vehicle ?? '',
    note: run?.note ?? '',
    driver: run?.driver ? String(run.driver.id) : '',
    helpers: run?.helpers.map((h) => h.id) ?? [],
  }
  const [date, setDate] = useState(start.date)
  const [title, setTitle] = useState(start.title)
  const [vehicle, setVehicle] = useState(start.vehicle)
  const [note, setNote] = useState(start.note)
  const [driver, setDriver] = useState(start.driver)
  const [helpers, setHelpers] = useState<number[]>(start.helpers)
  const [people, setPeople] = useState<DrivePerson[] | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useUnsavedChanges(JSON.stringify({ date, title, vehicle, note, driver, helpers }) !== JSON.stringify(start))

  const iso = displayToIsoDate(date)
  useEffect(() => {
    if (!iso) return
    let stale = false
    api
      .drivePeople(eventId, iso)
      .then((list) => !stale && setPeople(list))
      .catch((err) => !stale && setError(message(err, 'Kunne ikke hente listen over folk.')))
    return () => {
      stale = true
    }
  }, [eventId, iso])

  const label = (p: DrivePerson) =>
    p.name + (p.leader ? ' (leder)' : '') + (p.vakter.length > 0 ? ` · på ${p.vakter.join(', ')}` : '')
  const name = (id: number) =>
    people?.find((p) => p.id === id)?.name ?? run?.helpers.find((h) => h.id === id)?.name ?? (run?.driver?.id === id ? run.driver.name : 'Ukjent')
  // Whoever is on it already stays in the list, also if they are not offered for this day.
  const driverMissing = driver && people && !people.some((p) => String(p.id) === driver)

  const save = async () => {
    setError('')
    if (!iso) return setError('Datoen må være på formatet DD.MM.ÅÅÅÅ.')
    if (!title.trim()) return setError('Gi kjørelisten et navn.')
    const body = {
      date: iso,
      title: title.trim(),
      vehicle: vehicle.trim(),
      note: note.trim(),
      driver: driver ? Number(driver) : null,
      helpers: helpers.filter((id) => String(id) !== driver),
    }
    setSaving(true)
    try {
      onSaved(run ? await api.updateDriveRun(run.id, body) : await api.createDriveRun(eventId, body))
    } catch (err) {
      setError(message(err, 'Kunne ikke lagre kjørelisten.'))
      setSaving(false)
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div>
        <Label>Navn</Label>
        <Input aria-label="Navn" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="F.eks. Henting formiddag" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Dato</Label>
          <Input aria-label="Dato" value={date} onChange={(e) => setDate(e.target.value)} placeholder="DD.MM.ÅÅÅÅ" />
        </div>
        <div>
          <Label>Kjøretøy</Label>
          <Input aria-label="Kjøretøy" value={vehicle} onChange={(e) => setVehicle(e.target.value)} placeholder="F.eks. Varebil" />
        </div>
      </div>
      <div>
        <Label>Sjåfør</Label>
        <Select aria-label="Sjåfør" value={driver} onChange={(e) => setDriver(e.target.value)}>
          <option value="">Ingen ennå</option>
          {driverMissing && <option value={driver}>{name(Number(driver))}</option>}
          {people?.map((p) => (
            <option key={p.id} value={p.id}>
              {label(p)}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label>Medhjelpere</Label>
        {helpers.length > 0 && (
          <ul className="mb-2 flex flex-wrap gap-2">
            {helpers.map((id) => (
              <li key={id} className="flex items-center gap-1 rounded-full bg-cream-200 px-3 py-1 text-sm">
                {name(id)}
                <button type="button" aria-label={`Ta bort ${name(id)}`} onClick={() => setHelpers(helpers.filter((h) => h !== id))}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
        <Select aria-label="Legg til medhjelper" value="" onChange={(e) => e.target.value && setHelpers([...helpers, Number(e.target.value)])}>
          <option value="">Legg til …</option>
          {people
            ?.filter((p) => !helpers.includes(p.id) && String(p.id) !== driver)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {label(p)}
              </option>
            ))}
        </Select>
      </div>
      <div>
        <Label>Merknad</Label>
        <textarea
          aria-label="Merknad"
          className="w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none"
          rows={3}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="F.eks. hvor nøkkelen til bilen ligger"
        />
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {run ? 'Lagre' : 'Lag kjøreliste'}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Avbryt
        </Button>
      </div>
    </form>
  )
}
