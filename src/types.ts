export type Priority = 'critical' | 'important' | 'reducible'
export type Profile = 'low' | 'medium' | 'high'

export interface Skill {
  id: number
  name: string
  // "Hva som helst": helps with anything; waits in the pool at check-in.
  is_flexible: boolean
  // How much a vakt depends on it. Critical ones are filled first, may take people who didn't ask,
  // and are the last to give people away.
  priority: Priority
  // The order within the same priority: 1 is filled first and is the last to give people away.
  rank: number
  // Name tag colour, as a key from utils/tagColours; empty = none chosen.
  color: string
  // A sentence or two about it, shown to anyone on the signup page.
  summary: string
  // What the volunteers on it should know and do; shown on «Min plan» once they are placed.
  instructions: string
}

export interface User {
  id: number
  username: string
  email: string
  first_name: string
  last_name: string
  experience_notes: string
  // Only present where the backend uses MeSerializer -- your own profile
  // (/me) and the roster (users list/retrieve, already gated to
  // admin/staff/leader). Absent on the plain UserSerializer embedded in
  // shift participants/leaders/pool/assignments, which every volunteer on
  // a shift can see -- see MeSerializer's docstring on the backend.
  phone?: string | null
  address?: string
  birthdate?: string | null
  about?: string
  // Derived from real Assignment history (checked in and placed in an
  // oppgave), not self-reported -- only present via MeSerializer, same
  // scoping as the other optional fields above.
  participation_years?: string[]
  // The person's picture; null for those you may not see (the server decides).
  photo?: string | null
}

export type ViewerRole = 'owner' | 'admin' | 'leder' | 'checkin_staff' | 'shift_leader' | 'volunteer' | null

// Who besides admins can read post-event ratings: 'own' = a leader sees only
// the ratings they gave; 'team' = also fellow leaders' ratings on their vakter.
export type RatingVisibility = 'own' | 'team'

export interface Event {
  id: number
  title: string
  description: string
  // Practical information for the volunteers, one point per line.
  volunteer_info: string
  date: string | null
  is_active: boolean
  // An øvelse: a practice event with invented volunteers. Never active, nothing is sent from it.
  is_rehearsal: boolean
  signup_opens_at: string | null
  signup_closes_at: string | null
  signups_open: boolean
  // When it closes by itself: the chosen closing time, else the end of the event.
  signups_end_at: string | null
  // On: volunteers see how many have signed up for each vakt.
  // On: each vakt is Lav, Middels or Høy, with its own staffing numbers. Off: one set for all.
  use_staffing_profiles: boolean
  feedback_tell_read: boolean
  show_vakt_counts: boolean
  // What the numbers volunteers see count, and whether each oppgave shows them too.
  vakt_counts_mode: 'requests' | 'approved'
  show_oppgave_counts: boolean
  // Leaving a vakt is a request with a message that the planners answer.
  cancel_needs_approval: boolean
  // Where the app is downloaded; blank until it is out. And whether volunteers see achievements.
  app_ios_url: string
  app_android_url: string
  show_achievements: boolean
  // Off: checked in and placed counts as at the station. On: a check-in at the station too («på plass»).
  station_checkin: boolean
  // On: the code shown at the door changes every half minute. Off: one fixed code that can be printed.
  // Minutes before a vakt starts that check-in opens.
  checkin_opens_before: number
  // Minutes after a vakt starts that check-in closes; null = open until it ends.
  checkin_closes_after: number | null
  checkin_code_rotates: boolean
  rating_visibility: RatingVisibility
  // Signup rules (null = no limit); see the Vakter page.
  max_oppgaver_per_vakt: number | null
  max_consecutive_shifts: number | null
  // The leader view warns at this many vakter in a row (amber) and above (red). A warning only.
  warn_consecutive_shifts: number | null
  x1_min_shifts: number
  x1_min_core_shifts: number
  x1_core_first: number
  x1_core_last: number
  created_by: User
  viewer_role: ViewerRole
}

export type Criticality = 'normal' | 'critical'

export interface Shift {
  id: number
  event: number
  title: string
  date: string
  start_time: string
  end_time: string
  // The food break, told to the volunteers. Both or neither.
  meal_start: string | null
  meal_end: string | null
  meal_note: string
  // This vakt's own check-in times; null = the event's.
  checkin_opens_before: number | null
  checkin_closes_after: number | null
  capacity: number | null
  criticality: Criticality
  // How busy the vakt is: sets the minimum and wanted number per oppgave.
  profile: Profile
  // The vakt's number, if it's one of the main numbered vakter (e.g. 5
  // for "Vakt 5") -- used for the X1 vaktleder eligibility rule (>=2 of
  // vakt 5-10). null for non-numbered vakter (lettered prep/teardown
  // ones, etc.).
  vakt_number: number | null
  is_critical: boolean
  created_by: User
  // True when the viewer leads any oppgave on this vakt.
  is_led_by_viewer: boolean
  participants: User[]
  signup_count: number
  assigned_count: number
  is_full: boolean
}

export interface ShiftConflict {
  id: number
  event: number
  shift_a: number
  shift_b: number
  shift_a_title: string
  shift_b_title: string
}

