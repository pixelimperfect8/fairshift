"use client"

// The record as an event log: every check-in sent, every reply received, every
// concern raised, routed and addressed, one dated row each, newest first and
// grouped by day. Nothing here can be changed. Choose a row to open its detail
// on the side: the full entry, the conversation behind it, and related events.
import { useEffect, useMemo, useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  AlarmClockIcon,
  Alert02Icon,
  ArrowRight01Icon,
  Notification01Icon,
  Calendar03Icon,
  Link04Icon,
  CheckmarkCircle02Icon,
  Download01Icon,
  Message01Icon,
  Route01Icon,
  Search01Icon,
  SentIcon,
  SquareLock02Icon,
  UserCheck01Icon,
} from "@hugeicons/core-free-icons"
import type { IconSvgElement } from "@hugeicons/react"

import { Badge } from "@/components/ui/badge"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { formatDate, languageLabel, plural } from "../_lib/data"
import { useT } from "../_lib/i18n"
import { setLocationFilter, useLocationFilter } from "../_lib/org"
import {
  buildLedger,
  checkinThread,
  entryNo,
  type Checkin,
  type ConcernDetail,
  type Entry,
} from "../_lib/ledger"
import type { State } from "../_lib/store"
import { helpReply, inviteText, msgLang, startReply, stopReply, yesReply } from "../_lib/messages"
import { TextThread } from "./consent-ui"
import { useWorkerStatuses } from "../_lib/worker-status"
import { inDays, daysUntil } from "./dashboard-shared"
import {
  AnswerMarks,
  RoutingNote,
  ShowMore,
  ThreadView,
  usePaged,
} from "./record"
import { SentPreviewLink } from "./concern-messages"

type Kind = "check-in" | "reply" | "raised" | "routed" | "alert" | "reminder" | "addressed" | "exported" | "consent" | "payroll"
type Filter = "all" | "check-ins" | "replies" | "concerns" | "messages" | "notes" | "people"

const kindsFor: Record<Filter, Kind[]> = {
  all: ["check-in", "reply", "raised", "routed", "alert", "reminder", "addressed", "exported", "consent", "payroll"],
  "check-ins": ["check-in"],
  replies: ["reply"],
  concerns: ["raised", "routed", "alert"],
  messages: ["alert", "reminder"],
  notes: ["addressed"],
  people: ["consent", "payroll"],
}

export type LogEvent = {
  /** stable and never reused: the ledger number, or check-in.reply for replies */
  id: string
  date: string
  time: string
  kind: Kind
  title: string
  /** who or where, for the second line and the search */
  who: string
  where?: string
  entry?: Entry
  checkin?: Checkin
  concern?: ConcernDetail
  /** for a reply, the number of the check-in it answers */
  parent?: string
  /** for a check-in, the people it reached who did not reply */
  quiet?: string[]
}

const minutes = (t: string) => {
  const [, h, m, ap] = t.match(/(\d+):(\d+) (AM|PM)/) ?? ["", "0", "0", "AM"]
  return ((+h % 12) + (ap === "PM" ? 12 : 0)) * 60 + +m
}

