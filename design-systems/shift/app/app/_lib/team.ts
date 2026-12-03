// The people on the business side who can open the FairShift dashboard: their
// roles, invitations, and who hears about what. Workers never have accounts;
// this is only the business's team. The team lives inside each business's
// State, so it travels with the business when the owner switches (org.ts).
//
// A saved state from before teams existed has no `team`: teamOf() makes one
// from the profile's contact, who becomes the first (main) owner. The main
// owner's name, mobile and email always read from the profile, so editing the
// business profile edits them too.
import { addDaysISO, formatPhone, isPhone, phoneDigits, todayISO } from "./data"
import { tr } from "./i18n"
import { setState, type Location, type Profile, type State, type Worker } from "./store"

// ---- roles ----------------------------------------------------------------------

/**
 * owner: everything, and the only role that can make owners, remove owners or
 *   transfer ownership. There is always at least one.
 * admin: everything else (team, roster, profile, marking concerns addressed).
 * manager: a location manager, scoped to chosen locations: their concerns and
 *   roster, read only. Never sees a concern that names a manager.
 * viewer: read only, for HR, payroll or labour relations: the record and the
 *   export, nothing that changes anything.
 */
export type Role = "owner" | "admin" | "manager" | "viewer"
export const ROLES: Role[] = ["owner", "admin", "manager", "viewer"]

const ROLE_NAME: Record<Role, [string, string]> = {
  owner: ["Owner", "Dueño"],
  admin: ["Admin", "Administrador"],
  manager: ["Location manager", "Encargado de lugar"],
  viewer: ["Viewer", "Observador"],
}
export const roleName = (r: Role) => tr(...ROLE_NAME[r])

/** "an admin", "a viewer": the role after "as" in English; Spanish takes no article. */
export const aRole = (r: Role) =>
  tr(
    { owner: "an owner", admin: "an admin", manager: "a location manager", viewer: "a viewer" }[r],
    ROLE_NAME[r][1].toLowerCase()
  )

const ROLE_LINE: Record<Role, [string, string]> = {
  owner: [
    "Everything, including billing and ownership. There is always at least one owner.",
    "Todo, incluso la facturación y la propiedad. Siempre hay al menos un dueño.",
  ],
  admin: [
    "Everything except removing owners or transferring ownership. For an office or HR manager.",
    "Todo menos quitar dueños o transferir la propiedad. Para quien lleva la oficina o recursos humanos.",
  ],
  manager: [
    "Concerns and roster for their locations only, to fix things on the ground. Can mark concerns addressed.",
    "Inquietudes y lista solo de sus lugares, para resolver en el terreno. Puede marcar inquietudes como atendidas.",
  ],
  viewer: [
    "Reads the record and exports it. Can’t mark concerns addressed or change anything. For HR, payroll or labour relations.",
    "Lee el registro y lo exporta. No puede marcar inquietudes ni cambiar nada. Para recursos humanos, nómina o relaciones laborales.",
  ],
}
export const roleLine = (r: Role) => tr(...ROLE_LINE[r])

/** What each role can do, as the Team screen's table states it. */
export type Ability = "concerns" | "address" | "roster" | "export" | "team" | "owners"
export const ABILITIES: { key: Ability; en: string; es: string }[] = [
  { key: "concerns", en: "See concerns and the record", es: "Ver inquietudes y el registro" },
  { key: "address", en: "Mark concerns addressed", es: "Marcar inquietudes como atendidas" },
  { key: "roster", en: "Change the roster and profile", es: "Cambiar la lista y el perfil" },
  { key: "export", en: "Export the record", es: "Exportar el registro" },
  { key: "team", en: "Invite and manage the team", es: "Invitar y manejar al equipo" },
  { key: "owners", en: "Add or remove owners, transfer ownership", es: "Agregar o quitar dueños, transferir la propiedad" },
]
/** true, false, or "theirs" (only for their own locations) */
export function can(role: Role, a: Ability): boolean | "theirs" {
  if (role === "owner") return true
  if (role === "admin") return a !== "owners"
  if (role === "manager") return a === "concerns" || a === "address" ? "theirs" : false
  return a === "concerns" || a === "export"
}

// ---- the team -------------------------------------------------------------------

