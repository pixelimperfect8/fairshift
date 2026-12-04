"use client"

// The pieces of the team feature (_lib/team.ts): chips and initials, the alert
// settings, the invite and edit-access sheets, the invitation preview, the
// remove and transfer confirmations, the routing summary the dashboard and the
// Team screen share, the "invite your team" nudge and the "Viewing as" banner.
import { useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  InformationCircleIcon,
  Mail01Icon,
  Notification01Icon,
  Route01Icon,
  SmartPhone01Icon,
  UserAdd01Icon,
  UserIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Bubble, BubbleContent, BubbleGroup } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

import { accessFor } from "../_lib/access"
import { formatPhone, isPhone, phoneDigits, todayISO } from "../_lib/data"
import { useT } from "../_lib/i18n"
import { inviteContent } from "../_lib/invite"
import { Link, useRouter } from "../_lib/nav"
import type { Location, State } from "../_lib/store"
import {
  activeMembers,
  activeOwners,
  askToInvite,
  changeAccess,
  defaultNotify,
  dismissNudge,
  displayName,
  invite,
  INVITE_DAYS,
  joinNames,
  linkedWorker,
  memberLocations,
  openInvitation,
  removeBlock,
  removeMember,
  cancelInvite,
  roleChangeBlock,
  roleLine,
  roleName,
  ROLES,
  routingSummary,
  samePerson,
  setNotify,
  setViewingAs,
  teamOf,
  transferOwnership,
  viewer,
  type Member,
  type Notify,
  type Role,
} from "../_lib/team"
import { PrototypeMark } from "./prototype-hint"
import { TabIcon, tabClass } from "./dashboard-shared"

// ---- small pieces -------------------------------------------------------------------

export function Initials({ name, className }: { name: string; className?: string }) {
  const letters =
    name
      .split(/[\s@.]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?"
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--paper-2)] text-sm font-medium text-foreground/70",
        className
      )}
    >
      {letters}
    </span>
  )
}

export type ChipTone = "neutral" | "role" | "you" | "warning" | "success"
export function Chip({ tone = "neutral", children }: { tone?: ChipTone; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center truncate rounded-[4px] px-1.5 py-0.5 text-xs",
        tone === "neutral" && "bg-[var(--paper-2)] text-muted-foreground",
        tone === "role" && "bg-foreground/[0.07] text-foreground",
        tone === "you" && "bg-primary/10 text-primary",
        tone === "warning" && "bg-warning/14 text-warning",
        tone === "success" && "bg-success/12 text-success"
      )}
    >
      {children}
    </span>
  )
}

/** A member's alerts in one line. */
export function useNotifyLine() {
  const t = useT()
  return (m: Member, locations: Location[]) => {
    const parts: string[] = []
    const n = m.notify
    if (!n.concerns || (!n.text && !n.email)) parts.push(t("No concern alerts", "Sin avisos de inquietudes"))
    else {
      const ways = joinNames([n.text && t("text", "texto"), n.email && t("email", "correo")].filter(Boolean) as string[])
      const mine = memberLocations(m, locations)
      const where =
        n.where === "all"
          ? mine
            ? joinNames(mine.map((l) => l.name))
            : t("all locations", "todos los lugares")
          : joinNames(locations.filter((l) => (n.where as string[]).includes(l.id)).map((l) => l.name))
      parts.push(t(`Concerns at ${where || "no locations"} by ${ways}`, `Inquietudes de ${where || "ningún lugar"} por ${ways}`))
      if (n.reminders === false) parts.push(t("no reminders", "sin recordatorios"))
    }
    if (n.summary) parts.push(t("payday summary", "resumen del día de pago"))
    return parts.join(" · ")
  }
}

// ---- alert settings -----------------------------------------------------------------

/**
 * Who gets what, as three plain choices: concern alerts (by text and/or email,
 * for all their locations or some), and the payday summary.
 */
