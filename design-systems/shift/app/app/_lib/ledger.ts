// The record behind dashboard versions B and C. Every check-in each person got,
// and every answer they gave, kept as sent; the concerns those answers raised,
// who each went to, and a dated, numbered ledger of check-ins, concerns and
// notes. All sample data, worked out from the roster and the history in
// history.ts so the people, counts and dates agree everywhere.
import { addDaysISO, formatDate, todayISO } from "./data"
import { getLang, tr } from "./i18n"
import { buildHistory, type Concern } from "./history"
import type { State, Worker } from "./store"
import { payrollEntries } from "./payroll"
import { applyConsent, consentEntries, withRemoved, type ConsentEntry } from "./consent"
import {
  answeredLine,
  ASK,
  questionLine,
  questionsFor,
  raisesConcern,
  replyWord,
  topicName,
  type Line,
  type Reply,
  type Topic,
} from "./questions"
import { noteAuthor, sentToNames } from "./team"
import { messageEntries } from "./alerts"

// ---- questions ----------------------------------------------------------------

export type { Topic, Reply } from "./questions"
export { topicName, ASK } from "./questions"

const FOLLOW_UP: Line = {
  es: "¿Qué pasó? Puedes contestar con tus palabras, o saltar esta pregunta.",
  en: "What happened? You can answer in your own words, or skip this one.",
}
const CLOSING: Line = {
  es: "Gracias. Eso es todo hasta el próximo día de pago.",
  en: "Thanks. That's all until next payday.",
}
const intro = (first: string, business: string): Line => ({
  es: `Hola ${first}, hoy es día de pago en ${business}. 3 preguntas rápidas, totalmente opcionales, y tus respuestas no afectan tu pago.`,
  en: `Hi ${first}, it's payday at ${business}. 3 quick questions, totally optional, and your answers won't affect your pay.`,
})

// ---- threads ------------------------------------------------------------------

export type Message = {
  from: "fairshift" | "worker" | "note"
  /** as sent or received, in the worker's language */
  text: string
  /** the language it was sent in */
  lang: "en" | "es"
  /** the same message in the other language, shown when the interface reads differently */
  alt?: string
  time: string
  /** a check-in question (its English is always shown) */
  question?: boolean
  /** on a reply: the question it answers */
  topic?: Topic
}

export type Person = Pick<Worker, "name" | "language" | "location" | "manager">
export type Thread = { worker: Person; messages: Message[] }

export type Answer = {
  topic: Topic
  /** "1" yes, "2" no (1 to 5 for the rating), null when left unanswered */
  reply: Reply | null
  /** what they wrote after an answer that signals a problem */
  said?: Line
  time?: string
  /** the date it came in, when that was after payday (a late reply) */
  on?: string
}

/** An answer's time, with its date when it came in after payday. */
const answeredAt = (a?: Answer) =>
  !a?.time ? "" : a.on ? `${formatDate(a.on, "short")}, ${a.time}` : a.time

/** One person's check-in on one payday. */
export type Checkin = {
  payday: string
  worker: Person
  answered: boolean
  answers: Answer[]
}

const isSpanish = (lang: string) => /^span|^esp/i.test(lang)
const first = (name: string) => name.split(/\s+/)[0]

/** The check-in as the person's phone shows it. `only` keeps one question's exchange. */
export function checkinThread(c: Checkin, business: string, only?: Topic): Thread {
  const es = isSpanish(c.worker.language)
  const lang = es ? "es" : "en"
  const say = (l: Line) => (es ? l.es : l.en)
  const alt = (l: Line) => (es ? l.en : l.es)
  const ui = getLang()
  const note = (en: string, esText: string): Message => ({ from: "note", text: ui === "es" ? esText : en, lang: ui, time: "" })
  const messages: Message[] = []
  if (!only) {
    const hi = intro(first(c.worker.name), business)
    messages.push({ from: "fairshift", text: say(hi), alt: alt(hi), lang, time: "4:00 PM" })
  }
  c.answers.forEach((a, k) => {
    if (only && a.topic !== only) return
    const q = questionLine(a.topic, k)
    messages.push({ from: "fairshift", text: say(q), alt: alt(q), lang, time: "4:00 PM", question: true })
    if (!c.answered) {
      messages.push(note("No reply to this check-in.", "No respondió a este check-in."))
      return
    }
    if (!a.reply) {
      messages.push(note("Left this one unanswered.", "Dejó esta pregunta sin responder."))
      return
    }
    messages.push({ from: "worker", text: a.reply, lang, time: answeredAt(a), topic: a.topic })
    if (a.said && raisesConcern(a.topic, a.reply)) {
      messages.push({ from: "fairshift", text: say(FOLLOW_UP), alt: alt(FOLLOW_UP), lang, time: answeredAt(a) })
      messages.push({ from: "worker", text: say(a.said), alt: alt(a.said), lang, time: answeredAt(a) })
    }
  })
  if (!only && c.answered)
    messages.push({ from: "fairshift", text: say(CLOSING), alt: alt(CLOSING), lang, time: answeredAt(c.answers.at(-1)) })
  return { worker: c.worker, messages }
}

