// Payroll connection through a unified payroll API (Finch), as the other way
// in besides a spreadsheet (PRD R12). Read only: FairShift reads the directory,
// each person's mobile number and preferred language when payroll has them,
// and the pay groups with their pay dates. It never writes back, and never
// reads pay amounts, SSNs or bank details.
//
// There is no network here. `directory()` is a made-up Finch response for the
// sample farm, and a scripted change (one hire, one leaver, one new number)
// lands on the first "Sync now" after connecting, so every sync behaviour can
// be seen. Only hourly W-2 employees who are active and have a mobile number
// are imported; the rest are listed with the reason, for information.
import { appendConsent, nowStamp, removeWorker } from "./consent"
import { addDaysISO, formatPhone, isPhone, nextFridayISO, phoneDigits, toISO, todayISO } from "./data"
import { tr } from "./i18n"
import { newId, type Location, type Schedule, type State, type Worker } from "./store"

// ---- providers ---------------------------------------------------------------------

export type Provider = { id: string; name: string }

/** The payroll systems the connector lists, in the order it shows them. */
export const PROVIDERS: Provider[] = [
  { id: "gusto", name: "Gusto" },
  { id: "adp_wfn", name: "ADP Workforce Now" },
  { id: "paychex_flex", name: "Paychex Flex" },
  { id: "quickbooks", name: "QuickBooks Payroll" },
  { id: "rippling", name: "Rippling" },
  { id: "paycom", name: "Paycom" },
  { id: "paylocity", name: "Paylocity" },
  { id: "square", name: "Square Payroll" },
  { id: "toast", name: "Toast Payroll" },
]

// ---- what payroll has (a made-up Finch response) ----------------------------------------

export type PayFrequency = "weekly" | "biweekly" | "semimonthly" | "monthly"

export type PayGroup = {
  id: string
  name: string
  frequency: PayFrequency
  /** the next pay date, yyyy-mm-dd */
  next: string
}

export type Employee = {
  id: string
  name: string
  /** from the individual endpoint; missing for some people */
  mobile?: string
  email?: string
  /** preferred language, when payroll has it */
  language?: "English" | "Spanish"
  /** the work location as payroll names it */
  location: string
  managerId?: string
  /** W-2 employee or 1099 contractor */
  type: "w2" | "1099"
  pay: "hourly" | "salary"
  status: "active" | "terminated"
  groups: string[]
}

const frequencyLabel: Record<PayFrequency, [string, string]> = {
  weekly: ["weekly", "semanal"],
  biweekly: ["every two weeks", "cada dos semanas"],
  semimonthly: ["twice a month", "dos veces al mes"],
  monthly: ["monthly", "mensual"],
}
export const frequencyName = (f: PayFrequency) => tr(...frequencyLabel[f])

/** The pay groups payroll has. The field crew and the shed are paid on the same Fridays. */
export function payGroups(): PayGroup[] {
  const friday = nextFridayISO()
  const d = new Date()
  const mid = toISO(new Date(d.getFullYear(), d.getMonth() + (d.getDate() >= 13 ? 1 : 0), 15))
  return [
    { id: "pg-field", name: tr("Hourly field crew", "Cuadrilla de campo por hora"), frequency: "biweekly", next: friday },
    { id: "pg-shed", name: tr("Packing shed", "Empacadora"), frequency: "weekly", next: friday },
    { id: "pg-salary", name: tr("Salaried staff", "Personal asalariado"), frequency: "semimonthly", next: mid },
  ]
}

const FIELD = "North Ranch"
const SHED = "Hwy 99 shed"
const OFFICE = "Main office"

