// Worker consent: who was invited, who said yes (and how, in which language, to
// which wording), who said no thanks, who texted STOP, HELP or START, whose
// number failed, and who was taken off the roster. Each person's history is
// append only: an event is never changed or removed, a later one supersedes it.
//
// Stored events live in State.consentLog, one flat append-only list. The sample business also
// has a made-up past, worked out from the paydays in history.ts and keyed by
// name, so the roster shows a realistic mix without any stored data. The
// record (ledger.ts) asks this module which check-ins each person really got
// (applyConsent) and adds every consent event as a dated entry (consentEntries).
import { addDaysISO, firstName, todayISO } from "./data"
import { tr } from "./i18n"
import { buildHistory, type PaydayResult } from "./history"
import type { Checkin } from "./ledger"
import type { State, Worker } from "./store"

/** The version of the consent wording a person agreed to. Bump on any change. */
export const CONSENT_WORDING = "C-2026.1"

/** How many times an invite can go out in all (the first one plus resends). */
export const INVITE_LIMIT = 3
/** Days to wait between invites. */
export const INVITE_GAP_DAYS = 7

export type ConsentType =
  | "invited" // invite text (and email) sent, by the owner turning check-ins on or adding someone
  | "reminded" // the owner sent the invite again
  | "opted-in" // said yes: on the consent page, or YES/START to the invite text
  | "declined" // "No thanks" on the consent page
  | "opted-out" // texted STOP (or stopped on the page)
  | "restarted" // texted START after stopping or declining
  | "help" // texted HELP; the help reply went out
  | "failed" // the carrier could not deliver a text
  | "number-changed" // the owner changed the mobile number
  | "removed" // taken off the roster
  | "restored" // put back on the roster

export type ConsentEvent = {
  id: string
  /** whose history it belongs to */
  workerId: string
  kind: ConsentType
  on: string // yyyy-mm-dd
  at: string // "4:12 PM"
  /** how: the consent page, a text reply (YES, STOP, START, HELP), or the owner on the dashboard */
  how?: "link" | "text" | "owner"
  /** who did it, when the owner (or an admin) did */
  by?: string
  /** the language they chose to be texted in, stored in English (see data.ts) */
  lang?: string
  /** the consent wording version they saw */
  wording?: string
  /** for an invite: how it went out */
  channels?: ("text" | "email")[]
  /** a worker added after check-ins went on: their history starts here, with no sample past */
  fresh?: boolean
}

export type RemovedWorker = Worker & { removedOn: string; removedAt: string; removedBy: string }

// ---- time -------------------------------------------------------------------------

export const minutesOf = (t: string) => {
  const [, h, m, ap] = t.match(/(\d+):(\d+) (AM|PM)/) ?? ["", "0", "0", "AM"]
  return ((+h % 12) + (ap === "PM" ? 12 : 0)) * 60 + +m
}

/** Now, as the record writes it. */
export function nowStamp(): { on: string; at: string } {
  const d = new Date()
  const h = d.getHours()
  return {
    on: todayISO(),
    at: `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`,
  }
}

const byTime = (a: ConsentEvent, b: ConsentEvent) =>
  a.on.localeCompare(b.on) || minutesOf(a.at) - minutesOf(b.at)

const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** A short, unguessable-looking token for a link, e.g. 7Hq2. */
export function linkToken(seed: string) {
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"
  let h = hash(seed)
  let out = ""
  for (let i = 0; i < 4; i++) {
    out += chars[h % chars.length]
    h = (Math.floor(h / chars.length) ^ hash(seed + i)) >>> 0
  }
  return out
}
/** The consent link in a person's invite. */
export const optInLink = (w: Pick<Worker, "id">) => `fsft.co/o/${linkToken(`optin-${w.id}`)}`
/** The check-in link in one payday text: one person, one payday. */
export const checkinLink = (w: Pick<Worker, "id">, payday: string) =>
  `fsft.co/k/${linkToken(`k-${w.id}-${payday}`)}`
export const PRIVACY_LINK = "fsft.co/privacy"
export const HELP_EMAIL = "help@fairshift.co"
export const PRIVACY_EMAIL = "privacy@fairshift.co"

// ---- the sample past ----------------------------------------------------------------

/** The paydays on record, newest first. */
export function paydayDates(state: State) {
  return buildHistory(state).paydays.map((p) => p.iso)
}