/** Every event on record, newest first. */
export function buildEvents(state: State, t: ReturnType<typeof useT>) {
  const { entries, concerns, checkins } = buildLedger(state)
  const events: LogEvent[] = []
  for (const e of entries) {
    const concern = concerns.find((c) => c.id === e.concernId)
    events.push({
      id: entryNo(e.no),
      date: e.date,
      time: e.time,
      kind: e.kind,
      title:
        e.kind === "check-in" || e.kind === "consent" || e.kind === "payroll"
          ? e.title
          : e.kind === "raised"
            ? t(`Concern raised: ${e.title}`, `Inquietud recibida: ${e.title}`)
            : e.kind === "routed"
              ? t(`Routed to ${concern?.sentTo}`, `Redirigida a ${concern?.sentTo}`)
              : e.kind === "exported"
                ? t(`Exported: ${e.title}`, `Exportado: ${e.title}`)
                : e.kind === "alert"
                  ? t(`Urgent alert sent: ${e.title}`, `Aviso urgente enviado: ${e.title}`)
                  : e.kind === "reminder"
                    ? t(`Reminder sent: ${e.title}`, `Recordatorio enviado: ${e.title}`)
                    : t(`Addressed: ${e.title}`, `Atendida: ${e.title}`),
      who:
        e.kind === "check-in"
          ? "FairShift"
          : e.kind === "alert" || e.kind === "reminder"
            ? t(`To ${e.to ?? ""}`, `A ${e.to ?? ""}`)
          : e.kind === "addressed" || e.kind === "exported" || e.kind === "payroll"
            ? e.by
            : e.kind === "consent"
              ? (e.person ?? e.by)
            : (concern?.threads.map((th) => th.worker.name).join(", ") ?? ""),
      where: e.where,
      entry: e,
      concern,
      quiet:
        e.kind === "check-in"
          ? checkins
              .filter((c) => c.payday === e.payday && !c.answered)
              .map((c) => c.worker.name)
              .sort()
          : undefined,
    })
    if (e.kind === "check-in") {
      let n = 0
      checkins
        .filter((c) => c.payday === e.payday && c.answered)
        .sort((a, b) => a.worker.name.localeCompare(b.worker.name))
        .forEach((c) => {
          events.push({
            id: `${entryNo(e.no)}.${String(++n).padStart(2, "0")}`,
            date: c.payday,
            time: c.answers.find((a) => a.time)?.time ?? e.time,
            kind: "reply",
            title: t(`Reply from ${c.worker.name}`, `Respuesta de ${c.worker.name}`),
            who: c.worker.name,
            where: c.worker.location,
            checkin: c,
            parent: entryNo(e.no),
            entry: e,
          })
        })
    }
  }
  return events.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      minutes(b.time) - minutes(a.time) ||
      b.id.localeCompare(a.id)
  )
}

const KIND: Record<Kind, { icon: typeof SentIcon; tone: string }> = {
  "check-in": { icon: SentIcon, tone: "text-primary" },
  reply: { icon: Message01Icon, tone: "text-muted-foreground" },
  raised: { icon: Alert02Icon, tone: "text-warning" },
  routed: { icon: Route01Icon, tone: "text-muted-foreground" },
  alert: { icon: Notification01Icon, tone: "text-destructive" },
  reminder: { icon: AlarmClockIcon, tone: "text-muted-foreground" },
  addressed: { icon: CheckmarkCircle02Icon, tone: "text-[#16a34a]" },
  exported: { icon: Download01Icon, tone: "text-muted-foreground" },
  consent: { icon: UserCheck01Icon, tone: "text-muted-foreground" },
  payroll: { icon: Link04Icon, tone: "text-muted-foreground" },
}

/** The name of each kind of event, as the type tooltip and the detail say it. */
function kindLabel(t: ReturnType<typeof useT>, k: Kind) {
  return {
    "check-in": t("Check-in sent", "Check-in enviado"),
    reply: t("Reply received", "Respuesta recibida"),
    raised: t("Concern raised", "Inquietud recibida"),
    routed: t("Concern routed", "Inquietud redirigida"),
    alert: t("Urgent alert sent", "Aviso urgente enviado"),
    reminder: t("Reminder sent", "Recordatorio enviado"),
    addressed: t("Concern addressed", "Inquietud atendida"),
    exported: t("Exported", "Exportado"),
    consent: t("Opt-in or opt-out", "Alta o baja"),
    payroll: t("Payroll connection", "Conexión de nómina"),
  }[k]
}

