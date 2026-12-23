import { useState } from 'react'
import { api } from '../../api/client'
import type { DriveRun, DriveStop, DriveStopKind } from '../../types'
import { Button, ErrorText, Input, Label, Select } from '../ui'
import { useUnsavedChanges } from '../unsaved'
import { KIND_LABEL, message, validTime } from './shared'

export default function StopForm({
  runId,
  stop,
  onSaved,
  onCancel,
}: {
  runId: number
  stop: DriveStop | null
  onSaved: (run?: DriveRun) => void
  onCancel: () => void
}) {
  const start = {
    kind: (stop?.kind ?? 'pickup') as DriveStopKind,
    from: stop?.time_from?.slice(0, 5) ?? '',
    to: stop?.time_to?.slice(0, 5) ?? '',
    place: stop?.place ?? '',
    address: stop?.address ?? '',
    contact: stop?.contact ?? '',
    load: stop?.load ?? '',
    cold: stop?.needs_cold ?? false,
  }
  const [values, setValues] = useState(start)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useUnsavedChanges(JSON.stringify(values) !== JSON.stringify(start))
  const set = (patch: Partial<typeof start>) => setValues((v) => ({ ...v, ...patch }))

  const save = async () => {
    setError('')
    if (!values.place.trim()) return setError('Skriv hvor stoppet er.')
    if ((values.from.trim() && !validTime(values.from)) || (values.to.trim() && !validTime(values.to)))
      return setError('Klokkeslett må være på formatet TT:MM, f.eks. 10:45.')
    const body = {
      kind: values.kind,
      time_from: values.from.trim() || null,
      time_to: values.to.trim() || null,
      place: values.place.trim(),
      address: values.address.trim(),
      contact: values.contact.trim(),
      load: values.load.trim(),
      needs_cold: values.cold,
    }
    setSaving(true)
    try {
      if (stop) {
        await api.updateDriveStop(stop.id, body)
        onSaved()
      } else onSaved(await api.addDriveStop(runId, body))
    } catch (err) {
      setError(message(err, 'Kunne ikke lagre stoppet.'))
      setSaving(false)
    }
  }

  const field = (label: string, key: 'from' | 'to' | 'place' | 'address' | 'contact' | 'load', placeholder: string) => (
    <div>
      <Label>{label}</Label>
      <Input aria-label={label} value={values[key]} onChange={(e) => set({ [key]: e.target.value })} placeholder={placeholder} />
    </div>
  )

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div>
        <Label>Type</Label>
        <Select aria-label="Type" value={values.kind} onChange={(e) => set({ kind: e.target.value as DriveStopKind })}>
          {Object.entries(KIND_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      {field('Hvor', 'place', 'F.eks. bakeriet på hjørnet')}
      {field('Adresse', 'address', 'Gate, nummer, poststed')}
      <div className="grid grid-cols-2 gap-3">
        {field('Fra kl.', 'from', 'TT:MM')}
        {field('Til kl.', 'to', 'TT:MM (valgfritt)')}
      </div>
      {field('Hva', 'load', 'F.eks. 2 paller, 30 kg')}
      {field('Kontaktperson', 'contact', 'Navn og telefon')}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={values.cold} onChange={(e) => set({ cold: e.target.checked })} />
        Må holdes kaldt
      </label>
      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {stop ? 'Lagre' : 'Legg til stopp'}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Avbryt
        </Button>
      </div>
    </form>
  )
}
