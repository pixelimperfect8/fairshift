// What the person viewing the dashboard may see and do, from their role on the
// team (team.ts). The dashboard, the record, the roster and the people search
// all ask here, so a location manager only sees their locations, a viewer
// can't change anything, and nobody sees a concern that names them or their
// own check-in replies.
import { buildRecordData, type ConcernDetail } from "./ledger"
import type { State, Worker } from "./store"
import {
  can,
  linkedWorker,
  maySee,
  memberLocations,
  teamOf,
  viewer,
  type Member,
  type Role,
} from "./team"

export type Access = {
  me: Member
  role: Role
  /** the main owner is viewing (the prototype's default) */
  isPrimary: boolean
  canManageTeam: boolean
  canEditRoster: boolean
  canEditProfile: boolean
  canAddress: boolean
  canExport: boolean
  canAddBusiness: boolean
  canManageBilling: boolean
  /** location names they cover; null for every location */
  locations: string[] | null
  /** the viewer's own row on the worker roster, if they are on it */
  self?: Worker
  seesLocation: (name: string) => boolean
  seesConcern: (c: ConcernDetail) => boolean
  /** a person on the roster, for the roster and people search (never themselves in search) */
  seesWorker: (w: Pick<Worker, "name" | "location">) => boolean
  /** one person's check-in on one payday */
  seesCheckin: (c: { payday: string; worker: { name: string; location: string } }) => boolean
}

export function accessFor(state: State, member?: Member): Access {
  const team = teamOf(state)
  const me = member ?? viewer(team)
  const role = me.role
  const locs = memberLocations(me, state.profile.locations)
  const locations = locs ? locs.map((l) => l.name) : null
  const self = linkedWorker(state.workers, me)
  const seesLocation = (name: string) => !locations || locations.includes(name)
  const seesConcern = (c: ConcernDetail) =>
    maySee(state, me, {
      where: c.where,
      namesManager: c.namesManager,
      raisedBy: c.threads.map((t) => t.worker.name),
    })
  // the replies behind a concern they may not see stay out of reach too
  let hidden: ConcernDetail[] | null = null
  const hiddenConcerns = () => {
    if (!hidden) hidden = buildRecordData(state).concerns.filter((c) => !seesConcern(c))
    return hidden
  }
  const isSelf = (name: string) => !!self && self.name === name
  return {
    me,
    role,
    isPrimary: me.id === team.primaryId,
    canManageTeam: can(role, "team") === true,
    canEditRoster: can(role, "roster") === true,
    canEditProfile: can(role, "roster") === true,
    canAddress: can(role, "address") !== false,
    canExport: can(role, "export") === true,
    canAddBusiness: role === "owner",
    canManageBilling: role === "owner" || role === "admin",
    locations,
    self,
    seesLocation,
    seesConcern,
    seesWorker: (w) => seesLocation(w.location),
    seesCheckin: (c) =>
      seesLocation(c.worker.location) &&
      !isSelf(c.worker.name) &&
      !hiddenConcerns().some(
        (k) => k.raised === c.payday && k.threads.some((t) => t.worker.name === c.worker.name)
      ),
  }
}