export type Notify = {
  /** concern alerts, as they come in */
  concerns: boolean
  text: boolean
  email: boolean
  /** "all" of the locations they can see, or chosen location ids */
  where: "all" | string[]
  /**
   * reminders while a concern they were alerted to stays open, on the same
   * channels (alerts.ts). Left out means on, for older saved states.
   */
  reminders?: boolean
  /** an email after each payday: how many answered and what is open, no names */
  summary: boolean
}

export type MemberStatus = "active" | "invited" | "removed"

export type Member = {
  id: string
  /** may be empty on an invitation sent to an address only */
  name: string
  email: string
  mobile: string
  role: Role
  /** for a location manager: the location ids they cover */
  locationIds: string[]
  status: MemberStatus
  notify: Notify
  /** the invitation's language, and how it was sent */
  lang?: "en" | "es"
  sentBy?: "email" | "text"
  invitedOn?: string
  invitedBy?: string
  joinedOn?: string
  removedOn?: string
  /** set when a location they managed was removed and none are left */
  lostLocation?: string
  /** a person on the worker roster, when the match is not by mobile or name */
  workerId?: string
  /** a job title, shown under the name */
  title?: string
}

export type TeamEventKind =
  | "invited"
  | "resent"
  | "cancelled"
  | "joined"
  | "role"
  | "locations"
  | "removed"
  | "transferred"
  | "location-removed"

export type TeamEvent = {
  on: string
  kind: TeamEventKind
  /** member ids: who did it, and who it was about */
  by: string
  who: string
  /** a role, or location names, for the line */
  detail?: string
}

export type Team = {
  members: Member[]
  /** the main owner: their details are the profile's contact */
  primaryId: string
  /** prototype only: whose view of the dashboard is on screen */
  viewingAs?: string
  /** prototype only: the invitation the accept page opens */
  opening?: string
  /** sample history: who wrote the notes already on the record, by concern id */
  pastNotes?: Record<string, string>
  /** the "invite your team" nudge was put away */
  nudgeDismissed?: boolean
  /** who invited, joined, changed or removed whom, newest last */
  history?: TeamEvent[]
}

/** Invitations last a week. */
export const INVITE_DAYS = 7

const OWNER_ID = "owner"

export const defaultNotify = (role: Role, locationIds: string[] = []): Notify => ({
  concerns: role !== "viewer",
  text: role === "owner" || role === "manager",
  email: role !== "manager",
  where: role === "manager" ? locationIds : "all",
  summary: role === "owner" || role === "admin" || role === "viewer",
})

function defaultTeam(p: Profile): Team {
  return {
    primaryId: OWNER_ID,
    members: [
      {
        id: OWNER_ID,
        name: p.contactName,
        email: p.contactEmail,
        mobile: p.contactMobile,
        role: "owner",
        locationIds: [],
        status: "active",
        notify: defaultNotify("owner"),
        joinedOn: todayISO(),
      },
    ],
  }
}

/** The business's team, made from the profile's contact when there is none yet. */
export function teamOf(state: State): Team {
  const team = state.team ?? defaultTeam(state.profile)
  const p = state.profile
  return {
    ...team,
    members: team.members.map((m) =>
      m.id === team.primaryId && p.contactName
        ? { ...m, name: p.contactName, email: p.contactEmail, mobile: p.contactMobile }
        : m
    ),
  }
}

export const activeMembers = (team: Team) => team.members.filter((m) => m.status === "active")
export const invitations = (team: Team) => team.members.filter((m) => m.status === "invited")
export const formerMembers = (team: Team) => team.members.filter((m) => m.status === "removed")
export const activeOwners = (team: Team) =>
  activeMembers(team).filter((m) => m.role === "owner")

/** A name to show: their name, or the address the invitation went to. */
export const displayName = (m: Pick<Member, "name" | "email" | "mobile">) =>
  m.name.trim() || m.email || formatPhone(m.mobile)

export const firstOf = (m: Pick<Member, "name" | "email" | "mobile">) =>
  m.name.trim().split(/\s+/)[0] || displayName(m)

export const inviteExpires = (m: Member) => addDaysISO(m.invitedOn ?? todayISO(), INVITE_DAYS)
export const isExpired = (m: Member) =>
  m.status === "invited" && inviteExpires(m) < todayISO()

/** The person viewing the dashboard: the one chosen in "Viewing as", or the main owner. */
export function viewer(team: Team): Member {
  const chosen = team.members.find((m) => m.id === team.viewingAs && m.status === "active")
  return chosen ?? team.members.find((m) => m.id === team.primaryId) ?? team.members[0]
}

