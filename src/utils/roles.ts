import type { ViewerRole } from '../types'

// Owner is a strictly-more-privileged admin (see backend Event.is_owner /
// is_admin) -- anywhere "admin" access is required, owner must
// pass too. Only isOwner() is used for the one place that's owner-only:
// granting/revoking owner or admin membership.
export const hasAdminAccess = (role: ViewerRole | undefined) => role === 'owner' || role === 'admin'
export const isOwner = (role: ViewerRole | undefined) => role === 'owner'

// Running the event, as opposed to setting it up: eiere, admins and ledere.
export const canRunEvent = (role: ViewerRole | undefined) => hasAdminAccess(role) || role === 'leder'
// Everyone who works the door and the floor, koordinators too.
export const worksTheEvent = (role: ViewerRole | undefined) => canRunEvent(role) || role === 'checkin_staff'