export interface OppgaveSlot {
  id: number
  event: number
  shift: number
  shift_title: string
  skill: number
  skill_name: string
  is_flexible: boolean
  capacity: number | null
  // The slot's own minimum, which wins over the profile's.
  min_count: number | null
  // What the vakt's profile asks of this oppgave.
  profile_minimum: number | null
  profile_target: number | null
  signup_count: number
  assigned_count: number
  is_full: boolean
  // Leadership is per oppgave on a vakt.
  leaders: User[]
  is_led_by_viewer: boolean
}

export interface X1Signup {
  id: number
  event: number
  user: number
  created_at: string
}

export interface InventoryCategory {
  id: number
  name: string
}

export type InventoryDirection = 'in' | 'out'

export interface InventoryItem {
  id: number
  event: number
  category: number
  category_name: string
  description: string
  quantity: number
  direction: InventoryDirection
  photo: string | null
  logged_by: number | null
  logged_by_email: string | null
  note: string
  created_at: string
}

export interface InventorySummaryRow {
  category: number
  category_name: string
  in_total: number
  out_total: number
  net: number
}

export type MembershipRole = 'owner' | 'admin' | 'leder' | 'checkin_staff'

export interface Membership {
  id: number
  event: number
  user: User
  role: MembershipRole
  created_at: string
}

export interface Invite {
  id: number
  event: number
  email: string
  role: MembershipRole
  invited_by: User
  created_at: string
  expires_at: string
  accepted_at: string | null
  is_usable: boolean
}

export interface InvitePreview {
  email: string
  role: MembershipRole
  event_title: string
  is_usable: boolean
}

export interface Assignment {
  id: number
  shift: Shift
  oppgave_slot: OppgaveSlot
  user: User
  confirmed_by: User
  confirmed_at: string
}

export interface VolunteerImportReport {
  dry_run: boolean
  people_new: number
  people_existing: number
  signups_created: number
  signups_existing: number
  x1_created: number
  new_oppgaver: string[]
  slots_created: number
  unknown_vakter: Record<string, number>
  skipped: { row: number; reason: string }[]
  ignored_columns: string[]
  // People who break the rule on vakter in a row, or are on two that clash.
  rule_breaks: { name: string; reason: string }[]
  rule_breaks_total: number
}

export interface ArrivalVakt {
  shift: number
  title: string
  start_time: string
  end_time: string
  // The sum of the oppgaver's minimums on the vakt.
  minimum: number
  expected: number
  arrived: number
  // Check-in on this vakt has closed: those missing are «ikke møtt».
  closed: boolean
  missing: { user: number; email: string; name: string; oppgaver: string[] }[]
  // When the vakt can be checked in to.
  opens: string
  closes: string
  // Everyone checked in to the vakt (walk-ins too), and those signed up who have no answer yet.
  here: number[]
  waiting: number[]
}

export interface OppgaveHistoryYear {
  year: string
  signups: number
  assigned: number
}

export interface OppgaveHistoryEntry {
  title: string
  years: OppgaveHistoryYear[]
  total_signups: number
  total_assigned: number
  fill_rate: number | null
  oversubscription_factor: number | null
}

// A leader's internal "fremhev" flag -- see backend Commendation. Never
// shown to the flagged volunteer; the API only returns it to event admins
// and to the leader who raised it.
export interface Commendation {
  id: number
  event: number
  user: number
  user_email: string
  user_name: string
  shift: number
  shift_title: string
  oppgave_slot: number | null
  skill_name: string | null
  flagged_by: number | null
  flagged_by_email: string | null
  note: string
  created_at: string
}

export type RatingLevel = 'bra' | 'bekymring'

// A leader's or admin's internal post-event rating of a volunteer on one
// vakt -- see backend Rating. Never shown to the rated volunteer.
export interface Rating {
  id: number
  event: number
  user: number
  user_email: string
  user_name: string
  shift: number
  shift_title: string
  oppgave_slot: number | null
  skill_name: string | null
  rated_by: number | null
  rated_by_email: string | null
  level: RatingLevel
  note: string
  created_at: string
  updated_at: string
}

export type StandingLevel = 'good' | 'concern' | 'new'
// Who said what, and when, about a person's standing.
export interface StandingNote {
  at: string
  note: string
  by: string | null
}

// A volunteer's internal standing -- see backend api/standing.py. Derived
// from ratings, check-ins and flags, with an optional admin override. Admin-
// only; never shown to the volunteer.
export interface Standing {
  user: number
  user_email: string
  user_name: string
  standing: StandingLevel // the effective one: override if set, else computed
  reasons: ('bekymring' | 'no_shows')[]
  // What has happened since the person was last marked as dealt with; everything, if never.
  since: { bekymring: number; attended: number; no_shows: number }
  cleared: StandingNote | null
  // From when «Følg opp» could be set by hand.
  flagged: StandingNote | null
  ratings: Record<RatingLevel, number>
  commendations: number
  attended: number
  walk_ins: number
  no_shows: number
  excused: number
  upcoming: number
  no_show_rate: number | null
  events: number
}

