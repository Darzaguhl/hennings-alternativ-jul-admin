import { useCallback, useRef, type ReactNode } from 'react'
import type { Acquisition, Donor, ForecastRow, PlanKind, PlanLine, PlanOutcome, PlanStatus } from '../../types'
import { Button, Drawer, ErrorText, Input, Label, Select } from '../ui'
import { DateTimeField, NumberField, TextField } from './Fields'
import DonorHistory from '../givere/DonorHistory'
import {
  ACQ_LABEL,
  ACTION_ICON,
  canApply,
  CONFIDENCE_LABEL,
  fromLocalInput,
  KIND_LABEL,
  kr,
  OUTCOME_LABEL,
  STATUS_LABEL,
  toLocalInput,
  trim,
} from './shared'

type FieldKey =
  | 'requested'
  | 'confirmed'
  | 'received'
  | 'status'
  | 'donor'
  | 'acquisition'
  | 'price'
  | 'date'
  | 'delivery'
  | 'outcome'
  | 'leftover'
  | 'ranOut'
  | 'comment'
  | 'nextYear'
  | 'kind'
  | 'value'
  | 'pickupFrom'
  | 'pickupTo'
  | 'pickupAddress'
  | 'pickupDriver'
  | 'pickupVehicle'
  | 'cold'
  | 'expiry'
  | 'nextAction'
  | 'nextActionOn'
  | 'accounted'
  | 'thanked'

const ALL: FieldKey[] = [
  'requested', 'confirmed', 'received', 'status', 'nextAction', 'nextActionOn', 'donor', 'kind', 'value', 'acquisition', 'price',
  'date', 'delivery', 'pickupFrom', 'pickupTo', 'pickupAddress', 'pickupDriver', 'pickupVehicle', 'cold', 'expiry',
  'accounted', 'thanked', 'outcome', 'leftover', 'ranOut', 'comment', 'nextYear',
]
// Five things up front: who gives it, how much, how far it has come, the pickup and a comment. A step to follow
// up joins them while we are asking, and how it went once the Christmas is over. The rest is under «Mer».
const firstFields = (line: PlanLine, over: boolean): FieldKey[] => {
  const amount: FieldKey =
    line.status === 'delivered' ? 'received' : line.status === 'confirmed' || line.status === 'pickup_booked' ? 'confirmed' : 'requested'
  const asking = line.status === 'asked' || line.status === 'discussing'
  const coming: FieldKey[] = line.delivery_mode === 'delivery' ? ['date'] : ['pickupFrom', 'pickupAddress']
  return [
    'donor',
    amount,
    'status',
    ...(asking ? (['nextAction', 'nextActionOn'] as FieldKey[]) : []),
    ...coming,
    ...(over ? (['outcome', 'leftover', 'nextYear'] as FieldKey[]) : []),
    'comment',
  ]
}

