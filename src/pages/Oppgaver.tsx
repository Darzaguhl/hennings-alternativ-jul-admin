import { useEvents } from '../context/EventContext'
import OppgaveCatalogue from '../components/OppgaveCatalogue'
import StaffingProfiles from '../components/StaffingProfiles'
import { PageHeader } from '../components/ui'
import { hasAdminAccess } from '../utils/roles'

// Everything about what an oppgave is and how many it needs, on one page: first how many each needs on a Lav,
// Middels or Høy vakt (anyone who plans can read it), then the catalogue of oppgaver (admins).
export default function Oppgaver() {
  const { selectedEvent } = useEvents()
  const isAdmin = hasAdminAccess(selectedEvent?.viewer_role)

  return (
    <div>
      <PageHeader title="Oppgaver" subtitle="Hva en oppgave er, og hvor mange den trenger" />

      <section className="mb-10" aria-labelledby="bemanning-heading">
        <h2 id="bemanning-heading" className="mb-1 text-lg font-semibold text-green-900">
          Hvor mange hver oppgave trenger
        </h2>
        <p className="mb-4 text-sm text-ink-600">Etter hvor travel vakten er.</p>
        <StaffingProfiles />
      </section>

      {isAdmin && (
        <section aria-labelledby="katalog-heading">
          <h2 id="katalog-heading" className="mb-1 text-lg font-semibold text-green-900">
            Alle oppgaver
          </h2>
          <p className="mb-4 text-sm text-ink-600">Katalogen over oppgaver en vakt kan tilby.</p>
          <OppgaveCatalogue />
        </section>
      )}
    </div>
  )
}
