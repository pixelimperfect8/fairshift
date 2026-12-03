"use client"

import { useRef, useState } from "react"
import { Link, useRouter } from "../../_lib/nav"
import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon, Cancel01Icon, InformationCircleIcon } from "@hugeicons/core-free-icons"
import { enUS, es } from "react-day-picker/locale"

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
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import { PayDatesFromPayroll } from "../../_components/payroll-connect"
import { SetupFrame, StepActions } from "../../_components/shell"
import {
  formatDate,
  formatPhone,
  hasErrors,
  industries,
  nextCustomPayday,
  sampleProfile,
  schedules,
  sortDates,
  toISO,
  todayISO,
  validateProfile,
} from "../../_lib/data"
import { useLang, useT } from "../../_lib/i18n"
import { businessList, copiedFromName, removeBusiness, useOrg } from "../../_lib/org"
import {
  newId,
  setState,
  usePrototype,
  type Location,
  type Profile,
  type Schedule,
} from "../../_lib/store"
import {
  activeMembers,
  displayName,
  dropLocation,
  invitations,
  joinNames,
  managersAt,
  sampleTeam,
  teamOf,
} from "../../_lib/team"

export default function BusinessProfilePage() {
  const router = useRouter()
  const current = usePrototype()
  const { profile, profileSaved } = current
  // a second (or later) business still in setup: it can be removed from here,
  // and says where its settings were copied from
  const org = useOrg()
  const settingUp = businessList(org, current).length > 1 && !current.live
  const copiedFrom = copiedFromName(org)
  const [tried, setTried] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const t = useT()
  // a location a manager is scoped to asks before it goes
  const [dropping, setDropping] = useState<Location | null>(null)
  const removeLocation = (id: string) =>
    setState((s) => ({
      ...s,
      team: dropLocation(s, id),
      profile: { ...s.profile, locations: s.profile.locations.filter((x) => x.id !== id) },
    }))
  const team = teamOf(current)
  const others = [...activeMembers(team), ...invitations(team)].filter((m) => m.id !== team.primaryId)
  const droppingManagers = dropping ? managersAt(current, dropping.id) : []

  const errors = tried ? validateProfile(profile) : {}

  const set = (patch: Partial<Profile>) =>
    setState((s) => ({ ...s, profile: { ...s.profile, ...patch } }))

  const renameLocation = (id: string, name: string) =>
    setState((s) => {
      const before = s.profile.locations.find((l) => l.id === id)?.name ?? ""
      return {
        ...s,
        profile: {
          ...s.profile,
          locations: s.profile.locations.map((l) =>
            l.id === id ? { ...l, name } : l
          ),
        },
        // people already on the roster follow the rename
        workers: before
          ? s.workers.map((w) =>
              w.location === before ? { ...w, location: name } : w
            )
          : s.workers,
      }
    })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (hasErrors(validateProfile(profile))) {
      requestAnimationFrame(() => {
        formRef.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid-target]')
          ?.focus()
      })
      return
    }
    setState((s) => ({
      ...s,
      profileSaved: true,
      profile: {
        ...s.profile,
        name: s.profile.name.trim(),
        contactName: s.profile.contactName.trim(),
        contactEmail: s.profile.contactEmail.trim(),
        contactMobile: formatPhone(s.profile.contactMobile),
        locations: s.profile.locations.map((l) => ({ ...l, name: l.name.trim() })),
        ...(s.profile.schedule === "custom" && {
          nextPayday: nextCustomPayday(s.profile.customDates),
        }),
      },
    }))
    router.push("/app/setup/workers")
  }

  const describe = (id: string, error?: string) => ({
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
  })

  return (
    <SetupFrame
      current="business"
      bright={
        settingUp && profile.name
          ? t(`Set up ${profile.name}.`, `Configura ${profile.name}.`)
          : t("Tell us about your business.", "Cuéntanos sobre tu negocio.")
      }
      dim={t(
        "It takes a few minutes, and you can change any of it later.",
        "Toma unos minutos, y puedes cambiar todo después."
      )}
    >
      <form ref={formRef} onSubmit={submit} noValidate className="max-w-[40rem]">
        {!profileSaved && copiedFrom && (
          <p className="mb-10 flex items-start gap-3 rounded-xl bg-white px-5 py-4 type-small text-muted-foreground shadow-[var(--shadow-soft)]">
            <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={1.75} aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t(
              `Copied the payday schedule and who hears about concerns from ${copiedFrom}. Add this business’s own locations below.`,
              `Copiamos el calendario de pago y quién recibe las inquietudes de ${copiedFrom}. Agrega abajo los lugares de este negocio.`
            )}
          </p>
        )}
        {!profileSaved && !copiedFrom && (
          <div className="mb-10 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white shadow-[var(--shadow-soft)] px-5 py-4">
            <p className="type-small text-muted-foreground">
              {t(
                "Walking through the prototype? Use a sample farm.",
                "¿Estás recorriendo el prototipo? Usa una granja de muestra."
              )}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setTried(false)
                // the sample farm comes with its team: an office admin, an HR
                // viewer, a crew lead for each location, and invitations out
                setState((s) => ({ ...s, profile: sampleProfile(), team: sampleTeam() }))
              }}
            >
              {t("Fill in sample details", "Llenar con datos de muestra")}
            </Button>
          </div>
        )}

        <FieldGroup>
          <Field data-invalid={!!errors.name}>
            <FieldLabel htmlFor="biz-name">{t("Business name", "Nombre del negocio")}</FieldLabel>
            <Input
              {...describe("biz-name", errors.name)}
              value={profile.name}
              onChange={(e) => set({ name: e.target.value })}
              autoComplete="organization"
            />
            <FieldDescription>
              {t(
                "Workers see this name at the start of each payday text.",
                "Los trabajadores ven este nombre al inicio de cada mensaje del día de pago."
              )}
            </FieldDescription>
            {errors.name && <FieldError id="biz-name-error">{errors.name}</FieldError>}
          </Field>

          <Field data-invalid={!!errors.industry}>
            <FieldLabel htmlFor="biz-industry">{t("Industry", "Industria")}</FieldLabel>
            <Select
              items={industries.map((i) => ({ value: i.value, label: i.label }))}
              value={profile.industry || null}
              onValueChange={(v) => set({ industry: (v as string) ?? "" })}
            >
              <SelectTrigger
                {...describe("biz-industry", errors.industry)}
                className="w-full"
              >
                <SelectValue placeholder={t("Choose an industry", "Elige una industria")} />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {industries.map((i) => (
                    <SelectItem key={i.value} value={i.value}>
                      {i.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <FieldDescription>
              {t(
                "The check-in questions come ready for your kind of work.",
                "Las preguntas del check-in vienen listas para tu tipo de trabajo."
              )}
            </FieldDescription>
            {errors.industry && (
              <FieldError id="biz-industry-error">{errors.industry}</FieldError>
            )}
          </Field>

          <FieldSet className="gap-3">
            <FieldLegend variant="label" className="mb-0">
              {t("Locations", "Ubicaciones")}
            </FieldLegend>
            <FieldDescription>
              {t(
                "Each ranch, shed or site where a crew works. Concerns are grouped by location.",
                "Cada rancho, galera o sitio donde trabaja una cuadrilla. Las inquietudes se agrupan por ubicación."
              )}
            </FieldDescription>
            {profile.locations.map((l, i) => {
              const error = errors.location?.[l.id]
              return (
                <Field key={l.id} data-invalid={!!error} className="gap-2">
                  <div className="flex gap-2">
                    <Input
                      {...describe(`biz-location-${l.id}`, error)}
                      aria-label={t(`Location ${i + 1}`, `Ubicación ${i + 1}`)}
                      placeholder={
                        i === 0
                          ? t("Home ranch", "Rancho principal")
                          : t("Another location", "Otra ubicación")
                      }
                      value={l.name}
                      onChange={(e) => renameLocation(l.id, e.target.value)}
                    />
                    {profile.locations.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t(
                          `Remove ${l.name || `location ${i + 1}`}`,
                          `Quitar ${l.name || `ubicación ${i + 1}`}`
                        )}
                        onClick={() =>
                          managersAt(current, l.id).length
                            ? setDropping(l)
                            : removeLocation(l.id)
                        }
                      >
                        <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
                      </Button>
                    )}
                  </div>
                  {error && (
                    <FieldError id={`biz-location-${l.id}-error`}>{error}</FieldError>
                  )}
                </Field>
              )
            })}
            <Button
              type="button"
              variant="outline"
              className="self-start"
              onClick={() =>
                set({
                  locations: [...profile.locations, { id: newId(), name: "" }],
                })
              }
            >
              <HugeiconsIcon icon={Add01Icon} strokeWidth={2} data-icon="inline-start" />
              {t("Add another location", "Agregar otra ubicación")}
            </Button>
          </FieldSet>

          <FieldSet className="gap-3">
            <FieldLegend variant="label" className="mb-0">
              {t("Payday schedule", "Calendario de pago")}
            </FieldLegend>
            <PayDatesFromPayroll />
            <RadioGroup
              value={profile.schedule || null}
              onValueChange={(v) => {
                const schedule = v as Schedule
                const next = nextCustomPayday(profile.customDates)
                // custom paydays drive the next payday, once there is one
                set(schedule === "custom" && next ? { schedule, nextPayday: next } : { schedule })
              }}
              aria-label={t("Payday schedule", "Calendario de pago")}
              aria-invalid={errors.schedule ? true : undefined}
              aria-describedby={errors.schedule ? "biz-schedule-error" : undefined}
              className="sm:grid-cols-2"
            >
              {schedules.map((s) => (
                <FieldLabel
                  key={s.value}
                  htmlFor={`biz-schedule-${s.value}`}
                  className={s.value === "custom" ? "sm:col-span-2" : undefined}
                >
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldTitle>{s.label}</FieldTitle>
                      <FieldDescription>{s.hint}</FieldDescription>
                    </FieldContent>
                    <RadioGroupItem
                      value={s.value}
                      id={`biz-schedule-${s.value}`}
                      aria-invalid={errors.schedule ? true : undefined}
                    />
                  </Field>
                </FieldLabel>
              ))}
            </RadioGroup>
            {errors.schedule && (
              <FieldError id="biz-schedule-error">{errors.schedule}</FieldError>
            )}
            {profile.schedule === "custom" && (
              <CustomPaydays
                dates={profile.customDates ?? []}
                error={errors.customDates}
                onChange={(dates) => {
                  const sorted = sortDates(dates)
                  set({ customDates: sorted, nextPayday: nextCustomPayday(sorted) })
                }}
              />
            )}
          </FieldSet>

          {profile.schedule !== "custom" && (
          <Field data-invalid={!!errors.nextPayday}>
            <FieldLabel htmlFor="biz-payday">{t("Next payday", "Próximo día de pago")}</FieldLabel>
            <Input
              {...describe("biz-payday", errors.nextPayday)}
              type="date"
              min={todayISO()}
              value={profile.nextPayday}
              onChange={(e) => set({ nextPayday: e.target.value })}
              className="sm:max-w-56"
            />
            <FieldDescription>
              {t(
                "The first check-in goes out on this day. After that it follows your schedule.",
                "El primer check-in sale este día. Después sigue tu calendario."
              )}
            </FieldDescription>
            {errors.nextPayday && (
              <FieldError id="biz-payday-error">{errors.nextPayday}</FieldError>
            )}
          </Field>
          )}

          <FieldSet className="gap-5">
            <div>
              <FieldLegend variant="label" className="mb-1">
                {t("Who hears about concerns", "Quién se entera de las inquietudes")}
              </FieldLegend>
              <FieldDescription>
                {t(
                  "You, as the business owner. When a worker raises a concern, you get it by text and email with a suggested next step. A concern about a manager comes to you, not to that manager. Once you’re live you can add your team, like an office admin or a lead at each location.",
                  "Tú, como dueño del negocio. Cuando un trabajador plantea una inquietud, la recibes por mensaje de texto y correo con un siguiente paso sugerido. Una inquietud sobre un encargado te llega a ti, no a ese encargado. Cuando estés en marcha puedes agregar a tu equipo, como quien lleva la oficina o un encargado en cada lugar."
                )}
              </FieldDescription>
              {profileSaved && others.length > 0 && (
                <p className="mt-3 flex items-start gap-3 rounded-xl bg-white px-5 py-4 type-small text-muted-foreground shadow-[var(--shadow-soft)]">
                  <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={1.75} aria-hidden className="mt-0.5 size-4 shrink-0" />
                  <span>
                    {t(
                      `This is the main owner. ${joinNames(others.map(displayName))} ${others.length === 1 ? "is" : "are"} on the team too. `,
                      `Este es el dueño principal. ${joinNames(others.map(displayName))} también ${others.length === 1 ? "está" : "están"} en el equipo. `
                    )}
                    <Link href="/app/team" className="text-foreground underline-offset-4 hover:underline">
                      {t("Change who hears what in Team and access", "Cambia quién recibe qué en Equipo y acceso")}
                    </Link>
                  </span>
                </p>
              )}
            </div>
            <Field data-invalid={!!errors.contactName}>
              <FieldLabel htmlFor="biz-contact-name">{t("Name", "Nombre")}</FieldLabel>
              <Input
                {...describe("biz-contact-name", errors.contactName)}
                value={profile.contactName}
                onChange={(e) => set({ contactName: e.target.value })}
                autoComplete="name"
              />
              {errors.contactName && (
                <FieldError id="biz-contact-name-error">{errors.contactName}</FieldError>
              )}
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field data-invalid={!!errors.contactMobile}>
                <FieldLabel htmlFor="biz-contact-mobile">{t("Mobile", "Celular")}</FieldLabel>
                <Input
                  {...describe("biz-contact-mobile", errors.contactMobile)}
                  type="tel"
                  inputMode="tel"
                  placeholder="(530) 555-0142"
                  value={profile.contactMobile}
                  onChange={(e) => set({ contactMobile: e.target.value })}
                  autoComplete="tel"
                />
                {errors.contactMobile && (
                  <FieldError id="biz-contact-mobile-error">
                    {errors.contactMobile}
                  </FieldError>
                )}
              </Field>
              <Field data-invalid={!!errors.contactEmail}>
                <FieldLabel htmlFor="biz-contact-email">{t("Email", "Correo electrónico")}</FieldLabel>
                <Input
                  {...describe("biz-contact-email", errors.contactEmail)}
                  type="email"
                  inputMode="email"
                  value={profile.contactEmail}
                  onChange={(e) => set({ contactEmail: e.target.value })}
                  autoComplete="email"
                />
                {errors.contactEmail && (
                  <FieldError id="biz-contact-email-error">
                    {errors.contactEmail}
                  </FieldError>
                )}
              </Field>
            </div>
          </FieldSet>
        </FieldGroup>

        <StepActions
          back={
            settingUp
              ? {
                  label: t("Remove this business", "Quitar este negocio"),
                  onClick: () => {
                    removeBusiness(org.active)
                    router.push("/app")
                  },
                }
              : { href: "/app", label: t("Back to dashboard", "Volver al panel") }
          }
        >
          <Button type="submit">{t("Save and continue", "Guardar y continuar")}</Button>
        </StepActions>
      </form>

      <AlertDialog open={!!dropping} onOpenChange={(o) => !o && setDropping(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(
                `Remove ${dropping?.name || "this location"}?`,
                `¿Quitar ${dropping?.name || "esta ubicación"}?`
              )}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                `${joinNames(droppingManagers.map(displayName))} ${droppingManagers.length === 1 ? "manages" : "manage"} it. They stay on the team but lose this location; anyone left with no locations sees nothing until you give them one in Team and access. Its past concerns stay on the record.`,
                `${joinNames(droppingManagers.map(displayName))} ${droppingManagers.length === 1 ? "la maneja" : "la manejan"}. Siguen en el equipo pero pierden esta ubicación; quien se quede sin lugares no ve nada hasta que le des uno en Equipo y acceso. Sus inquietudes pasadas se quedan en el registro.`
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Keep it", "Dejarla")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (dropping) removeLocation(dropping.id)
                setDropping(null)
              }}
            >
              {t("Remove location", "Quitar ubicación")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SetupFrame>
  )
}