export default function LineDrawer({
  line,
  planning,
  over,
  suggestion,
  linesForItem,
  donors,
  error,
  forecastStale,
  position,
  onStep,
  onPatch,
  onPlanChanged,
  onDelete,
  onClose,
}: {
  line: PlanLine
  planning: boolean
  /** That Christmas is over. */
  over: boolean
  suggestion: ForecastRow | undefined
  linesForItem: number
  donors: Donor[]
  /** A failed save or delete -- shown here, since the page's own message is behind the panel. */
  error: string
  /** Suggestions are being recalculated for a new guest figure. */
  forecastStale: boolean
  position: { index: number; total: number }
  onStep: (delta: 1 | -1) => void
  onPatch: (id: number, patch: Record<string, unknown>) => void
  /** A line was changed from a mail's suggestion. */
  onPlanChanged: () => void
  onDelete: (line: PlanLine) => void
  onClose: () => void
}) {
  const save = (patch: Record<string, unknown>) => onPatch(line.id, patch)
  // A half-written note about the giver would be lost by stepping to the next line.
  const noteDirty = useRef(false)
  const onNoteDirty = useCallback((dirty: boolean) => {
    noteDirty.current = dirty
  }, [])
  const stepTo = (delta: 1 | -1) => {
    if (noteDirty.current && !confirm('Du har noe som ikke er lagret. Gå videre likevel?')) return
    onStep(delta)
  }
  const unit = line.unit ? ` (${line.unit})` : ''

  const field: Record<FieldKey, ReactNode> = {
    requested: <NumberField label={`Ønsket${unit}`} value={line.quantity_requested} onSave={(v) => save({ quantity_requested: v })} />,
    confirmed: <NumberField label={`Bekreftet${unit}`} value={line.quantity_confirmed} onSave={(v) => save({ quantity_confirmed: v })} />,
    received: <NumberField label={`Mottatt${unit}`} value={line.quantity_received} onSave={(v) => save({ quantity_received: v })} />,
    status: (
      <div>
        <Label>Status</Label>
        <Select aria-label="Status" value={line.status} onChange={(e) => save({ status: e.target.value })}>
          {(Object.keys(STATUS_LABEL) as PlanStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </Select>
      </div>
    ),
    donor: (
      <div>
        <Label>Giver</Label>
        <Select aria-label="Giver" value={line.donor ?? ''} onChange={(e) => save({ donor: e.target.value ? Number(e.target.value) : null })}>
          <option value="">Ingen</option>
          {donors.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
      </div>
    ),
    acquisition: (
      <div>
        <Label>Gave eller kjøp</Label>
        <Select aria-label="Gave eller kjøp" value={line.acquisition} onChange={(e) => save({ acquisition: e.target.value })}>
          {(Object.keys(ACQ_LABEL) as Acquisition[]).map((a) => (
            <option key={a} value={a}>
              {ACQ_LABEL[a]}
            </option>
          ))}
        </Select>
      </div>
    ),
    price: (
      <div>
        <NumberField label={`Pris per ${line.unit || 'enhet'} (kr)`} value={line.unit_price} onSave={(v) => save({ unit_price: v })} />
        {line.price_note && <p className="mt-1 text-xs text-ink-600">{line.price_note}</p>}
        {line.estimated_cost !== null && <p className="text-xs text-ink-600">Anslått kostnad: {kr(line.estimated_cost)}</p>}
      </div>
    ),
    date: (
      <div>
        <Label>Leveringsdato</Label>
        <Input type="date" aria-label="Leveringsdato" value={line.delivery_date ?? ''} onChange={(e) => save({ delivery_date: e.target.value || null })} />
      </div>
    ),
    delivery: (
      <div>
        <Label>Hentes / leveres</Label>
        <Select aria-label="Hentes eller leveres" value={line.delivery_mode} onChange={(e) => save({ delivery_mode: e.target.value })}>
          <option value="unknown">Ukjent</option>
          <option value="pickup">Vi henter</option>
          <option value="delivery">De leverer</option>
        </Select>
      </div>
    ),
    kind: (
      <div>
        <Label>Type gave</Label>
        <Select aria-label="Type gave" value={line.kind} onChange={(e) => save({ kind: e.target.value })}>
          {(Object.keys(KIND_LABEL) as PlanKind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </Select>
      </div>
    ),
    value: <NumberField label="Verdi (kr, anslag)" value={line.estimated_value} onSave={(v) => save({ estimated_value: v })} />,
    pickupFrom: (
      <DateTimeField label="Henting" value={toLocalInput(line.pickup_from)} onSave={(v) => save({ pickup_from: fromLocalInput(v) })} />
    ),
    pickupTo: (
      <DateTimeField label="Henting til" value={toLocalInput(line.pickup_to)} onSave={(v) => save({ pickup_to: fromLocalInput(v) })} />
    ),
    pickupAddress: (
      <div className="col-span-2">
        <TextField label="Hentes hos (adresse)" value={line.pickup_address} onSave={(v) => save({ pickup_address: v })} />
      </div>
    ),
    pickupDriver: <TextField label="Hvem henter" value={line.pickup_driver} onSave={(v) => save({ pickup_driver: v })} />,
    pickupVehicle: <TextField label="Kjøretøy" value={line.pickup_vehicle} onSave={(v) => save({ pickup_vehicle: v })} />,
    cold: (
      <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink-900">
        <input type="checkbox" checked={line.needs_cold} onChange={(e) => save({ needs_cold: e.target.checked })} />
        Trenger kjøling
      </label>
    ),
    expiry: (
      <div>
        <Label>Holdbar til</Label>
        <Input type="date" aria-label="Holdbar til" value={line.expiry_date ?? ''} onChange={(e) => save({ expiry_date: e.target.value || null })} />
      </div>
    ),
    nextAction: (
      <div className="col-span-2">
        <TextField label="Neste steg" value={line.next_action} onSave={(v) => save({ next_action: v })} />
      </div>
    ),
    nextActionOn: (
      <div>
        <Label>Neste steg innen</Label>
        <Input type="date" aria-label="Neste steg innen" value={line.next_action_on ?? ''} onChange={(e) => save({ next_action_on: e.target.value || null })} />
      </div>
    ),
    accounted: (
      <div>
        <Label>Bokført</Label>
        <Input type="date" aria-label="Bokført" value={line.accounted_on ?? ''} onChange={(e) => save({ accounted_on: e.target.value || null })} />
      </div>
    ),
    thanked: (
      <div>
        <Label>Giveren takket</Label>
        <Input type="date" aria-label="Giveren takket" value={line.thanked_on ?? ''} onChange={(e) => save({ thanked_on: e.target.value || null })} />
      </div>
    ),
    outcome: (
      <div className="col-span-2">
        <Label>Hvordan gikk det?</Label>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Utfall">
          {(Object.keys(OUTCOME_LABEL) as PlanOutcome[]).map((o) => (
            // Clicking the current choice saves it too: that's how a guess
            // from old comments gets confirmed.
            <Button key={o || 'none'} variant={line.outcome === o ? 'primary' : 'secondary'} aria-pressed={line.outcome === o} onClick={() => save({ outcome: o })}>
              {OUTCOME_LABEL[o]}
            </Button>
          ))}
        </div>
        {line.outcome && line.outcome_source === 'imported' && (
          <p className="mt-1 text-xs text-gold-600">Gjettet fra gamle kommentarer. Trykk på riktig valg for å bekrefte.</p>
        )}
      </div>
    ),
    leftover:
      line.outcome === 'leftover' ? (
        <NumberField label={`Hvor mye var igjen${unit}`} value={line.leftover_quantity} onSave={(v) => save({ leftover_quantity: v })} />
      ) : null,
    ranOut: <TextField label="Når ble det tomt?" value={line.ran_out_note} onSave={(v) => save({ ran_out_note: v })} />,
    comment: (
      <div className="col-span-2">
        <TextField label="Kommentar" multiline value={line.comment} onSave={(v) => save({ comment: v })} />
      </div>
    ),
    nextYear: (
      <div className="col-span-2">
        <TextField label="Til neste år" multiline value={line.next_year_note} onSave={(v) => save({ next_year_note: v })} />
      </div>
    ),
  }
  const render = (keys: FieldKey[]) =>
    keys.map((k) =>
      field[k] ? (
        // Wide fields bring their own col-span; `contents` keeps it effective.
        <div key={k} className="contents">
          {field[k]}
        </div>
      ) : null,
    )

  const first = firstFields(line, over)
  // The other amounts on the line, so the one shown is not read on its own.
  const otherAmounts = (
    [
      ['requested', 'Ønsket', line.quantity_requested],
      ['confirmed', 'Bekreftet', line.quantity_confirmed],
      ['received', 'Mottatt', line.quantity_received],
    ] as const
  )
    .filter(([key, , value]) => value !== null && !first.includes(key))
    .map(([, label, value]) => `${label} ${trim(value)}`)
    .join(' · ')

  return (
    <Drawer title={line.item_name} onClose={onClose}>
      <div className="mb-4 flex items-center justify-between gap-3 text-sm text-ink-600">
        <span>
          {line.donor_name ?? 'Ingen giver'}
          {line.via_donor_name && ` via ${line.via_donor_name}`} · {line.year}
        </span>
        <span className="flex flex-shrink-0 items-center gap-1">
          <Button variant="secondary" disabled={position.index <= 0} onClick={() => stepTo(-1)} aria-label="Forrige linje">
            ‹
          </Button>
          <span className="px-1 text-xs">
            {position.index + 1} / {position.total}
          </span>
          <Button variant="secondary" disabled={position.index >= position.total - 1} onClick={() => stepTo(1)} aria-label="Neste linje">
            ›
          </Button>
        </span>
      </div>
      {error && (
        <div className="mb-3 rounded-lg bg-red-600/10 px-3 py-2" role="alert">
          <ErrorText>{error}</ErrorText>
        </div>
      )}
      {line.quantity_note && <p className="mb-3 text-xs text-ink-600">Fra arket: {line.quantity_note}</p>}

      {otherAmounts && <p className="mb-3 text-xs text-ink-600">{otherAmounts}</p>}

      {planning && suggestion && (
        <div className="mb-4 rounded-lg bg-gold-500/10 p-3 text-sm text-ink-900">
          <p className="font-medium">
            Forslag: {ACTION_ICON[suggestion.action]}{' '}
            {suggestion.action === 'drop' ? 'dropp denne' : `${trim(suggestion.suggested_quantity)} ${suggestion.unit}`}
            <span className="ml-2 text-xs font-normal text-ink-600">{CONFIDENCE_LABEL[suggestion.confidence]}</span>
          </p>
          <ul className="mt-1 list-disc pl-5 text-xs text-ink-600">
            {suggestion.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
            <li>
              Bygger på {suggestion.basis_year}: {trim(suggestion.basis_quantity)} {suggestion.unit}
              {linesForItem > 1 && ` · samlet for ${linesForItem} givere, fordel selv`}
            </li>
          </ul>
          {canApply(line, suggestion, linesForItem) && (
            <Button
              className="mt-2"
              disabled={forecastStale}
              onClick={() => save({ quantity_requested: String(suggestion.suggested_quantity) })}
            >
              Bruk forslaget
            </Button>
          )}
          {suggestion.action === 'drop' && line.status !== 'cancelled' && (
            <Button className="mt-2" variant="danger" onClick={() => save({ status: 'cancelled' })}>
              Marker som droppet
            </Button>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">{render(first)}</div>

      {line.donor !== null && (
        <div className="mt-5 border-t border-cream-200 pt-3">
          <DonorHistory key={line.donor} donorId={line.donor} compact lineId={line.id} onPlanChanged={onPlanChanged} onDirtyChange={onNoteDirty} />
        </div>
      )}

      <details className="mt-5 border-t border-cream-200 pt-3">
        <summary className="cursor-pointer text-sm font-medium text-ink-900">Mer</summary>
        <div className="mt-3 grid grid-cols-2 gap-3">{render(ALL.filter((k) => !first.includes(k)))}</div>
        <div className="mt-5">
          <Button variant="danger" onClick={() => onDelete(line)}>
            Slett linjen
          </Button>
        </div>
      </details>
    </Drawer>
  )
}
