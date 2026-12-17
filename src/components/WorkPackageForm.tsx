import { useState } from 'react'
import { api, ApiError } from '../api/client'
import type { Shift, Skill, WorkPackage } from '../types'
import { eventDayLabel } from '../utils/dates'
import { Button, ErrorText, Input, Label, Select } from './ui'

const time = (t: string) => t.slice(0, 5)

// 24-hour HH:MM as a text field, like the vakt times (see Vakter.tsx): the native time input follows the
// browser's language, not ours.
const validTime = (text: string) => {
  const match = text.trim().match(/^(\d{1,2}):(\d{2})$/)
  return !!match && Number(match[1]) <= 23 && Number(match[2]) <= 59
}

// Making or changing an arbeidspakke. A leader can only choose an oppgave they lead (`allowedSkills`); staff can
// also make one for the whole vakt. Tasks are typed one per line when making it, and handled on the card afterwards.
export default function WorkPackageForm({
  pkg,
  shifts,
  skills,
  allowedSkills,
  leaders,
  areas,
  defaultShift,
  onSaved,
  onCancel,
}: {
  pkg: WorkPackage | null
  shifts: Shift[]
  skills: Skill[]
  /** Which oppgaver may be chosen; null = any, and «hele vakten» too. */
  allowedSkills: Set<number> | null
  leaders: { id: number; name: string }[]
  areas: string[]
  defaultShift: number | null
  onSaved: (pkg: WorkPackage) => void
  onCancel: () => void
}) {
  const [title, setTitle] = useState(pkg?.title ?? '')
  const [area, setArea] = useState(pkg?.area ?? '')
  const [skill, setSkill] = useState<string>(pkg ? (pkg.skill ? String(pkg.skill) : '') : allowedSkills ? '' : '')
  const [picked, setPicked] = useState<Set<number>>(new Set(pkg ? pkg.shifts.map((s) => s.id) : defaultShift ? [defaultShift] : []))
  const [owner, setOwner] = useState(pkg?.owner ? String(pkg.owner.id) : '')
  const [due, setDue] = useState(pkg?.due_time ? time(pkg.due_time) : '')
  const [description, setDescription] = useState(pkg?.description ?? '')
  const [tasks, setTasks] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const options = skills.filter((s) => !s.is_flexible && (allowedSkills === null || allowedSkills.has(s.id)))
  const toggle = (id: number) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const save = async () => {
    setError('')
    if (!title.trim()) return setError('Gi arbeidspakken en tittel.')
    if (picked.size === 0) return setError('Velg minst én vakt.')
    if (allowedSkills !== null && !skill) return setError('Velg hvilken oppgave den hører til.')
    if (due.trim() && !validTime(due)) return setError('Klokkeslettet må være på formatet TT:MM, f.eks. 12:00.')
    const body = {
      shift_ids: [...picked],
      skill: skill ? Number(skill) : null,
      area: area.trim(),
      title: title.trim(),
      description: description.trim(),
      owner: owner ? Number(owner) : null,
      due_time: due.trim() ? due.trim() : null,
    }
    setSaving(true)
    try {
      if (pkg) {
        onSaved(await api.updateWorkPackage(pkg.id, body))
      } else {
        const lines = tasks
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
        onSaved(await api.createWorkPackage({ ...body, tasks: lines }))
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Kunne ikke lagre.' : 'Kunne ikke lagre.')
      setSaving(false)
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <div>
        <Label>Tittel</Label>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="F.eks. Opprigg av matservering" autoFocus />
      </div>

      <div>
        <Label>Overområde</Label>
        <Input value={area} onChange={(e) => setArea(e.target.value)} list="work-areas" placeholder="F.eks. Garderoben (valgfritt)" />
        <datalist id="work-areas">
          {areas.map((a) => (
            <option key={a} value={a} />
          ))}
        </datalist>
        <p className="mt-1 text-xs text-ink-400">Samler pakker som hører sammen i listen.</p>
      </div>

      <div>
        <Label>Oppgave</Label>
        <Select value={skill} onChange={(e) => setSkill(e.target.value)}>
          {allowedSkills === null ? <option value="">Hele vakten (ingen bestemt oppgave)</option> : <option value="">Velg oppgave</option>}
          {options.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <p className="mt-1 text-xs text-ink-400">De som er på denne oppgaven gjør jobben, og lederen deres følger den opp.</p>
      </div>

      <div>
        <Label>Vakter</Label>
        <div className="flex max-h-56 flex-col gap-1 overflow-y-auto rounded-lg border border-cream-200 p-2">
          {shifts.map((s) => (
            <label key={s.id} className="flex items-center gap-2 text-sm text-ink-900">
              <input type="checkbox" checked={picked.has(s.id)} onChange={() => toggle(s.id)} />
              <span className="font-medium">{s.title}</span>
              <span className="text-xs text-ink-600">
                {eventDayLabel(s.date)} · {time(s.start_time)}–{time(s.end_time)}
              </span>
            </label>
          ))}
        </div>
        <p className="mt-1 text-xs text-ink-400">Kan gå over flere vakter, også forberedelsesdager. Én pakke med én liste deloppgaver.</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Ansvarlig</Label>
          <Select value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">Lederne på oppgaven</option>
            {leaders.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Ferdig innen</Label>
          <Input value={due} onChange={(e) => setDue(e.target.value)} placeholder="TT:MM (valgfritt)" inputMode="numeric" />
        </div>
      </div>
      <p className="-mt-2 text-xs text-ink-400">Klokkeslettet gjelder siste vakts dag. Uten klokkeslett: når siste vakt er over.</p>

      <div>
        <Label>Beskrivelse</Label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          maxLength={1000}
          className="w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none"
          placeholder="Valgfritt: hva det handler om og hva som trengs"
        />
      </div>

      {!pkg && (
        <div>
          <Label>Deloppgaver</Label>
          <textarea
            value={tasks}
            onChange={(e) => setTasks(e.target.value)}
            rows={5}
            className="w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none"
            placeholder={'Én per linje, i rekkefølge:\nSette ut bord\nSette ut stoler\nDekke bord'}
          />
          <p className="mt-1 text-xs text-ink-400">Instruksjoner og flere kan legges til på pakken etterpå.</p>
        </div>
      )}

      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? 'Lagrer …' : pkg ? 'Lagre' : 'Lag arbeidspakke'}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
          Avbryt
        </Button>
      </div>
    </form>
  )
}
