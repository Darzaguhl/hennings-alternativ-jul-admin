import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { PlanLine } from '../../types'
import ReceiveForm from '../matplan/ReceiveForm'
import { amountOf, isClosed, isUnconfirmed, message, shortDate, STATUS_LABEL, STATUS_TONE, trim } from '../matplan/shared'
import { Badge, Button, ErrorText } from '../ui'
import ThankDraft from './ThankDraft'

type Received = Pick<PlanLine, 'status' | 'quantity_received'>
type Thanks = { year: number; ids: number[]; lastContact: string | null }

// What this giver is giving now, with the same next steps as in the food plan, and one thank-you for the lot. Older
// years are history, further down the card; last year stays here as long as something in it is not thanked for.
export default function GiverLines({ donorId, onChanged }: { donorId: number; onChanged: () => void }) {
  const [lines, setLines] = useState<PlanLine[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [receiving, setReceiving] = useState<number | null>(null)
  const [undo, setUndo] = useState<Record<number, Received>>({})
  const [thanks, setThanks] = useState<Thanks | null>(null)
  // The year a thank-you is being written for.
  const [writing, setWriting] = useState<number | null>(null)

  const load = useCallback(
    () =>
      api
        .planLines({ donor: donorId })
        .then(setLines)
        .catch((err) => setError(message(err, 'Kunne ikke laste linjene.'))),
    [donorId],
  )
  useEffect(() => {
    load()
  }, [load])

  // Run a change, then show what the server has and let the rest of the card catch up.
  const change = async (run: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    let saved = true
    try {
      await run()
    } catch (err) {
      saved = false
      setError(message(err, 'Kunne ikke lagre endringen.'))
    }
    await load()
    onChanged()
    setBusy(false)
    return saved
  }

  const patch = (id: number, data: Record<string, unknown>) => change(() => api.updatePlanLine(id, data))

  const receive = async (line: PlanLine, quantity: string | null) => {
    setReceiving(null)
    const before = { status: line.status, quantity_received: line.quantity_received }
    if (await patch(line.id, { status: 'delivered', quantity_received: quantity })) {
      setUndo((prev) => ({ ...prev, [line.id]: before }))
    }
  }

  const undoReceive = async (id: number) => {
    if (!(await patch(id, { ...undo[id] }))) return
    setUndo((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
  }

  const thank = (year: number) =>
    change(async () => {
      const done = await api.thankDonor(donorId, year)
      setThanks({ year, ids: done.thanked, lastContact: done.previous_last_contacted_on })
    })

  const undoThanks = async ({ ids, lastContact }: Thanks) => {
    const undone = await change(async () => {
      for (const id of ids) await api.updatePlanLine(id, { thanked_on: null })
      await api.updateDonor(donorId, { last_contacted_on: lastContact })
    })
    if (undone) setThanks(null)
  }

  const thisYear = new Date().getFullYear()
  const toThank = (l: PlanLine) => l.status === 'delivered' && !l.thanked_on
  const stillOpen = (year: number) =>
    year === thisYear - 1 && (thanks?.year === year || lines.some((l) => l.year === year && (toThank(l) || l.id in undo)))
  const years = [...new Set(lines.map((l) => l.year))].filter((y) => y >= thisYear || stillOpen(y)).sort((a, b) => a - b)

  if (years.length === 0) return error ? <ErrorText>{error}</ErrorText> : null

  const link = (label: string, name: string, onPress: () => void) => (
    <button type="button" className="text-xs font-medium text-green-800 underline disabled:opacity-50" aria-label={name} disabled={busy} onClick={onPress}>
      {label}
    </button>
  )
  const small = (label: string, name: string, onPress: () => void) => (
    <Button variant="secondary" className="!px-3 !py-1 !text-xs" aria-label={name} disabled={busy} onClick={onPress}>
      {label}
    </Button>
  )

  const actions = (l: PlanLine) => {
    if (isClosed(l.status)) return null
    if (l.status === 'delivered') {
      return (
        <>
          {l.id in undo && link('Angre', `Angre: ${l.item_name}`, () => undoReceive(l.id))}
          {!l.accounted_on && small('Bokført', `Bokført: ${l.item_name}`, () => patch(l.id, { accounted_on: new Date().toLocaleDateString('sv-SE') }))}
        </>
      )
    }
    if (l.year < thisYear) return null
    if (isUnconfirmed(l.status)) return small('Bekreft', `Bekreft: ${l.item_name}`, () => patch(l.id, { status: 'confirmed' }))
    return small('Mottatt', `Mottatt: ${l.item_name}`, () => setReceiving(receiving === l.id ? null : l.id))
  }

  return (
    <div className="flex flex-col gap-4">
      {years.map((year) => {
        const rows = lines.filter((l) => l.year === year).sort((a, b) => a.item_name.localeCompare(b.item_name, 'nb'))
        const waiting = rows.filter(toThank).length
        const arrived = rows.some((l) => l.status === 'delivered')
        return (
          <section key={year} aria-label={`Julen ${year}`}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-600">Julen {year}</h3>
              <div className="flex items-center gap-3">
                {thanks?.year === year && thanks.ids.length > 0 && (
                  <span className="flex items-center gap-2 text-xs text-ink-600" role="status">
                    Takket for {thanks.ids.length === 1 ? '1 linje' : `${thanks.ids.length} linjer`}
                    {link('Angre', `Angre takk for ${year}`, () => undoThanks(thanks))}
                  </span>
                )}
                {arrived && writing !== year && link('Skriv takk', `Skriv takk for ${year}`, () => setWriting(year))}
                {waiting > 0 && (
                  <Button className="!px-3 !py-1 !text-xs" disabled={busy} onClick={() => thank(year)}>
                    {waiting === 1 ? 'Marker som takket' : `Marker alle ${waiting} som takket`}
                  </Button>
                )}
              </div>
            </div>
            {writing === year && <ThankDraft donorId={donorId} year={year} onClose={() => setWriting(null)} />}
            <ul className="divide-y divide-cream-200 rounded-lg border border-cream-200 bg-white text-sm text-ink-900">
              {rows.map((l) => {
                const amount = amountOf(l)
                return (
                  <li key={l.id} className={`px-3 py-2 ${l.status === 'cancelled' ? 'opacity-50' : ''}`}>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {/* A phone has no room for it all on one line: the name goes first. */}
                      <span className="w-full break-words font-medium sm:w-auto sm:min-w-0 sm:flex-1">{l.item_name}</span>
                      {amount && (
                        <span className="whitespace-nowrap">
                          {trim(amount[0])} {l.unit} <span className="text-xs text-ink-400">{amount[1]}</span>
                        </span>
                      )}
                      <Badge tone={STATUS_TONE[l.status]}>{STATUS_LABEL[l.status]}</Badge>
                      <span className="ml-auto flex min-w-[5rem] items-center justify-end gap-2">{actions(l)}</span>
                    </div>
                    {l.thanked_on && <p className="text-xs text-ink-400">Takket {shortDate(l.thanked_on)}</p>}
                    {receiving === l.id && l.status !== 'delivered' && (
                      <div className="mt-2">
                        <ReceiveForm line={l} onSave={(quantity) => receive(l, quantity)} onCancel={() => setReceiving(null)} />
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      <ErrorText>{error}</ErrorText>
    </div>
  )
}