// The sample crew (data.ts), as payroll knows them, plus the people FairShift
// leaves out. Héctor's number is whole here; Tomás has none on file; Kyle
// left a while back (he is the sample's removed person, consent.ts).
const BASE: Employee[] = [
  { id: "e-elena", name: "Elena Marsh", mobile: "(530) 555-0100", language: "English", location: OFFICE, type: "w2", pay: "salary", status: "active", groups: ["pg-salary"] },
  { id: "e-nora", name: "Nora Fitzgerald", mobile: "(530) 555-0140", language: "English", location: OFFICE, managerId: "e-elena", type: "w2", pay: "salary", status: "active", groups: ["pg-salary"] },
  { id: "e-rafael", name: "Rafael Soto", mobile: "(530) 555-0141", language: "Spanish", location: FIELD, managerId: "e-elena", type: "w2", pay: "salary", status: "active", groups: ["pg-field"] },
  { id: "e-gil", name: "Gil Navarro", mobile: "(530) 555-0142", language: "Spanish", location: FIELD, type: "1099", pay: "hourly", status: "active", groups: ["pg-field"] },
  { id: "e-mateo", name: "Mateo Ibarra", mobile: "(530) 555-0112", email: "mateo@linderoverde.example", language: "Spanish", location: FIELD, managerId: "e-elena", type: "w2", pay: "hourly", status: "active", groups: ["pg-field"] },
  { id: "e-rosa", name: "Rosa Delgado", mobile: "(530) 555-0111", language: "Spanish", location: FIELD, managerId: "e-mateo", type: "w2", pay: "hourly", status: "active", groups: ["pg-field"] },
  { id: "e-luz", name: "Luz Carrillo", mobile: "(530) 555-0113", language: "Spanish", location: FIELD, managerId: "e-mateo", type: "w2", pay: "hourly", status: "active", groups: ["pg-field"] },
  { id: "e-tomas", name: "Tomás Villanueva", language: "Spanish", location: FIELD, managerId: "e-mateo", type: "w2", pay: "hourly", status: "active", groups: ["pg-field"] },
  { id: "e-ana", name: "Ana Beltrán", mobile: "(530) 555-0115", language: "Spanish", location: FIELD, managerId: "e-mateo", type: "w2", pay: "hourly", status: "active", groups: ["pg-field"] },
  { id: "e-jesus", name: "Jesús Montoya", mobile: "(530) 555-0116", language: "Spanish", location: FIELD, managerId: "e-mateo", type: "w2", pay: "hourly", status: "active", groups: ["pg-field"] },
  { id: "e-dale", name: "Dale Whitcomb", mobile: "(530) 555-0117", email: "dale.w@example.com", location: FIELD, managerId: "e-mateo", type: "w2", pay: "hourly", status: "active", groups: ["pg-field"] },
  { id: "e-june", name: "June Okafor", mobile: "(530) 555-0119", email: "june@linderoverde.example", language: "English", location: SHED, managerId: "e-elena", type: "w2", pay: "hourly", status: "active", groups: ["pg-shed"] },
  { id: "e-carmen", name: "Carmen Zúñiga", mobile: "(530) 555-0118", language: "Spanish", location: SHED, managerId: "e-june", type: "w2", pay: "hourly", status: "active", groups: ["pg-shed"] },
  { id: "e-priya", name: "Priya Raman", mobile: "(530) 555-0120", email: "priya.raman@example.com", language: "English", location: SHED, managerId: "e-june", type: "w2", pay: "hourly", status: "active", groups: ["pg-shed"] },
  { id: "e-hector", name: "Héctor Salas", mobile: "(530) 555-0121", language: "Spanish", location: SHED, managerId: "e-june", type: "w2", pay: "hourly", status: "active", groups: ["pg-shed"] },
  { id: "e-wes", name: "Wes Hartley", mobile: "(530) 555-0122", location: SHED, managerId: "e-june", type: "w2", pay: "hourly", status: "active", groups: ["pg-shed"] },
  { id: "e-marisol", name: "Marisol Peña", mobile: "(530) 555-0123", language: "Spanish", location: SHED, managerId: "e-june", type: "w2", pay: "hourly", status: "active", groups: ["pg-shed"] },
  { id: "e-kyle", name: "Kyle Brandt", mobile: "(530) 555-0124", language: "English", location: SHED, managerId: "e-june", type: "w2", pay: "hourly", status: "terminated", groups: ["pg-shed"] },
]

/** What changes in payroll between connecting and the first sync after it. */
function changed(list: Employee[]): Employee[] {
  return [
    ...list.map((e) =>
      e.id === "e-ana"
        ? { ...e, status: "terminated" as const }
        : e.id === "e-luz"
          ? { ...e, mobile: "(530) 555-0131" }
          : e
    ),
    { id: "e-isabel", name: "Isabel Cruz", mobile: "(530) 555-0125", language: "Spanish", location: SHED, managerId: "e-june", type: "w2", pay: "hourly", status: "active", groups: ["pg-shed"] },
  ]
}

