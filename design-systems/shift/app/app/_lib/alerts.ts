// What FairShift sends the business about a concern, in one place:
//
// - Urgent alerts (PRD R7): which concerns are urgent and why, as rules anyone
//   can read. An urgent concern is alerted within the hour, at any time of day,
//   to the people who get concern alerts for its location and to every owner
//   who may see it. The usual routing still holds (team.ts): never to a
//   manager it names, and to no location manager when it names a manager.
// - Reminders while a concern stays open: at 24, 48 and 72 hours, at a week,
//   then every month, until someone marks it addressed. They go to whoever got
//   the concern and can act on it; from 72 hours every owner is copied, and
//   from a week every admin too, whatever their settings.
// - The words of each, as a text message and as an email, in the recipient's
//   language. A text never carries the worker's words; an email may show a
//   short excerpt, since it only goes to people allowed to see the concern.
//
// The ledger (ledger.ts) turns what was sent into "Urgent alert sent" and
// "Reminder sent" entries, so the record, the statements and the CSV show them.
import { toISO } from "./data"
import { tr, type Lang } from "./i18n"
import type { ConcernDetail, Entry } from "./ledger"
import type { Topic } from "./questions"
import type { State } from "./store"
import {
  activeMembers,
  concernRecipients,
  displayName,
  joinNames,
  maySee,
  teamOf,
  type Member,
} from "./team"

type Pair = { en: string; es: string }
const pick = (p: Pair, lang: Lang) => p[lang]

// ---- which concerns are urgent ---------------------------------------------------

export type UrgentKind = "safety" | "harassment" | "final-pay"

export type UrgentRule = {
  kind: UrgentKind
  /** a yes (or no, for the rating) to this question */
  topic?: Topic
  /** or these words in what they wrote, in English or Spanish */
  words?: RegExp
  why: Pair
  /** a few of the words, for the rule as the screen states it */
  examples?: Pair
}

const SAFETY_WORDS =
  /(injur|\bhurt|bleed|\bfell\b|fall(ing)? off|(almost|nearly) (hit|fell|crushed)|unsafe|danger|\bfire\b|smoke|chemical|faint|passed out|heat ?stroke|herid|lastim|sangr|se cay|ca[ií]da|casi (le|me|nos) peg|casi atropell|peligr|fuego|humo|qu[ií]mic|desmay|golpe de calor)/i
const HARASS_WORDS =
  /(harass|threat|touch(ed|es|ing) me|grabb?ed me|hit me|pushed me|sexual|acos|amenaz|me toc[oó]|me agarr[oó]|me peg[oó]|me empuj[oó])/i
const FINAL_PAY_WORDS =
  /(final (pay|check|paycheck)|last (pay)?check|\bfired\b|let me go|laid off|\bquit\b|(didn'?t|haven'?t|never) (get |been )?paid|[uú]ltimo cheque|me despidieron|renunci|no me (han )?pagad|no me pagaron)/i

/** Checked in order; the first that fits names the reason. */
export const URGENT_RULES: UrgentRule[] = [
  {
    kind: "safety",
    topic: "safety",
    why: { en: "A yes to the safety question", es: "Un sí a la pregunta de seguridad" },
  },
  {
    kind: "harassment",
    topic: "respect",
    why: { en: "A yes to the respect question", es: "Un sí a la pregunta de respeto" },
  },
  {
    kind: "safety",
    words: SAFETY_WORDS,
    why: { en: "Words about danger or an injury", es: "Palabras sobre peligro o una lesión" },
    examples: { en: "hurt, fell, bleeding, almost hit, fire, chemical", es: "lastimado, se cayó, sangre, casi le pega, fuego, químico" },
  },
  {
    kind: "harassment",
    words: HARASS_WORDS,
    why: { en: "Words about harassment or threats", es: "Palabras sobre acoso o amenazas" },
    examples: { en: "harassed, threatened, touched me, grabbed me", es: "acoso, amenazó, me tocó, me agarró" },
  },
  {
    kind: "final-pay",
    words: FINAL_PAY_WORDS,
    why: {
      en: "Words about final pay or wages not paid, which can have a deadline",
      es: "Palabras sobre el pago final o salarios no pagados, que pueden tener un plazo",
    },
    examples: { en: "fired, quit, last check, never got paid", es: "me despidieron, renuncié, último cheque, no me pagaron" },
  },
]

