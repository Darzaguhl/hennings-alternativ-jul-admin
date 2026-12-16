import type { Suggestion } from '../types'
import ColourDot from './ColourDot'
import { Badge, Button, Card } from './ui'

// What planning would do, to look over before anything is saved.
export default function SuggestionPanel({
  suggestion,
  colours,
  busy,
  onAccept,
  onCancel,
}: {
  suggestion: Suggestion
  colours: Map<number, string>
  busy: boolean
  onAccept: () => void
  onCancel: () => void
}) {
  const bySlot = new Map<string, Suggestion['placements']>()
  for (const p of suggestion.placements) bySlot.set(p.slot_name, [...(bySlot.get(p.slot_name) ?? []), p])
  const colourOfSlot = (name: string) => colours.get(suggestion.placements.find((p) => p.slot_name === name)?.slot ?? -1) ?? ''
  const unwanted = suggestion.placements.filter((p) => p.why === 'ikke ønsket').length
  const total = suggestion.placements.length

  return (
    <Card className="mb-4 border-2 border-gold-500">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-green-900">
            {total > 0 ? `Forslag: ${total} plasseres` : 'Ingen forslag å gi'}
          </h2>
          <p className="text-sm text-ink-600">
            Ingenting er lagret ennå. Etterpå kan du flytte hvem du vil.
            {suggestion.left.length > 0 && ` ${suggestion.left.length} blir stående uplassert.`}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Avbryt
          </Button>
          {total > 0 && (
            <Button onClick={onAccept} disabled={busy}>
              {busy ? 'Plasserer …' : 'Bruk forslaget'}
            </Button>
          )}
        </div>
      </div>

      {suggestion.short.length > 0 && (
        <p className="mt-3 text-sm text-red-600">
          Mangler fortsatt: {suggestion.short.map((s) => `${s.name} (${s.missing})`).join(', ')}
        </p>
      )}
      {unwanted > 0 && (
        <p className="mt-1 text-xs text-ink-600">
          {unwanted} er satt på en oppgave de ikke har bedt om, for å fylle en som må fylles først.
        </p>
      )}

      {total > 0 && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[...bySlot].map(([slot, people]) => (
            <div key={slot}>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
                <ColourDot colour={colourOfSlot(slot)} />
                {slot} <span className="font-normal text-ink-600">({people.length})</span>
              </h3>
              <ul className="mt-1 text-sm text-ink-700">
                {people.map((p) => (
                  <li key={p.user} className="flex flex-wrap items-center gap-1.5">
                    {p.name}
                    {p.why === 'ikke ønsket' && <Badge tone="warning">ikke ønsket</Badge>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {suggestion.left.length > 0 && (
        <div className="mt-3 border-t border-cream-200 pt-3">
          <h3 className="text-sm font-semibold text-ink-900">Uplassert etter forslaget</h3>
          <p className="text-sm text-ink-600">
            {suggestion.left
              .map((p) => (p.wishes.length ? `${p.name} (${p.wishes.join(', ')})` : p.name))
              .join(' · ')}
          </p>
        </div>
      )}
    </Card>
  )
}
