// Statements: the record cut into one document per pay period, like a bank's
// monthly statements, plus a "full record" packet over any run of paydays.
// Each one says what was asked, who answered, what was flagged, what the owner
// did and when it closed, with every entry timestamped. The same Statement
// feeds the on-screen preview (_components/statements.tsx), the PDF
// (_lib/pdf.ts) and the CSV below, so all three always agree.
//
// A statement covers one payday's check-in: the pay period it asked about (the
// day after the payday before, through this payday), and every concern raised
// in it followed to its fix, even when the fix came later.
import { addDaysISO, plural, previousPaydayISO, todayISO } from "./data"
import { getLang, locale, tr } from "./i18n"
import { buildHistory } from "./history"
import {
  ASK,
  answerWord,
  buildLedger,
  entryNo,
  type Checkin,
  type Entry,
  type Topic,
} from "./ledger"
import { statementPdf } from "./pdf"
import { consentLog, consentState, withRemoved, type ConsentEvent } from "./consent"
import { setState, type ExportEntry, type State } from "./store"

// ---- consent ------------------------------------------------------------------
// Each person's consent history lives in consent.ts (State.consentLog plus the
// sample's made-up past); a statement reads it as of the end of its period.
export { consentEvents, type ConsentEvent } from "./consent"

export type ConsentSection = {
  /** false while there are no consent records, so dates are unknown */
  recorded: boolean
  optedIn: { name: string; location: string; language: string; since?: string; how?: string }[]
  optOuts: { name: string; location: string; on: string; at?: string; how?: string }[]
}

// ---- the statement ------------------------------------------------------------

export type StatementStatus = "closed" | "open" | "current"

export type LogKind =
  | "sent"
  | "reply"
  | "no-reply"
  | "raised"
  | "routed"
  | "alert"
  | "reminder"
  | "addressed"
  | "exported"

/** One line of a statement's log. */
export type LogLine = {
  /** the record's entry number; blank for people who did not reply */
  id: string
  date: string
  time: string
  /** the date and time with the browser's UTC offset */
  iso: string
  kind: LogKind
  person: string
  location: string
  manager?: string
  /** the line in words, in the interface language */
  text: string
  checkin?: Checkin
  concernId?: string
  /** an urgent alert or a reminder: who it went to, and how */
  to?: string
}

export type StatementConcern = {
  id: string
  what: string
  where: string
  raised: string
  raisedAt: string
  people: {
    name: string
    location: string
    manager: string
    /** what they wrote, as sent */
    original: string
    originalLang: "en" | "es"
    /** the same in the other language */
    translation: string
  }[]
  sentTo: string
  namesManager?: string
  /** the routing in one line */
  routing: string
  open: boolean
  note?: string
  addressedBy?: string
  addressedOn?: string
  addressedAt?: string
  hours?: number
}

export type Statement = {
  /** a payday (yyyy-mm-dd), or "from..to" for a full record */
  key: string
  kind: "period" | "range"
  number: string
  business: string
  /** "" = all locations */
  location: string
  locations: string[]
  from: string
  to: string
  /** the paydays it covers, oldest first */
  paydays: string[]
  status: StatementStatus
  sent: number
  answered: number
  raised: number
  addressed: number
  open: number
  medianHours: number | null
  questions: { payday: string; items: { no: number; topic: Topic; en: string; es: string }[] }[]
  concerns: StatementConcern[]
  log: LogLine[]
  consent: ConsentSection
  owner: string
  /** for the fingerprint: the same in English and Spanish */
  canonical: string
}

/** The period running now, before its check-in has gone out. */
export type CurrentPeriod = { from: string; to: string; payday: string; workers: number }

// ---- helpers ------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0")
const isSpanish = (lang: string) => /^span|^esp/i.test(lang)

export const minutesOf = (t: string) => {
  const [, h, m, ap] = t.match(/(\d+):(\d+)\s*(AM|PM)/i) ?? ["", "0", "0", "AM"]
  return ((+h % 12) + (ap.toUpperCase() === "PM" ? 12 : 0)) * 60 + +m
}

