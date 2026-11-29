"use client"

// The record as an event log: every check-in sent, every reply received, every
// concern raised, routed and addressed, one dated row each, newest first and
// grouped by day. Nothing here can be changed. Choose a row to open its detail
// on the side: the full entry, the conversation behind it, and related events.
import { useMemo, useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Alert02Icon,
  ArrowRight01Icon,
  Calendar03Icon,
  CheckmarkCircle02Icon,
  Message01Icon,
  Route01Icon,
  Search01Icon,
  SentIcon,
  SquareLock02Icon,
} from "@hugeicons/core-free-icons"

import { Badge } from "@/components/ui/badge"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

import { formatDate, languageLabel, plural } from "../_lib/data"
import { useT } from "../_lib/i18n"
import {
  buildLedger,
  checkinThread,
  entryNo,
  type Checkin,
  type ConcernDetail,
  type Entry,
} from "../_lib/ledger"
import type { State } from "../_lib/store"
import { inDays, daysUntil } from "./dashboard-shared"
import {
  AnswerMarks,
  RoutingNote,
  ShowMore,
  summaryText,
  ThreadView,
  usePaged,
} from "./record"

type Kind = "check-in" | "reply" | "raised" | "routed" | "addressed"
type Filter = "all" | "check-ins" | "replies" | "concerns" | "notes"

const kindsFor: Record<Filter, Kind[]> = {
  all: ["check-in", "reply", "raised", "routed", "addressed"],
  "check-ins": ["check-in"],
  replies: ["reply"],
  concerns: ["raised", "routed"],
  notes: ["addressed"],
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
        e.kind === "check-in"
          ? e.title
          : e.kind === "raised"
            ? t(`Concern raised: ${e.title}`, `Inquietud recibida: ${e.title}`)
            : e.kind === "routed"
              ? t(`Routed to ${concern?.sentTo}`, `Redirigida a ${concern?.sentTo}`)
              : t(`Addressed: ${e.title}`, `Atendida: ${e.title}`),
      who:
        e.kind === "check-in"
          ? "FairShift"
          : e.kind === "addressed"
            ? e.by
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
  addressed: { icon: CheckmarkCircle02Icon, tone: "text-[#16a34a]" },
}

function KindIcon({ kind, className }: { kind: Kind; className?: string }) {
  const k = KIND[kind]
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-full bg-foreground/[0.05]",
        k.tone,
        className
      )}
    >
      <HugeiconsIcon icon={k.icon} strokeWidth={1.75} className="size-3.5" />
    </span>
  )
}

