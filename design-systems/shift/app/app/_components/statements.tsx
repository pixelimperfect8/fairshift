"use client"

// The Statements tab: the record as a bank shows statements. One statement per
// pay period, newest first and grouped by year, each with its dates, payday,
// a one-line summary, its status and PDF and CSV downloads; and a "full record"
// packet over any run of paydays. A statement opens as a document on screen
// first, laid out the way the PDF is. The data is in _lib/statement.ts and the
// PDF in _lib/pdf.ts.
import { useEffect, useMemo, useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowRight01Icon,
  Calendar03Icon,
  Download01Icon,
  File01Icon,
  FileLockIcon,
  SquareLock02Icon,
} from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import { toast } from "@/components/ui/toast"

import { formatDate, languageLabel, todayISO } from "../_lib/data"
import { useLang, useT } from "../_lib/i18n"
import { setLocationFilter, useLocationFilter } from "../_lib/org"
import {
  buildRange,
  buildStatements,
  downloadStatementCsv,
  downloadStatementPdf,
  fingerprint,
  formatFull,
  formatHours,
  formatRange,
  responseRate,
  scopeLabel,
  scopeLocation,
  statusLabel,
  summaryLine,
  type Statement,
  type StatementStatus,
} from "../_lib/statement"
import type { State } from "../_lib/store"

// ---- the tab ------------------------------------------------------------------

