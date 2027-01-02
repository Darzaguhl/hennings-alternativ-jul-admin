import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEvents } from '../context/EventContext'
import { api, ApiError } from '../api/client'
import type { Priority, Profile, Staffing, StaffingStandard } from '../types'
import ColourDot from './ColourDot'
import { Badge, Button, Card, ErrorText, Select } from './ui'
import { PRIORITY_LABEL, PRIORITY_ORDER, PROFILE_LABEL, priorityTone } from '../utils/staffing'
import { hasAdminAccess } from '../utils/roles'

const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message || fallback : fallback)

const PROFILES: Profile[] = ['low', 'medium', 'high']

// One oppgave on one profile, as typed. Numbers are text while they are being edited.
interface Row {
  minimum: string
  target: string
  // '' = the oppgave's own priority.
  priority: Priority | ''
}

const key = (profile: Profile, skill: number) => `${profile}:${skill}`
const number = (text: string) => Math.max(0, Math.floor(Number(text) || 0))

// What each oppgave needs on a vakt: the fewest people it can still function on and the number wanted. Where the
// event uses profiles, that is set for each of Lav, Middels and Høy, with the priority; a vakt gets its profile under
// Vakter. Otherwise there is one set of numbers, kept as the Middels rows.
export default function StaffingProfiles({ shown }: { shown: boolean }) {
  const { selectedEvent } = useEvents()
  const eventId = selectedEvent?.id
  const [data, setData] = useState<Staffing | null>(null)
  const [rows, setRows] = useState<Record<string, Row>>({})
  const [chosen, setProfile] = useState<Profile>('medium')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const accept = useCallback((d: Staffing) => {
    setData(d)
    const next: Record<string, Row> = {}
    for (const std of d.standards) {
      next[key(std.profile, std.skill)] = {
        minimum: String(std.minimum),
        target: String(std.target),
        priority: std.priority ?? '',
      }
    }
    setRows(next)
  }, [])

  useEffect(() => {
    if (eventId === undefined) return
    api.staffing(eventId).then(accept).catch((err) => setError(message(err, 'Kunne ikke laste.')))
  }, [eventId, accept])

  // The oppgaver can be changed in the other part of the page, so their names and priorities are fetched again on
  // coming here. What is typed in the table stays.
  useEffect(() => {
    if (shown && eventId !== undefined) api.staffing(eventId).then(setData).catch(() => {})
  }, [shown, eventId])

  const skills = useMemo(() => {
    if (!data) return []
    const rank = (p: Priority) => PRIORITY_ORDER.indexOf(p)
    return [...data.skills].sort(
      (a, b) => rank(a.priority) - rank(b.priority) || a.rank - b.rank || a.name.localeCompare(b.name, 'nb'),
    )
  }, [data])

  if (!selectedEvent) return <p className="text-ink-600">Velg et arrangement først.</p>
  if (!data) return error ? <ErrorText>{error}</ErrorText> : <p className="text-ink-600">Laster …</p>

  const canEdit = data.can_edit
  const byVakt = selectedEvent.use_staffing_profiles
  const profile: Profile = byVakt ? chosen : 'medium'
  const profiles: Profile[] = byVakt ? PROFILES : ['medium']
  const onProfile = byVakt ? ` på ${PROFILE_LABEL[profile]}` : ''
  const priorityColumn = byVakt ? '' : 'hidden sm:table-cell'
  const get = (p: Profile, skill: number): Row => rows[key(p, skill)] ?? { minimum: '', target: '', priority: '' }
  const set = (p: Profile, skill: number, change: Partial<Row>) => {
    setSaved(false)
    setRows((prev) => ({ ...prev, [key(p, skill)]: { ...get(p, skill), ...change } }))
  }

  // The wanted number is never counted as lower than the minimum, as the server does.
  const total = (p: Profile, field: 'minimum' | 'target') =>
    skills.reduce((sum, s) => {
      const row = get(p, s.id)
      return sum + (field === 'minimum' ? number(row.minimum) : Math.max(number(row.target), number(row.minimum)))
    }, 0)

  // Nothing typed for an oppgave on this profile means no requirement, so it isn't saved.
  const filled = (p: Profile) => skills.filter((s) => get(p, s.id).minimum !== '' || get(p, s.id).target !== '')
  const wrong = (p: Profile) => filled(p).filter((s) => number(get(p, s.id).target) < number(get(p, s.id).minimum))

  const save = async () => {
    if (eventId === undefined) return
    setError('')
    setSaved(false)
    setSaving(true)
    try {
      const standards: StaffingStandard[] = profiles.flatMap((p) =>
        filled(p).map((s) => {
          const row = get(p, s.id)
          const minimum = number(row.minimum)
          return {
            profile: p,
            skill: s.id,
            minimum,
            target: Math.max(number(row.target), minimum),
            priority: row.priority || null,
          }
        }),
      )
      accept(await api.saveStaffing(eventId, standards))
      setSaved(true)
    } catch (err) {
      setError(message(err, 'Kunne ikke lagre.'))
    } finally {
      setSaving(false)
    }
  }

  const input = 'w-16 rounded-md border border-cream-300 bg-white px-2 py-1 text-right text-sm disabled:bg-cream-100'

  return (
    <div>
      <ErrorText>{error}</ErrorText>

      <p className="mb-3 text-sm text-ink-600">
        {byVakt ? (
          <>
            Hver vakt er <strong>Lav</strong>, <strong>Middels</strong> eller <strong>Høy</strong> (velges under Vakter).
            Her står hvor mange hver oppgave trenger på hver av dem.
          </>
        ) : (
          'Hvor mange hver oppgave trenger på en vakt. Tallene gjelder alle vakter.'
        )}
      </p>
      <details className="mb-4 text-sm text-ink-600">
        <summary className="cursor-pointer font-semibold text-ink-900">Slik virker bemanningen</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <strong>Minimum</strong> er det færreste oppgaven kan fungere med. <strong>Mål</strong> er det ønskede
            antallet.
          </li>
          <li>
            <strong>Prioritet</strong> sier hva som kan stå igjen på minimum og hva som må dekkes først. En vakt som
            mangler folk i en kritisk oppgave vises som «mangler kritisk».
          </li>
          <li>
            {byVakt
              ? '«Som oppgaven» bruker prioriteten som er satt på selve oppgaven.'
              : 'Prioriteten settes på selve oppgaven, under «Oppgavene».'}
          </li>
          <li>Et tall satt for en enkelt vakt (under Planlegging, «Endre antall») går foran minimum her.</li>
          {hasAdminAccess(selectedEvent.viewer_role) && !byVakt && (
            <li>
              Trenger rolige og travle vakter ulike tall?{' '}
              <Link to="/arrangement?del=generelt" className="underline">
                Slå det på under Oppsett
              </Link>
              .
            </li>
          )}
        </ul>
      </details>

      {byVakt && (
        <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Profil">
          {PROFILES.map((p) => (
            <button
              key={p}
              role="tab"
              aria-selected={profile === p}
              onClick={() => setProfile(p)}
              className={`rounded-lg border px-4 py-1.5 text-sm font-semibold ${
                profile === p ? 'border-green-700 bg-green-700 text-white' : 'border-cream-300 bg-white text-ink-700'
              }`}
            >
              {PROFILE_LABEL[p]}
              <span className="ml-2 text-xs font-normal opacity-80">
                {total(p, 'minimum')} / {total(p, 'target')}
              </span>
            </button>
          ))}
        </div>
      )}

      <Card className="overflow-x-auto !p-0">
        <table className={`w-full text-sm ${byVakt ? 'min-w-[34rem]' : ''}`}>
          <thead>
            <tr className="border-b border-cream-200 bg-cream-50 text-left text-xs font-semibold text-ink-700">
              <th className="px-4 py-2">Oppgave</th>
              <th className={`px-2 py-2 ${priorityColumn}`}>Prioritet</th>
              <th className="px-2 py-2 text-right">Minimum</th>
              <th className="px-2 py-2 pr-4 text-right">Mål</th>
            </tr>
          </thead>
          <tbody>
            {skills.map((skill) => {
              const row = get(profile, skill.id)
              const effective = (byVakt && row.priority) || skill.priority
              const bad = number(row.target) < number(row.minimum) && (row.minimum !== '' || row.target !== '')
              return (
                <tr key={skill.id} className="border-b border-cream-100 last:border-0">
                  <td className="px-4 py-2">
                    <span className="flex items-center gap-2 font-medium text-ink-900">
                      <ColourDot colour={skill.color} />
                      {skill.name}
                    </span>
                  </td>
                  <td className={`px-2 py-2 ${priorityColumn}`}>
                    {canEdit && byVakt ? (
                      <Select
                        aria-label={`Prioritet for ${skill.name}${onProfile}`}
                        value={row.priority}
                        onChange={(e) => set(profile, skill.id, { priority: e.target.value as Priority | '' })}
                        className="!w-auto !py-1 !text-xs"
                      >
                        <option value="">Som oppgaven ({PRIORITY_LABEL[skill.priority]})</option>
                        {PRIORITY_ORDER.map((p) => (
                          <option key={p} value={p}>
                            {PRIORITY_LABEL[p]}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Badge tone={priorityTone(effective)}>{PRIORITY_LABEL[effective]}</Badge>
                    )}
                  </td>
                  <td className="px-2 py-2 text-right">
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      aria-label={`Minimum for ${skill.name}${onProfile}`}
                      value={row.minimum}
                      disabled={!canEdit}
                      onChange={(e) => set(profile, skill.id, { minimum: e.target.value })}
                      className={input}
                    />
                  </td>
                  <td className="px-2 py-2 pr-4 text-right">
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      aria-label={`Mål for ${skill.name}${onProfile}`}
                      value={row.target}
                      disabled={!canEdit}
                      onChange={(e) => set(profile, skill.id, { target: e.target.value })}
                      className={`${input} ${bad ? '!border-red-600' : ''}`}
                    />
                  </td>
                </tr>
              )
            })}
            {skills.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-4 text-ink-600">
                  Ingen oppgaver er lagt til ennå.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="border-t border-cream-200 bg-cream-50 font-semibold text-ink-900">
              <td className="px-4 py-2">
                Til sammen på en {byVakt && `${PROFILE_LABEL[profile].toLowerCase()} `}vakt
              </td>
              <td className={priorityColumn} />
              <td className="px-2 py-2 text-right">{total(profile, 'minimum')}</td>
              <td className="px-2 py-2 pr-4 text-right">{total(profile, 'target')}</td>
            </tr>
          </tfoot>
        </table>
      </Card>

      {canEdit ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={save} disabled={saving || profiles.some((p) => wrong(p).length > 0)}>
            {saving ? 'Lagrer …' : byVakt ? 'Lagre alle tre profilene' : 'Lagre'}
          </Button>
          {profiles.some((p) => wrong(p).length > 0) && (
            <span className="text-sm text-red-600">Målet kan ikke være lavere enn minimum.</span>
          )}
          {saved && <span className="text-sm text-green-800">Lagret.</span>}
        </div>
      ) : (
        <p className="mt-4 text-sm text-ink-600">Bare en administrator kan endre dette.</p>
      )}
    </div>
  )
}