export function EventLog({
  state,
  className,
}: {
  state: State
  className?: string
}) {
  const t = useT()
  const { profile, workers } = state
  const { paydays } = buildLedger(state)
  const events = useMemo(() => buildEvents(state, t), [state, t])
  const [filter, setFilter] = useState<Filter>("all")
  const [payday, setPayday] = useState("")
  const [query, setQuery] = useState("")
  const [openId, setOpenId] = useState<string | null>(null)

  const q = query.trim().toLowerCase()
  const rows = events.filter(
    (e) =>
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
        <NativeSelect
          className="w-full"
          aria-label={t("Type of event", "Tipo de evento")}
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value as Filter)
            reset()
          }}
        >
          <NativeSelectOption value="all">
            {t("All events", "Todos los eventos")}
          </NativeSelectOption>
          <NativeSelectOption value="check-ins">
            {t("Check-ins sent", "Check-ins enviados")}
          </NativeSelectOption>
          <NativeSelectOption value="replies">
            {t("Replies", "Respuestas")}
          </NativeSelectOption>
          <NativeSelectOption value="concerns">
            {t("Concerns", "Inquietudes")}
          </NativeSelectOption>
          <NativeSelectOption value="notes">
            {t("Addressed notes", "Notas de atención")}
          </NativeSelectOption>
        </NativeSelect>
        <NativeSelect
          className="w-full"
          aria-label={t("Payday", "Día de pago")}
          value={payday}
          onChange={(e) => {
            setPayday(e.target.value)
            reset()
          }}
        >
          <NativeSelectOption value="">
            {t("Every payday", "Todos los días de pago")}
          </NativeSelectOption>
          {paydays.map((p) => (
            <NativeSelectOption key={p.iso} value={p.iso}>
              {formatDate(p.iso)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>

      <div className="mt-6 flex items-center justify-between gap-4 type-small text-muted-foreground">
        <span className="tabular-nums" aria-live="polite">
          {t(
            plural(rows.length, "event", "events"),
            plural(rows.length, "evento", "eventos")
          )}
          {filtered && (
            <>
              {" · "}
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
            </>
          )}
        </span>
        <span className="hidden items-center gap-1.5 sm:inline-flex">
          <HugeiconsIcon
            icon={SquareLock02Icon}
            strokeWidth={1.75}
            aria-hidden
            className="size-3.5"
          />
          {t("Read only", "Solo lectura")}
        </span>
      </div>

      <div className="mt-3 overflow-hidden rounded-xl border bg-background">
        {/* column heads */}
        <div
          aria-hidden
          className="hidden grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,14rem)_6.5rem_1rem] gap-4 border-b px-4 py-2.5 type-small text-muted-foreground md:grid"
        >
          <span>{t("Time", "Hora")}</span>
          <span>{t("Event", "Evento")}</span>
          <span>{t("Person or place", "Persona o lugar")}</span>
          <span className="text-right">{t("Entry", "Entrada")}</span>
          <span />
        </div>

        {!filtered && (
          <DayGroup label={t("Scheduled", "Programado")}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 md:grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,14rem)_6.5rem_1rem]">
              <span className="hidden type-small text-muted-foreground tabular-nums md:block">
                4:00 PM
              </span>
              <span className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden
                  className="grid size-7 shrink-0 place-items-center rounded-full border border-dashed border-foreground/25 text-muted-foreground"
                >
                  <HugeiconsIcon
                    icon={Calendar03Icon}
                    strokeWidth={1.75}
                    className="size-3.5"
                  />
                </span>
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
                  plural(workers.length, "worker", "workers"),
                  plural(workers.length, "trabajador", "trabajadores")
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
        <KindIcon kind={e.kind} />
        <span className="min-w-0">
          <span className="block truncate type-small font-medium">
            {e.title}
          </span>
          <span className="flex min-w-0 items-center gap-2 type-small text-muted-foreground">
            {e.kind === "reply" && e.checkin ? (
              <>
                <AnswerMarks checkin={e.checkin} />
                <span className="truncate">{summaryText(e.checkin)}</span>
              </>
            ) : e.kind === "check-in" && e.entry ? (
              <span className="truncate">{e.entry.detail.split(". ")[0]}.</span>
            ) : e.kind === "addressed" && e.entry ? (
              <span className="truncate">&ldquo;{e.entry.detail}&rdquo;</span>
            ) : (
              <span className="truncate">
                {e.kind === "routed"
                  ? t("Routed by the manager rule", "Redirigida por la regla de encargados")
                  : e.who}
              </span>
            )}
            <span className="shrink-0 tabular-nums md:hidden">· {e.time}</span>
          </span>
        </span>
      </span>
      <span className="hidden min-w-0 md:block">
        <span className="block truncate type-small">
          {e.kind === "reply" || e.kind === "addressed" ? e.who : (e.where ?? t("Everyone", "Todos"))}
        </span>
        {(e.kind === "reply" || e.kind === "addressed") && e.where && (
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
  onOpen,
  onClose,
}: {
  event: LogEvent | null
  events: LogEvent[]
  business: string
  onOpen: (id: string) => void
  onClose: () => void
}) {
  const t = useT()
  const kindName = (k: Kind) =>
    ({
      "check-in": t("Check-in sent", "Check-in enviado"),
      reply: t("Reply received", "Respuesta recibida"),
      raised: t("Concern raised", "Inquietud recibida"),
      routed: t("Concern routed", "Inquietud redirigida"),
      addressed: t("Concern addressed", "Inquietud atendida"),
    })[k]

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
                {e.kind === "addressed" ? e.who : "FairShift"}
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
