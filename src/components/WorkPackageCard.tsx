import { useState } from 'react'
import { api, ApiError } from '../api/client'
import type { Shift, WorkPackage, WorkTask } from '../types'
import { eventDayLabel } from '../utils/dates'
import ColourDot from './ColourDot'
import { Badge, Button, Card, Input, Select } from './ui'

const time = (t: string) => t.slice(0, 5)
const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message || fallback : fallback)

const STATUS = {
  open: { label: 'Åpen', tone: 'neutral' },
  in_progress: { label: 'Under arbeid', tone: 'warning' },
  done: { label: 'Ferdig', tone: 'success' },
} as const

// «Tor. 17. desember · Vakt 8 → Vakt 9»: where the package runs.
export const shiftsText = (pkg: WorkPackage) => {
  if (pkg.shifts.length === 0) return 'Ingen vakt'
  return `${eventDayLabel(pkg.shifts[0].date)} · ${pkg.shifts.map((s) => s.title).join(' → ')}`
}

// One arbeidspakke: what it is, who answers for it, how far it has come, and its tasks, which whoever may tick can
// tick off. A package can run over several vakter; carrying it on to the next one is adding a vakt.
export default function WorkPackageCard({
  pkg,
  shifts,
  onChanged,
  onDeleted,
  onEdit,
  onError,
}: {
  pkg: WorkPackage
  shifts: Shift[]
  onChanged: (pkg: WorkPackage) => void
  onDeleted: (id: number) => void
  onEdit: (pkg: WorkPackage) => void
  onError: (text: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [newTask, setNewTask] = useState('')
  const [busy, setBusy] = useState(false)
  const status = STATUS[pkg.status]
  const percent = pkg.task_count === 0 ? 0 : Math.round((pkg.done_count / pkg.task_count) * 100)
  const notOn = shifts.filter((s) => !pkg.shifts.some((p) => p.id === s.id))

  const run = async (action: () => Promise<unknown>, fallback: string) => {
    setBusy(true)
    onError('')
    try {
      await action()
      onChanged(await api.workPackage(pkg.id))
    } catch (err) {
      onError(message(err, fallback))
    } finally {
      setBusy(false)
    }
  }

  const tick = (task: WorkTask) => run(() => api.updateWorkTask(task.id, { done: !task.done }), 'Kunne ikke krysse av.')

  const addTask = () => {
    const title = newTask.trim()
    if (!title) return
    setNewTask('')
    return run(() => api.addWorkTask(pkg.id, title), 'Kunne ikke legge til.')
  }

  const move = (index: number, by: -1 | 1) => {
    const order = [...pkg.tasks]
    const target = index + by
    if (target < 0 || target >= order.length) return
    ;[order[index], order[target]] = [order[target], order[index]]
    return run(
      () => Promise.all(order.map((t, i) => (t.position !== i ? api.updateWorkTask(t.id, { position: i }) : null))),
      'Kunne ikke flytte.',
    )
  }

  const addShift = (id: string) => {
    if (!id) return
    return run(() => api.updateWorkPackage(pkg.id, { shift_ids: [...pkg.shifts.map((s) => s.id), Number(id)] }), 'Kunne ikke legge til vakten.')
  }

  const remove = async () => {
    if (!confirm(`Slette arbeidspakken «${pkg.title}» og alle deloppgavene?`)) return
    setBusy(true)
    onError('')
    try {
      await api.deleteWorkPackage(pkg.id)
      onDeleted(pkg.id)
    } catch (err) {
      onError(message(err, 'Kunne ikke slette.'))
      setBusy(false)
    }
  }

  return (
    <Card className="!p-4">
      <button
        type="button"
        className="flex w-full flex-wrap items-start justify-between gap-x-3 gap-y-1 text-left"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="min-w-0">
          <span className="block font-semibold text-green-900">{pkg.title}</span>
          <span className="block text-xs text-ink-600">
            {shiftsText(pkg)}
            {pkg.due_time && ` · ferdig innen ${time(pkg.due_time)}`}
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          {pkg.skill_name && (
            <Badge>
              <span className="inline-flex items-center gap-1">
                <ColourDot colour={pkg.skill_color} />
                {pkg.skill_name}
              </span>
            </Badge>
          )}
          {!pkg.skill_name && <Badge>Hele vakten</Badge>}
          {pkg.late && <Badge tone="critical">Forsinket</Badge>}
          {pkg.unowned && pkg.status !== 'done' && <Badge tone="warning">Uten ansvarlig</Badge>}
          <Badge tone={status.tone}>{status.label}</Badge>
        </span>
      </button>

      <div className="mt-2 flex items-center gap-3">
        <div className="h-1.5 flex-1 rounded-full bg-cream-200" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Fremdrift">
          <div className="h-1.5 rounded-full bg-green-700" style={{ width: `${percent}%` }} />
        </div>
        <span className="text-xs tabular-nums text-ink-600">
          {pkg.task_count === 0 ? 'Ingen deloppgaver' : `${pkg.done_count} av ${pkg.task_count}`}
        </span>
      </div>

      {open && (
        <div className="mt-3 border-t border-cream-200 pt-3">
          <p className="mb-2 text-xs text-ink-600">
            Ansvarlig: {pkg.responsible.length > 0 ? pkg.responsible.map((p) => p.name).join(', ') : 'ingen ennå'}
            {pkg.area && ` · ${pkg.area}`}
          </p>
          {pkg.description && <p className="mb-3 whitespace-pre-wrap text-sm text-ink-700">{pkg.description}</p>}

          <ul className="flex flex-col gap-1.5">
            {pkg.tasks.map((task, index) => (
              <li key={task.id} className="flex items-start gap-2 rounded-lg bg-cream-50 px-3 py-2">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={task.done}
                  disabled={busy || !pkg.can_tick}
                  onChange={() => tick(task)}
                  aria-label={`${task.title}: ${task.done ? 'ferdig' : 'ikke ferdig'}`}
                />
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm ${task.done ? 'text-ink-400 line-through' : 'text-ink-900'}`}>{task.title}</span>
                  {task.instructions && <span className="block whitespace-pre-wrap text-xs text-ink-600">{task.instructions}</span>}
                  {task.done && task.done_by_name && <span className="block text-xs text-ink-400">Krysset av av {task.done_by_name}</span>}
                </span>
                {pkg.can_edit && (
                  <span className="flex flex-shrink-0 gap-1">
                    <button type="button" className="px-1 text-xs text-ink-600 disabled:opacity-30" disabled={busy || index === 0} onClick={() => move(index, -1)} aria-label={`Flytt «${task.title}» opp`}>
                      ↑
                    </button>
                    <button type="button" className="px-1 text-xs text-ink-600 disabled:opacity-30" disabled={busy || index === pkg.tasks.length - 1} onClick={() => move(index, 1)} aria-label={`Flytt «${task.title}» ned`}>
                      ↓
                    </button>
                    <button
                      type="button"
                      className="px-1 text-xs text-red-600"
                      disabled={busy}
                      onClick={() => run(() => api.deleteWorkTask(task.id), 'Kunne ikke slette.')}
                      aria-label={`Slett «${task.title}»`}
                    >
                      Slett
                    </button>
                  </span>
                )}
              </li>
            ))}
            {pkg.tasks.length === 0 && <li className="text-sm text-ink-600">Ingen deloppgaver ennå.</li>}
          </ul>

          {pkg.can_edit && (
            <>
              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  addTask()
                }}
              >
                <Input aria-label="Ny deloppgave" placeholder="Ny deloppgave, f.eks. Sette ut bord" value={newTask} onChange={(e) => setNewTask(e.target.value)} />
                <Button type="submit" disabled={busy || !newTask.trim()} className="!py-2 !text-xs whitespace-nowrap">
                  Legg til
                </Button>
              </form>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button variant="secondary" className="!px-3 !py-1.5 !text-xs" onClick={() => onEdit(pkg)}>
                  Rediger
                </Button>
                {notOn.length > 0 && (
                  <Select aria-label="Legg til en vakt" value="" disabled={busy} onChange={(e) => addShift(e.target.value)} className="!w-auto !py-1 !text-xs">
                    <option value="">Overfør til en vakt …</option>
                    {notOn.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} · {eventDayLabel(s.date)}
                      </option>
                    ))}
                  </Select>
                )}
                <Button variant="danger" className="!px-3 !py-1.5 !text-xs" disabled={busy} onClick={remove}>
                  Slett pakken
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </Card>
  )
}