/** Payroll's directory after `version` scripted changes (0 at connect, 1 after the first sync). */
export function directory(version = 0): Employee[] {
  return version > 0 ? changed(BASE) : BASE
}

export const managerName = (list: Employee[], e: Employee) =>
  list.find((m) => m.id === e.managerId)?.name ?? ""

// ---- who comes in, who doesn't ------------------------------------------------------------

export type SkipReason = "no-mobile" | "salaried" | "contractor" | "terminated"

export function skipReason(e: Employee): SkipReason | null {
  if (e.status === "terminated") return "terminated"
  if (e.type === "1099") return "contractor"
  if (e.pay === "salary") return "salaried"
  if (!e.mobile) return "no-mobile"
  return null
}

export const skipLabel = (r: SkipReason) =>
  ({
    "no-mobile": tr("No mobile number", "Sin número de celular"),
    salaried: tr("Salaried", "Asalariado"),
    contractor: tr("1099 contractor", "Contratista 1099"),
    terminated: tr("No longer employed", "Ya no trabaja aquí"),
  })[r]

/** The people in the chosen pay groups. */
export const inGroups = (list: Employee[], groups: string[]) =>
  list.filter((e) => e.groups.some((g) => groups.includes(g)))

// ---- locations --------------------------------------------------------------------------

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "")

/** The FairShift location a payroll work location matches by name, or "". */
export function autoMatch(payrollName: string, locations: Location[]) {
  const p = squash(payrollName)
  return (
    locations.find((l) => squash(l.name) === p)?.name ??
    locations.find((l) => squash(l.name) && (p.includes(squash(l.name)) || squash(l.name).includes(p)))?.name ??
    ""
  )
}

// ---- pay dates -----------------------------------------------------------------------------

/** A pay group's pay dates for about the next three months. */
export function payDates(g: PayGroup): string[] {
  const out: string[] = []
  let d = g.next
  const end = addDaysISO(todayISO(), 91)
  while (d <= end) {
    out.push(d)
    if (g.frequency === "weekly") d = addDaysISO(d, 7)
    else if (g.frequency === "biweekly") d = addDaysISO(d, 14)
    else {
      const [y, m, day] = d.split("-").map(Number)
      d =
        g.frequency === "monthly"
          ? toISO(new Date(y, m, day))
          : day < 15
            ? toISO(new Date(y, m - 1, 15))
            : toISO(new Date(y, m, 1))
    }
  }
  return out
}

/**
 * The payday schedule the chosen pay groups give. One frequency, or groups
 * whose dates all fall on one group's dates, take that group's schedule;
 * anything else becomes a custom schedule of every pay date.
 */
export function scheduleFrom(groups: PayGroup[]): {
  schedule: Schedule
  nextPayday: string
  customDates: string[]
} {
  const all = [...new Set(groups.flatMap(payDates))].sort()
  const covering = groups.find((g) => {
    const own = payDates(g)
    return all.every((d) => own.includes(d))
  })
  if (covering) return { schedule: covering.frequency, nextPayday: covering.next, customDates: [] }
  return { schedule: "custom", nextPayday: all[0] ?? "", customDates: all }
}

// ---- the connection -------------------------------------------------------------------------

export type SyncChanges = {
  added: string[]
  left: string[]
  numbers: string[]
}

export type PayrollConnection = {
  provider: string
  providerName: string
  on: string
  at: string
  by: string
  /** the pay groups FairShift covers */
  groups: string[]
  /** payroll work location → FairShift location name */
  places: Record<string, string>
  /** payroll employee id → roster worker id, for everyone who came from payroll */
  links: Record<string, string>
  /** the mobile number payroll last had for each linked person, to spot a change */
  seen: Record<string, string>
  /** false until the crew is imported (pay dates can come first, on step 1) */
  imported: boolean
  lastSync: { on: string; at: string }
  /** how many scripted payroll changes have landed (see directory) */
  version: number
  lastChanges?: SyncChanges & { on: string; at: string }
  /** the owner had a custom schedule, and payroll's pay dates replaced it */
  replacedCustom?: boolean
}

export type PayrollEvent = {
  id: string
  kind: "connected" | "synced" | "disconnected" | "pay-dates"
  on: string
  at: string
  by: string
  provider: string
  /** connected: how many came in and how many were left out; synced: the changes */
  imported?: number
  skipped?: number
  changes?: SyncChanges
}

type SetState = (update: (prev: State) => State) => void

