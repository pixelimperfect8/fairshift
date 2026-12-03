// Fixed choices, formatting, validation and the sample business.
// Lindero Verde Farms is made up. So are its people and their 555 numbers.
import { locale, tr } from "./i18n"
import type { Location, Profile, Schedule, Worker } from "./store"

// Labels are getters, so whoever reads them gets the current language.
// The stored value never changes.
const option = (value: string, en: string, es: string) => ({
  value,
  get label() {
    return tr(en, es)
  },
})

export const industries = [
  option("farm", "Farm or field crew", "Granja o cuadrilla de campo"),
  option("restaurant", "Restaurant", "Restaurante"),
  option("retail", "Retail", "Comercio"),
  option("construction", "Construction", "Construcción"),
  option("care", "Care", "Cuidado de personas"),
  option("office", "Office", "Oficina"),
  option("other", "Something else", "Otra cosa"),
]

const schedule = (value: Schedule, en: string, es: string, n: number) => ({
  value,
  get label() {
    return tr(en, es)
  },
  get hint() {
    return tr(`${n} paydays a year`, `${n} días de pago al año`)
  },
})

export const schedules: { value: Schedule; label: string; hint: string }[] = [
  schedule("weekly", "Weekly", "Semanal", 52),
  schedule("biweekly", "Every two weeks", "Cada dos semanas", 26),
  schedule("semimonthly", "Twice a month", "Dos veces al mes", 24),
  schedule("monthly", "Monthly", "Mensual", 12),
  {
    value: "custom",
    get label() {
      return tr("Custom", "Personalizado")
    },
    get hint() {
      return tr("Pick your payday dates", "Elige tus días de pago")
    },
  },
]

// English and Spanish, then the languages the PRD names for first review.
export const languages = [
  "English",
  "Spanish",
  "Chinese",
  "Tagalog",
  "Vietnamese",
  "Korean",
]

const languageAliases: Record<string, string> = {
  en: "English",
  eng: "English",
  english: "English",
  ingles: "English",
  inglés: "English",
  es: "Spanish",
  esp: "Spanish",
  spanish: "Spanish",
  espanol: "Spanish",
  español: "Spanish",
  chinese: "Chinese",
  tagalog: "Tagalog",
  vietnamese: "Vietnamese",
  korean: "Korean",
}

/** Returns one of `languages`, or the text as typed when it isn't recognised. */
export function normaliseLanguage(raw: string) {
  const key = raw.trim().toLowerCase()
  if (!key) return "English"
  return languageAliases[key] ?? raw.trim()
}

const languageNames: Record<string, string> = {
  English: "Inglés",
  Spanish: "Español",
  Chinese: "Chino",
  Tagalog: "Tagalo",
  Vietnamese: "Vietnamita",
  Korean: "Coreano",
}

/** A stored language name (always English) shown in the current language. */
export const languageLabel = (stored: string) =>
  tr(stored, languageNames[stored] ?? stored)

export const labelOf = (
  list: { value: string; label: string }[],
  value: string
) => list.find((i) => i.value === value)?.label ?? ""

// ---- dates -----------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0")
export const toISO = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayISO = () => toISO(new Date())

const parseISO = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d)
}

/**
 * The payday before this one, going by the schedule. A custom schedule goes
 * back through its picked dates, then in two-week steps before the first one.
 */
export function previousPaydayISO(iso: string, schedule: string, customDates: string[] = []) {
  if (schedule === "custom") {
    const earlier = customDates.filter((c) => c < iso)
    return earlier.length ? earlier[earlier.length - 1] : addDaysISO(iso, -14)
  }
  const d = parseISO(iso)
  if (schedule === "monthly") d.setMonth(d.getMonth() - 1)
  else d.setDate(d.getDate() - (schedule === "weekly" ? 7 : schedule === "biweekly" ? 14 : 15))
  return toISO(d)
}

