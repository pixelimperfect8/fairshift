"use client"

// The messages FairShift sends the business about concerns, on screen:
//
// - UrgentBadge: "Urgent: safety" on a concern, by the rules in _lib/alerts.ts
// - ConcernClock: on an open concern, how long it has been open, the urgent
//   alert that went out, the reminders sent and the next one, and a preview
// - MessagePreviewDialog: a message as a text and as an email, in English and
//   Spanish; "Mark it addressed" in it lands on the concern's note field
// - SentPreviewLink: from a record entry, the message as it was sent
// - MessagesWeSend: every business-facing message, for Team and access
import { useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  AlarmClockIcon,
  ArrowDown01Icon,
  Clock01Icon,
  Mail01Icon,
  Notification01Icon,
  UserMultiple02Icon,
} from "@hugeicons/core-free-icons"

import { Badge } from "@/components/ui/badge"
import { Bubble, BubbleContent, BubbleGroup } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

import {
  ageLine,
  alertRecipients,
  composeMessage,
  concernMessages,
  QUIET,
  recipientsLine,
  reminderRecipients,
  STEP_COUNT_SHOWN,
  stepName,
  toStamp,
  urgencyOf,
  urgentLabel,
  urgentWhy,
  URGENT_RULES,
  type MessageKind,
  type Recipient,
  type Stamp,
  type Urgency,
} from "../_lib/alerts"
import { formatDate } from "../_lib/data"
import { joinNames } from "../_lib/team"
import { Collapsible } from "./record"
import { buildHistory } from "../_lib/history"
import { useLang, useT, type Lang } from "../_lib/i18n"
import { buildRecordData, concernWhatIn, type ConcernDetail, type Entry } from "../_lib/ledger"
import type { Topic } from "../_lib/questions"
import { usePrototype, type State } from "../_lib/store"

// ---- jumping to a concern's note ------------------------------------------------------

/** Heard by the open concerns list: open this concern and put the cursor in its note. */
export const ADDRESS_EVENT = "fairshift:address-concern"
export function goToNote(id: string) {
  window.dispatchEvent(new CustomEvent(ADDRESS_EVENT, { detail: id }))
}

// ---- urgent --------------------------------------------------------------------------

export function UrgentBadge({ concern, className }: { concern: ConcernDetail; className?: string }) {
  useLang()
  const u = urgencyOf(concern)
  if (!u) return null
  return (
    // why it is urgent is the tooltip, a design-system one rather than a title
    <Tooltip>
      <TooltipTrigger render={<Badge variant="destructive" className={className} />}>
        {urgentLabel(u.kind)}
      </TooltipTrigger>
      <TooltipContent className="max-w-72">{urgentWhy(u)}</TooltipContent>
    </Tooltip>
  )
}

/** Urgent concerns first, keeping the order otherwise. */
export const urgentFirst = <T extends ConcernDetail>(cs: T[]) =>
  [...cs].sort((a, b) => Number(!!urgencyOf(b)) - Number(!!urgencyOf(a)))

// ---- one concern's clock -------------------------------------------------------------------

/** "Open 6 days", for a concern's row. */
export function AgeText({ concern }: { concern: ConcernDetail }) {
  const state = usePrototype()
  useLang()
  return <>{ageLine(concernMessages(state, concern).hours)}</>
}

const short = (iso: string) => formatDate(iso, "short")

/**
 * On an open concern: how long it has been open, the urgent alert if one went
 * out, the reminders sent and the next, and a preview of the next.
 */
