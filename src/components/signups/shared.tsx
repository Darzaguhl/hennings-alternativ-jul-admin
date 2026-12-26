import type { SignupLogEntry, SignupSource } from '../../types'

export const SOURCE: Record<SignupSource, string> = { web: 'Nettsiden', app: 'Appen', email: 'E-post', import: 'Import', admin: 'Arrangøren', unknown: 'Ukjent' }
export const at = (iso: string) => new Date(iso).toLocaleString('nb-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
// «1. Kjøkken, 2. Buffet», with «Hva som helst» after them and without a number. A single choice needs none.
export const ranked = (names: string[]) => {
  const specific = names.filter((n) => n !== 'Hva som helst')
  return [...(specific.length > 1 ? specific.map((n, i) => `${i + 1}. ${n}`) : specific), ...names.filter((n) => n === 'Hva som helst')].join(', ')
}

const DID = {
  signup: 'Meldte på', withdraw: 'Meldte av', approve: 'Godkjent', deny: 'Avslått', cancel: 'Kansellert',
  request: 'Ba om å bli meldt av', retract: 'Trakk forespørselen', keep: 'Beholdt på vakten',
}

export function SignupHistory({ entries }: { entries: SignupLogEntry[] }) {
  return (
    <ul className="flex flex-col gap-1 text-xs text-ink-600">
      {entries.map((h, i) => (
        <li key={`${h.at}-${i}`}>
          <span className="text-ink-400">{at(h.at)}</span> · {DID[h.action]}: {h.label}
          {h.source !== 'unknown' && <span className="text-ink-400"> · {SOURCE[h.source]}</span>}
        </li>
      ))}
    </ul>
  )
}