/** Custom dates tidied for storage: valid, distinct, in order. */
export const sortDates = (dates: string[]) =>
  [...new Set(dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort()

/** The earliest custom payday from today on, or "" when there is none. */
export const nextCustomPayday = (dates: string[] = []) =>
  sortDates(dates).find((d) => d >= todayISO()) ?? ""

export const upcomingCustomDates = (dates: string[] = []) =>
  sortDates(dates).filter((d) => d >= todayISO())

export function addDaysISO(iso: string, n: number) {
  const d = parseISO(iso)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

export function daysFromToday(n: number) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d
}

/** The next Friday that is at least two days away. */
export function nextFridayISO() {
  const d = daysFromToday(2)
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1)
  return toISO(d)
}

export function formatDate(iso: string, style: "long" | "short" = "long") {
  if (!iso) return ""
  return parseISO(iso).toLocaleDateString(
    locale(),
    style === "long"
      ? { weekday: "long", month: "short", day: "numeric" }
      : { month: "short", day: "numeric" }
  )
}

export const formatShort = (d: Date) =>
  d.toLocaleDateString(locale(), { month: "short", day: "numeric" })

// ---- phone numbers ---------------------------------------------------------

export function phoneDigits(raw: string) {
  const digits = raw.replace(/\D/g, "")
  return digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits
}

export const isPhone = (raw: string) => phoneDigits(raw).length === 10

export function formatPhone(raw: string) {
  const d = phoneDigits(raw)
  if (d.length !== 10) return raw.trim()
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
}

// ---- business profile ------------------------------------------------------

export type ProfileErrors = Partial<
  Record<
    | "name"
    | "industry"
    | "locations"
    | "schedule"
    | "nextPayday"
    | "customDates"
    | "contactName"
    | "contactMobile"
    | "contactEmail",
    string
  >
> & { location?: Record<string, string> }

export function validateProfile(p: Profile): ProfileErrors {
  const e: ProfileErrors = {}
  if (!p.name.trim()) e.name = tr("Enter your business name.", "Escribe el nombre de tu negocio.")
  if (!p.industry) e.industry = tr("Choose the industry closest to yours.", "Elige la industria más parecida a la tuya.")

  const perLocation: Record<string, string> = {}
  const seen = new Set<string>()
  for (const l of p.locations) {
    const key = l.name.trim().toLowerCase()
    if (!key) {
      perLocation[l.id] =
        p.locations.length > 1
          ? tr("Give this location a name, or remove it.", "Ponle nombre a esta ubicación o quítala.")
          : tr("Give this location a name, like Home ranch.", "Ponle nombre a esta ubicación, como Rancho principal.")
    } else if (seen.has(key)) {
      perLocation[l.id] =
        tr(
          "Another location has this name. Change one so crews can be told apart.",
          "Otra ubicación tiene este nombre. Cambia uno para distinguir las cuadrillas."
        )
    }
    seen.add(key)
  }
  if (Object.keys(perLocation).length) e.location = perLocation
  if (!p.locations.length) e.locations = tr("Add at least one location.", "Agrega al menos una ubicación.")

  if (!p.schedule) e.schedule = tr("Choose how often you run payroll.", "Elige cada cuánto pagas la nómina.")
  if (p.schedule === "custom") {
    if (!nextCustomPayday(p.customDates))
      e.customDates = tr(
        "Pick at least one payday, today or later.",
        "Elige al menos un día de pago, hoy o después."
      )
  } else if (!p.nextPayday) e.nextPayday = tr("Choose your next payday.", "Elige tu próximo día de pago.")
  else if (p.nextPayday < todayISO())
    e.nextPayday = tr("That date has passed. Choose today or a later date.", "Esa fecha ya pasó. Elige hoy o una fecha posterior.")

  if (!p.contactName.trim())
    e.contactName = tr(
      "Enter the name of the person who should hear about concerns.",
      "Escribe el nombre de la persona que debe enterarse de las inquietudes."
    )
  if (!isPhone(p.contactMobile))
    e.contactMobile = tr(
      "Enter a 10-digit mobile number, like (530) 555-0142.",
      "Escribe un número de celular de 10 dígitos, como (530) 555-0142."
    )
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.contactEmail.trim()))
    e.contactEmail = tr(
      "Enter an email address, like name@yourfarm.com.",
      "Escribe un correo electrónico, como nombre@tugranja.com."
    )
  return e
}

export const hasErrors = (e: ProfileErrors) => Object.keys(e).length > 0

// ---- workers ---------------------------------------------------------------

export type WorkerDraft = Omit<Worker, "id">
export type WorkerErrors = Partial<Record<keyof WorkerDraft, string>>