/** The same person on the worker roster, by an explicit link, their mobile, or their name. */
export function linkedWorker(workers: Worker[], m: Member): Worker | undefined {
  if (m.workerId) {
    const w = workers.find((x) => x.id === m.workerId)
    if (w) return w
  }
  const digits = phoneDigits(m.mobile)
  if (isPhone(m.mobile)) {
    const w = workers.find((x) => phoneDigits(x.mobile) === digits)
    if (w) return w
  }
  const name = m.name.trim().toLowerCase()
  return name ? workers.find((x) => x.name.trim().toLowerCase() === name) : undefined
}

/** The location names a member covers (null: every location). */
export function memberLocations(m: Member, locations: Location[]): Location[] | null {
  if (m.role !== "manager") return null
  return locations.filter((l) => m.locationIds.includes(l.id) && l.name)
}

/** Whether two members are the same person, across businesses. */
export const samePerson = (a: Pick<Member, "email" | "mobile">, b: Pick<Member, "email" | "mobile">) =>
  (!!a.email && a.email.trim().toLowerCase() === b.email.trim().toLowerCase()) ||
  (isPhone(a.mobile) && phoneDigits(a.mobile) === phoneDigits(b.mobile))

// ---- who hears about a concern ------------------------------------------------------

type ConcernFacts = {
  where: string
  /** a manager the replies name */
  namesManager?: string
  /** the people who raised it */
  raisedBy?: string[]
}

/** Is this member named by the concern, or one of the people who raised it? */
function involved(state: State, m: Member, c: ConcernFacts) {
  const me = linkedWorker(state.workers, m)
  const names = [m.name.trim().toLowerCase(), me?.name.trim().toLowerCase()].filter(Boolean)
  const named = !!c.namesManager && names.includes(c.namesManager.trim().toLowerCase())
  const raised = (c.raisedBy ?? []).some((n) => names.includes(n.trim().toLowerCase()))
  return named || raised
}

/**
 * Whether a member may see a concern at all:
 * - a location manager only sees their own locations;
 * - nobody sees a concern that names them, or one they raised as a worker;
 * - a concern that names a manager goes to owners, admins and viewers only:
 *   no location manager sees it, so a crew lead never reads a complaint about
 *   a fellow crew lead.
 */
export function maySee(state: State, m: Member, c: ConcernFacts) {
  if (m.role === "manager") {
    const mine = memberLocations(m, state.profile.locations) ?? []
    if (!mine.some((l) => l.name === c.where)) return false
    if (c.namesManager) return false
  }
  return !involved(state, m, c)
}

/** Does this member's concern alert cover this location? */
const alertCovers = (state: State, m: Member, where: string) => {
  if (!m.notify.concerns || (!m.notify.text && !m.notify.email)) return false
  if (m.notify.where === "all") return true
  const ids = m.notify.where
  return state.profile.locations.some((l) => l.name === where && ids.includes(l.id))
}

/**
 * Who a concern goes to: everyone active whose alerts cover its location and
 * who may see it. If no one would, it goes to the owners who may see it, and
 * failing that to the main owner, so a concern is never sent to nobody.
 */
export function concernRecipients(state: State, c: ConcernFacts): Member[] {
  const team = teamOf(state)
  const active = activeMembers(team)
  const set = active.filter((m) => alertCovers(state, m, c.where) && maySee(state, m, c))
  if (set.length) return set
  const owners = active.filter((m) => m.role === "owner" && maySee(state, m, c))
  if (owners.length) return owners
  return active.filter((m) => m.id === team.primaryId)
}

/** "Ana", "Ana and Luis", "Ana, Luis and Rosa". */
export function joinNames(names: string[]) {
  const and = tr(" and ", " y ")
  if (names.length <= 1) return names[0] ?? ""
  return `${names.slice(0, -1).join(", ")}${and}${names[names.length - 1]}`
}

/** The names a concern went to, for the record. */
export const sentToNames = (state: State, c: ConcernFacts) =>
  joinNames(concernRecipients(state, c).map(displayName)) || state.profile.contactName

/** The routing rule for each location, the manager rule, and the payday summary. */
export function routingSummary(state: State) {
  const team = teamOf(state)
  const active = activeMembers(team)
  const locations = state.profile.locations.filter((l) => l.name)
  const perLocation = locations.map((l) => ({
    location: l.name,
    people: concernRecipients(state, { where: l.name }),
  }))
  // a concern that names a manager: who it goes to (at the first location)
  const managerRule = active.filter(
    (m) => m.role !== "manager" && m.notify.concerns && (m.notify.text || m.notify.email)
  )
  const summary = active.filter((m) => m.notify.summary)
  return { perLocation, managerRule, summary }
}