export function AlertFields({
  idPrefix,
  role,
  notify,
  onChange,
  locations,
  managerLocations,
  hasMobile,
  hasEmail,
}: {
  idPrefix: string
  role: Role
  notify: Notify
  onChange: (n: Notify) => void
  locations: Location[]
  /** a location manager's own locations */
  managerLocations: string[]
  hasMobile: boolean
  hasEmail: boolean
}) {
  const t = useT()
  const set = (patch: Partial<Notify>) => onChange({ ...notify, ...patch })
  const named = locations.filter((l) => l.name)
  const pool = role === "manager" ? named.filter((l) => managerLocations.includes(l.id)) : named
  const some = notify.where !== "all"
  const chosen = notify.where === "all" ? pool.map((l) => l.id) : notify.where
  return (
    <FieldSet className="gap-4">
      <FieldLegend variant="label" className="mb-1">
        {t("Notifications", "Avisos")}
      </FieldLegend>
      <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor={`${idPrefix}-concerns`}>{t("Concern alerts", "Avisos de inquietudes")}</FieldLabel>
          <FieldDescription>
            {t(
              "As soon as a concern comes in, with a suggested next step.",
              "En cuanto llega una inquietud, con un siguiente paso sugerido."
            )}
          </FieldDescription>
        </FieldContent>
        <Switch
          id={`${idPrefix}-concerns`}
          checked={notify.concerns}
          onCheckedChange={(v) => set({ concerns: v })}
        />
      </Field>
      {notify.concerns && (
        <div className="grid gap-4 border-l-2 border-foreground/10 pl-4">
          <div className="flex flex-wrap gap-x-6 gap-y-3" role="group" aria-label={t("Send alerts by", "Enviar avisos por")}>
            <Field orientation="horizontal" className="w-auto">
              <Checkbox
                id={`${idPrefix}-text`}
                checked={notify.text}
                disabled={!hasMobile}
                onCheckedChange={(v) => set({ text: v === true })}
              />
              <FieldLabel htmlFor={`${idPrefix}-text`} className="font-normal">
                {t("By text", "Por texto")}
              </FieldLabel>
            </Field>
            <Field orientation="horizontal" className="w-auto">
              <Checkbox
                id={`${idPrefix}-email`}
                checked={notify.email}
                disabled={!hasEmail}
                onCheckedChange={(v) => set({ email: v === true })}
              />
              <FieldLabel htmlFor={`${idPrefix}-email`} className="font-normal">
                {t("By email", "Por correo")}
              </FieldLabel>
            </Field>
          </div>
          {(!hasMobile || !hasEmail) && (
            <p className="type-small text-muted-foreground">
              {!hasMobile
                ? t("Add a mobile number to get alerts by text.", "Agrega un celular para recibir avisos por texto.")
                : t("Add an email to get alerts by email.", "Agrega un correo para recibir avisos por correo.")}
            </p>
          )}
          {/* reminders ride on the alerts: same channels, same locations (alerts.ts) */}
          <Field orientation="horizontal">
            <Checkbox
              id={`${idPrefix}-reminders`}
              checked={notify.reminders !== false}
              onCheckedChange={(v) => set({ reminders: v === true })}
            />
            <FieldContent>
              <FieldLabel htmlFor={`${idPrefix}-reminders`} className="font-normal">
                {t("Reminders while a concern is open", "Recordatorios mientras una inquietud siga abierta")}
              </FieldLabel>
              <FieldDescription>
                {t(
                  "At 24, 48 and 72 hours, a week, then monthly, until it’s marked addressed. From 72 hours owners get them anyway.",
                  "A las 24, 48 y 72 horas, a la semana y luego cada mes, hasta que se marque como atendida. Desde las 72 horas los dueños los reciben de todos modos."
                )}
              </FieldDescription>
            </FieldContent>
          </Field>
          {!notify.text && !notify.email && (
            <p className="type-small text-warning">
              {t("Choose text, email or both, or turn alerts off.", "Elige texto, correo o ambos, o apaga los avisos.")}
            </p>
          )}
          {pool.length > 1 && (
            <RadioGroup
              value={some ? "some" : "all"}
              onValueChange={(v) => set({ where: v === "all" ? "all" : pool.map((l) => l.id) })}
              aria-label={t("Which locations", "Qué lugares")}
              className="gap-2"
            >
              <Field orientation="horizontal">
                <RadioGroupItem value="all" id={`${idPrefix}-where-all`} />
                <FieldLabel htmlFor={`${idPrefix}-where-all`} className="font-normal">
                  {role === "manager"
                    ? t("All their locations", "Todos sus lugares")
                    : t("All locations", "Todos los lugares")}
                </FieldLabel>
              </Field>
              <Field orientation="horizontal">
                <RadioGroupItem value="some" id={`${idPrefix}-where-some`} />
                <FieldLabel htmlFor={`${idPrefix}-where-some`} className="font-normal">
                  {t("Only some", "Solo algunos")}
                </FieldLabel>
              </Field>
            </RadioGroup>
          )}
          {some && pool.length > 1 && (
            <div className="grid gap-2 pl-7" role="group" aria-label={t("Alert locations", "Lugares de los avisos")}>
              {pool.map((l) => (
                <Field key={l.id} orientation="horizontal">
                  <Checkbox
                    id={`${idPrefix}-loc-${l.id}`}
                    checked={chosen.includes(l.id)}
                    onCheckedChange={(v) =>
                      set({ where: v ? [...chosen, l.id] : chosen.filter((x) => x !== l.id) })
                    }
                  />
                  <FieldLabel htmlFor={`${idPrefix}-loc-${l.id}`} className="font-normal">
                    {l.name}
                  </FieldLabel>
                </Field>
              ))}
            </div>
          )}
        </div>
      )}
      <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor={`${idPrefix}-summary`}>{t("Payday summary", "Resumen del día de pago")}</FieldLabel>
          <FieldDescription>
            {t(
              "An email after each payday: how many answered and what is still open. No names and no replies.",
              "Un correo después de cada día de pago: cuántos respondieron y qué sigue abierto. Sin nombres ni respuestas."
            )}
          </FieldDescription>
        </FieldContent>
        <Switch
          id={`${idPrefix}-summary`}
          checked={notify.summary}
          disabled={!hasEmail}
          onCheckedChange={(v) => set({ summary: v })}
        />
      </Field>
    </FieldSet>
  )
}

// ---- role choice -------------------------------------------------------------------

function RoleChoice({
  idPrefix,
  value,
  onChange,
  blocked,
}: {
  idPrefix: string
  value: Role
  onChange: (r: Role) => void
  /** why a role can't be picked, by role */
  blocked: (r: Role) => string
}) {
  const t = useT()
  const reasons = [...new Set(ROLES.map(blocked).filter(Boolean))]
  return (
    <FieldSet className="gap-3">
      <FieldLegend variant="label" className="mb-0">
        {t("Role", "Rol")}
      </FieldLegend>
      <RadioGroup
        value={value}
        onValueChange={(v) => onChange(v as Role)}
        aria-label={t("Role", "Rol")}
        aria-describedby={reasons.length ? `${idPrefix}-role-why` : undefined}
      >
        {ROLES.map((r) => {
          const off = r !== value && !!blocked(r)
          return (
            <FieldLabel key={r} htmlFor={`${idPrefix}-role-${r}`} className={cn(off && "opacity-60")}>
              <Field orientation="horizontal" data-disabled={off || undefined}>
                <FieldContent>
                  <FieldTitle>{roleName(r)}</FieldTitle>
                  <FieldDescription>{roleLine(r)}</FieldDescription>
                </FieldContent>
                <RadioGroupItem value={r} id={`${idPrefix}-role-${r}`} disabled={off} />
              </Field>
            </FieldLabel>
          )
        })}
      </RadioGroup>
      {reasons.length > 0 && (
        <p id={`${idPrefix}-role-why`} className="flex items-start gap-2 type-small text-muted-foreground">
          <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={1.75} aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{reasons.join(" ")}</span>
        </p>
      )}
    </FieldSet>
  )
}