export type AttendanceStatus = 'attended' | 'walk_in' | 'no_show' | 'excused' | 'upcoming'

// One person on one vakt. shift is null for someone who turned up on a day
// with no vakt.
export interface AttendancePerson {
  shift: number | null
  shift_title: string | null
  user: number
  user_email: string
  user_name: string
  status: AttendanceStatus
  oppgaver: string[]
  assigned: string | null
  excuse_note: string
}

// One event day: who signed up, who actually arrived, who didn't. A past
// signup with no check-in is a no-show unless an admin has excused it.
export interface AttendanceDay {
  date: string
  signed_up: number
  checked_in: number
  no_shows: number
  excused: number
  people: AttendancePerson[]
}

// ---- Donor / food CRM (admin-only; see backend api/crm.py) ------------------
// Note: model fields (quantities, prices) arrive as decimal *strings*, while
// computed numbers (forecast, summary) arrive as plain numbers -- always wrap
// in Number() before doing arithmetic.

export type DonorRelationship = 'sponsor' | 'supplier' | 'both' | 'unknown'

export interface DonorContact {
  id: number
  donor: number
  name: string
  role: string
  email: string
  phone: string
  is_primary: boolean
  notes: string
}

export interface DonorYear {
  year: number
  lines: number
  confirmed: number
  delivered: number
  missing: string[]
}

export interface Donor {
  id: number
  name: string
  // 'hotel' = a hotel we book rooms with: contacts and history like a giver's, kept apart from the givers.
  kind: 'company' | 'individual' | 'other' | 'hotel'
  relationship: DonorRelationship
  owner_name: string
  notes: string
  last_contacted_on: string | null
  next_contact_on: string | null
  is_active: boolean
  created_at: string
  contacts: DonorContact[]
  years: DonorYear[]
  needs_attention: string[]
}

export type PlanStatus = 'planned' | 'asked' | 'discussing' | 'confirmed' | 'pickup_booked' | 'delivered' | 'cancelled' | 'declined'
export type PlanKind = 'goods' | 'cash' | 'service'
// The working lists of the gift pipeline, as the backend works them out.
export type PipelineView = 'pickups_today' | 'no_next_step' | 'to_thank' | 'to_account'
export type Acquisition = 'gift' | 'purchase' | 'mixed' | 'unknown'
export type PlanOutcome = '' | 'ran_out_early' | 'ran_out' | 'right' | 'leftover'

export interface PlanLine {
  id: number
  year: number
  item: number
  item_name: string
  category: string
  donor: number | null
  donor_name: string | null
  via_donor: number | null
  via_donor_name: string | null
  status: PlanStatus
  kind: PlanKind
  estimated_value: string | null
  unit: string
  quantity_requested: string | null
  quantity_confirmed: string | null
  quantity_received: string | null
  quantity_note: string
  acquisition: Acquisition
  unit_price: string | null
  price_note: string
  estimated_cost: number | null
  delivery_date: string | null
  delivery_mode: 'pickup' | 'delivery' | 'unknown'
  pickup_from: string | null
  pickup_to: string | null
  pickup_address: string
  pickup_driver: string
  pickup_vehicle: string
  needs_cold: boolean
  expiry_date: string | null
  next_action: string
  next_action_on: string | null
  accounted_on: string | null
  thanked_on: string | null
  outcome: PlanOutcome
  outcome_source: '' | 'manual' | 'imported'
  leftover_quantity: string | null
  ran_out_note: string
  comment: string
  next_year_note: string
  updated_at: string
}

export interface GuestCount {
  id: number
  date: string
  guests: number
  note: string
}

export type ForecastAction = 'keep' | 'increase' | 'decrease' | 'drop' | 'none'

export interface ForecastRow {
  item: number
  item_name: string
  category: string
  basis_year: number
  unit: string
  basis_quantity: number | null
  suggested_quantity: number
  action: ForecastAction
  confidence: 'high' | 'medium' | 'low'
  reasons: string[]
  planned_quantity: number | null
}

export interface CrmSummary {
  years: number[]
  year: number
  lines: number
  by_status: Partial<Record<PlanStatus, number>>
  by_acquisition: Partial<Record<Acquisition, number>>
  estimated_cost: number
  unpriced_purchase_lines: number
  outcomes: Partial<Record<Exclude<PlanOutcome, ''>, number>>
  pipeline: Record<PipelineView, number>
  guests: number | null
}

export interface CrmImportReport {
  dry_run: boolean
  years: { previous?: number; current?: number; next?: number }
  donors: { created: number; matched: number }
  contacts: { created: number; updated: number }
  items: { created: number }
  lines: { created: number; updated: number }
  supplier_resolution: { text: string; donor: string; via: string; how: string }[]
  unparsed_quantities: { item: string; field: string; text: string }[]
}

// One volunteer's page. What arrives depends on who is looking.
export interface ProfileDay {
  date: string
  status: AttendanceStatus | null
  excuse_note: string
  vakter: {
    shift: number
    title: string
    start_time: string
    end_time: string
    oppgaver: string[]
    assigned: string | null
    status: AttendanceStatus | null
    excuse_note: string
  }[]
}