export type Urgency = { kind: UrgentKind; rule: UrgentRule }

/** Whether a concern is urgent, and the rule that says so; null when it isn't. */
export function urgencyOf(c: Pick<ConcernDetail, "topic" | "threads">): Urgency | null {
  const words = c.threads
    .flatMap((t) => t.messages)
    .filter((m) => m.from === "worker" && m.text.length > 3)
    .flatMap((m) => [m.text, m.alt ?? ""])
    .join(" \n ")
  for (const rule of URGENT_RULES) {
    if (rule.topic ? rule.topic === c.topic : rule.words?.test(words)) return { kind: rule.kind, rule }
  }
  return null
}

const URGENT_NAME: Record<UrgentKind, Pair> = {
  safety: { en: "safety", es: "seguridad" },
  harassment: { en: "harassment", es: "acoso" },
  "final-pay": { en: "final pay", es: "pago final" },
}
/** "Urgent: safety", in the given language (the interface's by default). */
export const urgentLabel = (k: UrgentKind, lang?: Lang) =>
  lang
    ? lang === "es"
      ? `Urgente: ${URGENT_NAME[k].es}`
      : `Urgent: ${URGENT_NAME[k].en}`
    : tr(`Urgent: ${URGENT_NAME[k].en}`, `Urgente: ${URGENT_NAME[k].es}`)

export const urgentWhy = (u: Urgency, lang?: Lang) =>
  lang ? pick(u.rule.why, lang) : tr(u.rule.why.en, u.rule.why.es)

// ---- times ------------------------------------------------------------------------

/** A date (yyyy-mm-dd) and a time of day ("6:07 PM"), as the record writes them. */
export type Stamp = { on: string; at: string }

const pad = (n: number) => String(n).padStart(2, "0")
export function minutesOf(at: string) {
  const m = at.match(/(\d+):(\d+)\s*(AM|PM)/i)
  if (!m) return 9 * 60
  return ((+m[1] % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0)) * 60 + +m[2]
}
export function toDate(s: Stamp) {
  const [y, mo, d] = s.on.split("-").map(Number)
  const mins = minutesOf(s.at)
  return new Date(y, mo - 1, d, Math.floor(mins / 60), mins % 60)
}
const clock = (d: Date) =>
  `${d.getHours() % 12 || 12}:${pad(d.getMinutes())} ${d.getHours() < 12 ? "AM" : "PM"}`
export const toStamp = (d: Date): Stamp => ({ on: toISO(d), at: clock(d) })

const HOUR = 60 * 60 * 1000

/** Texts and emails don't go out at night: a reminder due 9 PM to 8 AM waits for 8 AM. */
export const QUIET = { from: 21, to: 8 }
function afterQuiet(d: Date) {
  const h = d.getHours()
  if (h >= QUIET.from) {
    const next = new Date(d)
    next.setDate(next.getDate() + 1)
    next.setHours(QUIET.to, 0, 0, 0)
    return next
  }
  if (h < QUIET.to) {
    const next = new Date(d)
    next.setHours(QUIET.to, 0, 0, 0)
    return next
  }
  return d
}

const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

// ---- the reminder steps -------------------------------------------------------------

/** 24, 48 and 72 hours, a week, then a month, two months, and so on. */
const FIXED = [24, 48, 72, 168]
export const STEP_COUNT_SHOWN = 5
export const stepHours = (n: number) => (n < FIXED.length ? FIXED[n] : 30 * 24 * (n - FIXED.length + 1))
const monthsAt = (n: number) => n - FIXED.length + 1