function LocationChoice({
  idPrefix,
  locations,
  value,
  onChange,
  error,
}: {
  idPrefix: string
  locations: Location[]
  value: string[]
  onChange: (ids: string[]) => void
  error?: string
}) {
  const t = useT()
  return (
    <FieldSet className="gap-3" data-invalid={!!error || undefined}>
      <FieldLegend variant="label" className="mb-0">
        {t("Locations they manage", "Lugares que maneja")}
      </FieldLegend>
      <FieldDescription>
        {t(
          "They see concerns and the roster for these locations only.",
          "Solo ve las inquietudes y la lista de estos lugares."
        )}
      </FieldDescription>
      <div className="grid gap-2" role="group" aria-label={t("Locations they manage", "Lugares que maneja")}>
        {locations
          .filter((l) => l.name)
          .map((l) => (
            <Field key={l.id} orientation="horizontal">
              <Checkbox
                id={`${idPrefix}-mloc-${l.id}`}
                checked={value.includes(l.id)}
                aria-invalid={!!error || undefined}
                onCheckedChange={(v) => onChange(v ? [...value, l.id] : value.filter((x) => x !== l.id))}
              />
              <FieldLabel htmlFor={`${idPrefix}-mloc-${l.id}`} className="font-normal">
                {l.name}
              </FieldLabel>
            </Field>
          ))}
      </div>
      {error && <FieldError id={`${idPrefix}-mloc-error`}>{error}</FieldError>}
    </FieldSet>
  )
}

/** The note shown when a team member is also on the worker roster. */
export function RosterNote({ name, self }: { name: string; self?: boolean }) {
  const t = useT()
  return (
    <p className="flex items-start gap-3 rounded-xl bg-[var(--paper-soft)] px-4 py-3 type-small text-muted-foreground">
      <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={1.75} aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>
        {self ? t(
          "You are also on the worker roster. You keep getting payday check-ins like anyone else, and the dashboard never shows you your own replies or any concern that names you.",
          "También estás en la lista de trabajadores. Sigues recibiendo los check-ins del día de pago como cualquiera, y el panel nunca te muestra tus propias respuestas ni una inquietud que te mencione."
        ) : t(
          `${name} is also on the worker roster. They keep getting payday check-ins like anyone else, and the dashboard never shows them their own replies or any concern that names them.`,
          `${name} también está en la lista de trabajadores. Sigue recibiendo los check-ins del día de pago como cualquiera, y el panel nunca le muestra sus propias respuestas ni una inquietud que lo mencione.`
        )}
      </span>
    </p>
  )
}

// ---- inviting -----------------------------------------------------------------------

type InviteErrors = Partial<Record<"contact" | "locations", string>>