// ---- the record's notes -------------------------------------------------------------

/**
 * Who wrote the note on an addressed concern: the member saved with the note,
 * or for the sample history the one in pastNotes, or else the main owner. A
 * person removed from the team keeps their name on what they wrote.
 */
export function noteAuthor(state: State, concernId: string) {
  const team = teamOf(state)
  const id = state.addressed?.[concernId]?.by ?? team.pastNotes?.[concernId] ?? team.primaryId
  const m = team.members.find((x) => x.id === id)
  if (!m) return state.profile.contactName
  return m.status === "removed"
    ? `${displayName(m)} ${tr("(no longer on the team)", "(ya no está en el equipo)")}`
    : displayName(m)
}

/** How many notes on record each member wrote. */
export function notesBy(state: State, memberId: string, concernIds: string[]) {
  const team = teamOf(state)
  return concernIds.filter(
    (id) => (state.addressed?.[id]?.by ?? team.pastNotes?.[id] ?? team.primaryId) === memberId
  ).length
}

// ---- changes ------------------------------------------------------------------------

const newMemberId = () => `m-${Math.random().toString(36).slice(2, 9)}`

function update(fn: (team: Team, s: State) => Team, extra?: (s: State, team: Team) => Partial<State>) {
  setState((s) => {
    const team = fn(teamOf(s), s)
    return { ...s, ...extra?.(s, team), team }
  })
}

const log = (team: Team, e: Omit<TeamEvent, "on">): TeamEvent[] =>
  [...(team.history ?? []), { ...e, on: todayISO() }].slice(-40)

export type InviteDraft = {
  name: string
  email: string
  mobile: string
  sentBy: "email" | "text"
  role: Role
  locationIds: string[]
  lang: "en" | "es"
}

export function invite(d: InviteDraft) {
  const id = newMemberId()
  update((team) => {
    const by = viewer(team).id
    const member: Member = {
      id,
      name: d.name.trim(),
      email: d.sentBy === "email" ? d.email.trim() : "",
      mobile: d.sentBy === "text" ? formatPhone(d.mobile) : "",
      role: d.role,
      locationIds: d.role === "manager" ? d.locationIds : [],
      status: "invited",
      notify: defaultNotify(d.role, d.locationIds),
      lang: d.lang,
      sentBy: d.sentBy,
      invitedOn: todayISO(),
      invitedBy: by,
    }
    return {
      ...team,
      members: [...team.members, member],
      history: log(team, { kind: "invited", by, who: id, detail: d.role }),
    }
  })
  return id
}

export function resendInvite(id: string) {
  update((team) => ({
    ...team,
    members: team.members.map((m) => (m.id === id ? { ...m, invitedOn: todayISO() } : m)),
    history: log(team, { kind: "resent", by: viewer(team).id, who: id }),
  }))
}

/** A cancelled invitation leaves the team; the history keeps a line for it. */
export function cancelInvite(id: string) {
  update((team) => {
    const gone = team.members.find((m) => m.id === id)
    return {
      ...team,
      members: team.members.filter((m) => m.id !== id),
      history: log(team, {
        kind: "cancelled",
        by: viewer(team).id,
        who: id,
        detail: gone ? displayName(gone) : undefined,
      }),
    }
  })
}

/** Prototype: the invitation link opens the accept page for this invitation. */
export function openInvitation(id: string) {
  update((team) => ({ ...team, opening: id }))
}

/** Accepting sets their name and makes them active; the prototype then shows their view. */
export function acceptInvite(id: string, details: { name: string; mobile?: string }) {
  update((team) => ({
    ...team,
    // the link stays open until another is opened, so the accept page doesn't flash "not valid"
    viewingAs: id,
    members: team.members.map((m) =>
      m.id === id
        ? {
            ...m,
            name: details.name.trim(),
            mobile: details.mobile && isPhone(details.mobile) ? formatPhone(details.mobile) : m.mobile,
            status: "active",
            joinedOn: todayISO(),
          }
        : m
    ),
    history: log(team, { kind: "joined", by: id, who: id }),
  }))
}

/**
 * Why a role change isn't allowed, or "" when it is. Only an owner touches an
 * owner, and the last owner can't stop being one.
 */
