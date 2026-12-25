import { useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import type { Priority, Skill } from '../types'
import ColourDot from './ColourDot'
import { Badge, Button, Card, ErrorText, Input, Label, Select } from './ui'
import { TAG_COLOURS } from '../utils/tagColours'
import { PRIORITY_LABEL, PRIORITY_ORDER } from '../utils/staffing'

// Names are unique; the server's refusal of a duplicate is in English.
const nameError = (err: unknown, fallback: string) => {
  if (!(err instanceof ApiError)) return fallback
  return /already exists/i.test(err.message) ? 'Det finnes allerede en oppgave med det navnet.' : err.message
}

// The catalogue of oppgaver: name, name-tag colour, default priority and order, and «Hva som helst». An admin's job;
// how many each needs is the staffing table on the same page.
export default function OppgaveCatalogue() {
  const [skills, setSkills] = useState<Skill[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)
  const [renaming, setRenaming] = useState<{ id: number; name: string } | null>(null)

  const load = () => {
    setLoading(true)
    setError('')
    api
      .skills()
      .then(setSkills)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Kunne ikke laste oppgaver.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const handleCreate = async () => {
    if (!newName.trim()) return
    setCreating(true)
    setError('')
    try {
      await api.createSkill({ name: newName.trim() })
      setNewName('')
      load()
    } catch (err) {
      setError(nameError(err, 'Kunne ikke opprette oppgaven.'))
    } finally {
      setCreating(false)
    }
  }

  const toggleFlexible = async (skill: Skill) => {
    setError('')
    try {
      const updated = await api.updateSkill(skill.id, { is_flexible: !skill.is_flexible })
      setSkills((prev) => prev.map((s) => (s.id === skill.id ? updated : s)))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke oppdatere oppgaven.')
    }
  }

  // Renaming keeps the oppgave, so vakter, påmeldinger and ledere follow along.
  const handleRename = async () => {
    if (!renaming || !renaming.name.trim()) return
    setError('')
    try {
      const updated = await api.updateSkill(renaming.id, { name: renaming.name.trim() })
      setSkills((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))
      setRenaming(null)
    } catch (err) {
      setError(nameError(err, 'Kunne ikke endre navnet.'))
    }
  }

  const setColour = async (skill: Skill, color: string) => {
    setError('')
    try {
      const updated = await api.updateSkill(skill.id, { color })
      setSkills((prev) => prev.map((s) => (s.id === skill.id ? updated : s)))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke endre fargen.')
    }
  }

  const setPriority = async (skill: Skill, priority: Priority) => {
    setError('')
    try {
      const updated = await api.updateSkill(skill.id, { priority })
      setSkills((prev) => prev.map((s) => (s.id === skill.id ? updated : s)))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke oppdatere oppgaven.')
    }
  }

  // The order within a priority, saved when the field is left. 1 comes first.
  const setRank = async (skill: Skill, text: string) => {
    const rank = Math.floor(Number(text))
    if (!(rank >= 1 && rank <= 999) || rank === skill.rank) return
    setError('')
    try {
      const updated = await api.updateSkill(skill.id, { rank })
      setSkills((prev) => prev.map((s) => (s.id === skill.id ? updated : s)))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kunne ikke oppdatere oppgaven.')
    }
  }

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

      <Card className="mb-6">
        <p className="text-sm text-ink-600">
          Dette er kun navnekatalogen. Hvilke vakter en oppgave faktisk tilbys på — og hvor mange plasser den har —
          settes per vakt under Vakter.
        </p>
        <p className="mt-2 text-sm text-ink-600">
          En oppgave merket «Hva som helst» vises sist i påmeldingen, kan velges i tillegg til de bestemte oppgavene som
          reserve, og de som velger den plasseres under Planlegging eller får en oppgave når de møter opp.
        </p>
        <p className="mt-2 text-sm text-ink-600">
          Navnelappfargen vises på planleggingen og på utskriften, så den som deler ut lappene ser hvilken farge hver
          oppgave har. Vertskap er hvit, og hvit kan brukes til alt.
        </p>
        <p className="mt-2 text-sm text-ink-600">
          Prioriteten sier hvor mye en vakt er avhengig av oppgaven. Rekkefølgen (1 først) avgjør hvem som går først
          innenfor samme prioritet: oppgaven med lavest tall fylles først og gir fra seg folk sist. En kritisk oppgave (f.eks. Helse, Sikkerhet og
          kjøkken) fylles først når planleggingen foreslår plassering, kan få folk som ikke har bedt om den, og er den
          siste som gir fra seg folk når en leder henter hjelp. Hvor mange som trengs, står i tabellen over.
        </p>
      </Card>

      <Card className="mb-6">
        <Label>Ny oppgave</Label>
        <div className="flex gap-2">
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="F.eks. Buffet" />
          <Button onClick={handleCreate} disabled={creating || !newName.trim()}>
            {creating ? 'Legger til …' : 'Legg til'}
          </Button>
        </div>
      </Card>

      {loading ? (
        <p className="text-ink-600">Laster …</p>
      ) : (
        <div className="flex flex-col gap-2">
          {skills.map((skill) => (
            <Card key={skill.id} className="!p-4">
              {renaming?.id === skill.id ? (
                <form
                  className="flex flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    handleRename()
                  }}
                >
                  <Input
                    aria-label={`Nytt navn for ${skill.name}`}
                    value={renaming.name}
                    onChange={(e) => setRenaming({ id: skill.id, name: e.target.value })}
                    className="min-w-0 flex-1 basis-48"
                    autoFocus
                  />
                  <Button type="submit" disabled={!renaming.name.trim()} className="!px-3 !py-1.5 !text-xs">
                    Lagre
                  </Button>
                  <Button variant="secondary" onClick={() => setRenaming(null)} className="!px-3 !py-1.5 !text-xs">
                    Avbryt
                  </Button>
                </form>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <span className="flex min-w-0 flex-1 basis-40 items-center gap-2 font-medium text-ink-900">
                    <ColourDot colour={skill.color} />
                    <span>{skill.name}</span>
                  </span>
                  <Select
                    aria-label={`Navnelappfarge for ${skill.name}`}
                    value={skill.color}
                    onChange={(e) => setColour(skill, e.target.value)}
                    className="!w-auto !py-1 !text-xs"
                  >
                    <option value="">Ingen farge</option>
                    {TAG_COLOURS.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label={`Prioritet for ${skill.name}`}
                    value={skill.priority}
                    onChange={(e) => setPriority(skill, e.target.value as Priority)}
                    className="!w-auto !py-1 !text-xs"
                  >
                    {PRIORITY_ORDER.map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_LABEL[p]}
                      </option>
                    ))}
                  </Select>
                  <label className="flex flex-shrink-0 items-center gap-2 text-sm text-ink-600">
                    Rekkefølge
                    <input
                      key={`${skill.id}-${skill.rank}`}
                      type="number"
                      min={1}
                      max={999}
                      defaultValue={skill.rank}
                      aria-label={`Rekkefølge for ${skill.name}`}
                      onBlur={(e) => setRank(skill, e.target.value)}
                      className="w-16 rounded-md border border-cream-300 bg-white px-2 py-1 text-right text-sm"
                    />
                  </label>
                  <label className="flex flex-shrink-0 items-center gap-2 text-sm text-ink-600">
                    <input type="checkbox" checked={skill.is_flexible} onChange={() => toggleFlexible(skill)} />
                    Hva som helst
                  </label>
                  <div className="flex flex-shrink-0 gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => setRenaming({ id: skill.id, name: skill.name })}
                      className="!px-3 !py-1.5 !text-xs"
                    >
                      Endre navn
                    </Button>
                    <Button variant="danger" onClick={() => handleDelete(skill)} className="!px-3 !py-1.5 !text-xs">
                      Slett
                    </Button>
                  </div>
                </div>
              )}
              {renaming?.id !== skill.id && (
                <>
                  <SummaryEditor
                    skill={skill}
                    onSaved={(updated) => setSkills((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))}
                  />
                  <InstructionEditor
                    skill={skill}
                    onSaved={(updated) => setSkills((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))}
                  />
                </>
              )}
            </Card>
          ))}
          {skills.length === 0 && <p className="text-ink-600">Ingen oppgaver er lagt til ennå.</p>}
        </div>
      )}
    </div>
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
    <details className="mt-3 border-t border-cream-200 pt-3">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium text-ink-700">
        Kort beskrivelse på påmeldingssiden
        {skill.summary ? <Badge tone="success">skrevet</Badge> : <Badge tone="neutral">ikke skrevet</Badge>}
      </summary>
      <div className="mt-2">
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
    </details>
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
    <details className="mt-3 border-t border-cream-200 pt-3">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium text-ink-700">
        Instruks til de frivillige
        {skill.instructions ? <Badge tone="success">skrevet</Badge> : <Badge tone="neutral">ikke skrevet</Badge>}
      </summary>
      <div className="mt-2">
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
    </details>
  )
}
