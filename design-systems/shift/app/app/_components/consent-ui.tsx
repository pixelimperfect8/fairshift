"use client"

// The owner's side of worker consent: a status chip per person, the line under
// it, and a side panel per person with what they agreed to, their consent
// history (append only, newest first), what the owner can do for that status,
// and previews of every message they get. Nothing here pressures an owner to
// chase anyone: check-ins are voluntary, so "no" and STOP are simply recorded.
import { useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Cancel01Icon,
  HelpCircleIcon,
  Link01Icon,
  Clock01Icon,
  Mail01Icon,
  MessageCancel01Icon,
  PhoneOff01Icon,
  SentIcon,
  SquareLock02Icon,
  UserCheck01Icon,
  UserRemove01Icon,
  Undo02Icon,
  PencilEdit02Icon,
  ViewIcon,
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"

import {
  appendConsent,
  checkinLink,
  consentHow,
  consentWords,
  CONSENT_WORDING,
  inviteAllowance,
  restoreWorker,
  type ConsentEvent,
  type ConsentType,
  type RemovedWorker,
} from "../_lib/consent"
import { firstName, formatDate, languageLabel, paydayText, plural } from "../_lib/data"
import { useT } from "../_lib/i18n"
import {
  helpReply,
  inviteEmail,
  inviteText,
  msgLang,
  startReply,
  stopReply,
  writtenIn,
  yesReply,
  type MsgLang,
} from "../_lib/messages"
import { Link } from "../_lib/nav"
import { setState, type State, type Worker } from "../_lib/store"
import type { StatusInfo, WorkerStatus } from "../_lib/worker-status"
import { PrototypeMark, PrototypeTip } from "./prototype-hint"
import { CountChip, TabIcon, tabClass } from "./dashboard-shared"

type T = ReturnType<typeof useT>

// ---- the chip -------------------------------------------------------------------

export function statusLabel(t: T, s: WorkerStatus | "removed") {
  return {
    active: t("Active", "Activo"),
    "opted-in": t("Opted in", "Aceptó"),
    invited: t("Invited", "Invitado"),
    "not-answering": t("Not answering", "Sin responder"),
    declined: t("Declined", "No aceptó"),
    "opted-out": t("Opted out", "Se dio de baja"),
    failed: t("Number failed", "Número falló"),
    removed: t("Removed", "Quitado"),
  }[s]
}

const quiet = "bg-[var(--paper-2)] text-muted-foreground"

/** A small chip: green for getting check-ins, amber only when the owner can fix something. */
export function StatusBadge({ status, className }: { status: WorkerStatus | "removed"; className?: string }) {
  const t = useT()
  const variant =
    status === "active" || status === "opted-in" ? "success" : status === "failed" ? "warning" : "ghost"
  return (
    <Badge variant={variant} className={cn(variant === "ghost" && quiet, className)}>
      {statusLabel(t, status)}
    </Badge>
  )
}

/** The few words under a chip: when, and how. */
export function statusLine(t: T, info: StatusInfo) {
  const on = (e?: ConsentEvent) => (e ? formatDate(e.on, "short") : "")
  switch (info.status) {
    case "active":
    case "opted-in":
      return info.consent ? `${on(info.consent)}, ${consentHow(info.consent)}` : ""
    case "invited":
      return info.since?.kind === "reminded"
        ? t(`Sent again ${on(info.since)}`, `Reenviada ${on(info.since)}`)
        : t(`Invited ${on(info.since)}`, `Invitado ${on(info.since)}`)
    case "not-answering":
      return t("No reply to the last 3", "Sin respuesta a los últimos 3")
    case "declined":
      return on(info.since)
    case "opted-out":
      return info.since?.how === "link"
        ? t(`Stopped ${on(info.since)}`, `Se dio de baja ${on(info.since)}`)
        : t(`Texted STOP ${on(info.since)}`, `Envió STOP ${on(info.since)}`)
    case "failed":
      return t(`Undeliverable ${on(info.since)}`, `No se entregó ${on(info.since)}`)
  }
}

// ---- the person panel ---------------------------------------------------------------

const EVENT_ICON: Record<ConsentType, typeof SentIcon> = {
  invited: SentIcon,
  reminded: SentIcon,
  "opted-in": UserCheck01Icon,
  declined: Cancel01Icon,
  "opted-out": MessageCancel01Icon,
  restarted: UserCheck01Icon,
  help: HelpCircleIcon,
  failed: PhoneOff01Icon,
  "number-changed": PencilEdit02Icon,
  removed: UserRemove01Icon,
  restored: Undo02Icon,
}

/**
 * Everything about one person's texts: their status and what (if anything)
 * the owner can do about it, their consent on record, previews of what they
 * get, and their history.
 */
export function PersonSheet({
  state,
  worker,
  info,
  removed,
  onClose,
  onEdit,
  onRemove,
}: {
  state: State
  worker: Worker | RemovedWorker | null
  info: StatusInfo | undefined
  removed?: boolean
  onClose: () => void
  onEdit?: (w: Worker) => void
  onRemove?: (w: Worker) => void
}) {
  const t = useT()
  const [preview, setPreview] = useState(false)
  return (
    <>
      <Sheet open={!!worker} onOpenChange={(o) => !o && onClose()}>
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto data-[side=right]:sm:max-w-xl">
          {worker && info && (
            <PersonBody
              state={state}
              worker={worker}
              info={info}
              removed={removed}
              t={t}
              onPreview={() => setPreview(true)}
              onEdit={onEdit}
              onRemove={onRemove}
              onClose={onClose}
            />
          )}
        </SheetContent>
      </Sheet>
      {worker && (
        <MessagesDialog
          open={preview}
          onOpenChange={setPreview}
          worker={worker}
          state={state}
        />
      )}
    </>
  )
}

type PersonTab = "status" | "history" | "messages" | "details"

function PersonBody({
  state,
  worker: w,
  info,
  removed,
  t,
  onPreview,
  onEdit,
  onRemove,
  onClose,
}: {
  state: State
  worker: Worker | RemovedWorker
  info: StatusInfo
  removed?: boolean
  t: T
  onPreview: () => void
  onEdit?: (w: Worker) => void
  onRemove?: (w: Worker) => void
  onClose: () => void
}) {
  const owner = state.profile.contactName || t("Owner", "Dueño")
  const first = firstName(w.name)
  const allowance = inviteAllowance(info.log)
  const history = [...info.log].reverse()
  const [tab, setTab] = useState<PersonTab>("status")
  const removedOn = info.log.findLast((e) => e.kind === "removed")?.on ?? ("removedOn" in w ? w.removedOn : "")

  const resend = () => {
    appendConsent(setState, w.id, {
      kind: "reminded",
      how: "owner",
      by: owner,
      channels: w.email ? ["text", "email"] : ["text"],
    })
    toast.add({
      type: "success",
      title: t(`Invite sent again to ${w.name}`, `Invitación reenviada a ${w.name}`),
      description: t(
        "If they don't reply, they won't get texts.",
        "Si no responde, no recibirá mensajes."
      ),
    })
  }
  const simulate = (type: ConsentType) =>
    appendConsent(setState, w.id, {
      kind: type,
      how: "text",
      ...(type === "restarted" || type === "opted-in" ? { lang: w.language, wording: CONSENT_WORDING } : {}),
    })

  return (
    <>
      <SheetHeader className="gap-3 border-b p-6 pr-14">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={removed ? "removed" : info.status} />
          {removed && <StatusBadge status={info.status} />}
        </div>
        <SheetTitle className="type-row">{w.name}</SheetTitle>
        <SheetDescription>
          {[w.location, t(`reads ${w.language}`, `lee ${languageLabel(w.language).toLowerCase()}`), w.manager && t(`manager ${w.manager}`, `encargado ${w.manager}`)]
            .filter(Boolean)
            .join(" · ")}
        </SheetDescription>
      </SheetHeader>

      {/* tabs rather than one long panel: where they stand, their history,
          what they get, and their details */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as PersonTab)} className="gap-0">
        <div className="sticky top-0 z-10 border-b bg-[var(--band)] px-6 pt-2">
          <TabsList variant="line" aria-label={t(`About ${w.name}`, `Sobre ${w.name}`)} className="max-sm:overflow-x-auto">
            <TabsTrigger value="status" className={tabClass}>
              <TabIcon icon={UserCheck01Icon} />
              {t("Status", "Estado")}
            </TabsTrigger>
            <TabsTrigger value="history" className={tabClass}>
              <TabIcon icon={Clock01Icon} />
              {t("History", "Historial")}
              <CountChip count={history.length} />
            </TabsTrigger>
            <TabsTrigger value="messages" className={tabClass}>
              <TabIcon icon={Mail01Icon} />
              {t("Messages", "Mensajes")}
            </TabsTrigger>
            <TabsTrigger value="details" className={tabClass}>
              <TabIcon icon={PencilEdit02Icon} />
              {t("Details", "Datos")}
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="status" className="flex flex-col gap-8 p-6">
          {/* what this status means, and what the owner can (or needn't) do */}
          <section className="rounded-lg bg-[var(--paper-soft)] p-4">
            {removed ? (
              <>
                <p className="type-small">
                  {t(
                    `Removed from the roster${removedOn ? ` on ${formatDate(removedOn)}` : ""}. FairShift doesn't text ${first}, and their past check-ins stay in the record.`,
                    `Quitado de la lista${removedOn ? ` el ${formatDate(removedOn)}` : ""}. FairShift no le envía mensajes a ${first}, y sus check-ins anteriores se quedan en el registro.`
                  )}
                </p>
                {onEdit && <Button
                  className="mt-4"
                  variant="outline"
                  onClick={() => {
                    restoreWorker(setState, w as RemovedWorker, owner)
                    toast.add({ type: "success", title: t(`${w.name} is back on the roster`, `${w.name} regresó a la lista`) })
                    onClose()
                  }}
                >
                  <HugeiconsIcon icon={Undo02Icon} strokeWidth={2} data-icon="inline-start" />
                  {t("Restore to the roster", "Regresar a la lista")}
                </Button>}
              </>
            ) : (
              <StatusNote state={state} worker={w} info={info} t={t} allowance={allowance} onResend={onEdit && resend} onFix={onEdit && (() => onEdit(w))} />
            )}
          </section>

          {info.consent && (
            <Block
              title={
                info.status === "opted-out"
                  ? t("Earlier consent, since withdrawn", "Consentimiento anterior, ya retirado")
                  : t("Consent on record", "Consentimiento registrado")
              }
            >
              <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-2 type-small">
                <dt className="text-muted-foreground">{t("Said yes", "Dijo que sí")}</dt>
                <dd>
                  {formatDate(info.consent.on)}, {info.consent.at}
                </dd>
                <dt className="text-muted-foreground">{t("How", "Cómo")}</dt>
                <dd>
                  {info.consent.how === "text"
                    ? t("Replied YES to the invite text", "Respondió YES al mensaje de invitación")
                    : t("Chose Yes on the consent page", "Eligió Sí en la página de consentimiento")}
                </dd>
                <dt className="text-muted-foreground">{t("Texts in", "Mensajes en")}</dt>
                <dd>{t(info.consent.lang ?? w.language, languageLabel(info.consent.lang ?? w.language))}</dd>
                <dt className="text-muted-foreground">{t("Wording", "Texto")}</dt>
                <dd>{info.consent.wording ?? CONSENT_WORDING}</dd>
              </dl>
              <p className="mt-3 flex items-center gap-1.5 type-small text-muted-foreground">
                <HugeiconsIcon icon={SquareLock02Icon} strokeWidth={1.75} aria-hidden className="size-3.5" />
                {t("Kept as given. It can't be edited.", "Se guarda tal como se dio. No se puede editar.")}
              </p>
            </Block>
          )}

          {!removed && onEdit && (
            <Block title={t("Try it", "Pruébalo")}>
              <PrototypeTip
                text={t(
                  "Prototype only: pretend this person texted FairShift, to see what the roster and the record show.",
                  "Solo en el prototipo: simula que esta persona le escribió a FairShift, para ver qué muestran la lista y el registro."
                )}
              >
                <p className="flex w-fit items-center type-small text-muted-foreground">
                  <PrototypeMark />
                  {t("As if they texted:", "Como si enviara:")}
                </p>
              </PrototypeTip>
              <div className="mt-2 flex flex-wrap gap-2">
                {info.status === "invited" && (
                  <Button size="sm" variant="outline" onClick={() => simulate("opted-in")}>YES</Button>
                )}
                {(info.status === "opted-out" || info.status === "declined") && (
                  <Button size="sm" variant="outline" onClick={() => simulate("restarted")}>START</Button>
                )}
                {(info.status === "active" || info.status === "opted-in" || info.status === "not-answering") && (
                  <Button size="sm" variant="outline" onClick={() => simulate("opted-out")}>STOP</Button>
                )}
                <Button size="sm" variant="outline" onClick={() => simulate("help")}>HELP</Button>
                {info.status !== "failed" && (
                  <Button size="sm" variant="ghost" onClick={() => simulate("failed")}>
                    {t("Text fails", "Falla el mensaje")}
                  </Button>
                )}
              </div>
            </Block>
          )}
        </TabsContent>
        <TabsContent value="history" className="p-6">
            <ol className="border-t">
              {history.map((e) => {
                const words = consentWords(e, w.name)
                return (
                  <li key={e.id} className="flex gap-3 border-b py-3">
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-7 shrink-0 place-items-center rounded-full bg-foreground/[0.05] text-muted-foreground",
                        (e.kind === "opted-in" || e.kind === "restarted") && "text-success",
                        e.kind === "failed" && "text-warning"
                      )}
                    >
                      <HugeiconsIcon icon={EVENT_ICON[e.kind]} strokeWidth={1.75} className="size-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block type-small font-medium">{words.title}</span>
                      <span className="block type-small text-muted-foreground">{words.detail}</span>
                      <span className="mt-0.5 block type-small text-muted-foreground tabular-nums">
                        {formatDate(e.on, "short")}, {e.at}
                        {e.by ? ` · ${e.by}` : ""}
                      </span>
                    </span>
                  </li>
                )
              })}
            </ol>
            <p className="mt-3 flex items-center gap-1.5 type-small text-muted-foreground">
              <HugeiconsIcon icon={SquareLock02Icon} strokeWidth={1.75} aria-hidden className="size-3.5" />
              {t(
                "Append only. Each change is a new, dated line; nothing is edited or removed.",
                "Solo se agrega. Cada cambio es una línea nueva con fecha; nada se edita ni se borra."
              )}
            </p>

        </TabsContent>
        <TabsContent value="messages" className="p-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button variant="outline" onClick={onPreview}>
                <HugeiconsIcon icon={Mail01Icon} strokeWidth={2} data-icon="inline-start" />
                {t("Preview their texts and email", "Ver sus mensajes y correo")}
              </Button>
              <Button variant="outline" nativeButton={false} render={<Link href={`/app/optin?w=${w.id}`} />}>
                <HugeiconsIcon icon={Link01Icon} strokeWidth={2} data-icon="inline-start" />
                {t("Consent page", "Página de consentimiento")}
              </Button>
              <Button variant="outline" nativeButton={false} render={<Link href={`/app/checkin?w=${w.id}`} />}>
                <HugeiconsIcon icon={ViewIcon} strokeWidth={2} data-icon="inline-start" />
                {t("Check-in page", "Página del check-in")}
              </Button>
            </div>

        </TabsContent>
        <TabsContent value="details" className="p-6">
            <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-2 type-small">
              <dt className="text-muted-foreground">{t("Mobile", "Celular")}</dt>
              <dd className="tabular-nums">{w.mobile || "—"}</dd>
              <dt className="text-muted-foreground">{t("Email", "Correo")}</dt>
              <dd className="break-all">{w.email || t("Not given", "Sin dato")}</dd>
              <dt className="text-muted-foreground">{t("Language", "Idioma")}</dt>
              <dd>{languageLabel(w.language)}</dd>
              <dt className="text-muted-foreground">{t("Location", "Ubicación")}</dt>
              <dd>{w.location}</dd>
              <dt className="text-muted-foreground">{t("Manager", "Encargado")}</dt>
              <dd>{w.manager || "—"}</dd>
            </dl>
            {!removed && (onEdit || onRemove) && (
              <div className="mt-4 flex flex-wrap gap-2">
                {onEdit && (
                  <Button variant="outline" size="sm" onClick={() => onEdit(w)}>
                    {t("Edit details", "Editar datos")}
                  </Button>
                )}
                {onRemove && (
                  <Button variant="ghost" size="sm" onClick={() => onRemove(w)}>
                    {t("Remove from roster", "Quitar de la lista")}
                  </Button>
                )}
              </div>
            )}

        </TabsContent>
      </Tabs>
    </>
  )
}

