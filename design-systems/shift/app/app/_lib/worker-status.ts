// Each person's status on the roster, worked out from their consent history
// (consent.ts) and the check-ins they actually got (ledger.ts):
//
//   invited        an invite went out, no answer yet
//   opted-in       said yes; their first check-in is still to come
//   active         opted in and replied to at least one of their last 3 check-ins
//   not-answering  opted in, got their last 3 check-ins and replied to none
//   declined       chose "No thanks" on the consent page
//   opted-out      texted STOP (or stopped on the page)
//   failed         the carrier couldn't deliver the last text to their number
//
// Also: the questions for the worker's answer page, read from the check-in the
// record builds, so they follow whatever questions ledger.ts asks.
import { useMemo } from "react"

import { useLang } from "./i18n"
import { buildRecordData, checkinThread, type Checkin, type Topic } from "./ledger"
import { consentLog, consentState, type ConsentEvent } from "./consent"
import type { State, Worker } from "./store"

export type WorkerStatus =
  | "invited"
  | "opted-in"
  | "active"
  | "not-answering"
  | "declined"
  | "opted-out"
  | "failed"

export const STATUS_ORDER: WorkerStatus[] = [
  "active",
  "opted-in",
  "invited",
  "not-answering",
  "failed",
  "opted-out",
  "declined",
]

export type StatusInfo = {
  status: WorkerStatus
  /** the event that set it */
  since?: ConsentEvent
  /** the yes they gave, if they did */
  consent?: ConsentEvent
  log: ConsentEvent[]
  /** the check-ins they got, newest first */
  checkins: Checkin[]
}

export function statusOf(state: State, w: Worker, checkins: Checkin[]): StatusInfo {
  const log = consentLog(state, w)
  const s = consentState(log)
  const mine = checkins
    .filter((c) => c.worker.name === w.name)
    .sort((a, b) => b.payday.localeCompare(a.payday))
  const base = { since: s.since, consent: s.consent, log, checkins: mine }
  if (s.state === "opted-in") {
    const after = mine.filter((c) => !s.consent || c.payday > s.consent.on)
    if (!after.length) return { status: "opted-in", ...base }
    const last3 = after.slice(0, 3)
    if (last3.length === 3 && last3.every((c) => !c.answered)) return { status: "not-answering", ...base }
    return { status: "active", ...base }
  }
  if (s.state === "none") return { status: "invited", ...base }
  return { status: s.state, ...base }
}

/** Every person's status, by worker id (the roster and the people removed from it). */
export function useWorkerStatuses(state: State) {
  const lang = useLang()
  return useMemo(() => {
    const { checkins } = buildRecordData(state)
    const map = new Map<string, StatusInfo>()
    for (const w of [...state.workers, ...(state.removed ?? [])]) map.set(w.id, statusOf(state, w, checkins))
    return map
    // the event words follow the interface language
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, lang])
}

// ---- the questions, for the answer page -------------------------------------------------

export type PageQuestion = {
  topic: Topic
  en: string
  es: string
  /** yes or no, or a 1 to 5 scale */
  kind: "yes-no" | "scale"
}

const strip = (s: string) =>
  s
    .replace(/^[QP]\d+\s*[:.]\s*/, "")
    .replace(/\s*(Reply|Responde|Answer|Contesta)\b[\s\S]*$/, "")
    .trim()

/**
 * The questions in the latest check-in this person (or anyone) got, in both
 * languages. They are read from the check-in thread the record builds, so a
 * change to the questions in ledger.ts shows up here with no change.
 */
export function pageQuestions(state: State, w?: Worker): PageQuestion[] {
  const { checkins } = buildRecordData(state)
  const sorted = [...checkins].sort((a, b) => b.payday.localeCompare(a.payday))
  const c = (w && sorted.find((x) => x.worker.name === w.name)) ?? sorted[0]
  if (!c) return []
  const thread = checkinThread({ ...c, answered: true }, state.profile.name)
  const asked = thread.messages.filter((m) => m.question)
  return asked.map((m, k) => {
    const en = m.lang === "en" ? m.text : (m.alt ?? m.text)
    const es = m.lang === "es" ? m.text : (m.alt ?? m.text)
    const topic = c.answers[k]?.topic ?? ("breaks" as Topic)
    // a scale question offers 1 to 5 in its reply line
    const scale = /\b1\D{1,12}5\b/.test(m.text.replace(/^[QP]\d+\s*:/, "")) || /satisf/i.test(String(topic))
    return { topic, en: strip(en), es: strip(es), kind: scale ? "scale" : "yes-no" }
  })
}