/**
 * Who in the sample (Lindero Verde Farms and Valle Alto Orchards share a crew
 * list) has which story. Everyone else said yes when check-ins went on.
 */
type Story = "text" | "stop" | "quiet" | "failed" | "declined" | "never" | "late" | "help" | "removed"
const STORIES: Record<string, Story> = {
  "Luz Carrillo": "text",
  "Jesús Montoya": "stop",
  "Dale Whitcomb": "quiet",
  "Wes Hartley": "failed",
  "Priya Raman": "declined",
  "June Okafor": "never",
  "Mateo Ibarra": "late",
  "Carmen Zúñiga": "help",
  "Kyle Brandt": "removed",
}
/** the sample person who no longer answers: their last three check-ins get no reply */
const QUIET = Object.keys(STORIES).filter((n) => STORIES[n] === "quiet")

/** The sample person removed from the roster, for loadSampleDashboard. */
export const sampleRemoved = {
  name: "Kyle Brandt",
  mobile: "(530) 555-0124",
  language: "English",
  location: "Packing shed",
  manager: "June Okafor",
}

function samplePast(state: State, w: Worker): ConsentEvent[] {
  const paydays = paydayDates(state)
  if (!paydays.length) return []
  const today = todayISO()
  const p = (i: number) => paydays[Math.min(i, paydays.length - 1)]
  const at = (iso: string) => (iso > today ? today : iso)
  const goLive = addDaysISO(p(5), -4)
  const owner = state.profile.contactName || tr("the owner", "el dueño")
  const n = hash(w.name)
  const ev = (kind: ConsentType, date: string, time: string, more: Partial<ConsentEvent> = {}): ConsentEvent => ({
    id: `past-${kind}-${date}-${time}`,
    workerId: w.id,
    kind,
    on: at(date),
    at: time,
    ...more,
  })
  const invite = (date: string, time = "9:00 AM") =>
    ev("invited", date, time, { how: "owner", by: owner, channels: w.email ? ["text", "email"] : ["text"] })
  const yes = (date: string, time: string, via: "link" | "text") =>
    ev("opted-in", date, time, { how: via, lang: w.language, wording: CONSENT_WORDING })
  const morning = `${9 + (n % 3)}:${String(5 + (n % 50)).padStart(2, "0")} AM`
  const evening = `${6 + (n % 3)}:${String(10 + (n % 40)).padStart(2, "0")} PM`

  switch (STORIES[w.name]) {
    case "text":
      return [invite(goLive), yes(goLive, morning, "text")]
    case "stop":
      return [invite(goLive), yes(goLive, morning, "link"), ev("opted-out", addDaysISO(p(1), 1), "7:12 PM", { how: "text" })]
    case "quiet":
      return [invite(goLive), yes(addDaysISO(goLive, 1), evening, "text")]
    case "failed":
      return [invite(goLive), yes(goLive, morning, "link"), ev("failed", p(0), "4:00 PM", { how: "text" })]
    case "declined":
      return [invite(goLive), ev("declined", addDaysISO(goLive, 1), evening, { how: "link", lang: w.language, wording: CONSENT_WORDING })]
    case "never":
      return [invite(goLive), ev("reminded", addDaysISO(goLive, 8), "9:00 AM", { how: "owner", by: owner, channels: w.email ? ["text", "email"] : ["text"] })]
    // the crew lead (also on the team, team.ts) let the invite sit, and said yes after the last payday
    case "late":
      return [
        invite(goLive),
        ev("reminded", addDaysISO(goLive, 8), "9:00 AM", { how: "owner", by: owner, channels: w.email ? ["text", "email"] : ["text"] }),
        yes(addDaysISO(p(0), 1), "8:40 AM", "link"),
      ]
    case "help":
      return [invite(goLive), yes(goLive, morning, "text"), ev("help", p(3), "4:20 PM", { how: "text" })]
    case "removed":
      return [
        invite(goLive),
        yes(goLive, morning, "link"),
        ev("removed", addDaysISO(p(2), 2), "11:30 AM", { how: "owner", by: owner }),
      ]
    default:
      return [invite(goLive), yes(n % 4 === 0 ? addDaysISO(goLive, 1) : goLive, n % 2 ? morning : evening, n % 3 === 0 ? "text" : "link")]
  }
}

