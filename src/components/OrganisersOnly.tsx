import type { User } from '../types'
import { displayName } from '../utils/names'
import { websiteUrl } from '../utils/website'
import Avatar from './Avatar'
import { Button, Card } from './ui'

// What an ordinary volunteer sees if they log in here.
export default function OrganisersOnly({ user, onLogout }: { user: User | null; onLogout: () => void }) {
  const site = websiteUrl()
  return (
    <main className="flex min-h-screen items-center justify-center bg-cream-100 p-4">
      <Card className="w-full max-w-md">
        {user && (
          <div className="mb-3">
            <Avatar name={displayName(user)} photo={user.photo} size="h-16 w-16 text-lg" />
          </div>
        )}
        <h1 className="mb-2 font-display text-xl font-semibold text-green-900">Denne siden er for arrangører</h1>
        <p className="mb-4 text-ink-600">
          Du er logget inn som {user?.email}. Vaktene dine og profilen din finner du på «Min side» på nettsiden, eller i appen.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {site && (
            <a
              href={`${site}/min-side.html`}
              className="rounded-lg bg-green-700 px-4 py-2 text-sm font-medium text-cream-50 hover:bg-green-800"
            >
              Gå til Min side
            </a>
          )}
          <Button variant="secondary" onClick={onLogout}>
            Logg ut
          </Button>
        </div>
      </Card>
    </main>
  )
}
