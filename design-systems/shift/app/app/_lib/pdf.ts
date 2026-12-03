// A statement as a PDF, made in the browser with jsPDF: real text (it can be
// selected and searched), laid out over as many Letter pages as it needs, with
// a footer on every page. It mirrors the on-screen statement section by
// section. Plain and institutional: black and white, one blue, Helvetica.
//
// Helvetica in a PDF is limited to the Latin-1/WinAnsi characters, which cover
// Spanish (á, é, ñ, ü, ¿, ¡). Anything outside that (curly quotes, thin spaces)
// is swapped for its plain equivalent before it is written.
import { jsPDF } from "jspdf"

import { formatDate, languageLabel, todayISO } from "./data"
import { getLang, tr } from "./i18n"
import {
  formatFull,
  formatHours,
  formatRange,
  responseRate,
  scopeLabel,
  statusLabel,
  type Statement,
} from "./statement"

const INK: [number, number, number] = [10, 10, 10]
const MUTE: [number, number, number] = [95, 95, 92]
const LINE: [number, number, number] = [214, 214, 210]
const BLUE: [number, number, number] = [35, 64, 255]
const AMBER: [number, number, number] = [138, 82, 0]
const GREEN: [number, number, number] = [12, 122, 80]

const PAGE_W = 612
const PAGE_H = 792
const M = 54 // margins
const W = PAGE_W - M * 2
const TOP = 54
const BOTTOM = PAGE_H - 74 // the footer sits below this

/** Keeps text within what Helvetica can show. */
export function pdfText(s: string) {
  return s
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐‑‒–—−]/g, "-")
    .replace(/[ -   ]/g, " ")
    .replace(/…/g, "...")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "")
}

class Writer {
  pdf: jsPDF
  y = TOP
  /** redrawn at the top of a new page while a table runs */
  onBreak: (() => void) | null = null

  constructor() {
    this.pdf = new jsPDF({ unit: "pt", format: "letter", compress: true })
    this.pdf.setFont("helvetica", "normal")
    this.pdf.setLineHeightFactor(1.3)
  }

  font(size: number, style: "normal" | "bold" | "italic" = "normal", color = INK) {
    this.pdf.setFont("helvetica", style)
    this.pdf.setFontSize(size)
    this.pdf.setTextColor(...color)
  }

  lines(text: string, width: number) {
    return this.pdf.splitTextToSize(pdfText(text), width) as string[]
  }

  lh(size: number) {
    return size * 1.3
  }

  ensure(h: number) {
    if (this.y + h <= BOTTOM) return
    this.pdf.addPage()
    this.y = TOP
    this.onBreak?.()
  }

  /** wrapped text at x, moving down */
  para(text: string, size = 9.5, opts: { x?: number; width?: number; style?: "normal" | "bold" | "italic"; color?: [number, number, number]; gap?: number } = {}) {
    const x = opts.x ?? M
    const width = opts.width ?? W - (x - M)
    this.font(size, opts.style, opts.color)
    for (const l of this.lines(text, width)) {
      this.ensure(this.lh(size))
      this.pdf.text(l, x, this.y + size)
      this.y += this.lh(size)
    }
    this.y += opts.gap ?? 0
  }

  /** a small bold heading, kept with what follows it */
  label(text: string) {
    this.ensure(40)
    this.para(text, 9, { style: "bold", gap: 2 })
  }

  rule(color = LINE, weight = 0.5) {
    this.pdf.setDrawColor(...color)
    this.pdf.setLineWidth(weight)
    this.pdf.line(M, this.y, M + W, this.y)
  }

  section(title: string) {
    this.ensure(48)
    this.y += 18
    this.font(12, "bold")
    this.pdf.text(pdfText(title), M, this.y + 12)
    this.y += 20
    this.rule(INK, 0.75)
    this.y += 8
  }

  /** label and value pairs in two columns */
  pairs(rows: [string, string][], labelW = 120) {
    for (const [label, value] of rows) {
      this.font(9.5)
      const vl = this.lines(value, W - labelW)
      const h = vl.length * this.lh(9.5) + 3
      this.ensure(h)
      this.font(9.5, "normal", MUTE)
      this.pdf.text(pdfText(label), M, this.y + 9.5)
      this.font(9.5)
      vl.forEach((l, i) => this.pdf.text(l, M + labelW, this.y + 9.5 + i * this.lh(9.5)))
      this.y += h
    }
  }