/** A date and a time of day as ISO 8601, with this browser's UTC offset. */
export function isoStamp(date: string, time?: string) {
  const [y, m, d] = date.split("-").map(Number)
  const mins = time ? minutesOf(time) : 0
  const at = new Date(y, m - 1, d, Math.floor(mins / 60), mins % 60)
  const off = -at.getTimezoneOffset()
  const sign = off >= 0 ? "+" : "-"
  return `${date}T${pad(Math.floor(mins / 60))}:${pad(mins % 60)}:00${sign}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`
}

const toDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d)
}

/** "Nov 15 – 21, 2026", in the interface language. */
export function formatRange(from: string, to: string) {
  const f = new Intl.DateTimeFormat(locale(), { month: "short", day: "numeric", year: "numeric" })
  return f.formatRange(toDate(from), toDate(to))
}

/** "Nov 21, 2026" or, long, "Friday, Nov 21, 2026". */
export function formatFull(iso: string, long = false) {
  return toDate(iso).toLocaleDateString(locale(), {
    ...(long && { weekday: "long" }),
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

/** "2.5 days" or "16 hours". */
export function formatHours(h: number | null | undefined) {
  if (h == null) return "–"
  if (h < 1) return tr("under an hour", "menos de una hora")
  if (h < 36) {
    const n = Math.round(h)
    return tr(plural(n, "hour", "hours"), plural(n, "hora", "horas"))
  }
  const d = Math.round((h / 24) * 10) / 10
  const n = d.toLocaleString(locale())
  return d === 1 ? tr("1 day", "1 día") : tr(`${n} days`, `${n} días`)
}

const hoursBetween = (a: string, b: string) => {
  const ms = (iso: string) => {
    const [d, t] = iso.split("T")
    const [y, m, dd] = d.split("-").map(Number)
    const [h, mi] = t.split(":").map(Number)
    return new Date(y, m - 1, dd, h, mi).getTime()
  }
  return Math.max(0, (ms(b) - ms(a)) / 3_600_000)
}

const median = (xs: number[]) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

export const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

const initials = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .join("")
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4) || "FS"

/** The location a statement covers, or "" for all, given the business menu's choice. */
export function scopeLocation(state: State, chosen: string) {
  return state.profile.locations.some((l) => l.name === chosen) ? chosen : ""
}

/** "All locations (North ranch, Packing shed)" or "North ranch". */
export function scopeLabel(st: Pick<Statement, "location" | "locations">) {
  return st.location
    ? st.location
    : `${tr("All locations", "Todos los lugares")}${st.locations.length ? ` (${st.locations.join(", ")})` : ""}`
}

export const statusLabel = (s: StatementStatus) =>
  s === "closed"
    ? tr("Closed", "Cerrado")
    : s === "open"
      ? tr("Open concerns", "Inquietudes abiertas")
      : tr("In progress", "En curso")

/** "12 of 13 answered · 2 concerns, both addressed" */
export function summaryLine(st: Statement) {
  const answered = tr(`${st.answered} of ${st.sent} answered`, `${st.answered} de ${st.sent} respondieron`)
  let concerns: string
  if (!st.raised) concerns = tr("no concerns", "sin inquietudes")
  else if (!st.open)
    concerns =
      st.raised === 1
        ? tr("1 concern, addressed", "1 inquietud, atendida")
        : st.raised === 2
          ? tr("2 concerns, both addressed", "2 inquietudes, ambas atendidas")
          : tr(`${st.raised} concerns, all addressed`, `${st.raised} inquietudes, todas atendidas`)
  else
    concerns =
      st.raised === 1
        ? tr("1 concern, still open", "1 inquietud, sigue abierta")
        : tr(
            `${st.raised} concerns, ${st.open} still open`,
            `${st.raised} inquietudes, ${st.open} ${st.open === 1 ? "sigue abierta" : "siguen abiertas"}`
          )
  return `${answered} · ${concerns}`
}

export const responseRate = (st: Pick<Statement, "sent" | "answered">) =>
  st.sent ? `${Math.round((st.answered / st.sent) * 100)}%` : "–"

// ---- building them ------------------------------------------------------------

type Ledger = ReturnType<typeof buildLedger>

/** Every past pay period's statement, newest first, and the period running now. */
export function buildStatements(state: State, location: string) {
  const ledger = buildLedger(state)
  const loc = scopeLocation(state, location)
  const statements = ledger.paydays.map((p) => compose(state, ledger, [p.iso], loc, "period"))
  const last = ledger.paydays[0]?.iso ?? todayISO()
  const current: CurrentPeriod = {
    from: addDaysISO(last, 1),
    to: state.profile.nextPayday || addDaysISO(last, 7),
    payday: state.profile.nextPayday,
    workers: state.workers.filter((w) => !loc || w.location === loc).length,
  }
  return { statements, current, paydays: ledger.paydays.map((p) => p.iso) }
}

/** One packet for every payday from one date to another (paydays as yyyy-mm-dd). */
export function buildRange(state: State, location: string, fromPayday: string, toPayday: string) {
  const ledger = buildLedger(state)
  const [a, b] = fromPayday <= toPayday ? [fromPayday, toPayday] : [toPayday, fromPayday]
  const paydays = ledger.paydays.map((p) => p.iso).filter((d) => d >= a && d <= b)
  return compose(state, ledger, paydays, scopeLocation(state, location), "range")
}

function compose(
  state: State,
  ledger: Ledger,
  days: string[],
  loc: string,
  kind: Statement["kind"]
): Statement {
  const { profile } = state
  const paydays = [...days].sort()
  const owner = profile.contactName
  const inScope = (where: string) => !loc || where === loc
  const first = paydays[0] ?? todayISO()
  const last = paydays.at(-1) ?? todayISO()
  const from = addDaysISO(previousPaydayISO(first, profile.schedule, profile.customDates ?? []), 1)
  const to = last
  const key = kind === "period" ? last : `${first}..${last}`
  const compact = (d: string) => d.replace(/-/g, "")
  const number = [
    initials(profile.name),
    ...(kind === "range" ? [compact(first)] : []),
    compact(last),
    ...(loc ? [initials(loc)] : []),
  ].join("-")

  const checkins = ledger.checkins.filter((c) => paydays.includes(c.payday) && inScope(c.worker.location))
  const concerns = ledger.concerns
    .filter((c) => paydays.includes(c.raised) && inScope(c.where))
    .sort((a, b) => a.raised.localeCompare(b.raised))
  const english = new Map(buildHistory(state).concerns.map((c) => [c.id, c]))

  // ---- concerns ----
  const sConcerns: StatementConcern[] = concerns.map((c) => {
    const people = c.threads.map((th) => {
      const said = [...th.messages].reverse().find((m) => m.from === "worker" && m.text.length > 3)
      return {
        name: th.worker.name,
        location: th.worker.location,
        manager: th.worker.manager,
        original: said?.text ?? tr("Answered 2 for No.", "Respondió 2, No."),
        originalLang: said?.lang ?? (isSpanish(th.worker.language) ? "es" : "en"),
        translation: said?.alt ?? "",
      }
    })
    // when the reply came in: 6:00 PM on payday, or later for a late reply
    const raisedIso = isoStamp(c.receivedOn, c.receivedAt)
    const doneIso = c.addressedOn ? isoStamp(c.addressedOn, c.addressedAt) : undefined
    return {
      id: c.id,
      what: c.what,
      where: c.where,
      raised: c.receivedOn,
      raisedAt: c.receivedAt,
      people,
      sentTo: c.sentTo,
      namesManager: c.namesManager,
      routing: c.namesManager
        ? tr(
            `A reply named a manager (${c.namesManager}), so it was routed to the owner (${c.sentTo}). ${c.namesManager.split(" ")[0]} did not see it.`,
            `Una respuesta mencionó a un encargado (${c.namesManager}), así que se envió al dueño (${c.sentTo}). ${c.namesManager.split(" ")[0]} no la vio.`
          )
        : tr(`Sent to ${c.sentTo}.`, `Enviada a ${c.sentTo}.`),
      open: !c.addressedOn,
      note: c.addressedOn ? c.did : undefined,
      addressedBy: c.addressedOn ? owner : undefined,
      addressedOn: c.addressedOn ?? undefined,
      addressedAt: c.addressedAt,
      hours: doneIso ? hoursBetween(raisedIso, doneIso) : undefined,
    }
  })
  const done = sConcerns.filter((c) => !c.open)

  // ---- questions, as sent in both languages ----
  const questions = paydays.map((p) => {
    const any = ledger.checkins.find((c) => c.payday === p)
    return {
      payday: p,
      items: (any?.answers ?? []).map((a, k) => ({ no: k + 1, topic: a.topic, en: ASK[a.topic].en, es: ASK[a.topic].es })),
    }
  })

  // ---- the log ----
  const ids = new Set(concerns.map((c) => c.id))
  const log: LogLine[] = []
  const line = (e: Entry, l: Omit<LogLine, "id" | "date" | "time" | "iso">): LogLine => ({
    id: entryNo(e.no),
    date: e.date,
    time: e.time,
    iso: isoStamp(e.date, e.time),
    ...l,
  })
  const qWord = (k: number) => `${tr("Q", "P")}${k + 1}`
  for (const e of ledger.entries) {
    if (e.kind === "check-in" && e.payday && paydays.includes(e.payday)) {
      const here = checkins.filter((c) => c.payday === e.payday)
      log.push(
        line(e, {
          kind: "sent",
          person: "FairShift",
          location: loc || tr("All locations", "Todos los lugares"),
          text: tr(
            `Payday check-in sent to ${plural(here.length, "worker", "workers")}, 3 questions.`,
            `Check-in de día de pago enviado a ${plural(here.length, "trabajador", "trabajadores")}, 3 preguntas.`
          ),
        })
      )
      // replies numbered as All records numbers them: everyone who answered, by name
      let n = 0
      const numbered = new Map<string, string>()
      ledger.checkins
        .filter((c) => c.payday === e.payday && c.answered)
        .sort((a, b) => a.worker.name.localeCompare(b.worker.name))
        .forEach((c) => numbered.set(c.worker.name, `${entryNo(e.no)}.${pad(++n)}`))
      for (const c of [...here].sort((a, b) => a.worker.name.localeCompare(b.worker.name))) {
        const time = c.answers.find((a) => a.time)?.time ?? e.time
        log.push({
          id: c.answered ? (numbered.get(c.worker.name) ?? "") : "",
          date: c.payday,
          time: c.answered ? time : e.time,
          iso: isoStamp(c.payday, c.answered ? time : e.time),
          kind: c.answered ? "reply" : "no-reply",
          person: c.worker.name,
          location: c.worker.location,
          manager: c.worker.manager,
          text: c.answered
            ? c.answers.map((a, k) => `${qWord(k)} ${answerWord(a, true)}`).join(" · ")
            : tr("No reply.", "Sin respuesta."),
          checkin: c,
        })
      }
    } else if (e.concernId && ids.has(e.concernId) && e.kind !== "check-in" && e.kind !== "exported" && e.kind !== "consent" && e.kind !== "payroll") {
      const c = sConcerns.find((x) => x.id === e.concernId)!
      const names = c.people.map((p) => p.name).join(tr(" and ", " y "))
      log.push(
        line(e, {
          kind: e.kind,
          person: e.kind === "addressed" ? e.by : e.kind === "raised" ? names : "FairShift",
          location: c.where,
          concernId: c.id,
          text:
            e.kind === "raised"
              ? tr(`Concern raised: ${c.what}.`, `Inquietud recibida: ${c.what}.`)
              : e.kind === "routed"
                ? c.routing
                : e.kind === "alert" || e.kind === "reminder"
                  ? `${c.what}. ${e.detail}`
                  : tr(`Addressed: ${c.what}. Note: ${e.detail}`, `Atendida: ${c.what}. Nota: ${e.detail}`),
          ...(e.to && { to: e.to }),
        })
      )
    } else if (e.kind === "exported" && e.statement === key && (e.where ?? "") === loc) {
      log.push(line(e, { kind: "exported", person: e.by, location: e.where ?? tr("All locations", "Todos los lugares"), text: e.detail }))
    }
  }
  const order: LogKind[] = ["sent", "reply", "no-reply", "raised", "routed", "alert", "reminder", "addressed", "exported"]
  log.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      minutesOf(a.time) - minutesOf(b.time) ||
      order.indexOf(a.kind) - order.indexOf(b.kind) ||
      (a.id || "9").localeCompare(b.id || "9") ||
      a.person.localeCompare(b.person)
  )

  // ---- consent ----
  const roster = state.workers.filter((w) => inScope(w.location))
  let consent: ConsentSection
  if (!state.live) {
    consent = {
      recorded: false,
      optedIn: roster.map((w) => ({ name: w.name, location: w.location, language: w.language })),
      optOuts: [],
    }
  } else {
    const how = (e: ConsentEvent) =>
      e.kind === "opted-out"
        ? e.how === "link"
          ? tr("Stopped on the consent page", "Se dio de baja en la página de consentimiento")
          : tr("Replied STOP", "Respondió STOP")
        : e.kind === "restarted"
          ? tr("Replied START", "Respondió START")
          : e.how === "text"
            ? tr("Replied YES", "Respondió YES")
            : tr("Yes on the consent page", "Sí en la página de consentimiento")
    const optedIn: ConsentSection["optedIn"] = []
    for (const w of roster) {
      const asOf = consentState(consentLog(state, w).filter((e) => e.on <= to))
      // a failed number is a delivery problem, not a withdrawal: their yes still stands
      if ((asOf.state === "opted-in" || asOf.state === "failed") && asOf.consent)
        optedIn.push({ name: w.name, location: w.location, language: w.language, since: asOf.consent.on, how: how(asOf.consent) })
    }
    // anyone in scope who opted out in the period, on the roster or since removed
    const everyone = withRemoved(state).workers.filter((w) => inScope(w.location))
    const optOuts: ConsentSection["optOuts"] = everyone.flatMap((w) =>
      consentLog(state, w)
        .filter((e) => e.kind === "opted-out" && e.on >= from && e.on <= to)
        .map((e) => ({ name: w.name, location: w.location, on: e.on, at: e.at, how: how(e) }))
    )
    consent = { recorded: true, optedIn, optOuts }
  }

  const sent = checkins.length
  const answered = checkins.filter((c) => c.answered).length
  const open = sConcerns.length - done.length
  const statement: Statement = {
    key,
    kind,
    number,
    business: profile.name,
    location: loc,
    locations: loc ? [loc] : profile.locations.map((l) => l.name).filter(Boolean),
    from,
    to,
    paydays,
    status: open ? "open" : "closed",
    sent,
    answered,
    raised: sConcerns.length,
    addressed: done.length,
    open,
    medianHours: median(done.map((c) => c.hours ?? 0)),
    questions,
    concerns: sConcerns,
    log,
    consent,
    owner,
    canonical: "",
  }

  // what the fingerprint covers: entries in a form that reads the same in
  // either interface language (English concern text, replies as sent)
  statement.canonical = JSON.stringify({
    number,
    business: profile.name,
    locations: statement.locations,
    from,
    to,
    paydays,
    questions: questions.map((q) => [q.payday, q.items.map((i) => i.topic)]),
    concerns: sConcerns.map((c) => ({
      id: c.id,
      raised: isoStamp(c.raised, c.raisedAt),
      where: c.where,
      people: c.people.map((p) => [p.name, p.original]),
      sentTo: c.sentTo,
      namesManager: c.namesManager ?? null,
      note: c.open ? null : (state.addressed?.[c.id]?.note ?? english.get(c.id)?.did ?? null),
      addressedBy: c.addressedBy ?? null,
      addressed: c.addressedOn ? isoStamp(c.addressedOn, c.addressedAt) : null,
    })),
    log: log.map((l) => [
      l.id,
      l.iso,
      l.kind,
      l.kind === "raised" ? (sConcerns.find((c) => c.id === l.concernId)?.people.map((p) => p.name).join("|") ?? "") : l.person,
      l.kind === "sent" || l.kind === "exported" ? (l.location === loc ? loc : "") : l.location,
      l.checkin?.answered ? l.checkin.answers.map((a) => a.reply ?? "") : null,
      l.concernId ?? null,
    ]),
    consent: [consent.recorded, consent.optedIn.map((p) => [p.name, p.since ?? null]), consent.optOuts.map((p) => [p.name, p.on])],
  })
  return statement
}

// ---- fingerprint --------------------------------------------------------------

/** SHA-256 of the statement's entries, as hex. Uses the browser's crypto when it can. */
export async function fingerprint(st: Statement): Promise<string> {
  const bytes = new TextEncoder().encode(st.canonical)
  try {
    if (globalThis.crypto?.subtle) {
      const digest = await crypto.subtle.digest("SHA-256", bytes)
      return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")
    }
  } catch {
    // an insecure context: fall through to the plain version
  }
  return sha256(bytes)
}

/** SHA-256 in plain JavaScript, for pages without crypto.subtle (served over http). */
function sha256(data: Uint8Array) {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ])
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19])
  const len = data.length
  const total = (((len + 9 + 63) >> 6) << 6)
  const buf = new Uint8Array(total)
  buf.set(data)
  buf[len] = 0x80
  const view = new DataView(buf.buffer)
  view.setUint32(total - 8, Math.floor((len * 8) / 2 ** 32))
  view.setUint32(total - 4, (len * 8) >>> 0)
  const W = new Uint32Array(64)
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n))
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(off + i * 4)
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3)
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10)
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0
    }
    let [a, b, c, d, e, f, g, h] = H
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) >>> 0
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0
      h = g
      g = f
      f = e
      e = (d + t1) >>> 0
      d = c
      c = b
      b = a
      a = (t1 + t2) >>> 0
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h
  }
  return [...H].map((x) => x.toString(16).padStart(8, "0")).join("")
}

