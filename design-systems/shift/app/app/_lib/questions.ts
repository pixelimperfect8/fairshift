// The check-in questions, from the product requirements. Every payday text asks
// three: the breaks question every time, the pay question every other payday,
// and the rest from a rotation of four. Kept apart from the record so the setup
// screens and the record read the same words.
import { tr } from "./i18n"

export type Line = { es: string; en: string }

export type Topic = "breaks" | "pay" | "safety" | "respect" | "workspace" | "satisfaction"

/** "1" or "2" for a yes/no question (1 is Yes), "1" to "5" for the rating. */
export type Reply = "1" | "2" | "3" | "4" | "5"

export const ASK: Record<Topic, Line> = {
  breaks: {
    en: "Did you get all your meal and rest breaks this pay period?",
    es: "¿Tuviste todos tus descansos y tiempos de comida en este periodo de pago?",
  },
  pay: {
    en: "Does your check look right, including overtime?",
    es: "¿Tu cheque está bien, incluyendo las horas extra?",
  },
  safety: {
    en: "Is there anything at work that feels unsafe right now?",
    es: "¿Hay algo en el trabajo que te parezca peligroso en este momento?",
  },
  respect: {
    en: "Has anyone at work treated you in a way that made you uncomfortable?",
    es: "¿Alguien en el trabajo te ha tratado de una manera que te hizo sentir incómodo o incómoda?",
  },
  workspace: {
    en: "Is your work area clean and do you have what you need?",
    es: "¿Tu área de trabajo está limpia y tienes lo que necesitas?",
  },
  satisfaction: {
    en: "How was this pay period, 1 to 5?",
    es: "¿Cómo te fue en este periodo de pago, del 1 al 5?",
  },
}

const TOPIC_NAME: Record<Topic, Line> = {
  breaks: { en: "Breaks", es: "Descansos" },
  pay: { en: "Pay", es: "Pago" },
  safety: { en: "Safety", es: "Seguridad" },
  respect: { en: "Respect", es: "Respeto" },
  workspace: { en: "Workspace", es: "Área de trabajo" },
  satisfaction: { en: "Satisfaction", es: "Satisfacción" },
}
/** A question's topic in a word or two, in the current language. */
export const topicName = (t: Topic) => tr(TOPIC_NAME[t].en, TOPIC_NAME[t].es)

const YES_NO: Line = { en: "Reply 1 for Yes, 2 for No.", es: "Responde 1 para Sí, 2 para No." }
const SCALE: Line = { en: "Reply 1 to 5, where 5 is great.", es: "Responde del 1 al 5, donde 5 es excelente." }

/** How to answer a question, as the text says it. */
export const replyPrompt = (t: Topic): Line => (t === "satisfaction" ? SCALE : YES_NO)

/** The question as sent: "Q1: ... Reply 1 for Yes, 2 for No." */
export const questionLine = (t: Topic, k: number): Line => ({
  en: `Q${k + 1}: ${ASK[t].en} ${replyPrompt(t).en}`,
  es: `P${k + 1}: ${ASK[t].es} ${replyPrompt(t).es}`,
})

// ---- what an answer means ------------------------------------------------------

/**
 * Whether an answer signals a problem. For breaks, pay and workspace that is
 * a no; for safety and respect it is a yes; for the rating it is 1 or 2.
 */
export function raisesConcern(topic: Topic, reply: Reply | null | undefined) {
  if (!reply) return false
  switch (topic) {
    case "safety":
    case "respect":
      return reply === "1"
    case "satisfaction":
      return reply === "1" || reply === "2"
    default:
      return reply === "2"
  }
}

/** An answer in a word or two: "Yes", "No", "4 of 5". */
export function replyWord(topic: Topic, reply: Reply, lang: "en" | "es") {
  if (topic === "satisfaction") return lang === "es" ? `${reply} de 5` : `${reply} of 5`
  return reply === "1" ? (lang === "es" ? "Sí" : "Yes") : "No"
}

/** "Answered 2 for No." or "Answered 4 out of 5." */
export function answeredLine(topic: Topic, reply: Reply, lang: "en" | "es") {
  if (topic === "satisfaction")
    return lang === "es" ? `Respondió ${reply} de 5.` : `Answered ${reply} out of 5.`
  const word = replyWord(topic, reply, lang)
  return lang === "es" ? `Respondió ${reply}, ${word}.` : `Answered ${reply} for ${word}.`
}

// ---- which questions go out ------------------------------------------------------

/** Asked in turn, two a payday, or one when the pay question is asked. */
export const ROTATION: Topic[] = ["safety", "respect", "workspace", "satisfaction"]

/**
 * The three questions for the nth payday the check-in runs (0 for the first):
 * breaks every time, pay on every other payday starting with the first, and
 * the next one or two from the rotation, in order.
 */
export function questionsFor(n: number): Topic[] {
  const pay = n % 2 === 0
  // the rotation questions asked before this payday: 1 on pay paydays, 2 otherwise
  const used = Math.ceil(n / 2) * 1 + Math.floor(n / 2) * 2
  const fromRotation = pay ? 1 : 2
  const picked = Array.from({ length: fromRotation }, (_, k) => ROTATION[(used + k) % ROTATION.length])
  return ["breaks", ...(pay ? (["pay"] as Topic[]) : []), ...picked]
}
