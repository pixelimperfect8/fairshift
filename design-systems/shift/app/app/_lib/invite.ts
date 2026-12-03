// The invitation itself: the email and the text a new team member gets, in the
// language the invitation was sent in (not the interface's). Nothing is ever
// sent from the prototype; these are the words the previews show.
import { formatDate } from "./data"
import type { State } from "./store"
import {
  displayName,
  firstOf,
  inviteExpires,
  inviteLink,
  memberLocations,
  teamOf,
  type Member,
  type Role,
} from "./team"

type Lang = "en" | "es"
const pick = (lang: Lang, en: string, es: string) => (lang === "es" ? es : en)

const roleIn = (lang: Lang, r: Role) =>
  ({
    owner: pick(lang, "an owner", "dueño"),
    admin: pick(lang, "an admin", "administrador"),
    manager: pick(lang, "a location manager", "encargado de lugar"),
    viewer: pick(lang, "a viewer", "observador"),
  })[r]

const dateIn = (lang: Lang, iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(lang === "es" ? "es-US" : "en-US", {
    month: "short",
    day: "numeric",
  })
}

function whatTheyCanDo(lang: Lang, r: Role, places: string) {
  switch (r) {
    case "owner":
      return pick(lang, "You can see every concern and the full record, manage the team, and change anything.", "Puedes ver cada inquietud y todo el registro, manejar al equipo y cambiar cualquier cosa.")
    case "admin":
      return pick(lang, "You can see every concern and the full record, mark concerns addressed, and keep the roster and team up to date.", "Puedes ver cada inquietud y todo el registro, marcar inquietudes como atendidas y mantener al día la lista y el equipo.")
    case "manager":
      return pick(lang, `You’ll see concerns from ${places} and can mark them addressed once they’re fixed.`, `Verás las inquietudes de ${places} y podrás marcarlas como atendidas cuando estén resueltas.`)
    default:
      return pick(lang, "You can read the record and export it. You can’t change anything.", "Puedes leer el registro y exportarlo. No puedes cambiar nada.")
  }
}

export function inviteContent(state: State, m: Member) {
  const lang: Lang = m.lang ?? "en"
  const team = teamOf(state)
  const from = team.members.find((x) => x.id === m.invitedBy) ?? team.members.find((x) => x.id === team.primaryId)
  const inviter = from ? displayName(from) : state.profile.contactName
  const business = state.profile.name || pick(lang, "your business", "tu negocio")
  const places = (memberLocations(m, state.profile.locations) ?? []).map((l) => l.name).join(pick(lang, " and ", " y "))
  const until = dateIn(lang, inviteExpires(m))
  const hi = m.name.trim() ? pick(lang, `Hi ${firstOf(m)},`, `Hola ${firstOf(m)}:`) : pick(lang, "Hi,", "Hola:")
  const link = inviteLink(m)

  const email = {
    from: "FairShift <team@fairshift.example>",
    to: m.email,
    subject: pick(lang, `${inviter} invited you to ${business} on FairShift`, `${inviter} te invitó a ${business} en FairShift`),
    greeting: hi,
    body: [
      pick(
        lang,
        `${inviter} added you to ${business} on FairShift as ${roleIn(lang, m.role)}${m.role === "manager" && places ? ` for ${places}` : ""}.`,
        `${inviter} te agregó a ${business} en FairShift como ${roleIn(lang, m.role)}${m.role === "manager" && places ? ` de ${places}` : ""}.`
      ),
      pick(
        lang,
        "Every payday, FairShift texts the crew three short questions about breaks, pay and safety, and keeps a dated record of what they say and what was done about it.",
        "Cada día de pago, FairShift le manda a la cuadrilla tres preguntas cortas sobre descansos, pago y seguridad, y guarda un registro con fecha de lo que dicen y de lo que se hizo."
      ),
      whatTheyCanDo(lang, m.role, places),
    ],
    button: pick(lang, "Accept invitation", "Aceptar invitación"),
    expires: pick(lang, `This link works until ${until}.`, `Este enlace funciona hasta el ${until}.`),
    care: pick(
      lang,
      "What workers write is confidential. Use it to fix problems, never to find out who said what. A concern that names a manager never reaches that manager.",
      "Lo que escriben los trabajadores es confidencial. Úsalo para resolver problemas, nunca para averiguar quién dijo qué. Una inquietud que menciona a un encargado nunca le llega a ese encargado."
    ),
    footer: pick(
      lang,
      `Not expecting this? You can ignore it, or reply to let ${firstOf(from ?? { name: inviter, email: "", mobile: "" })} know.`,
      `¿No esperabas esto? Puedes ignorarlo, o responder para avisarle a ${firstOf(from ?? { name: inviter, email: "", mobile: "" })}.`
    ),
    link,
  }

  const text = pick(
    lang,
    `FairShift: ${inviter} invited you to ${business} as ${roleIn(lang, m.role)}${m.role === "manager" && places ? ` for ${places}` : ""}. Reply STOP to opt out. Accept by ${until}: ${link}`,
    `FairShift: ${inviter} te invitó a ${business} como ${roleIn(lang, m.role)}${m.role === "manager" && places ? ` de ${places}` : ""}. Responde STOP para no recibir más. Acepta antes del ${until}: ${link}`
  )

  return { lang, email, text, inviter, business, places, until: formatDate(inviteExpires(m), "short") }
}
