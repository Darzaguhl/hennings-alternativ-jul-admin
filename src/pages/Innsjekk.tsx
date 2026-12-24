import { Navigate } from 'react-router-dom'
import { useEvents } from '../context/EventContext'
import { PageHeader } from '../components/ui'
import { worksTheEvent } from '../utils/roles'
import CheckinDesk from '../components/checkin/CheckinDesk'
import DoorCode from '../components/DoorCode'
import ScreenLinks from '../components/ScreenLinks'

// Checking people in at the door. Where they go is planned under Planlegging.
export default function Innsjekk() {
  const { selectedEvent } = useEvents()

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!worksTheEvent(selectedEvent.viewer_role)) return <Navigate to="/planlegging" replace />

  return (
    <div>
      <PageHeader title="Innsjekk" subtitle={selectedEvent.title} />

      <p className="mb-6 text-sm text-ink-600">
        De frivillige sjekker seg inn ved å skanne koden nederst på siden, så vakten velges ut fra klokka og
        påmeldingene deres. Her kan du sjekke inn dem som ikke har telefon.
      </p>

      <CheckinDesk key={selectedEvent.id} eventId={selectedEvent.id} rehearsal={!!selectedEvent.is_rehearsal} />

      <DoorCode eventId={selectedEvent.id} />
      <ScreenLinks eventId={selectedEvent.id} kind="door" />
    </div>
  )
}