// ---- one person's history -------------------------------------------------------------

/** Everything on record for one person, oldest first. */
export function consentLog(state: State, w: Worker): ConsentEvent[] {
  const stored = (state.consentLog ?? []).filter((e) => e.workerId === w.id)
  // someone added after check-ins went on has no sample past; before go-live there is none
  const past = state.live && !stored.some((e) => e.fresh) ? samplePast(state, w) : []
  return [...past, ...stored].sort(byTime)
}

export type ConsentState = "none" | "invited" | "opted-in" | "declined" | "opted-out" | "failed"

/** Where a history leaves someone, and the event that put them there. */
export function consentState(log: ConsentEvent[]): {
  state: ConsentState
  since?: ConsentEvent
  removed?: ConsentEvent
  consent?: ConsentEvent
} {
  let state = "none" as ConsentState
  let since: ConsentEvent | undefined
  let removed: ConsentEvent | undefined
  let consent: ConsentEvent | undefined
  for (const e of log) {
    const set = (s: ConsentState) => {
      state = s
      since = e
    }
    if (e.kind === "invited" || e.kind === "reminded") {
      if (state === "none" || state === "invited" || state === "failed") set("invited")
    } else if (e.kind === "number-changed") set("invited")
    else if (e.kind === "opted-in" || e.kind === "restarted") {
      set("opted-in")
      consent = e
    } else if (e.kind === "declined") set("declined")
    else if (e.kind === "opted-out") set("opted-out")
    else if (e.kind === "failed") set("failed")
    else if (e.kind === "removed") removed = e
    else if (e.kind === "restored") removed = undefined
  }
  return { state, since, removed, consent }
}

/** Whether a person got the check-in on a payday: opted in before it, on the roster, and delivered. */
export function receivesOn(log: ConsentEvent[], payday: string) {
  if (log.some((e) => e.kind === "failed" && e.on === payday)) return false
  const s = consentState(log.filter((e) => e.on < payday))
  return s.state === "opted-in" && !s.removed
}

/** The invites sent so far, and whether (and when) another may go. */
export function inviteAllowance(log: ConsentEvent[]) {
  const invites = log.filter((e) => e.kind === "invited" || e.kind === "reminded")
  const sinceNumber = log.findLastIndex((e) => e.kind === "number-changed")
  const counted = sinceNumber === -1 ? invites : invites.filter((e) => log.indexOf(e) > sinceNumber)
  const last = counted.at(-1)
  const nextOn = last ? addDaysISO(last.on, INVITE_GAP_DAYS) : todayISO()
  const left = Math.max(INVITE_LIMIT - counted.length, 0)
  return { sent: counted.length, left, last, nextOn, canSend: left > 0 && nextOn <= todayISO() }
}

// ---- writing to the history --------------------------------------------------------------

type SetState = (update: (prev: State) => State) => void

/** Append one event to a person's history. Nothing is ever edited or removed. */
export function appendConsent(
  set: SetState,
  workerId: string,
  event: Omit<ConsentEvent, "id" | "workerId" | "on" | "at"> & Partial<Pick<ConsentEvent, "on" | "at">>
) {
  const stamp = nowStamp()
  set((s) => ({
    ...s,
    consentLog: [
      ...(s.consentLog ?? []),
      { id: Math.random().toString(36).slice(2, 10), workerId, ...stamp, ...event },
    ],
  }))
}

/** Take someone off the roster: no more texts; their past stays in the record. */
export function removeWorker(set: SetState, w: Worker, by: string) {
  const stamp = nowStamp()
  set((s) => ({
    ...s,
    workers: s.workers.filter((x) => x.id !== w.id),
    removed: [...(s.removed ?? []), { ...w, removedOn: stamp.on, removedAt: stamp.at, removedBy: by }],
  }))
  appendConsent(set, w.id, { kind: "removed", how: "owner", by })
}

/** Put someone back. Their consent is as they left it: opted out stays opted out. */
export function restoreWorker(set: SetState, w: RemovedWorker, by: string) {
  set((s) => {
    const { removedOn, removedAt, removedBy, ...worker } = w
    void removedOn
    void removedAt
    void removedBy
    return {
      ...s,
      removed: (s.removed ?? []).filter((x) => x.id !== w.id),
      workers: [...s.workers, worker],
    }
  })
  appendConsent(set, w.id, { kind: "restored", how: "owner", by })
}

