"use client"

// The FairShift staff console's data: every business on FairShift, its send
// runs and the health numbers worked out from them. All sample data, made the
// same way on every load (a seeded random per account), except the prototype's
// own business, which uses its real profile, roster, team and history when its
// check-ins are on.
//
// The console's privacy rule is built in here, not just hidden in the screens:
// nothing below carries a worker's name, an answer or a concern's words. A
// concern is only a payday, a date raised and a date closed. Staff actions
// (pause, resume, resend, export, access requests) are kept in this browser in
// one append-only list, each with the staff member, the time and a reason.
import { useSyncExternalStore } from "react"

import { addDaysISO, todayISO } from "./data"
import { buildHistory } from "./history"
import { locale, tr } from "./i18n"
import type { State } from "./store"
import { activeMembers, displayName, teamOf } from "./team"

// ---- targets (PRD) -------------------------------------------------------------

export const TARGETS = {
  /** texts land within 2 hours of the payday send for 99% of employees */
  within2h: 0.99,
  response: 0.6,
  /** opt-outs per quarter: above this, the check-in may feel like surveillance */
  optOut: 0.05,
  reportOpened: 0.7,
  closedInPeriod: 0.8,
} as const

// ---- types -----------------------------------------------------------------------

export type AccountStatus = "setup" | "live" | "pilot" | "paused"
export type PaySchedule = "weekly" | "biweekly" | "semimonthly" | "monthly"
export const PERIOD_DAYS: Record<PaySchedule, number> = { weekly: 7, biweekly: 14, semimonthly: 15, monthly: 30 }

export type FailReason = "invalid" | "carrier" | "landline" | "optedOut"
export const FAIL_REASONS: FailReason[] = ["invalid", "carrier", "landline", "optedOut"]

export type Run = {
  id: string
  payday: string
  /** the pay group it went to (index into the account's payGroups) */
  group: number
  /** "sending" is today's run, still going out */
  state: "done" | "sending"
  /** texts to send: everyone opted in for this pay group */
  sent: number
  delivered: number
  /** delivered within 2 hours of the send starting */
  within2h: number
  failed: Record<FailReason, number>
  retries: number
  /** held until morning: the person's local time was in quiet hours */
  quietHolds: number
  replies: number
  optOuts: number
  /** minutes from the send starting until 99% of deliverable texts landed */
  minutesTo99: number
  /** the owner opened the payday report */
  reportOpened: boolean
  /** while sending: still waiting, and handed to the carrier but not yet confirmed */
  queued: number
  sending: number
}

/** A concern as staff see it: when, and whether it was closed. Never its words or who raised it. */
export type ConcernStat = { id: string; payday: string; raised: string; closed: string | null; periodDays: number }

export type PayGroup = { name: [string, string]; schedule: PaySchedule; workers: number; lastPayday: string; nextPayday: string }

export type TeamRole = "owner" | "admin" | "manager" | "viewer"

export type Source =
  | { kind: "direct" }
  | { kind: "agent"; agent: string; agency: string }

export type Account = {
  id: string
  name: string
  industry: [string, string]
  city: string
  status: AccountStatus
  /** the status before any staff pause */
  baseStatus: AccountStatus
  source: Source
  pilotUntil?: string
  union?: boolean
  joined: string
  locations: string[]
  payGroups: PayGroup[]
  workers: number
  carrier: "registered" | "pending"
  consent: { optedIn: number; invited: number; declined: number; optedOut: number; badNumber: number }
  team: { name: string; email: string; role: TeamRole }[]
  /** newest first, at most 8 */
  runs: Run[]
  concerns: ConcernStat[]
  /** the business on screen in the owner prototype */
  fromPrototype?: boolean
  /** why the account is paused, when it is */
  pausedSince?: string
}

// ---- seeded sample ---------------------------------------------------------------