// ---- CSV ----------------------------------------------------------------------

const csvCell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

/**
 * One row per event: every check-in sent to each person, every answer, what
 * they wrote, each concern raised, routed and addressed, and each export.
 * Timestamps are ISO 8601. Headers follow the interface language.
 */
export function statementCsv(st: Statement) {
  const head = [
    tr("Statement", "Informe"), tr("Entry", "Entrada"), tr("Timestamp", "Fecha y hora"), tr("Event", "Evento"),
    tr("Person", "Persona"), tr("Location", "Lugar"), tr("Manager", "Encargado"), tr("Question", "Pregunta"),
    tr("Answer", "Respuesta"), tr("Original text", "Texto original"), tr("Translation", "Traducción"),
    tr("Concern ID", "ID de inquietud"), tr("Routed to", "Enviada a"), tr("Note", "Nota"),
    tr("Addressed by", "Atendida por"), tr("Addressed at", "Atendida el"),
  ]
  const es = getLang() === "es"
  const rows: string[][] = []
  const row = (r: Partial<Record<number, string>>) => rows.push(head.map((_, i) => r[i] ?? ""))
  const concernOf = (payday: string, person: string, topic: Topic) =>
    st.concerns.find((c) => c.raised === payday && c.people.some((p) => p.name === person) && topicOf(c.id) === topic)

  for (const l of st.log) {
    const c = l.concernId ? st.concerns.find((x) => x.id === l.concernId) : undefined
    if (l.kind === "sent") {
      // the send, one row per person it went to
      const sentId = l.id
      for (const r of st.log.filter((x) => (x.kind === "reply" || x.kind === "no-reply") && x.date === l.date))
        row({
          0: st.number, 1: sentId, 2: l.iso, 3: tr("Check-in sent", "Check-in enviado"), 4: r.person,
          5: r.location, 6: r.manager ?? "",
          7: tr("Payday check-in, 3 questions", "Check-in de día de pago, 3 preguntas"),
        })
    } else if (l.kind === "no-reply" && l.checkin) {
      row({ 0: st.number, 1: "", 2: l.iso, 3: tr("No reply", "Sin respuesta"), 4: l.person, 5: l.location, 6: l.manager ?? "" })
    } else if (l.kind === "reply" && l.checkin) {
      const ck = l.checkin
      const spanish = /^span|^esp/i.test(ck.worker.language)
      ck.answers.forEach((a, k) => {
        const q = `${tr("Q", "P")}${k + 1}: ${es ? ASK[a.topic].es : ASK[a.topic].en}`
        const concern = a.reply === "2" ? concernOf(l.date, l.person, a.topic) : undefined
        const ts = a.time ? isoStamp(a.on ?? l.date, a.time) : ""
        row({
          0: st.number, 1: l.id, 2: ts, 3: tr("Reply", "Respuesta"), 4: l.person, 5: l.location, 6: l.manager ?? "",
          7: q, 8: answerWord(a, true), 9: a.reply ?? "", 11: concern?.id ?? "",
        })
        if (a.said)
          row({
            0: st.number, 1: l.id, 2: ts, 3: tr("Reply, in their words", "Respuesta, en sus palabras"), 4: l.person,
            5: l.location, 6: l.manager ?? "", 7: q, 8: answerWord(a, true),
            9: spanish ? a.said.es : a.said.en, 10: spanish ? a.said.en : a.said.es, 11: concern?.id ?? "",
          })
      })
    } else if (c && l.kind === "raised") {
      row({
        0: st.number, 1: l.id, 2: l.iso, 3: tr("Concern raised", "Inquietud recibida"), 4: l.person, 5: l.location,
        7: c.what, 11: c.id, 12: c.sentTo,
      })
    } else if (c && l.kind === "routed") {
      row({
        0: st.number, 1: l.id, 2: l.iso, 3: tr("Routed", "Redirigida"), 4: "FairShift", 5: l.location,
        6: c.namesManager ?? "", 7: c.what, 11: c.id, 12: c.sentTo, 13: c.routing,
      })
    } else if (c && (l.kind === "alert" || l.kind === "reminder")) {
      row({
        0: st.number, 1: l.id, 2: l.iso,
        3: l.kind === "alert" ? tr("Urgent alert sent", "Aviso urgente enviado") : tr("Reminder sent", "Recordatorio enviado"),
        4: "FairShift", 5: l.location, 7: c.what, 11: c.id, 12: l.to ?? "", 13: l.text,
      })
    } else if (c && l.kind === "addressed") {
      row({
        0: st.number, 1: l.id, 2: l.iso, 3: tr("Addressed", "Atendida"), 4: l.person, 5: l.location, 7: c.what,
        11: c.id, 12: c.sentTo, 13: c.note ?? "", 14: c.addressedBy ?? "", 15: l.iso,
      })
    } else if (l.kind === "exported") {
      row({ 0: st.number, 1: l.id, 2: l.iso, 3: tr("Exported", "Exportado"), 4: l.person, 5: l.location, 13: l.text })
    }
  }
  // UTF-8 with a byte order mark, so Excel reads á, ñ and ¿ as written
  return "﻿" + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n"
}