/** An icon tile that names its event type on hover or focus. */
function TypeTip({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<span />}
        aria-label={label}
        className={cn("cursor-default", className)}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** The type of an event as a small round tile; with a label, it has a tooltip. */
function KindIcon({
  kind,
  className,
  label,
}: {
  kind: Kind
  className?: string
  label?: string
}) {
  const k = KIND[kind]
  const tile = cn(
    "grid size-7 shrink-0 place-items-center rounded-full bg-foreground/[0.05]",
    k.tone,
    className
  )
  const icon = (
    <HugeiconsIcon
      icon={k.icon}
      strokeWidth={1.75}
      aria-hidden
      className="size-3.5"
    />
  )
  return label ? (
    <TypeTip label={label} className={tile}>
      {icon}
    </TypeTip>
  ) : (
    <span aria-hidden className={tile}>
      {icon}
    </span>
  )
}

/** A note page with its corner folded, for the note behind an addressed concern. */
const NoteIcon: IconSvgElement = [
  ["path", { d: "M4 6C4 4.34315 5.34315 3 7 3H17C18.6569 3 20 4.34315 20 6V14L15 21H7C5.34315 21 4 19.6569 4 18V6Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M20 14H17C15.8954 14 15 14.8954 15 16V21", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M8 8H16", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M8 12H12", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "3" }],
]

/**
 * The note an owner wrote when marking a concern addressed, opened from a small
 * page mark beside the row title. It opens without opening the row.
 */
function NotePeek({ note }: { note: string }) {
  const t = useT()
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()
  return (
    <Popover>
      <PopoverTrigger
        nativeButton={false}
        render={<span />}
        aria-label={t("Show note", "Ver nota")}
        onClick={stop}
        className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.03] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-popup-open:text-foreground"
      >
        <HugeiconsIcon
          icon={NoteIcon}
          strokeWidth={1.75}
          aria-hidden
          className="size-4"
        />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        onClick={stop}
        className="w-72 max-w-[calc(100vw-32px)] gap-0 p-3"
      >
        <p className="type-small font-medium text-foreground">
          {t("Note", "Nota")}
        </p>
        <p className="mt-1 type-small whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">
          {note}
        </p>
      </PopoverContent>
    </Popover>
  )
}

/**
 * The type and payday filters: the design system's Select, so the open list
 * looks like the rest of the prototype. Base UI shows the chosen value's label
 * through our own span, and "" (any) is carried as a sentinel.
 */
const ANY = "__any"
function FilterSelect({
  ariaLabel,
  value,
  onChange,
  options,
}: {
  ariaLabel: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}) {
  const chosen = options.find((o) => o.value === value)
  return (
    <Select
      value={value === "" ? ANY : value}
      onValueChange={(v) => onChange(v === ANY || v == null ? "" : String(v))}
    >
      <SelectTrigger className="w-full" aria-label={ariaLabel}>
        <span
          data-slot="select-value"
          className="flex flex-1 truncate text-left"
        >
          {chosen?.label ?? ""}
        </span>
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value || ANY} value={o.value === "" ? ANY : o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/**
 * The column heads stay in view under the dashboard's pinned tab bar while the
 * log scrolls. The bar's top and height are measured, so the heads sit right
 * under it (64px header + 16px band strip + the bar) at any width.
 */
function StickyHead(props: React.ComponentProps<"div">) {
  const [top, setTop] = useState<number | undefined>(undefined)
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>("[data-dash-tabs]")
    if (!bar) return
    const measure = () =>
      setTop(
        Math.round(
          (parseFloat(getComputedStyle(bar).top) || 0) +
            bar.getBoundingClientRect().height
        )
      )
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(bar)
    window.addEventListener("resize", measure)
    return () => {
      ro.disconnect()
      window.removeEventListener("resize", measure)
    }
  }, [])
  return <div {...props} style={{ ...props.style, top: top ?? 0 }} />
}

