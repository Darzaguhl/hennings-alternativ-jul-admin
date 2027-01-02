import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useEvents } from '../context/EventContext'
import { visibleSections } from '../nav'
import RehearsalBanner from './RehearsalBanner'
import Avatar from './Avatar'
import { displayName } from '../utils/names'
import OrganisersOnly from './OrganisersOnly'
import { usesDashboard } from '../utils/roles'
import { useOpenFeedback } from '../utils/feedback'

const itemClass = (active: boolean) =>
  `block whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
    active ? 'bg-green-700 text-cream-50' : 'text-cream-100 hover:bg-green-800'
  }`

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `-mb-px whitespace-nowrap border-b-2 px-1 pb-3 text-sm font-medium transition-colors ${
    isActive ? 'border-green-700 text-green-900' : 'border-transparent text-ink-400 hover:text-ink-600'
  }`

export default function Layout() {
  const { user, logout } = useAuth()
  const { events, selectedEvent, selectEvent, loading } = useEvents()
  const { pathname } = useLocation()
  const [accountOpen, setAccountOpen] = useState(false)

  const sections = visibleSections(selectedEvent?.viewer_role)
  // A page under a tab (a volunteer's page) keeps that section highlighted.
  const under = (path: string) => pathname === path || (path !== '/' && pathname.startsWith(`${path}/`))
  const current = sections.find((s) => s.tabs.some((t) => under(t.path)))
  const hasFeedbackTab = current?.tabs.some((t) => t.path === '/tilbakemeldinger')
  const waiting = useOpenFeedback(hasFeedbackTab ? selectedEvent?.id : undefined, pathname)

  // Decided over all arrangements, so picking another year never locks an organiser out.
  if (events.length > 0 && !events.some((e) => usesDashboard(e.viewer_role))) {
    return <OrganisersOnly user={user} onLogout={logout} />
  }

  return (
    // A column down the side on a wide screen; a bar across the top on a phone.
    <div className="flex min-h-screen flex-col md:flex-row">
      {/* Down the side it stays with the window, so the account at the bottom does not move with the page's
          length; on a low window the column scrolls by itself. */}
      <aside className="flex min-w-0 flex-shrink-0 flex-col bg-green-900 px-3 py-3 md:sticky md:top-0 md:h-screen md:w-56 md:overflow-y-auto md:px-4 md:py-6">
        <div className="mb-2 flex items-baseline gap-1.5 px-2 md:mb-8 md:block">
          <p className="font-display text-lg font-semibold text-cream-50">Hennings</p>
          <p className="font-display text-base font-semibold text-gold-300">Alternativ Jul</p>
          <p className="mt-1 hidden text-xs text-cream-200/70 md:block">Admin</p>
        </div>

        {!loading && events.length > 1 && (
          <select
            value={selectedEvent?.id ?? ''}
            onChange={(e) => selectEvent(Number(e.target.value))}
            className="mb-2 rounded-lg md:mb-6 border border-green-700 bg-green-800 px-3 py-2 text-sm text-cream-50"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
                {ev.is_active ? ' (aktiv)' : ''}
                {ev.is_rehearsal ? ' (øvelse)' : ''}
              </option>
            ))}
          </select>
        )}

        <nav className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
          {sections.map((s) => (
            <Link
              key={s.key}
              to={s.tabs[0].path}
              className={itemClass(current?.key === s.key)}
              aria-current={current?.key === s.key ? 'page' : undefined}
            >
              {s.label}
            </Link>
          ))}
        </nav>

        <div className="mt-2 border-t border-green-800 pt-2 md:mt-auto md:pt-3">
          {accountOpen && (
            <div className="mb-1 flex flex-col gap-1">
              <Link to="/profil" onClick={() => setAccountOpen(false)} className={`${itemClass(false)} block w-full text-left`}>
                Min profil
              </Link>
              <button onClick={logout} className={`${itemClass(false)} w-full text-left`}>
                Logg ut
              </button>
            </div>
          )}
          <button
            onClick={() => setAccountOpen((v) => !v)}
            aria-expanded={accountOpen}
            className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-xs text-cream-200/80 hover:bg-green-800"
          >
            {user && <Avatar name={displayName(user)} photo={user.photo} size="h-8 w-8 text-xs" />}
            <span className="min-w-0 flex-1 truncate">{user?.email}</span>
            <span aria-hidden>{accountOpen ? '▾' : '▴'}</span>
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 bg-cream-100 p-4 md:p-8">
        {current && current.tabs.length > 1 && (
          <nav className="mb-6 flex gap-6 overflow-x-auto overflow-y-hidden border-b border-cream-200" aria-label={current.label}>
            {current.tabs.map((t) => (
              <NavLink key={t.path} to={t.path} end className={tabClass}>
                {t.label}
                {t.path === '/tilbakemeldinger' && waiting > 0 && (
                  <span
                    className="ml-1.5 rounded-full bg-green-700 px-1.5 py-0.5 text-xs font-semibold text-cream-50"
                    aria-label={`${waiting} venter på svar`}
                  >
                    {waiting}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        )}
        <RehearsalBanner />
        <Outlet />
      </main>
    </div>
  )
}