export function roleChangeBlock(team: Team, actor: Member, target: Member, role: Role) {
  if (target.role === role) return ""
  if (actor.role !== "owner" && actor.role !== "admin")
    return tr("Only owners and admins can change roles.", "Solo los dueños y administradores pueden cambiar roles.")
  if (target.role === "owner" && actor.role !== "owner")
    return tr("Only an owner can change an owner’s role.", "Solo un dueño puede cambiar el rol de otro dueño.")
  if (role === "owner" && actor.role !== "owner")
    return tr("Only an owner can make someone an owner.", "Solo un dueño puede hacer dueño a alguien.")
  if (target.role === "owner" && target.status === "active" && activeOwners(team).length <= 1)
    return tr(
      `${firstOf(target)} is the only owner. Make someone else an owner first, or transfer ownership.`,
      `${firstOf(target)} es el único dueño. Primero haz dueño a alguien más o transfiere la propiedad.`
    )
  return ""
}

export function removeBlock(team: Team, actor: Member, target: Member) {
  if (actor.role !== "owner" && actor.role !== "admin")
    return tr("Only owners and admins can remove people.", "Solo los dueños y administradores pueden quitar personas.")
  if (target.id === actor.id)
    return tr(
      "You can’t remove yourself. Ask another owner or admin.",
      "No puedes quitarte a ti mismo. Pídeselo a otro dueño o administrador."
    )
  if (target.role === "owner" && actor.role !== "owner")
    return tr("Only an owner can remove an owner.", "Solo un dueño puede quitar a un dueño.")
  if (target.role === "owner" && activeOwners(team).length <= 1)
    return tr(
      `${firstOf(target)} is the only owner, and a business always has one.`,
      `${firstOf(target)} es el único dueño, y un negocio siempre tiene uno.`
    )
  return ""
}

export function changeAccess(
  id: string,
  next: { role: Role; locationIds: string[]; notify: Notify; title?: string }
) {
  update((team) => {
    const before = team.members.find((m) => m.id === id)
    const by = viewer(team).id
    let history = team.history ?? []
    if (before && before.role !== next.role)
      history = log({ ...team, history }, { kind: "role", by, who: id, detail: next.role })
    else if (
      before &&
      next.role === "manager" &&
      [...before.locationIds].sort().join() !== [...next.locationIds].sort().join()
    )
      history = log({ ...team, history }, { kind: "locations", by, who: id })
    return {
      ...team,
      history,
      members: team.members.map((m) =>
        m.id === id
          ? {
              ...m,
              role: next.role,
              locationIds: next.role === "manager" ? next.locationIds : [],
              lostLocation: next.role === "manager" && next.locationIds.length === 0 ? m.lostLocation : undefined,
              notify:
                next.role === "manager" && next.notify.where !== "all"
                  ? { ...next.notify, where: next.notify.where.filter((l) => next.locationIds.includes(l)) }
                  : next.role === "manager"
                    ? { ...next.notify, where: next.locationIds }
                    : next.notify,
              title: next.title ?? m.title,
            }
          : m
      ),
    }
  })
}

/** Their own alerts: anyone can change these for themselves. */
export function setNotify(id: string, notify: Notify) {
  update((team) => ({
    ...team,
    members: team.members.map((m) => (m.id === id ? { ...m, notify } : m)),
  }))
}

/**
 * Removing someone keeps them on the team list as "no longer on the team", so
 * the notes they wrote stay on the record under their name.
 */
export function removeMember(id: string) {
  update((team) => ({
    ...team,
    viewingAs: team.viewingAs === id ? undefined : team.viewingAs,
    members: team.members.map((m) =>
      m.id === id ? { ...m, status: "removed", removedOn: todayISO() } : m
    ),
    history: log(team, { kind: "removed", by: viewer(team).id, who: id }),
  }))
}

/**
 * Hand ownership to someone: they become an owner and the main contact, and
 * the person handing it over becomes an admin (or stays an owner).
 */
