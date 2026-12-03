"use client"

// The pieces versions B and C share for the record. They are built to scale:
// lists to choose from, and one conversation on screen at a time.
//
// - ThreadView: one person's messages, as their phone showed them
// - PeopleThreads: who raised a concern, as a list, with the chosen one's thread
// - ConcernQueue and ConcernPanel: open concerns to pick from, and the one picked
// - ConversationDialog: one thread over the page
// - AddressForm: marking a concern addressed, with an editable note
// - RoutingNote, RoutingRule, LockLine, ExportButton
// - answer summaries for the every-reply views
import { useEffect, useMemo, useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  Download01Icon,
  InformationCircleIcon,
  Route01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons"

import { Badge } from "@/components/ui/badge"
import { Bubble, BubbleContent, BubbleGroup } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Textarea } from "@/components/ui/textarea"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { toast } from "@/components/ui/toast"

import { formatDate, languageLabel, plural, todayISO } from "../_lib/data"
import { useLang, useT } from "../_lib/i18n"
import {
  answeredLine,
  answerWord,
  downloadRecord,
  isConcerning,
  topicName,
  type Checkin,
  type ConcernDetail,
  type Reply,
  type Thread,
} from "../_lib/ledger"
import { recordExport } from "../_lib/statement"
import { setState, type State } from "../_lib/store"
import { urgencyOf } from "../_lib/alerts"
import {
  ADDRESS_EVENT,
  AgeText,
  ConcernClock,
  UrgentBadge,
  urgentFirst,
} from "./concern-messages"

/** who is writing a note: a team member (team.ts) */
type Author = { id: string; name: string }

// ---- one thread ---------------------------------------------------------------

/**
 * One person's exchange, as it happened on their phone: FairShift on the left,
 * their replies on the right in blue. It reads in the interface language; when
 * anything was translated, one switch shows the original words as they were
 * sent, which is what the record keeps.
 */
export function ThreadView({
  thread,
  date,
  className,
  heading = true,
}: {
  thread: Thread
  date: string
  className?: string
  heading?: boolean
}) {
  const { worker, messages } = thread
  const lang = useLang()
  const t = useT()
  const [original, setOriginal] = useState(false)
  const reads =
    lang === "es"
      ? languageLabel(worker.language).toLowerCase()
      : worker.language
  const translated = messages.some((m) => m.alt && m.lang !== lang)
  const sentIn =
    messages.find((m) => m.from !== "note")?.lang === "es"
      ? t("Spanish", "español")
      : t("English", "inglés")
  return (
    <figure className={cn("min-w-0", className)}>
      {heading && (
        <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <span className="type-label">{worker.name}</span>
          <span className="type-small text-muted-foreground">
            {worker.location} · {t("reads", "lee")} {reads} ·{" "}
            {formatDate(date, "short")}
          </span>
        </figcaption>
      )}
      {translated && (
        <p
          className={cn(
            "flex flex-wrap items-center gap-x-2 type-small text-muted-foreground",
            heading && "mt-1"
          )}
        >
          <span>
            {original
              ? t(
                  `Showing the original, as sent in ${sentIn}.`,
                  `Se muestra el original, enviado en ${sentIn}.`
                )
              : t(`Translated from ${sentIn}.`, `Traducido del ${sentIn}.`)}
          </span>
          <Button
            variant="link"
            className="h-auto p-0 text-sm"
            aria-pressed={original}
            onClick={() => setOriginal((o) => !o)}
          >
            {original
              ? t("Show translation", "Ver traducción")
              : t("Show original", "Ver original")}
          </Button>
        </p>
      )}
      {/* a hairline sets the messages apart from the name and translation line */}
      <BubbleGroup
        className={cn("gap-3", (heading || translated) && "mt-4 border-t pt-4")}
      >
        {messages.map((m, i) => {
          if (m.from === "note")
            return (
              <p
                key={i}
                className="self-end px-1 type-small text-muted-foreground italic"
              >
                {m.text}
              </p>
            )
          const mine = m.from === "worker"
          const asSent = original || m.lang === lang || !m.alt
          return (
            <Bubble
              key={i}
              align={mine ? "end" : "start"}
              variant={mine ? "default" : "muted"}
              className="max-w-[88%]"
            >
              <BubbleContent
                className={cn(
                  mine && m.text.length < 4 && "min-w-10 text-center"
                )}
                lang={asSent ? m.lang : lang}
              >
                {asSent ? m.text : m.alt}
              </BubbleContent>
              {mine && m.time && messages[i + 1]?.from !== "worker" && (
                <span className="px-1 text-right text-[0.75rem] text-muted-foreground">
                  {m.time}
                </span>
              )}
            </Bubble>
          )
        })}
      </BubbleGroup>
    </figure>
  )
}

