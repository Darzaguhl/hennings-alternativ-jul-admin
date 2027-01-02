import { useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import type { Priority, Skill } from '../types'
import ColourDot from './ColourDot'
import { Badge, Button, Card, ErrorText, Input, Label, Select, Switch } from './ui'
import { TAG_COLOURS } from '../utils/tagColours'
import { PRIORITY_LABEL, PRIORITY_ORDER, priorityTone } from '../utils/staffing'

// Names are unique; the server's refusal of a duplicate is in English.
const nameError = (err: unknown, fallback: string) => {
  if (!(err instanceof ApiError)) return fallback
  return /already exists/i.test(err.message) ? 'Det finnes allerede en oppgave med det navnet.' : err.message
}

// The catalogue of oppgaver: one row each, which opens to its name, name-tag colour, default priority and order,
// «Hva som helst» and the two texts. Choices are saved at once; typed text has its own button. An admin's job;
// how many each needs is the other part of the page.
export default function OppgaveCatalogue() {
  const [skills, setSkills] = useState<Skill[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)
  const [open, setOpen] = useState<number | null>(null)

  const load = () => {
    setError('')
    return api
      .skills()
      .then(setSkills)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Kunne ikke laste oppgaver.'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  const handleCreate = async () => {
    if (!newName.trim()) return
    setCreating(true)
    setError('')
    try {
      const created = await api.createSkill({ name: newName.trim() })
      setNewName('')
      await load()
      setOpen(created.id)
    } catch (err) {
      setError(nameError(err, 'Kunne ikke opprette oppgaven.'))
    } finally {
      setCreating(false)
    }
  }

  const replace = (updated: Skill) => setSkills((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))

  const handleDelete = async (skill: Skill) => {
    if (!confirm(`Slette oppgaven «${skill.name}»?`)) return
    try {
      await api.deleteSkill(skill.id)
      setSkills((prev) => prev.filter((s) => s.id !== skill.id))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke slette oppgaven.')
    }
  }

  return (
    <div>
      <ErrorText>{error}</ErrorText>

      <details className="mb-4 text-sm text-ink-600">
        <summary className="cursor-pointer font-semibold text-ink-900">Slik virker oppgavene</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Dette er navnene. Hvilke vakter en oppgave tilbys på, og hvor mange plasser den har, settes under Vakter.</li>
          <li>
            <strong>Hva som helst</strong> vises sist i påmeldingen og kan velges i tillegg, som reserve. De som velger
            den plasseres under Planlegging eller får en oppgave når de møter opp.
          </li>
          <li>
            <strong>Navnelappfargen</strong> vises på planleggingen og på utskriften. Vertskap er hvit, og hvit kan
            brukes til alt.
          </li>
          <li>
            <strong>Prioritet</strong> sier hvor mye en vakt er avhengig av oppgaven. En kritisk oppgave (f.eks. Helse,
            Sikkerhet og kjøkken) fylles først, kan få folk som ikke har bedt om den, og gir fra seg folk sist.
          </li>
          <li>
            <strong>Rekkefølge</strong> avgjør mellom oppgaver med samme prioritet: lavest tall fylles først og gir fra
            seg folk sist.
          </li>
        </ul>
      </details>

      {loading ? (
        <p className="text-ink-600">Laster …</p>
      ) : (
        <Card className="!p-0">
          <ul className="divide-y divide-cream-200">
            {skills.map((skill) => (
              <OppgaveRow
                key={skill.id}
                skill={skill}
                open={open === skill.id}
                onToggle={() => setOpen(open === skill.id ? null : skill.id)}
                onSaved={replace}
                onDelete={() => handleDelete(skill)}
                onError={setError}
              />
            ))}
            {skills.length === 0 && <li className="px-4 py-4 text-ink-600">Ingen oppgaver er lagt til ennå.</li>}
          </ul>
          <form
            className="flex gap-2 border-t border-cream-200 p-4"
            onSubmit={(e) => {
              e.preventDefault()
              handleCreate()
            }}
          >
            <Input
              aria-label="Ny oppgave"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ny oppgave, f.eks. Buffet"
              className="min-w-0 flex-1"
            />
            <Button type="submit" disabled={creating || !newName.trim()} className="whitespace-nowrap">
              {creating ? 'Legger til …' : 'Legg til'}
            </Button>
          </form>
        </Card>
      )}
    </div>
  )
}

function OppgaveRow({
  skill,
  open,
  onToggle,
  onSaved,
  onDelete,
  onError,
}: {
  skill: Skill
  open: boolean
  onToggle: () => void
  onSaved: (skill: Skill) => void
  onDelete: () => void
  onError: (message: string) => void
}) {
  const [name, setName] = useState(skill.name)
  // The fields are made the first time the row is opened, and stay after that, so typed text survives closing it.
  const [opened, setOpened] = useState(open)
  useEffect(() => {
    if (open) setOpened(true)
  }, [open])

  const change = async (data: Parameters<typeof api.updateSkill>[1], fallback: string) => {
    onError('')
    try {
      onSaved(await api.updateSkill(skill.id, data))
      return true
    } catch (err) {
      onError(nameError(err, fallback))
      return false
    }
  }

  // Renaming keeps the oppgave, so vakter, påmeldinger and ledere follow along.
  const rename = async () => {
    if (!name.trim()) return
    if (await change({ name: name.trim() }, 'Kunne ikke endre navnet.')) setName(name.trim())
  }

  // The order within a priority, saved when the field is left. 1 comes first.
  const setRank = (text: string) => {
    const rank = Math.floor(Number(text))
    if (rank >= 1 && rank <= 999 && rank !== skill.rank) change({ rank }, 'Kunne ikke oppdatere oppgaven.')
  }

  const missing = [!skill.summary && 'beskrivelse', !skill.instructions && 'instruks'].filter(Boolean)
  const panel = `oppgave-${skill.id}`

  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panel}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-cream-50"
      >
        {/* The same width with and without a colour, so that the names line up. */}
        <span className="flex w-3 flex-shrink-0 justify-center">
          <ColourDot colour={skill.color} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-ink-900">{skill.name}</span>
          {missing.length > 0 && <span className="block text-xs text-ink-400">Mangler {missing.join(' og ')}</span>}
        </span>
        {skill.is_flexible && <Badge tone="neutral">Hva som helst</Badge>}
        <Badge tone={priorityTone(skill.priority)}>{PRIORITY_LABEL[skill.priority]}</Badge>
        <span aria-hidden className={`text-ink-400 transition-transform ${open ? 'rotate-90' : ''}`}>
          ›
        </span>
      </button>

      {opened && (
        <div id={panel} className={open ? 'flex flex-col gap-4 border-t border-cream-100 bg-cream-50 px-4 py-4' : 'hidden'}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              rename()
            }}
          >
            <Label>Navn</Label>
            <div className="flex gap-2">
              <Input aria-label={`Navn på ${skill.name}`} value={name} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1" />
              {name.trim() !== skill.name && (
                <Button type="submit" disabled={!name.trim()} className="whitespace-nowrap">
                  Lagre navn
                </Button>
              )}
            </div>
          </form>

          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_6rem]">
            <div>
              <Label>Navnelappfarge</Label>
              <Select
                aria-label={`Navnelappfarge for ${skill.name}`}
                value={skill.color}
                onChange={(e) => change({ color: e.target.value }, 'Kunne ikke endre fargen.')}
              >
                <option value="">Ingen farge</option>
                {TAG_COLOURS.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Prioritet</Label>
              <Select
                aria-label={`Prioritet for ${skill.name}`}
                value={skill.priority}
                onChange={(e) => change({ priority: e.target.value as Priority }, 'Kunne ikke oppdatere oppgaven.')}
              >
                {PRIORITY_ORDER.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABEL[p]}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Rekkefølge</Label>
              <Input
                key={skill.rank}
                type="number"
                min={1}
                max={999}
                defaultValue={skill.rank}
                aria-label={`Rekkefølge for ${skill.name}`}
                onBlur={(e) => setRank(e.target.value)}
              />
            </div>
          </div>

          <Switch
            label="Hva som helst"
            hint="Kan velges som reserve i tillegg til de andre oppgavene."
            checked={skill.is_flexible}
            onChange={(is_flexible) => change({ is_flexible }, 'Kunne ikke oppdatere oppgaven.')}
          />

          <SummaryEditor skill={skill} onSaved={onSaved} />
          <InstructionEditor skill={skill} onSaved={onSaved} />

          <div>
            <Button variant="danger" onClick={onDelete} className="!px-3 !py-1.5 !text-xs">
              Slett oppgaven
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}