export function EventLog({
  state,
  className,
  allow,
}: {
  state: State
  className?: string
  /**
   * What the person viewing may see (see _lib/access.ts): events, and the
   * people listed as not replying to a check-in. Leave out to show everything.
   */
  allow?: { event: (e: LogEvent) => boolean; person: (name: string, location: string) => boolean }
}) {
  const t = useT()
  const { profile, workers } = state
  const { paydays } = buildLedger(state)
  const events = useMemo(() => {
    const all = buildEvents(state, t)
    if (!allow) return all
    const where = new Map(workers.map((w) => [w.name, w.location]))
    return all
      .filter(allow.event)
      // consent entries follow the same rule as people: their locations, never themselves
      .filter((e) => e.kind !== "consent" || !e.entry?.person || allow.person(e.entry.person, e.where ?? where.get(e.entry.person) ?? ""))
      .map((e) =>
        e.quiet
          ? { ...e, quiet: e.quiet.filter((n) => allow.person(n, where.get(n) ?? "")) }
          : e.kind === "consent" && e.entry?.people
            ? { ...e, entry: { ...e.entry, people: e.entry.people.filter((n) => allow.person(n, where.get(n) ?? "")) } }
            : e
      )
  }, [state, t, allow, workers])
  // the next check-in goes only to people who said yes (worker-status.ts)
  const statuses = useWorkerStatuses(state)
  const receiving = workers.filter((w) =>
    ["active", "opted-in", "not-answering"].includes(statuses.get(w.id)?.status ?? "")
  ).length
  const [filter, setFilter] = useState<Filter>("all")
  const [payday, setPayday] = useState("")
  const [query, setQuery] = useState("")
  const [openId, setOpenId] = useState<string | null>(null)

  // the location chosen in the business menu narrows the record too; check-ins
  // went to everyone, so they stay
  const location = useLocationFilter()
  const q = query.trim().toLowerCase()
  const rows = events.filter(
    (e) =>
      (!location || e.kind === "check-in" || ((e.kind === "exported" || e.kind === "payroll") && !e.where) || e.where === location) &&
      kindsFor[filter].includes(e.kind) &&
      (!payday ||
        (e.kind === "addressed"
          ? e.concern?.raised === payday
          : e.date === payday)) &&
      (!q ||
        [e.id, e.title, e.who, e.where ?? "", formatDate(e.date), e.time]
          .join(" ")
          .toLowerCase()
          .includes(q))
  )
  const paged = usePaged(rows, 30)
  const reset = () => paged.reset()

  // group the shown rows by day, as a statement would
  const days: { date: string; rows: LogEvent[] }[] = []
  for (const e of paged.shown) {
    const last = days.at(-1)
    if (last?.date === e.date) last.rows.push(e)
    else days.push({ date: e.date, rows: [e] })
  }
  const filtered = filter !== "all" || !!payday || !!q
  const current = events.find((e) => e.id === openId) ?? null

  return (
    <div className={className}>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_11rem]">
        <InputGroup>
          <InputGroupInput
            type="search"
            aria-label={t("Search the record", "Buscar en el registro")}
            placeholder={t(
              "Search people, places or entry numbers",
              "Busca personas, lugares o números de entrada"
            )}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              reset()
            }}
          />
          <InputGroupAddon>
            <HugeiconsIcon icon={Search01Icon} strokeWidth={2} />
          </InputGroupAddon>
        </InputGroup>
        <FilterSelect
          ariaLabel={t("Type of event", "Tipo de evento")}
          value={filter}
          onChange={(v) => {
            setFilter(v as Filter)
            reset()
          }}
          options={[
            { value: "all", label: t("All events", "Todos los eventos") },
            { value: "check-ins", label: t("Check-ins sent", "Check-ins enviados") },
            { value: "replies", label: t("Replies", "Respuestas") },
            { value: "concerns", label: t("Concerns", "Inquietudes") },
            { value: "messages", label: t("Alerts and reminders", "Avisos y recordatorios") },
            { value: "notes", label: t("Addressed notes", "Notas de atención") },
            { value: "people", label: t("Opt-ins and opt-outs", "Altas y bajas") },
          ]}
        />
        <FilterSelect
          ariaLabel={t("Payday", "Día de pago")}
          value={payday}
          onChange={(v) => {
            setPayday(v)
            reset()
          }}
          options={[
            { value: "", label: t("Every payday", "Todos los días de pago") },
            ...paydays.map((p) => ({ value: p.iso, label: formatDate(p.iso) })),
          ]}
        />
      </div>

      {/* no count line: only a way back when the list is narrowed */}
      {(location || filtered) && (
        <div className="mt-4 type-small text-muted-foreground">
          {location && (
            <>
              {t(`${location} only`, `Solo ${location}`)}
              {" · "}
              <button
                type="button"
                className="text-foreground underline-offset-4 hover:underline"
                onClick={() => setLocationFilter("")}
              >
                {t("Show all locations", "Ver todos los lugares")}
              </button>
            </>
          )}
          {location && filtered && " · "}
          {filtered && (
            <button
              type="button"
              className="text-foreground underline-offset-4 hover:underline"
              onClick={() => {
                setFilter("all")
                setPayday("")
                setQuery("")
                reset()
              }}
            >
              {t("Clear filters", "Quitar filtros")}
            </button>
          )}
        </div>
      )}

      {/* clip, not hidden, keeps the rounded corners without breaking sticky */}
      <div
        className="mt-4 rounded-xl border bg-background"
        style={{ overflow: "clip" }}
      >
        {/* column heads, pinned under the tab bar while the log scrolls */}
        <StickyHead
          aria-hidden
          data-records-head
          className="sticky z-10 hidden grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,14rem)_6.5rem_1rem] gap-4 border-b bg-background px-4 py-2.5 type-small text-muted-foreground md:grid"
        >
          <span>{t("Time", "Hora")}</span>
          <span>{t("Event", "Evento")}</span>
          <span>{t("Person or place", "Persona o lugar")}</span>
          <span className="text-right">{t("Entry", "Entrada")}</span>
          <span />
        </StickyHead>

        {!filtered && (
          <DayGroup label={t("Scheduled", "Programado")}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 md:grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,14rem)_6.5rem_1rem]">
              <span className="hidden type-small text-muted-foreground tabular-nums md:block">
                4:00 PM
              </span>
              <span className="flex min-w-0 items-center gap-3">
                <TypeTip
                  label={t("Scheduled check-in", "Check-in programado")}
                  className="grid size-7 shrink-0 place-items-center rounded-full border border-dashed border-foreground/25 text-muted-foreground"
                >
                  <HugeiconsIcon
                    icon={Calendar03Icon}
                    strokeWidth={1.75}
                    aria-hidden
                    className="size-3.5"
                  />
                </TypeTip>
                <span className="min-w-0">
                  <span className="block truncate type-small font-medium">
                    {t("Next check-in", "Próximo check-in")}{" "}
                    <span className="font-normal text-muted-foreground">
                      · {formatDate(profile.nextPayday, "short")},{" "}
                      {inDays(daysUntil(profile.nextPayday))}
                    </span>
                  </span>
                </span>
              </span>
              <span className="hidden truncate type-small text-muted-foreground md:block">
                {t(
                  plural(receiving, "worker", "workers"),
                  plural(receiving, "trabajador", "trabajadores")
                )}
              </span>
              <span className="text-right type-small text-muted-foreground">
                {t("Pending", "Pendiente")}
              </span>
              <span className="hidden md:block" />
            </div>
          </DayGroup>
        )}

        {rows.length === 0 ? (
          <p className="px-4 py-10 text-center type-small text-muted-foreground">
            {q ? (
              <>
                {t("Nothing on record matches", "Nada en el registro coincide con")}{" "}
                &ldquo;{query.trim()}&rdquo;.
              </>
            ) : (
              t("No events of this kind yet.", "Aún no hay eventos de este tipo.")
            )}
          </p>
        ) : (
          days.map((d) => (
            <DayGroup key={d.date} label={formatDate(d.date)}>
              <ul>
                {d.rows.map((e) => (
                  <li key={e.id} className="border-t first:border-t-0">
                    <EventRow event={e} onOpen={() => setOpenId(e.id)} />
                  </li>
                ))}
              </ul>
            </DayGroup>
          ))
        )}
      </div>

      <ShowMore
        more={paged.more}
        onClick={paged.showMore}
        noun={t("events", "eventos")}
      />

      <EventSheet
        event={current}
        events={events}
        business={profile.name}
        state={state}
        onOpen={setOpenId}
        onClose={() => setOpenId(null)}
      />
    </div>
  )
}