// ---- the sample's removed person ----------------------------------------------------------

/** When and by whom someone was removed, from their history (the sample's is made up). */
export function removalOf(state: State, w: RemovedWorker) {
  const r = consentState(consentLog(state, w)).removed
  return { on: r?.on ?? w.removedOn, at: r?.at ?? w.removedAt, by: r?.by ?? w.removedBy }
}

/** The state the record is built from: the roster plus the people removed from it. */
export const withRemoved = (state: State): State =>
  state.removed?.length ? { ...state, workers: [...state.workers, ...state.removed] } : state

// ---- the record ----------------------------------------------------------------------

/**
 * The check-ins people actually got: none before they said yes, after STOP,
 * after removal, or on a payday their number failed. The quiet sample person's
 * last three go unanswered. Payday totals follow.
 */
export function applyConsent<T extends { paydays: PaydayResult[]; checkins: Checkin[] }>(state: State, data: T): T {
  if (!state.live) return data
  const logs = new Map<string, ConsentEvent[]>()
  for (const w of withRemoved(state).workers) logs.set(w.name, consentLog(state, w))
  const last3 = new Set(data.paydays.slice(0, 3).map((p) => p.iso))
  const checkins = data.checkins
    .filter((c) => {
      const log = logs.get(c.worker.name)
      return !log || receivesOn(log, c.payday)
    })
    .map((c) => (QUIET.includes(c.worker.name) && last3.has(c.payday) ? { ...c, answered: false } : c))
  const paydays = data.paydays.map((p) => {
    const here = checkins.filter((c) => c.payday === p.iso)
    return {
      ...p,
      total: here.length,
      answered: here.filter((c) => c.answered).length,
      byLocation: p.byLocation.map((l) => {
        const at = here.filter((c) => c.worker.location === l.name)
        return { ...l, total: at.length, answered: at.filter((c) => c.answered).length }
      }),
    }
  })
  return { ...data, checkins, paydays }
}

/** A consent event as a record entry. */
export type ConsentEntry = {
  date: string
  time: string
  kind: "consent"
  title: string
  detail: string
  by: string
  where?: string
  /** whose history it belongs to (absent for a batch of invites) */
  person?: string
  consent: ConsentEvent
  /** for a batch of invites, everyone it went to */
  people?: string[]
}

/** How someone did it, in a few words: "by text", "on the consent page". */
export const consentHow = (e: ConsentEvent) =>
  e.how === "text"
    ? tr("by text", "por mensaje de texto")
    : e.how === "link"
      ? tr("on the consent page", "en la página de consentimiento")
      : ""