export function transferOwnership(toId: string, stayOwner: boolean) {
  update(
    (team, s) => {
      const me = viewer(team)
      const p = s.profile
      return {
        ...team,
        primaryId: toId,
        // the prototype keeps showing the person who handed it over
        viewingAs: me.id,
        members: team.members.map((m) => {
          if (m.id === toId) return { ...m, role: "owner" as Role, locationIds: [], notify: { ...m.notify, where: "all" as const } }
          if (m.id === me.id) {
            // keep the old main owner's details on their own record
            const kept = m.id === team.primaryId ? { name: p.contactName, email: p.contactEmail, mobile: p.contactMobile } : {}
            return { ...m, ...kept, role: stayOwner ? "owner" : "admin" }
          }
          if (m.id === team.primaryId)
            return { ...m, name: p.contactName, email: p.contactEmail, mobile: p.contactMobile }
          return m
        }),
        history: log(team, { kind: "transferred", by: me.id, who: toId }),
      }
    },
    (s, team) => {
      const to = team.members.find((m) => m.id === team.primaryId)
      if (!to) return {}
      return {
        profile: {
          ...s.profile,
          contactName: to.name,
          contactEmail: to.email,
          contactMobile: to.mobile,
        },
      }
    }
  )
}

/** Prototype only: show the dashboard as this person sees it. */
export function setViewingAs(id: string | undefined) {
  update((team) => ({ ...team, viewingAs: id }))
}

export function dismissNudge() {
  update((team) => ({ ...team, nudgeDismissed: true }))
}

/**
 * A location is being removed from the profile: managers scoped to it lose it,
 * and anyone left with no locations is marked so the Team screen can say why.
 */
export function dropLocation(s: State, id: string): Team | undefined {
  if (!s.team) return undefined
  const team = teamOf(s)
  const name = s.profile.locations.find((l) => l.id === id)?.name ?? ""
  const touched = team.members.filter((m) => m.role === "manager" && m.locationIds.includes(id))
  if (!touched.length) return s.team
  let history = team.history ?? []
  history = log({ ...team, history }, { kind: "location-removed", by: viewer(team).id, who: "", detail: name })
  return {
    ...s.team,
    history,
    members: s.team.members.map((m) => {
      if (!(m.role === "manager" && m.locationIds.includes(id))) return m
      const left = m.locationIds.filter((x) => x !== id)
      const where = m.notify.where === "all" ? m.notify.where : m.notify.where.filter((x) => x !== id)
      return { ...m, locationIds: left, notify: { ...m.notify, where }, lostLocation: left.length ? undefined : name }
    }),
  }
}

/** Managers (active or invited) who cover only this location, or this one among others. */
export function managersAt(s: State, id: string) {
  return teamOf(s).members.filter(
    (m) => m.status !== "removed" && m.role === "manager" && m.locationIds.includes(id)
  )
}

/** The prototype's one-shot: open the invite sheet when the Team screen next opens. */
let inviteOnArrival = false
export const askToInvite = () => {
  inviteOnArrival = true
}
/** Read when the Team screen mounts (as its initial state); cleared after. */
export const inviteRequested = () => inviteOnArrival
export const clearInviteRequest = () => {
  inviteOnArrival = false
}

// ---- the invitation -----------------------------------------------------------------

/** The link in the invitation, as it would read (made up, never live). */
export const inviteLink = (m: Member) => `fairshift.example/join/${m.id.replace(/^m-/, "").slice(0, 6).toUpperCase()}`

// ---- sample teams -------------------------------------------------------------------

/**
 * The sample farm's team: the owner, an office manager as admin, an HR viewer,
 * a crew lead managing each location (both also on the worker roster), one
 * invitation waiting, one that expired, and a former manager whose notes stay
 * on the record.
 */