const SUMMARY_MAX = 200

// The line about the oppgave that anyone can open on the signup page, before they choose.
function SummaryEditor({ skill, onSaved }: { skill: Skill; onSaved: (skill: Skill) => void }) {
  const [text, setText] = useState(skill.summary)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const changed = text !== skill.summary

  const save = async () => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const updated = await api.updateSkill(skill.id, { summary: text.trim() })
      onSaved(updated)
      setText(updated.summary)
      setMessage('Lagret.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Kunne ikke lagre.' : 'Kunne ikke lagre.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <Label>Kort beskrivelse på påmeldingssiden</Label>
      <div>
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setMessage('')
          }}
          rows={2}
          maxLength={SUMMARY_MAX}
          aria-label={`Kort beskrivelse av ${skill.name}`}
          placeholder="Én eller to setninger om hva oppgaven går ut på."
          className="w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none"
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button onClick={save} disabled={busy || !changed} className="!px-3 !py-1.5 !text-xs">
            {busy ? 'Lagrer …' : 'Lagre beskrivelse'}
          </Button>
          <span className="text-xs text-ink-400">
            {text.length} av {SUMMARY_MAX} tegn. Alle kan lese dette.
          </span>
          {message && <span className="text-sm text-green-800">{message}</span>}
        </div>
        <ErrorText>{error}</ErrorText>
      </div>
    </div>
  )
}

