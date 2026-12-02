"use client"

// Which part of the organisation the owner is looking at: one business at a
// time, and within it all locations or just one. Kept apart from the prototype
// state so a location choice survives edits, and so each business keeps its own
// whole state (profile, roster, notes) when the owner switches between them.
import { useSyncExternalStore } from "react"

import {
  guessMapping,
  parseCsv,
  rowsToWorkers,
  sampleCsv,
  sampleFileName,
  sampleProfile,
  workerIssue,
} from "./data"
import { newId, setState, type State } from "./store"

type Business = { id: string; name: string }
type Org = {
  /** the business on screen; its state is the live prototype state */
  active: string
  businesses: Business[]
  /** every other business's saved state, by id */
  saved: Record<string, State>
  /** "" = all locations */
  location: string
}

const KEY = "fairshift-org-v1"
const empty: Org = { active: "main", businesses: [], saved: {}, location: "" }

let org: Org = empty
let loaded = false
const listeners = new Set<() => void>()

function load() {
  if (loaded || typeof window === "undefined") return
  loaded = true
  try {
    const raw = window.localStorage.getItem(KEY)
    if (raw) org = { ...empty, ...(JSON.parse(raw) as Partial<Org>) }
  } catch {
    // unreadable: start with one business
  }
}

function save(next: Org) {
  org = next
  try {
    window.localStorage.setItem(KEY, JSON.stringify(org))
  } catch {
    // keep going in memory
  }
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function useOrg() {
  return useSyncExternalStore(
    subscribe,
    () => {
      load()
      return org
    },
    () => empty
  )
}

/** The location the dashboard is narrowed to, or "" for all locations. */
export function useLocationFilter() {
  return useOrg().location
}

export function setLocationFilter(location: string) {
  load()
  save({ ...org, location })
}

/**
 * The businesses to list in the sidebar. With only one, there is no sidebar;
 * the current business always appears, named from its live profile.
 */
export function businessList(o: Org, currentName: string): Business[] {
  if (!o.businesses.length) return [{ id: o.active, name: currentName }]
  return o.businesses.map((b) =>
    b.id === o.active ? { ...b, name: currentName || b.name } : b
  )
}

/** Save the business on screen (its live state), then bring another one up. */
export function switchBusiness(id: string, current: State) {
  load()
  if (id === org.active) return
  const target = org.saved[id]
  if (!target) return
  const saved = { ...org.saved, [org.active]: current }
  delete saved[id]
  const businesses = org.businesses.length
    ? org.businesses.map((b) =>
        b.id === org.active ? { ...b, name: current.profile.name } : b
      )
    : [{ id: org.active, name: current.profile.name }]
  save({ ...org, active: id, businesses, saved, location: "" })
  setState(() => target)
}

/**
 * Prototype only: a second sample business (an orchard with its own two
 * locations and crew), so the multi-business sidebar can be tried.
 */
export function addSampleBusiness(current: State) {
  load()
  const base = sampleProfile()
  const names: Record<string, string> = {
    "North ranch": "East orchard",
    "Packing shed": "Packing house",
  }
  const profile = {
    ...base,
    name: "Valle Alto Orchards",
    locations: base.locations.map((l) => ({ ...l, name: names[l.name] ?? l.name })),
  }
  const sheet = { fileName: sampleFileName, ...parseCsv(sampleCsv) }
  const all = rowsToWorkers(sheet, guessMapping(sheet.headers), base.locations, newId)
  const workers = all
    .filter((w) => !workerIssue(w, all, base.locations))
    .map((w) => ({ ...w, location: names[w.location] ?? w.location }))
  const state: State = {
    profile,
    profileSaved: true,
    workers,
    live: true,
    sampleAddressed: false,
    addressed: {},
  }
  const id = newId()
  const businesses = [
    ...(org.businesses.length
      ? org.businesses
      : [{ id: org.active, name: current.profile.name }]),
    { id, name: profile.name },
  ]
  save({ ...org, businesses, saved: { ...org.saved, [id]: state } })
  switchBusiness(id, current)
}

/** Start over clears every business, not just the one on screen. */
export function resetOrg() {
  load()
  save(empty)
}
