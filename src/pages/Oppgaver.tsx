import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useEvents } from '../context/EventContext'
import OppgaveCatalogue from '../components/OppgaveCatalogue'
import StaffingProfiles from '../components/StaffingProfiles'
import { Button, PageHeader, Segmented } from '../components/ui'
import { hasAdminAccess } from '../utils/roles'

// Two parts, one shown at a time and kept in the address (?del=): the oppgaver themselves (admins), and how many
// each needs on a Lav, Middels or Høy vakt (anyone who plans can read it).
const PARTS = [
  { value: 'oppgaver', label: 'Oppgavene' },
  { value: 'bemanning', label: 'Bemanning' },
] as const
type Part = (typeof PARTS)[number]['value']

export default function Oppgaver() {
  const { selectedEvent } = useEvents()
  const isAdmin = hasAdminAccess(selectedEvent?.viewer_role)
  const [params, setParams] = useSearchParams()
  const part: Part = !isAdmin || params.get('del') === 'bemanning' ? 'bemanning' : 'oppgaver'
  const [adding, setAdding] = useState(false)

  return (
    <div>
      <PageHeader
        title="Oppgaver"
        subtitle={isAdmin ? 'Hva en oppgave er, og hvor mange den trenger' : 'Hvor mange hver oppgave trenger'}
        action={
          isAdmin && part === 'oppgaver' ? (
            <Button onClick={() => setAdding((v) => !v)}>{adding ? 'Lukk' : '+ Ny oppgave'}</Button>
          ) : undefined
        }
      />

      {isAdmin && (
        <div className="mb-6">
          <Segmented label="Del av siden" value={part} onChange={(del) => setParams({ del })} options={[...PARTS]} />
        </div>
      )}

      {/* Both parts stay on the page, only hidden, so that something typed is not lost by looking at the other. */}
      {isAdmin && (
        <div className={part === 'oppgaver' ? 'max-w-3xl' : 'hidden'}>
          <OppgaveCatalogue adding={adding} onAdded={() => setAdding(false)} />
        </div>
      )}
      <div className={part === 'bemanning' ? 'max-w-3xl' : 'hidden'}>
        <StaffingProfiles shown={part === 'bemanning'} />
      </div>
    </div>
  )
}