export interface ProfileEvent {
  id: number
  title: string
  year: string
  is_active: boolean
  x1: boolean
  days: ProfileDay[]
  ratings: { id: number; shift_title: string; skill_name: string | null; level: RatingLevel; note: string; rated_by: string }[]
  commendations: { id: number; shift_title: string; skill_name: string | null; note: string; flagged_by: string }[]
}

export interface VolunteerProfile {
  user: User
  wishes: string[]
  events: ProfileEvent[]
  // Every signup and withdrawal, newest first (admins and the person only).
  signup_history: SignupLogEntry[]
  // Their hotel rooms from today on (admins and the person only).
  hotel: { id: number; hotel: string; check_in: string; check_out: string; rooms: number; confirmed: boolean }[]
}

// The planning board for one vakt. Carries no contact details.
export interface BoardSlot {
  id: number
  name: string
  // Name tag colour key (see utils/tagColours); empty when none is chosen.
  color: string
  min: number | null
  // Set on this vakt by hand; wins over the profile's minimum.
  min_own: number | null
  target: number | null
  priority: Priority
  max: number | null
  placed: number
  leaders: string[]
  // The viewer leads this oppgave.
  mine: boolean
}

export interface BoardPerson {
  id: number
  // How many vakter in a row they are on counting this one, and the vakter they
  // have that clash with it.
  in_a_row: number
  clashes: string[]
  name: string
  // As much of the last name as it takes to tell people with the same first name apart, worked out across the whole
  // event: for name tags and printed lists.
  short_name: string
  wishes: string[]
  flexible: boolean
  experience_notes: string
  has_experience: boolean | null
  years: number
  last: string | null
  checked_in: boolean
  slot: number | null
}

// How a vakt stands against the minimum of its oppgaver. «critical»: a critical oppgave is below its
// minimum; «short»: only others are; «ok»: every minimum is covered.
export interface VaktStanding {
  level: 'ok' | 'short' | 'critical'
  short: number
  short_critical: number
}

export interface Board {
  shift: { id: number; title: string; date: string; start_time: string; end_time: string; profile: Profile }
  standing: VaktStanding
  slots: BoardSlot[]
  people: BoardPerson[]
  // The most vakter in a row the event allows; null = no limit.
  max_in_a_row: number | null
  total: number
  unplaced: number
  // Signed up for this vakt and not yet approved: not among the people here.
  waiting: number
  can_place_anyone: boolean
}

// How far one vakt's planning has come.
export interface VaktProgress {
  shift: number
  people: number
  unplaced: number
  short: number
  short_critical: number
  level: VaktStanding['level']
  profile: Profile
  // People whose placement on this vakt hasn't been published to them yet.
  unpublished: number
}

// A proposed placement of the unplaced on one vakt. Nothing is saved until accepted.
export interface Suggestion {
  placements: { user: number; name: string; slot: number; slot_name: string; why: string }[]
  left: { user: number; name: string; wishes: string[] }[]
  short: { slot: number; name: string; missing: number }[]
}

// The vakt that is running now, station by station.
export interface LiveStation {
  id: number
  name: string
  color: string
  min: number | null
  target: number | null
  priority: Priority
  rank: number
  // How many it is short of its minimum, counting those who are there now.
  short: number
  max: number | null
  leaders: string[]
  mine: boolean
  // A «Hent hjelp» request is open for it.
  asking: boolean
  planned: number
  arrived: number
  on_station: number
  // How many are on pause, and so not counted in on_station.
  resting: number
  // Only for staff, and for a leader's own oppgaver.
  people?: {
    id: number
    name: string
    photo: string | null
    arrived: boolean
    on_station: boolean
    // Set while they are on pause (asked for in the app).
    pause_id: number | null
    in_a_row: number
    clashes: string[]
  }[]
}

// Who could be spared for a help request: oppgaver with people above their minimum,
// then less important ones that would go under it (below_minimum).
export interface HelpSuggestions {
  waiting: number
  stations: { id: number; name: string; color: string; priority: Priority; rank: number; present: number; spare: number; below_minimum: boolean }[]
}

// «Hent hjelp»: a leader has asked for more people on an oppgave.
export interface HelpAsk {
  id: number
  station: number
  name: string
  color: string
  priority: Priority
  needed: number
  sent: number
  left: number
  note: string
  by: string
  created_at: string
  // The viewer leads the oppgave that asked.
  mine: boolean
  suggestions: HelpSuggestions
}

// One line in the list of hendelser on Live: something a leader reported, or a «Hent hjelp» request.
export interface LiveEntry {
  key: string
  id: number
  type: 'incident' | 'help'
  kind: string
  urgent: boolean
  // The oppgave it is about; empty for the vakt as a whole.
  name: string
  color: string
  text: string
  by: string
  created_at: string
  // When it was dealt with, or the request closed.
  closed_at: string | null
  closed_by: string
  resolution: string
  can_close: boolean
  // The vakt it was reported on.
  shift: number
  vakt: string
  // Help requests only.
  needed?: number
  sent?: number
}