function DayGroup({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <section className="border-t first:border-t-0 md:[&:nth-child(2)]:border-t-0">
      <h3 className="bg-[var(--paper-softer)] px-4 py-2 type-small font-medium text-muted-foreground">
        {label}
      </h3>
      <div className="border-t">{children}</div>
    </section>
  )
}

function EventRow({ event: e, onOpen }: { event: LogEvent; onOpen: () => void }) {
  const t = useT()
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.04] focus-visible:outline-none md:grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,14rem)_6.5rem_1rem]"
    >
      <span className="hidden type-small text-muted-foreground tabular-nums md:block">
        {e.time}
      </span>
      <span className="flex min-w-0 items-center gap-3">
        <KindIcon kind={e.kind} label={kindLabel(t, e.kind)} />
        <span className="min-w-0">
          {/* a reply's marks and an addressed concern's note sit by the title */}
          {(e.kind === "reply" && e.checkin) ||
          (e.kind === "addressed" && e.entry) ? (
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate type-small font-medium">{e.title}</span>
              <span className="inline-flex shrink-0">
                {e.kind === "reply" && e.checkin ? (
                  <AnswerMarks checkin={e.checkin} />
                ) : (
                  e.entry && <NotePeek note={e.entry.detail} />
                )}
              </span>
            </span>
          ) : (
            <span className="block truncate type-small font-medium">
              {e.title}
            </span>
          )}
          <span className="flex min-w-0 items-center gap-2 type-small text-muted-foreground">
            {(e.kind === "reply" && e.checkin) ||
            (e.kind === "addressed" && e.entry) ? (
              // the person moves to its own column from md up
              <span className="truncate md:hidden">{e.who}</span>
            ) : e.kind === "check-in" && e.entry ? (
              <span className="truncate">{e.entry.detail.split(". ")[0]}.</span>
            ) : (
              <span className="truncate">
                {e.kind === "routed"
                  ? t("Routed by the manager rule", "Redirigida por la regla de encargados")
                  : e.kind === "consent"
                    ? e.entry?.detail
                    : e.who}
              </span>
            )}
            <span className="shrink-0 tabular-nums md:hidden">· {e.time}</span>
          </span>
        </span>
      </span>
      <span className="hidden min-w-0 md:block">
        <span className="block truncate type-small">
          {e.kind === "reply" || e.kind === "addressed" || e.kind === "consent" ? e.who : (e.where ?? t("Everyone", "Todos"))}
        </span>
        {(e.kind === "reply" || e.kind === "addressed" || e.kind === "consent") && e.where && (
          <span className="block truncate type-small text-muted-foreground">
            {e.where}
          </span>
        )}
      </span>
      <span className="text-right font-mono text-xs text-muted-foreground tabular-nums">
        {e.id}
      </span>
      <HugeiconsIcon
        icon={ArrowRight01Icon}
        strokeWidth={1.75}
        aria-hidden
        className="hidden size-4 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground md:block"
      />
    </button>
  )
}

