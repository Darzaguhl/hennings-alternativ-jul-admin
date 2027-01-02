import type { SocialProviders } from '../auth/social'
import type {
  AISettings,
  ArrivalVakt,
  Assignment,
  DoorCodeReply,
  DoorScreen,
  FeedbackItem,
  FeedbackList,
  Board,
  Commendation,
  Rating,
  RatingLevel,
  AttendanceDay,
  CrmImportReport,
  CrmSummary,
  Artist,
  HotelBooking,
  HotelRequest,
  SignupPerson,
  SignupAnswer,
  MyHotelRequest,
  ProgrammeSlot,
  ArtistApplication,
  ArtistContact,
  ArtistHistoryEvent,
  Donor,
  DonorContact,
  DonorHistory,
  DonorMessage,
  DonorNoteKind,
  DonorMessageStatus,
  SignupMailMode,
  ForecastRow,
  GuestCount,
  PipelineView,
  PlanLine,
  Standing,
  StandingLevel,
  StandingOverrideLevel,
  Event,
  PracticeLink,
  MatLayout,
  MatOrder,
  MatOverview,
  MatRole,
  Invite,
  InventoryCategory,
  InventoryItem,
  InventorySummaryRow,
  InvitePreview,
  Membership,
  MembershipRole,
  OppgaveHistoryEntry,
  OppgaveSlot,
  PlacementsUnpublished,
  Ready,
  Todo,
  WorkPackage,
  WorkPackageInput,
  DrivePerson,
  DriveRun,
  DriveRunInput,
  DriveStop,
  DriveStopInput,
  WorkTask,
  Shift,
  ShiftConflict,
  Skill,
  LeaderGrid,
  Staffing,
  StaffingStandard,
  IncidentAlerts,
  IncidentKind,
  LiveEntry,
  LiveResponse,
  Suggestion,
  User,
  VaktProgress,
  VolunteerImportReport,
  VolunteerProfile,
  X1Signup,
} from '../types'
import { fetchWithin } from '../utils/fetchWithin'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL as string

// Generous, because a sleeping server takes most of a minute to wake. Uploads and imports take longer still.
const WAIT_MS = 60_000
const UPLOAD_WAIT_MS = 180_000
const send = (url: string, init?: RequestInit) =>
  fetchWithin(init?.body instanceof FormData ? UPLOAD_WAIT_MS : WAIT_MS, url, init)

const ACCESS_KEY = 'haj_admin_access'
const REFRESH_KEY = 'haj_admin_refresh'