/** "24h", "1 week", "2 months". */
export function stepName(n: number, lang?: Lang) {
  const l = lang ?? (tr("en", "es") as Lang)
  if (n < 3) return l === "es" ? `${FIXED[n]} h` : `${FIXED[n]}h`
  if (n === 3) return l === "es" ? "1 semana" : "1 week"
  const m = monthsAt(n)
  return l === "es" ? (m === 1 ? "1 mes" : `${m} meses`) : m === 1 ? "1 month" : `${m} months`
}

/** How long it has been open at that step, in a sentence: "24 hours", "2 days", "a week". */
export function openForStep(n: number, lang: Lang) {
  const es = lang === "es"
  if (n === 0) return es ? "24 horas" : "24 hours"
  if (n === 1) return es ? "2 días" : "2 days"
  if (n === 2) return es ? "3 días" : "3 days"
  if (n === 3) return es ? "una semana" : "a week"
  const m = monthsAt(n)
  return es ? (m === 1 ? "un mes" : `${m} meses`) : m === 1 ? "a month" : `${m} months`
}

/** "Open 3 hours", "Open 6 days", in the interface language. */
export function ageLine(hours: number) {
  if (hours < 1) return tr("Open under an hour", "Abierta hace menos de una hora")
  if (hours < 24) {
    const h = Math.floor(hours)
    return tr(`Open ${h} ${h === 1 ? "hour" : "hours"}`, `Abierta hace ${h} ${h === 1 ? "hora" : "horas"}`)
  }
  const d = Math.floor(hours / 24)
  if (d < 14) return tr(`Open ${d} ${d === 1 ? "day" : "days"}`, `Abierta hace ${d} ${d === 1 ? "día" : "días"}`)
  if (d < 60) {
    const w = Math.floor(d / 7)
    return tr(`Open ${w} weeks`, `Abierta hace ${w} semanas`)
  }
  const m = Math.floor(d / 30)
  return tr(`Open ${m} months`, `Abierta hace ${m} meses`)
}

// ---- who gets them -----------------------------------------------------------------

export type Channel = "text" | "email"
export type Recipient = {
  member: Member
  channels: Channel[]
  lang: Lang
  /** alerts: by their own settings; owner or admin: copied as the concern ages or is urgent */
  why: "alerts" | "owner" | "admin"
}

const facts = (c: ConcernDetail) => ({
  where: c.where,
  namesManager: c.namesManager,
  raisedBy: c.threads.map((t) => t.worker.name),
})
const own = (m: Member): Channel[] =>
  m.notify.concerns
    ? ([m.notify.text && m.mobile && "text", m.notify.email && m.email && "email"].filter(Boolean) as Channel[])
    : []
/** someone copied without alerts on: one channel, the one asked for if they have it */
const reach = (m: Member, prefer: Channel): Channel[] =>
  prefer === "text"
    ? m.mobile
      ? ["text"]
      : m.email
        ? ["email"]
        : []
    : m.email
      ? ["email"]
      : m.mobile
        ? ["text"]
        : []
const recipient = (m: Member, why: Recipient["why"], prefer: Channel): Recipient => {
  const mine = own(m)
  return { member: m, channels: mine.length ? mine : reach(m, prefer), lang: m.lang ?? "en", why }
}
export const remindersOn = (m: Member) => m.notify.concerns && m.notify.reminders !== false

/** Who gets the urgent alert: the people alerts reach, and every owner who may see it. */
export function alertRecipients(state: State, c: ConcernDetail): Recipient[] {
  const f = facts(c)
  const base = concernRecipients(state, f).map((m) => recipient(m, "alerts", "email"))
  const owners = activeMembers(teamOf(state))
    .filter((m) => m.role === "owner" && maySee(state, m, f) && !base.some((r) => r.member.id === m.id))
    .map((m) => recipient(m, "owner", "text"))
  return [...base, ...owners].filter((r) => r.channels.length)
}

/**
 * Who gets reminder step n: the people the concern went to who can act on it
 * (viewers can't mark it addressed) and keep reminders on; from 72 hours
 * every owner who may see it; from a week every admin too.
 */