export function ConcernClock({
  concern,
  age = true,
}: {
  concern: ConcernDetail
  /** left out where the concern's row already says how long it has been open */
  age?: boolean
}) {
  const state = usePrototype()
  const t = useT()
  const [open, setOpen] = useState(false)
  const m = concernMessages(state, concern)
  const subject = subjectOf(state, concern)
  const items = concernItems(state, concern, t)
  // one line: the age and the next reminder stay visible; the alert's
  // recipients and the reminders already sent are tooltips on their marks
  const sent = m.reminders.map((r) => stepName(r.step))
  return (
    <div className="grid gap-2">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 type-small text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <ClockTip
              icon={Clock01Icon}
              label={
                sent.length
                  ? t(`Reminder sent at ${joinNames(sent)}.`, `${sent.length === 1 ? "Recordatorio enviado" : "Recordatorios enviados"}: ${joinNames(sent)}.`)
                  : t("No reminder sent yet.", "Aún no se envía ningún recordatorio.")
              }
            />
            {age && <span className="text-foreground">{ageLine(m.hours)}</span>}
            {m.next ? (
              <span>
                {age
                  ? t(`· next reminder ${short(m.next.at.on)}`, `· próximo recordatorio el ${short(m.next.at.on)}`)
                  : t(`Next reminder ${short(m.next.at.on)}`, `Próximo recordatorio el ${short(m.next.at.on)}`)}
              </span>
            ) : (
              !age && <span>{t("Reminders", "Recordatorios")}</span>
            )}
          </span>
          {m.alert && m.urgent && (
            <span className="inline-flex items-center gap-1.5">
              <ClockTip
                icon={Notification01Icon}
                tone="urgent"
                label={t(
                  `Sent to ${recipientsLine(m.alert.to)}. ${urgentWhy(m.urgent)}.`,
                  `Enviado a ${recipientsLine(m.alert.to)}. ${urgentWhy(m.urgent)}.`
                )}
              />
              {t(
                `Urgent alert sent ${short(m.alert.at.on)}, ${m.alert.at.at}`,
                `Aviso urgente enviado el ${short(m.alert.at.on)}, ${m.alert.at.at}`
              )}
            </span>
          )}
        </p>
        <Button variant="outline" size="sm" className="shrink-0 self-start sm:self-center" onClick={() => setOpen(true)}>
          {t("Preview reminder", "Ver recordatorio")}
        </Button>
      </div>
      <MessagePreviewDialog
        open={open}
        onOpenChange={setOpen}
        subject={subject}
        items={items}
        initial={items.find((i) => i.next)?.key ?? items[items.length - 1]?.key}
        onMark={() => {
          setOpen(false)
          goToNote(concern.id)
        }}
      />
    </div>
  )
}

/** A mark whose tooltip holds the secondary detail of a concern's clock. */
function ClockTip({ icon, label, tone }: { icon: typeof Clock01Icon; label: string; tone?: "urgent" }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            className={cn(
              "-m-1 grid size-6 shrink-0 place-items-center rounded-md transition-colors hover:text-foreground",
              tone === "urgent" && "text-destructive hover:text-destructive"
            )}
          />
        }
      >
        <HugeiconsIcon icon={icon} strokeWidth={1.75} aria-hidden className="size-4" />
      </TooltipTrigger>
      <TooltipContent className="max-w-72">{label}</TooltipContent>
    </Tooltip>
  )
}

// ---- what a preview is about --------------------------------------------------------------

/** What a message needs to know about its concern. */
type Subject = {
  id: string
  topic: Topic
  where: string
  business: string
  what: (lang: Lang) => string
  excerpt: (lang: Lang) => string | undefined
  received: Stamp
  urgent: Urgency | null
}

function subjectOf(state: State, c: ConcernDetail): Subject {
  const english = buildHistory(state).concerns.find((x) => x.id === c.id)
  const said = c.threads
    .flatMap((th) => th.messages)
    .find((m) => m.from === "worker" && m.text.length > 3)
  return {
    id: c.id,
    topic: c.topic,
    where: c.where,
    business: state.profile.name,
    what: (lang) => (english ? concernWhatIn(english, lang) : c.what),
    excerpt: (lang) => (said ? (said.lang === lang ? said.text : (said.alt ?? said.text)) : undefined),
    received: { on: c.receivedOn, at: c.receivedAt },
    urgent: urgencyOf(c),
  }
}