export interface IncidentKind {
  value: string
  label: string
}

export interface Live {
  shift: { id: number; title: string; date: string; start_time: string; end_time: string; profile: Profile }
  standing: VaktStanding
  help: HelpAsk[]
  // May act on every oppgave (eier, admin, koordinator); otherwise only on those one leads.
  staff: boolean
  sees_all: boolean
  explicit: boolean
  max_in_a_row: number | null
  expected: number
  arrived: number
  on_station: number
  unplaced_arrived: { id: number; name: string; photo: string | null }[]
  stations: LiveStation[]
}

export interface LiveResponse {
  shifts: { id: number; title: string; date: string }[]
  live: Live | null
  // Every vakt going on now (two when they overlap), or the next one when none is.
  running: Live[]
  log: LiveEntry[]
  incident_kinds: IncidentKind[]
}

// Who leads what, vakt by vakt: the leader view.
export interface LeaderGrid {
  vakter: { id: number; title: string; full_title: string; date: string; start_time: string; end_time: string }[]
  // One row per oppgave; a cell is null when the oppgave isn't on that vakt.
  oppgaver: {
    skill: { id: number; name: string; color: string }
    cells: ({ slot: number; shift: number; min: number | null; max: number | null; leaders: { id: number; name: string; run: number; photo: string | null }[] } | null)[]
  }[]
  leaders: {
    id: number
    name: string
    me: boolean
    vakter: number
    longest_run: number
    longest_span: string | null
    doubled: string[]
    cells: { shift: number; oppgaver: string[]; run: number }[]
  }[]
  warn_in_a_row: number | null
  can_edit: boolean
}

// What each oppgave needs on a vakt of each profile.
export interface StaffingStandard {
  profile: Profile
  skill: number
  minimum: number
  target: number
  // null = the oppgave's own priority.
  priority: Priority | null
}

export interface Staffing {
  profiles: { key: Profile; label: string }[]
  priorities: { key: Priority; label: string }[]
  skills: { id: number; name: string; color: string; priority: Priority; rank: number }[]
  standards: StaffingStandard[]
  can_edit: boolean
}

// The code shown at the door. `expires_in` is null for a fixed code.
export interface DoorCodeReply {
  code: string
  rotates: boolean
  expires_in: number | null
  step_seconds: number | null
}

// A screen at the entrance that shows the check-in code, opened with its own secret link.
export interface DoorScreen {
  id: number
  label: string
  created_at: string
  expires_at: string
  last_seen_at: string | null
}

// What a screen at the entrance is sent.
export interface DoorScreenFeed extends DoorCodeReply {
  event: { title: string }
  screen_expires_at: string
}

// What publishing an øvelse showed instead of sending: each invented person's message and «Min plan» link.
export interface PracticeLink {
  name: string
  link: string | null
  lines: string[]
}

// What «Publiser» would tell people now, since the plan was last published.
export interface PlacementsUnpublished {
  new: number
  changed: number
  removed: number
  people: number
  last_published_at: string | null
}

export interface FeedbackItem {
  id: number
  created_at: string
  status: 'new' | 'handled' | 'dismissed'
  message: string
  volunteer: { id: number; name: string }
  shift: { id: number; title: string; date: string }
  oppgave: string | null
  ai: {
    status: 'pending' | 'done' | 'failed' | 'off'
    category: string
    urgency: string
    summary: string
    suggestion: string
    wished_oppgave: string
  }
  handled_note: string
  event: { id: number; title: string }
  // The one answer sent to the volunteer, if any.
  reply: { text: string; at: string; by: string | null } | null
  // When the volunteer was told it has been read, if they have been.
  read: { at: string; by: string | null } | null
  // Whether marking it done sends them that word.
  tells_read: boolean
}

export interface FeedbackList {
  items: FeedbackItem[]
  open: number
}

export interface AIProviderInfo {
  key: string
  label: string
  default_model: string
  needs_base_url: boolean
  configured: boolean
  api_key_variable: string
}

export interface AISettings {
  signup_mail_mode: SignupMailMode
  provider: string
  model: string
  base_url: string
  providers: AIProviderInfo[]
  tasks: { name: string; title: string; description: string; data_sent: string[] }[]
  usage_30_days: Record<string, { runs: number; failed: number; input_tokens: number; output_tokens: number }>
}

export interface TodoItem {
  key: 'help' | 'short_critical' | 'work_late' | 'feedback' | 'unplaced' | 'short' | 'unpublished' | 'no_leader' | 'work_unowned' | 'cancel_requests' | 'followups'
  count: number
  severity: 'urgent' | 'normal'
  /** The first vakt it is about, to open it directly. */
  vakt: number | null
  /** The only giver to follow up, to open them directly. */
  donor?: number
}

export interface TodoVakt {
  id: number
  title: string
  date: string
  start_time: string
  end_time: string
  level: 'ok' | 'short' | 'critical'
  short: number
  short_critical: number
  placed: number
  minimum: number
  target: number
  unplaced: number
  unpublished: number
  no_leader: number
  open_help: number
  /** Arbeidspakker that run over this vakt (the ones the viewer may read), and how many are not done. */
  work_open: number
  work_total: number
}

