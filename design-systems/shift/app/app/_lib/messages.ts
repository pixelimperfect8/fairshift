// What a worker receives outside the payday check-in itself: the invite (by
// text, and by email when there is one), the replies to YES, STOP, START and
// HELP, and the line that links each payday text to its answer page. English
// and Spanish only for now; the other languages are translated before sending
// and need a native speaker's review, as does the Spanish here.
import { firstName } from "./data"
import {
  checkinLink,
  HELP_EMAIL,
  optInLink,
  PRIVACY_LINK,
} from "./consent"
import type { Worker } from "./store"

export type MsgLang = "en" | "es"

/** The language a person's texts go out in, for the two written so far. */
export const msgLang = (language: string): MsgLang => (/^span|^esp/i.test(language) ? "es" : "en")

/** Whether we have this person's language written yet (English or Spanish). */
export const writtenIn = (language: string) => /^(english|spanish)/i.test(language)

const pick = (lang: MsgLang, en: string, es: string) => (lang === "es" ? es : en)

/** The invite text: who, what, voluntary and apart from pay, and two ways to say yes. */
export function inviteText(lang: MsgLang, w: Pick<Worker, "id" | "name">, business: string) {
  const first = firstName(w.name)
  return [
    pick(
      lang,
      `Hi ${first}, ${business} uses FairShift to ask its crew 3 quick questions each payday, by text. It's voluntary and separate from your paycheck. Your answers won't affect your pay or your job.`,
      `Hola ${first}, ${business} usa FairShift para hacerle 3 preguntas rápidas a su equipo cada día de pago, por mensaje de texto. Es voluntario y aparte de tu cheque. Tus respuestas no afectan tu pago ni tu trabajo.`
    ),
    pick(
      lang,
      `Want in? Reply YES. Or read more first and choose: ${optInLink(w)}`,
      `¿Quieres participar? Responde YES. O lee más primero y decide: ${optInLink(w)}`
    ),
    pick(
      lang,
      "No reply means no texts. Reply STOP to opt out, HELP for help. Msg & data rates may apply.",
      "Si no respondes, no recibirás mensajes. Responde STOP para no recibir más, HELP para ayuda. Pueden aplicar tarifas de mensajes y datos."
    ),
  ]
}

/** The invite email. Same promise, room for a little more. */
export function inviteEmail(lang: MsgLang, w: Pick<Worker, "id" | "name">, business: string, owner: string) {
  const first = firstName(w.name)
  return {
    from: pick(lang, `FairShift for ${business}`, `FairShift para ${business}`),
    address: "invites@fairshift.co",
    subject: pick(
      lang,
      `${business} would like to text you 3 questions on payday`,
      `${business} quiere enviarte 3 preguntas por texto el día de pago`
    ),
    greeting: pick(lang, `Hi ${first},`, `Hola ${first}:`),
    intro: pick(
      lang,
      `${business} uses FairShift to check in with its crew each payday: 3 quick questions by text, about breaks, pay and how work is going. ${owner || "The owner"} reads the answers to fix problems early.`,
      `${business} usa FairShift para saber cómo está su equipo cada día de pago: 3 preguntas rápidas por mensaje de texto, sobre descansos, pago y cómo va el trabajo. ${owner || "El dueño"} lee las respuestas para corregir problemas a tiempo.`
    ),
    points: [
      [
        pick(lang, "It's your choice", "Tú decides"),
        pick(
          lang,
          "Answering is voluntary. Saying no, skipping a question or stopping later never affects your pay or your job.",
          "Responder es voluntario. Decir que no, saltar una pregunta o dejar de participar nunca afecta tu pago ni tu trabajo."
        ),
      ],
      [
        pick(lang, "Separate from your paycheck", "Aparte de tu cheque"),
        pick(
          lang,
          "The text comes on its own, never inside your pay stub. You don't have to answer to get paid.",
          "El mensaje llega por separado, nunca dentro de tu talón de pago. No tienes que responder para recibir tu pago."
        ),
      ],
      [
        pick(lang, "Who sees your answers", "Quién ve tus respuestas"),
        pick(
          lang,
          "The owner and the admins they choose. If an answer names your manager, it goes to the owner, not to your manager. Never insurance agents or other companies. We never sell your data.",
          "El dueño y los administradores que elija. Si una respuesta menciona a tu encargado, va al dueño, no a tu encargado. Nunca agentes de seguros ni otras empresas. Nunca vendemos tus datos."
        ),
      ],
    ] as [string, string][],
    button: pick(lang, "Read more and choose", "Leer más y decidir"),
    link: optInLink(w),
    orText: pick(
      lang,
      "Or just reply YES to the text we sent you. If you do nothing, you won't get any texts.",
      "O responde YES al mensaje de texto que te enviamos. Si no haces nada, no recibirás mensajes."
    ),
    footer: pick(
      lang,
      `FairShift is a private company, not a government agency. Privacy notice: ${PRIVACY_LINK}. Questions: ${HELP_EMAIL}.`,
      `FairShift es una empresa privada, no una agencia del gobierno. Aviso de privacidad: ${PRIVACY_LINK}. Preguntas: ${HELP_EMAIL}.`
    ),
  }
}

/** The reply to YES (or to Yes on the consent page). */
export const yesReply = (lang: MsgLang, business: string) =>
  pick(
    lang,
    `You're in. FairShift will text you 3 quick questions each payday for ${business}. Answering is always optional. Reply STOP anytime to stop, HELP for help.`,
    `Listo. FairShift te enviará 3 preguntas rápidas cada día de pago para ${business}. Responder siempre es opcional. Responde STOP cuando quieras para dejar de recibirlas, HELP para ayuda.`
  )

/** The reply to STOP. Nothing more is sent after it. */
export const stopReply = (lang: MsgLang, business: string) =>
  pick(
    lang,
    `You're opted out and won't get more texts from FairShift for ${business}. Reply START to rejoin.`,
    `Ya no recibirás mensajes de FairShift para ${business}. Responde START para volver.`
  )

/** The reply to START. */
export const startReply = (lang: MsgLang, business: string) =>
  pick(
    lang,
    `Welcome back. FairShift will text you on payday for ${business}. Reply STOP anytime to stop.`,
    `Bienvenido de nuevo. FairShift te enviará mensajes el día de pago para ${business}. Responde STOP cuando quieras para dejar de recibirlos.`
  )

/** The reply to HELP: who we are, the business, how to stop, privacy. */
export const helpReply = (lang: MsgLang, business: string) =>
  pick(
    lang,
    `FairShift sends payday check-ins for ${business}. Answering is optional and won't affect your pay. Reply STOP to stop. Privacy: ${PRIVACY_LINK}. Questions: ${HELP_EMAIL}`,
    `FairShift envía check-ins el día de pago para ${business}. Responder es opcional y no afecta tu pago. Responde STOP para no recibir más. Privacidad: ${PRIVACY_LINK}. Preguntas: ${HELP_EMAIL}`
  )

/** The line in each payday text that opens the answer page. */
export const answerLinkLine = (lang: MsgLang, w: Pick<Worker, "id">, payday: string) =>
  pick(
    lang,
    `Or answer on your phone: ${checkinLink(w, payday)}`,
    `O responde en tu teléfono: ${checkinLink(w, payday)}`
  )