const topicOf = (id: string): Topic =>
  ({ "meal-breaks": "breaks", overtime: "pay", "wash-station": "workspace", ladder: "safety", respect: "respect", "rest-break": "breaks", forklift: "safety" } as Record<string, Topic>)[id] ?? "breaks"

// ---- files and the export entry ------------------------------------------------

export function statementFileName(st: Statement, ext: "pdf" | "csv") {
  const parts = ["fairshift", slug(st.business) || "business", ...(st.location ? [slug(st.location)] : [])]
  const dates = st.kind === "range" ? `${st.from}-to-${st.to}` : st.to
  return `${parts.join("-")}-${dates}.${ext}`
}

/** Hands a file to the browser as a download (works inside a sandboxed frame that allows downloads). */
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = name
  a.rel = "noopener"
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

const clockNow = () => new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })

/** Adds "Exported" to the record: which statement, which format, who, and when. */
export function recordExport(
  st: Pick<Statement, "key" | "number" | "location" | "kind" | "from" | "to">,
  format: "pdf" | "csv",
  by: string,
  title?: string
) {
  const entry: ExportEntry = {
    statement: st.key,
    number: st.number,
    title:
      title ??
      (st.kind === "range"
        ? tr(`Full record ${formatRange(st.from, st.to)}`, `Registro completo ${formatRange(st.from, st.to)}`)
        : tr(`Statement for ${formatRange(st.from, st.to)}`, `Informe del ${formatRange(st.from, st.to)}`)) +
        ` (${format.toUpperCase()})`,
    format,
    location: st.location,
    on: todayISO(),
    at: clockNow(),
    by: by || "Owner",
  }
  setState((s) => ({ ...s, exports: [...(s.exports ?? []), entry] }))
}

export function downloadStatementCsv(st: Statement) {
  const name = statementFileName(st, "csv")
  downloadBlob(new Blob([statementCsv(st)], { type: "text/csv;charset=utf-8" }), name)
  recordExport(st, "csv", st.owner)
  return name
}

export async function downloadStatementPdf(st: Statement) {
  const hash = await fingerprint(st)
  const blob = statementPdf(st, hash)
  const name = statementFileName(st, "pdf")
  downloadBlob(blob, name)
  recordExport(st, "pdf", st.owner)
  return name
}