const parseDay = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d)
}

/** The calendar and list of picked paydays, for a custom schedule. */
function CustomPaydays({
  dates,
  error,
  onChange,
}: {
  dates: string[]
  error?: string
  onChange: (dates: string[]) => void
}) {
  const t = useT()
  const lang = useLang()
  const today = todayISO()
  const first = dates.find((d) => d >= today)

  return (
    <div className="flex flex-col gap-2">
      <div
        role="group"
        tabIndex={-1}
        aria-label={t("Custom paydays", "Días de pago personalizados")}
        data-invalid-target={error ? true : undefined}
        aria-describedby={error ? "biz-custom-error" : "biz-custom-description"}
        className="flex flex-col gap-4 rounded-xl border p-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 data-invalid-target:border-destructive sm:flex-row sm:gap-6"
      >
        <Calendar
          mode="multiple"
          selected={dates.map(parseDay)}
          onSelect={(picked) => onChange((picked ?? []).map(toISO))}
          defaultMonth={first ? parseDay(first) : undefined}
          disabled={{ before: parseDay(today) }}
          locale={lang === "es" ? es : enUS}
          className="self-center rounded-lg p-0 sm:self-start"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:pt-1">
          <p className="type-small font-medium">
            {dates.length === 0
              ? t("No paydays yet", "Aún no hay días de pago")
              : t(
                  `${dates.length} ${dates.length === 1 ? "payday" : "paydays"}`,
                  `${dates.length} ${dates.length === 1 ? "día de pago" : "días de pago"}`
                )}
          </p>
          <p id="biz-custom-description" className="type-small text-muted-foreground">
            {t(
              "Tap each day you pay your crew. A check-in goes out on every one.",
              "Toca cada día en que le pagas a tu cuadrilla. Sale un check-in en cada uno."
            )}
          </p>
          {dates.length > 0 && (
            <ul className="mt-1 flex flex-col">
              {dates.map((d) => {
                const passed = d < today
                return (
                  <li
                    key={d}
                    className="flex items-center justify-between gap-2 border-b py-1 last:border-b-0"
                  >
                    <span
                      className={
                        passed ? "type-small text-muted-foreground" : "type-small"
                      }
                    >
                      {formatDate(d)}
                      {passed && t(" · passed", " · ya pasó")}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t(`Remove ${formatDate(d)}`, `Quitar ${formatDate(d)}`)}
                      onClick={() => onChange(dates.filter((x) => x !== d))}
                    >
                      <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
      {error && <FieldError id="biz-custom-error">{error}</FieldError>}
    </div>
  )
}