/** Field-by-field problems with one person, checked against everyone else. */
export function validateWorker(
  w: WorkerDraft,
  others: { mobile: string }[],
  locations: Location[]
): WorkerErrors {
  const e: WorkerErrors = {}
  if (!w.name.trim()) e.name = tr("Enter this person's name.", "Escribe el nombre de esta persona.")
  if (!w.mobile.trim())
    e.mobile = tr(
      "Add a mobile number. The check-in arrives by text.",
      "Agrega un número de celular. El check-in llega por mensaje de texto."
    )
  else if (!isPhone(w.mobile))
    e.mobile = tr(
      "Enter all 10 digits of the mobile number, like (530) 555-0142.",
      "Escribe los 10 dígitos del número de celular, como (530) 555-0142."
    )
  else if (others.some((o) => phoneDigits(o.mobile) === phoneDigits(w.mobile)))
    e.mobile =
      tr(
      "Someone else on the roster has this number. Each person needs their own.",
      "Alguien más en la lista de trabajadores tiene este número. Cada persona necesita el suyo."
    )
  if (w.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(w.email.trim()))
    e.email = tr(
      "Enter an email address, like name@example.com, or leave it empty.",
      "Escribe un correo electrónico, como nombre@ejemplo.com, o déjalo vacío."
    )
  if (!languages.includes(w.language))
    e.language = tr("Choose the language this person reads best.", "Elige el idioma que esta persona lee mejor.")
  if (!locations.some((l) => l.name === w.location))
    e.location = w.location
      ? tr(
          `"${w.location}" is not one of your locations. Choose one from the list.`,
          `"${w.location}" no es una de tus ubicaciones. Elige una de la lista.`
        )
      : tr("Choose where this person works.", "Elige dónde trabaja esta persona.")
  return e
}

/** The first thing that needs attention on a roster row, in a few words. */
export function workerIssue(
  w: Worker,
  all: Worker[],
  locations: Location[]
): string | null {
  const e = validateWorker(
    w,
    all.filter((o) => o.id !== w.id),
    locations
  )
  if (e.name) return tr("Name missing", "Falta el nombre")
  if (e.mobile) {
    if (!w.mobile.trim()) return tr("Mobile number missing", "Falta el celular")
    return isPhone(w.mobile) ? tr("Mobile number used twice", "Celular repetido")
      : tr("Mobile number incomplete", "Celular incompleto")
  }
  if (e.language) return tr("Language not recognised", "Idioma no reconocido")
  if (e.location) return w.location ? tr("Location not in your profile", "Ubicación fuera de tu perfil")
      : tr("Location missing", "Falta la ubicación")
  return null
}

// ---- spreadsheet -----------------------------------------------------------

export const rosterFields = [
  { key: "name", get label() { return tr("Name", "Nombre") }, required: true },
  { key: "mobile", get label() { return tr("Mobile", "Celular") }, required: true },
  { key: "language", get label() { return tr("Language", "Idioma") }, required: false },
  { key: "location", get label() { return tr("Location", "Ubicación") }, required: false },
  { key: "manager", get label() { return tr("Manager", "Encargado") }, required: false },
  { key: "email", get label() { return tr("Email", "Correo") }, required: false },
] as const

export type RosterField = (typeof rosterFields)[number]["key"]
export type Mapping = Record<RosterField, string> // field → column header, "" = not in file

const hints: Record<RosterField, RegExp> = {
  name: /name|nombre|worker|employee/i,
  mobile: /mobile|cell|phone|tel|n[uú]mero/i,
  language: /lang|idioma/i,
  location: /location|site|ranch|farm|store|branch|ubicaci/i,
  manager: /manager|lead|supervisor|foreman|mayordomo|boss/i,
  email: /e-?mail|correo/i,
}

export function guessMapping(headers: string[]): Mapping {
  const taken = new Set<string>()
  const mapping = {} as Mapping
  for (const f of rosterFields) {
    const match = headers.find((h) => !taken.has(h) && hints[f.key].test(h))
    mapping[f.key] = match ?? ""
    if (match) taken.add(match)
  }
  return mapping
}

export type Sheet = { fileName: string; headers: string[]; rows: string[][] }

export function parseCsv(text: string): { headers: string[]; rows: string[][] } {
  const out: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  const src = text.replace(/^﻿/, "")
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ",") {
      row.push(cell)
      cell = ""
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++
      row.push(cell)
      out.push(row)
      row = []
      cell = ""
    } else cell += c
  }
  if (cell || row.length) {
    row.push(cell)
    out.push(row)
  }
  const filled = out
    .map((r) => r.map((c) => c.trim()))
    .filter((r) => r.some((c) => c))
  const [headers = [], ...rows] = filled
  return { headers, rows }
}

