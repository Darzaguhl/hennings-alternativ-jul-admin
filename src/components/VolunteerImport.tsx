import { useState } from 'react'
import { api, ApiError } from '../api/client'
import type { VolunteerImportReport } from '../types'
import { Button, ErrorText, FileInput } from './ui'

// Brings in a list of volunteers who signed up somewhere else. A preview shows
// what would happen before anything is saved.
export default function VolunteerImport({ eventId, onImported }: { eventId: number; onImported: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [report, setReport] = useState<VolunteerImportReport | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = async (dryRun: boolean) => {
    if (!file) return
    setBusy(true)
    setError('')
    setReport(null)
    try {
      setReport(await api.importVolunteers(eventId, file, dryRun))
      if (!dryRun) onImported()
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message || 'Kunne ikke importere filen.'
          : 'Fikk ikke svar fra serveren. Last siden på nytt og se om noe ble importert før du prøver igjen.',
      )
    } finally {
      setBusy(false)
    }
  }

  const unknown = Object.entries(report?.unknown_vakter ?? {})

  return (
    <div className="text-sm text-ink-900">
      <p className="mb-3 text-ink-600">
        Excel eller CSV med kolonnene <strong>E-post</strong> (eller «Personalia»), <strong>Vakter</strong> og{' '}
        <strong>Oppgaver</strong>. Navn, telefon, alder, kvalifikasjoner, meldinger og status tas også med. Ingen får e-post.
      </p>
      <p className="mb-4 text-ink-600">
        Én oppgave gir påmelding til den. Flere oppgaver gir «Hva som helst», og ønskene vises under Planlegging. Reglene for
        påmelding gjelder ikke for importerte, men forhåndsvisningen sier fra om hvem som bryter dem.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <FileInput
          accept=".xlsx,.csv"
          fileName={file?.name}
          chooseLabel="Velg fil"
          changeLabel="Bytt fil"
          onChange={(f) => {
            setFile(f)
            setReport(null)
            setError('')
          }}
        />
        {file && <span className="break-all text-ink-600">{file.name}</span>}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="secondary" disabled={!file || busy} onClick={() => run(true)}>
          Forhåndsvis
        </Button>
        <Button disabled={!file || busy || !report?.dry_run} onClick={() => run(false)}>
          Importer
        </Button>
      </div>
      {busy && <p className="mt-2 text-ink-600">Leser filen …</p>}
      <div className="mt-2">
        <ErrorText>{error}</ErrorText>
      </div>

      {report && (
        <div className="mt-4 flex flex-col gap-2">
          <p className="font-medium">{report.dry_run ? 'Forhåndsvisning (ingenting er lagret)' : 'Importert'}</p>
          <p className="text-ink-600">
            Personer: {report.people_new} nye, {report.people_existing} fantes fra før
            <br />
            Påmeldinger: {report.signups_created} nye, {report.signups_existing} fantes fra før
            {report.x1_created > 0 && ` · ${report.x1_created} X1`}
          </p>
          {report.new_oppgaver.length > 0 && (
            <p className="text-gold-600">Nye oppgaver (sjekk skrivemåten): {report.new_oppgaver.join(', ')}</p>
          )}
          {report.slots_created > 0 && (
            <p className="text-ink-600">
              {report.slots_created === 1 ? '1 oppgave legges på en vakt.' : `${report.slots_created} oppgaver legges på vakter.`}
            </p>
          )}
          {unknown.length > 0 && (
            <p className="text-red-600">
              Vakter som ikke finnes (hoppes over): {unknown.map(([name, count]) => `${name} (${count})`).join(', ')}
            </p>
          )}
          {report.rule_breaks_total > 0 && (
            <details open={report.rule_breaks_total <= 5}>
              <summary className="cursor-pointer text-gold-600">
                {report.rule_breaks_total === 1
                  ? '1 person bryter reglene for vakter på rad'
                  : `${report.rule_breaks_total} personer bryter reglene for vakter på rad`}{' '}
                (importeres likevel)
              </summary>
              <ul className="mt-1 list-disc pl-5 text-ink-600">
                {report.rule_breaks.slice(0, 20).map((b) => (
                  <li key={b.name + b.reason}>
                    {b.name}: {b.reason}
                  </li>
                ))}
                {report.rule_breaks_total > 20 && <li>… og {report.rule_breaks_total - 20} til</li>}
              </ul>
            </details>
          )}
          {report.skipped.length > 0 && (
            <details>
              <summary className="cursor-pointer text-gold-600">Rader som hoppes over ({report.skipped.length})</summary>
              <ul className="mt-1 list-disc pl-5 text-ink-600">
                {report.skipped.map((s) => (
                  <li key={s.row}>
                    Rad {s.row}: {s.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {report.ignored_columns.length > 0 && (
            <p className="text-ink-400">Kolonner som ikke leses: {report.ignored_columns.join(', ')}</p>
          )}
        </div>
      )}
    </div>
  )
}
