import { useEvents } from '../context/EventContext'
import LiveStrip from '../components/LiveStrip'
import ReadyPanel from '../components/ReadyPanel'
import TodoPanel from '../components/TodoPanel'
import { Card, PageHeader } from '../components/ui'

// «Oversikt»: what is happening now, what needs doing, and whether everything is set up. Each part says
// nothing when there is nothing to say. Numbers over time and across years are under Historikk.
export default function Dashboard() {
  const { selectedEvent, loading } = useEvents()

  if (loading) return <p className="text-ink-600">Laster …</p>
  if (!selectedEvent) {
    return (
      <Card>
        <p className="text-ink-600">Ingen arrangement er opprettet ennå. Gå til Arrangement for å opprette ett.</p>
      </Card>
    )
  }

  return (
    <div>
      <PageHeader title="Oversikt" subtitle="Det som må gjøres nå, og det som kommer" />

      <LiveStrip eventId={selectedEvent.id} />

      <TodoPanel eventId={selectedEvent.id} />

      <ReadyPanel eventId={selectedEvent.id} />
    </div>
  )
}