export function StatementsTab({ state }: { state: State }) {
  const t = useT()
  const lang = useLang()
  const chosen = useLocationFilter()
  const location = scopeLocation(state, chosen)
  // rebuilt when the language changes too, since the words are made in it
  const { statements, current, paydays } = useMemo(
    () => buildStatements(state, location),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, location, lang]
  )
  const [openKey, setOpenKey] = useState<string | null>(null)

  // the full record: every payday from one to another, all of them to start
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const rangeFrom = paydays.includes(from) ? from : (paydays.at(-1) ?? "")
  const rangeTo = paydays.includes(to) ? to : (paydays[0] ?? "")
  const full = useMemo(
    () => (paydays.length ? buildRange(state, location, rangeFrom, rangeTo) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, location, rangeFrom, rangeTo, lang, paydays.length]
  )

  const open =
    openKey === "full" ? full : (statements.find((s) => s.key === openKey) ?? null)

  // newest first, by year
  const years = [...new Set(statements.map((s) => s.to.slice(0, 4)))]
  const currentYear = current.to.slice(0, 4)
  if (!years.includes(currentYear)) years.unshift(currentYear)

  return (
    <section
      aria-label={t("Statements", "Informes")}
      className="fs-wrap py-12 sm:py-16"
    >
      <div className="max-w-[44rem]">
        {/* the tab already says "Statements": no heading that repeats it */}
        <p className="type-small text-muted-foreground">
          {t(
            "One for each pay period: what was asked, who answered, what was raised, what you did and when it closed. Every entry is dated and can't be edited.",
            "Uno por cada periodo de pago: qué se preguntó, quién respondió, qué se planteó, qué hiciste y cuándo se cerró. Cada entrada tiene fecha y no se puede editar."
          )}
        </p>
        <p className="mt-2 type-small text-muted-foreground">
          {location ? (
            <>
              {t(`${location} only`, `Solo ${location}`)} ·{" "}
              <button
                type="button"
                className="text-foreground underline-offset-4 hover:underline"
                onClick={() => setLocationFilter("")}
              >
                {t("Show all locations", "Ver todos los lugares")}
              </button>
            </>
          ) : (
            scopeLabel({ location, locations: state.profile.locations.map((l) => l.name).filter(Boolean) })
          )}
        </p>
      </div>

      {/* the full record packet */}
      {full && (
        <div className="mt-8 rounded-xl bg-white p-5 shadow-[var(--shadow-soft)] sm:p-6">
          <div className="flex items-start gap-4">
            <IconTile icon={FileLockIcon} />
            <div className="min-w-0 flex-1">
              <h3 className="type-label">{t("Full record", "Registro completo")}</h3>
              <p className="mt-0.5 type-small text-muted-foreground">
                {t(
                  "Every pay period between two paydays, in one packet. The one to send a lawyer or an agency.",
                  "Cada periodo de pago entre dos días de pago, en un solo paquete. El que se envía a un abogado o a una agencia."
                )}
              </p>
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
            <PaydaySelect
              label={t("From payday", "Desde el día de pago")}
              value={rangeFrom}
              options={[...paydays].reverse()}
              onChange={setFrom}
            />
            <PaydaySelect
              label={t("To payday", "Hasta el día de pago")}
              value={rangeTo}
              options={paydays}
              onChange={setTo}
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setOpenKey("full")}>
                {t("View", "Ver")}
              </Button>
              <DownloadButtons statement={full} />
            </div>
          </div>
          <p className="mt-3 type-small text-muted-foreground">
            {summaryLine(full)} · {formatRange(full.from, full.to)}
          </p>
        </div>
      )}

      {/* the statements, by year */}
      <div className="mt-10 grid gap-10">
        {years.map((year) => {
          const here = statements.filter((s) => s.to.startsWith(year))
          const showCurrent = current.to.startsWith(year)
          return (
            <section key={year} aria-labelledby={`statements-${year}`}>
              <h3 id={`statements-${year}`} className="type-row">
                {year}
              </h3>
              <ul className="mt-4 overflow-hidden rounded-xl bg-white shadow-[var(--shadow-soft)]">
                {showCurrent && (
                  <li className="flex items-start gap-4 border-t px-5 py-4 first:border-t-0 sm:items-center">
                    <IconTile icon={Calendar03Icon} />
                    <span className="min-w-0 flex-1">
                      <span className="block type-label">
                        {formatRange(current.from, current.to)}
                      </span>
                      <span className="mt-0.5 block type-small text-muted-foreground">
                        {current.payday
                          ? t(
                              `Payday ${formatDate(current.payday)} · the check-in goes out then to ${current.workers} workers`,
                              `Día de pago ${formatDate(current.payday)} · ese día sale el check-in a ${current.workers} trabajadores`
                            )
                          : t("The current pay period", "El periodo de pago actual")}
                      </span>
                      <StatusChip status="current" className="mt-2 sm:hidden" />
                    </span>
                    <StatusChip status="current" className="max-sm:hidden" />
                    <span className="w-[13.5rem] shrink-0 text-right type-small text-muted-foreground max-md:hidden">
                      {t("Ready after payday", "Listo después del día de pago")}
                    </span>
                  </li>
                )}
                {here.map((s) => (
                  <StatementRow key={s.key} statement={s} onOpen={() => setOpenKey(s.key)} />
                ))}
              </ul>
            </section>
          )
        })}
      </div>

      <StatementDialog statement={open} onClose={() => setOpenKey(null)} />
    </section>
  )
}

function StatementRow({ statement: s, onOpen }: { statement: Statement; onOpen: () => void }) {
  const t = useT()
  return (
    <li className="border-t first:border-t-0">
      <div className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center md:gap-4">
        <button
          type="button"
          onClick={onOpen}
          className="group -m-2 flex min-w-0 flex-1 items-start gap-4 rounded-lg p-2 text-left transition-colors hover:bg-foreground/[0.03] sm:items-center"
        >
          <IconTile icon={File01Icon} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 type-label">
              {formatRange(s.from, s.to)}
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                strokeWidth={2}
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
              />
            </span>
            <span className="mt-0.5 block type-small text-muted-foreground">
              {t("Payday", "Día de pago")} {formatDate(s.to)} · {summaryLine(s)}
            </span>
            <StatusChip status={s.status} className="mt-2 sm:hidden" />
          </span>
          <StatusChip status={s.status} className="max-sm:hidden" />
        </button>
        <div className="flex shrink-0 gap-2 max-md:pl-12">
          <DownloadButtons statement={s} size="sm" />
        </div>
      </div>
    </li>
  )
}