/** Each answer in a few words: "Yes", "No", "4 of 5", or "No answer". */
export const answerWord = (a: Answer, answered: boolean) =>
  !answered
    ? tr("No reply", "Sin respuesta")
    : a.reply
      ? replyWord(a.topic, a.reply, getLang())
      : tr("No answer", "Sin contestar")

/** Whether an answer signals a problem: a no, a yes on safety or respect, or a 1 or 2 out of 5. */
export const isConcerning = (a: Answer) => raisesConcern(a.topic, a.reply)

export { answeredLine, raisesConcern }

// ---- the concerns in Spanish ----------------------------------------------------

const CONCERN_ES: Record<string, { what: string; did: string; next?: string }> = {
  "meal-breaks": {
    what: "Periodos de comida perdidos",
    did: "Se agregó pago adicional al siguiente cheque. Se revisó el horario con el encargado de la cuadrilla.",
    next: "Agrega una hora de pago adicional para cada uno en el próximo cheque y luego revisa el horario de ese día con el encargado de la cuadrilla.",
  },
  overtime: {
    what: "Faltaron horas extra en un cheque",
    did: "Se corrigieron las horas y se pagaron en el siguiente cheque.",
    next: "Revisa la hoja de horas de esa semana contra el cheque y paga las horas extra que faltan en el próximo cheque.",
  },
  "wash-station": {
    what: "No había jabón ni toallas de papel en la estación de lavado",
    did: "Se surtió la estación de lavado. Ahora se revisa cada mañana.",
  },
  ladder: {
    what: "Escalera de cosecha inestable",
    did: "La escalera se sacó de uso y se reemplazó. Las escaleras se revisan al empezar cada turno.",
  },
  respect: {
    what: "Un encargado le habló mal a la cuadrilla",
    did: "Se habló con el encargado sobre cómo le habla a la cuadrilla. Se volvió a preguntar a la cuadrilla una semana después.",
  },
  "rest-break": {
    what: "Descanso de la tarde recortado",
    did: "Los horarios de descanso se publicaron en la estación de lavado y se confirmaron con el encargado de la cuadrilla.",
  },
  forklift: {
    what: "Los frenos del montacargas fallan",
    did: "El montacargas se sacó de uso hasta que se repararon los frenos.",
    next: "Saca el montacargas de uso hoy y mantenlo fuera hasta que reparen los frenos. Dile a la cuadrilla del empaque qué equipo usar mientras tanto.",
  },
}

/** A concern's summary in a given language, for a message to someone who reads it. */
export const concernWhatIn = (c: Concern, lang: "en" | "es") =>
  lang === "es" ? (CONCERN_ES[c.id]?.what ?? c.what) : c.what

/**
 * A concern's words in the current language. A note someone typed is kept as
 * they wrote it, so pass it as `note` and it wins over the sample text.
 */
export function concernText(c: Concern, note?: string) {
  const es = getLang() === "es" ? CONCERN_ES[c.id] : undefined
  return {
    what: es?.what ?? c.what,
    did: note ?? es?.did ?? c.did,
    next: es?.next ?? c.next,
  }
}

// ---- what the people who raised each concern wrote ----------------------------

const CONCERN_TOPIC: Record<string, Topic> = {
  "meal-breaks": "breaks",
  overtime: "pay",
  "wash-station": "workspace",
  ladder: "safety",
  respect: "respect",
  "rest-break": "breaks",
  forklift: "safety",
}
const concernTopic = (c: Concern): Topic => CONCERN_TOPIC[c.id] ?? "breaks"

