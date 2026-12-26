// The public website, for sending volunteers there. Render names the two sites alike (…-admin-preprod and
// …-web-preprod), so it follows from where the dashboard is served unless VITE_WEBSITE_URL says otherwise.
export const websiteUrl = (): string | null => {
  const set = import.meta.env.VITE_WEBSITE_URL as string | undefined
  if (set) return set.replace(/\/$/, '')
  const { hostname } = window.location
  if (hostname === 'localhost') return 'http://localhost:4173'
  return hostname.includes('-admin-') ? `https://${hostname.replace('-admin-', '-web-')}` : null
}