export interface Todo {
  items: TodoItem[]
  vakter: TodoVakt[]
  scope: 'all' | 'own'
}

export interface ReadyItem {
  key: 'active' | 'vakter' | 'staffing' | 'leaders' | 'placed' | 'published' | 'email' | 'signup' | 'work' | 'coordinator' | 'door' | 'ai'
  status: 'ok' | 'todo' | 'info' | 'warn'
  required: boolean
  count?: number
  without_oppgaver?: number
  unplaced?: number
  people?: number
  any_placed?: boolean
  has_key?: boolean
  test_sender?: boolean
}

export interface Ready {
  items: ReadyItem[]
  required_total: number
  required_done: number
  over: boolean
}

// Arbeidspakker: practical jobs that are part of the vakter and can span several of them.
export interface WorkTask {
  id: number
  package: number
  title: string
  instructions: string
  position: number
  done: boolean
  done_at: string | null
  done_by_name: string | null
}

export interface WorkShift {
  id: number
  title: string
  date: string
  start_time: string
  end_time: string
}

export interface WorkPackage {
  id: number
  event: number
  /** The vakter it runs over, soonest first. */
  shifts: WorkShift[]
  skill: number | null
  skill_name: string | null
  skill_color: string
  area: string
  title: string
  description: string
  owner: { id: number; name: string } | null
  /** The owner, else the leaders of its oppgave. */
  responsible: { id: number; name: string }[]
  due_time: string | null
  due_at: string | null
  position: number
  tasks: WorkTask[]
  done_count: number
  task_count: number
  status: 'open' | 'in_progress' | 'done'
  late: boolean
  unowned: boolean
  can_edit: boolean
  can_tick: boolean
}

export interface WorkPackageInput {
  shift_ids: number[]
  skill: number | null
  area: string
  title: string
  description: string
  owner: number | null
  due_time: string | null
  /** On create only: one title per task. */
  tasks?: string[]
}

// MatServ: refills of food while it is served (see backend api/matserv.py).
export type MatRole = 'serving' | 'kitchen' | 'runner'
export type MatStatus = 'ordered' | 'ready' | 'delivered' | 'cancelled'

export interface MatLayout {
  kitchens: { id: number | string; name: string }[]
  dishes: { id: number | string; name: string; kitchen: number | string }[]
  stations: { id: number | string; name: string; dishes: (number | string)[] }[]
}

export interface MatOrder {
  id: number
  dish: string
  dish_id: number
  station: string
  station_id: number
  kitchen: string
  kitchen_id: number
  status: MatStatus
  urgent: boolean
  created_at: string
  ready_at: string | null
  delivered_at: string | null
  waiting_seconds: number
}

export interface MatScreenInfo {
  id: number
  role: MatRole
  label: string
  title: string
  created_at: string
  expires_at: string
  last_seen_at: string | null
}

export interface MatOverview {
  layout: MatLayout
  open: MatOrder[]
  delivered: MatOrder[]
  screens: MatScreenInfo[]
}

// What a tablet is shown, by role.
export interface MatFeed {
  role: MatRole
  event: { title: string }
  name: string
  screen_expires_at: string
  dishes?: { id: number; name: string; order: { id: number; status: MatStatus; urgent: boolean; waiting_seconds: number } | null }[]
  orders?: MatOrder[]
  coming?: number
}

// A message in the donor inbox. What the AI made of it (`ai_*`) is a suggestion; `draft_*` is a reply draft.
export type DonorMessageStatus = 'new' | 'handled' | 'dismissed'
export type DonorMessageCategory = 'tilbud' | 'svar' | 'sporsmal' | 'avslag' | 'takk' | 'faktura' | 'hotell' | 'annet'
export interface DonorMessage {
  id: number
  received_at: string
  source: 'pasted' | 'form' | 'feed'
  // 'out' = a copy of mail we sent to the donor: history only, not sorted and never waiting.
  direction: 'in' | 'out'
  to_email: string
  // 'volunteer' = about someone's signup for a vakt (the AI called it «frivillig»); it lives in Planlegging → Påmeldinger.
  topic: 'donor' | 'volunteer' | 'artist'
  // Which of our mailboxes it came to, when fed in.
  mailbox: string
  artist: number | null
  volunteer: number | null
  volunteer_name: string | null
  signup_plan: SignupPlan | Record<string, never>
  signup_result: SignupResult | Record<string, never>
  from_name: string
  from_email: string
  organisation: string
  phone: string
  subject: string
  body: string
  donor: number | null
  donor_name: string | null
  // What the donor gave the last two years, in a line.
  history: string
  status: DonorMessageStatus
  handled_at: string | null
  /** Set when a sent mail fed in from a mailbox answered this one. */
  answered_at: string | null
  answered_from: string
  answered_by_name: string
  ai_status: 'pending' | 'done' | 'failed' | 'off'
  ai_category: DonorMessageCategory | ''
  ai_urgency: 'haster' | 'vanlig' | ''
  ai_summary: string
  ai_extracted: {
    items?: { what: string; quantity: number | null; unit: string | null; estimated_value_nok: number | null }[]
    pickup?: { date: string | null; time_window: string | null; address: string | null; needs_cold: boolean | null; expiry_date: string | null }
    next_action?: string
    next_action_date?: string | null
  }
  draft_instruction: string
  draft_subject: string
  draft_body: string
  plan_suggestions: PlanSuggestion[]
  // Goods the mail offers that there is no food line for.
  plan_new_goods: PlanNewGood[]
}