/** Concerns whose replies name the crew lead, so they go to the owner instead. */
const NAMES_MANAGER = new Set(["meal-breaks", "respect"])

function concernWords(c: Concern, manager: string): Line[] {
  const day = addDaysISO(c.raised, -2)
  const wd = (lang: string) => {
    const [y, m, d] = day.split("-").map(Number)
    return new Date(y, m - 1, d).toLocaleDateString(lang, { weekday: "long" })
  }
  const es = wd("es-US")
  const en = wd("en-US")
  switch (c.id) {
    case "meal-breaks":
      return [
        {
          es: `El ${es} no tuvimos hora de comida. ${first(manager)} dijo que había que terminar la fila primero.`,
          en: `On ${en} we didn't get a meal break. ${first(manager)} said we had to finish the row first.`,
        },
        {
          es: `El ${es} trabajamos toda la mañana sin parar para comer. No comimos hasta las 3.`,
          en: `On ${en} we worked all morning without a break to eat. We didn't eat until 3.`,
        },
      ]
    case "overtime":
      return [{ es: "Trabajé 46 horas esa semana y el cheque solo muestra 40.", en: "I worked 46 hours that week and the check only shows 40." }]
    case "wash-station":
      return [
        {
          es: "En la estación de lavado no hay jabón ni toallas de papel desde el lunes.",
          en: "The wash station has had no soap or paper towels since Monday.",
        },
      ]
    case "ladder":
      return [
        {
          es: "Una de las escaleras de cosecha tiene una pata floja. Se mueve cuando estoy arriba.",
          en: "One of the picking ladders has a loose leg. It wobbles when I'm at the top.",
        },
      ]
    case "respect":
      return [
        {
          es: `${first(manager)} nos grita enfrente de todos cuando la línea va lenta.`,
          en: `${first(manager)} yells at us in front of everyone when the line is slow.`,
        },
      ]
    case "forklift":
      return [
        {
          es: "Los frenos del montacargas están fallando. Ayer se fue contra la fila de tarimas y casi le pega a alguien.",
          en: "The forklift brakes are slipping. Yesterday it rolled into the pallet line and almost hit someone.",
        },
      ]
    default:
      return [{ es: "El descanso de la tarde fue de 5 minutos, no de 10.", en: "The afternoon rest break was 5 minutes, not 10." }]
  }
}

export type ConcernDetail = Concern & {
  topic: Topic
  /** the exchange behind the concern, one per person who raised it */
  threads: Thread[]
  /** a manager the replies name; the concern goes to the owner instead */
  namesManager?: string
  /** who the concern went to */
  sentTo: string
  /** when it was marked addressed, as a time of day */
  addressedAt?: string
  /** who wrote the note that marked it addressed (team.ts) */
  addressedBy?: string
  /** when the reply that raised it came in: 6:00 PM on payday, or later for a late reply */
  receivedOn: string
  receivedAt: string
}

// ---- building it all ----------------------------------------------------------

const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
const clock = (minutesAfter4pm: number) => {
  const total = 16 * 60 + minutesAfter4pm
  const h = Math.floor(total / 60)
  return `${h > 12 ? h - 12 : h}:${String(total % 60).padStart(2, "0")} PM`
}

/** The reply that signals a problem, for the people who raised a concern. */
const concerningReply = (t: Topic): Reply => (t === "safety" || t === "respect" ? "1" : "2")
/** An everyday reply: all fine, and a 3, 4 or 5 for the rating. */
const fineReply = (t: Topic, seed: number): Reply =>
  t === "safety" || t === "respect" ? "2" : t === "satisfaction" ? (["5", "4", "4", "5", "3"] as const)[seed % 5] : "1"