export function InviteSheet({
  open,
  onOpenChange,
  state,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  state: State
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto data-[side=right]:max-sm:w-full data-[side=right]:sm:max-w-xl">
        {open && <InviteForm state={state} onDone={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  )
}

function InviteForm({ state, onDone }: { state: State; onDone: () => void }) {
  const t = useT()
  const team = teamOf(state)
  const me = viewer(team)
  const locations = state.profile.locations.filter((l) => l.name)
  const [name, setName] = useState("")
  const [sentBy, setSentBy] = useState<"email" | "text">("email")
  const [email, setEmail] = useState("")
  const [mobile, setMobile] = useState("")
  const [role, setRole] = useState<Role>("manager")
  const [locationIds, setLocationIds] = useState<string[]>(locations.length === 1 ? [locations[0].id] : [])
  const [lang, setLang] = useState<"en" | "es">("en")
  const [tried, setTried] = useState(false)
  const [previewing, setPreviewing] = useState(false)

  const draft: Member = {
    id: "m-preview",
    name,
    email: sentBy === "email" ? email.trim() : "",
    mobile: sentBy === "text" ? mobile : "",
    role,
    locationIds: role === "manager" ? locationIds : [],
    status: "invited",
    notify: defaultNotify(role, locationIds),
    lang,
    sentBy,
    invitedOn: todayISO(),
    invitedBy: me.id,
  }
  const existing = team.members.find((m) => m.status !== "removed" && samePerson(m, draft))
  const onRoster = linkedWorker(state.workers, draft)

  const errors: InviteErrors = {}
  if (sentBy === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    errors.contact = t("Enter an email address, like ana@example.com.", "Escribe un correo, como ana@example.com.")
  else if (sentBy === "text" && !isPhone(mobile))
    errors.contact = t("Enter a 10-digit mobile number.", "Escribe un celular de 10 dígitos.")
  else if (existing)
    errors.contact =
      existing.status === "invited"
        ? t(
            `${displayName(existing)} already has an invitation. Resend it from the team list instead.`,
            `${displayName(existing)} ya tiene una invitación. Reenvíala desde la lista del equipo.`
          )
        : t(`${displayName(existing)} is already on the team.`, `${displayName(existing)} ya está en el equipo.`)
  if (role === "manager" && !locationIds.length)
    errors.locations = t("Choose at least one location.", "Elige al menos un lugar.")
  const shown = tried ? errors : {}

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (Object.keys(errors).length) return
    invite({ name, email, mobile, sentBy, role, locationIds, lang })
    toast.add({
      type: "success",
      title: t(
        `Invitation sent to ${name.trim() || (sentBy === "email" ? email.trim() : formatPhone(mobile))}`,
        `Invitación enviada a ${name.trim() || (sentBy === "email" ? email.trim() : formatPhone(mobile))}`
      ),
      description: t(
        `By ${sentBy === "email" ? "email" : "text"}. The link works for ${INVITE_DAYS} days.`,
        `Por ${sentBy === "email" ? "correo" : "texto"}. El enlace funciona ${INVITE_DAYS} días.`
      ),
    })
    onDone()
  }

  return (
    <form onSubmit={send} noValidate className="flex min-h-full flex-col">
      <SheetHeader className="gap-2 border-b p-6 pr-14">
        <SheetTitle className="type-row">{t("Invite someone", "Invitar a alguien")}</SheetTitle>
        <SheetDescription>
          {t(
            "They get a link by email or text and set their name when they accept. Workers never need an account; this is for people who run the business.",
            "Recibe un enlace por correo o texto y pone su nombre al aceptar. Los trabajadores nunca necesitan una cuenta; esto es para quienes dirigen el negocio."
          )}
        </SheetDescription>
      </SheetHeader>

      <FieldGroup className="flex-1 gap-7 p-6">
        <Field>
          <FieldLabel htmlFor="inv-name">
            {t("Name", "Nombre")}
            <span className="font-normal text-muted-foreground">{t("(optional)", "(opcional)")}</span>
          </FieldLabel>
          <Input id="inv-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          <FieldDescription>
            {t("Used to greet them. They can change it when they accept.", "Para saludarle. Puede cambiarlo al aceptar.")}
          </FieldDescription>
        </Field>

        <FieldSet className="gap-3">
          <FieldLegend variant="label" className="mb-0">
            {t("Send the invitation by", "Enviar la invitación por")}
          </FieldLegend>
          <RadioGroup
            value={sentBy}
            onValueChange={(v) => setSentBy(v as "email" | "text")}
            className="grid-cols-2"
            aria-label={t("Send the invitation by", "Enviar la invitación por")}
          >
            {(
              [
                ["email", Mail01Icon, t("Email", "Correo")],
                ["text", SmartPhone01Icon, t("Text message", "Mensaje de texto")],
              ] as const
            ).map(([v, icon, label]) => (
              <FieldLabel key={v} htmlFor={`inv-by-${v}`}>
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldTitle>
                      <HugeiconsIcon icon={icon} strokeWidth={1.75} aria-hidden className="size-4 text-muted-foreground" />
                      {label}
                    </FieldTitle>
                  </FieldContent>
                  <RadioGroupItem value={v} id={`inv-by-${v}`} />
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
          <Field data-invalid={!!shown.contact}>
            <FieldLabel htmlFor="inv-contact">
              {sentBy === "email" ? t("Email", "Correo electrónico") : t("Mobile", "Celular")}
            </FieldLabel>
            {sentBy === "email" ? (
              <Input
                id="inv-contact"
                type="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!!shown.contact || undefined}
                aria-describedby={shown.contact ? "inv-contact-error" : undefined}
                autoComplete="off"
              />
            ) : (
              <Input
                id="inv-contact"
                type="tel"
                inputMode="tel"
                placeholder="(530) 555-0142"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                aria-invalid={!!shown.contact || undefined}
                aria-describedby={shown.contact ? "inv-contact-error" : undefined}
                autoComplete="off"
              />
            )}
            {shown.contact && <FieldError id="inv-contact-error">{shown.contact}</FieldError>}
          </Field>
          <Field>
            <FieldLabel htmlFor="inv-lang">{t("Invitation language", "Idioma de la invitación")}</FieldLabel>
            <RadioGroup
              id="inv-lang"
              value={lang}
              onValueChange={(v) => setLang(v as "en" | "es")}
              className="flex flex-wrap gap-x-6 gap-y-2"
              aria-label={t("Invitation language", "Idioma de la invitación")}
            >
              <Field orientation="horizontal" className="w-auto">
                <RadioGroupItem value="en" id="inv-lang-en" />
                <FieldLabel htmlFor="inv-lang-en" className="font-normal">English</FieldLabel>
              </Field>
              <Field orientation="horizontal" className="w-auto">
                <RadioGroupItem value="es" id="inv-lang-es" />
                <FieldLabel htmlFor="inv-lang-es" className="font-normal">Español</FieldLabel>
              </Field>
            </RadioGroup>
          </Field>
        </FieldSet>

        {onRoster && <RosterNote name={onRoster.name} />}

        <RoleChoice
          idPrefix="inv"
          value={role}
          onChange={setRole}
          blocked={(r) =>
            r === "owner" && me.role !== "owner"
              ? t("Only an owner can invite another owner.", "Solo un dueño puede invitar a otro dueño.")
              : ""
          }
        />

        {role === "manager" && (
          <LocationChoice
            idPrefix="inv"
            locations={locations}
            value={locationIds}
            onChange={setLocationIds}
            error={shown.locations}
          />
        )}

        <p className="type-small text-muted-foreground">
          {t(
            `To start, they get ${role === "viewer" ? "the payday summary only" : role === "manager" ? "concern alerts for their locations by text" : "concern alerts by email and the payday summary"}. They can change this once they join.`,
            `Al principio recibe ${role === "viewer" ? "solo el resumen del día de pago" : role === "manager" ? "avisos de inquietudes de sus lugares por texto" : "avisos de inquietudes por correo y el resumen del día de pago"}. Puede cambiarlo cuando se una.`
          )}
        </p>
      </FieldGroup>

      <SheetFooter className="sticky bottom-0 flex-row justify-between gap-3 border-t bg-popover p-4 sm:px-6">
        <Button type="button" variant="outline" onClick={() => setPreviewing(true)}>
          <HugeiconsIcon icon={ViewIcon} strokeWidth={2} data-icon="inline-start" />
          {t("Preview invite", "Ver invitación")}
        </Button>
        <Button type="submit">{t("Send invitation", "Enviar invitación")}</Button>
      </SheetFooter>
      <InvitePreview
        open={previewing}
        onOpenChange={setPreviewing}
        state={state}
        member={draft}
      />
    </form>
  )
}

// ---- the invitation preview ------------------------------------------------------------

/**
 * The invitation as the person gets it: the email, or the text. A saved,
 * pending invitation can also be opened as its link would open it.
 */
export function InvitePreview({
  open,
  onOpenChange,
  state,
  member,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  state: State
  member: Member | null
}) {
  const t = useT()
  const router = useRouter()
  const [tab, setTab] = useState<"email" | "text">(member?.sentBy ?? "email")
  if (!member) return null
  const c = inviteContent(state, member)
  const saved = teamOf(state).members.some((m) => m.id === member.id && m.status === "invited")
  const to =
    member.sentBy === "text"
      ? formatPhone(member.mobile)
      : member.email || t("their email", "su correo")
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("Preview invite", "Vista previa de la invitación")}</DialogTitle>
          <DialogDescription>
            {t(
              `What ${to} gets, in ${c.lang === "es" ? "Spanish" : "English"}. It goes out by ${member.sentBy === "text" ? "text" : "email"}; the other is shown for comparison. Nothing is sent from this prototype.`,
              `Lo que recibe ${to}, en ${c.lang === "es" ? "español" : "inglés"}. Sale por ${member.sentBy === "text" ? "texto" : "correo"}; el otro se muestra para comparar. Este prototipo no envía nada.`
            )}
          </DialogDescription>
        </DialogHeader>
        <Tabs value={tab} onValueChange={(v) => setTab(v as "email" | "text")}>
          <TabsList aria-label={t("Invitation format", "Formato de la invitación")}>
            <TabsTrigger value="email">{t("Email", "Correo")}</TabsTrigger>
            <TabsTrigger value="text">{t("Text", "Texto")}</TabsTrigger>
          </TabsList>
        </Tabs>
        {tab === "email" ? (
          <article lang={c.lang} className="fs-paper overflow-hidden rounded-xl border bg-white">
            <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 border-b px-5 py-4 type-small">
              <dt className="text-muted-foreground">{t("From", "De")}</dt>
              <dd className="truncate">{c.email.from}</dd>
              <dt className="text-muted-foreground">{t("To", "Para")}</dt>
              <dd className="truncate">{c.email.to || t("(their email)", "(su correo)")}</dd>
              <dt className="text-muted-foreground">{t("Subject", "Asunto")}</dt>
              <dd className="type-label">{c.email.subject}</dd>
            </dl>
            <div className="grid gap-4 px-5 py-6 sm:px-8">
              <p className="text-[1.15rem] font-semibold tracking-[-0.04em]">FairShift</p>
              <p className="type-body">{c.email.greeting}</p>
              {c.email.body.map((p) => (
                <p key={p} className="type-body text-foreground/85">
                  {p}
                </p>
              ))}
              <div>
                <Button
                  type="button"
                  disabled={!saved}
                  onClick={() => {
                    openInvitation(member.id)
                    onOpenChange(false)
                    router.push("/app/join")
                  }}
                >
                  {c.email.button}
                </Button>
                <p className="mt-2 type-small text-muted-foreground">{c.email.expires}</p>
              </div>
              <p className="rounded-lg bg-[var(--paper-2)] px-4 py-3 type-small">{c.email.care}</p>
              <p className="border-t pt-4 type-small text-muted-foreground">{c.email.footer}</p>
            </div>
          </article>
        ) : (
          <div className="rounded-xl bg-[var(--paper-soft)] p-5 sm:p-6">
            <p className="mb-3 text-center type-small text-muted-foreground">
              {t("Text message", "Mensaje de texto")} · {member.sentBy === "text" ? to : t("if sent by text", "si se envía por texto")}
            </p>
            <BubbleGroup>
              <Bubble align="start" variant="muted" className="max-w-[88%]">
                <BubbleContent lang={c.lang}>{c.text}</BubbleContent>
              </Bubble>
            </BubbleGroup>
          </div>
        )}
        {saved ? (
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>{t("Close", "Cerrar")}</DialogClose>
            <Button
              type="button"
              onClick={() => {
                openInvitation(member.id)
                onOpenChange(false)
                router.push("/app/join")
              }}
            >
              <PrototypeMark />
              {t("Open the invitation link", "Abrir el enlace de la invitación")}
            </Button>
          </DialogFooter>
        ) : (
          <p className="type-small text-muted-foreground">
            {t(
              "Once it is sent, you can open the link from the team list to try accepting it.",
              "Cuando se envíe, puedes abrir el enlace desde la lista del equipo para probar a aceptarla."
            )}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ---- changing someone's access ----------------------------------------------------------

export function AccessSheet({
  member,
  onClose,
  onRemove,
  state,
  startTab = "role",
}: {
  member: Member | null
  onClose: () => void
  onRemove: (m: Member) => void
  state: State
  /** the bell in the people table opens straight on Alerts */
  startTab?: "role" | "alerts"
}) {
  return (
    <Sheet open={!!member} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto data-[side=right]:max-sm:w-full data-[side=right]:sm:max-w-xl">
        {member && <AccessForm key={member.id + startTab} member={member} state={state} onDone={onClose} onRemove={onRemove} startTab={startTab} />}
      </SheetContent>
    </Sheet>
  )
}

function AccessForm({
  member,
  state,
  onDone,
  onRemove,
  startTab,
}: {
  member: Member
  state: State
  onDone: () => void
  onRemove: (m: Member) => void
  startTab: "role" | "alerts"
}) {
  const t = useT()
  const team = teamOf(state)
  const me = viewer(team)
  const access = accessFor(state)
  const manage = access.canManageTeam
  const self = me.id === member.id
  const locations = state.profile.locations.filter((l) => l.name)
  const [role, setRole] = useState<Role>(member.role)
  const [locationIds, setLocationIds] = useState<string[]>(
    member.locationIds.filter((id) => locations.some((l) => l.id === id))
  )
  const [notify, setNotifyDraft] = useState<Notify>(member.notify)
  const [tried, setTried] = useState(false)
  // two tabs rather than one long sheet: who they are on the team, and what they hear
  const [tab, setTab] = useState<"role" | "alerts">(startTab)
  const worker = linkedWorker(state.workers, member)
  const blockRemove = removeBlock(team, me, member)
  const locError =
    role === "manager" && !locationIds.length ? t("Choose at least one location.", "Elige al menos un lugar.") : ""

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (locError) {
      setTab("role")
      return
    }
    if (manage) changeAccess(member.id, { role, locationIds, notify })
    else setNotify(member.id, notify)
    toast.add({
      type: "success",
      title: self
        ? t("Your settings are saved", "Tu configuración está guardada")
        : t(`${displayName(member)}: access updated`, `${displayName(member)}: acceso actualizado`),
      description:
        role !== member.role
          ? t(`Now ${roleName(role).toLowerCase()}. It applies right away.`, `Ahora es ${roleName(role).toLowerCase()}. Aplica de inmediato.`)
          : undefined,
    })
    onDone()
  }

  return (
    <form onSubmit={save} noValidate className="flex min-h-full flex-col">
      <SheetHeader className="gap-2 border-b p-6 pr-14">
        <div className="flex items-center gap-3">
          <Initials name={displayName(member)} />
          <div className="min-w-0">
            <SheetTitle className="type-row truncate">{displayName(member)}</SheetTitle>
            <SheetDescription className="truncate">
              {[member.title, member.email, member.mobile && formatPhone(member.mobile)].filter(Boolean).join(" · ")}
            </SheetDescription>
          </div>
        </div>
      </SheetHeader>
      <div className="sticky top-0 z-10 border-b bg-[var(--band)] px-6 pt-2">
        <Tabs value={tab} onValueChange={(v) => setTab(v as "role" | "alerts")}>
          <TabsList variant="line" aria-label={t("Access settings", "Configuración de acceso")}>
            <TabsTrigger value="role" className={tabClass}>
              <TabIcon icon={UserIcon} />
              {manage && role === "manager" ? t("Role and locations", "Rol y lugares") : t("Role", "Rol")}
            </TabsTrigger>
            <TabsTrigger value="alerts" className={tabClass}>
              <TabIcon icon={Notification01Icon} />
              {t("Alerts", "Avisos")}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      <FieldGroup className="flex-1 gap-7 p-6">
        {tab === "role" && (
          <>
            {member.status === "invited" && (
              <p className="type-small text-muted-foreground">
                {t(
                  "This invitation hasn’t been accepted yet. Changes apply when they join.",
                  "Esta invitación aún no se acepta. Los cambios aplican cuando se una."
                )}
              </p>
            )}
            {manage ? (
              <RoleChoice
                idPrefix="acc"
                value={role}
                onChange={setRole}
                blocked={(r) => roleChangeBlock(team, me, member, r)}
              />
            ) : (
              <div>
                <p className="type-label">{t("Role", "Rol")}</p>
                <p className="mt-1 type-body">{roleName(member.role)}</p>
                <p className="mt-0.5 type-small text-muted-foreground">{roleLine(member.role)}</p>
              </div>
            )}
            {role === "manager" && manage && (
              <LocationChoice
                idPrefix="acc"
                locations={locations}
                value={locationIds}
                onChange={setLocationIds}
                error={tried ? locError : undefined}
              />
            )}
            {worker && <RosterNote name={worker.name} />}
          </>
        )}
        {tab === "alerts" && (
          <AlertFields
            idPrefix="acc"
            role={role}
            notify={notify}
            onChange={setNotifyDraft}
            locations={locations}
            managerLocations={locationIds}
            hasMobile={isPhone(member.mobile) || phoneDigits(member.mobile).length === 10}
            hasEmail={!!member.email}
          />
        )}
      </FieldGroup>
      <SheetFooter className="sticky bottom-0 flex-row items-center gap-3 border-t bg-popover p-4 sm:px-6">
        {/* the rare, destructive action stays quiet, on the left; why it's blocked is its tooltip */}
        {manage && member.status === "active" && !self && (
          <Tooltip>
            <TooltipTrigger render={<span className="mr-auto inline-flex" tabIndex={blockRemove ? 0 : -1} />}>
              <Button
                type="button"
                variant="ghost"
                className="-ml-3 text-destructive hover:text-destructive"
                disabled={!!blockRemove}
                onClick={() => onRemove(member)}
              >
                {t("Remove from team", "Quitar del equipo")}
              </Button>
            </TooltipTrigger>
            {blockRemove && <TooltipContent className="max-w-72">{blockRemove}</TooltipContent>}
          </Tooltip>
        )}
        <div className="ml-auto flex gap-3">
          <Button type="button" variant="outline" onClick={onDone}>
            {t("Cancel", "Cancelar")}
          </Button>
          <Button type="submit">{t("Save", "Guardar")}</Button>
        </div>
      </SheetFooter>
    </form>
  )
}

// ---- removing, cancelling, transferring ----------------------------------------------------

/**
 * Remove someone (or cancel an invitation). What they wrote stays on the
 * record under their name, marked as no longer on the team.
 */
export function RemoveDialog({
  member,
  notes,
  state,
  onClose,
}: {
  member: Member | null
  /** how many notes on the record they wrote */
  notes: number
  state: State
  onClose: () => void
}) {
  const t = useT()
  const invited = member?.status === "invited"
  const name = member ? displayName(member) : ""
  const worker = member ? linkedWorker(state.workers, member) : undefined
  return (
    <AlertDialog open={!!member} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {invited
              ? t(`Cancel the invitation to ${name}?`, `¿Cancelar la invitación a ${name}?`)
              : t(`Remove ${name} from ${state.profile.name}?`, `¿Quitar a ${name} de ${state.profile.name}?`)}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {invited
              ? t(
                  "The link stops working right away. You can invite them again later.",
                  "El enlace deja de funcionar de inmediato. Puedes volver a invitarle después."
                )
              : [
                  t(
                    "They lose access right away and stop getting alerts.",
                    "Pierde el acceso de inmediato y deja de recibir avisos."
                  ),
                  notes
                    ? t(
                        `The ${notes === 1 ? "note" : `${notes} notes`} they wrote stay${notes === 1 ? "s" : ""} on the record under their name, marked “no longer on the team”.`,
                        `${notes === 1 ? "La nota que escribió se queda" : `Las ${notes} notas que escribió se quedan`} en el registro con su nombre, marcadas “ya no está en el equipo”.`
                      )
                    : t(
                        "Anything they wrote stays on the record under their name.",
                        "Lo que haya escrito se queda en el registro con su nombre."
                      ),
                  worker
                    ? t(
                        `${worker.name} stays on the worker roster and keeps getting payday check-ins.`,
                        `${worker.name} sigue en la lista de trabajadores y sigue recibiendo los check-ins.`
                      )
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{invited ? t("Keep invitation", "Dejar la invitación") : t("Keep on team", "Dejar en el equipo")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              if (!member) return
              if (invited) cancelInvite(member.id)
              else removeMember(member.id)
              toast.add({
                title: invited
                  ? t(`Invitation to ${name} cancelled`, `Invitación a ${name} cancelada`)
                  : t(`${name} removed from the team`, `${name} se quitó del equipo`),
              })
              onClose()
            }}
          >
            {invited ? t("Cancel invitation", "Cancelar invitación") : t("Remove from team", "Quitar del equipo")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Hand ownership to someone already on the team. */
export function TransferDialog({
  open,
  onOpenChange,
  state,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  state: State
}) {
  const t = useT()
  const team = teamOf(state)
  const me = viewer(team)
  const others = activeMembers(team).filter((m) => m.id !== me.id)
  const [to, setTo] = useState<string>("")
  const [stay, setStay] = useState(false)
  const target = others.find((m) => m.id === to)
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o)
        if (!o) {
          setTo("")
          setStay(false)
        }
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("Transfer ownership", "Transferir la propiedad")}</DialogTitle>
          <DialogDescription>
            {t(
              `The new owner becomes the main contact for ${state.profile.name} and can manage billing and owners. Choose someone already on the team.`,
              `El nuevo dueño pasa a ser el contacto principal de ${state.profile.name} y puede manejar la facturación y los dueños. Elige a alguien que ya esté en el equipo.`
            )}
          </DialogDescription>
        </DialogHeader>
        {others.length ? (
          <RadioGroup value={to} onValueChange={(v) => setTo(String(v))} aria-label={t("New owner", "Nuevo dueño")}>
            {others.map((m) => (
              <FieldLabel key={m.id} htmlFor={`tr-${m.id}`}>
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldTitle>{displayName(m)}</FieldTitle>
                    <FieldDescription>{roleName(m.role)}</FieldDescription>
                  </FieldContent>
                  <RadioGroupItem value={m.id} id={`tr-${m.id}`} />
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
        ) : (
          <p className="type-body text-muted-foreground">
            {t(
              "There is no one else on the team yet. Invite them first; once they join you can hand over ownership.",
              "Aún no hay nadie más en el equipo. Invítale primero; cuando se una puedes pasarle la propiedad."
            )}
          </p>
        )}
        {others.length > 0 && (
          <Field orientation="horizontal">
            <Checkbox id="tr-stay" checked={stay} onCheckedChange={(v) => setStay(v === true)} />
            <FieldContent>
              <FieldLabel htmlFor="tr-stay" className="font-normal">
                {t("Stay an owner too", "Seguir siendo dueño también")}
              </FieldLabel>
              <FieldDescription>
                {t("Otherwise you become an admin.", "Si no, pasas a ser administrador.")}
              </FieldDescription>
            </FieldContent>
          </Field>
        )}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>{t("Cancel", "Cancelar")}</DialogClose>
          <Button
            type="button"
            disabled={!target}
            onClick={() => {
              if (!target) return
              transferOwnership(target.id, stay)
              toast.add({
                type: "success",
                title: t(`${displayName(target)} is now the owner`, `${displayName(target)} ahora es el dueño`),
                description: stay
                  ? t("You stay an owner too.", "Tú sigues siendo dueño también.")
                  : t("You are now an admin.", "Ahora eres administrador."),
              })
              onOpenChange(false)
            }}
          >
            {t("Transfer ownership", "Transferir la propiedad")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---- routing, for many people --------------------------------------------------------------

/**
 * The standing rule, for the whole team: who gets concerns at each location,
 * where a concern that names a manager goes, and who gets the payday summary.
 * `only` narrows it to a location manager's own locations.
 */
export function TeamRouting({
  state,
  only,
  link,
  bare,
  className,
}: {
  state: State
  only?: string[] | null
  /** show "Change who hears what" */
  link?: boolean
  /** under a heading of its own: no icon or "Routing" label */
  bare?: boolean
  className?: string
}) {
  const t = useT()
  const { perLocation, managerRule, summary } = routingSummary(state)
  const names = (ms: Member[]) => joinNames(ms.map(displayName))
  const rows = perLocation.filter((r) => !only || only.includes(r.location))
  const owners = activeOwners(teamOf(state))
  return (
    <div className={cn("flex items-start gap-3", className)}>
      {!bare && <HugeiconsIcon icon={Route01Icon} strokeWidth={1.75} aria-hidden className="mt-0.5 size-5 shrink-0" />}
      <div className="min-w-0">
        {!bare && <p className="type-label">{t("Routing", "A quién llega")}</p>}
        <ul className="mt-1 grid gap-1 type-small text-muted-foreground">
          {rows.map((r) => (
            <li key={r.location}>
              {t(
                `Concerns at ${r.location} go to ${names(r.people)}.`,
                `Las inquietudes de ${r.location} llegan a ${names(r.people)}.`
              )}
            </li>
          ))}
          <li>
            {only
              ? t(
                  "A concern that names a manager goes to the owners and admins instead. No location manager sees it, whoever it names.",
                  "Una inquietud que menciona a un encargado llega a los dueños y administradores. Ningún encargado de lugar la ve, mencione a quien mencione."
                )
              : t(
                  `If a reply names a manager, it goes only to ${names(managerRule.length ? managerRule : owners)}, never to a location manager, and never to the person it names.`,
                  `Si una respuesta menciona a un encargado, llega solo a ${names(managerRule.length ? managerRule : owners)}, nunca a un encargado de lugar y nunca a la persona mencionada.`
                )}
          </li>
          {!only && summary.length > 0 && (
            <li>
              {t(
                `The payday summary goes to ${names(summary)}.`,
                `El resumen del día de pago llega a ${names(summary)}.`
              )}
            </li>
          )}
        </ul>
        {link && (
          <Link
            href="/app/team"
            className="mt-2 inline-block type-small text-foreground underline-offset-4 hover:underline"
          >
            {t("Change who hears what", "Cambiar quién recibe qué")}
          </Link>
        )}
      </div>
    </div>
  )
}

// ---- the nudge and the banner ------------------------------------------------------------

/**
 * Shown on the dashboard while the owner is the only one on the team: why it
 * helps to add people, with a way to invite and a way to put it away.
 */
export function InviteNudge({ state }: { state: State }) {
  const t = useT()
  const router = useRouter()
  const team = teamOf(state)
  const access = accessFor(state)
  const others = team.members.filter((m) => m.status !== "removed" && m.id !== team.primaryId)
  if (!access.canManageTeam || others.length || team.nudgeDismissed) return null
  return (
    <section
      aria-labelledby="invite-nudge"
      className="mb-10 flex flex-col gap-4 rounded-xl bg-white px-5 py-4 shadow-[var(--shadow-soft)] sm:flex-row sm:items-center"
    >
      <span
        aria-hidden
        className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--paper-2)] text-muted-foreground"
      >
        <HugeiconsIcon icon={UserAdd01Icon} strokeWidth={1.75} className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="invite-nudge" className="type-label">
          {t("Invite your team", "Invita a tu equipo")}
        </h2>
        <p className="mt-0.5 type-small text-muted-foreground">
          {t(
            "An office manager or a lead at each location can help fix concerns, so nothing waits on you. A concern that names a manager still comes only to you.",
            "Quien lleva la oficina o un encargado en cada lugar puede ayudar a resolver inquietudes, para que nada espere por ti. Una inquietud que menciona a un encargado sigue llegando solo a ti."
          )}
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button variant="ghost" onClick={dismissNudge}>
          {t("Not now", "Ahora no")}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            askToInvite()
            router.push("/app/team")
          }}
        >
          {t("Invite someone", "Invitar a alguien")}
        </Button>
      </div>
    </section>
  )
}

/**
 * Prototype only: while the dashboard shows someone other than the main owner,
 * a strip under the header says whose view it is and switches back.
 */
export function ViewingAsBanner({ state }: { state: State }) {
  const t = useT()
  const team = teamOf(state)
  const me = viewer(team)
  if (me.id === team.primaryId) return null
  const places = memberLocations(me, state.profile.locations)
  const primary = team.members.find((m) => m.id === team.primaryId)
  return (
    <div className="border-b bg-primary/[0.07]">
      <div className="fs-wrap flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
        <p className="flex items-center gap-2 type-small">
          <HugeiconsIcon icon={ViewIcon} strokeWidth={1.75} aria-hidden className="size-4 shrink-0 text-primary" />
          <span>
            {t("Prototype: viewing as", "Prototipo: viendo como")}{" "}
            <span className="font-medium">{displayName(me)}</span>, {roleName(me.role).toLowerCase()}
            {places?.length ? ` · ${joinNames(places.map((l) => l.name))}` : ""}
          </span>
        </p>
        {primary && (
          <Button variant="ghost" size="sm" onClick={() => setViewingAs(undefined)}>
            {t(`Back to ${displayName(primary)}`, `Volver a ${displayName(primary)}`)}
          </Button>
        )}
      </div>
    </div>
  )
}