function seeded(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => {
    h += 0x6d2b79f5
    let t = h
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Seed = {
  id: string
  name: string
  industry: [string, string]
  city: string
  status: AccountStatus
  source: Source
  pilotUntil?: string
  union?: boolean
  joinedAgo: number
  locations: string[]
  groups: { name: [string, string]; schedule: PaySchedule; workers: number; lastAgo: number }[]
  carrier: "registered" | "pending"
  team: Account["team"]
  // how the sample behaves
  consent: number
  response: number
  /** opt-outs per quarter, as a share of people opted in */
  optOutQuarter: number
  /** opt-outs climbing payday after payday */
  rising?: boolean
  failMult: number
  /** runs (by index, newest 0) that missed the 2-hour target */
  late?: number[]
  quiet?: number
  concernRate: number
  closeOnTime: number
  reportOpen: number
  /** today's run: how far it has got (1 = done) */
  progress?: number
  pausedAgo?: number
}

const pilotEnd = () => `${new Date().getFullYear()}-12-31`

const SEEDS: Seed[] = [
  {
    id: "lindero",
    name: "Lindero Verde Farms",
    industry: ["Farm", "Granja"],
    city: "Woodland, CA",
    status: "pilot",
    source: { kind: "direct" },
    joinedAgo: 120,
    locations: ["North ranch", "Packing shed"],
    groups: [{ name: ["Weekly crew", "Cuadrilla semanal"], schedule: "weekly", workers: 11, lastAgo: 6 }],
    carrier: "registered",
    team: [
      { name: "Elena Marsh", email: "elena@linderoverde.example", role: "owner" },
      { name: "Rachel Torres", email: "rachel@linderoverde.example", role: "admin" },
    ],
    consent: 0.92,
    response: 0.68,
    optOutQuarter: 0.0,
    failMult: 0.6,
    concernRate: 0.5,
    closeOnTime: 0.8,
    reportOpen: 0.9,
  },
  {
    id: "ricks",
    name: "Rick's Club",
    industry: ["Restaurant and bar", "Restaurante y bar"],
    city: "Oakland, CA",
    status: "pilot",
    source: { kind: "direct" },
    joinedAgo: 75,
    locations: ["Rick's Club, Telegraph Ave"],
    groups: [{ name: ["Weekly staff", "Personal semanal"], schedule: "weekly", workers: 24, lastAgo: 0 }],
    carrier: "registered",
    team: [
      { name: "Rick Alvarez", email: "rick@ricksclub.example", role: "owner" },
      { name: "Tasha Grant", email: "tasha@ricksclub.example", role: "admin" },
      { name: "Leo Brandt", email: "leo@ricksclub.example", role: "manager" },
    ],
    consent: 0.88,
    response: 0.71,
    optOutQuarter: 0.025,
    failMult: 1,
    concernRate: 0.6,
    closeOnTime: 0.85,
    reportOpen: 0.95,
    progress: 1,
  },
  {
    id: "treasurer",
    name: "California State Treasurer's Office",
    industry: ["Government", "Gobierno"],
    city: "Sacramento, CA",
    status: "pilot",
    source: { kind: "direct" },
    pilotUntil: pilotEnd(),
    union: true,
    joinedAgo: 64,
    locations: ["Sacramento, Capitol Mall", "Los Angeles office", "San Francisco office"],
    groups: [
      { name: ["Monthly payroll", "Nómina mensual"], schedule: "monthly", workers: 468, lastAgo: 2 },
      { name: ["Semimonthly (hourly and seasonal)", "Quincenal (por hora y temporada)"], schedule: "semimonthly", workers: 72, lastAgo: 3 },
    ],
    carrier: "registered",
    team: [
      { name: "Dana Whitfield", email: "dana.whitfield@treasurer.example", role: "owner" },
      { name: "Marcus Lee", email: "marcus.lee@treasurer.example", role: "admin" },
      { name: "Priya Shah", email: "priya.shah@treasurer.example", role: "viewer" },
      { name: "Tom Nguyen", email: "tom.nguyen@treasurer.example", role: "manager" },
    ],
    consent: 0.81,
    response: 0.54,
    optOutQuarter: 0.031,
    failMult: 0.7,
    late: [3],
    quiet: 0.004,
    concernRate: 1.6,
    closeOnTime: 0.72,
    reportOpen: 0.85,
  },
  {
    id: "harbor",
    name: "Harbor Light Car Wash",
    industry: ["Car wash", "Lavado de autos"],
    city: "Long Beach, CA",
    status: "live",
    source: { kind: "agent", agent: "Dana Ruiz", agency: "Ruiz Insurance Group" },
    joinedAgo: 150,
    locations: ["Harbor Blvd", "Ocean Ave", "Atlantic Ave"],
    groups: [{ name: ["Every two weeks", "Cada dos semanas"], schedule: "biweekly", workers: 41, lastAgo: 6 }],
    carrier: "registered",
    team: [
      { name: "Gus Petrakis", email: "gus@harborlightwash.example", role: "owner" },
      { name: "Irene Petrakis", email: "irene@harborlightwash.example", role: "admin" },
    ],
    consent: 0.9,
    response: 0.64,
    optOutQuarter: 0.034,
    failMult: 1.3,
    concernRate: 0.7,
    closeOnTime: 0.9,
    reportOpen: 0.7,
  },
  {
    id: "sunrise",
    name: "Sunrise Home Care",
    industry: ["Home care", "Cuidado en casa"],
    city: "Riverside, CA",
    status: "live",
    source: { kind: "agent", agent: "Dana Ruiz", agency: "Ruiz Insurance Group" },
    joinedAgo: 130,
    locations: ["Riverside office", "Client homes"],
    groups: [{ name: ["Every two weeks", "Cada dos semanas"], schedule: "biweekly", workers: 64, lastAgo: 0 }],
    carrier: "registered",
    team: [
      { name: "Monica Hale", email: "monica@sunrisehomecare.example", role: "owner" },
      { name: "Andre Wills", email: "andre@sunrisehomecare.example", role: "manager" },
    ],
    consent: 0.84,
    response: 0.47,
    optOutQuarter: 0.11,
    rising: true,
    failMult: 1.4,
    quiet: 0.03,
    concernRate: 1.1,
    closeOnTime: 0.55,
    reportOpen: 0.35,
    progress: 0.82,
  },
  {
    id: "mesa",
    name: "Mesa Verde Landscaping",
    industry: ["Landscaping", "Jardinería"],
    city: "Fresno, CA",
    status: "live",
    source: { kind: "direct" },
    joinedAgo: 200,
    locations: ["Yard, Blackstone Ave", "North crew"],
    groups: [{ name: ["Weekly crew", "Cuadrilla semanal"], schedule: "weekly", workers: 38, lastAgo: 1 }],
    carrier: "registered",
    team: [
      { name: "Hector Ruelas", email: "hector@mesaverdeland.example", role: "owner" },
      { name: "Sara Ruelas", email: "sara@mesaverdeland.example", role: "admin" },
    ],
    consent: 0.93,
    response: 0.66,
    optOutQuarter: 0.012,
    failMult: 1,
    concernRate: 0.5,
    closeOnTime: 0.9,
    reportOpen: 0.8,
  },
  {
    id: "goldencrust",
    name: "Golden Crust Bakery",
    industry: ["Bakery", "Panadería"],
    city: "San Jose, CA",
    status: "live",
    source: { kind: "direct" },
    joinedAgo: 95,
    locations: ["Bakery, 1st St", "Farmers market stall"],
    groups: [{ name: ["Every two weeks", "Cada dos semanas"], schedule: "biweekly", workers: 26, lastAgo: 7 }],
    carrier: "registered",
    team: [{ name: "Linh Tran", email: "linh@goldencrust.example", role: "owner" }],
    consent: 0.96,
    response: 0.69,
    optOutQuarter: 0.0,
    failMult: 0.8,
    concernRate: 0.3,
    closeOnTime: 1,
    reportOpen: 0.85,
  },
  {
    id: "pinecrest",
    name: "Pinecrest Senior Living",
    industry: ["Senior living", "Residencia de mayores"],
    city: "Santa Rosa, CA",
    status: "live",
    source: { kind: "direct" },
    joinedAgo: 180,
    locations: ["Pinecrest, Fountaingrove"],
    groups: [{ name: ["Twice a month", "Dos veces al mes"], schedule: "semimonthly", workers: 112, lastAgo: 3 }],
    carrier: "registered",
    team: [
      { name: "Beth Carlisle", email: "beth@pinecrestliving.example", role: "owner" },
      { name: "Omar Haddad", email: "omar@pinecrestliving.example", role: "admin" },
      { name: "Kim Sato", email: "kim@pinecrestliving.example", role: "viewer" },
    ],
    consent: 0.86,
    response: 0.57,
    optOutQuarter: 0.041,
    failMult: 1.1,
    late: [0, 4],
    quiet: 0.06,
    concernRate: 1.2,
    closeOnTime: 0.78,
    reportOpen: 0.6,
  },
  {
    id: "valleypack",
    name: "Valley Pack & Ship",
    industry: ["Warehouse", "Almacén"],
    city: "Fresno, CA",
    status: "live",
    source: { kind: "agent", agent: "Mark Ellison", agency: "Coastal Shield Insurance" },
    joinedAgo: 110,
    locations: ["Fresno warehouse", "Visalia warehouse"],
    groups: [{ name: ["Weekly", "Semanal"], schedule: "weekly", workers: 85, lastAgo: 0 }],
    carrier: "registered",
    team: [
      { name: "Craig Benton", email: "craig@valleypack.example", role: "owner" },
      { name: "Rosa Medina", email: "rosa@valleypack.example", role: "manager" },
      { name: "Will Ortiz", email: "will@valleypack.example", role: "manager" },
    ],
    consent: 0.83,
    response: 0.55,
    optOutQuarter: 0.085,
    rising: true,
    failMult: 1.6,
    late: [2],
    concernRate: 1.3,
    closeOnTime: 0.7,
    reportOpen: 0.55,
    progress: 0.55,
  },
  {
    id: "northgate",
    name: "Northgate Auto Repair",
    industry: ["Auto repair", "Taller mecánico"],
    city: "Sacramento, CA",
    status: "live",
    source: { kind: "direct" },
    joinedAgo: 240,
    locations: ["Northgate Blvd shop"],
    groups: [{ name: ["Monthly", "Mensual"], schedule: "monthly", workers: 9, lastAgo: 3 }],
    carrier: "registered",
    team: [{ name: "Frank DeLuca", email: "frank@northgateauto.example", role: "owner" }],
    consent: 1,
    response: 0.62,
    optOutQuarter: 0.0,
    failMult: 0.5,
    concernRate: 0.2,
    closeOnTime: 1,
    reportOpen: 0.4,
  },
  {
    id: "baystreet",
    name: "Bay Street Diner",
    industry: ["Restaurant", "Restaurante"],
    city: "Alameda, CA",
    status: "setup",
    source: { kind: "agent", agent: "Mark Ellison", agency: "Coastal Shield Insurance" },
    joinedAgo: 4,
    locations: ["Bay Street Diner"],
    groups: [{ name: ["Every two weeks", "Cada dos semanas"], schedule: "biweekly", workers: 17, lastAgo: -8 }],
    carrier: "pending",
    team: [{ name: "Nadia Farouk", email: "nadia@baystreetdiner.example", role: "owner" }],
    consent: 0,
    response: 0,
    optOutQuarter: 0,
    failMult: 0,
    concernRate: 0,
    closeOnTime: 0,
    reportOpen: 0,
  },
  {
    id: "copperkettle",
    name: "Copper Kettle Catering",
    industry: ["Catering", "Banquetes"],
    city: "Pasadena, CA",
    status: "paused",
    source: { kind: "direct" },
    joinedAgo: 160,
    locations: ["Kitchen, Colorado Blvd", "Event staff"],
    groups: [{ name: ["Weekly", "Semanal"], schedule: "weekly", workers: 33, lastAgo: 5 }],
    carrier: "registered",
    team: [
      { name: "Joanna Pike", email: "joanna@copperkettle.example", role: "owner" },
      { name: "Ben Pike", email: "ben@copperkettle.example", role: "admin" },
    ],
    consent: 0.87,
    response: 0.61,
    optOutQuarter: 0.02,
    failMult: 1,
    concernRate: 0.5,
    closeOnTime: 0.8,
    reportOpen: 0.75,
    pausedAgo: 12,
  },
]

const ago = (n: number) => addDaysISO(todayISO(), -n)
const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00`) - Date.parse(`${a}T00:00:00`)) / 86400000)

function buildAccount(s: Seed): Account {
  const rand = seeded(s.id)
  const today = todayISO()
  const joined = ago(s.joinedAgo)
  const workers = s.groups.reduce((n, g) => n + g.workers, 0)
  const optedIn = Math.round(workers * s.consent)
  const pausedSince = s.pausedAgo !== undefined ? ago(s.pausedAgo) : undefined

  const payGroups: PayGroup[] = s.groups.map((g) => {
    const period = PERIOD_DAYS[g.schedule]
    const last = ago(g.lastAgo)
    return { name: g.name, schedule: g.schedule, workers: g.workers, lastPayday: last, nextPayday: g.lastAgo < 0 ? last : addDaysISO(last, period) }
  })

  // every pay group's paydays since joining (and before any pause), newest first
  const slots: { payday: string; group: number; i: number }[] = []
  s.groups.forEach((g, gi) => {
    if (g.lastAgo < 0) return
    const period = PERIOD_DAYS[g.schedule]
    for (let i = 0; i < 12; i++) {
      const payday = ago(g.lastAgo + i * period)
      if (payday < joined) break
      if (pausedSince && payday >= pausedSince) continue
      slots.push({ payday, group: gi, i })
    }
  })
  slots.sort((a, b) => (a.payday < b.payday ? 1 : -1))
  const chosen = slots.slice(0, 8)

  const runs: Run[] = []
  // people who opted out after a run were still getting texts before it
  const laterOptOuts = new Map<number, number>()
  for (const slot of chosen) {
    const g = s.groups[slot.group]
    const share = g.workers / workers
    const r = () => rand()
    const base = Math.round(optedIn * share) + (laterOptOuts.get(slot.group) ?? 0)
    const sent = base
    // small counts round by chance, so a rate of 0.6 per run still adds up over runs
    const chance = (x: number) => Math.floor(x + r())
    const fail = (rate: number) => chance(sent * rate * s.failMult * (0.4 + 1.2 * r()))
    const failed = { invalid: fail(0.006), carrier: fail(0.0018), landline: fail(0.003), optedOut: fail(0.0015) }
    const failedAll = failed.invalid + failed.carrier + failed.landline + failed.optedOut
    const perRun = s.optOutQuarter / (91 / PERIOD_DAYS[g.schedule])
    const trend = s.rising ? 1.6 - slot.i * 0.2 : 1
    const optOuts = chance(sent * perRun * Math.max(0.2, trend) * (0.5 + r()))
    laterOptOuts.set(slot.group, (laterOptOuts.get(slot.group) ?? 0) + optOuts)
    const sendingToday = slot.payday === today && (s.progress ?? 1) < 1
    const progress = sendingToday ? s.progress! : 1
    const deliverable = sent - failedAll
    const delivered = Math.round(deliverable * progress)
    const late = s.late?.includes(slot.i) && slot.group === 0
    const within2h = sendingToday
      ? delivered
      : late
        ? Math.round(delivered * (0.9 + 0.06 * r()))
        : delivered - Math.floor(delivered * 0.004 * r())
    const left = deliverable - delivered
    runs.push({
      id: `${s.id}-${slot.payday}-${slot.group}`,
      payday: slot.payday,
      group: slot.group,
      state: sendingToday ? "sending" : "done",
      sent,
      delivered,
      within2h,
      failed: sendingToday ? { invalid: failed.invalid, carrier: Math.round(failed.carrier * progress), landline: failed.landline, optedOut: failed.optedOut } : failed,
      retries: failed.carrier + Math.round(r() * 3),
      quietHolds: Math.round(sent * (s.quiet ?? 0) * (0.5 + r())),
      replies: Math.round(delivered * s.response * (0.92 + 0.16 * r()) * (sendingToday ? 0.4 : 1)),
      optOuts: sendingToday ? Math.round(optOuts * 0.3) : optOuts,
      minutesTo99: late ? 150 + Math.round(r() * 70) : 28 + Math.round(r() * 62),
      reportOpened: !sendingToday && r() < s.reportOpen,
      queued: sendingToday ? Math.round(left * 0.6) : 0,
      sending: sendingToday ? left - Math.round(left * 0.6) : 0,
    })
  }

  // concerns: a date raised and a date closed, nothing else
  const concerns: ConcernStat[] = []
  for (const run of runs) {
    if (run.state !== "done") continue
    const period = PERIOD_DAYS[s.groups[run.group].schedule]
    const n = Math.floor(s.concernRate * rand() * 2.2)
    for (let k = 0; k < n; k++) {
      const raised = addDaysISO(run.payday, Math.round(rand()))
      const days = rand() < s.closeOnTime ? 1 + Math.floor(rand() * (period - 1)) : period + 1 + Math.floor(rand() * period)
      const closedOn = addDaysISO(raised, days)
      concerns.push({ id: `${run.id}-c${k}`, payday: run.payday, raised, closed: closedOn <= today ? closedOn : null, periodDays: period })
    }
  }

  const optedOutQuarter = runs.filter((r) => r.payday >= quarterStart()).reduce((n, r) => n + r.optOuts, 0)
  return {
    id: s.id,
    name: s.name,
    industry: s.industry,
    city: s.city,
    status: s.status,
    baseStatus: s.status,
    source: s.source,
    pilotUntil: s.pilotUntil,
    union: s.union,
    joined,
    locations: s.locations,
    payGroups,
    workers,
    carrier: s.carrier,
    consent:
      s.status === "setup"
        ? { optedIn: 0, invited: 0, declined: 0, optedOut: 0, badNumber: 1 }
        : {
            optedIn,
            invited: Math.max(0, Math.round(workers * 0.04)),
            declined: Math.max(0, workers - optedIn - Math.round(workers * 0.04) - optedOutQuarter - Math.round(workers * 0.01)),
            optedOut: optedOutQuarter + Math.round(optedIn * s.optOutQuarter * 0.4),
            badNumber: Math.round(workers * 0.01),
          },
    team: s.team,
    runs,
    concerns,
    pausedSince,
  }
}

/** The first day of this calendar quarter. */
export function quarterStart() {
  const d = new Date()
  const q = Math.floor(d.getMonth() / 3) * 3
  return `${d.getFullYear()}-${String(q + 1).padStart(2, "0")}-01`
}

let cached: { state: State | null; accounts: Account[] } | null = null

/**
 * Every account. The prototype's own business (when its check-ins are on)
 * takes Lindero Verde's place with its real name, roster size, locations,
 * schedule, team, payday results and concern dates.
 */
export function baseAccounts(state: State | null): Account[] {
  if (cached && cached.state === state) return cached.accounts
  const accounts = SEEDS.map(buildAccount)
  if (state?.live && state.profile.name) {
    const i = accounts.findIndex((a) => a.id === "lindero")
    accounts[i] = fromPrototype(accounts[i], state)
  }
  cached = { state, accounts }
  return accounts
}

function fromPrototype(a: Account, state: State): Account {
  const p = state.profile
  const schedule: PaySchedule = p.schedule && p.schedule !== "custom" ? p.schedule : "weekly"
  const { paydays, concerns } = buildHistory(state)
  const team = activeMembers(teamOf(state)).map((m) => ({ name: displayName(m), email: m.email, role: m.role }))
  const workers = state.workers.length
  const runs = a.runs.map((r, i) => {
    const h = paydays[i]
    if (!h) return r
    const failedAll = r.failed.invalid + r.failed.carrier + r.failed.landline + r.failed.optedOut
    const delivered = Math.max(0, h.total - Math.min(failedAll, 1))
    return { ...r, payday: h.iso, sent: h.total, delivered, within2h: delivered, replies: Math.min(h.answered, delivered) }
  })
  const period = PERIOD_DAYS[schedule]
  return {
    ...a,
    name: p.name,
    locations: p.locations.map((l) => l.name).filter(Boolean),
    workers,
    payGroups: [{ ...a.payGroups[0], schedule, workers, lastPayday: paydays[0]?.iso ?? a.payGroups[0].lastPayday, nextPayday: p.nextPayday || a.payGroups[0].nextPayday }],
    team: team.length ? team : a.team,
    runs: runs.slice(0, 8),
    concerns: concerns.map((c) => ({ id: c.id, payday: c.raised, raised: c.raised, closed: c.addressedOn, periodDays: period })),
    consent: { ...a.consent, optedIn: workers, declined: 0, invited: 0 },
    fromPrototype: true,
  }
}

/** The accounts with staff pauses and resends applied. */
export function useAccounts(state: State | null): Account[] {
  const store = useAdminStore()
  return baseAccounts(state).map((a) => applyStore(a, store))
}

function applyStore(a: Account, s: AdminStore): Account {
  const paused = s.paused[a.id]
  let status = a.baseStatus
  let pausedSince = a.pausedSince
  if (paused === true) {
    status = "paused"
    pausedSince = pausedSince ?? todayISO()
  } else if (paused === false && a.baseStatus === "paused") {
    status = "live"
    pausedSince = undefined
  }
  const runs = a.runs.map((r) => {
    const resend = s.resent[r.id]
    if (!resend) return r
    return {
      ...r,
      delivered: r.delivered + resend.delivered,
      failed: { ...r.failed, carrier: Math.max(0, r.failed.carrier - resend.delivered) },
      retries: r.retries + resend.count,
    }
  })
  return { ...a, status, pausedSince, runs }
}

// ---- per-account numbers ----------------------------------------------------------

export const failedTotal = (r: Run) => r.failed.invalid + r.failed.carrier + r.failed.landline + r.failed.optedOut
/** texts that could land: not a bad number, landline or carrier-level opt-out */
export const deliverable = (r: Run) => r.sent - r.failed.invalid - r.failed.landline - r.failed.optedOut
/** a failed batch staff can resend: carrier-blocked texts (bad numbers and landlines would fail again) */
export const resendable = (r: Run) => (r.state === "done" ? r.failed.carrier : 0)

export const lastDone = (a: Account) => a.runs.find((r) => r.state === "done")
export const current = (a: Account) => a.runs.find((r) => r.state === "sending")

export function responseRate(runs: Run[]) {
  const d = runs.reduce((n, r) => n + r.delivered, 0)
  return d ? runs.reduce((n, r) => n + r.replies, 0) / d : null
}

export function within2hRate(runs: Run[]) {
  const done = runs.filter((r) => r.state === "done")
  const d = done.reduce((n, r) => n + deliverable(r), 0)
  return d ? done.reduce((n, r) => n + r.within2h, 0) / d : null
}

/** Opt-outs this quarter, as a share of everyone who was opted in at its start. */
export function optOutRate(a: Account) {
  const q = a.runs.filter((r) => r.payday >= quarterStart())
  const outs = q.reduce((n, r) => n + r.optOuts, 0)
  const base = a.consent.optedIn + outs
  return q.length && base ? { rate: outs / base, count: outs } : null
}

export function closedInPeriod(concerns: ConcernStat[]) {
  const today = todayISO()
  // only concerns old enough to have had their full pay period
  const due = concerns.filter((c) => daysBetween(c.raised, today) >= c.periodDays)
  if (!due.length) return null
  return due.filter((c) => c.closed && daysBetween(c.raised, c.closed) <= c.periodDays).length / due.length
}

export const openConcerns = (a: Account) => a.concerns.filter((c) => !c.closed)
export const ageDays = (c: ConcernStat) => daysBetween(c.raised, todayISO())
export const closedAfter = (c: ConcernStat) => (c.closed ? daysBetween(c.raised, c.closed) : null)

export const nextPayday = (a: Account) =>
  a.payGroups.map((g) => g.nextPayday).sort()[0] ?? ""

export type LastSend =
  | { kind: "none" }
  | { kind: "paused" }
  | { kind: "sending"; run: Run }
  | { kind: "late"; run: Run }
  | { kind: "failures"; run: Run }
  | { kind: "ok"; run: Run }

/** One line for the last send: sending now, late, with failures, or on time. */
export function lastSend(a: Account): LastSend {
  if (a.status === "paused") return { kind: "paused" }
  const now = current(a)
  if (now) return { kind: "sending", run: now }
  const run = lastDone(a)
  if (!run) return { kind: "none" }
  const rate = within2hRate([run]) ?? 1
  if (rate < TARGETS.within2h) return { kind: "late", run }
  if (resendable(run) > 0) return { kind: "failures", run }
  return { kind: "ok", run }
}

// ---- across all accounts ----------------------------------------------------------

/** Accounts sending check-ins: live and pilot. */
export const activeAccounts = (all: Account[]) => all.filter((a) => a.status === "live" || a.status === "pilot")

export function overview(all: Account[]) {
  const active = activeAccounts(all)
  const latest = active.map((a) => a.runs[0]).filter(Boolean) as Run[]
  const done = active.map(lastDone).filter(Boolean) as Run[]
  const sent = latest.reduce((n, r) => n + r.sent, 0)
  const failures = latest.reduce((n, r) => n + failedTotal(r), 0)
  const opted = active.reduce((n, a) => n + a.consent.optedIn, 0)
  const q = active.map(optOutRate).filter(Boolean) as { rate: number; count: number }[]
  const outs = q.reduce((n, x) => n + x.count, 0)
  return {
    businesses: active.length,
    settingUp: all.filter((a) => a.status === "setup").length,
    paused: all.filter((a) => a.status === "paused").length,
    workers: opted,
    sent,
    sending: latest.filter((r) => r.state === "sending").length,
    within2h: within2hRate(done),
    failures,
    failureRate: sent ? failures / sent : null,
    response: responseRate(done),
    optOut: opted + outs ? outs / (opted + outs) : null,
    optOutCount: outs,
    reportOpened: done.length ? done.filter((r) => r.reportOpened).length / done.length : null,
    reportOpenedCount: done.filter((r) => r.reportOpened).length,
    reportCount: done.length,
    closedInPeriod: closedInPeriod(active.flatMap((a) => a.concerns)),
  }
}

/** The last 8 weeks, oldest first: each week's runs across all accounts. */
export function weeks(all: Account[]) {
  const today = todayISO()
  const runs = activeAccounts(all).flatMap((a) => a.runs)
  return Array.from({ length: 8 }, (_, k) => {
    const w = 7 - k
    const end = addDaysISO(today, -7 * w)
    const start = addDaysISO(end, -6)
    const inWeek = runs.filter((r) => r.payday >= start && r.payday <= end)
    const done = inWeek.filter((r) => r.state === "done")
    const sent = inWeek.reduce((n, r) => n + r.sent, 0)
    const concerns = activeAccounts(all)
      .flatMap((a) => a.concerns)
      .filter((c) => c.raised >= start && c.raised <= end)
    return {
      start,
      end,
      sent,
      within2h: within2hRate(done),
      response: responseRate(done),
      optOuts: inWeek.reduce((n, r) => n + r.optOuts, 0),
      optOutShare: sent ? inWeek.reduce((n, r) => n + r.optOuts, 0) / sent : null,
      reportOpened: done.length ? done.filter((r) => r.reportOpened).length / done.length : null,
      closedInPeriod: closedInPeriod(concerns),
      failures: inWeek.reduce((n, r) => n + failedTotal(r), 0),
    }
  })
}

// ---- staff ------------------------------------------------------------------------

export type StaffRole = "support" | "admin"
export type Staff = { id: string; name: string; email: string; role: StaffRole }

export const STAFF: Staff[] = [
  { id: "jordan", name: "Jordan Price", email: "jordan@fairshift.co", role: "support" },
  { id: "sam", name: "Sam Okafor", email: "sam@fairshift.co", role: "support" },
  { id: "maya", name: "Maya Chen", email: "maya@fairshift.co", role: "admin" },
]

export type StaffAction = "resend" | "export" | "pause" | "resume" | "request"

/** Who can do what. Nobody, in any role, can read answers or concern text. */
export const CAN: Record<StaffAction, StaffRole[]> = {
  resend: ["support", "admin"],
  export: ["support", "admin"],
  pause: ["admin"],
  resume: ["admin"],
  request: ["admin"],
}

export const staffRoleName = (r: StaffRole) => (r === "admin" ? tr("Admin", "Administrador") : tr("Support", "Soporte"))

// ---- the console's own store: staff actions, append only ---------------------------

export type AuditKind = StaffAction | "approved" | "declined" | "viewed"

export type AuditEntry = {
  id: string
  account: string
  /** ISO date and time */
  at: string
  staff: string
  role: StaffRole | "owner"
  kind: AuditKind
  reason: string
  /** a payday, a count, a file name */
  detail?: string
}

export type AccessRequest = {
  id: string
  account: string
  payday: string
  at: string
  by: string
  reason: string
  status: "waiting" | "approved" | "declined"
  decidedAt?: string
  decidedBy?: string
}

type AdminStore = {
  staff: string
  paused: Record<string, boolean>
  resent: Record<string, { count: number; delivered: number; at: string }>
  log: AuditEntry[]
  requests: AccessRequest[]
}

const KEY = "fairshift-admin-console-v1"
const empty: AdminStore = { staff: "jordan", paused: {}, resent: {}, log: [], requests: [] }
let store: AdminStore = empty
let loaded = false
const listeners = new Set<() => void>()

function load() {
  if (loaded || typeof window === "undefined") return
  loaded = true
  try {
    const raw = window.localStorage.getItem(KEY)
    if (raw) store = { ...empty, ...(JSON.parse(raw) as Partial<AdminStore>) }
  } catch {
    // unreadable: start with the sample
  }
}

function save(next: AdminStore) {
  store = next
  try {
    window.localStorage.setItem(KEY, JSON.stringify(store))
  } catch {
    // keep going in memory
  }
  listeners.forEach((l) => l())
}

export function useAdminStore(): AdminStore {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    () => {
      load()
      return store
    },
    () => empty
  )
}

export const useStaff = (): Staff => {
  const s = useAdminStore()
  return STAFF.find((x) => x.id === s.staff) ?? STAFF[0]
}

export function setStaff(id: string) {
  load()
  save({ ...store, staff: id })
}

const newId = () => Math.random().toString(36).slice(2, 10)

function append(entry: Omit<AuditEntry, "id" | "at">, patch: Partial<AdminStore> = {}) {
  load()
  const at = new Date().toISOString()
  save({ ...store, ...patch, log: [...store.log, { ...entry, id: newId(), at }] })
}

const who = (s: Staff) => ({ staff: s.name, role: s.role })

export function pauseSends(account: string, staff: Staff, reason: string) {
  append({ account, ...who(staff), kind: "pause", reason }, { paused: { ...store.paused, [account]: true } })
}

export function resumeSends(account: string, staff: Staff, reason: string) {
  append({ account, ...who(staff), kind: "resume", reason }, { paused: { ...store.paused, [account]: false } })
}

export function resendBatch(run: Run, account: string, staff: Staff, reason: string) {
  const count = resendable(run)
  // most carrier-blocked texts go through on a retry; the rest stay failed
  const delivered = Math.max(0, count - Math.ceil(count / 4))
  append(
    { account, ...who(staff), kind: "resend", reason, detail: `${run.payday}|${count}|${delivered}` },
    { resent: { ...store.resent, [run.id]: { count, delivered, at: new Date().toISOString() } } }
  )
  return { count, delivered }
}

export function logExport(account: string, staff: Staff, reason: string, file: string) {
  append({ account, ...who(staff), kind: "export", reason, detail: file })
}

export function requestAccess(account: string, payday: string, staff: Staff, reason: string) {
  load()
  const req: AccessRequest = { id: newId(), account, payday, at: new Date().toISOString(), by: staff.name, reason, status: "waiting" }
  append({ account, ...who(staff), kind: "request", reason, detail: payday }, { requests: [...store.requests, req] })
}

/** Prototype only: the owner answers the request (in the product, from their dashboard). */
export function ownerDecides(id: string, approve: boolean, owner: string) {
  load()
  const req = store.requests.find((r) => r.id === id)
  if (!req) return
  const at = new Date().toISOString()
  const requests = store.requests.map((r) =>
    r.id === id ? { ...r, status: approve ? ("approved" as const) : ("declined" as const), decidedAt: at, decidedBy: owner } : r
  )
  append({ account: req.account, staff: owner, role: "owner", kind: approve ? "approved" : "declined", reason: "", detail: req.payday }, { requests })
}

/** Prototype only: back to the sample (the real log has no way to do this). */
export function resetConsole() {
  load()
  save({ ...empty, staff: store.staff })
}

// ---- sample history of staff actions --------------------------------------------------

const at = (daysAgo: number, time: string) => `${ago(daysAgo)}T${time}:00`

/** What staff did before this session, so the trail isn't empty. */
export function seededLog(): AuditEntry[] {
  return [
    { id: "s1", account: "copperkettle", at: at(12, "09:14"), staff: "Maya Chen", role: "admin", kind: "pause", reason: tr("Owner called: switching payroll providers, paydays will move. Pause until the new schedule is set.", "La dueña llamó: cambian de proveedor de nómina y los días de pago cambiarán. Pausar hasta tener el nuevo calendario.") },
    { id: "s2", account: "pinecrest", at: at(3, "11:52"), staff: "Jordan Price", role: "support", kind: "resend", reason: tr("Carrier delay this morning. Retrying the blocked texts.", "Retraso del operador esta mañana. Reintentando los textos bloqueados."), detail: `${ago(3)}|6|5` },
    { id: "s3", account: "treasurer", at: at(9, "15:30"), staff: "Maya Chen", role: "admin", kind: "export", reason: tr("Pilot midpoint review with the Treasurer's office.", "Revisión de mitad del piloto con la oficina del Tesorero."), detail: "fairshift-treasurer-delivery.csv" },
    { id: "s4", account: "sunrise", at: at(20, "10:05"), staff: "Maya Chen", role: "admin", kind: "request", reason: tr("Owner asked why replies dropped. Wanted to check the answers for a pattern.", "La dueña preguntó por qué bajaron las respuestas. Quería revisar las respuestas para ver un patrón."), detail: ago(28) },
    { id: "s5", account: "sunrise", at: at(19, "08:40"), staff: "Monica Hale", role: "owner", kind: "declined", reason: "", detail: ago(28) },
    { id: "s6", account: "valleypack", at: at(14, "13:20"), staff: "Sam Okafor", role: "support", kind: "resend", reason: tr("Owner reported texts missing at the Visalia warehouse.", "El dueño reportó textos faltantes en el almacén de Visalia."), detail: `${ago(14)}|9|7` },
    { id: "s7", account: "harbor", at: at(30, "16:02"), staff: "Jordan Price", role: "support", kind: "export", reason: tr("Agent asked for delivery numbers for the policy renewal. Counts only.", "El agente pidió cifras de entrega para la renovación de la póliza. Solo cifras."), detail: "fairshift-harbor-delivery.csv" },
  ]
}

export function auditFor(account: string | null, log: AuditEntry[]) {
  return [...seededLog(), ...log]
    .filter((e) => !account || e.account === account)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
}

export const seededRequests = (): AccessRequest[] => [
  { id: "r1", account: "sunrise", payday: ago(28), at: at(20, "10:05"), by: "Maya Chen", reason: "", status: "declined", decidedAt: at(19, "08:40"), decidedBy: "Monica Hale" },
]

// ---- formatting ------------------------------------------------------------------------

export const pct = (n: number | null, digits = 1) =>
  n === null ? "–" : new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n)

export const num = (n: number) => new Intl.NumberFormat(locale()).format(n)

export const scheduleName = (s: PaySchedule) =>
  ({
    weekly: tr("Weekly", "Semanal"),
    biweekly: tr("Every two weeks", "Cada dos semanas"),
    semimonthly: tr("Twice a month", "Dos veces al mes"),
    monthly: tr("Monthly", "Mensual"),
  })[s]

export const statusName = (s: AccountStatus) =>
  ({
    setup: tr("Setting up", "En configuración"),
    live: tr("Live", "Activo"),
    pilot: tr("Pilot", "Piloto"),
    paused: tr("Paused", "En pausa"),
  })[s]

export const reasonName = (r: FailReason) =>
  ({
    invalid: tr("Invalid number", "Número no válido"),
    carrier: tr("Carrier blocked", "Bloqueado por el operador"),
    landline: tr("Landline", "Teléfono fijo"),
    optedOut: tr("Opted out at carrier", "Baja con el operador"),
  })[r]

export const teamRoleName = (r: TeamRole) =>
  ({
    owner: tr("Owner", "Dueño"),
    admin: tr("Admin", "Administrador"),
    manager: tr("Location manager", "Encargado de lugar"),
    viewer: tr("Viewer", "Observador"),
  })[r]

/** "Dec 3, 9:14 AM" in the interface language. */
export const formatStamp = (iso: string) =>
  new Date(iso).toLocaleString(locale(), { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })

export const minutes = (m: number) =>
  m < 60 ? tr(`${m} min`, `${m} min`) : tr(`${Math.floor(m / 60)} h ${m % 60} min`, `${Math.floor(m / 60)} h ${m % 60} min`)

// ---- the counts-only export ---------------------------------------------------------------

/** A delivery statement staff may export: counts per payday, never answers or names. */
export function deliveryCsv(a: Account) {
  const head = ["payday", "pay_group", "texts_sent", "delivered", "delivered_within_2h", "invalid_number", "carrier_blocked", "landline", "opted_out_at_carrier", "replies", "opt_outs", "concerns_raised", "concerns_open"]
  const rows = a.runs.map((r) => {
    const raised = a.concerns.filter((c) => c.payday === r.payday)
    return [
      r.payday,
      a.payGroups[r.group]?.name[0] ?? "",
      r.sent,
      r.delivered,
      r.within2h,
      r.failed.invalid,
      r.failed.carrier,
      r.failed.landline,
      r.failed.optedOut,
      r.replies,
      r.optOuts,
      raised.length,
      raised.filter((c) => !c.closed).length,
    ]
  })
  const esc = (v: string | number) => (typeof v === "string" && /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : String(v))
  return "﻿" + [head, ...rows].map((r) => r.map(esc).join(",")).join("\r\n")
}

export const slug = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