export const SYNC_BY = () => tr("Payroll sync", "Sincronización de nómina")

const logEvent = (s: State, e: Omit<PayrollEvent, "id" | "on" | "at">): State => ({
  ...s,
  payrollLog: [...(s.payrollLog ?? []), { id: newId(), ...nowStamp(), ...e }],
})

/** Pay dates from the chosen groups onto the profile, noting a custom schedule it replaced. */
function withPayDates(s: State, groups: string[]): State {
  const chosen = payGroups().filter((g) => groups.includes(g.id))
  if (!chosen.length) return s
  const next = scheduleFrom(chosen)
  const wasCustom = s.profile.schedule === "custom"
  return {
    ...s,
    profile: { ...s.profile, ...next },
    payroll: s.payroll && {
      ...s.payroll,
      replacedCustom: s.payroll.replacedCustom || wasCustom,
    },
  }
}

/** Connected on setup step 1 for pay dates only: the crew comes in on step 2. */
export function connectForPayDates(set: SetState, provider: Provider, groups: string[], by: string) {
  const stamp = nowStamp()
  set((s) =>
    withPayDates(
      logEvent(
        {
          ...s,
          payroll: {
            provider: provider.id,
            providerName: provider.name,
            ...stamp,
            by,
            groups,
            places: {},
            links: {},
            seen: {},
            imported: false,
            lastSync: stamp,
            version: 0,
          },
        },
        { kind: "pay-dates", by, provider: provider.name }
      ),
      groups
    )
  )
}

/** Fill the schedule again from the connected pay groups. */
export function refreshPayDates(set: SetState, groups: string[]) {
  set((s) => (s.payroll ? withPayDates({ ...s, payroll: { ...s.payroll, groups } }, groups) : s))
}

export type ImportRow = {
  employee: Employee
  /** the roster person they match (same mobile number, or same name), if any */
  match?: Worker
  mobile: string
  location: string
  manager: string
  language: string
}

/** Who will come in, and who won't (with the reason), for the chosen groups and places. */
export function importPreview(
  state: State,
  groups: string[],
  places: Record<string, string>,
  typed: Record<string, string>
) {
  const list = directory(state.payroll?.version ?? 0)
  const people = inGroups(list, groups)
  const rows: ImportRow[] = []
  const skipped: { employee: Employee; reason: SkipReason }[] = []
  for (const e of people) {
    // a number typed in by hand counts once it has all 10 digits
    const mobile = e.mobile ?? (isPhone(typed[e.id] ?? "") ? typed[e.id] : "")
    const reason = skipReason({ ...e, mobile: mobile || undefined })
    if (reason) {
      skipped.push({ employee: e, reason })
      continue
    }
    const match = state.workers.find(
      (w) =>
        (phoneDigits(w.mobile) && phoneDigits(w.mobile) === phoneDigits(mobile)) ||
        w.name.trim().toLowerCase() === e.name.toLowerCase()
    )
    rows.push({
      employee: e,
      match,
      mobile: formatPhone(mobile),
      location: places[e.location] ?? "",
      manager: managerName(list, e),
      language: e.language ?? match?.language ?? "English",
    })
  }
  return { rows, skipped }
}

/**
 * Bring the crew in: new people join the roster (with an invite once check-ins
 * are on), people already there are linked and take payroll's details, and a
 * new number gets the fresh invite the consent rules ask for.
 */