export const tokenStore = {
  getAccess: () => localStorage.getItem(ACCESS_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
  set: (access: string, refresh: string) => {
    localStorage.setItem(ACCESS_KEY, access)
    localStorage.setItem(REFRESH_KEY, refresh)
  },
  setAccess: (access: string) => localStorage.setItem(ACCESS_KEY, access),
  clear: () => {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
  },
}

// Set by AuthProvider on mount so a dead session (both the access token
// expired AND the refresh call failing, e.g. because the backend is still
// waking up from Render free-tier sleep) clears React's user state and
// lets the existing <ProtectedRoute> redirect via React Router. A hard
// window.location.assign('/login') from here used to do this instead --
// same anti-pattern already fixed once for login() (see "Fix wrong-
// password login showing as a page reload/not-found") -- forcing a real
// browser navigation out from under an in-flight SPA render is exactly
// what was producing the same "Not Found" flash on refresh right after a
// backend restart.
let onSessionExpired: (() => void) | null = null
export const setSessionExpiredHandler = (fn: (() => void) | null) => {
  onSessionExpired = fn
}

export class ApiError extends Error {
  status: number
  body: unknown
  constructor(status: number, body: unknown, message: string) {
    super(message)
    this.status = status
    this.body = body
  }
}

const extractErrorMessage = (body: unknown): string => {
  if (body && typeof body === 'object') {
    const obj = body as Record<string, unknown>
    if (typeof obj.detail === 'string') return obj.detail
    const firstKey = Object.keys(obj)[0]
    if (firstKey) {
      const value = obj[firstKey]
      if (Array.isArray(value) && typeof value[0] === 'string') return value[0]
      if (typeof value === 'string') return value
    }
  }
  return 'Noe gikk galt. Prøv igjen.'
}

let refreshPromise: Promise<string | null> | null = null

// Renews the access token. Returns null only when the session is over (nothing to renew with, or the server
// refused it); a network or server problem throws instead, so it never signs anyone out. The server gives a
// new refresh token every time and refuses the old one, so both have to be saved.
const renewTokens = async (failedAccess: string | null): Promise<string | null> => {
  // Another request or tab may have renewed while this one was waiting.
  const renewedElsewhere = () => {
    const access = tokenStore.getAccess()
    return access && access !== failedAccess ? access : null
  }
  if (renewedElsewhere()) return renewedElsewhere()
  const refresh = tokenStore.getRefresh()
  if (!refresh) return null
  const res = await send(`${API_BASE_URL}/api/token/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh }),
  })
  if (res.status === 401) return renewedElsewhere()
  if (!res.ok) throw new ApiError(res.status, null, 'Fikk ikke kontakt med serveren. Prøv igjen.')
  const data = (await res.json()) as { access: string; refresh?: string }
  // Signed out (or in as someone else) while we waited: don't bring the old session back.
  if (tokenStore.getRefresh() !== refresh) return tokenStore.getAccess()
  tokenStore.set(data.access, data.refresh ?? refresh)
  return data.access
}

// One renewal at a time: shared between requests in this tab, and locked across tabs where the browser can.
const refreshAccessToken = (failedAccess: string | null): Promise<string | null> => {
  if (!refreshPromise) {
    const renew = () => renewTokens(failedAccess)
    refreshPromise = (
      navigator.locks ? Promise.resolve(navigator.locks.request('haj-admin-token', renew)) : renew()
    ).finally(() => {
      refreshPromise = null
    })
  }
  return refreshPromise
}

interface RequestOptions {
  method?: string
  body?: unknown
  params?: Record<string, string | number | undefined>
}

const buildUrl = (path: string, params?: RequestOptions['params']) => {
  const url = new URL(`${API_BASE_URL}${path}`)
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) url.searchParams.set(key, String(value))
    })
  }
  return url.toString()
}

async function request<T>(path: string, options: RequestOptions = {}, retry = true): Promise<T> {
  const access = tokenStore.getAccess()
  // A FormData body (photo uploads) must NOT get 'Content-Type:
  // application/json' or JSON.stringify -- fetch sets the correct
  // multipart boundary itself as long as we leave Content-Type unset.
  const isFormData = options.body instanceof FormData
  const res = await send(buildUrl(path, options.params), {
    method: options.method ?? 'GET',
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(access ? { Authorization: `Bearer ${access}` } : {}),
    },
    body: isFormData ? (options.body as FormData) : options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })

  if (res.status === 401 && retry) {
    const newAccess = await refreshAccessToken(access)
    if (newAccess) return request<T>(path, options, false)
    tokenStore.clear()
    onSessionExpired?.()
    throw new ApiError(401, null, 'Session expired')
  }

  if (res.status === 204) return undefined as T

  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, body, extractErrorMessage(body))
  return body as T
}

export const api = {
  // Unauthenticated, and a wrong-password 401 here is a normal outcome, not
  // an expired session — bypass request()'s refresh-then-hard-redirect logic
  // so the error surfaces inline on the login form instead of reloading the page.
  login: (email: string, password: string) =>
    send(`${API_BASE_URL}/api/token/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }).then(async (res) => {
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new ApiError(res.status, body, extractErrorMessage(body))
      return body as { access: string; refresh: string }
    }),

  // Whether the Azure sign-in is switched on, plus its public client ID and sign-in address.
  // Unauthenticated; any failure just means "no social sign-in".
  socialProviders: (): Promise<SocialProviders> =>
    send(`${API_BASE_URL}/api/auth/social/providers/`)
      .then((res) => (res.ok ? res.json() : {}))
      .catch(() => ({})),

  // Like login(): a refusal (no account, password account...) is a normal
  // outcome shown inline, so bypass request()'s refresh/session-expired logic.
  // create:false -- signing in here is pointless without an existing account.
  socialLogin: (provider: string, idToken: string) =>
    send(`${API_BASE_URL}/api/auth/social/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, id_token: idToken, create: false }),
    }).then(async (res) => {
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new ApiError(res.status, body, extractErrorMessage(body))
      return body as { access: string; refresh: string }
    }),

  // ---- Donor / food CRM ----
  donorMessages: (status?: DonorMessageStatus, topic?: 'donor' | 'volunteer', mailbox?: string) =>
    request<DonorMessage[]>('/api/donor-messages/', { params: { status, topic, mailbox } }),
  mailboxes: () => request<string[]>('/api/donor-messages/mailboxes/'),
  moveToHotel: (id: number) => request<DonorMessage>(`/api/donor-messages/${id}/to-hotel/`, { method: 'POST' }),
  moveToArtists: (id: number) => request<DonorMessage>(`/api/donor-messages/${id}/to-artists/`, { method: 'POST' }),
  programme: () => request<ProgrammeSlot[]>('/api/programme/'),
  createSlot: (data: Partial<ProgrammeSlot>) => request<ProgrammeSlot>('/api/programme/', { method: 'POST', body: data }),
  updateSlot: (id: number, data: Partial<ProgrammeSlot>) => request<ProgrammeSlot>(`/api/programme/${id}/`, { method: 'PATCH', body: data }),
  deleteSlot: (id: number) => request<void>(`/api/programme/${id}/`, { method: 'DELETE' }),
  hotelBookings: () => request<HotelBooking[]>('/api/hotel-bookings/'),
  sendHotelMail: (id: number) => request<HotelBooking>(`/api/hotel-bookings/${id}/send/`, { method: 'POST' }),
  decideSignup: (event: number, user: number, shifts: number[], action: SignupAnswer, message: string) =>
    request<{ changed: number[] }>('/api/signups/decide/', { method: 'POST', body: { event, user, shifts, action, message } }),
  saveSignupNote: (event: number, user: number, comment: string) =>
    request<{ comment: string }>('/api/signups/note/', { method: 'PUT', body: { event, user, comment } }),
  signups: (eventId: number) => request<SignupPerson[]>('/api/signups/', { params: { event: eventId } }),
  hotelRequests: () => request<HotelRequest[]>('/api/hotel-requests/'),
  declineHotelRequest: (id: number) => request<HotelRequest>(`/api/hotel-requests/${id}/decline/`, { method: 'POST' }),
  myHotelRequest: () => request<MyHotelRequest>('/api/my-hotel-request/'),
  saveMyHotelRequest: (nights: string[], note: string) =>
    request<MyHotelRequest>('/api/my-hotel-request/', { method: 'PUT', body: { nights, note } }),
  withdrawMyHotelRequest: () => request<MyHotelRequest>('/api/my-hotel-request/', { method: 'DELETE' }),
  createHotelBooking: (data: Partial<HotelBooking>) => request<HotelBooking>('/api/hotel-bookings/', { method: 'POST', body: data }),
  updateHotelBooking: (id: number, data: Partial<HotelBooking>) =>
    request<HotelBooking>(`/api/hotel-bookings/${id}/`, { method: 'PATCH', body: data }),
  deleteHotelBooking: (id: number) => request<void>(`/api/hotel-bookings/${id}/`, { method: 'DELETE' }),
  artists: () => request<Artist[]>('/api/artists/'),
  createArtist: (data: Partial<Artist>) => request<Artist>('/api/artists/', { method: 'POST', body: data }),
  updateArtist: (id: number, data: Partial<Artist>) => request<Artist>(`/api/artists/${id}/`, { method: 'PATCH', body: data }),
  deleteArtist: (id: number) => request<void>(`/api/artists/${id}/`, { method: 'DELETE' }),
  mergeArtist: (id: number, into: number) => request<Artist>(`/api/artists/${id}/merge/`, { method: 'POST', body: { into } }),
  lookupArtist: (id: number) => request<Artist>(`/api/artists/${id}/lookup/`, { method: 'POST' }),
  artistHistory: (id: number) => request<{ events: ArtistHistoryEvent[] }>(`/api/artists/${id}/history/`),
  createArtistApplication: (artist: number) =>
    request<ArtistApplication>('/api/artist-applications/', { method: 'POST', body: { artist } }),
  updateArtistApplication: (id: number, data: Partial<ArtistApplication>) =>
    request<ArtistApplication>(`/api/artist-applications/${id}/`, { method: 'PATCH', body: data }),
  rateArtist: (applicationId: number, stars: number, comment: string) =>
    request<ArtistApplication>(`/api/artist-applications/${applicationId}/rate/`, { method: 'POST', body: { stars, comment } }),
  createArtistContact: (data: Partial<ArtistContact>) =>
    request<ArtistContact>('/api/artist-contacts/', { method: 'POST', body: data }),
  updateArtistContact: (id: number, data: Partial<ArtistContact>) =>
    request<ArtistContact>(`/api/artist-contacts/${id}/`, { method: 'PATCH', body: data }),
  deleteArtistContact: (id: number) => request<void>(`/api/artist-contacts/${id}/`, { method: 'DELETE' }),
  createArtistNote: (data: { artist: number; kind: DonorNoteKind; text: string; occurred_on: string }) =>
    request<unknown>('/api/artist-notes/', { method: 'POST', body: data }),
  deleteArtistNote: (id: number) => request<void>(`/api/artist-notes/${id}/`, { method: 'DELETE' }),
  applySignupMessage: (id: number, actions: number[]) =>
    request<DonorMessage>(`/api/donor-messages/${id}/apply/`, { method: 'POST', body: { actions } }),
  undoSignupMessage: (id: number) => request<DonorMessage>(`/api/donor-messages/${id}/undo/`, { method: 'POST' }),
  createDonorMessage: (data: Partial<DonorMessage>) =>
    request<DonorMessage>('/api/donor-messages/', { method: 'POST', body: data }),
  updateDonorMessage: (id: number, data: Partial<DonorMessage>) =>
    request<DonorMessage>(`/api/donor-messages/${id}/`, { method: 'PATCH', body: data }),
  deleteDonorMessage: (id: number) => request<void>(`/api/donor-messages/${id}/`, { method: 'DELETE' }),
  addPlanGood: (id: number, data: { item: number; item_name: string; quantity: string | null; unit: string; donor_name: string }) =>
    request<DonorMessage>(`/api/donor-messages/${id}/add-plan/`, { method: 'POST', body: data }),
  foodItems: () => request<{ id: number; name: string }[]>('/api/food-items/'),
  applyPlanSuggestion: (id: number, line: number) =>
    request<DonorMessage>(`/api/donor-messages/${id}/apply-plan/`, { method: 'POST', body: { line } }),
  undoPlanSuggestion: (id: number, line: number) =>
    request<DonorMessage>(`/api/donor-messages/${id}/undo-plan/`, { method: 'POST', body: { line } }),
  sortDonorMessage: (id: number) => request<DonorMessage>(`/api/donor-messages/${id}/sort/`, { method: 'POST' }),
  draftDonorMessage: (id: number, instruction: string) =>
    request<DonorMessage>(`/api/donor-messages/${id}/draft/`, { method: 'POST', body: { instruction } }),
  donors: (params: { search?: string; relationship?: string } = {}) => request<Donor[]>('/api/donors/', { params }),
  createDonor: (data: Partial<Donor>) => request<Donor>('/api/donors/', { method: 'POST', body: data }),
  updateDonor: (id: number, data: Partial<Donor>) => request<Donor>(`/api/donors/${id}/`, { method: 'PATCH', body: data }),
  deleteDonor: (id: number) => request<void>(`/api/donors/${id}/`, { method: 'DELETE' }),
  mergeDonor: (id: number, into: number) =>
    request<Donor>(`/api/donors/${id}/merge/`, { method: 'POST', body: { into } }),
  donorHistory: (id: number) => request<DonorHistory>(`/api/donors/${id}/history/`),
  // A thank-you to read and send oneself, from what arrived that year. Nothing is saved or sent.
  thankDraft: (id: number, year: number, instruction: string) =>
    request<{ subject: string; body: string; email: string; ai: boolean; ai_message: string }>(`/api/donors/${id}/thank-draft/`, {
      method: 'POST',
      body: { year, instruction },
    }),
  // One thank-you for everything a giver gave that year; says what it changed, for «Angre».
  thankDonor: (id: number, year: number) =>
    request<{ thanked: number[]; previous_last_contacted_on: string | null }>(`/api/donors/${id}/thank/`, { method: 'POST', body: { year } }),
  createDonorNote: (data: { donor: number; kind: DonorNoteKind; text: string; occurred_on: string }) =>
    request<unknown>('/api/donor-notes/', { method: 'POST', body: data }),
  deleteDonorNote: (id: number) => request<void>(`/api/donor-notes/${id}/`, { method: 'DELETE' }),
  createDonorContact: (data: Partial<DonorContact>) =>
    request<DonorContact>('/api/donor-contacts/', { method: 'POST', body: data }),
  updateDonorContact: (id: number, data: Partial<DonorContact>) =>
    request<DonorContact>(`/api/donor-contacts/${id}/`, { method: 'PATCH', body: data }),
  deleteDonorContact: (id: number) => request<void>(`/api/donor-contacts/${id}/`, { method: 'DELETE' }),
  planLines: (params: { year?: number; donor?: number; view?: PipelineView }) => request<PlanLine[]>('/api/plan-lines/', { params }),
  createPlanLine: (data: Record<string, unknown>) => request<PlanLine>('/api/plan-lines/', { method: 'POST', body: data }),
  updatePlanLine: (id: number, data: Record<string, unknown>) =>
    request<PlanLine>(`/api/plan-lines/${id}/`, { method: 'PATCH', body: data }),
  deletePlanLine: (id: number) => request<void>(`/api/plan-lines/${id}/`, { method: 'DELETE' }),
  guestCounts: (year: number) => request<GuestCount[]>('/api/guest-counts/', { params: { year } }),
  createGuestCount: (data: { date: string; guests: number; note?: string }) =>
    request<GuestCount>('/api/guest-counts/', { method: 'POST', body: data }),
  deleteGuestCount: (id: number) => request<void>(`/api/guest-counts/${id}/`, { method: 'DELETE' }),
  crmSummary: (year?: number) => request<CrmSummary>('/api/crm/summary/', { params: { year } }),
  crmForecast: (year: number, expectedGuests?: number) =>
    request<{ year: number; guest_totals: Record<string, number>; items: ForecastRow[] }>('/api/crm/forecast/', {
      params: { year, expected_guests: expectedGuests },
    }),
  crmPlanYear: (year: number, expectedGuests?: number) =>
    request<{ year: number; created: number; existing: number; skipped_dropped: number }>('/api/crm/plan-year/', {
      method: 'POST',
      body: { year, expected_guests: expectedGuests },
    }),
  crmImport: (file: File, dryRun: boolean) => {
    const form = new FormData()
    form.append('file', file)
    form.append('dry_run', dryRun ? 'true' : 'false')
    return request<CrmImportReport>('/api/crm/import/', { method: 'POST', body: form })
  },

  importVolunteers: (eventId: number, file: File, dryRun: boolean) => {
    const form = new FormData()
    form.append('file', file)
    form.append('dry_run', dryRun ? 'true' : 'false')
    return request<VolunteerImportReport>(`/api/events/${eventId}/import-volunteers/`, { method: 'POST', body: form })
  },
  arrivals: (eventId: number) => request<{ date: string; vakter: ArrivalVakt[] }>(`/api/events/${eventId}/arrivals/`),

  me: () => request<User>('/api/users/me/'),
  // The invented people of an øvelse are left out unless the event being looked at is that øvelse.
  users: (rehearsal = false) => request<User[]>('/api/users/', { params: rehearsal ? { rehearsal: 1 } : undefined }),
  // Everyone who may turn up at the door: only their id, name and e-mail.
  doorPeople: (rehearsal = false) => request<User[]>('/api/users/', { params: { door: 1, ...(rehearsal ? { rehearsal: 1 } : {}) } }),
  eraseUser: (userId: number) => request<void>(`/api/users/${userId}/erase/`, { method: 'POST' }),
  deleteUser: (userId: number) => request<void>(`/api/users/${userId}/`, { method: 'DELETE' }),
  userProfile: (userId: number) => request<VolunteerProfile>(`/api/users/${userId}/profile/`),
  standing: (userId: number) => request<Standing>(`/api/standings/${userId}/`),
  userNotes: (userId: number) => request<{ id: number; email: string; admin_notes: string }>(`/api/users/${userId}/notes/`),
  updateUserNotes: (userId: number, adminNotes: string) =>
    request<{ id: number; email: string; admin_notes: string }>(`/api/users/${userId}/notes/`, {
      method: 'PATCH',
      body: { admin_notes: adminNotes },
    }),

  events: () => request<Event[]>('/api/events/'),
  createEvent: (data: Partial<Event>) => request<Event>('/api/events/', { method: 'POST', body: data }),
  // notify_volunteers: whether a changed volunteer_info is announced (the server's answer is yes if left out).
  updateEvent: (id: number, data: Partial<Event> & { notify_volunteers?: boolean; set_signups_open?: boolean }) =>
    request<Event>(`/api/events/${id}/`, { method: 'PATCH', body: data }),
  startRehearsal: () => request<Event>('/api/events/rehearsal/', { method: 'POST' }),
  restartRehearsal: (id: number) => request<Event>(`/api/events/${id}/rehearsal/restart/`, { method: 'POST' }),
  deleteEvent: (id: number) => request<void>(`/api/events/${id}/`, { method: 'DELETE' }),
  eventMap: (eventId: number) => request<{ html: string; can_edit: boolean }>(`/api/events/${eventId}/map/`),
  saveMapItem: (eventId: number, kind: 'places' | 'rooms', key: string, item: object) =>
    request<void>(`/api/events/${eventId}/map/${kind}/${encodeURIComponent(key)}/`, { method: 'PUT', body: item }),
  removeMapItem: (eventId: number, kind: 'places' | 'rooms', key: string) =>
    request<void>(`/api/events/${eventId}/map/${kind}/${encodeURIComponent(key)}/`, { method: 'DELETE' }),
  uploadVenueMap: (files: File[]) => {
    const body = new FormData()
    files.forEach((file) => body.append('files', file))
    return request<{ uploaded_at: string }>('/api/venue-map/', { method: 'POST', body })
  },
  activateEvent: (id: number) => request<Event>(`/api/events/${id}/activate/`, { method: 'POST' }),
  deactivateEvent: (id: number) => request<Event>(`/api/events/${id}/deactivate/`, { method: 'POST' }),

  shifts: (eventId: number) => request<Shift[]>('/api/shifts/', { params: { event: eventId } }),
  createShift: (data: Partial<Shift> & { event: number }) =>
    request<Shift>('/api/shifts/', { method: 'POST', body: data }),
  updateShift: (id: number, data: Partial<Shift>) =>
    request<Shift>(`/api/shifts/${id}/`, { method: 'PATCH', body: data }),
  deleteShift: (id: number) => request<void>(`/api/shifts/${id}/`, { method: 'DELETE' }),
  shiftAssignments: (id: number) => request<Assignment[]>(`/api/shifts/${id}/assignments/`),

  commendations: (params: { event?: number; shift?: number; user?: number }) =>
    request<Commendation[]>('/api/commendations/', { params }),
  createCommendation: (data: { shift: number; user: number; note?: string }) =>
    request<Commendation>('/api/commendations/', { method: 'POST', body: data }),
  deleteCommendation: (id: number) => request<void>(`/api/commendations/${id}/`, { method: 'DELETE' }),
  ratings: (params: { event?: number; shift?: number; user?: number }) =>
    request<Rating[]>('/api/ratings/', { params }),
  createRating: (data: { shift: number; user: number; level: RatingLevel; note?: string }) =>
    request<Rating>('/api/ratings/', { method: 'POST', body: data }),
  updateRating: (id: number, data: { level?: RatingLevel; note?: string }) =>
    request<Rating>(`/api/ratings/${id}/`, { method: 'PATCH', body: data }),
  deleteRating: (id: number) => request<void>(`/api/ratings/${id}/`, { method: 'DELETE' }),
  eventAttendance: (eventId: number) =>
    request<{ event: number; days: AttendanceDay[] }>(`/api/events/${eventId}/attendance/`),
  excuseAbsence: (eventId: number, data: { date: string; user_id?: number; shift?: number; all?: boolean; note?: string }) =>
    request<{ excused: number }>(`/api/events/${eventId}/attendance/excuse/`, { method: 'POST', body: data }),
  unexcuseAbsence: (eventId: number, userId: number, date: string, shift?: number) =>
    request<void>(`/api/events/${eventId}/attendance/excuse/`, { method: 'DELETE', body: { user_id: userId, date, shift } }),
  standings: (params: { standing?: StandingLevel } = {}) => request<Standing[]>('/api/standings/', { params }),
  setStandingOverride: (userId: number, data: { level: StandingOverrideLevel; note: string }) =>
    request<Standing>(`/api/standings/${userId}/override/`, { method: 'PUT', body: data }),
  clearStandingOverride: (userId: number) =>
    request<void>(`/api/standings/${userId}/override/`, { method: 'DELETE' }),

  shiftConflicts: (eventId: number) =>
    request<ShiftConflict[]>('/api/shift-conflicts/', { params: { event: eventId } }),
  createShiftConflict: (eventId: number, shiftAId: number, shiftBId: number) =>
    request<ShiftConflict>('/api/shift-conflicts/', {
      method: 'POST',
      body: { event: eventId, shift_a: shiftAId, shift_b: shiftBId },
    }),
  deleteShiftConflict: (id: number) => request<void>(`/api/shift-conflicts/${id}/`, { method: 'DELETE' }),

  oppgaveSlots: (params: { event?: number; shift?: number }) =>
    request<OppgaveSlot[]>('/api/oppgave-slots/', { params }),
  createOppgaveSlot: (shiftId: number, skillId: number, capacity: number | null) =>
    request<OppgaveSlot>('/api/oppgave-slots/', {
      method: 'POST',
      body: { shift: shiftId, skill: skillId, capacity },
    }),
  planning: (eventId: number) => request<VaktProgress[]>(`/api/events/${eventId}/planning/`),
  staffing: (eventId: number) => request<Staffing>(`/api/events/${eventId}/staffing/`),
  saveStaffing: (eventId: number, standards: StaffingStandard[]) =>
    request<Staffing>(`/api/events/${eventId}/staffing/`, { method: 'PUT', body: { standards } }),
  unpublishedPlacements: (eventId: number) =>
    request<PlacementsUnpublished>(`/api/events/${eventId}/placements/unpublished/`),
  publishPlacements: (eventId: number) =>
    request<{ new: number; changed: number; removed: number; people: number; practice_links?: PracticeLink[] }>(
      `/api/events/${eventId}/placements/publish/`,
      { method: 'POST' },
    ),
  ready: (eventId: number) => request<Ready>(`/api/events/${eventId}/ready/`),
  todo: (eventId: number) => request<Todo>(`/api/events/${eventId}/todo/`),
  workPackages: (eventId: number, shiftId?: number) =>
    request<WorkPackage[]>('/api/work-packages/', { params: { event: eventId, shift: shiftId } }),
  driveRuns: (eventId: number) => request<DriveRun[]>('/api/drive-runs/', { params: { event: eventId } }),
  drivePeople: (eventId: number, date: string) =>
    request<DrivePerson[]>('/api/drive-runs/people/', { params: { event: eventId, date } }),
  driveWaiting: (eventId: number, date: string) =>
    request<{ waiting: number }>('/api/drive-runs/generate/', { params: { event: eventId, date } }),
  generateDriveRuns: (eventId: number, date: string) =>
    request<{ added: number }>('/api/drive-runs/generate/', { method: 'POST', body: { event: eventId, date } }),
  createDriveRun: (eventId: number, data: DriveRunInput) =>
    request<DriveRun>('/api/drive-runs/', { method: 'POST', body: { event: eventId, ...data } }),
  updateDriveRun: (id: number, data: Partial<DriveRunInput>) =>
    request<DriveRun>(`/api/drive-runs/${id}/`, { method: 'PATCH', body: data }),
  deleteDriveRun: (id: number) => request<void>(`/api/drive-runs/${id}/`, { method: 'DELETE' }),
  sendDriveRun: (id: number) => request<{ told: number; run: DriveRun }>(`/api/drive-runs/${id}/send/`, { method: 'POST' }),
  addDriveStop: (runId: number, data: DriveStopInput) =>
    request<DriveRun>(`/api/drive-runs/${runId}/stops/`, { method: 'POST', body: data }),
  updateDriveStop: (id: number, data: Partial<DriveStopInput> & { done?: boolean }) =>
    request<DriveStop>(`/api/drive-stops/${id}/`, { method: 'PATCH', body: data }),
  deleteDriveStop: (id: number) => request<void>(`/api/drive-stops/${id}/`, { method: 'DELETE' }),
  workPackage: (id: number) => request<WorkPackage>(`/api/work-packages/${id}/`),
  createWorkPackage: (data: WorkPackageInput) => request<WorkPackage>('/api/work-packages/', { method: 'POST', body: data }),
  updateWorkPackage: (id: number, data: Partial<WorkPackageInput>) =>
    request<WorkPackage>(`/api/work-packages/${id}/`, { method: 'PATCH', body: data }),
  deleteWorkPackage: (id: number) => request<void>(`/api/work-packages/${id}/`, { method: 'DELETE' }),
  addWorkTask: (packageId: number, title: string, instructions = '') =>
    request<WorkTask>(`/api/work-packages/${packageId}/tasks/`, { method: 'POST', body: { title, instructions } }),
  updateWorkTask: (id: number, data: Partial<{ title: string; instructions: string; position: number; done: boolean }>) =>
    request<WorkTask>(`/api/work-tasks/${id}/`, { method: 'PATCH', body: data }),
  deleteWorkTask: (id: number) => request<void>(`/api/work-tasks/${id}/`, { method: 'DELETE' }),
  copyWorkPackages: (eventId: number, fromEvent: number) =>
    request<{ copied: number; skipped: number }>(`/api/events/${eventId}/work-packages/copy/`, {
      method: 'POST',
      body: { from_event: fromEvent },
    }),
  feedback: (eventId: number, all = false) =>
    request<FeedbackList>(`/api/events/${eventId}/feedback/${all ? '?status=all' : ''}`),
  handleFeedback: (eventId: number, id: number, status: 'new' | 'handled' | 'dismissed', note = '') =>
    request<FeedbackItem>(`/api/events/${eventId}/feedback/${id}/handle/`, { method: 'POST', body: { status, note } }),
  // `auto`: the page has just shown it, which only counts where the event asks for that.
  readFeedback: (eventId: number, id: number, auto = false) =>
    request<FeedbackItem>(`/api/events/${eventId}/feedback/${id}/read/`, { method: 'POST', body: { auto } }),
  replyFeedback: (eventId: number, id: number, message: string) =>
    request<FeedbackItem>(`/api/events/${eventId}/feedback/${id}/reply/`, { method: 'POST', body: { message } }),
  userFeedback: (userId: number) => request<{ items: FeedbackItem[] }>(`/api/users/${userId}/feedback/`),
  aiSettings: (eventId: number) => request<AISettings>(`/api/events/${eventId}/ai/`),
  saveAiSettings: (eventId: number, body: { provider: string; model: string; base_url: string; signup_mail_mode?: SignupMailMode }) =>
    request<AISettings>(`/api/events/${eventId}/ai/`, { method: 'PUT', body }),
  testAi: (eventId: number) =>
    request<{ ok: boolean; model?: string; ms?: number; message?: string }>(`/api/events/${eventId}/ai/test/`, {
      method: 'POST',
    }),
  leaderGrid: (eventId: number) => request<LeaderGrid>(`/api/events/${eventId}/leader-grid/`),
  board: (shiftId: number) => request<Board>(`/api/shifts/${shiftId}/board/`),
  live: (eventId: number) => request<LiveResponse>(`/api/events/${eventId}/live/`),
  incidents: (eventId: number) =>
    request<{ log: LiveEntry[]; incident_kinds: IncidentKind[] }>(`/api/events/${eventId}/incidents/`),
  reportIncident: (eventId: number, body: { shift: number; slot: number | null; kind: string; text: string; urgent: boolean }) =>
    request<{ id: number }>(`/api/events/${eventId}/incidents/`, { method: 'POST', body }),
  handleIncident: (eventId: number, incidentId: number, resolution: string) =>
    request<{ open: boolean }>(`/api/events/${eventId}/incidents/${incidentId}/handle/`, { method: 'POST', body: { resolution } }),
  askForHelp: (eventId: number, slot: number, needed: number, note: string) =>
    request<{ id: number }>(`/api/events/${eventId}/help/`, { method: 'POST', body: { slot, needed, note } }),
  sendHelp: (eventId: number, requestId: number, userId: number) =>
    request<{ sent: number; open: boolean }>(`/api/events/${eventId}/help/${requestId}/send/`, {
      method: 'POST',
      body: { user_id: userId },
    }),
  closeHelp: (eventId: number, requestId: number) =>
    request<{ open: boolean }>(`/api/events/${eventId}/help/${requestId}/close/`, { method: 'POST' }),
  markOnStation: (shiftId: number, userIds: number[], on: boolean) =>
    request<{ updated: number }>(`/api/shifts/${shiftId}/on-station/`, { method: 'POST', body: { user_ids: userIds, on } }),
  suggest: (shiftId: number) => request<Suggestion>(`/api/shifts/${shiftId}/suggest/`),
  applySuggestion: (shiftId: number, placements: { user_id: number; slot: number }[]) =>
    request<{ placed: number }>(`/api/shifts/${shiftId}/apply-suggestion/`, { method: 'POST', body: { placements } }),
  place: (shiftId: number, userIds: number[], slot: number | null) =>
    request<{ placed: number; removed: number }>(`/api/shifts/${shiftId}/place/`, {
      method: 'POST',
      body: { user_ids: userIds, slot },
    }),
  uploadPhoto: (userId: number, file: File) => {
    const body = new FormData()
    body.append('photo', file)
    return request<{ photo: string }>(`/api/users/${userId}/photo/`, { method: 'POST', body })
  },
  removePhoto: (userId: number) => request<void>(`/api/users/${userId}/photo/`, { method: 'DELETE' }),
  updateOppgaveSlot: (id: number, data: { capacity?: number | null; min_count?: number | null; leader_ids?: number[] }) =>
    request<OppgaveSlot>(`/api/oppgave-slots/${id}/`, { method: 'PATCH', body: data }),
  deleteOppgaveSlot: (id: number) => request<void>(`/api/oppgave-slots/${id}/`, { method: 'DELETE' }),

  x1Signups: (params: { event?: number }) => request<X1Signup[]>('/api/x1-signups/', { params }),

  inventoryCategories: () => request<InventoryCategory[]>('/api/inventory-categories/'),
  createInventoryCategory: (data: { name: string }) =>
    request<InventoryCategory>('/api/inventory-categories/', { method: 'POST', body: data }),
  deleteInventoryCategory: (id: number) =>
    request<void>(`/api/inventory-categories/${id}/`, { method: 'DELETE' }),

  inventoryItems: (params: { event?: number }) => request<InventoryItem[]>('/api/inventory-items/', { params }),
  inventorySummary: (eventId: number) =>
    request<InventorySummaryRow[]>('/api/inventory-items/summary/', { params: { event: eventId } }),
  createInventoryItem: (data: {
    event: number
    category: number
    quantity: number
    description?: string
    direction?: 'in' | 'out'
    note?: string
    photo?: File
  }) => {
    // Only go through FormData when there's actually a photo -- a plain
    // JSON POST for a photo-less manual/correction entry is simpler and
    // matches every other write in this client.
    if (!data.photo) return request<InventoryItem>('/api/inventory-items/', { method: 'POST', body: data })
    const form = new FormData()
    form.append('event', String(data.event))
    form.append('category', String(data.category))
    form.append('quantity', String(data.quantity))
    if (data.description) form.append('description', data.description)
    if (data.direction) form.append('direction', data.direction)
    if (data.note) form.append('note', data.note)
    form.append('photo', data.photo)
    return request<InventoryItem>('/api/inventory-items/', { method: 'POST', body: form })
  },
  updateInventoryItem: (
    id: number,
    data: Partial<Pick<InventoryItem, 'category' | 'description' | 'quantity' | 'direction' | 'note'>>
  ) => request<InventoryItem>(`/api/inventory-items/${id}/`, { method: 'PATCH', body: data }),
  deleteInventoryItem: (id: number) => request<void>(`/api/inventory-items/${id}/`, { method: 'DELETE' }),

  skills: () => request<Skill[]>('/api/skills/'),
  createSkill: (data: Partial<Skill>) => request<Skill>('/api/skills/', { method: 'POST', body: data }),
  updateSkill: (id: number, data: Partial<Skill>) =>
    request<Skill>(`/api/skills/${id}/`, { method: 'PATCH', body: data }),
  deleteSkill: (id: number) => request<void>(`/api/skills/${id}/`, { method: 'DELETE' }),

  memberships: (eventId: number) => request<Membership[]>(`/api/events/${eventId}/memberships/`),
  addMembership: (eventId: number, userId: number, role: MembershipRole) =>
    request<Membership>(`/api/events/${eventId}/memberships/`, {
      method: 'POST',
      body: { user_id: userId, role },
    }),
  removeMembership: (eventId: number, membershipId: number) =>
    request<void>(`/api/events/${eventId}/remove-membership/`, {
      method: 'POST',
      body: { membership_id: membershipId },
    }),

  invites: (eventId: number) => request<Invite[]>(`/api/events/${eventId}/invites/`),
  createInvite: (eventId: number, email: string, role: MembershipRole) =>
    request<Invite>(`/api/events/${eventId}/invites/`, { method: 'POST', body: { email, role } }),
  revokeInvite: (eventId: number, inviteId: number) =>
    request<void>(`/api/events/${eventId}/revoke-invite/`, { method: 'POST', body: { invite_id: inviteId } }),

  // Unauthenticated: no access token exists yet for someone accepting an
  // invite, so these bypass the normal Authorization-header request().
  inviteByToken: (token: string) =>
    send(`${API_BASE_URL}/api/invites/${token}/`).then(async (res) => {
      if (!res.ok) throw new ApiError(res.status, null, 'Invite not found')
      return (await res.json()) as InvitePreview
    }),
  acceptInvite: (token: string, password: string) =>
    send(`${API_BASE_URL}/api/invites/accept/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password }),
    }).then(async (res) => {
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new ApiError(res.status, body, extractErrorMessage(body))
      return body as { access: string; refresh: string; user: User; event: Event }
    }),

  checkinCode: (eventId: number) => request<DoorCodeReply>(`/api/events/${eventId}/checkin-code/`),
  screens: (eventId: number, kind: 'door' | 'wall') => request<DoorScreen[]>(`/api/events/${eventId}/${kind}-screens/`),
  // The secret in the answer is shown once and not kept.
  createScreen: (eventId: number, kind: 'door' | 'wall', label: string, hours: number) =>
    request<{ id: number; label: string; token: string; expires_at: string }>(`/api/events/${eventId}/${kind}-screens/`, {
      method: 'POST',
      body: { label, hours },
    }),
  disconnectScreen: (eventId: number, kind: 'door' | 'wall', screenId: number) =>
    request<void>(`/api/events/${eventId}/${kind}-screens/${screenId}/`, { method: 'DELETE' }),
  incidentAlerts: (eventId: number) => request<IncidentAlerts>(`/api/events/${eventId}/incident-alerts/`),
  setIncidentAlerts: (eventId: number, to: string[]) =>
    request<IncidentAlerts>(`/api/events/${eventId}/incident-alerts/`, { method: 'PATCH', body: { to } }),
  // MatServ: the layout, the open orders and the screens, for staff.
  matserv: (eventId: number) => request<MatOverview>(`/api/events/${eventId}/matserv/`),
  saveMatLayout: (eventId: number, layout: MatLayout) =>
    request<MatLayout>(`/api/events/${eventId}/matserv/layout/`, { method: 'PUT', body: layout }),
  loadMatDemo: (eventId: number) => request<MatLayout>(`/api/events/${eventId}/matserv/demo/`, { method: 'POST' }),
  // The secret in the answer is shown once and not kept.
  createMatScreen: (eventId: number, body: { role: MatRole; station?: number; kitchen?: number; label: string; hours: number }) =>
    request<{ id: number; title: string; role: MatRole; token: string; expires_at: string }>(
      `/api/events/${eventId}/matserv/screens/`,
      { method: 'POST', body },
    ),
  disconnectMatScreen: (eventId: number, screenId: number) =>
    request<void>(`/api/events/${eventId}/matserv/screens/${screenId}/`, { method: 'DELETE' }),
  matOrderAction: (eventId: number, orderId: number, what: 'cancel' | 'ready' | 'deliver') =>
    request<MatOrder>(`/api/events/${eventId}/matserv/orders/${orderId}/${what}/`, { method: 'POST' }),
  // A new code now; every older one stops working.
  refreshCheckinCode: (eventId: number) =>
    request<DoorCodeReply>(`/api/events/${eventId}/checkin-code/refresh/`, { method: 'POST' }),
  checkinByUserId: (eventId: number, userId: number, shiftId?: number) =>
    request<{ status: string; message: string; user: User }>(`/api/events/${eventId}/checkin/`, {
      method: 'POST',
      body: { user_id: userId, shift_id: shiftId },
    }),
  removeCheckin: (eventId: number, userId: number, date?: string, shiftId?: number) =>
    request<void>(`/api/events/${eventId}/checkin/remove/`, {
      method: 'POST',
      body: { user_id: userId, date, shift_id: shiftId },
    }),


  oppgaveHistory: () => request<OppgaveHistoryEntry[]>('/api/metrics/oppgave-history/'),
}