export function reminderRecipients(state: State, c: ConcernDetail, n: number): Recipient[] {
  const f = facts(c)
  const team = teamOf(state)
  const list = concernRecipients(state, f)
    .filter((m) => m.role !== "viewer" && remindersOn(m))
    .map((m) => recipient(m, "alerts", "email"))
  const add = (role: "owner" | "admin") =>
    activeMembers(team)
      .filter((m) => m.role === role && maySee(state, m, f) && !list.some((r) => r.member.id === m.id))
      .forEach((m) => list.push(recipient(m, role, "email")))
  if (n >= 2) add("owner")
  if (n >= 3) add("admin")
  // never to nobody: the owners who may see it, or the main owner
  if (!list.length) add("owner")
  if (!list.length) {
    const main = team.members.find((m) => m.id === team.primaryId)
    if (main) list.push(recipient(main, "owner", "email"))
  }
  return list.filter((r) => r.channels.length)
}

/** "Elena Marsh by text and email, Rachel Torres by email", in the interface language. */
export function recipientsLine(rs: Recipient[]) {
  const way = (c: Channel) => (c === "text" ? tr("text", "texto") : tr("email", "correo"))
  return joinNames(
    rs.map((r) => `${displayName(r.member)} ${tr("by", "por")} ${joinNames(r.channels.map(way))}`)
  )
}

// ---- what was sent for a concern, and what's next ----------------------------------

export type Sent = { step: number; at: Stamp; to: Recipient[] }

export type ConcernMessages = {
  urgent: Urgency | null
  /** when the reply that raised it came in */
  received: Stamp
  /** the urgent alert, when there was one */
  alert?: { at: Stamp; to: Recipient[] }
  /** reminders sent, oldest first; none after it was addressed */
  reminders: Sent[]
  /** the next reminder, while it is open */
  next?: { step: number; at: Stamp }
  /** open this long (to now, or to when it was addressed) */
  hours: number
}

export function concernMessages(state: State, c: ConcernDetail, now = Date.now()): ConcernMessages {
  const urgent = urgencyOf(c)
  const received: Stamp = { on: c.receivedOn, at: c.receivedAt }
  const start = toDate(received).getTime()
  const end = c.addressedOn
    ? toDate({ on: c.addressedOn, at: c.addressedAt ?? "9:00 AM" }).getTime()
    : now
  // within the hour: a few minutes for the reply to be read and routed
  const alertAt = start + (6 + (hash(c.id) % 24)) * 60 * 1000
  const alert =
    urgent && alertAt <= end ? { at: toStamp(new Date(alertAt)), to: alertRecipients(state, c) } : undefined
  const reminders: Sent[] = []
  let n = 0
  for (; n < 60; n++) {
    const at = afterQuiet(new Date(start + stepHours(n) * HOUR))
    if (at.getTime() > end) break
    reminders.push({ step: n, at: toStamp(at), to: reminderRecipients(state, c, n) })
  }
  const next = c.addressedOn
    ? undefined
    : { step: n, at: toStamp(afterQuiet(new Date(start + stepHours(n) * HOUR))) }
  return { urgent, received, alert, reminders, next, hours: Math.max(0, (end - start) / HOUR) }
}

/** "Urgent alert sent" and "Reminder sent" entries for the record (ledger.ts numbers them). */
export function messageEntries(state: State, c: ConcernDetail): Omit<Entry, "no">[] {
  const m = concernMessages(state, c)
  const out: Omit<Entry, "no">[] = []
  if (m.alert && m.urgent) {
    const to = recipientsLine(m.alert.to)
    out.push({
      date: m.alert.at.on,
      time: m.alert.at.at,
      kind: "alert",
      title: c.what,
      detail: tr(
        `${urgentLabel(m.urgent.kind)}. ${urgentWhy(m.urgent)}. Sent within the hour to ${to}.`,
        `${urgentLabel(m.urgent.kind)}. ${urgentWhy(m.urgent)}. Enviado en menos de una hora a ${to}.`
      ),
      by: "FairShift",
      where: c.where,
      concernId: c.id,
      to,
    })
  }
  for (const r of m.reminders) {
    const to = recipientsLine(r.to)
    const copied = r.to.some((x) => x.why !== "alerts")
    out.push({
      date: r.at.on,
      time: r.at.at,
      kind: "reminder",
      title: c.what,
      detail:
        tr(
          `${stepName(r.step, "en")} reminder: open ${openForStep(r.step, "en")}. Sent to ${to}.`,
          `Recordatorio de ${stepName(r.step, "es")}: abierta hace ${openForStep(r.step, "es")}. Enviado a ${to}.`
        ) +
        (copied
          ? r.step >= 3
            ? tr(" Owners and admins are copied from a week.", " Desde una semana se copia a dueños y administradores.")
            : tr(" Owners are copied from 72 hours.", " Desde las 72 horas se copia a los dueños.")
          : ""),
      by: "FairShift",
      where: c.where,
      concernId: c.id,
      to,
    })
  }
  return out
}