export function importFromPayroll(
  set: SetState,
  state: State,
  opts: {
    provider: Provider
    groups: string[]
    places: Record<string, string>
    newLocations: string[]
    typed: Record<string, string>
    by: string
  }
) {
  const { rows, skipped } = importPreview(state, opts.groups, opts.places, opts.typed)
  const stamp = nowStamp()
  const links: Record<string, string> = {}
  const seen: Record<string, string> = {}
  const added: Worker[] = []
  const renumbered: Worker[] = []
  const updated = new Map<string, Worker>()
  for (const r of rows) {
    const worker: Worker = {
      id: r.match?.id ?? newId(),
      name: r.employee.name,
      mobile: r.mobile,
      language: r.language,
      location: r.location,
      manager: r.manager,
      ...((r.employee.email ?? r.match?.email) ? { email: r.employee.email ?? r.match?.email } : {}),
    }
    links[r.employee.id] = worker.id
    seen[r.employee.id] = r.mobile
    if (r.match) {
      updated.set(worker.id, worker)
      if (phoneDigits(r.match.mobile) !== phoneDigits(r.mobile)) renumbered.push(worker)
    } else added.push(worker)
  }
  set((s) => {
    const next: State = {
      ...s,
      profile: {
        ...s.profile,
        locations: [
          // a step-1 location left empty gives way to the first new one
          ...s.profile.locations.filter((l) => l.name.trim() || !opts.newLocations.length),
          ...opts.newLocations.map((name) => ({ id: newId(), name })),
        ],
      },
      workers: [...s.workers.map((w) => updated.get(w.id) ?? w), ...added],
      payroll: {
        provider: opts.provider.id,
        providerName: opts.provider.name,
        ...(s.payroll && !s.payroll.imported ? { on: s.payroll.on, at: s.payroll.at } : stamp),
        by: opts.by,
        groups: opts.groups,
        places: opts.places,
        links,
        seen,
        imported: true,
        lastSync: stamp,
        version: s.payroll?.version ?? 0,
        replacedCustom: s.payroll?.replacedCustom,
      },
    }
    return withPayDates(
      logEvent(next, { kind: "connected", by: opts.by, provider: opts.provider.name, imported: rows.length, skipped: skipped.length }),
      opts.groups
    )
  })
  if (state.live) {
    for (const w of added)
      appendConsent(set, w.id, { kind: "invited", how: "owner", by: SYNC_BY(), channels: w.email ? ["text", "email"] : ["text"], fresh: true })
    for (const w of renumbered) {
      appendConsent(set, w.id, { kind: "number-changed", how: "owner", by: SYNC_BY() })
      appendConsent(set, w.id, { kind: "invited", how: "owner", by: SYNC_BY(), channels: w.email ? ["text", "email"] : ["text"] })
    }
  }
  return { added: added.length, linked: updated.size, skipped: skipped.length }
}

/**
 * Read payroll again. New hires in the chosen groups join (and get an invite),
 * leavers move to Removed, and a changed number gets a fresh invite. People the
 * owner removed by hand stay removed. Pay dates follow the pay groups.
 */
export function syncPayroll(set: SetState, state: State): SyncChanges {
  const p = state.payroll
  const none = { added: [], left: [], numbers: [] }
  if (!p) return none
  const version = Math.min(p.version + 1, 1)
  const list = directory(version)
  const stamp = nowStamp()
  const links = { ...p.links }
  const seen = { ...p.seen }
  const changes: SyncChanges = { added: [], left: [], numbers: [] }
  const added: Worker[] = []
  const leavers: Worker[] = []
  const renumbered: Worker[] = []
  for (const e of inGroups(list, p.groups)) {
    const id = links[e.id]
    const worker = id ? state.workers.find((w) => w.id === id) : undefined
    if (!id) {
      if (skipReason(e)) continue
      const w: Worker = {
        id: newId(),
        name: e.name,
        mobile: formatPhone(e.mobile ?? ""),
        language: e.language ?? "English",
        location: p.places[e.location] ?? autoMatch(e.location, state.profile.locations),
        manager: managerName(list, e),
        ...(e.email ? { email: e.email } : {}),
      }
      links[e.id] = w.id
      seen[e.id] = w.mobile
      added.push(w)
      changes.added.push(w.name)
    } else if (worker && e.status === "terminated") {
      leavers.push(worker)
      changes.left.push(worker.name)
    } else if (worker && e.mobile && phoneDigits(e.mobile) !== phoneDigits(seen[e.id] ?? "")) {
      seen[e.id] = formatPhone(e.mobile)
      renumbered.push({ ...worker, mobile: formatPhone(e.mobile) })
      changes.numbers.push(worker.name)
    }
  }
  const any = changes.added.length + changes.left.length + changes.numbers.length > 0
  set((s) => {
    const renum = new Map(renumbered.map((w) => [w.id, w]))
    const next: State = {
      ...s,
      workers: [...s.workers.map((w) => renum.get(w.id) ?? w), ...added],
      payroll: s.payroll && {
        ...s.payroll,
        links,
        seen,
        version,
        lastSync: stamp,
        lastChanges: any ? { ...changes, ...stamp } : s.payroll.lastChanges,
      },
    }
    return withPayDates(any ? logEvent(next, { kind: "synced", by: SYNC_BY(), provider: p.providerName, changes }) : next, p.groups)
  })
  const by = SYNC_BY()
  for (const w of leavers) {
    if (state.live) removeWorker(set, w, by)
    else set((s) => ({ ...s, workers: s.workers.filter((x) => x.id !== w.id) }))
  }
  if (state.live) {
    for (const w of added)
      appendConsent(set, w.id, { kind: "invited", how: "owner", by, channels: w.email ? ["text", "email"] : ["text"], fresh: true })
    for (const w of renumbered) {
      appendConsent(set, w.id, { kind: "number-changed", how: "owner", by })
      appendConsent(set, w.id, { kind: "invited", how: "owner", by, channels: w.email ? ["text", "email"] : ["text"] })
    }
  }
  return changes
}