/** What a status means for the owner, in calm words, with the one action it allows. */
function StatusNote({
  state,
  worker: w,
  info,
  t,
  allowance,
  onResend,
  onFix,
}: {
  state: State
  worker: Worker
  info: StatusInfo
  t: T
  allowance: ReturnType<typeof inviteAllowance>
  /** absent for a role that can't change the roster: the note stays, the button goes */
  onResend?: () => void
  onFix?: () => void
}) {
  const first = firstName(w.name)
  const since = info.since ? formatDate(info.since.on) : ""
  const next = formatDate(state.profile.nextPayday)
  const nothing = t("There's nothing you need to do.", "No necesitas hacer nada.")
  switch (info.status) {
    case "active":
      return (
        <p className="type-small">
          {t(
            `${first} gets the check-in each payday. The next one goes out ${next}.`,
            `${first} recibe el check-in cada día de pago. El próximo sale el ${next}.`
          )}
        </p>
      )
    case "opted-in":
      return (
        <p className="type-small">
          {t(
            `${first} said yes ${since}. Their first check-in goes out ${next}.`,
            `${first} dijo que sí el ${since}. Su primer check-in sale el ${next}.`
          )}
        </p>
      )
    case "invited":
      return (
        <>
          <p className="type-small">
            {t(
              `Invited ${since}, no reply yet. ${first} only gets check-ins after saying yes, by text or on the consent page.`,
              `Invitado el ${since}, sin respuesta. ${first} solo recibe check-ins después de decir que sí, por mensaje o en la página de consentimiento.`
            )}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {onResend && <Button variant="outline" disabled={!allowance.canSend} onClick={onResend}>
              <HugeiconsIcon icon={SentIcon} strokeWidth={2} data-icon="inline-start" />
              {t("Send the invite again", "Reenviar la invitación")}
            </Button>}
            <span className="type-small text-muted-foreground">
              {allowance.left === 0
                ? t(
                    `Sent ${allowance.sent} times, the most we send. They can still text START to join.`,
                    `Enviada ${allowance.sent} veces, el máximo. Aún puede enviar START para unirse.`
                  )
                : !allowance.canSend
                  ? t(
                      `You can send it again from ${formatDate(allowance.nextOn, "short")}.`,
                      `Puedes reenviarla a partir del ${formatDate(allowance.nextOn, "short")}.`
                    )
                  : t(
                      `${plural(allowance.left, "more send", "more sends")} left, a week apart.`,
                      `Quedan ${plural(allowance.left, "envío", "envíos")}, con una semana entre cada uno.`
                    )}
            </span>
          </div>
        </>
      )
    case "not-answering":
      return (
        <p className="type-small">
          {t(
            `No reply to the last 3 check-ins. That's fine: answering is optional, and some people read without replying. ${nothing}`,
            `Sin respuesta a los últimos 3 check-ins. Está bien: responder es opcional, y algunas personas leen sin responder. ${nothing}`
          )}
        </p>
      )
    case "declined":
      return (
        <p className="type-small">
          {t(
            `${first} said no thanks ${since}. FairShift won't text them. Check-ins are voluntary, so ${nothing.toLowerCase()} If they change their mind, they can text START.`,
            `${first} dijo que no, gracias, el ${since}. FairShift no le enviará mensajes. Los check-ins son voluntarios, así que no necesitas hacer nada. Si cambia de opinión, puede enviar START.`
          )}
        </p>
      )
    case "opted-out":
      return (
        <p className="type-small">
          {t(
            `${first} ${info.since?.how === "link" ? "stopped check-ins" : "texted STOP"} ${since}. FairShift won't text them unless they text START. Only they can rejoin; you can't sign someone back up. ${nothing}`,
            `${first} ${info.since?.how === "link" ? "detuvo los check-ins" : "envió STOP"} el ${since}. FairShift no le enviará mensajes a menos que envíe START. Solo esa persona puede volver; tú no puedes inscribirla. ${nothing}`
          )}
        </p>
      )
    case "failed":
      return (
        <>
          <p className="type-small">
            {t(
              `The text on ${since} didn't go through: the carrier says ${w.mobile} can't get texts. Check the number with ${first}. A new number gets a new invite.`,
              `El mensaje del ${since} no llegó: el operador dice que ${w.mobile} no puede recibir mensajes. Confirma el número con ${first}. Un número nuevo recibe una invitación nueva.`
            )}
          </p>
          {onFix && <Button className="mt-4" variant="outline" onClick={onFix}>
            <HugeiconsIcon icon={PencilEdit02Icon} strokeWidth={2} data-icon="inline-start" />
            {t("Fix the number", "Corregir el número")}
          </Button>}
        </>
      )
  }
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 type-label">{title}</h3>
      {children}
    </section>
  )
}