export function sampleTeam(): Team {
  const today = todayISO()
  const ago = (n: number) => addDaysISO(today, -n)
  const m = (x: Partial<Member> & Pick<Member, "id" | "name" | "role">): Member => ({
    email: "",
    mobile: "",
    locationIds: [],
    status: "active",
    notify: defaultNotify(x.role, x.locationIds),
    joinedOn: ago(90),
    invitedBy: OWNER_ID,
    ...x,
  })
  return {
    primaryId: OWNER_ID,
    members: [
      m({ id: OWNER_ID, name: "Elena Marsh", role: "owner", email: "elena@linderoverde.example", mobile: "(530) 555-0100", joinedOn: ago(120), invitedBy: undefined }),
      m({
        id: "m-rachel",
        name: "Rachel Torres",
        title: "Office manager",
        role: "admin",
        email: "rachel@linderoverde.example",
        mobile: "(530) 555-0131",
        notify: { concerns: true, text: false, email: true, where: "all", summary: true },
      }),
      m({
        id: "m-mateo",
        name: "Mateo Ibarra",
        title: "Crew lead",
        role: "manager",
        mobile: "(530) 555-0112",
        locationIds: ["loc-1"],
        lang: "es",
        joinedOn: ago(40),
      }),
      m({
        id: "m-june",
        name: "June Okafor",
        title: "Shed lead",
        role: "manager",
        mobile: "(530) 555-0119",
        email: "june@linderoverde.example",
        locationIds: ["loc-2"],
        joinedOn: ago(40),
        notify: { concerns: true, text: true, email: true, where: ["loc-2"], summary: false },
      }),
      m({
        id: "m-dana",
        name: "Dana Kim",
        title: "HR consultant",
        role: "viewer",
        email: "dana@hrpartners.example",
        joinedOn: ago(30),
      }),
      m({
        id: "m-sam",
        name: "Sam Whitfield",
        title: "Bookkeeper",
        role: "viewer",
        email: "sam@whitfieldbooks.example",
        status: "invited",
        sentBy: "email",
        lang: "en",
        invitedOn: ago(2),
        joinedOn: undefined,
      }),
      m({
        id: "m-payroll",
        name: "",
        role: "admin",
        email: "payroll@linderoverde.example",
        status: "invited",
        sentBy: "email",
        lang: "en",
        invitedOn: ago(11),
        joinedOn: undefined,
      }),
      m({
        id: "m-tom",
        name: "Tom Reyes",
        title: "Crew lead",
        role: "manager",
        mobile: "(530) 555-0140",
        locationIds: ["loc-1"],
        status: "removed",
        joinedOn: ago(200),
        removedOn: ago(21),
      }),
    ],
    pastNotes: { "wash-station": "m-mateo", ladder: "m-rachel", "rest-break": "m-tom" },
    history: [
      { on: ago(120), kind: "joined", by: OWNER_ID, who: OWNER_ID },
      { on: ago(90), kind: "invited", by: OWNER_ID, who: "m-rachel", detail: "admin" },
      { on: ago(89), kind: "joined", by: "m-rachel", who: "m-rachel" },
      { on: ago(41), kind: "invited", by: "m-rachel", who: "m-mateo", detail: "manager" },
      { on: ago(41), kind: "invited", by: "m-rachel", who: "m-june", detail: "manager" },
      { on: ago(40), kind: "joined", by: "m-mateo", who: "m-mateo" },
      { on: ago(40), kind: "joined", by: "m-june", who: "m-june" },
      { on: ago(31), kind: "invited", by: OWNER_ID, who: "m-dana", detail: "viewer" },
      { on: ago(30), kind: "joined", by: "m-dana", who: "m-dana" },
      { on: ago(21), kind: "removed", by: OWNER_ID, who: "m-tom" },
      { on: ago(11), kind: "invited", by: "m-rachel", who: "m-payroll", detail: "admin" },
      { on: ago(2), kind: "invited", by: OWNER_ID, who: "m-sam", detail: "viewer" },
    ],
  }
}

/** The sample orchard's team: the same owner, its own admin, and Rachel as a viewer. */
export function sampleOrchardTeam(): Team {
  const today = todayISO()
  const ago = (n: number) => addDaysISO(today, -n)
  return {
    primaryId: OWNER_ID,
    members: [
      { id: OWNER_ID, name: "Elena Marsh", email: "elena@linderoverde.example", mobile: "(530) 555-0100", role: "owner", locationIds: [], status: "active", notify: defaultNotify("owner"), joinedOn: ago(60) },
      { id: "m-luis", name: "Luis Ortega", title: "Orchard manager", email: "luis@vallealto.example", mobile: "(530) 555-0150", role: "admin", locationIds: [], status: "active", notify: { ...defaultNotify("admin"), text: true }, joinedOn: ago(58), invitedBy: OWNER_ID },
      { id: "m-rachel", name: "Rachel Torres", title: "Office manager", email: "rachel@linderoverde.example", mobile: "(530) 555-0131", role: "viewer", locationIds: [], status: "active", notify: defaultNotify("viewer"), joinedOn: ago(50), invitedBy: OWNER_ID },
    ],
    history: [
      { on: ago(60), kind: "joined", by: OWNER_ID, who: OWNER_ID },
      { on: ago(58), kind: "joined", by: "m-luis", who: "m-luis" },
      { on: ago(50), kind: "joined", by: "m-rachel", who: "m-rachel" },
    ],
  }
}