/** "Reminder sent at 24h, 48h and 72h. Next on Dec 10." for an open concern. */
export function scheduleLine(m: ConcernMessages, fmt: (iso: string) => string) {
  const sent = m.reminders.map((r) => stepName(r.step))
  const next = m.next
  const nextLine = next
    ? tr(
        ` Next on ${fmt(next.at.on)}, at ${stepName(next.step, "en")}.`,
        ` El próximo, el ${fmt(next.at.on)} (${stepName(next.step, "es")}).`
      )
    : ""
  if (!sent.length)
    return next
      ? tr(
          `No reminder yet. The first goes out at 24h, on ${fmt(next.at.on)}, ${next.at.at}.`,
          `Aún no hay recordatorios. El primero sale a las 24 h, el ${fmt(next.at.on)}, ${next.at.at}.`
        )
      : ""
  return (
    tr(
      `Reminder sent at ${joinNames(sent)}.`,
      `${sent.length === 1 ? "Recordatorio enviado" : "Recordatorios enviados"}: ${joinNames(sent)}.`
    ) + nextLine
  )
}

// ---- the words ---------------------------------------------------------------------

const NOUN: Record<Topic, Pair> = {
  breaks: { en: "breaks concern", es: "inquietud sobre descansos" },
  pay: { en: "pay concern", es: "inquietud de pago" },
  safety: { en: "safety concern", es: "inquietud de seguridad" },
  respect: { en: "respect concern", es: "inquietud sobre respeto" },
  workspace: { en: "workspace concern", es: "inquietud sobre el área de trabajo" },
  satisfaction: { en: "concern", es: "inquietud" },
}
/** "a safety concern", "una inquietud de seguridad": the topic only, never their words. */
export const topicPhrase = (t: Topic, lang: Lang) =>
  lang === "es" ? `una ${NOUN[t].es}` : `a ${NOUN[t].en}`

export type MessageKind = { type: "alert" } | { type: "reminder"; step: number }

export type MessageInput = {
  kind: MessageKind
  lang: Lang
  business: string
  location: string
  topic: Topic
  /** the concern's summary in `lang` (for the email only) */
  what: string
  /** a short excerpt of what was written, in `lang` (email only); never in a text */
  excerpt?: string
  urgent?: Urgency | null
  received: Stamp
  concernId: string
  why?: Recipient["why"]
}

export type EmailContent = {
  from: string
  subject: string
  preheader: string
  heading: string
  body: string[]
  facts: [string, string][]
  excerptLabel: string
  excerpt?: string
  excerptNote: string
  button: string
  markLabel: string
  markHint: string
  link: string
  noteLink: string
  footer: string[]
}

/** The made-up links in a message: the concern, and its note field. */
export function concernLinks(id: string) {
  const code = hash(id).toString(36).slice(0, 6).toUpperCase()
  return { link: `fairshift.example/c/${code}`, noteLink: `fairshift.example/c/${code}/note` }
}

const dateIn = (iso: string, lang: Lang) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(lang === "es" ? "es-US" : "en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  })
}

/** A short excerpt: the first ~90 characters, cut at a word. */
export function shortExcerpt(text: string) {
  if (text.length <= 90) return text
  return `${text.slice(0, 90).replace(/\s+\S*$/, "")}…`
}