// ---- the detail on the side ------------------------------------------------------

function EventSheet({
  event: e,
  events,
  business,
  state,
  onOpen,
  onClose,
}: {
  event: LogEvent | null
  events: LogEvent[]
  business: string
  state: State
  onOpen: (id: string) => void
  onClose: () => void
}) {
  const t = useT()
  const kindName = (k: Kind) => kindLabel(t, k)

  const related = e
    ? events.filter(
        (x) =>
          x.id !== e.id &&
          ((e.concern && x.concern?.id === e.concern.id) ||
            (e.kind === "reply" && x.id === e.parent))
      )
    : []
  const replies =
    e?.kind === "check-in"
      ? events
          .filter((x) => x.parent === e.id)
          .sort((a, b) => a.id.localeCompare(b.id))
      : []
  const quiet = e?.quiet ?? []

  return (
    <Sheet open={!!e} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto data-[side=right]:sm:max-w-xl"
      >
        {e && (
          <>
            <SheetHeader className="gap-3 border-b p-6 pr-14">
              <div className="flex items-center gap-2">
                <KindIcon kind={e.kind} className="size-6" />
                <span className="type-small text-muted-foreground">
                  {kindName(e.kind)}
                </span>
              </div>
              <SheetTitle className="type-row">
                {(e.kind === "raised" || e.kind === "addressed") && e.concern
                  ? e.concern.what
                  : e.title}
              </SheetTitle>
              <SheetDescription className="flex items-center gap-1.5">
                <HugeiconsIcon
                  icon={SquareLock02Icon}
                  strokeWidth={1.75}
                  aria-hidden
                  className="size-3.5"
                />
                {t(
                  `Entry ${e.id} · ${formatDate(e.date)}, ${e.time}`,
                  `Entrada ${e.id} · ${formatDate(e.date)}, ${e.time}`
                )}
              </SheetDescription>
            </SheetHeader>

            <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-2.5 border-b p-6 type-small">
              <Field label={t("Entry", "Entrada")}>
                <span className="font-mono text-xs">{e.id}</span>
              </Field>
              <Field label={t("Recorded", "Registrada")}>
                {formatDate(e.date)}, {e.time}
              </Field>
              <Field label={t("Type", "Tipo")}>{kindName(e.kind)}</Field>
              {e.kind === "reply" && e.checkin && (
                <>
                  <Field label={t("From", "De")}>{e.checkin.worker.name}</Field>
                  <Field label={t("Reads", "Lee")}>
                    {t(
                      e.checkin.worker.language,
                      languageLabel(e.checkin.worker.language)
                    )}
                  </Field>
                  <Field label={t("Manager", "Encargado")}>
                    {e.checkin.worker.manager || "—"}
                  </Field>
                  <Field label={t("In reply to", "En respuesta a")}>
                    <button
                      type="button"
                      className="font-mono text-xs underline-offset-4 hover:underline"
                      onClick={() => e.parent && onOpen(e.parent)}
                    >
                      {e.parent}
                    </button>
                  </Field>
                </>
              )}
              {e.where && (
                <Field label={t("Location", "Lugar")}>{e.where}</Field>
              )}
              {e.concern && e.kind !== "addressed" && (
                <Field label={t("Status", "Estado")}>
                  <Badge variant={e.concern.addressedOn ? "success" : "warning"}>
                    {e.concern.addressedOn
                      ? t("Addressed", "Atendida")
                      : t("Open", "Abierta")}
                  </Badge>
                </Field>
              )}
              <Field label={t("Recorded by", "Registrada por")}>
                {e.kind === "addressed" || e.kind === "exported" || e.kind === "payroll"
                  ? e.who
                  : e.kind === "consent" && e.entry?.consent?.how === "owner"
                    ? e.entry.by
                    : "FairShift"}
              </Field>
            </dl>

            <div className="flex flex-col gap-8 p-6">
              {e.kind === "reply" && e.checkin && (
                <Block title={t("Conversation", "Conversación")}>
                  <div className="rounded-lg bg-[var(--paper-soft)] p-4">
                    <ThreadView
                      thread={checkinThread(e.checkin, business)}
                      date={e.date}
                      heading={false}
                    />
                  </div>
                </Block>
              )}

              {(e.kind === "raised" || e.kind === "routed") && e.concern && (
                <>
                  {e.kind === "routed" && <RoutingNote concern={e.concern} />}
                  <Block
                    title={t(
                      plural(e.concern.threads.length, "conversation", "conversations"),
                      plural(e.concern.threads.length, "conversación", "conversaciones")
                    )}
                  >
                    <div className="flex flex-col gap-3">
                      {e.concern.threads.map((th) => (
                        <div
                          key={th.worker.name}
                          className="rounded-lg bg-[var(--paper-soft)] p-4"
                        >
                          <ThreadView thread={th} date={e.concern!.raised} />
                        </div>
                      ))}
                    </div>
                  </Block>
                </>
              )}

              {e.kind === "addressed" && e.entry && (
                <Block title={t("Note", "Nota")}>
                  <blockquote className="border-l-2 border-[#16a34a]/50 pl-4 type-body">
                    {e.entry.detail}
                  </blockquote>
                  <p className="mt-2 type-small text-muted-foreground">
                    {t(
                      `${e.who}, ${formatDate(e.date)} at ${e.time}`,
                      `${e.who}, ${formatDate(e.date)} a las ${e.time}`
                    )}
                  </p>
                </Block>
              )}

              {(e.kind === "exported" || e.kind === "payroll") && e.entry && (
                <p className="type-small text-muted-foreground">{e.entry.detail}</p>
              )}

              {e.kind === "consent" && e.entry && (
                <ConsentDetail entry={e.entry} state={state} business={business} />
              )}
              {(e.kind === "alert" || e.kind === "reminder") && e.entry && (
                <Block title={t("What was sent", "Qué se envió")}>
                  <p className="type-body">{e.entry.detail}</p>
                  {e.concern && <SentPreviewLink concern={e.concern} entry={e.entry} />}
                </Block>
              )}

              {e.kind === "check-in" && e.entry && (
                <>
                  <p className="type-small text-muted-foreground">
                    {e.entry.detail}
                  </p>
                  <Block
                    title={t(
                      `Replies (${replies.length})`,
                      `Respuestas (${replies.length})`
                    )}
                  >
                    <ul className="border-t">
                      {replies.map((r) => (
                        <li key={r.id} className="border-b">
                          <button
                            type="button"
                            onClick={() => onOpen(r.id)}
                            className="-mx-2 grid w-[calc(100%+1rem)] grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 rounded-md px-2 py-2.5 text-left hover:bg-foreground/[0.04]"
                          >
                            <span className="truncate type-small">{r.who}</span>
                            {r.checkin && <AnswerMarks checkin={r.checkin} />}
                            <span className="font-mono text-xs text-muted-foreground">
                              {r.id}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </Block>
                  {quiet.length > 0 && (
                    <Block
                      title={t(
                        `No reply (${quiet.length})`,
                        `Sin respuesta (${quiet.length})`
                      )}
                    >
                      <p className="type-small text-muted-foreground">
                        {quiet.join(", ")}
                      </p>
                    </Block>
                  )}
                </>
              )}

              {related.length > 0 && (
                <Block title={t("Related events", "Eventos relacionados")}>
                  <ul className="border-t">
                    {related.map((r) => (
                      <li key={r.id} className="border-b">
                        <button
                          type="button"
                          onClick={() => onOpen(r.id)}
                          className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 py-2.5 text-left hover:bg-foreground/[0.04]"
                        >
                          <KindIcon kind={r.kind} className="size-6" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate type-small">
                              {kindName(r.kind)}
                            </span>
                            <span className="block type-small text-muted-foreground tabular-nums">
                              {formatDate(r.date, "short")}, {r.time}
                            </span>
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {r.id}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </Block>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  )
}

function Block({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section>
      <h3 className="mb-3 type-label">{title}</h3>
      {children}
    </section>
  )
}

/**
 * A consent entry in full: what it means, and for anything sent or texted, the
 * exchange as the person's phone shows it. Opt-outs are recorded calmly: the
 * owner has nothing to do, and is never asked to chase anyone.
 */
function ConsentDetail({
  entry,
  state,
  business,
}: {
  entry: Entry
  state: State
  business: string
}) {
  const t = useT()
  const c = entry.consent
  const person = [...state.workers, ...(state.removed ?? [])].find((w) => w.name === entry.person)
  const lang = msgLang(person?.language ?? "English")
  const lines: { from: "fairshift" | "worker"; text: string }[] = []
  if (c && person) {
    if ((c.kind === "invited" || c.kind === "reminded") && !(entry.people && entry.people.length > 1))
      lines.push(...inviteText(lang, person, business).map((text) => ({ from: "fairshift" as const, text })))
    if (c.kind === "opted-in" && c.how === "text")
      lines.push({ from: "worker", text: "YES" }, { from: "fairshift", text: yesReply(lang, business) })
    if (c.kind === "opted-out" && c.how === "text")
      lines.push({ from: "worker", text: "STOP" }, { from: "fairshift", text: stopReply(lang, business) })
    if (c.kind === "restarted")
      lines.push({ from: "worker", text: "START" }, { from: "fairshift", text: startReply(lang, business) })
    if (c.kind === "help")
      lines.push({ from: "worker", text: "HELP" }, { from: "fairshift", text: helpReply(lang, business) })
  }
  const people = entry.people ?? []
  return (
    <>
      <p className="type-body">{entry.detail}</p>
      {c?.kind === "opted-out" && (
        <p className="type-small text-muted-foreground">
          {t(
            "Check-ins are voluntary, so there's nothing you need to do. Only they can rejoin, by texting START.",
            "Los check-ins son voluntarios, así que no necesitas hacer nada. Solo esa persona puede volver, enviando START."
          )}
        </p>
      )}
      {c?.kind === "opted-in" && (
        <Block title={t("Consent on record", "Consentimiento registrado")}>
          <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-2 type-small">
            <Field label={t("How", "Cómo")}>
              {c.how === "text"
                ? t("Replied YES to the invite text", "Respondió YES al mensaje de invitación")
                : t("Chose Yes on the consent page", "Eligió Sí en la página de consentimiento")}
            </Field>
            <Field label={t("Texts in", "Mensajes en")}>
              {t(c.lang ?? "English", languageLabel(c.lang ?? "English"))}
            </Field>
            <Field label={t("Wording", "Texto")}>{c.wording}</Field>
          </dl>
        </Block>
      )}
      {lines.length > 0 && (
        <Block title={t("As their phone shows it", "Como lo muestra su teléfono")}>
          <TextThread lang={lang} lines={lines} />
        </Block>
      )}
      {people.length > 1 && (
        <Block title={t(`Sent to (${people.length})`, `Enviadas a (${people.length})`)}>
          <p className="type-small text-muted-foreground">{[...people].sort().join(", ")}</p>
        </Block>
      )}
    </>
  )
}