// ---- previews of what a worker gets --------------------------------------------------

/** A phone's text thread: messages from FairShift, and the person's replies in blue. */
export function TextThread({
  lang,
  lines,
  className,
  caption,
}: {
  lang: MsgLang
  lines: { from: "fairshift" | "worker"; text: string }[]
  className?: string
  /** the line above the messages; on a worker's page, in their language */
  caption?: string
}) {
  const t = useT()
  return (
    <div className={cn("rounded-xl bg-[var(--paper-soft)] p-4 shadow-[var(--shadow-soft)]", className)} lang={lang}>
      <p className="mb-3 text-center type-small text-muted-foreground">
        {caption ?? t("From FairShift's registered number", "Del número registrado de FairShift")}
      </p>
      <BubbleGroup className="gap-2">
        {lines.map((l, i) => (
          <Bubble
            key={i}
            align={l.from === "worker" ? "end" : "start"}
            variant={l.from === "worker" ? "default" : "muted"}
            className="max-w-[88%]"
          >
            <BubbleContent className={cn(l.from === "worker" && l.text.length < 6 && "min-w-10 text-center")}>
              {l.text}
            </BubbleContent>
          </Bubble>
        ))}
      </BubbleGroup>
    </div>
  )
}

/** The invite email, as it would open. */
export function EmailPreview({ lang, worker, state }: { lang: MsgLang; worker: Pick<Worker, "id" | "name">; state: State }) {
  const m = inviteEmail(lang, worker, state.profile.name, state.profile.contactName)
  return (
    <div className="fs-paper overflow-hidden rounded-xl bg-white shadow-[var(--shadow-soft)]" lang={lang}>
      <div className="border-b px-5 py-3 type-small">
        <p>
          <span className="font-medium">{m.from}</span>{" "}
          <span className="text-muted-foreground">&lt;{m.address}&gt;</span>
        </p>
        <p className="mt-0.5 font-medium">{m.subject}</p>
      </div>
      <div className="flex flex-col gap-4 px-5 py-5 type-small">
        <p>{m.greeting}</p>
        <p>{m.intro}</p>
        <dl className="border-t">
          {m.points.map(([h, d]) => (
            <div key={h} className="border-b py-3">
              <dt className="font-medium">{h}</dt>
              <dd className="mt-0.5 text-muted-foreground">{d}</dd>
            </div>
          ))}
        </dl>
        <span className="inline-flex h-11 w-fit items-center rounded-lg bg-primary px-5 font-medium text-primary-foreground">
          {m.button}
        </span>
        <p className="text-muted-foreground">
          {m.link}
          <br />
          {m.orText}
        </p>
        <p className="border-t pt-4 text-xs text-muted-foreground">{m.footer}</p>
      </div>
    </div>
  )
}