export function buildRecordData(roster: State) {
  // people removed from the roster keep their past check-ins (consent.ts)
  const state = withRemoved(roster)
  const { profile, workers, addressed = {} } = state
  const { paydays, concerns } = buildHistory(state)
  const managers = new Set(workers.map((w) => w.manager).filter(Boolean))
  const person = (w: Worker): Person => ({ name: w.name, language: w.language, location: w.location, manager: w.manager })

  // who raised each concern: people who manage no one, Spanish speakers first
  const raisedBy = new Map<string, { worker: Person; said: Line }[]>()
  concerns.forEach((c, ci) => {
    const here = workers.filter((w) => w.location === c.where)
    const crew = here
      .filter((w) => !managers.has(w.name))
      .sort((a, b) => Number(isSpanish(b.language)) - Number(isSpanish(a.language)))
    const pool = crew.length ? crew : here
    const manager = pool[0]?.manager || "the crew lead"
    const words = concernWords(c, manager)
    raisedBy.set(
      c.id,
      pool.length
        ? words.map((said, i) => ({ worker: person(pool[(ci + i) % pool.length]), said }))
        : []
    )
  })

  // every person's check-in, every payday
  const checkins: Checkin[] = []
  paydays.forEach((p, i) => {
    const raisedHere = concerns.filter((c) => c.raised === p.iso)
    // the oldest sample payday is the check-in's first, so the plan counts from there
    const topics = questionsFor(paydays.length - 1 - i)
    // a concern always answers a question asked that payday; the sample is laid
    // out so this holds, but keep it true if the history changes
    for (const t of new Set(raisedHere.map(concernTopic)))
      if (!topics.includes(t)) topics[topics.length - 1] = t
    const reporters = new Map<string, { topic: Topic; said: Line; late?: { on: string; at: string } }>()
    for (const c of raisedHere)
      for (const r of raisedBy.get(c.id) ?? [])
        reporters.set(r.worker.name, { topic: concernTopic(c), said: r.said, late: c.late })

    p.byLocation.forEach((loc, li) => {
      const here = workers.filter((w) => w.location === loc.name)
      const candidates = here.filter((w) => !reporters.has(w.name))
      const quietCount = Math.min(loc.total - loc.answered, candidates.length)
      const start = (i * 3 + li) % Math.max(candidates.length, 1)
      const quiet = new Set(
        Array.from({ length: quietCount }, (_, k) => candidates[(start + k) % candidates.length].name)
      )
      for (const w of here) {
        const answered = !quiet.has(w.name)
        const mine = reporters.get(w.name)
        let minute = 3 + (hash(w.name + p.iso) % 150)
        const answers: Answer[] = topics.map((topic, k) => {
          minute += 1 + (hash(w.name + p.iso + k) % 3)
          const time = clock(minute)
          if (mine?.topic === topic)
            return {
              topic,
              reply: concerningReply(topic),
              said: mine.said,
              time: mine.late?.at ?? time,
              ...(mine.late && { on: mine.late.on }),
            }
          // now and then someone leaves a later question unanswered
          if (k > 0 && hash(w.name + p.iso + topic) % 11 === 0) return { topic, reply: null }
          return { topic, reply: fineReply(topic, hash(w.name + p.iso)), time }
        })
        checkins.push({ payday: p.iso, worker: person(w), answered, answers })
      }
    })
  })

  const details = concerns.map((c, ci): ConcernDetail => {
    const topic = concernTopic(c)
    const threads = (raisedBy.get(c.id) ?? []).map((r) => {
      const ck = checkins.find((x) => x.payday === c.raised && x.worker.name === r.worker.name)
      return ck ? checkinThread(ck, profile.name, topic) : { worker: r.worker, messages: [] }
    })
    const manager = raisedBy.get(c.id)?.[0]?.worker.manager
    const namesManager = NAMES_MANAGER.has(c.id) && manager && managers.has(manager) ? manager : undefined
    return {
      ...c,
      ...concernText(c, addressed[c.id]?.note),
      topic,
      threads,
      namesManager,
      receivedOn: c.late?.on ?? c.raised,
      receivedAt: c.late?.at ?? "6:00 PM",
      sentTo: sentToNames(state, { where: c.where, namesManager, raisedBy: threads.map((t) => t.worker.name) }),
      addressedBy: c.addressedOn ? noteAuthor(state, c.id) : undefined,
      addressedAt: c.addressedOn
        ? (addressed[c.id]?.at ??
          (c.addressedOn === c.raised
            ? `7:${String(10 + ci * 7).padStart(2, "0")} PM`
            : `${9 + (ci % 3)}:${String(10 + ci * 7).padStart(2, "0")} AM`))
        : undefined,
    }
  })

  // only the check-ins people said yes to and got (consent.ts)
  return applyConsent(roster, { paydays, concerns: details, checkins })
}

