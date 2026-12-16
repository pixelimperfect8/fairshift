"use client"

// Prototype state. There is no backend: everything lives in this browser's
// localStorage, so a walkthrough survives a reload and "Start over" clears it.
import { useSyncExternalStore } from "react"
import type { ConsentEvent, RemovedWorker } from "./consent"

import type { BillingState } from "./billing"
import type { PayrollConnection, PayrollEvent } from "./payroll"
import type { Team } from "./team"

export type Schedule = "weekly" | "biweekly" | "semimonthly" | "monthly" | "custom"

export type Location = { id: string; name: string }

export type Profile = {
  name: string
  industry: string
  locations: Location[]
  schedule: Schedule | ""
  nextPayday: string // yyyy-mm-dd; for "custom", the earliest custom date from today on
  /** Paydays picked one by one for a "custom" schedule, yyyy-mm-dd, sorted. */
  customDates?: string[]
  contactName: string
  contactMobile: string
  contactEmail: string
}

export type Worker = {
  id: string
  name: string
  mobile: string
  language: string
  location: string
  manager: string
  /** optional: the invite goes by email too when there is one */
  email?: string
}

export type State = {
  profile: Profile
  profileSaved: boolean
  workers: Worker[]
  live: boolean
  /** the sample concern on the set-up dashboard has been marked addressed */
  sampleAddressed: boolean
  /**
   * Concerns marked addressed in dashboard versions B and C, each with its own
   * note, the date (yyyy-mm-dd) and the time of day it was saved.
   */
  addressed?: Record<string, AddressedNote>
  /** every worker's consent events, one append-only list (see consent.ts) */
  consentLog?: ConsentEvent[]
  /** people taken off the roster: no more texts, their past check-ins stay on record */
  removed?: RemovedWorker[]
  /** Statements and the record downloaded, oldest first; append-only (see _lib/statement.ts). */
  exports?: ExportEntry[]
  /**
   * The people who can open the dashboard (_lib/team.ts). Older saved states
   * have none: teamOf() makes the profile's contact the first owner.
   */
  team?: Team
  /** the read-only payroll connection, through Finch (_lib/payroll.ts) */
  payroll?: PayrollConnection
  /** connects, syncs with changes and disconnects, append only */
  payrollLog?: PayrollEvent[]
  /** organization subscription, Stripe payment methods and invoice history (_lib/billing.ts) */
  billing?: BillingState
}

/** `by` is the team member who wrote it; older notes have none (the main owner). */
export type AddressedNote = { note: string; on: string; at: string; by?: string }

export type ExportEntry = {
  /** the statement's key: a payday (yyyy-mm-dd), "from..to" for a full record, or "record" */
  statement: string
  /** its statement number, as printed on it */
  number: string
  title: string
  format: "pdf" | "csv"
  /** the location it covered, or "" for all */
  location: string
  on: string
  at: string
  by: string
}

const KEY = "fairshift-onboarding-prototype-v1"

export const newId = () => Math.random().toString(36).slice(2, 10)

const initial: State = {
  profile: {
    name: "",
    industry: "",
    locations: [{ id: "loc-1", name: "" }],
    schedule: "",
    nextPayday: "",
    customDates: [],
    contactName: "",
    contactMobile: "",
    contactEmail: "",
  },
  profileSaved: false,
  workers: [],
  live: false,
  sampleAddressed: false,
}

let state: State = initial
let loaded = false
const listeners = new Set<() => void>()

function load() {
  if (loaded || typeof window === "undefined") return
  loaded = true
  try {
    const raw = window.localStorage.getItem(KEY)
    if (raw) state = { ...initial, ...(JSON.parse(raw) as Partial<State>) }
  } catch {
    // unreadable storage: start empty
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot() {
  load()
  return state
}

const getServerSnapshot = () => initial

export function setState(update: (prev: State) => State) {
  load()
  state = update(state)
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // storage full or blocked: keep going in memory
  }
  listeners.forEach((l) => l())
}

export function resetState() {
  setState(() => initial)
}

export function usePrototype() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

const noop = () => () => {}
/** False on the server and during hydration, true after: gate anything read from storage on it. */
export function useHydrated() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false
  )
}
