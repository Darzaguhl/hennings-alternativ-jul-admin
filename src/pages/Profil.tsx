import { useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useEvents } from '../context/EventContext'
import Avatar from '../components/Avatar'
import MyHotel from '../components/hotel/MyHotel'
import { Button, Card, ErrorText, PageHeader } from '../components/ui'
import { worksTheEvent } from '../utils/roles'

// «Min profil»: the picture volunteers see of their oppgaveleder once they have checked in.
export default function Profil() {
  const { user } = useAuth()
  const { selectedEvent } = useEvents()
  const [photo, setPhoto] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api.me().then((me) => setPhoto(me.photo ?? null)).catch(() => setError('Kunne ikke laste profilen.'))
  }, [])

  if (!user) return null
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.email

  const run = async (change: () => Promise<string | null>) => {
    setBusy(true)
    setError('')
    try {
      setPhoto(await change())
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Kunne ikke lagre bildet.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PageHeader title="Min profil" subtitle={name} />
      <Card className="max-w-lg">
        <div className="flex items-center gap-4">
          <Avatar name={name} photo={photo} size="h-24 w-24 text-2xl" />
          <p className="text-sm text-ink-600">
            Bildet vises sammen med navnet ditt for dem som har sjekket inn på oppgaven du leder, og for de ansvarlige.
          </p>
        </div>
        {worksTheEvent(selectedEvent?.viewer_role) ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label className="cursor-pointer rounded-full bg-green-700 px-4 py-2 text-sm font-medium text-cream-50">
              {busy ? 'Laster opp …' : photo ? 'Bytt bilde' : 'Last opp bilde'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) run(async () => (await api.uploadPhoto(user.id, file)).photo)
                }}
              />
            </label>
            {photo && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => run(async () => {
                  await api.removePhoto(user.id)
                  return null
                })}
              >
                Fjern bildet
              </Button>
            )}
          </div>
        ) : (
          <p className="mt-4 text-sm text-ink-600">Profilbilde er for ledere, admin og eiere.</p>
        )}
        <ErrorText>{error}</ErrorText>
      </Card>
      <MyHotel />
    </div>
  )
}