/** Kept for the callers that only need concerns. */
export const buildDetails = (state: State) => buildRecordData(state)

// ---- the ledger ---------------------------------------------------------------

/** alert: an urgent alert sent; reminder: a reminder that a concern is still open (alerts.ts) */
export type EntryKind = "check-in" | "raised" | "routed" | "alert" | "reminder" | "addressed" | "exported" | "consent" | "payroll"

export type Entry = Partial<Pick<ConsentEntry, "person" | "consent" | "people">> & {
  /** in the order written, starting at 1; never reused */
  no: number
  date: string
  time: string
  kind: EntryKind
  title: string
  detail: string
  by: string
  where?: string
  concernId?: string
  /** for a check-in entry, the payday it belongs to */
  payday?: string
  /** for an export, the statement it was (its key, see _lib/statement.ts) */
  statement?: string
  /** for an alert or a reminder: who it went to, and how, in one line */
  to?: string
}

const entryLabel: Record<EntryKind, Line> = {
  "check-in": { en: "Check-in sent", es: "Check-in enviado" },
  raised: { en: "Concern raised", es: "Inquietud recibida" },
  routed: { en: "Routed", es: "Redirigida" },
  alert: { en: "Urgent alert sent", es: "Aviso urgente enviado" },
  reminder: { en: "Reminder sent", es: "Recordatorio enviado" },
  addressed: { en: "Addressed", es: "Atendida" },
  exported: { en: "Exported", es: "Exportado" },
  consent: { en: "Consent", es: "Consentimiento" },
  payroll: { en: "Payroll", es: "Nómina" },
}
export const kindLabel = (k: EntryKind) => tr(entryLabel[k].en, entryLabel[k].es)

/** Every check-in, concern, routing and note, oldest first, numbered as written. */
export function buildLedger(state: State) {
  const { paydays, concerns, checkins } = buildRecordData(state)
  const owner = state.profile.contactName
  const raw: Omit<Entry, "no">[] = []

  for (const p of [...paydays].reverse()) {
    raw.push({
      date: p.iso,
      time: "4:00 PM",
      kind: "check-in",
      title: tr(`Payday check-in to ${p.total} workers`, `Check-in de día de pago a ${p.total} trabajadores`),
      detail: tr(
        `${p.answered} of ${p.total} answered. Every reply is kept as sent.`,
        `Respondieron ${p.answered} de ${p.total}. Cada respuesta se guarda tal como se envió.`
      ),
      by: "FairShift",
      payday: p.iso,
    })
    for (const c of concerns.filter((x) => x.raised === p.iso)) {
      const people = c.threads.map((t) => t.worker.name).join(tr(" and ", " y "))
      raw.push({
        date: c.receivedOn,
        time: c.receivedAt,
        kind: "raised",
        title: c.what,
        detail: tr(
          `Raised by ${people}, in reply to the ${topicName(c.topic).toLowerCase()} question.`,
          `La planteó ${people}, al responder la pregunta sobre ${topicName(c.topic).toLowerCase()}.`
        ),
        by: "FairShift",
        where: c.where,
        concernId: c.id,
      })
      if (c.namesManager)
        raw.push({
          date: c.receivedOn,
          time: c.receivedAt,
          kind: "routed",
          title: c.what,
          detail: tr(
            `A reply names ${c.namesManager}, so this went to ${c.sentTo} and not to ${first(c.namesManager)}.`,
            `Una respuesta menciona a ${c.namesManager}, así que esto fue a ${c.sentTo} y no a ${first(c.namesManager)}.`
          ),
          by: "FairShift",
          where: c.where,
          concernId: c.id,
        })
    }
  }
  // urgent alerts and reminders, as sent: they stop when a concern is addressed
  for (const c of concerns) raw.push(...messageEntries(state, c))
  for (const c of concerns)
    if (c.addressedOn)
      raw.push({
        date: c.addressedOn,
        time: c.addressedAt ?? "9:00 AM",
        kind: "addressed",
        title: c.what,
        detail: c.did,
        by: c.addressedBy ?? owner,
        where: c.where,
        concernId: c.id,
      })
  // invites, opt-ins, STOP, HELP, failed numbers, removals (consent.ts)
  raw.push(...consentEntries(state))

  // a statement or the record downloaded: exports are part of the audit trail
  for (const x of state.exports ?? [])
    raw.push({
      date: x.on,
      time: x.at,
      kind: "exported",
      title: x.title,
      detail: tr(
        `Statement ${x.number} downloaded as ${x.format.toUpperCase()}.`,
        `Informe ${x.number} descargado en ${x.format.toUpperCase()}.`
      ),
      by: x.by,
      where: x.location || undefined,
      statement: x.statement,
    })

  // payroll connected, synced with changes, disconnected (payroll.ts)
  for (const x of payrollEntries(state)) raw.push({ ...x, kind: "payroll" })

  const minutes = (t: string) => {
    const [, h, m, ap] = t.match(/(\d+):(\d+) (AM|PM)/) ?? ["", "0", "0", "AM"]
    return ((+h % 12) + (ap === "PM" ? 12 : 0)) * 60 + +m
  }
  const order: EntryKind[] = ["check-in", "raised", "routed", "alert", "reminder", "addressed", "exported", "payroll", "consent"]
  const sorted = raw.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      minutes(a.time) - minutes(b.time) ||
      order.indexOf(a.kind) - order.indexOf(b.kind)
  )
  const entries: Entry[] = sorted.map((e, i) => ({ ...e, no: i + 1 }))
  const replies = checkins.filter((c) => c.answered).reduce((n, c) => n + c.answers.filter((a) => a.reply).length, 0)
  return {
    entries,
    concerns,
    paydays,
    checkins,
    replies,
    since: paydays[paydays.length - 1]?.iso ?? todayISO(),
  }
}

