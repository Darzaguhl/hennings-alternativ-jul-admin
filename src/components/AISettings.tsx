import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import type { AISettings as Settings, SignupMailMode } from '../types'
import { Badge, Button, Card, ErrorText, Input, Label, Select } from './ui'

// Which AI does the work for the features that use one (for now: sorting volunteers' feedback). The
// choice is per event; the keys are never here, only on the server, and this says whether they are there.
export default function AISettings({ eventId }: { eventId: number }) {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [provider, setProvider] = useState('off')
  const [model, setModel] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [mode, setMode] = useState<SignupMailMode>('assisted')
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  const apply = (data: Settings) => {
    setSettings(data)
    setProvider(data.provider)
    setModel(data.model)
    setBaseUrl(data.base_url)
    setMode(data.signup_mail_mode)
  }

  const load = useCallback(() => {
    api.aiSettings(eventId).then(apply).catch(() => setSettings(null))
  }, [eventId])
  useEffect(load, [load])

  if (!settings) return null
  const chosen = settings.providers.find((p) => p.key === provider)

  const save = async () => {
    setSaving(true)
    setError('')
    setStatus('')
    try {
      apply(await api.saveAiSettings(eventId, { provider, model: model.trim(), base_url: baseUrl.trim(), signup_mail_mode: mode }))
      setStatus('Lagret.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message || 'Kunne ikke lagre.' : 'Kunne ikke lagre.')
    } finally {
      setSaving(false)
    }
  }

  const test = async () => {
    setTesting(true)
    setError('')
    setStatus('')
    try {
      const reply = await api.testAi(eventId)
      if (reply.ok) setStatus(`Det virker (${reply.model}, ${reply.ms} ms).`)
      else setError(reply.message || 'Det virket ikke.')
    } catch {
      setError('Kunne ikke teste.')
    } finally {
      setTesting(false)
    }
  }

  const dirty =
    provider !== settings.provider || model !== settings.model || baseUrl !== settings.base_url || mode !== settings.signup_mail_mode

  return (
    <Card>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-600">AI</h2>
      <p className="mb-3 text-sm text-ink-600">
        Velg hvilken AI som hjelper til der systemet bruker en. AI-en leser og foreslår, og et menneske avgjør, med ett
        unntak du velger selv: e-post fra frivillige om påmeldingen (se under). Nøklene ligger bare på serveren, ikke her.
      </p>
      <div className="flex flex-col gap-3">
        <div>
          <Label>Leverandør</Label>
          <Select value={provider} onChange={(e) => setProvider(e.target.value)}>
            <option value="off">Av</option>
            {settings.providers.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </Select>
        </div>
        {chosen && (
          <>
            <p className="flex flex-wrap items-center gap-2 text-xs text-ink-600">
              {chosen.configured ? (
                <Badge tone="success">Nøkkel funnet på serveren</Badge>
              ) : (
                <Badge tone="warning">Nøkkel mangler</Badge>
              )}
              <span>
                Den leses fra <code>{chosen.api_key_variable}</code> hos Render.
              </span>
            </p>
            <div>
              <Label>Modell</Label>
              <Input
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={chosen.default_model || 'Navnet på modellen'}
              />
              {chosen.default_model && <p className="mt-1 text-xs text-ink-400">Tomt = {chosen.default_model}</p>}
            </div>
            {chosen.needs_base_url && (
              <div>
                <Label>Adresse (https)</Label>
                <Input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.openai.com/v1"
                />
              </div>
            )}
          </>
        )}
        <div className="border-t border-cream-200 pt-3">
          <Label>E-post fra frivillige om påmeldingen</Label>
          <Select value={mode} onChange={(e) => setMode(e.target.value as SignupMailMode)}>
            <option value="off">Av: ingen forslag</option>
            <option value="assisted">Forslag: AI foreslår, du klikker</option>
            <option value="autonomous">Selvstendig: AI gjør enkle avmeldinger og endringer selv</option>
          </Select>
          <p className="mt-1 text-xs text-ink-600">
            {mode === 'autonomous'
              ? 'Selvstendig betyr at AI-en melder av en frivillig, eller bytter én vakt eller oppgave, uten at noen klikker, men bare når e-posten er tydelig, kommer fra adressen til nøyaktig én registrert frivillig, og gjelder vakter fra i morgen. Nye påmeldinger venter alltid på et klikk. Den frivillige får alltid beskjed, og alt kan angres under Planlegging → Påmeldinger.'
              : mode === 'assisted'
                ? 'AI-en leser e-posten og foreslår hva som bør gjøres. Du utfører det med ett klikk under Planlegging → Påmeldinger.'
                : 'E-posten sorteres fortsatt av AI-en og havner under Planlegging → Påmeldinger, men AI-en foreslår ingenting. Skal AI-en ikke lese noe, velg leverandør «Av» over.'}
          </p>
        </div>
        <ErrorText>{error}</ErrorText>
        {status && <p className="text-sm text-green-800">{status}</p>}
        <div className="flex gap-2">
          <Button onClick={save} disabled={saving || !dirty}>
            {saving ? 'Lagrer …' : 'Lagre'}
          </Button>
          {provider !== 'off' && (
            <Button variant="secondary" onClick={test} disabled={testing || dirty}>
              {testing ? 'Tester …' : 'Test'}
            </Button>
          )}
        </div>
        <details className="border-t border-cream-200 pt-3">
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-ink-600">
            Hva som sendes til AI-en
          </summary>
          <div className="mt-2" />
          {settings.tasks.map((task) => (
            <div key={task.name} className="mb-2 text-xs text-ink-700">
              <strong>{task.title}.</strong> {task.description}
              <ul className="ml-4 list-disc">
                {task.data_sent.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <div className="text-ink-400">Systemet sender aldri e-postadresse eller telefonnummer.</div>
              {settings.usage_30_days[task.name] && (
                <div className="text-ink-400">
                  Siste 30 dager: {settings.usage_30_days[task.name].runs} kall
                  {settings.usage_30_days[task.name].failed > 0 && `, ${settings.usage_30_days[task.name].failed} feilet`}.
                </div>
              )}
            </div>
          ))}
        </details>
        <p className="text-xs text-ink-400">
          Frivillige kan skrive helseopplysninger i fritekst. Bruk helst en leverandør dere har avtale med, eller en
          egen server, og slå AI av hvis dere er i tvil.
        </p>
      </div>
    </Card>
  )
}