/** The text message and the email for one message about one concern. */
export function composeMessage(i: MessageInput): { text: string; email: EmailContent } {
  const es = i.lang === "es"
  const L = (en: string, esText: string) => (es ? esText : en)
  const { link, noteLink } = concernLinks(i.concernId)
  const phrase = topicPhrase(i.topic, i.lang)
  const noun = es ? NOUN[i.topic].es : NOUN[i.topic].en
  const where = `${i.location}, ${i.business}`
  const links = L(`Open: ${link} Mark addressed: ${noteLink}`, `Ábrela: ${link} Marcar atendida: ${noteLink}`)
  const k = i.kind
  const step = k.type === "reminder" ? k.step : -1
  const months = step >= 4 ? monthsAt(step) : 0
  const openFor = step >= 0 ? openForStep(step, i.lang) : ""

  // ---- the text
  let text: string
  if (k.type === "alert")
    text = L(
      `FairShift urgent alert: ${phrase} at ${where}. It came in at ${i.received.at}. Please look at it today. ${links}`,
      `Aviso urgente de FairShift: ${phrase} en ${where}. Llegó a las ${i.received.at}. Revísala hoy, por favor. ${links}`
    )
  else if (step === 0)
    text = L(
      `FairShift reminder: ${phrase} at ${where} has been open 24 hours. ${links}`,
      `Recordatorio de FairShift: ${phrase} en ${where} lleva 24 horas abierta. ${links}`
    )
  else if (step === 1)
    text = L(
      `FairShift: ${phrase} at ${where} is still open after 2 days. ${links}`,
      `FairShift: ${phrase} en ${where} sigue abierta después de 2 días. ${links}`
    )
  else if (step === 2)
    text = L(
      `FairShift: ${phrase} at ${where} has been open 3 days. Owners now get these reminders too. ${links}`,
      `FairShift: ${phrase} en ${where} lleva 3 días abierta. Desde ahora los dueños también reciben estos recordatorios. ${links}`
    )
  else if (step === 3)
    text = L(
      `FairShift: ${phrase} at ${where} has been open a week. ${links}`,
      `FairShift: ${phrase} en ${where} lleva una semana abierta. ${links}`
    )
  else
    text = L(
      `FairShift: ${phrase} at ${where} has been open ${openFor}. We'll remind you monthly until it's addressed. ${links}`,
      `FairShift: ${phrase} en ${where} lleva ${openFor} abierta. Te lo recordaremos cada mes hasta que se atienda. ${links}`
    )

  // ---- the email
  const why = i.urgent ? pick(i.urgent.rule.why, i.lang).toLowerCase() : ""
  const subject =
    k.type === "alert"
      ? L(`Urgent: ${noun} at ${i.location}`, `Urgente: ${noun} en ${i.location}`)
      : L(`Open ${openFor}: ${noun} at ${i.location}`, `Abierta hace ${openFor}: ${noun} en ${i.location}`)
  const heading =
    k.type === "alert"
      ? L(`An urgent ${noun} came in at ${i.location}.`, `Llegó una ${noun} urgente en ${i.location}.`)
      : L(
          `${phrase[0].toUpperCase()}${phrase.slice(1)} at ${i.location} has been open ${openFor}.`,
          `${phrase[0].toUpperCase()}${phrase.slice(1)} en ${i.location} lleva ${openFor} abierta.`
        )
  const body =
    k.type === "alert"
      ? [
          L(
            `We treat ${why} as urgent, so this alert goes out within the hour, at any time of day. Please look at it today.`,
            `Tratamos como urgente ${why}, así que este aviso sale en menos de una hora, a cualquier hora. Revísala hoy, por favor.`
          ),
        ]
      : step === 0
        ? [
            L(
              "A reminder in case it slipped by. When it’s taken care of, mark it addressed with a short note, and the reminders stop.",
              "Un recordatorio por si se te pasó. Cuando esté resuelta, márcala como atendida con una nota corta y los recordatorios se detienen."
            ),
          ]
        : step === 1
          ? [
              L(
                "It’s still open after two days. A short note on what you did, or what’s planned, is enough to mark it addressed.",
                "Sigue abierta después de dos días. Basta una nota corta sobre lo que hiciste, o lo que vas a hacer, para marcarla como atendida."
              ),
            ]
          : step === 2
            ? [
                L(
                  "It’s been three days, so from this reminder on, every owner gets a copy.",
                  "Ya pasaron tres días, así que desde este recordatorio todos los dueños reciben una copia."
                ),
              ]
            : step === 3
              ? [
                  L(
                    "It’s been a week. Owners and admins now get these reminders, and it shows as open on this pay period’s statement.",
                    "Ya pasó una semana. Los dueños y administradores ahora reciben estos recordatorios, y aparece como abierta en el informe de este periodo de pago."
                  ),
                ]
              : [
                  L(
                    `It’s been ${months === 1 ? "a month" : `${months} months`}. We’ll keep reminding you once a month until it’s marked addressed.`,
                    `${months === 1 ? "Ya pasó un mes" : `Ya pasaron ${months} meses`}. Te lo seguiremos recordando una vez al mes hasta que se marque como atendida.`
                  ),
                ]
  const facts: [string, string][] = [
    [L("Business", "Negocio"), i.business],
    [L("Location", "Lugar"), i.location],
    [L("Concern", "Inquietud"), i.what],
    [L("Came in", "Llegó"), `${dateIn(i.received.on, i.lang)}, ${i.received.at}`],
    [L("Open for", "Abierta hace"), k.type === "alert" ? L("Under an hour", "Menos de una hora") : openFor],
    ...(i.urgent
      ? ([[L("Why urgent", "Por qué es urgente"), pick(i.urgent.rule.why, i.lang)]] as [string, string][])
      : []),
  ]
  const whyLine =
    i.why === "owner"
      ? k.type === "alert"
        ? L("You get this as an owner: urgent alerts always reach the owners.", "Te llega como dueño: los avisos urgentes siempre llegan a los dueños.")
        : L("You get this as an owner: from 72 hours, every owner gets a copy.", "Te llega como dueño: desde las 72 horas, todos los dueños reciben una copia.")
      : i.why === "admin"
        ? L("You get this as an admin: from a week, admins get a copy.", "Te llega como administrador: desde una semana, los administradores reciben una copia.")
        : k.type === "alert"
          ? L(`You get this because you have concern alerts on for ${i.location}.`, `Te llega porque tienes los avisos de inquietudes de ${i.location} encendidos.`)
          : L(`You get this because you have reminders on for ${i.location}.`, `Te llega porque tienes los recordatorios de ${i.location} encendidos.`)
  return {
    text,
    email: {
      from: "FairShift <alerts@fairshift.example>",
      subject,
      preheader: k.type === "alert" ? L(`${pick(i.urgent!.rule.why, i.lang)}.`, `${pick(i.urgent!.rule.why, i.lang)}.`) : body[0],
      heading,
      body,
      facts,
      excerptLabel: L("In their words", "En sus palabras"),
      excerpt: i.excerpt ? shortExcerpt(i.excerpt) : undefined,
      excerptNote: L(
        "A short excerpt, because you can see this concern. These emails never name who wrote it.",
        "Un fragmento corto, porque puedes ver esta inquietud. Estos correos nunca dicen quién la escribió."
      ),
      button: L("Open the concern", "Abrir la inquietud"),
      markLabel: L("Mark it addressed", "Marcarla como atendida"),
      markHint: L(
        "Goes straight to the note. Marking it addressed takes a short note on what was done.",
        "Te lleva directo a la nota. Para marcarla como atendida hace falta una nota corta sobre lo que se hizo."
      ),
      link,
      noteLink,
      footer: [
        whyLine,
        L(
          "Change your alerts and reminders in Team and access.",
          "Cambia tus avisos y recordatorios en Equipo y acceso."
        ),
        L(
          `FairShift, payday check-ins for ${i.business}. Replies to this email aren’t read.`,
          `FairShift, check-ins de día de pago para ${i.business}. Las respuestas a este correo no se leen.`
        ),
      ],
    },
  }
}