  /** a table with wrapping cells; the head repeats on each new page */
  table(cols: { title: string; w: number }[], rows: string[][], size = 8, muteFirst = true) {
    const head = () => {
      this.font(size, "bold", MUTE)
      let x = M
      for (const c of cols) {
        this.pdf.text(pdfText(c.title), x, this.y + size)
        x += c.w
      }
      this.y += this.lh(size) + 3
      this.rule()
      this.y += 4
    }
    this.ensure(this.lh(size) * 3 + 10)
    head()
    this.onBreak = head
    for (const r of rows) {
      this.font(size)
      const cells = r.map((v, i) => this.lines(v, cols[i].w - 8))
      const h = Math.max(...cells.map((c) => c.length)) * this.lh(size) + 5
      this.ensure(h)
      let x = M
      cells.forEach((c, i) => {
        this.font(size, "normal", i === 0 && muteFirst ? MUTE : INK)
        c.forEach((l, k) => this.pdf.text(l, x, this.y + size + k * this.lh(size)))
        x += cols[i].w
      })
      this.y += h - 2
      this.pdf.setDrawColor(...LINE)
      this.pdf.setLineWidth(0.25)
      this.pdf.line(M, this.y, M + W, this.y)
      this.y += 3
    }
    this.onBreak = null
  }
}