export interface PlanNewGood {
  item: number
  what: string
  item_name: string
  quantity: string | null
  unit: string
  status: PlanStatus
  year: number
  // Only filled in when we don't know who the mail is from.
  donor_name: string
}

// What a mail would change on one food line, or did.
export interface PlanSuggestion {
  line: number
  item_name: string
  unit: string
  year: number
  changes: {
    status?: PlanStatus
    quantity_confirmed?: string
    quantity_requested?: string
    pickup_from?: string
    delivery_date?: string
    pickup_address?: string
    needs_cold?: boolean
    expiry_date?: string
  }
  warning: string
  applied: { by: string; at: string } | null
  // The line was made from the mail, so «Angre» removes it.
  created: boolean
}

// A donor's whole story, newest first: what they wrote, what we noted about calls and meetings, and each gift line.
export type DonorNoteKind = 'note' | 'call' | 'meeting' | 'email'
export type DonorHistoryEvent =
  | { type: 'message'; id: number; date: string; at: string; title: string; summary: string; category: DonorMessageCategory | ''; status: DonorMessageStatus; from_name: string; direction: 'in' | 'out'; to_email: string; body: string; plan_suggestions: PlanSuggestion[] }
  | { type: 'note'; id: number; date: string; at: string; kind: DonorNoteKind; text: string; by: string }
  | {
      type: 'line'; id: number; date: string; at: string; year: number; item_name: string; status: PlanStatus; kind: PlanKind
      unit: string; quantity_requested: string | null; quantity_confirmed: string | null; quantity_received: string | null
      estimated_value: string | null; thanked_on: string | null; accounted_on: string | null; next_action: string
    }
export interface DonorHistory {
  events: DonorHistoryEvent[]
  years: { year: number; lines: number; delivered: number; declined: number; value_received: string; kg_received: string }[]
}

// What the AI proposes doing about a volunteer's mail about their signup: a suggestion for a person to check.
export type SignupIntent = 'avmelding' | 'endring' | 'ny_paamelding' | 'sporsmal' | 'annet'
export interface SignupAction {
  action: 'withdraw' | 'signup'
  slot_id: number
  reason: string
  label: string
}
export interface SignupPlan {
  intent: SignupIntent
  confidence: 'hoy' | 'middels' | 'lav'
  summary: string
  unclear: string
  actions: SignupAction[]
  // Set when the AI tried to do it alone but the rules stopped it.
  auto_refused?: string
}
export interface SignupResult {
  applied_at: string
  auto: boolean
  by: number | null
  actions: { action: 'withdraw' | 'signup'; slot_id: number; label: string }[]
  undone: boolean
  undone_at?: string
}
export type SignupMailMode = 'off' | 'assisted' | 'autonomous'

// An act we are in touch with, over the years: contacts, one application per Christmas, and its history.
export type ArtistStatus = 'ny' | 'vurderes' | 'tilbudt' | 'bekreftet' | 'venteliste' | 'takket_nei'
export interface ArtistContact {
  id: number
  artist: number
  name: string
  role: string
  email: string
  phone: string
  is_primary: boolean
}
export interface ArtistApplication {
  id: number
  artist: number
  created_at: string
  year: number
  status: ArtistStatus
  source: 'form' | 'mail' | 'manual'
  contact_name: string
  email: string
  phone: string
  genre: string
  members: number | null
  description: string
  links: string
  preferred_days: string
  technical_needs: string
  fee: string
  needs_hotel: boolean
  ratings: { name: string; stars: number; comment: string; mine: boolean }[]
  average: number | null
}
export interface Artist {
  id: number
  name: string
  genre: string
  links: string
  notes: string
  is_active: boolean
  created_at: string
  contacts: ArtistContact[]
  applications: ArtistApplication[]
  lookup: ArtistLookup | null
}

// What the AI found about an act on the web, when asked. A summary with sources, for a person to weigh.
export interface ArtistLookup {
  id: number
  status: 'pending' | 'done' | 'failed'
  created_at: string
  error: string
  result: {
    identity?: 'sikker' | 'usikker' | 'ingen_treff'
    summary?: string
    platforms?: { site: string; url: string; note: string }[]
    experience?: string[]
    activity?: string
    audience_fit?: string
    concerns?: string
    sources?: { title: string; url: string }[]
  }
}
export type ArtistHistoryEvent =
  | { type: 'slot'; id: number; date: string; at: string; start_time: string; end_time: string; stage: string }
  | { type: 'hotel'; id: number; date: string; at: string; check_out: string; hotel: string; guest_name: string; status: HotelStatus }
  | { type: 'application'; id: number; date: string; at: string; year: number; status: ArtistStatus; source: ArtistApplication['source'] }
  | {
      type: 'message'; id: number; date: string; at: string; direction: 'in' | 'out'; subject: string; body: string; summary: string
      from_email: string; to_email: string; mailbox: string
    }
  | { type: 'note'; id: number; date: string; at: string; kind: DonorNoteKind; text: string; by: string }