/** One line on what a consent event means, for the record and the timeline. */
export function consentWords(e: ConsentEvent, name: string) {
  const first = firstName(name) || name
  switch (e.kind) {
    case "invited":
      return {
        title: tr(`Invite sent to ${name}`, `Invitación enviada a ${name}`),
        detail: e.channels?.includes("email")
          ? tr("By text and email, with a link to the consent page.", "Por mensaje de texto y correo, con un enlace a la página de consentimiento.")
          : tr("By text, with a link to the consent page.", "Por mensaje de texto, con un enlace a la página de consentimiento."),
      }
    case "reminded":
      return {
        title: tr(`Invite sent again to ${name}`, `Invitación enviada de nuevo a ${name}`),
        detail: tr("Same invite, same link. No reply means no texts.", "La misma invitación y el mismo enlace. Sin respuesta, no hay mensajes."),
      }
    case "opted-in":
      return {
        title: tr(`${name} opted in`, `${name} aceptó`),
        detail:
          e.how === "text"
            ? tr(`Replied YES to the invite text. Wording ${e.wording ?? CONSENT_WORDING}.`, `Respondió YES al mensaje de invitación. Texto ${e.wording ?? CONSENT_WORDING}.`)
            : tr(`Said yes on the consent page. Wording ${e.wording ?? CONSENT_WORDING}.`, `Dijo que sí en la página de consentimiento. Texto ${e.wording ?? CONSENT_WORDING}.`),
      }
    case "declined":
      return {
        title: tr(`${name} said no thanks`, `${name} dijo que no, gracias`),
        detail: tr(
          `${first} won't get check-ins. They can text START anytime to join.`,
          `${first} no recibirá check-ins. Puede enviar START cuando quiera para unirse.`
        ),
      }
    case "opted-out":
      return {
        title: e.how === "link" ? tr(`${name} stopped check-ins`, `${name} detuvo los check-ins`) : tr(`${name} texted STOP`, `${name} envió STOP`),
        detail: tr(
          `${first} won't get check-ins unless they text START.`,
          `${first} no recibirá check-ins a menos que envíe START.`
        ),
      }
    case "restarted":
      return {
        title: tr(`${name} texted START`, `${name} envió START`),
        detail: tr("Check-ins start again next payday.", "Los check-ins vuelven a empezar el próximo día de pago."),
      }
    case "help":
      return {
        title: tr(`${name} texted HELP`, `${name} envió HELP`),
        detail: tr(
          "FairShift sent the help reply: who we are, how to stop, and the privacy notice.",
          "FairShift envió la respuesta de ayuda: quiénes somos, cómo dejar de recibir mensajes y el aviso de privacidad."
        ),
      }
    case "failed":
      return {
        title: tr(`Text to ${name} didn't go through`, `El mensaje a ${name} no llegó`),
        detail: tr(
          "The carrier says this number can't get texts. Check the number with them.",
          "El operador dice que este número no puede recibir mensajes. Confirma el número con esta persona."
        ),
      }
    case "number-changed":
      return {
        title: tr(`Number changed for ${name}`, `Número cambiado para ${name}`),
        detail: tr("A new number needs its own yes, so a new invite goes to it.", "Un número nuevo necesita su propio sí, así que se le envía una nueva invitación."),
      }
    case "removed":
      return {
        title: tr(`${name} removed from the roster`, `${name} quitado de la lista`),
        detail: tr("No more texts. Past check-ins stay in the record.", "No recibirá más mensajes. Sus check-ins anteriores se quedan en el registro."),
      }
    case "restored":
      return {
        title: tr(`${name} restored to the roster`, `${name} regresó a la lista`),
        detail: tr("Their consent is as they left it.", "Su consentimiento queda como estaba."),
      }
  }
}

/** Every consent event as a record entry. Invites that went out together are one entry. */
export function consentEntries(state: State): ConsentEntry[] {
  if (!state.live) return []
  const out: ConsentEntry[] = []
  const batches = new Map<string, ConsentEntry>()
  for (const w of withRemoved(state).workers) {
    for (const e of consentLog(state, w)) {
      if (e.kind === "invited" && !e.fresh && e.id.startsWith("past-")) {
        const key = `${e.on} ${e.at}`
        const batch = batches.get(key)
        if (batch) {
          batch.people!.push(w.name)
          continue
        }
        const entry: ConsentEntry = {
          date: e.on,
          time: e.at,
          kind: "consent",
          title: "",
          detail: "",
          by: e.by ?? "FairShift",
          consent: e,
          people: [w.name],
          person: w.name,
        }
        batches.set(key, entry)
        out.push(entry)
        continue
      }
      const words = consentWords(e, w.name)
      out.push({
        date: e.on,
        time: e.at,
        kind: "consent",
        title: words.title,
        detail: words.detail,
        by: e.how === "owner" ? (e.by ?? "") : w.name,
        where: w.location,
        person: w.name,
        consent: e,
      })
    }
  }
  for (const b of batches.values()) {
    const n = b.people!.length
    if (n === 1) {
      const words = consentWords(b.consent, b.people![0])
      b.title = words.title
      b.detail = words.detail
    } else {
      b.person = undefined
      b.title = tr(`Invites sent to ${n} people`, `Invitaciones enviadas a ${n} personas`)
      b.detail = tr(
        `Check-ins were turned on. Each person got an invite with a link to the consent page, and gets check-ins only after saying yes.`,
        `Se activaron los check-ins. Cada persona recibió una invitación con un enlace a la página de consentimiento, y recibe check-ins solo después de decir que sí.`
      )
    }
  }
  return out
}

/** Every consent event on record, for everyone (roster and removed), oldest first. */
export function consentEvents(state: State): ConsentEvent[] {
  return withRemoved(state)
    .workers.flatMap((w) => consentLog(state, w))
    .sort(byTime)
}