/** For a business with no concerns yet: a made-up one, so the gallery still shows something. */
function sampleSubject(state: State): Subject {
  const where = state.profile.locations.find((l) => l.name)?.name || "North ranch"
  return {
    id: "sample",
    topic: "safety",
    where,
    business: state.profile.name || "Your business",
    what: (lang) => (lang === "es" ? "Escalera de cosecha inestable" : "Unsteady picking ladder"),
    excerpt: (lang) =>
      lang === "es"
        ? "Una de las escaleras tiene una pata floja. Se mueve cuando estoy arriba."
        : "One of the ladders has a loose leg. It wobbles when I'm at the top.",
    received: toStamp(new Date()),
    urgent: { kind: "safety", rule: URGENT_RULES[0] },
  }
}

type Item = {
  key: string
  label: string
  kind: MessageKind
  /** who it went to, or goes to */
  to: Recipient[]
  /** sent, or the next one */
  next?: boolean
}

function concernItems(state: State, c: ConcernDetail, t: ReturnType<typeof useT>): Item[] {
  const m = concernMessages(state, c)
  const items: Item[] = []
  if (m.alert)
    items.push({
      key: "alert",
      label: t(`Urgent alert, sent ${short(m.alert.at.on)}`, `Aviso urgente, enviado el ${short(m.alert.at.on)}`),
      kind: { type: "alert" },
      to: m.alert.to,
    })
  for (const r of m.reminders)
    items.push({
      key: `r${r.step}`,
      label: t(
        `${stepName(r.step)} reminder, sent ${short(r.at.on)}`,
        `Recordatorio de ${stepName(r.step)}, enviado el ${short(r.at.on)}`
      ),
      kind: { type: "reminder", step: r.step },
      to: r.to,
    })
  if (m.next)
    items.push({
      key: `r${m.next.step}`,
      label: t(
        `${stepName(m.next.step)} reminder, next on ${short(m.next.at.on)}`,
        `Recordatorio de ${stepName(m.next.step)}, el próximo ${short(m.next.at.on)}`
      ),
      kind: { type: "reminder", step: m.next.step },
      to: reminderRecipients(state, c, m.next.step),
      next: true,
    })
  return items
}

// ---- the preview -------------------------------------------------------------------------