/** What someone wrote, in the interface language, or their answer when they wrote nothing. */
const excerpt = (t: Thread, lang: "en" | "es") => {
  const written = [...t.messages]
    .reverse()
    .find((m) => m.from === "worker" && m.text.length > 3)
  if (!written) {
    const reply = [...t.messages].reverse().find((m) => m.from === "worker" && m.topic)
    return reply?.topic
      ? answeredLine(reply.topic, reply.text as Reply, lang)
      : lang === "es"
        ? "Sin respuesta."
        : "No reply."
  }
  return written.lang === lang ? written.text : (written.alt ?? written.text)
}

// ---- the people behind a concern, one thread at a time ------------------------

/**
 * A list of the people who raised something, each with a line of what they
 * wrote, and the thread of the one chosen, in one framed panel. With many
 * people the list scrolls and can be searched; only one conversation is open.
 */
export function PeopleThreads({
  threads,
  date,
}: {
  threads: Thread[]
  date: string
}) {
  const [chosen, setChosen] = useState(0)
  const [query, setQuery] = useState("")
  const lang = useLang()
  const t = useT()
  if (threads.length === 0) return null
  if (threads.length === 1)
    return (
      <div className="rounded-lg bg-[var(--paper-soft)] p-5 shadow-[var(--shadow-soft)] sm:p-6">
        <ThreadView thread={threads[0]} date={date} />
      </div>
    )

  const q = query.trim().toLowerCase()
  const shown = threads
    .map((th, i) => ({ th, i }))
    .filter(
      ({ th }) =>
        !q || `${th.worker.name} ${excerpt(th, lang)}`.toLowerCase().includes(q)
    )
  const current = threads[Math.min(chosen, threads.length - 1)]

  return (
    // sized by its own width, not the screen's: a white column of people beside
    // the thread when there is room, a white strip of people above it when not
    <div className="@container">
      <div className="grid gap-3 @3xl:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
        <div className="min-w-0 rounded-lg bg-white p-4 shadow-[var(--shadow-soft)]">
          <p className="type-small text-muted-foreground">
            {t(
              `Raised by ${plural(threads.length, "person", "people")}.`,
              `La plantearon ${plural(threads.length, "persona", "personas")}.`
            )}
          </p>
          {threads.length > 6 && (
            <InputGroup className="mt-3">
              <InputGroupInput
                type="search"
                aria-label={t("Find a person", "Buscar a una persona")}
                placeholder={t("Find a person", "Buscar a una persona")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <InputGroupAddon>
                <HugeiconsIcon icon={Search01Icon} strokeWidth={2} />
              </InputGroupAddon>
            </InputGroup>
          )}
          <ul
            className="mt-3 flex gap-2 overflow-x-auto pb-1 @3xl:block @3xl:max-h-[26rem] @3xl:overflow-x-visible @3xl:overflow-y-auto @3xl:pb-0"
            aria-label={t(
              "People who raised this",
              "Personas que lo plantearon"
            )}
          >
            {shown.map(({ th, i }) => {
              const on = current === th
              return (
                <li key={th.worker.name} className="shrink-0 @3xl:mb-1">
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setChosen(i)}
                    className={cn(
                      "flex h-full w-56 flex-col rounded-lg px-3 py-2.5 text-left hover:bg-foreground/[0.04] @3xl:h-auto @3xl:w-full",
                      on &&
                        "bg-[var(--paper-softer)] hover:bg-[var(--paper-softer)]"
                    )}
                  >
                    <span className="type-label">{th.worker.name}</span>
                    <span className="line-clamp-2 type-small text-muted-foreground">
                      {excerpt(th, lang)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
        <div className="min-w-0 rounded-lg bg-[var(--paper-soft)] p-5 shadow-[var(--shadow-soft)] sm:p-6">
          <ThreadView key={current.worker.name} thread={current} date={date} />
        </div>
      </div>
    </div>
  )
}

// ---- open concerns: a list to pick from, and the one picked -------------------

export function ConcernQueue({
  concerns,
  selected,
  onSelect,
  className,
}: {
  concerns: ConcernDetail[]
  selected?: string
  onSelect: (id: string) => void
  className?: string
}) {
  const t = useT()
  return (
    <ul
      className={cn("border-t", className)}
      aria-label={t("Open concerns", "Inquietudes abiertas")}
    >
      {concerns.map((c) => {
        const on = c.id === selected
        return (
          <li key={c.id} className="border-b">
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onSelect(c.id)}
              className={cn(
                "my-1 flex w-full items-center gap-4 rounded-lg px-3 py-3 text-left hover:bg-foreground/[0.04]",
                on && "bg-card hover:bg-card"
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block type-label">{c.what}</span>
                <span className="block type-small text-muted-foreground">
                  {c.where} · {formatDate(c.raised, "short")} ·{" "}
                  {t(
                    plural(c.threads.length, "person", "people"),
                    plural(c.threads.length, "persona", "personas")
                  )}
                  {c.namesManager
                    ? t(" · routed past the manager", " · no fue al encargado")
                    : ""}
                </span>
              </span>
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                strokeWidth={2}
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground"
              />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Raised concerns as rows that open in place: each row names the concern, and
 * opening it shows the people who raised it, their conversations and the note
 * to mark it addressed. The first one starts open; one is open at a time.
 */
export function ConcernAccordion({
  concerns,
  owner,
  author,
  readOnly,
  className,
}: {
  concerns: ConcernDetail[]
  owner: string
  /** the team member writing notes (team.ts); the owner when left out */
  author?: Author
  /** why this person can't mark concerns addressed; leave out when they can */
  readOnly?: string
  className?: string
}) {
  const t = useT()
  // undefined: the first row is open; null: the owner closed them all
  const [openId, setOpenId] = useState<string | null | undefined>(undefined)
  // grouped by the payday check-in each concern came from, newest first, but
  // urgent concerns first (alerts.ts): their group leads, and they lead it
  const urgent = new Set(concerns.filter((c) => urgencyOf(c)).map((c) => c.id))
  const paydays = [...new Set(concerns.map((c) => c.raised))].sort(
    (x, y) =>
      Number(concerns.some((c) => c.raised === y && urgent.has(c.id))) -
        Number(concerns.some((c) => c.raised === x && urgent.has(c.id))) ||
      y.localeCompare(x)
  )
  const inGroup = (iso: string) =>
    urgentFirst(concerns.filter((c) => c.raised === iso))
  const firstId = paydays.length ? inGroup(paydays[0])[0]?.id : undefined
  const current =
    openId === null
      ? null
      : openId !== undefined && concerns.some((c) => c.id === openId)
        ? openId
        : firstId
  // "Mark it addressed" in a reminder preview: open that concern at its note
  useEffect(() => {
    const go = (e: Event) => {
      const id = (e as CustomEvent<string>).detail
      setOpenId(id)
      setTimeout(() => {
        const note = document.getElementById(`note-${id}`)
        note?.scrollIntoView({ block: "center", behavior: "smooth" })
        note?.focus({ preventScroll: true })
      }, 350)
    }
    window.addEventListener(ADDRESS_EVENT, go)
    return () => window.removeEventListener(ADDRESS_EVENT, go)
  }, [])
  const row = (c: ConcernDetail) => {
    const expanded = c.id === current
    const bodyId = `concern-body-${c.id}`
    return (
      <li key={c.id} className="border-b">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={() => setOpenId(expanded ? null : c.id)}
          className="-mx-3 my-1 flex w-[calc(100%+1.5rem)] items-center gap-6 rounded-lg px-3 py-3 text-left hover:bg-foreground/[0.04]"
        >
          <span className="min-w-0 flex-1">
            <UrgentBadge concern={c} className="mb-1 sm:hidden" />
            <span className="block type-label">{c.what}</span>
            <span className="block type-small text-muted-foreground">
              {c.where} ·{" "}
              {t(
                plural(c.threads.length, "person", "people"),
                plural(c.threads.length, "persona", "personas")
              )}
              {c.namesManager
                ? t(" · routed past the manager", " · no fue al encargado")
                : ""}
              {!c.addressedOn && (
                <>
                  {" · "}
                  <AgeText concern={c} />
                </>
              )}
            </span>
          </span>
          {/* status on the right, then the chevron */}
          <UrgentBadge concern={c} className="shrink-0 max-sm:hidden" />
          <Badge
            variant={c.addressedOn ? "success" : "warning"}
            className="shrink-0"
          >
            {c.addressedOn ? t("Addressed", "Atendida") : t("Open", "Abierta")}
          </Badge>
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            strokeWidth={1.75}
            aria-hidden
            className={cn(
              "size-5 shrink-0 text-muted-foreground transition-transform duration-300",
              expanded && "rotate-180 text-primary"
            )}
          />
        </button>
        <Collapsible open={expanded} id={bodyId}>
          <div className="pt-2 pb-8">
            <ConcernPanel
              key={c.id}
              concern={c}
              owner={owner}
              author={author}
              readOnly={readOnly}
              header={false}
            />
          </div>
        </Collapsible>
      </li>
    )
  }
  return (
    <div className={cn("grid gap-10", className)}>
      {paydays.map((iso) => (
        <section key={iso} aria-labelledby={`payday-group-${iso}`}>
          <h2 id={`payday-group-${iso}`} className="type-row">
            {formatDate(iso)}
          </h2>
          <ul className="mt-4 border-t">
            {inGroup(iso).map(row)}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** One concern: what it adds up to, where it went, what to do, and the words behind it. */
export function ConcernPanel({
  concern,
  owner,
  author,
  readOnly,
  header = true,
}: {
  concern: ConcernDetail
  owner: string
  author?: Author
  readOnly?: string
  /** false inside a row that already names the concern */
  header?: boolean
}) {
  const isOpen = !concern.addressedOn
  const t = useT()
  return (
    <article aria-labelledby={`concern-${concern.id}`} className="min-w-0">
      <div
        className={cn(
          "flex flex-wrap items-center gap-3",
          !header && "sr-only"
        )}
      >
        <Badge variant={isOpen ? "warning" : "success"}>
          {isOpen ? t("Open", "Abierta") : t("Addressed", "Atendida")}
        </Badge>
        <span
          id={`concern-${concern.id}`}
          className="type-small text-muted-foreground"
        >
          {concern.what} · {concern.where} · {t("raised", "recibida el")}{" "}
          {formatDate(concern.raised, "short")}
        </span>
      </div>

      {/* how long it has been open, the urgent alert and the reminders (alerts.ts) */}
      {isOpen && (
        <div className={header ? "mt-4" : ""}>
          <ConcernClock concern={concern} age={header} />
        </div>
      )}

      <div className="mt-6">
        <PeopleThreads
          key={concern.id}
          threads={concern.threads}
          date={concern.raised}
        />
      </div>

      <div className="mt-8">
        {isOpen && readOnly ? (
          <p className="flex items-start gap-2 type-small text-muted-foreground">
            <HugeiconsIcon
              icon={InformationCircleIcon}
              strokeWidth={1.75}
              aria-hidden
              className="mt-0.5 size-4 shrink-0"
            />
            <span>{readOnly}</span>
          </p>
        ) : isOpen ? (
          <AddressForm
            key={concern.id}
            concern={concern}
            owner={author?.name ?? owner}
            by={author?.id}
          />
        ) : (
          <>
            <p className="type-label">
              {t("Addressed", "Atendida el")}{" "}
              {formatDate(concern.addressedOn!, "short")}
              {concern.addressedAt ? `, ${concern.addressedAt}` : ""}{" "}
              {t("by", "por")} {concern.addressedBy ?? owner}
            </p>
            <p className="mt-1 type-body text-muted-foreground">
              {concern.did}
            </p>
          </>
        )}
      </div>
    </article>
  )
}

// ---- one conversation over the page -------------------------------------------

export function ConversationDialog({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}

// ---- answers at a glance --------------------------------------------------------

export function answerSummary(c: Checkin) {
  return c.answers.map((a) => ({
    label: topicName(a.topic),
    word: answerWord(a, c.answered),
    reply: c.answered ? a.reply : undefined,
    concerning: c.answered && isConcerning(a),
  }))
}

/**
 * Three small marks, one per question: ink for an answer that is fine, amber
 * for one that signals a problem (a no, a yes on safety or respect, or a 1 or 2
 * out of 5), hollow for no answer. Hover or focus a mark for its question and
 * answer.
 */
export function AnswerMarks({ checkin }: { checkin: Checkin }) {
  const answered = checkin.answered
  if (!answered)
    return (
      <span className="type-small text-muted-foreground">
        {answerWordNone()}
      </span>
    )
  return (
    <span className="inline-flex items-center gap-1">
      {checkin.answers.map((a, i) => {
        const tip = `${topicName(a.topic)}: ${answerWord(a, answered)}`
        return (
          <Tooltip key={i}>
            <TooltipTrigger
              render={<span />}
              tabIndex={0}
              aria-label={tip}
              // a 3px pad widens the target without moving the marks
              style={{ margin: -3, padding: 3 }}
              className="inline-flex cursor-default rounded-[4px] focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <span
                aria-hidden
                className={cn(
                  "block size-2.5 rounded-[2px]",
                  a.reply && !isConcerning(a) && "bg-foreground",
                  a.reply && isConcerning(a) && "bg-warning",
                  !a.reply && "border border-foreground/40"
                )}
              />
            </TooltipTrigger>
            <TooltipContent className="max-w-72">{tip}</TooltipContent>
          </Tooltip>
        )
      })}
    </span>
  )
}

const answerWordNone = () => answerWord({ topic: "breaks", reply: null }, false)

export const summaryText = (c: Checkin) =>
  c.answered
    ? answerSummary(c)
        .map((s) => `${s.label}: ${s.word}`)
        .join(" · ")
    : answerWordNone()

// ---- routing ------------------------------------------------------------------

/** On a concern: who it went to and, when a reply names a manager, why. */
export function RoutingNote({ concern }: { concern: ConcernDetail }) {
  const t = useT()
  return (
    <p className="flex items-start gap-2 type-small text-muted-foreground">
      <HugeiconsIcon
        icon={Route01Icon}
        strokeWidth={1.75}
        aria-hidden
        className="mt-0.5 size-4 shrink-0"
      />
      <span>
        {concern.namesManager ? (
          <>
            {t("A reply names", "Una respuesta menciona a")}{" "}
            {concern.namesManager}
            {t(", so this went to", ", así que esto fue a")}{" "}
            <span className="text-foreground">{concern.sentTo}</span>{" "}
            {t("and not to", "y no a")} {concern.namesManager.split(" ")[0]}.
          </>
        ) : (
          <>
            {t("Sent to", "Enviada a")} {concern.sentTo}.
          </>
        )}
      </span>
    </p>
  )
}

/** The standing rule, as the settings would state it. */
export function RoutingRule({
  owner,
  className,
}: {
  owner: string
  className?: string
}) {
  const t = useT()
  return (
    <div className={cn("flex items-start gap-3", className)}>
      <HugeiconsIcon
        icon={Route01Icon}
        strokeWidth={1.75}
        aria-hidden
        className="mt-0.5 size-5 shrink-0"
      />
      <div>
        <p className="type-label">{t("Routing", "A quién llega")}</p>
        <p className="mt-0.5 type-small text-muted-foreground">
          {t(
            `Concerns go to ${owner}. If a reply names a manager, it goes to the owner instead, and that manager never sees it.`,
            `Las inquietudes llegan a ${owner}. Si una respuesta menciona a un encargado, va al dueño y ese encargado nunca la ve.`
          )}
        </p>
      </div>
    </div>
  )
}

// ---- the ledger's lock line and export ----------------------------------------

export function LockLine({
  count,
  replies,
  since,
}: {
  count: number
  replies: number
  since: string
}) {
  const t = useT()
  return (
    <p className="type-small text-muted-foreground">
      {t(
        `${count} entries and ${replies} replies since ${formatDate(since, "short")}.`,
        `${count} entradas y ${replies} respuestas desde el ${formatDate(since, "short")}.`
      )}
    </p>
  )
}

export function ExportButton({
  state,
  className,
  size,
}: {
  state: State
  className?: string
  size?: "sm" | "default"
}) {
  const t = useT()
  return (
    <Button
      variant="outline"
      size={size}
      className={className}
      onClick={() => {
        try {
          const name = downloadRecord(state)
          recordExport(
            { key: "record", number: "record", location: "", kind: "range", from: todayISO(), to: todayISO() },
            "csv",
            state.profile.contactName,
            t("Full record (CSV)", "Registro completo (CSV)")
          )
          toast.add({
            type: "success",
            title: t("Record exported", "Registro exportado"),
            description: t(
              `${name}, with every entry and every reply, as sent and in English.`,
              `${name}, con cada entrada y cada respuesta, tal como se enviaron y en inglés.`
            ),
          })
        } catch {
          toast.add({
            title: t(
              "The export could not start in this browser.",
              "La exportación no pudo empezar en este navegador."
            ),
          })
        }
      }}
    >
      <HugeiconsIcon
        icon={Download01Icon}
        strokeWidth={2}
        data-icon="inline-start"
      />
      {t("Export record", "Exportar registro")}
    </Button>
  )
}

// ---- marking a concern addressed, with a note ---------------------------------

const now = () =>
  new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })

/**
 * The note the site promises, written in place: it starts from the suggested
 * next step, and the owner edits it to say what was actually done. Saving marks
 * the concern addressed; FairShift adds the name, date and time, and from then
 * on the note can't be changed (a correction is a new entry).
 */
export function AddressForm({
  concern,
  owner,
  by,
}: {
  concern: ConcernDetail
  owner: string
  /** the team member id saved with the note */
  by?: string
}) {
  const t = useT()
  const [note, setNote] = useState(concern.next ?? "")
  const [error, setError] = useState("")
  const saveLine = t(
    `Your note goes into the record with your name (${owner}) and today’s date and time.`,
    `Tu nota queda en el registro con tu nombre (${owner}) y la fecha y hora de hoy.`
  )
  const lockText = t(
    "It can’t be changed later. If something needs fixing, you add a new note.",
    "No se puede cambiar después. Si algo hay que corregir, agregas una nota nueva."
  )

  const save = () => {
    const text = note.trim()
    if (text.length < 8) {
      setError(
        t(
          "Write a short note on what you did, so the record shows it.",
          "Escribe una nota corta sobre lo que hiciste, para que quede en el registro."
        )
      )
      return
    }
    setState((s) => ({
      ...s,
      addressed: {
        ...s.addressed,
        [concern.id]: {
          note: text.endsWith(".") ? text : `${text}.`,
          on: todayISO(),
          at: now(),
          ...(by && { by }),
        },
      },
    }))
    toast.add({
      type: "success",
      title: t("Added to your record", "Agregado a tu registro"),
      description: t(
        `Dated ${formatDate(todayISO(), "short")}, ${now()}, with your name and note.`,
        `Con fecha del ${formatDate(todayISO(), "short")}, ${now()}, con tu nombre y tu nota.`
      ),
    })
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
      className="grid gap-4"
    >
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor={`note-${concern.id}`}>
          {t("What did you do?", "¿Qué hiciste?")}
        </FieldLabel>
        <Textarea
          id={`note-${concern.id}`}
          rows={3}
          // drag the corner to make room for a longer note
          className="min-h-24 resize-y"
          value={note}
          aria-invalid={!!error}
          aria-describedby={error ? `note-${concern.id}-error` : undefined}
          onChange={(e) => {
            setNote(e.target.value)
            if (error) setError("")
          }}
        />
        {error && (
          <FieldError id={`note-${concern.id}-error`}>{error}</FieldError>
        )}
      </Field>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {/* what saving does; the info mark holds the rest: hover or focus it to read */}
        <p className="flex items-center gap-1 type-small text-muted-foreground">
          <Tooltip>
            <TooltipTrigger
              render={<button type="button" />}
              aria-label={lockText}
              className="-ml-2 inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <HugeiconsIcon
                icon={InformationCircleIcon}
                strokeWidth={1.75}
                aria-hidden
                className="size-4"
              />
            </TooltipTrigger>
            <TooltipContent className="max-w-72">{lockText}</TooltipContent>
          </Tooltip>
          <span>{saveLine}</span>
        </p>
        <Button type="submit" className="shrink-0 max-sm:w-full">
          {t("Mark as addressed", "Marcar como atendida")}
        </Button>
      </div>
    </form>
  )
}

// ---- paging -------------------------------------------------------------------

/** Shows a list in pages, so a large roster or record stays quick to scan. */
export function usePaged<T>(items: T[], size = 20) {
  const [count, setCount] = useState(size)
  const shown = useMemo(() => items.slice(0, count), [items, count])
  return {
    shown,
    more: items.length - shown.length,
    showMore: () => setCount((c) => c + size),
    reset: () => setCount(size),
  }
}

export function ShowMore({
  more,
  onClick,
  noun,
}: {
  more: number
  onClick: () => void
  noun: string
}) {
  const t = useT()
  if (more <= 0) return null
  return (
    <Button variant="outline" className="mt-4" onClick={onClick}>
      {t(
        `Show ${Math.min(more, 20)} more ${noun} (${more} left)`,
        `Mostrar ${Math.min(more, 20)} más (${more} restantes)`
      )}
    </Button>
  )
}

// ---- expanding and collapsing ---------------------------------------------------

/**
 * A body that opens and closes with a visible ease: its height grows from
 * nothing while it fades in (the design system's ease-out curve, 350ms). Closed
 * content stays in the page but is inert, so it can't be tabbed into. People
 * who ask for reduced motion get it instantly.
 */
export function Collapsible({
  open,
  id,
  children,
}: {
  open: boolean
  id?: string
  children: React.ReactNode
}) {
  return (
    <div
      id={id}
      inert={!open}
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-[350ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      )}
    >
      {/* side padding, offset by a negative margin, keeps focus rings inside the clip */}
      <div className="-mx-2 min-h-0 overflow-hidden px-2">{children}</div>
    </div>
  )
}
