import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { DonorMessage, PlanNewGood } from '../../types'
import { Button, ErrorText, Input, Label } from '../ui'
import { STATUS_LABEL, message, trim } from './shared'

// Goods a mail offers that have no food line. The name is checked before the line is made, since the mail's
// wording («bløtkaker») is often not the list's («Bløtkake»).
function NewGood({
  messageId,
  good,
  foods,
  askDonor,
  onChanged,
}: {
  messageId: number
  good: PlanNewGood
  foods: string[] | null
  askDonor: boolean
  onChanged: (updated: DonorMessage) => void
}) {
  const [name, setName] = useState(good.item_name)
  const [quantity, setQuantity] = useState(good.quantity === null ? '' : trim(good.quantity))
  const [unit, setUnit] = useState(good.unit)
  const [donor, setDonor] = useState(good.donor_name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isNew = foods !== null && name.trim() !== '' && !foods.some((f) => f.toLowerCase() === name.trim().toLowerCase())

  const add = async () => {
    setBusy(true)
    setError('')
    try {
      onChanged(
        await api.addPlanGood(messageId, {
          item: good.item,
          item_name: name.trim(),
          quantity: quantity === '' ? null : quantity,
          unit: unit.trim(),
          donor_name: askDonor ? donor.trim() : '',
        }),
      )
    } catch (err) {
      setError(message(err, 'Det gikk ikke.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="border-t border-gold-300/60 pt-3 first:border-t-0 first:pt-0">
      <p className="mb-2 text-sm text-ink-900">
        Ikke i matplanen for {good.year}: <span className="font-medium">{good.what}</span>
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="col-span-2">
          <Label>Matvare</Label>
          <Input aria-label="Matvare" list={`foods-${messageId}`} value={name} onChange={(e) => setName(e.target.value)} />
          {isNew && <p className="mt-1 text-xs text-ink-600">Ny matvare. Finnes den fra før, velg den i listen.</p>}
        </div>
        <div>
          <Label>Mengde</Label>
          <Input aria-label="Mengde" type="number" min="0" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </div>
        <div>
          <Label>Enhet</Label>
          <Input aria-label="Enhet" maxLength={20} value={unit} onChange={(e) => setUnit(e.target.value)} />
        </div>
        {askDonor && (
          <div className="col-span-2 sm:col-span-4">
            <Label>Giver</Label>
            <Input aria-label="Navn på giver" maxLength={150} value={donor} onChange={(e) => setDonor(e.target.value)} />
            <p className="mt-1 text-xs text-ink-600">Finnes ikke giveren fra før, opprettes den.</p>
          </div>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="text-xs text-ink-600">Legges inn som «{STATUS_LABEL[good.status]}».</p>
        <Button className="shrink-0 !px-3 !py-1 !text-xs" disabled={busy || !name.trim() || (askDonor && !donor.trim())} onClick={add}>
          Legg til i matplanen
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  )
}

export default function PlanNewGoods({
  messageId,
  goods,
  askDonor,
  onChanged,
}: {
  messageId: number
  goods: PlanNewGood[]
  askDonor: boolean
  onChanged: (updated: DonorMessage) => void
}) {
  const [foods, setFoods] = useState<string[] | null>(null)

  useEffect(() => {
    // Without the list it can still be typed; only the «ny matvare» hint is missing.
    api.foodItems().then((all) => setFoods(all.map((f) => f.name))).catch(() => {})
  }, [goods.length])

  return (
    <div className="flex flex-col gap-3">
      {goods.map((good) => (
        <NewGood key={`${good.item}-${good.what}`} messageId={messageId} good={good} foods={foods} askDonor={askDonor} onChanged={onChanged} />
      ))}
      <datalist id={`foods-${messageId}`}>
        {foods?.map((f) => <option key={f} value={f} />)}
      </datalist>
    </div>
  )
}