export const entryNo = (n: number) => String(n).padStart(4, "0")

// ---- export -------------------------------------------------------------------

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

/**
 * The whole record as a CSV: the ledger entries, then every reply to every
 * check-in, each under the number of the check-in it answered.
 */
export function recordCsv(state: State) {
  const { entries, checkins } = buildLedger(state)
  const head = [
    tr("Entry", "Entrada"), tr("Date", "Fecha"), tr("Time", "Hora"), tr("Type", "Tipo"), tr("Subject", "Asunto"),
    tr("Location", "Lugar"), tr("By", "Por"), tr("As written", "Tal como se escribió"), tr("In English", "En inglés"),
  ]
  const reply = tr("Reply", "Respuesta")
  const rows: string[][] = entries.map((e) => [
    entryNo(e.no), e.date, e.time, kindLabel(e.kind), e.title, e.where ?? "", e.by, e.detail, "",
  ])
  for (const e of entries.filter((x) => x.kind === "check-in")) {
    let n = 0
    for (const c of checkins.filter((x) => x.payday === e.payday)) {
      const es = isSpanish(c.worker.language)
      if (!c.answered) {
        rows.push([`${entryNo(e.no)}.${String(++n).padStart(2, "0")}`, e.date, "", reply, tr("Payday check-in", "Check-in de día de pago"), c.worker.location, c.worker.name, tr("No reply", "Sin respuesta"), "No reply"])
        continue
      }
      c.answers.forEach((a, k) => {
        const q = tr(`Q${k + 1}: ${ASK[a.topic].en}`, `P${k + 1}: ${ASK[a.topic].es}`)
        const sent = a.reply ?? tr("No answer", "Sin contestar")
        const english = a.reply ? replyWord(a.topic, a.reply, "en") : "No answer"
        rows.push([`${entryNo(e.no)}.${String(++n).padStart(2, "0")}`, e.date, a.time ?? "", reply, q, c.worker.location, c.worker.name, sent, english])
        if (a.said)
          rows.push([`${entryNo(e.no)}.${String(++n).padStart(2, "0")}`, e.date, a.time ?? "", reply, `${q} ${tr("(what happened)", "(qué pasó)")}`, c.worker.location, c.worker.name, es ? a.said.es : a.said.en, a.said.en])
      })
    }
  }
  return [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\n")
}

export function downloadRecord(state: State) {
  const slug = state.profile.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "fairshift"
  const name = `${slug}-${tr("record", "registro")}-${todayISO()}.csv`
  const blob = new Blob(["﻿" + recordCsv(state)], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return name
}

export const sinceLine = (iso: string) => `Kept since ${formatDate(iso, "short")}`