// ---- small pieces ---------------------------------------------------------------

type Icon = typeof File01Icon

/** A small rounded tile in the message-bubble grey, as on the first-visit page. */
function IconTile({ icon }: { icon: Icon }) {
  return (
    <span
      aria-hidden
      className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--paper-2)] text-muted-foreground"
    >
      <HugeiconsIcon icon={icon} strokeWidth={1.75} className="size-4" />
    </span>
  )
}

function StatusChip({ status, className }: { status: StatementStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-block w-fit shrink-0 rounded-[4px] px-1.5 py-0.5 text-xs",
        status === "closed" && "bg-success/12 text-success",
        status === "open" && "bg-warning/14 text-warning",
        status === "current" && "bg-[var(--paper-2)] text-muted-foreground",
        className
      )}
    >
      {statusLabel(status)}
    </span>
  )
}

function PaydaySelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: string[]
  onChange: (v: string) => void
}) {
  return (
    <label className="grid gap-1.5">
      <span className="type-small text-muted-foreground">{label}</span>
      <Select value={value} onValueChange={(v) => v && onChange(String(v))}>
        <SelectTrigger className="w-full" aria-label={label}>
          <span data-slot="select-value" className="flex flex-1 truncate text-left">
            {formatDate(value)}
          </span>
        </SelectTrigger>
        <SelectContent>
          {options.map((p) => (
            <SelectItem key={p} value={p}>
              {formatDate(p)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  )
}

/** PDF and CSV, each adding an "Exported" entry to the record. */
function DownloadButtons({
  statement,
  size,
  primary,
}: {
  statement: Statement
  size?: "sm" | "default"
  /** the PDF as the view's one blue action */
  primary?: boolean
}) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const done = (name: string) =>
    toast.add({
      type: "success",
      title: t("Downloaded", "Descargado"),
      description: t(
        `${name}. The download is now an entry in your record.`,
        `${name}. La descarga ya es una entrada en tu registro.`
      ),
    })
  const failed = () =>
    toast.add({
      title: t(
        "The download could not start in this browser.",
        "La descarga no pudo empezar en este navegador."
      ),
    })
  return (
    <>
      <Button
        variant={primary ? "default" : "outline"}
        size={size}
        disabled={busy}
        aria-label={t(`Download PDF, ${statement.number}`, `Descargar PDF, ${statement.number}`)}
        onClick={async () => {
          setBusy(true)
          try {
            done(await downloadStatementPdf(statement))
          } catch {
            failed()
          } finally {
            setBusy(false)
          }
        }}
      >
        <HugeiconsIcon icon={Download01Icon} strokeWidth={2} data-icon="inline-start" />
        PDF
      </Button>
      <Button
        variant="outline"
        size={size}
        aria-label={t(`Download CSV, ${statement.number}`, `Descargar CSV, ${statement.number}`)}
        onClick={() => {
          try {
            done(downloadStatementCsv(statement))
          } catch {
            failed()
          }
        }}
      >
        <HugeiconsIcon icon={Download01Icon} strokeWidth={2} data-icon="inline-start" />
        CSV
      </Button>
    </>
  )
}

// ---- the statement, as a document -------------------------------------------------

function useFingerprint(st: Statement | null) {
  const [hash, setHash] = useState<{ for: string; value: string } | null>(null)
  useEffect(() => {
    if (!st) return
    let live = true
    fingerprint(st).then((value) => live && setHash({ for: st.canonical, value }))
    return () => {
      live = false
    }
  }, [st])
  return st && hash?.for === st.canonical ? hash.value : ""
}

export function StatementDialog({
  statement: st,
  onClose,
}: {
  statement: Statement | null
  onClose: () => void
}) {
  const t = useT()
  const hash = useFingerprint(st)
  return (
    <Dialog open={!!st} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-0 overflow-x-hidden overflow-y-auto p-0 sm:max-w-4xl [&>*]:min-w-0 [&>[data-slot=dialog-close]]:z-20">
        {st && (
          <>
            {/* the actions, pinned over the document */}
            <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b bg-popover px-5 py-4 pr-14 sm:px-6">
              <div className="min-w-0 flex-1">
                <DialogTitle className="type-label">
                  {st.kind === "range"
                    ? t("Full record", "Registro completo")
                    : t("Pay period statement", "Informe del periodo de pago")}
                </DialogTitle>
                <DialogDescription className="type-small text-muted-foreground">
                  {st.number} · {formatRange(st.from, st.to)}
                </DialogDescription>
              </div>
              <div className="flex gap-2">
                <DownloadButtons statement={st} size="sm" primary />
              </div>
            </div>
            <div className="bg-[var(--paper-2)] p-3 sm:p-6">
              <StatementDocument st={st} hash={hash} />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function StatementDocument({ st, hash }: { st: Statement; hash: string }) {
  const t = useT()
  const lang = useLang()
  const es = lang === "es"
  const generated = formatFull(todayISO())
  const range = formatRange(st.from, st.to)
  const kind = (k: string) =>
    ({
      sent: t("Sent", "Enviado"),
      reply: t("Reply", "Respuesta"),
      "no-reply": t("No reply", "Sin respuesta"),
      raised: t("Concern", "Inquietud"),
      routed: t("Routed", "Redirigida"),
      alert: t("Urgent alert", "Aviso urgente"),
      reminder: t("Reminder", "Recordatorio"),
      addressed: t("Addressed", "Atendida"),
      exported: t("Exported", "Exportado"),
    })[k] ?? k

  return (
    <article className="mx-auto min-w-0 max-w-[52rem] rounded-md bg-white px-5 py-8 text-[#0a0a0a] shadow-[var(--shadow-soft)] sm:px-12 sm:py-12">
      <div className="h-[3px] bg-primary" />
      <div className="mt-4 flex items-baseline justify-between gap-4">
        <span className="type-label text-primary">FairShift</span>
        <span className="type-small text-[#5f5f5c] tabular-nums">
          {t("Statement", "Informe")} {st.number}
        </span>
      </div>
      <h2 className="mt-6 type-row">
        {st.kind === "range"
          ? t("Full record", "Registro completo")
          : t("Pay period statement", "Informe del periodo de pago")}
      </h2>
      <p className="mt-1 type-body text-[#5f5f5c]">
        {st.business} · {range}
      </p>

      <dl className="mt-6 grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-4 gap-y-1.5 border-t border-black/10 pt-4 type-small sm:grid-cols-[11rem_minmax(0,1fr)]">
        <Pair label={t("Business", "Negocio")}>{st.business}</Pair>
        <Pair label={t("Locations covered", "Lugares incluidos")}>{scopeLabel(st)}</Pair>
        <Pair label={t("Pay period", "Periodo de pago")}>{range}</Pair>
        <Pair label={st.paydays.length > 1 ? t("Paydays", "Días de pago") : t("Payday", "Día de pago")}>
          {st.paydays.length > 1
            ? `${st.paydays.length} · ${st.paydays.map((p) => formatDate(p, "short")).join(", ")}`
            : formatFull(st.paydays[0] ?? st.to, true)}
        </Pair>
        <Pair label={t("Statement number", "Número de informe")}>
          <span className="tabular-nums">{st.number}</span>
        </Pair>
        <Pair label={t("Status", "Estado")}>{statusLabel(st.status)}</Pair>
        <Pair label={t("Generated", "Generado")}>{generated}</Pair>
        <Pair label={t("Language", "Idioma")}>
          {t(
            "English, the interface language. Replies are shown as sent, with a translation.",
            "Español, el idioma de la interfaz. Las respuestas se muestran tal como se enviaron, con traducción."
          )}
        </Pair>
      </dl>

      <DocSection title={t("Summary", "Resumen")}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <Stat label={t("Check-ins sent", "Check-ins enviados")} value={String(st.sent)} />
          <Stat label={t("Answered", "Respondieron")} value={String(st.answered)} />
          <Stat label={t("Response rate", "Tasa de respuesta")} value={responseRate(st)} />
          <Stat label={t("Concerns raised", "Inquietudes recibidas")} value={String(st.raised)} />
          <Stat label={t("Addressed", "Atendidas")} value={String(st.addressed)} />
          <Stat label={t("Still open", "Siguen abiertas")} value={String(st.open)} warn={st.open > 0} />
          <Stat label={t("Median time to address", "Tiempo medio para atender")} value={formatHours(st.medianHours)} />
        </dl>
      </DocSection>

      <DocSection title={t("Questions asked", "Preguntas enviadas")}>
        <p className="type-small text-[#5f5f5c]">
          {t(
            "Each person got the questions in the language they read. Every question was optional.",
            "Cada persona recibió las preguntas en el idioma que lee. Todas las preguntas eran opcionales."
          )}
        </p>
        <div className="mt-3 grid gap-4">
          {st.questions.map((q) => (
            <div key={q.payday}>
              {st.questions.length > 1 && (
                <p className="type-small font-medium">{formatFull(q.payday, true)}</p>
              )}
              <ol className="mt-1 grid gap-2">
                {q.items.map((it) => (
                  <li key={it.no} className="grid grid-cols-[1.75rem_minmax(0,1fr)] type-small">
                    <span className="text-[#5f5f5c]">
                      {t("Q", "P")}
                      {it.no}
                    </span>
                    <span>
                      {es ? it.es : it.en}
                      <span className="block text-[#5f5f5c]" lang={es ? "en" : "es"}>
                        {es ? `En inglés: ${it.en}` : `In Spanish: ${it.es}`}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </DocSection>

      <DocSection title={t("Concerns and what was done", "Inquietudes y lo que se hizo")}>
        {!st.concerns.length && (
          <p className="type-small text-[#5f5f5c]">
            {t("No concerns were raised in this period.", "No se recibieron inquietudes en este periodo.")}
          </p>
        )}
        <div className="grid divide-y divide-black/10">
          {st.concerns.map((c) => (
            <div key={c.id} className="py-4 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-4">
                <h4 className="type-label">{c.what}</h4>
                <span className={cn("shrink-0 text-xs font-medium", c.open ? "text-warning" : "text-success")}>
                  {c.open ? t("Open", "Abierta") : t("Addressed", "Atendida")}
                </span>
              </div>
              <p className="type-small text-[#5f5f5c]">
                {c.where} · {t("raised", "recibida el")} {formatFull(c.raised)}, {c.raisedAt} ·{" "}
                {t("Concern ID", "ID")} {c.id}
              </p>
              <DocLabel>{t("Raised by", "La plantearon")}</DocLabel>
              <ul className="grid gap-2">
                {c.people.map((p) => (
                  <li key={p.name} className="pl-3 type-small">
                    <span>
                      {p.name} · {p.location}
                      {p.manager ? ` · ${t("manager", "encargado")} ${p.manager}` : ""}
                    </span>
                    <span className="block italic" lang={p.originalLang}>
                      &ldquo;{p.original}&rdquo;
                    </span>
                    {p.translation && (
                      <span className="block text-[#5f5f5c]">
                        {p.originalLang === "es" ? t("In English", "En inglés") : t("In Spanish", "En español")}:
                        &ldquo;{p.translation}&rdquo;
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <DocLabel>{t("Routing", "A quién llegó")}</DocLabel>
              <p className="pl-3 type-small">{c.routing}</p>
              <DocLabel>{t("What was done", "Lo que se hizo")}</DocLabel>
              {c.open ? (
                <p className="pl-3 type-small text-warning">
                  {t("Still open on the date this statement was generated.", "Seguía abierta en la fecha de este informe.")}
                </p>
              ) : (
                <>
                  <p className="pl-3 type-small">{c.note}</p>
                  <p className="pl-3 type-small text-[#5f5f5c]">
                    {t(
                      `Addressed by ${c.addressedBy} on ${formatFull(c.addressedOn!)}, ${c.addressedAt}. ${formatHours(c.hours)} after it was raised.`,
                      `Atendida por ${c.addressedBy} el ${formatFull(c.addressedOn!)}, ${c.addressedAt}. ${formatHours(c.hours)} después de recibirla.`
                    )}
                  </p>
                </>
              )}
            </div>
          ))}
        </div>
      </DocSection>

      <DocSection title={t("Record of events", "Registro de eventos")}>
        <p className="type-small text-[#5f5f5c]">
          {t(
            "Every send, reply, concern, routing, note and export, in the order it happened. Entry numbers match All records.",
            "Cada envío, respuesta, inquietud, redirección, nota y exportación, en el orden en que pasó. Los números coinciden con Todos los registros."
          )}
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-xs">
            <thead className="text-[#5f5f5c]">
              <tr className="border-b border-black/10">
                <th className="py-1.5 pr-3 font-medium">{t("Entry", "Entrada")}</th>
                <th className="py-1.5 pr-3 font-medium">{t("Date and time", "Fecha y hora")}</th>
                <th className="py-1.5 pr-3 font-medium">{t("Event", "Evento")}</th>
                <th className="py-1.5 pr-3 font-medium">{t("Person", "Persona")}</th>
                <th className="py-1.5 font-medium">{t("Detail", "Detalle")}</th>
              </tr>
            </thead>
            <tbody>
              {st.log.map((l, i) => (
                <tr key={`${l.id}-${l.person}-${i}`} className="border-b border-black/[0.06] align-top">
                  <td className="py-1.5 pr-3 text-[#5f5f5c] tabular-nums">{l.id || "-"}</td>
                  <td className="py-1.5 pr-3 whitespace-nowrap tabular-nums">
                    {formatDate(l.date, "short")}, {l.time}
                  </td>
                  <td className="py-1.5 pr-3">{kind(l.kind)}</td>
                  <td className="py-1.5 pr-3">
                    {l.person}
                    {(l.kind === "reply" || l.kind === "no-reply") && (
                      <span className="block text-[#5f5f5c]">{l.location}</span>
                    )}
                  </td>
                  <td className="py-1.5">{l.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DocSection>

      <DocSection title={t("Consent", "Consentimiento")}>
        <p className="type-small">
          {st.consent.recorded
            ? t(
                `${st.consent.optedIn.length} people were opted in to payday texts at the end of the period. Every text says how to opt out (reply STOP).`,
                `${st.consent.optedIn.length} personas aceptaban los mensajes de día de pago al final del periodo. Cada mensaje dice cómo dejar de recibirlos (responder STOP).`
              )
            : t(
                `${st.consent.optedIn.length} people on the roster were enrolled for payday texts. Every text says how to opt out (reply STOP). Dates of consent are not recorded yet.`,
                `${st.consent.optedIn.length} personas de la lista estaban inscritas para los mensajes de día de pago. Cada mensaje dice cómo dejar de recibirlos (responder STOP). Las fechas de consentimiento aún no se registran.`
              )}
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[28rem] text-left text-xs">
            <thead className="text-[#5f5f5c]">
              <tr className="border-b border-black/10">
                <th className="py-1.5 pr-3 font-medium">{t("Name", "Nombre")}</th>
                <th className="py-1.5 pr-3 font-medium">{t("Location", "Lugar")}</th>
                <th className="py-1.5 pr-3 font-medium">{t("Reads", "Lee")}</th>
                <th className="py-1.5 font-medium">{t("Opted in", "Aceptó")}</th>
              </tr>
            </thead>
            <tbody>
              {st.consent.optedIn.map((p) => (
                <tr key={p.name} className="border-b border-black/[0.06]">
                  <td className="py-1.5 pr-3">{p.name}</td>
                  <td className="py-1.5 pr-3">{p.location}</td>
                  <td className="py-1.5 pr-3">{es ? languageLabel(p.language) : p.language}</td>
                  <td className="py-1.5 text-[#5f5f5c]">
                    {p.since
                      ? `${formatFull(p.since)}${p.how ? ` · ${p.how}` : ""}`
                      : t("Enrolled, date not recorded", "Inscrita, sin fecha registrada")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <DocLabel>{t("Opt-outs during the period", "Bajas durante el periodo")}</DocLabel>
        {st.consent.optOuts.length ? (
          <ul className="type-small">
            {st.consent.optOuts.map((o) => (
              <li key={o.name + o.on}>
                {o.name} · {o.location} · {formatFull(o.on)}
                {o.at ? `, ${o.at}` : ""}
                {o.how ? ` · ${o.how}` : ""}
              </li>
            ))}
          </ul>
        ) : (
          <p className="type-small text-[#5f5f5c]">
            {t("No one opted out during this period.", "Nadie se dio de baja en este periodo.")}
          </p>
        )}
      </DocSection>

      <DocSection title={t("About this statement", "Sobre este informe")}>
        <p className="type-small">
          {t(
            "FairShift keeps a dated, append-only record. Entries are added as they happen and are never edited; a correction is a new entry. This statement is a copy of the entries for the period and locations above.",
            "FairShift guarda un registro fechado al que solo se agregan entradas. Las entradas se agregan cuando ocurren y nunca se editan; una corrección es una entrada nueva. Este informe es una copia de las entradas del periodo y los lugares indicados."
          )}
        </p>
        <p className="mt-2 type-small text-[#5f5f5c]">
          {t(
            "Fingerprint (SHA-256) of the entries in this statement. It is the same in English and Spanish. If any entry changes, the fingerprint changes.",
            "Huella (SHA-256) de las entradas de este informe. Es la misma en inglés y en español. Si cambia cualquier entrada, cambia la huella."
          )}
        </p>
        <p className="mt-1 text-xs break-all tabular-nums">{hash || "…"}</p>
      </DocSection>

      {/* the footer each PDF page carries */}
      <footer className="mt-10 flex flex-col gap-1 border-t border-black/10 pt-3 text-[0.7rem] text-[#5f5f5c] sm:flex-row sm:justify-between sm:gap-6">
        <span className="flex items-start gap-1.5">
          <HugeiconsIcon icon={SquareLock02Icon} strokeWidth={1.75} aria-hidden className="mt-px size-3 shrink-0" />
          <span>
            {t(
              `Generated by FairShift on ${generated}. Entries are timestamped and can't be edited.`,
              `Generado por FairShift el ${generated}. Las entradas tienen fecha y hora y no se pueden editar.`
            )}
          </span>
        </span>
        <span className="shrink-0">{st.number}</span>
      </footer>
    </article>
  )
}

function DocSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h3 className="border-b border-black pb-2 type-label">{title}</h3>
      <div className="mt-3">{children}</div>
    </section>
  )
}

function DocLabel({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 mb-1 type-small font-medium">{children}</p>
}

function Pair({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-[#5f5f5c]">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  )
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div>
      <dt className="type-small text-[#5f5f5c]">{label}</dt>
      <dd className={cn("mt-0.5 text-xl tabular-nums", warn && "text-warning")}>{value}</dd>
    </div>
  )
}