/** Stop syncing. The roster stays as it is and is kept by hand from now on. */
export function disconnectPayroll(set: SetState, by: string) {
  set((s) => {
    if (!s.payroll) return s
    const provider = s.payroll.providerName
    const { payroll, ...rest } = s
    void payroll
    return logEvent({ ...rest }, { kind: "disconnected", by, provider })
  })
}

// ---- the record ---------------------------------------------------------------------------------

export function payrollWords(e: PayrollEvent): { title: string; detail: string } {
  const c = e.changes
  switch (e.kind) {
    case "pay-dates":
      return {
        title: tr(`Payroll connected: ${e.provider}`, `Nómina conectada: ${e.provider}`),
        detail: tr(
          `Connected through Finch, read only. Pay dates now come from ${e.provider}.`,
          `Conectada por Finch, solo lectura. Los días de pago ahora vienen de ${e.provider}.`
        ),
      }
    case "connected":
      return {
        title: tr(`Roster connected to ${e.provider}`, `Lista conectada a ${e.provider}`),
        detail: tr(
          `Connected through Finch, read only. ${e.imported ?? 0} hourly employees on the roster from payroll; ${e.skipped ?? 0} left out (salaried, contractors, no longer employed or no mobile number).`,
          `Conectada por Finch, solo lectura. ${e.imported ?? 0} empleados por hora en la lista desde la nómina; ${e.skipped ?? 0} no incluidos (asalariados, contratistas, ya no trabajan aquí o sin celular).`
        ),
      }
    case "synced":
      return {
        title: tr(`Payroll sync: ${changeLine(c)}`, `Sincronización de nómina: ${changeLine(c)}`),
        detail: [
          c?.added.length && tr(`Added: ${c.added.join(", ")}.`, `Agregados: ${c.added.join(", ")}.`),
          c?.left.length && tr(`Left payroll, moved to Removed: ${c.left.join(", ")}.`, `Salieron de la nómina, pasaron a Quitados: ${c.left.join(", ")}.`),
          c?.numbers.length && tr(`New number, fresh invite sent: ${c.numbers.join(", ")}.`, `Número nuevo, invitación nueva enviada: ${c.numbers.join(", ")}.`),
        ]
          .filter(Boolean)
          .join(" "),
      }
    case "disconnected":
      return {
        title: tr(`Payroll disconnected: ${e.provider}`, `Nómina desconectada: ${e.provider}`),
        detail: tr(
          "The roster stays as it is and is kept up to date by hand from now on.",
          "La lista se queda como está y desde ahora se actualiza a mano."
        ),
      }
  }
}

/** "1 added, 1 left, 1 new number" */
export function changeLine(c?: SyncChanges) {
  if (!c) return tr("no changes", "sin cambios")
  const parts = [
    c.added.length && tr(`${c.added.length} added`, `${c.added.length} ${c.added.length === 1 ? "agregado" : "agregados"}`),
    c.left.length && tr(`${c.left.length} left`, `${c.left.length} ${c.left.length === 1 ? "salió" : "salieron"}`),
    c.numbers.length &&
      tr(
        `${c.numbers.length} new ${c.numbers.length === 1 ? "number" : "numbers"}`,
        `${c.numbers.length} ${c.numbers.length === 1 ? "número nuevo" : "números nuevos"}`
      ),
  ].filter(Boolean)
  return parts.length ? parts.join(", ") : tr("no changes", "sin cambios")
}

/** Payroll entries for the record (ledger.ts). */
export function payrollEntries(state: State) {
  return (state.payrollLog ?? []).map((e) => ({ ...payrollWords(e), date: e.on, time: e.at, by: e.by }))
}
