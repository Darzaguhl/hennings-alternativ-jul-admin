import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useEvents } from '../context/EventContext'
import { Button, Card, PageHeader } from '../components/ui'
import { worksTheEvent } from '../utils/roles'
import CheckinDesk from '../components/checkin/CheckinDesk'
import DoorCode from '../components/DoorCode'
import ScreenLinks from '../components/ScreenLinks'

// Checking people in at the door. Where they go is planned under Planlegging.
export default function Innsjekk() {
  const { selectedEvent } = useEvents()
  const [showCode, setShowCode] = useState(false)

  if (!selectedEvent) return <p className="text-ink-600">Ingen arrangement valgt.</p>
  if (!worksTheEvent(selectedEvent.viewer_role)) return <Navigate to="/planlegging" replace />

  return (
    <div>
      <PageHeader title="Innsjekk" subtitle="Hvem som har kommet, koden ved inngangen og innsjekk for hånd" />

      <p className="mb-6 text-sm text-ink-600">
        De frivillige sjekker seg inn ved å skanne innsjekk-koden ved inngangen, så vakten velges ut fra klokka og
        påmeldingene deres. Her kan du sjekke inn dem som ikke har telefon.
      </p>

      <CheckinDesk key={selectedEvent.id} eventId={selectedEvent.id} rehearsal={!!selectedEvent.is_rehearsal} />

      {/* The same columns as the desk above, so that the cards line up under it. */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,17rem)]">
        <div className="flex min-w-0 flex-col gap-4">
      {showCode ? (
        <DoorCode eventId={selectedEvent.id} onHide={() => setShowCode(false)} />
      ) : (
        <Card className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-600">Innsjekk-kode</h2>
          <Button variant="secondary" onClick={() => setShowCode(true)}>
            Vis koden
          </Button>
        </Card>
      )}
      <ScreenLinks eventId={selectedEvent.id} kind="door" />
        </div>
      </div>
    </div>
  )
}