export function rowsToWorkers(
  sheet: Sheet,
  mapping: Mapping,
  locations: Location[],
  makeId: () => string
): Worker[] {
  const at = (row: string[], field: RosterField) => {
    const i = sheet.headers.indexOf(mapping[field])
    return i === -1 ? "" : (row[i] ?? "")
  }
  return sheet.rows.map((row) => {
    const rawLocation = at(row, "location")
    const location =
      locations.find(
        (l) => l.name.trim().toLowerCase() === rawLocation.trim().toLowerCase()
      )?.name ??
      // one location and no column for it: everyone works there
      (!mapping.location && locations.length === 1 ? locations[0].name : rawLocation)
    return {
      id: makeId(),
      name: at(row, "name"),
      mobile: formatPhone(at(row, "mobile")),
      language: normaliseLanguage(at(row, "language")),
      location,
      manager: at(row, "manager"),
      email: at(row, "email") || undefined,
    }
  })
}

// ---- the sample business ---------------------------------------------------

export const sampleLocations = ["North ranch", "Packing shed"]

export function sampleProfile(): Profile {
  return {
    name: "Lindero Verde Farms",
    industry: "farm",
    locations: sampleLocations.map((name, i) => ({ id: `loc-${i + 1}`, name })),
    schedule: "weekly",
    nextPayday: nextFridayISO(),
    customDates: [],
    contactName: "Elena Marsh",
    contactMobile: "(530) 555-0100",
    contactEmail: "elena@linderoverde.example",
  }
}

// The column names are deliberately not FairShift's, so the mapping step has
// something to do. Two rows need attention: one has no number, one is short.
export const sampleFileName = "lindero-verde-crew.csv"
export const sampleCsv = `Full name,Cell,Idioma,Ranch,Crew lead,Email
Rosa Delgado,(530) 555-0111,Español,North ranch,Mateo Ibarra,
Mateo Ibarra,(530) 555-0112,Español,North ranch,Elena Marsh,mateo.ibarra@example.com
Luz Carrillo,530-555-0113,Español,North ranch,Mateo Ibarra,
Tomás Villanueva,,Español,North ranch,Mateo Ibarra,
Ana Beltrán,(530) 555-0115,Español,North ranch,Mateo Ibarra,
Jesús Montoya,(530) 555-0116,Español,North ranch,Mateo Ibarra,
Dale Whitcomb,(530) 555-0117,English,North ranch,Mateo Ibarra,dale.w@example.com
Carmen Zúñiga,(530) 555-0118,Español,Packing shed,June Okafor,
June Okafor,(530) 555-0119,English,Packing shed,Elena Marsh,june.okafor@example.com
Priya Raman,5305550120,English,Packing shed,June Okafor,priya.raman@example.com
Héctor Salas,(530) 555-012,Español,Packing shed,June Okafor,
Wes Hartley,(530) 555-0122,English,Packing shed,June Okafor,
Marisol Peña,(530) 555-0123,Español,Packing shed,June Okafor,
`

// ---- the payday text -------------------------------------------------------

/** `link` is the person's answer page for this payday (fsft.co/k/…), when known. */
export function paydayText(lang: "en" | "es", firstName: string, business: string, link = "fsft.co/k/7Hq2") {
  return lang === "en"
    ? [
        `Hi ${firstName}, it's payday at ${business}. 3 quick questions, all optional, and your answers won't affect your pay.`,
        "Q1: Did you get all your meal and rest breaks since your last payday? Reply 1 for Yes, 2 for No.",
        `Or answer on your phone: ${link}`,
        "Reply STOP to opt out, HELP for help.",
      ]
    : [
        `Hola ${firstName}, hoy es día de pago en ${business}. 3 preguntas rápidas, todas opcionales, y tus respuestas no afectan tu pago.`,
        "P1: ¿Tomaste todos tus descansos y periodos de comida desde tu último día de pago? Responde 1 para Sí, 2 para No.",
        `O responde en tu teléfono: ${link}`,
        "Responde STOP para dejar de recibir mensajes o HELP para ayuda.",
      ]
}

export const firstName = (full: string) => full.trim().split(/\s+/)[0] ?? ""

export const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`