const INSTRUCTION_MAX = 2000

// What a volunteer placed on this oppgave should know and do. It shows on «Min plan» once they have been told they
// are placed. Anyone with their link can read it, so no phone numbers or other personal details.
function InstructionEditor({ skill, onSaved }: { skill: Skill; onSaved: (skill: Skill) => void }) {
  const [text, setText] = useState(skill.instructions)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const changed = text !== skill.instructions

  const save = async () => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const updated = await api.updateSkill(skill.id, { instructions: text.trim() })
      onSaved(updated)
      setText(updated.instructions)
      setMessage('Lagret.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Kunne ikke lagre.' : 'Kunne ikke lagre.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <Label>Instruks til de frivillige</Label>
      <div>
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setMessage('')
          }}
          rows={5}
          maxLength={INSTRUCTION_MAX}
          aria-label={`Instruks for ${skill.name}`}
          placeholder="Hva skal de gjøre, hvor møter de opp, hva må de ta med? Ingen telefonnumre eller personopplysninger."
          className="w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-gold-500 focus:outline-none"
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button onClick={save} disabled={busy || !changed} className="!px-3 !py-1.5 !text-xs">
            {busy ? 'Lagrer …' : 'Lagre instruks'}
          </Button>
          <span className="text-xs text-ink-400">
            {text.length} av {INSTRUCTION_MAX} tegn. De ser dette på «Min plan» etter at de er satt opp.
          </span>
          {message && <span className="text-sm text-green-800">{message}</span>}
        </div>
        <ErrorText>{error}</ErrorText>
      </div>
    </div>
  )
}