/**
 * Every message a person can get, in their language: the invite by text and
 * by email, the payday text, and the replies to YES, STOP, START and HELP.
 */
export function MessagesPreview({ worker, state }: { worker: Pick<Worker, "id" | "name" | "language" | "email">; state: State }) {
  const t = useT()
  const [lang, setLang] = useState<MsgLang>(msgLang(worker.language))
  const business = state.profile.name
  const first = firstName(worker.name)
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={lang} onValueChange={(v) => setLang(v as MsgLang)}>
          <TabsList>
            <TabsTrigger value="en">English</TabsTrigger>
            <TabsTrigger value="es">Español</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      {!writtenIn(worker.language) && (
        <p className="mt-3 type-small text-muted-foreground">
          {t(
            `${first}'s texts go out in ${worker.language}. Shown here in English and Spanish; the other languages need a native speaker's review before launch.`,
            `Los mensajes de ${first} salen en ${languageLabel(worker.language).toLowerCase()}. Aquí se muestran en inglés y español; los demás idiomas necesitan revisión de un hablante nativo antes del lanzamiento.`
          )}
        </p>
      )}
      <Tabs defaultValue="invite" className="mt-5 w-full">
        <TabsList className="max-w-full overflow-x-auto">
          <TabsTrigger value="invite">{t("Invite text", "Invitación por texto")}</TabsTrigger>
          <TabsTrigger value="email">{t("Invite email", "Invitación por correo")}</TabsTrigger>
          <TabsTrigger value="payday">{t("Payday text", "Mensaje de pago")}</TabsTrigger>
          <TabsTrigger value="replies">{t("Replies", "Respuestas")}</TabsTrigger>
        </TabsList>
        <TabsContent value="invite" className="mt-3">
          <TextThread lang={lang} lines={inviteText(lang, worker, business).map((text) => ({ from: "fairshift", text }))} />
          <p className="mt-3 type-small text-muted-foreground">
            {t(
              "Sent when check-ins are turned on, or when someone is added later. Replying YES counts as consent; so does Yes on the consent page.",
              "Se envía al activar los check-ins, o cuando se agrega a alguien después. Responder YES cuenta como consentimiento; también elegir Sí en la página de consentimiento."
            )}
          </p>
        </TabsContent>
        <TabsContent value="email" className="mt-3">
          {worker.email ? (
            <EmailPreview lang={lang} worker={worker} state={state} />
          ) : (
            <>
              <p className="mb-3 type-small text-muted-foreground">
                {t(
                  `No email on file for ${first}, so the invite goes by text only. With an email, they'd also get this:`,
                  `No hay correo de ${first}, así que la invitación va solo por texto. Con un correo, también recibiría esto:`
                )}
              </p>
              <EmailPreview lang={lang} worker={worker} state={state} />
            </>
          )}
        </TabsContent>
        <TabsContent value="payday" className="mt-3">
          <TextThread
            lang={lang}
            lines={paydayText(lang, first, business, checkinLink(worker, state.profile.nextPayday)).map((text) => ({ from: "fairshift", text }))}
          />
          <p className="mt-3 type-small text-muted-foreground">
            {t(
              "On payday, separate from the paycheck. The link opens their own answer page for this payday only.",
              "El día de pago, aparte del cheque. El enlace abre su propia página de respuestas, solo para ese día de pago."
            )}
          </p>
        </TabsContent>
        <TabsContent value="replies" className="mt-3 flex flex-col gap-3">
          <TextThread
            lang={lang}
            lines={[
              { from: "worker", text: "YES" },
              { from: "fairshift", text: yesReply(lang, business) },
              { from: "worker", text: "HELP" },
              { from: "fairshift", text: helpReply(lang, business) },
              { from: "worker", text: "STOP" },
              { from: "fairshift", text: stopReply(lang, business) },
              { from: "worker", text: "START" },
              { from: "fairshift", text: startReply(lang, business) },
            ]}
          />
          <p className="type-small text-muted-foreground">
            {t(
              "STOP works at any time, in any message, and takes effect at once. After it, FairShift sends nothing more unless they text START.",
              "STOP funciona en cualquier momento, en cualquier mensaje, y aplica de inmediato. Después, FairShift no envía nada más a menos que envíen START."
            )}
          </p>
        </TabsContent>
      </Tabs>
    </div>
  )
}

export function MessagesDialog({
  open,
  onOpenChange,
  worker,
  state,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  worker: Pick<Worker, "id" | "name" | "language" | "email">
  state: State
}) {
  const t = useT()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t(`What ${worker.name} gets`, `Lo que recibe ${worker.name}`)}</DialogTitle>
          <DialogDescription>
            {t(
              "Previews. Nothing is sent from this prototype.",
              "Vistas previas. Este prototipo no envía nada."
            )}
          </DialogDescription>
        </DialogHeader>
        {open && <MessagesPreview worker={worker} state={state} />}
      </DialogContent>
    </Dialog>
  )
}