// The booking calendar.
export interface ProgrammeSlot {
  id: number
  artist: number
  artist_name: string
  date: string
  start_time: string
  end_time: string
  stage: string
  note: string
  clashes: string[]
}
export type HotelStatus = 'forespurt' | 'bekreftet' | 'avbestilt'
export type HotelGuestType = 'volunteer' | 'leader' | 'artist' | 'other'
export interface HotelBooking {
  id: number
  // The registered person the room is for; null for artists and others, who have only a name.
  guest: number | null
  guest_name: string
  guest_type: HotelGuestType
  artist: number | null
  artist_name: string | null
  hotel: number | null
  hotel_name: string | null
  rooms: number
  check_in: string
  check_out: string
  status: HotelStatus
  cancel_by: string | null
  payment: 'ukjent' | 'sponset' | 'betalt'
  price: string | null
  sponsor: number | null
  sponsor_name: string | null
  notes: string
  // For an artist: where news about the room goes, and when it was last e-mailed (only when it really went).
  artist_email: string
  told_at: string | null
}

// Someone who asked for a room, and the same seen by the person.
export interface HotelRequest {
  id: number
  user: number
  name: string
  email: string
  check_in: string
  check_out: string
  note: string
  status: 'waiting' | 'pending' | 'booked' | 'declined'
  created_at: string
}
export interface MyHotelRequest {
  can_ask: boolean
  nights: string[]
  request: { nights: string[]; note: string; status: HotelRequest['status'] } | null
}

// Signups, however they came in.
export type SignupSource = 'web' | 'app' | 'email' | 'import' | 'admin' | 'unknown'
export type SignupAnswer = 'approve' | 'deny' | 'cancel' | 'release' | 'keep'
export type SignupStatus = 'waiting' | 'approved' | 'denied' | 'cancelled'
export interface SignupLogEntry {
  at: string
  action: 'signup' | 'withdraw' | 'approve' | 'deny' | 'cancel' | 'request' | 'retract' | 'keep'
  source: SignupSource
  label: string
  event: number
}
export interface SignupPerson {
  user: number
  name: string
  email: string
  phone: string
  // When they first signed up, and the latest thing that happened.
  first_at: string | null
  last_at: string | null
  sources: SignupSource[]
  x1: boolean
  age: number | null
  qualifications: string
  about: string
  // The planners' own comment; never shown to the person.
  note: string
  record: { events: number; attended: number }
  vakter: SignupVakt[]
  history: SignupLogEntry[]
}

export interface SignupVakt {
    shift: number
    title: string
    date: string
    start_time: string
    end_time: string
    choices: { choice: number; name: string }[]
    fallback: boolean
    status: SignupStatus
    message: string
    // The volunteer's request to be taken off; open while cancel_requested_at is set.
    cancel_reason: string
    cancel_requested_at: string | null
}


// Kjørelister (see backend api/drives.py): a day's driving, who is on it and its stops.
export type DriveStopKind = 'pickup' | 'delivery' | 'other'

export interface DriveStop {
  id: number
  kind: DriveStopKind
  time_from: string | null
  time_to: string | null
  place: string
  address: string
  contact: string
  load: string
  needs_cold: boolean
  done: boolean
  /** The gift it was made from has been moved or called off since. */
  outdated: boolean
}

export interface DriveRun {
  id: number
  event: number
  date: string
  title: string
  vehicle: string
  note: string
  driver: { id: number; name: string } | null
  helpers: { id: number; name: string }[]
  sent_at: string | null
  /** Someone on it has not heard the latest. */
  needs_sending: boolean
  stops: DriveStop[]
}

export interface DriveRunInput {
  date: string
  title: string
  vehicle: string
  note: string
  driver: number | null
  helpers: number[]
}

export type DriveStopInput = Omit<DriveStop, 'id' | 'done' | 'outdated'>

export interface DrivePerson {
  id: number
  name: string
  leader: boolean
  /** The vakter they are placed on that day. */
  vakter: string[]
}

// Who gets a push when a hendelse is marked «haster».
export interface IncidentAlerts {
  to: string[]
  groups: { value: string; label: string; people: number; with_app: number }[]
}

// What a wall screen is sent: counts only, no names (see the backend's wall.py).
export interface WallFeed {
  event: { title: string }
  vakter: {
    shift: { id: number; title: string; date: string; start_time: string; end_time: string }
    standing: VaktStanding
    expected: number
    arrived: number
    on_station: number
    waiting: number
    stations: {
      id: number
      name: string
      color: string
      priority: Priority
      rank: number
      min: number | null
      planned: number
      on_station: number
      short: number
      asking: boolean
    }[]
    help: { name: string; color: string; left: number }[]
  }[]
  incidents: { open: number; urgent: number }
  screen_expires_at: string
}