export function MessagePreviewDialog({
  open,
  onOpenChange,
  subject,
  items,
  initial,
  onMark,
  title,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  subject: Subject
  items: Item[]
  initial?: string
  /** "Mark it addressed" in the message: go to the note field */
  onMark?: () => void
  title?: string
}) {
  const t = useT()
  const ui = useLang()
  const [key, setKey] = useState<string | undefined>(initial)
  const [format, setFormat] = useState<"text" | "email">("email")
  const [lang, setLang] = useState<Lang>(ui)
  const item = items.find((i) => i.key === key) ?? items.find((i) => i.key === initial) ?? items[0]
  if (!item) return null
  const msg = composeMessage({
    kind: item.kind,
    lang,
    business: subject.business,
    location: subject.where,
    topic: subject.topic,
    what: subject.what(lang),
    excerpt: subject.excerpt(lang),
    urgent: subject.urgent,
    received: subject.received,
    concernId: subject.id,
    why: item.to.find((r) => r.lang === lang)?.why ?? item.to[0]?.why ?? "alerts",
  })
  const to = item.to.length ? recipientsLine(item.to) : t("the people who get concern alerts there", "las personas que reciben avisos de ese lugar")
  const readers = item.to.filter((r) => r.lang === lang)
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o)
        if (o) setKey(initial)
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title ?? t("Preview reminder", "Vista previa del recordatorio")}</DialogTitle>
          <DialogDescription>
            {t(
              `Goes to ${to}, each in their own language. Nothing is sent from this prototype.`,
              `Llega a ${to}, a cada quien en su idioma. Este prototipo no envía nada.`
            )}
          </DialogDescription>
        </DialogHeader>

        {items.length > 1 && (
          <Select value={item.key} onValueChange={(v) => v && setKey(String(v))}>
            <SelectTrigger className="w-full" aria-label={t("Which message", "Qué mensaje")}>
              <span data-slot="select-value" className="flex flex-1 truncate text-left">
                {item.label}
              </span>
            </SelectTrigger>
            <SelectContent>
              {items.map((i) => (
                <SelectItem key={i.key} value={i.key}>
                  {i.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs value={format} onValueChange={(v) => setFormat(v as "text" | "email")}>
            <TabsList aria-label={t("Format", "Formato")}>
              <TabsTrigger value="email">{t("Email", "Correo")}</TabsTrigger>
              <TabsTrigger value="text">{t("Text", "Texto")}</TabsTrigger>
            </TabsList>
          </Tabs>
          <Tabs value={lang} onValueChange={(v) => setLang(v as Lang)}>
            <TabsList aria-label={t("Language", "Idioma")}>
              <TabsTrigger value="en">English</TabsTrigger>
              <TabsTrigger value="es">Español</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <p className="-mt-1 type-small text-muted-foreground">
          {readers.length
            ? t(
                `In ${lang === "es" ? "Spanish" : "English"} for ${readers.map((r) => r.member.name || r.member.email).join(", ")}.`,
                `En ${lang === "es" ? "español" : "inglés"} para ${readers.map((r) => r.member.name || r.member.email).join(", ")}.`
              )
            : t(
                `No one on this list reads ${lang === "es" ? "Spanish" : "English"}; shown for comparison.`,
                `Nadie en esta lista lee ${lang === "es" ? "español" : "inglés"}; se muestra para comparar.`
              )}
        </p>

        {format === "email" ? (
          <EmailView email={msg.email} urgent={item.kind.type === "alert" ? subject.urgent : null} lang={lang} onMark={onMark} />
        ) : (
          <TextView text={msg.text} lang={lang} />
        )}

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>{t("Close", "Cerrar")}</DialogClose>
          {onMark && (
            <Button type="button" onClick={onMark}>
              {t("Go to the note", "Ir a la nota")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The text as a phone shows it. Only the topic and place; never their words. */
function TextView({ text, lang }: { text: string; lang: Lang }) {
  const t = useT()
  return (
    <div className="rounded-xl bg-[var(--paper-soft)] p-5 sm:p-6">
      <p className="mb-3 text-center type-small text-muted-foreground">
        {t("Text message from FairShift", "Mensaje de texto de FairShift")} · {text.length}{" "}
        {t("characters", "caracteres")}
      </p>
      <BubbleGroup>
        <Bubble align="start" variant="muted" className="max-w-[88%]">
          <BubbleContent lang={lang} className="break-words">
            {text}
          </BubbleContent>
        </Bubble>
      </BubbleGroup>
      <p className="mt-3 type-small text-muted-foreground">
        {t(
          "Texts name the topic and the place only, never what anyone wrote, since a phone screen can be seen by others.",
          "Los textos solo dicen el tema y el lugar, nunca lo que alguien escribió, porque otras personas pueden ver la pantalla de un teléfono."
        )}
      </p>
    </div>
  )
}

/**
 * The email, as a plain transactional email: white, one blue, the system's
 * sans. Fixed light colours, as an email client would show it.
 */
function EmailView({
  email,
  urgent,
  lang,
  onMark,
}: {
  email: ReturnType<typeof composeMessage>["email"]
  urgent: Urgency | null
  lang: Lang
  onMark?: () => void
}) {
  const t = useT()
  return (
    <article lang={lang} className="fs-paper overflow-hidden rounded-xl border bg-white text-[#0a0a0a]">
      <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 border-b border-[#0a0a0a]/10 px-5 py-4 text-sm">
        <dt className="text-[#5f5f5c]">{t("From", "De")}</dt>
        <dd className="truncate">{email.from}</dd>
        <dt className="text-[#5f5f5c]">{t("Subject", "Asunto")}</dt>
        <dd className="font-medium">{email.subject}</dd>
        <dt className="text-[#5f5f5c]">{t("Preview", "Vista previa")}</dt>
        <dd className="line-clamp-1 text-[#5f5f5c]">{email.preheader}</dd>
      </dl>
      <div className="bg-[#f5f5f2] px-3 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-[34rem] rounded-lg bg-white px-5 py-7 sm:px-9 sm:py-9">
          <div className="h-[3px] w-10 bg-[#2340ff]" />
          <p className="mt-3 text-[1.05rem] font-semibold tracking-[-0.04em]">FairShift</p>
          {urgent && (
            <span className="mt-6 inline-block rounded-[4px] bg-[#c8261b]/10 px-1.5 py-0.5 text-xs font-medium text-[#c8261b]">
              {urgentLabel(urgent.kind, lang)}
            </span>
          )}
          <h3 className={cn("text-[1.45rem] leading-[1.15] tracking-[-0.03em]", urgent ? "mt-3" : "mt-6")}>
            {email.heading}
          </h3>
          {email.body.map((p) => (
            <p key={p} className="mt-3 text-[0.95rem] leading-relaxed text-[#0a0a0a]/80">
              {p}
            </p>
          ))}
          <dl className="mt-6 border-t border-[#0a0a0a]/10 text-sm">
            {email.facts.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 border-b border-[#0a0a0a]/10 py-2">
                <dt className="text-[#5f5f5c]">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {email.excerpt && (
            <figure className="mt-6">
              <figcaption className="text-sm text-[#5f5f5c]">{email.excerptLabel}</figcaption>
              <blockquote className="mt-1 border-l-2 border-[#2340ff] pl-3 text-[0.95rem] leading-relaxed">
                “{email.excerpt}”
              </blockquote>
              <p className="mt-1 text-xs text-[#5f5f5c]">{email.excerptNote}</p>
            </figure>
          )}
          <div className="mt-7">
            <span className="inline-flex h-11 items-center rounded-lg bg-[#2340ff] px-5 text-sm font-medium text-white">
              {email.button}
            </span>
            <p className="mt-1.5 text-xs text-[#5f5f5c]">{email.link}</p>
          </div>
          <div className="mt-5">
            {onMark ? (
              <button type="button" onClick={onMark} className="text-sm font-medium text-[#2340ff] underline underline-offset-4">
                {email.markLabel}
              </button>
            ) : (
              <span className="text-sm font-medium text-[#2340ff] underline underline-offset-4">{email.markLabel}</span>
            )}
            <p className="mt-1 text-xs leading-relaxed text-[#5f5f5c]">{email.markHint}</p>
          </div>
          <div className="mt-8 grid gap-1.5 border-t border-[#0a0a0a]/10 pt-4 text-xs leading-relaxed text-[#5f5f5c]">
            {email.footer.map((f) => (
              <p key={f}>{f}</p>
            ))}
          </div>
        </div>
      </div>
    </article>
  )
}

// ---- from the record ----------------------------------------------------------------------

/** On an "Urgent alert sent" or "Reminder sent" entry: the message as it went out. */
export function SentPreviewLink({ concern, entry }: { concern: ConcernDetail; entry: Entry }) {
  const state = usePrototype()
  const t = useT()
  const [open, setOpen] = useState(false)
  const items = concernItems(state, concern, t).filter((i) => !i.next)
  const m = concernMessages(state, concern)
  const key =
    entry.kind === "alert"
      ? "alert"
      : `r${m.reminders.find((r) => r.at.on === entry.date && r.at.at === entry.time)?.step ?? 0}`
  return (
    <>
      <Button variant="outline" size="sm" className="mt-4" onClick={() => setOpen(true)}>
        {t("See the message", "Ver el mensaje")}
      </Button>
      <MessagePreviewDialog
        open={open}
        onOpenChange={setOpen}
        subject={subjectOf(state, concern)}
        items={items}
        initial={key}
        title={entry.kind === "alert" ? t("Urgent alert", "Aviso urgente") : t("Reminder", "Recordatorio")}
      />
    </>
  )
}

// ---- every message, for Team and access ----------------------------------------------------

/**
 * Every message FairShift sends the business about concerns, with who gets it,
 * and a preview of each as a text and an email in both languages.
 */
export function MessagesWeSend({ state }: { state: State }) {
  const t = useT()
  useLang()
  const [opened, setOpened] = useState<string | null>(null)
  const [rulesOpen, setRulesOpen] = useState(false)
  const concerns = buildRecordData(state).concerns
  // the sample previews use a real concern where there is one
  const urgentOne =
    concerns.find((c) => !c.addressedOn && urgencyOf(c)) ?? concerns.find((c) => urgencyOf(c))
  const plainOne = concerns.find((c) => !c.addressedOn && !urgencyOf(c)) ?? concerns[0]
  const alertSubject = urgentOne ? subjectOf(state, urgentOne) : sampleSubject(state)
  const reminderSubject = plainOne ? subjectOf(state, plainOne) : sampleSubject(state)

  const rows: { key: string; icon: typeof Mail01Icon; title: string; when: string; who: string; item: Item; subject: Subject }[] = [
    {
      key: "alert",
      icon: Notification01Icon,
      title: t("Urgent alert", "Aviso urgente"),
      when: t(
        "Within the hour of the reply, at any time of day.",
        "En menos de una hora después de la respuesta, a cualquier hora."
      ),
      who: t(
        "The people who get concern alerts for that location, by their own channel, and every owner. Never a manager it names; no location manager when it names a manager.",
        "Las personas que reciben avisos de ese lugar, por su propio medio, y todos los dueños. Nunca a un encargado mencionado; a ningún encargado de lugar si menciona a uno."
      ),
      item: {
        key: "alert",
        label: t("Urgent alert", "Aviso urgente"),
        kind: { type: "alert" },
        to: urgentOne ? alertRecipients(state, urgentOne) : [],
      },
      subject: alertSubject,
    },
    ...Array.from({ length: STEP_COUNT_SHOWN }, (_, n) => ({
      key: `r${n}`,
      icon: AlarmClockIcon,
      title:
        n === 4
          ? t("Monthly reminder", "Recordatorio mensual")
          : n === 3
            ? t("Reminder at 1 week", "Recordatorio a la semana")
            : t(`Reminder at ${stepName(n)}`, `Recordatorio a las ${stepName(n)}`),
      when:
        n === 4
          ? t("Every month after that, until it’s addressed.", "Cada mes después, hasta que se atienda.")
          : t(`${stepName(n)} after it came in, if it’s still open.`, `${stepName(n)} después de que llegó, si sigue abierta.`),
      who:
        n < 2
          ? t(
              "Whoever got the concern and can mark it addressed, if they keep reminders on.",
              "Quien recibió la inquietud y puede marcarla como atendida, si tiene los recordatorios encendidos."
            )
          : n === 2
            ? t(
                "The same people, and from here every owner, whatever their settings.",
                "Las mismas personas y, desde aquí, todos los dueños, sin importar su configuración."
              )
            : t(
                "The same people, every owner, and from a week every admin too.",
                "Las mismas personas, todos los dueños y, desde una semana, también los administradores."
              ),
      item: {
        key: `r${n}`,
        label: stepName(n),
        kind: { type: "reminder" as const, step: n },
        to: plainOne ? reminderRecipients(state, plainOne, n) : [],
      },
      subject: reminderSubject,
    })),
  ]
  const current = rows.find((r) => r.key === opened)

  return (
    <section aria-labelledby="team-messages" className="grid gap-5">
      <div>
        <h2 id="team-messages" className="type-row">
          {t("Messages we send", "Mensajes que enviamos")}
        </h2>
        <p className="mt-1 max-w-[44rem] type-small text-muted-foreground">
          {t(
            "What FairShift sends your team about concerns, in each person’s language. Texts never include what anyone wrote.",
            "Lo que FairShift le envía a tu equipo sobre las inquietudes, en el idioma de cada quien. Los textos nunca incluyen lo que alguien escribió."
          )}{" "}
          <Tooltip>
            <TooltipTrigger
              render={<button type="button" className="inline text-foreground underline decoration-foreground/25 underline-offset-4 hover:decoration-foreground" />}
            >
              {t("When reminders stop", "Cuándo paran los recordatorios")}
            </TooltipTrigger>
            <TooltipContent className="max-w-72">
              {t(
                `Reminders stop the moment a concern is marked addressed, and wait for ${QUIET.to} AM if they fall at night.`,
                `Los recordatorios se detienen en cuanto se marca una inquietud como atendida, y esperan a las ${QUIET.to} AM si caen de noche.`
              )}
            </TooltipContent>
          </Tooltip>
        </p>
      </div>

      {/* reference, so it starts closed: a chevron opens the rules in place */}
      <div className="rounded-lg bg-[var(--paper-2)] px-5">
        <button
          type="button"
          aria-expanded={rulesOpen}
          aria-controls="urgent-rules"
          onClick={() => setRulesOpen((o) => !o)}
          className="flex min-h-12 w-full items-center justify-between gap-4 py-3 text-left type-label"
        >
          {t("Which concerns are urgent", "Qué inquietudes son urgentes")}
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            strokeWidth={2}
            aria-hidden
            className={cn(
              "size-5 shrink-0 text-muted-foreground transition-transform duration-[350ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
              rulesOpen && "rotate-180"
            )}
          />
        </button>
        <Collapsible open={rulesOpen} id="urgent-rules">
        <ul className="grid gap-2 pb-5 type-small text-muted-foreground">
          {URGENT_RULES.map((r, i) => (
            <li key={i} className="flex flex-col items-start gap-1 sm:flex-row sm:gap-3">
              <Badge variant="destructive" className="sm:mt-0.5 sm:w-36 sm:justify-start">
                {urgentLabel(r.kind)}
              </Badge>
              <span>
                {t(r.why.en, r.why.es)}
                {r.examples && t(`, such as ${r.examples.en}`, `, como ${r.examples.es}`)}.
              </span>
            </li>
          ))}
        </ul>
        </Collapsible>
      </div>

      <ul className="overflow-hidden rounded-xl bg-white shadow-[var(--shadow-soft)]">
        {rows.map((r) => (
          <li key={r.key} className="flex flex-col gap-3 border-b px-4 py-4 last:border-b-0 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
            <span className="flex min-w-0 flex-1 items-start gap-3">
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--paper-2)] text-muted-foreground">
                <HugeiconsIcon icon={r.icon} strokeWidth={1.75} className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block type-label">{r.title}</span>
                {/* when it goes out stays visible; who gets it is the tooltip on the people mark */}
                <span className="flex items-start gap-1.5 type-small text-muted-foreground">
                  <span>{r.when}</span>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          aria-label={t(`Who gets it: ${r.who}`, `Quién lo recibe: ${r.who}`)}
                          className="-my-0.5 grid size-6 shrink-0 place-items-center rounded-md transition-colors hover:text-foreground"
                        />
                      }
                    >
                      <HugeiconsIcon icon={UserMultiple02Icon} strokeWidth={1.75} aria-hidden className="size-3.5" />
                    </TooltipTrigger>
                    <TooltipContent className="max-w-72">{r.who}</TooltipContent>
                  </Tooltip>
                </span>
              </span>
            </span>
            <Button variant="outline" size="sm" className="shrink-0 self-start sm:self-center" onClick={() => setOpened(r.key)}>
              {t("Preview", "Ver")}
            </Button>
          </li>
        ))}
      </ul>
      <p className="type-small text-muted-foreground">
        {t(
          "The payday summary email isn’t designed yet; it will show here when it is.",
          "El correo del resumen del día de pago aún no está diseñado; aparecerá aquí cuando lo esté."
        )}
      </p>

      {current && (
        <MessagePreviewDialog
          key={current.key}
          open
          onOpenChange={(o) => !o && setOpened(null)}
          subject={current.subject}
          items={[current.item]}
          initial={current.key}
          title={current.title}
        />
      )}
    </section>
  )
}