/** The statement as a PDF file. */
export function statementPdf(st: Statement, hash: string): Blob {
  const d = new Writer()
  const { pdf } = d
  const es = getLang() === "es"
  // the time as the record writes times (4:00 PM), in either language
  const generated = `${formatFull(todayISO())}, ${new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`
  const range = formatRange(st.from, st.to)

  pdf.setProperties({
    title: pdfText(`${st.business} ${st.number}`),
    subject: pdfText(tr("FairShift statement", "Informe de FairShift")),
    author: "FairShift",
    creator: "FairShift",
    keywords: `sha256:${hash}`,
  })

  // ---- the head ----
  pdf.setFillColor(...BLUE)
  pdf.rect(M, d.y, W, 2.5, "F")
  d.y += 16
  d.font(11, "bold", BLUE)
  pdf.text("FairShift", M, d.y + 11)
  d.font(9, "normal", MUTE)
  pdf.text(pdfText(`${tr("Statement", "Informe")} ${st.number}`), M + W, d.y + 11, { align: "right" })
  d.y += 30
  d.font(20)
  pdf.text(
    pdfText(st.kind === "range" ? tr("Full record", "Registro completo") : tr("Pay period statement", "Informe del periodo de pago")),
    M,
    d.y + 20
  )
  d.y += 28
  d.font(12, "normal", MUTE)
  pdf.text(pdfText(`${st.business} · ${range}`), M, d.y + 12)
  d.y += 26
  d.rule()
  d.y += 10

  d.pairs([
    [tr("Business", "Negocio"), st.business],
    [tr("Locations covered", "Lugares incluidos"), scopeLabel(st)],
    [tr("Pay period", "Periodo de pago"), range],
    [
      st.paydays.length > 1 ? tr("Paydays", "Días de pago") : tr("Payday", "Día de pago"),
      st.paydays.length > 1
        ? `${st.paydays.length} · ${st.paydays.map((p) => formatDate(p, "short")).join(", ")}`
        : formatFull(st.paydays[0] ?? st.to, true),
    ],
    [tr("Statement number", "Número de informe"), st.number],
    [tr("Status", "Estado"), statusLabel(st.status)],
    [tr("Generated", "Generado"), generated],
    [
      tr("Language", "Idioma"),
      tr(
        "English, the interface language. Replies are shown as sent, with a translation.",
        "Español, el idioma de la interfaz. Las respuestas se muestran tal como se enviaron, con traducción."
      ),
    ],
  ])

  // ---- summary ----
  d.section(tr("Summary", "Resumen"))
  const stats: [string, string][] = [
    [tr("Check-ins sent", "Check-ins enviados"), String(st.sent)],
    [tr("Answered", "Respondieron"), String(st.answered)],
    [tr("Response rate", "Tasa de respuesta"), responseRate(st)],
    [tr("Concerns raised", "Inquietudes recibidas"), String(st.raised)],
    [tr("Addressed", "Atendidas"), String(st.addressed)],
    [tr("Still open", "Siguen abiertas"), String(st.open)],
    [tr("Median time to address", "Tiempo medio para atender"), formatHours(st.medianHours)],
  ]
  const cellW = W / 4
  d.ensure(90)
  stats.forEach(([label, value], i) => {
    const x = M + (i % 4) * cellW
    const y = d.y + Math.floor(i / 4) * 42
    d.font(8, "normal", MUTE)
    pdf.text(pdfText(label), x, y + 8)
    d.font(15, "normal", i === 5 && st.open ? AMBER : INK)
    pdf.text(pdfText(value), x, y + 28)
  })
  d.y += 84

  // ---- questions ----
  d.section(tr("Questions asked", "Preguntas enviadas"))
  d.para(
    tr(
      "Each person got the questions in the language they read. Every question was optional.",
      "Cada persona recibió las preguntas en el idioma que lee. Todas las preguntas eran opcionales."
    ),
    9,
    { color: MUTE, gap: 6 }
  )
  for (const q of st.questions) {
    if (st.questions.length > 1) d.label(formatFull(q.payday, true))
    for (const it of q.items) {
      d.ensure(30)
      d.font(9.5, "normal", MUTE)
      pdf.text(`${tr("Q", "P")}${it.no}`, M, d.y + 9.5)
      d.para(es ? it.es : it.en, 9.5, { x: M + 24 })
      d.para(es ? `En inglés: ${it.en}` : `In Spanish: ${it.es}`, 8.5, { x: M + 24, color: MUTE, gap: 4 })
    }
    d.y += 4
  }

  // ---- concerns ----
  d.section(tr("Concerns and what was done", "Inquietudes y lo que se hizo"))
  if (!st.concerns.length)
    d.para(tr("No concerns were raised in this period.", "No se recibieron inquietudes en este periodo."), 9.5, { color: MUTE })
  st.concerns.forEach((c, i) => {
    if (i) {
      d.y += 6
      d.rule()
      d.y += 10
    }
    d.ensure(60)
    d.font(11, "bold")
    pdf.text(pdfText(c.what), M, d.y + 11)
    d.font(9, "bold", c.open ? AMBER : GREEN)
    pdf.text(pdfText(c.open ? tr("Open", "Abierta") : tr("Addressed", "Atendida")), M + W, d.y + 11, { align: "right" })
    d.y += 17
    d.para(
      `${c.where} · ${tr("raised", "recibida el")} ${formatFull(c.raised)}, ${c.raisedAt} · ${tr("Concern ID", "ID")} ${c.id}`,
      8.5,
      { color: MUTE, gap: 6 }
    )
    d.label(tr("Raised by", "La plantearon"))
    for (const p of c.people) {
      d.para(
        `${p.name} · ${p.location}${p.manager ? ` · ${tr("manager", "encargado")} ${p.manager}` : ""}`,
        9,
        { x: M + 12 }
      )
      d.para(`"${p.original}"`, 9, { x: M + 12, style: "italic" })
      if (p.translation)
        d.para(
          `${p.originalLang === "es" ? tr("In English", "En inglés") : tr("In Spanish", "En español")}: "${p.translation}"`,
          8.5,
          { x: M + 12, color: MUTE }
        )
      d.y += 4
    }
    d.label(tr("Routing", "A quién llegó"))
    d.para(c.routing, 9, { x: M + 12, gap: 6 })
    if (c.open) {
      d.label(tr("What was done", "Lo que se hizo"))
      d.para(tr("Still open on the date this statement was generated.", "Seguía abierta en la fecha de este informe."), 9, { x: M + 12, color: AMBER })
    } else {
      d.label(tr("What was done", "Lo que se hizo"))
      d.para(c.note ?? "", 9, { x: M + 12 })
      d.para(
        tr(
          `Addressed by ${c.addressedBy} on ${formatFull(c.addressedOn!)}, ${c.addressedAt}. ${formatHours(c.hours)} after it was raised.`,
          `Atendida por ${c.addressedBy} el ${formatFull(c.addressedOn!)}, ${c.addressedAt}. ${formatHours(c.hours)} después de recibirla.`
        ),
        8.5,
        { x: M + 12, color: MUTE }
      )
    }
  })

  // ---- the log ----
  d.section(tr("Record of events", "Registro de eventos"))
  d.para(
    tr(
      "Every send, reply, concern, routing, note and export, in the order it happened. Entry numbers match All records.",
      "Cada envío, respuesta, inquietud, redirección, nota y exportación, en el orden en que pasó. Los números coinciden con Todos los registros."
    ),
    9,
    { color: MUTE, gap: 6 }
  )
  const kind = (k: string) =>
    ({
      sent: tr("Sent", "Enviado"),
      reply: tr("Reply", "Respuesta"),
      "no-reply": tr("No reply", "Sin respuesta"),
      raised: tr("Concern", "Inquietud"),
      routed: tr("Routed", "Redirigida"),
      alert: tr("Urgent alert", "Aviso urgente"),
      reminder: tr("Reminder", "Recordatorio"),
      addressed: tr("Addressed", "Atendida"),
      exported: tr("Exported", "Exportado"),
    })[k] ?? k
  d.table(
    [
      { title: tr("Entry", "Entrada"), w: 48 },
      { title: tr("Date and time", "Fecha y hora"), w: 82 },
      { title: tr("Event", "Evento"), w: 60 },
      { title: tr("Person", "Persona"), w: 100 },
      { title: tr("Detail", "Detalle"), w: W - 290 },
    ],
    st.log.map((l) => [
      l.id || "-",
      `${formatDate(l.date, "short")}, ${l.time}`,
      kind(l.kind),
      l.kind === "reply" || l.kind === "no-reply" ? `${l.person}\n${l.location}` : l.person,
      l.text,
    ])
  )

  // ---- consent ----
  d.section(tr("Consent", "Consentimiento"))
  d.para(
    st.consent.recorded
      ? tr(
          `${st.consent.optedIn.length} people were opted in to payday texts at the end of the period. Every text says how to opt out (reply STOP).`,
          `${st.consent.optedIn.length} personas aceptaban los mensajes de día de pago al final del periodo. Cada mensaje dice cómo dejar de recibirlos (responder STOP).`
        )
      : tr(
          `${st.consent.optedIn.length} people on the roster were enrolled for payday texts. Every text says how to opt out (reply STOP). Dates of consent are not recorded yet.`,
          `${st.consent.optedIn.length} personas de la lista estaban inscritas para los mensajes de día de pago. Cada mensaje dice cómo dejar de recibirlos (responder STOP). Las fechas de consentimiento aún no se registran.`
        ),
    9,
    { gap: 6 }
  )
  d.table(
    [
      { title: tr("Name", "Nombre"), w: 150 },
      { title: tr("Location", "Lugar"), w: 110 },
      { title: tr("Reads", "Lee"), w: 80 },
      { title: tr("Opted in", "Aceptó"), w: W - 340 },
    ],
    st.consent.optedIn.map((p) => [
      p.name,
      p.location,
      es ? languageLabel(p.language) : p.language,
      p.since ? `${formatFull(p.since)}${p.how ? ` · ${p.how}` : ""}` : tr("Enrolled, date not recorded", "Inscrita, sin fecha registrada"),
    ]),
    8,
    false
  )
  d.y += 6
  d.label(tr("Opt-outs during the period", "Bajas durante el periodo"))
  if (!st.consent.optOuts.length)
    d.para(tr("No one opted out during this period.", "Nadie se dio de baja en este periodo."), 9, { color: MUTE })
  else
    for (const o of st.consent.optOuts)
      d.para(`${o.name} · ${o.location} · ${formatFull(o.on)}${o.at ? `, ${o.at}` : ""}${o.how ? ` · ${o.how}` : ""}`, 9)

  // ---- about ----
  d.section(tr("About this statement", "Sobre este informe"))
  d.para(
    tr(
      "FairShift keeps a dated, append-only record. Entries are added as they happen and are never edited; a correction is a new entry. This statement is a copy of the entries for the period and locations above.",
      "FairShift guarda un registro fechado al que solo se agregan entradas. Las entradas se agregan cuando ocurren y nunca se editan; una corrección es una entrada nueva. Este informe es una copia de las entradas del periodo y los lugares indicados."
    ),
    9,
    { gap: 6 }
  )
  d.para(
    tr(
      "Fingerprint (SHA-256) of the entries in this statement. It is the same in English and Spanish. If any entry changes, the fingerprint changes.",
      "Huella (SHA-256) de las entradas de este informe. Es la misma en inglés y en español. Si cambia cualquier entrada, cambia la huella."
    ),
    9,
    { color: MUTE, gap: 2 }
  )
  d.para(hash, 9)

  // ---- a footer on every page ----
  const pages = pdf.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i)
    const fy = PAGE_H - 54
    pdf.setDrawColor(...LINE)
    pdf.setLineWidth(0.5)
    pdf.line(M, fy, M + W, fy)
    d.font(7.5, "normal", MUTE)
    pdf.text(
      pdfText(
        tr(
          `Generated by FairShift on ${generated}. Entries are timestamped and can't be edited.`,
          `Generado por FairShift el ${generated}. Las entradas tienen fecha y hora y no se pueden editar.`
        )
      ),
      M,
      fy + 12
    )
    pdf.text(pdfText(`SHA-256 ${hash}`), M, fy + 23)
    pdf.text(pdfText(`${st.number}`), M + W, fy + 12, { align: "right" })
    pdf.text(pdfText(tr(`Page ${i} of ${pages}`, `Página ${i} de ${pages}`)), M + W, fy + 23, { align: "right" })
  }

  return pdf.output("blob")
}
