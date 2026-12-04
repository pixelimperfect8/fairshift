"use client"

// Connecting payroll through Finch, the other way in besides a spreadsheet
// (_lib/payroll.ts). Four pieces:
//  - FinchConnect: a mock of Finch's own connector, a neutral third-party
//    window: pick the payroll provider, sign in there, allow read-only access.
//  - PayrollImport: after connecting, choose the pay groups, match work
//    locations, check who comes in (hourly W-2 people with a mobile number) and
//    who doesn't, then import. Used by setup step 2 and the Roster tab.
//  - PayrollStatus: the sync status above the roster, with Sync now, See
//    changes and Disconnect for owners and admins, read only for everyone else.
//  - PayDatesFromPayroll: setup step 1's "Get pay dates from payroll".
import { useMemo, useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Calendar03Icon,
  CheckmarkCircle02Icon,
  Link04Icon,
  LockIcon,
  InformationCircleIcon,
  MinusSignCircleIcon,
  MoreHorizontalIcon,
  RefreshIcon,
  Search01Icon,
  Tick02Icon,
  UserAdd01Icon,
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
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Spinner } from "@/components/ui/spinner"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { toast } from "@/components/ui/toast"

import { accessFor } from "../_lib/access"
import { formatDate, labelOf, plural, schedules, todayISO } from "../_lib/data"
import { useT } from "../_lib/i18n"
import {
  PROVIDERS,
  autoMatch,
  changeLine,
  connectForPayDates,
  directory,
  disconnectPayroll,
  frequencyName,
  importFromPayroll,
  importPreview,
  inGroups,
  payGroups,
  payrollWords,
  refreshPayDates,
  scheduleFrom,
  skipLabel,
  skipReason,
  syncPayroll,
  type PayGroup,
  type Provider,
} from "../_lib/payroll"
import { setState, usePrototype, type State } from "../_lib/store"
import { displayName } from "../_lib/team"
import { PrototypeMark, PrototypeTip } from "./prototype-hint"
import { RosterRows, type RosterRow } from "./roster"

/** Only owners and admins connect, sync and disconnect payroll. */
export function payrollAccess(state: State) {
  const a = accessFor(state)
  return { canManage: a.role === "owner" || a.role === "admin", by: displayName(a.me) }
}

export const providerOf = (state: State): Provider | null =>
  state.payroll ? { id: state.payroll.provider, name: state.payroll.providerName } : null

/** "today 6:02 AM" or "Dec 1, 6:02 AM" */
function when(t: ReturnType<typeof useT>, on: string, at: string) {
  return on === todayISO() ? t(`today ${at}`, `hoy ${at}`) : `${formatDate(on, "short")}, ${at}`
}

function IconTile({ icon }: { icon: typeof Link04Icon }) {
  return (
    <span
      aria-hidden
      className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--paper-2)] text-muted-foreground"
    >
      <HugeiconsIcon icon={icon} strokeWidth={1.75} className="size-4" />
    </span>
  )
}

/** A provider's initials on a plain tile: no real logos in the prototype. */
function Monogram({ name, large }: { name: string; large?: boolean }) {
  const [first, second] = name.split(/\s+/)
  // an all-caps first word (ADP) stands on its own; otherwise two initials
  const letters = /^[A-Z]{2,}$/.test(first) ? first : `${first[0]}${second?.[0] ?? ""}`
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-lg bg-foreground/[0.07] font-medium text-foreground",
        large ? "size-12 text-base" : "size-9 text-xs"
      )}
    >
      {letters}
    </span>
  )
}

// ---- the connector (a mock of Finch Connect) -------------------------------------------------

type ConnectStep = "provider" | "signin" | "permissions" | "done"

/**
 * Finch's own window, not FairShift's: neutral, labelled "Connect via Finch".
 * Pick the provider, sign in on the provider's side (mocked: no password here),
 * allow read-only access, done.
 */
export function FinchConnect({
  open,
  onClose,
  onConnected,
  onUploadInstead,
}: {
  open: boolean
  onClose: () => void
  onConnected: (p: Provider) => void
  /** "Don't see yours?": back to the spreadsheet */
  onUploadInstead?: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto p-0 sm:max-w-md">
        {open && (
          <ConnectBody onClose={onClose} onConnected={onConnected} onUploadInstead={onUploadInstead} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ConnectBody({
  onClose,
  onConnected,
  onUploadInstead,
}: {
  onClose: () => void
  onConnected: (p: Provider) => void
  onUploadInstead?: () => void
}) {
  const t = useT()
  const { profile } = usePrototype()
  const [step, setStep] = useState<ConnectStep>("provider")
  const [provider, setProvider] = useState<Provider | null>(null)
  const [query, setQuery] = useState("")
  const [busy, setBusy] = useState(false)
  const q = query.trim().toLowerCase()
  const shown = PROVIDERS.filter((p) => !q || p.name.toLowerCase().includes(q))
  const business = profile.name.trim() || t("your business", "tu negocio")
  const back = step === "signin" ? "provider" : step === "permissions" ? "signin" : null

  const signIn = () => {
    setBusy(true)
    window.setTimeout(() => {
      setBusy(false)
      setStep("permissions")
    }, 900)
  }

  return (
    <div className="flex flex-col">
      {/* the connector's own bar: whose window this is */}
      <div className="flex h-14 items-center gap-2 border-b px-4 pr-14">
        {back ? (
          <Button variant="ghost" size="icon-sm" aria-label={t("Back", "Atrás")} onClick={() => setStep(back)}>
            <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} />
          </Button>
        ) : (
          <span className="size-8" aria-hidden />
        )}
        <span className="flex flex-1 items-center justify-center gap-1.5 type-small font-medium">
          <HugeiconsIcon icon={LockIcon} strokeWidth={2} className="size-3.5 text-muted-foreground" aria-hidden />
          {t("Connect via Finch", "Conectar con Finch")}
        </span>
      </div>

      <div className="p-6">
        {step === "provider" && (
          <>
            <DialogHeader>
              <DialogTitle className="type-row">
                {t("Select your payroll provider", "Elige tu proveedor de nómina")}
              </DialogTitle>
              <DialogDescription>
                {t(
                  "Finch connects apps to payroll systems. You sign in on your provider's side.",
                  "Finch conecta aplicaciones con sistemas de nómina. Inicias sesión en el sitio de tu proveedor."
                )}
              </DialogDescription>
            </DialogHeader>
            <InputGroup className="mt-5">
              <InputGroupInput
                type="search"
                aria-label={t("Search providers", "Buscar proveedores")}
                placeholder={t("Search providers", "Buscar proveedores")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <InputGroupAddon>
                <HugeiconsIcon icon={Search01Icon} strokeWidth={2} />
              </InputGroupAddon>
            </InputGroup>
            <ul className="mt-4 border-t">
              {shown.map((p) => (
                <li key={p.id} className="border-b">
                  <button
                    type="button"
                    onClick={() => {
                      setProvider(p)
                      setStep("signin")
                    }}
                    className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.05] focus-visible:outline-none"
                  >
                    <Monogram name={p.name} />
                    <span className="flex-1 type-label">{p.name}</span>
                    <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={1.75} className="size-4 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              ))}
              {!shown.length && (
                <li className="border-b py-4 type-small text-muted-foreground">
                  {t(`No provider matches "${query.trim()}".`, `Ningún proveedor coincide con "${query.trim()}".`)}
                </li>
              )}
            </ul>
            <p className="mt-4 type-small text-muted-foreground">
              {t("Don't see yours?", "¿No ves el tuyo?")}{" "}
              <button
                type="button"
                className="text-foreground underline underline-offset-4"
                onClick={() => {
                  onClose()
                  onUploadInstead?.()
                }}
              >
                {t("Upload a file instead", "Mejor sube un archivo")}
              </button>
            </p>
          </>
        )}

        {step === "signin" && provider && (
          <div className="flex flex-col items-center text-center">
            <Monogram name={provider.name} large />
            <DialogTitle className="mt-4 type-row">
              {t(`Sign in to ${provider.name}`, `Inicia sesión en ${provider.name}`)}
            </DialogTitle>
            <DialogDescription className="mt-2 max-w-[22rem]">
              {t(
                `You sign in on ${provider.name}'s own page, as an admin of ${business}. Finch and FairShift never see your password.`,
                `Inicias sesión en la página de ${provider.name}, como administrador de ${business}. Ni Finch ni FairShift ven tu contraseña.`
              )}
            </DialogDescription>
            <PrototypeTip
              text={t(
                "Prototype only: the real step opens the provider's own sign-in page.",
                "Solo en el prototipo: el paso real abre la página de inicio de sesión del proveedor."
              )}
            >
              <Button variant="secondary" className="mt-6 w-full" disabled={busy} onClick={signIn}>
                {busy ? <Spinner data-icon="inline-start" /> : <PrototypeMark />}
                {busy
                  ? t("Signing in…", "Iniciando sesión…")
                  : t(`Continue as ${business} admin`, `Continuar como admin de ${business}`)}
              </Button>
            </PrototypeTip>
          </div>
        )}

        {step === "permissions" && provider && (
          <>
            <DialogHeader>
              <DialogTitle className="type-row">
                {t(`Allow FairShift to read ${provider.name}`, `Permitir que FairShift lea ${provider.name}`)}
              </DialogTitle>
              <DialogDescription>
                {t("Read only. You can disconnect at any time.", "Solo lectura. Puedes desconectar cuando quieras.")}
              </DialogDescription>
            </DialogHeader>
            <p className="mt-5 type-label">{t("FairShift can read", "FairShift puede leer")}</p>
            <ul className="mt-2 border-t">
              {[
                [t("Directory", "Directorio"), t("Names, work locations, managers, employment type", "Nombres, lugares de trabajo, encargados, tipo de empleo")],
                [t("Individual", "Datos personales"), t("Mobile number, and preferred language if available", "Celular, y el idioma preferido si lo hay")],
                [t("Pay groups", "Grupos de pago"), t("Pay groups and their pay dates", "Grupos de pago y sus días de pago")],
              ].map(([title, detail]) => (
                <li key={title} className="flex gap-3 border-b py-3">
                  <HugeiconsIcon icon={Tick02Icon} strokeWidth={2} className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span>
                    <span className="block type-small font-medium">{title}</span>
                    <span className="block type-small text-muted-foreground">{detail}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-5 type-label">{t("FairShift never", "FairShift nunca")}</p>
            <ul className="mt-2 border-t">
              {[
                t("Writes anything back to payroll", "Escribe nada en la nómina"),
                t("Sees pay amounts", "Ve montos de pago"),
                t("Sees Social Security numbers", "Ve números de Seguro Social"),
                t("Sees bank details", "Ve datos bancarios"),
              ].map((line) => (
                <li key={line} className="flex gap-3 border-b py-3">
                  <HugeiconsIcon icon={MinusSignCircleIcon} strokeWidth={2} className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="type-small">{line}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={onClose}>
                {t("Cancel", "Cancelar")}
              </Button>
              <Button variant="secondary" onClick={() => setStep("done")}>
                {t("Allow read-only access", "Permitir acceso de solo lectura")}
              </Button>
            </div>
          </>
        )}

        {step === "done" && provider && (
          <div className="flex flex-col items-center text-center">
            <HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={1.75} className="size-10 text-success" aria-hidden />
            <DialogTitle className="mt-4 type-row">{t("Connected", "Conectado")}</DialogTitle>
            <DialogDescription className="mt-2 max-w-[22rem]">
              {t(
                `${provider.name} is connected to FairShift, read only.`,
                `${provider.name} está conectado a FairShift, solo lectura.`
              )}
            </DialogDescription>
            <Button variant="secondary" className="mt-6 w-full" onClick={() => onConnected(provider)}>
              {t("Continue", "Continuar")}
            </Button>
          </div>
        )}
      </div>

      <p className="border-t px-6 py-3 text-center text-xs text-muted-foreground">
        {t("Secured by Finch", "Protegido por Finch")}
      </p>
    </div>
  )
}

// ---- the choice on the upload screen --------------------------------------------------------

/**
 * "Connect payroll", recommended, above the spreadsheet and add-one-person
 * choices. Once payroll is connected for pay dates (setup step 1), it offers
 * to bring the crew in instead.
 */
export function PayrollChoice({ onConnect, onImport }: { onConnect: () => void; onImport: () => void }) {
  const t = useT()
  const state = usePrototype()
  const p = state.payroll
  const { canManage } = payrollAccess(state)
  if (!canManage) return null
  return (
    <div className="mb-3 rounded-xl bg-white p-6 shadow-[var(--shadow-soft)] sm:p-8">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="type-row">
          {p ? t(`Import from ${p.providerName}`, `Importar desde ${p.providerName}`) : t("Connect payroll", "Conecta tu nómina")}
        </h2>
        <span className="rounded-[4px] bg-[var(--paper-2)] px-1.5 py-0.5 text-xs text-muted-foreground">
          {t("Recommended", "Recomendado")}
        </span>
      </div>
      <p className="type-body mt-2 max-w-[34rem] text-muted-foreground">
        {p
          ? t(
              `${p.providerName} is connected for pay dates. Bring in your hourly crew from it, and FairShift keeps the roster in step every day.`,
              `${p.providerName} ya está conectado para los días de pago. Trae de ahí a tu cuadrilla por hora, y FairShift mantiene la lista al día todos los días.`
            )
          : t(
              "Gusto, ADP, Paychex and more, through Finch. Your hourly crew and pay dates come in, and the roster stays in step every day. Read only: nothing is written back.",
              "Gusto, ADP, Paychex y más, por medio de Finch. Llegan tu cuadrilla por hora y los días de pago, y la lista se mantiene al día todos los días. Solo lectura: no se escribe nada de vuelta."
            )}
      </p>
      <div className="mt-6">
        <Button onClick={p ? onImport : onConnect}>
          <HugeiconsIcon icon={Link04Icon} strokeWidth={2} data-icon="inline-start" />
          {p ? t("Choose who to import", "Elegir a quién importar") : t("Connect payroll", "Conectar nómina")}
        </Button>
      </div>
    </div>
  )
}

// ---- after connecting: pay groups, locations, who comes in -------------------------------------

type ImportStep = "groups" | "places" | "preview"
const NEW = "__new__"

/** How many hourly W-2 people with a number a pay group has. */
const hourlyIn = (g: PayGroup, version: number) =>
  inGroups(directory(version), [g.id]).filter((e) => !skipReason(e)).length

export type StepActionsRender = (a: {
  back: { label: string; onClick: () => void }
  next?: React.ReactNode
}) => React.ReactNode

export function PayrollImport({
  provider,
  onDone,
  onCancel,
  actions,
  onStep,
}: {
  provider: Provider
  onDone: () => void
  onCancel: () => void
  /** each step starts at the top: the page decides where that is (default: the window's top) */
  onStep?: () => void
  /** the page's own Back / next bar (setup's pinned bar, or the Roster tab's ruled row) */
  actions: StepActionsRender
}) {
  const t = useT()
  const state = usePrototype()
  const { profile } = state
  const version = state.payroll?.version ?? 0
  const groups = payGroups()
  const [step, setStepRaw] = useState<ImportStep>("groups")
  const setStep = (s: ImportStep) => {
    setStepRaw(s)
    if (onStep) onStep()
    else window.scrollTo({ top: 0 })
  }
  const [chosen, setChosen] = useState<string[]>(
    () => state.payroll?.groups ?? groups.filter((g) => hourlyIn(g, version) > 0).map((g) => g.id)
  )
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [tab, setTab] = useState("new")
  const [tried, setTried] = useState(false)

  // the work locations of the people who'd come in, each matched by name to start
  const payrollPlaces = useMemo(
    () =>
      [...new Set(inGroups(directory(version), chosen).filter((e) => !skipReason({ ...e, mobile: "x" })).map((e) => e.location))],
    [chosen, version]
  )
  const [places, setPlaces] = useState<Record<string, string>>({})
  const placeOf = (p: string) => places[p] ?? state.payroll?.places[p] ?? autoMatch(p, profile.locations)
  const resolved = Object.fromEntries(payrollPlaces.map((p) => [p, placeOf(p) === NEW ? p : placeOf(p)]))
  const newLocations = payrollPlaces.filter((p) => placeOf(p) === NEW)
  const unmatched = payrollPlaces.filter((p) => !placeOf(p))

  const { rows, skipped } = importPreview(state, chosen, resolved, typed)
  const linked = rows.filter((r) => r.match)
  const renumbered = linked.filter((r) => r.match && r.match.mobile.replace(/\D/g, "") !== r.mobile.replace(/\D/g, ""))
  const asRow = (r: (typeof rows)[number]): RosterRow => ({
    id: r.employee.id,
    name: r.employee.name,
    mobile: r.mobile,
    language: r.language,
    location: r.location,
    manager: r.manager,
    issue: null,
  })
  const newRows = rows.filter((r) => !r.match).map(asRow)
  const linkedRows = linked.map(asRow)
  const noLanguage = rows.filter((r) => !r.employee.language && !r.match).length
  const chosenGroups = groups.filter((g) => chosen.includes(g.id))
  const schedule = chosenGroups.length ? scheduleFrom(chosenGroups) : null
  const { by } = payrollAccess(state)

  const doImport = () => {
    const result = importFromPayroll(setState, state, {
      provider,
      groups: chosen,
      places: resolved,
      newLocations,
      typed,
      by,
    })
    toast.add({
      type: "success",
      title: t(
        `${plural(result.added + result.linked, "person", "people")} on the roster from ${provider.name}`,
        `${plural(result.added + result.linked, "persona", "personas")} en la lista desde ${provider.name}`
      ),
      description: t(
        "The roster now syncs with payroll every day.",
        "La lista ahora se sincroniza con la nómina todos los días."
      ),
    })
    onDone()
  }

  return (
    <>
      {step === "groups" && (
        <div className="max-w-[44rem]">
          <h2 className="type-row">{t("Choose the pay groups to cover", "Elige los grupos de pago que se incluyen")}</h2>
          <p className="type-body mt-2 text-muted-foreground">
            {t(
              `${provider.name} has ${plural(groups.length, "pay group", "pay groups")}. Check-ins follow their pay dates.`,
              `${provider.name} tiene ${plural(groups.length, "grupo de pago", "grupos de pago")}. Los check-ins siguen sus días de pago.`
            )}
          </p>
          <GroupList groups={groups} version={version} chosen={chosen} onChange={setChosen} />
          {tried && !chosen.length && (
            <p role="alert" className="type-small mt-3 text-destructive">
              {t("Choose at least one pay group.", "Elige al menos un grupo de pago.")}
            </p>
          )}
          {schedule && <ScheduleNote groups={chosenGroups} />}
          {actions({
            back: { label: t("Not now", "Ahora no"), onClick: onCancel },
            next: (
              <Button
                onClick={() => {
                  setTried(true)
                  if (chosen.length) {
                    setTried(false)
                    setStep("places")
                  }
                }}
              >
                {t("Next: locations", "Siguiente: ubicaciones")}
              </Button>
            ),
          })}
        </div>
      )}

      {step === "places" && (
        <div className="max-w-[44rem]">
          <h2 className="type-row">{t("Match work locations", "Empareja los lugares de trabajo")}</h2>
          <p className="type-body mt-2 text-muted-foreground">
            {t(
              `Each work location in ${provider.name} goes to one of your FairShift locations. We matched the ones with the same name.`,
              `Cada lugar de trabajo de ${provider.name} va a uno de tus lugares en FairShift. Emparejamos los que tienen el mismo nombre.`
            )}
          </p>
          <div className="mt-8 border-t">
            {payrollPlaces.map((p) => {
              const value = placeOf(p)
              const count = inGroups(directory(version), chosen).filter((e) => e.location === p && !skipReason({ ...e, mobile: "x" })).length
              const error = tried && !value
              const items = [
                ...profile.locations.filter((l) => l.name.trim()).map((l) => ({ value: l.name, label: l.name })),
                { value: NEW, label: t(`Add "${p}" as a new location`, `Agregar "${p}" como lugar nuevo`) },
              ]
              return (
                <div
                  key={p}
                  className="grid items-center gap-x-6 gap-y-2 border-b py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
                >
                  <div>
                    <label htmlFor={`place-${p}`} className="type-label block">
                      {p}
                    </label>
                    <span className="type-small block text-muted-foreground">
                      {t(`${plural(count, "person", "people")} in ${provider.name}`, `${plural(count, "persona", "personas")} en ${provider.name}`)}
                    </span>
                  </div>
                  <div>
                    <Select
                      items={items}
                      value={value || null}
                      onValueChange={(v) => setPlaces({ ...places, [p]: (v as string) ?? "" })}
                    >
                      <SelectTrigger id={`place-${p}`} className="w-full" aria-invalid={error ? true : undefined}>
                        <SelectValue placeholder={t("Choose a location", "Elige un lugar")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {items.map((i) => (
                            <SelectItem key={i.value} value={i.value}>
                              {i.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <p className={cn("type-small mt-1.5", error ? "text-destructive" : value ? "text-muted-foreground" : "text-warning")}>
                      {value === NEW
                        ? t("A new location is added to your business profile.", "Se agrega un lugar nuevo a tu perfil del negocio.")
                        : value
                            ? ""
                            : t("No location with this name. Choose one, or add it.", "No hay un lugar con este nombre. Elige uno o agrégalo.")}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
          {actions({
            back: { label: t("Pay groups", "Grupos de pago"), onClick: () => setStep("groups") },
            next: (
              <Button
                onClick={() => {
                  setTried(true)
                  if (!unmatched.length) {
                    setTried(false)
                    setStep("preview")
                  }
                }}
              >
                {t("Next: check who comes in", "Siguiente: revisar quién entra")}
              </Button>
            ),
          })}
        </div>
      )}

      {step === "preview" && (
        <div>
          <h2 className="type-row">{t("Check who comes in", "Revisa quién entra")}</h2>
          {(renumbered.length > 0 || noLanguage > 0 || state.live) && (
            <p className="type-body mt-2 max-w-[40rem] text-muted-foreground">
              {[
                renumbered.length > 0 &&
                  t(
                    `Payroll has a different number for ${renumbered.map((r) => r.employee.name).join(", ")}; payroll's is used.`,
                    `La nómina tiene otro número para ${renumbered.map((r) => r.employee.name).join(", ")}; se usa el de la nómina.`
                  ),
                noLanguage > 0 &&
                  t(
                    `Payroll has no language for ${plural(noLanguage, "person", "people")}, so they're set to English.`,
                    `La nómina no tiene idioma para ${plural(noLanguage, "persona", "personas")}, así que quedan en inglés.`
                  ),
                state.live &&
                  t(
                    "New people get an invite by text, and check-ins only after they say yes.",
                    "Las personas nuevas reciben una invitación por mensaje, y check-ins solo después de decir que sí."
                  ),
              ]
                .filter(Boolean)
                .join(" ")}
            </p>
          )}

          <PanelTabs
            className="mt-6"
            value={tab}
            onChange={setTab}
            label={t("Who comes in", "Quién entra")}
            tabs={[
              { value: "new", icon: UserAdd01Icon, label: t("New", "Nuevos"), n: newRows.length },
              { value: "linked", icon: Link04Icon, label: t("Already on the roster", "Ya en la lista"), n: linkedRows.length },
              { value: "skipped", icon: MinusSignCircleIcon, label: t("Not imported", "No se importan"), n: skipped.length },
            ]}
          />

          <div className="mt-6">
            {tab === "new" &&
              (newRows.length ? (
                <RosterRows rows={newRows} />
              ) : (
                <p className="border-y py-10 type-body text-muted-foreground">
                  {t("Everyone is already on your roster.", "Todos ya están en tu lista.")}
                </p>
              ))}
            {tab === "linked" &&
              (linkedRows.length ? (
                <>
                  <p className="type-small mb-4 max-w-[40rem] text-muted-foreground">
                    {t(
                      "They're linked, so payroll keeps their details up to date.",
                      "Quedan vinculados, para que la nómina mantenga sus datos al día."
                    )}
                  </p>
                  <RosterRows rows={linkedRows} />
                </>
              ) : (
                <p className="border-y py-10 type-body text-muted-foreground">
                  {t("No one here is on your roster yet.", "Nadie de aquí está aún en tu lista.")}
                </p>
              ))}
            {tab === "skipped" && (
              <div className="max-w-[44rem]">
                <p className="type-small text-muted-foreground">
                  {t(
                    "FairShift is for hourly W-2 employees. Add a mobile number to bring someone in.",
                    "FairShift es para empleados W-2 por hora. Agrega un celular para incluir a alguien."
                  )}
                </p>
                <ul className="mt-4 border-t">
                  {skipped.map(({ employee: e, reason }) => (
                    <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 border-b py-3">
                      <div className="min-w-0">
                        <p className="type-label">{e.name}</p>
                        <p className="type-small text-muted-foreground">
                          {[skipLabel(reason), e.location].join(" · ")}
                        </p>
                      </div>
                      {reason === "no-mobile" && (
                        <div className="w-full sm:w-56">
                          <Input
                            type="tel"
                            inputMode="tel"
                            aria-label={t(`Mobile number for ${e.name}`, `Celular de ${e.name}`)}
                            placeholder={t("Add a mobile number", "Agrega un celular")}
                            value={typed[e.id] ?? ""}
                            onChange={(ev) => setTyped({ ...typed, [e.id]: ev.target.value })}
                          />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {actions({
            back: { label: t("Locations", "Ubicaciones"), onClick: () => setStep("places") },
            next: (
              <Button onClick={doImport} disabled={!rows.length}>
                {t(`Import ${plural(rows.length, "person", "people")}`, `Importar ${plural(rows.length, "persona", "personas")}`)}
              </Button>
            ),
          })}
        </div>
      )}
    </>
  )
}

/** The pay groups as checkbox rows: name, frequency, next pay date, how many hourly people. */
function GroupList({
  groups,
  version,
  chosen,
  onChange,
}: {
  groups: PayGroup[]
  version: number
  chosen: string[]
  onChange: (ids: string[]) => void
}) {
  const t = useT()
  return (
    <ul className="mt-6 border-t">
      {groups.map((g) => {
        const n = hourlyIn(g, version)
        return (
          <li key={g.id} className="border-b">
            <label htmlFor={`pg-${g.id}`} className="flex cursor-pointer items-start gap-3 py-4">
              <Checkbox
                id={`pg-${g.id}`}
                className="mt-0.5"
                checked={chosen.includes(g.id)}
                onCheckedChange={(v) => onChange(v ? [...chosen, g.id] : chosen.filter((x) => x !== g.id))}
              />
              <span className="min-w-0 flex-1">
                <span className="type-label block">{g.name}</span>
                <span className="type-small block text-muted-foreground">
                  {t(
                    `Paid ${frequencyName(g.frequency)} · next pay date ${formatDate(g.next)}`,
                    `Pago ${frequencyName(g.frequency)} · próximo pago ${formatDate(g.next)}`
                  )}
                </span>
                <span className={cn("type-small block", n ? "text-muted-foreground" : "text-warning")}>
                  {n
                    ? t(plural(n, "hourly employee", "hourly employees"), plural(n, "empleado por hora", "empleados por hora"))
                    : t("No hourly employees: nobody here gets check-ins", "Sin empleados por hora: nadie aquí recibe check-ins")}
                </span>
              </span>
            </label>
          </li>
        )
      })}
    </ul>
  )
}

/** What the chosen groups do to the payday schedule, and a custom schedule they replace. */
function ScheduleNote({ groups }: { groups: PayGroup[] }) {
  const t = useT()
  const { profile } = usePrototype()
  const s = scheduleFrom(groups)
  const mixed = new Set(groups.map((g) => g.frequency)).size > 1
  return (
    <div className="mt-6 flex items-start gap-3 rounded-xl bg-white px-5 py-4 shadow-[var(--shadow-soft)]">
      <IconTile icon={Calendar03Icon} />
      <div className="min-w-0">
        <p className="type-label">
          {t(
            `Payday schedule: ${labelOf(schedules, s.schedule).toLowerCase()}, next on ${formatDate(s.nextPayday)}`,
            `Calendario de pago: ${labelOf(schedules, s.schedule).toLowerCase()}, el próximo ${formatDate(s.nextPayday)}`
          )}
        </p>
        <p className="type-small mt-0.5 text-muted-foreground">
          {mixed
            ? t(
                "These groups are paid on different schedules. Each person gets the check-in on their own group's pay dates.",
                "Estos grupos cobran con calendarios distintos. Cada persona recibe el check-in en los días de pago de su grupo."
              )
            : t("Pay dates update from payroll with every sync.", "Los días de pago se actualizan desde la nómina en cada sincronización.")}
          {profile.schedule === "custom" &&
            " " +
              t(
                "Your custom paydays are replaced by payroll's pay dates.",
                "Tus días de pago personalizados se reemplazan por los de la nómina."
              )}
        </p>
      </div>
    </div>
  )
}

// ---- the sync status on the roster -------------------------------------------------------------

/**
 * Above the roster: "Connect payroll" for an owner or admin when it isn't, and
 * once it is, who it's connected to, when it last synced, and Sync now, See
 * changes and Disconnect (read only for everyone else).
 */
export function PayrollStatus({
  onConnect,
  onImport,
}: {
  onConnect: () => void
  /** connected for pay dates only: bring the crew in */
  onImport: () => void
}) {
  const t = useT()
  const state = usePrototype()
  const p = state.payroll
  const { canManage, by } = payrollAccess(state)
  const [syncing, setSyncing] = useState(false)
  const [changesOpen, setChangesOpen] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)

  if (!p) {
    if (!canManage) return null
    return (
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white px-5 py-4 shadow-[var(--shadow-soft)]">
        <div className="flex min-w-0 items-start gap-3">
          <IconTile icon={Link04Icon} />
          <div className="min-w-0">
            <p className="type-label">{t("Keep the roster in step with payroll", "Mantén la lista al día con la nómina")}</p>
            <p className="type-small mt-0.5 text-muted-foreground">
              {t(
                "Connect Gusto, ADP, Paychex and more through Finch. New hires and leavers update every day.",
                "Conecta Gusto, ADP, Paychex y más por medio de Finch. Las altas y bajas se actualizan cada día."
              )}
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={onConnect}>
          <HugeiconsIcon icon={Link04Icon} strokeWidth={2} data-icon="inline-start" />
          {t("Connect payroll", "Conectar nómina")}
        </Button>
      </div>
    )
  }

  const syncNow = () => {
    setSyncing(true)
    window.setTimeout(() => {
      const c = syncPayroll(setState, state)
      setSyncing(false)
      const any = c.added.length + c.left.length + c.numbers.length > 0
      toast.add({
        type: "success",
        title: t(`Synced with ${p.providerName}`, `Sincronizado con ${p.providerName}`),
        description: any ? changeLine(c) : t("No changes since the last sync.", "Sin cambios desde la última sincronización."),
      })
      if (any) setChangesOpen(true)
    }, 900)
  }

  const groupNames = payGroups()
    .filter((g) => p.groups.includes(g.id))
    .map((g) => g.name)
  // what it covers, and a custom schedule it replaced: secondary, so in a tooltip
  const detail = [
    groupNames.length > 0 && t(`Covers ${groupNames.join(" and ")}.`, `Incluye ${groupNames.join(" y ")}.`),
    p.replacedCustom &&
      t("Payroll's pay dates replaced your custom paydays.", "Los días de pago de la nómina reemplazaron tus días personalizados."),
  ]
    .filter(Boolean)
    .join(" ")

  return (
    <div className="mb-8 rounded-xl bg-white px-5 py-4 shadow-[var(--shadow-soft)]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <IconTile icon={Link04Icon} />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 type-label">
              {t(`Connected to ${p.providerName} via Finch`, `Conectado a ${p.providerName} por Finch`)}
              {detail && (
                <Tooltip>
                  <TooltipTrigger
                    render={<button type="button" className="text-muted-foreground hover:text-foreground" />}
                    aria-label={t("What it covers", "Qué incluye")}
                  >
                    <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={1.75} className="size-4" />
                  </TooltipTrigger>
                  <TooltipContent className="max-w-64">{detail}</TooltipContent>
                </Tooltip>
              )}
            </p>
            <p className="type-small mt-0.5 text-muted-foreground">
              {p.imported
                ? t(
                    `Last synced ${when(t, p.lastSync.on, p.lastSync.at)} · Syncs daily`,
                    `Última sincronización ${when(t, p.lastSync.on, p.lastSync.at)} · Diaria`
                  )
                : t("Pay dates only. The crew isn't imported yet.", "Solo días de pago. La cuadrilla aún no se importa.")}
            </p>
          </div>
        </div>
        {/* one action in view; the rest in the menu */}
        <div className="flex items-center gap-2">
          {canManage && !p.imported && (
            <Button onClick={onImport}>{t("Choose who to import", "Elegir a quién importar")}</Button>
          )}
          {canManage && p.imported && (
            <Button variant="outline" onClick={syncNow} disabled={syncing}>
              {syncing ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <HugeiconsIcon icon={RefreshIcon} strokeWidth={2} data-icon="inline-start" />
              )}
              {syncing ? t("Syncing…", "Sincronizando…") : t("Sync now", "Sincronizar ahora")}
            </Button>
          )}
          {(p.imported || canManage) && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon" />}
                aria-label={t("More payroll actions", "Más acciones de nómina")}
              >
                <HugeiconsIcon icon={MoreHorizontalIcon} strokeWidth={2} aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto min-w-48">
                {p.imported && (
                  <DropdownMenuItem onClick={() => setChangesOpen(true)}>
                    {t("See changes", "Ver cambios")}
                  </DropdownMenuItem>
                )}
                {canManage && (
                  <DropdownMenuItem variant="destructive" onClick={() => setDisconnecting(true)}>
                    {t("Disconnect", "Desconectar")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      <ChangesSheet open={changesOpen} onClose={() => setChangesOpen(false)} />

      <AlertDialog open={disconnecting} onOpenChange={(o) => !o && setDisconnecting(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(`Disconnect ${p.providerName}?`, `¿Desconectar ${p.providerName}?`)}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                `FairShift stops reading payroll. The roster stays as it is and becomes manual: add and remove people yourself. The payday schedule stays as it is now. Nothing changes in ${p.providerName}.`,
                `FairShift deja de leer la nómina. La lista se queda como está y pasa a ser manual: agregas y quitas personas tú. El calendario de pago se queda como está. Nada cambia en ${p.providerName}.`
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Stay connected", "Seguir conectado")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                disconnectPayroll(setState, by)
                setDisconnecting(false)
                toast.add({
                  title: t(`${p.providerName} disconnected`, `${p.providerName} desconectado`),
                  description: t("The roster is kept by hand from now on.", "Desde ahora la lista se actualiza a mano."),
                })
              }}
            >
              {t("Disconnect", "Desconectar")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/** The last sync's changes, and every payroll event, as two tabs. */
function ChangesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT()
  const state = usePrototype()
  const last = state.payroll?.lastChanges
  const history = [...(state.payrollLog ?? [])].reverse()
  const [tab, setTab] = useState("last")
  const section = (title: string, names: string[], note: string) =>
    names.length > 0 && (
      <div className="border-b py-4">
        <p className="type-label">{title}</p>
        <ul className="mt-1">
          {names.map((n) => (
            <li key={n} className="type-body">
              {n}
            </li>
          ))}
        </ul>
        <p className="type-small mt-1 text-muted-foreground">{note}</p>
      </div>
    )
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto data-[side=right]:sm:max-w-md">
        <SheetHeader className="p-6 pb-0">
          <SheetTitle className="type-row">{t("Payroll changes", "Cambios de la nómina")}</SheetTitle>
          <SheetDescription className="sr-only">
            {t("The last sync's changes and the payroll history", "Los cambios de la última sincronización y el historial de la nómina")}
          </SheetDescription>
        </SheetHeader>
        <PanelTabs
          className="mt-4 bg-[var(--band)] px-6 pt-2"
          value={tab}
          onChange={setTab}
          label={t("Payroll changes", "Cambios de la nómina")}
          tabs={[
            { value: "last", icon: RefreshIcon, label: t("Last sync", "Última sincronización") },
            { value: "history", icon: Calendar03Icon, label: t("History", "Historial"), n: history.length },
          ]}
        />
        <div className="px-6 pb-6">
          {tab === "last" &&
            (last ? (
              <>
                <p className="type-small pt-4 text-muted-foreground">{when(t, last.on, last.at)}</p>
                {section(
                  t("New hires", "Nuevos ingresos"),
                  last.added,
                  state.live
                    ? t("Added to the roster. Each got an invite, and gets check-ins only after saying yes.", "Agregados a la lista. Cada uno recibió una invitación, y recibe check-ins solo después de decir que sí.")
                    : t("Added to the roster. Invites go out when check-ins are turned on.", "Agregados a la lista. Las invitaciones salen al activar los check-ins.")
                )}
                {section(
                  t("Left payroll", "Salieron de la nómina"),
                  last.left,
                  t("Moved to Removed on the roster. No more texts; their past check-ins stay in the record.", "Pasaron a Quitados en la lista. No reciben más mensajes; sus check-ins anteriores se quedan en el registro.")
                )}
                {section(
                  t("New mobile numbers", "Celulares nuevos"),
                  last.numbers,
                  t("A new number needs its own yes, so a fresh invite went to it.", "Un número nuevo necesita su propio sí, así que se le envió una invitación nueva.")
                )}
              </>
            ) : (
              <p className="py-10 type-body text-muted-foreground">
                {t("No changes from payroll yet.", "Aún no hay cambios de la nómina.")}
              </p>
            ))}
          {tab === "history" && (
            <ul className="mt-4 border-t">
              {history.map((e) => (
                <li key={e.id} className="border-b py-3">
                  <p className="type-small font-medium">{payrollWords(e).title}</p>
                  <p className="type-small text-muted-foreground">
                    {when(t, e.on, e.at)} · {e.by}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

/**
 * Tabs inside a step or a panel, drawn like the dashboard's: an icon on a small
 * warm tile that turns blue when selected, the label, a count chip, a blue line.
 */
function PanelTabs({
  value,
  onChange,
  tabs,
  label,
  className,
}: {
  value: string
  onChange: (v: string) => void
  tabs: { value: string; icon: typeof Link04Icon; label: string; n?: number }[]
  label: string
  className?: string
}) {
  return (
    <Tabs
      value={value}
      onValueChange={(v) => onChange(v as string)}
      className={cn("min-w-0 border-b max-sm:overflow-x-auto max-sm:[scrollbar-width:none]", className)}
    >
      <TabsList variant="line" aria-label={label}>
        {tabs.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value} className="group/tab after:bg-primary max-sm:px-1.5">
            <span
              aria-hidden
              className="grid size-6 shrink-0 place-items-center rounded-md bg-[var(--paper-2)] text-muted-foreground transition-colors group-data-[active]/tab:text-primary group-aria-selected/tab:text-primary max-sm:hidden"
            >
              <HugeiconsIcon icon={tab.icon} strokeWidth={1.75} className="size-3.5" />
            </span>
            {tab.label}
            {tab.n !== undefined && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-[4px] bg-foreground/[0.06] px-1 text-xs text-muted-foreground tabular-nums">
                {tab.n}
              </span>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

// ---- setup step 1: pay dates from payroll -------------------------------------------------------

/**
 * On the business profile, under the payday schedule: get the schedule and the
 * next payday from payroll's pay groups, connecting first if need be.
 */
export function PayDatesFromPayroll() {
  const t = useT()
  const state = usePrototype()
  const p = state.payroll
  const { canManage, by } = payrollAccess(state)
  const [connecting, setConnecting] = useState(false)
  const [picking, setPicking] = useState<Provider | null>(null)
  if (!canManage && !p) return null

  const groupNames = p
    ? payGroups()
        .filter((g) => p.groups.includes(g.id))
        .map((g) => `${g.name} (${frequencyName(g.frequency)})`)
    : []

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-5 py-4 shadow-[var(--shadow-soft)]">
      <div className="flex min-w-0 items-start gap-3">
        <IconTile icon={p ? Link04Icon : Calendar03Icon} />
        <div className="min-w-0">
          <p className="type-label">
            {p
              ? t(`Pay dates from ${p.providerName}`, `Días de pago de ${p.providerName}`)
              : t("Get pay dates from payroll", "Trae los días de pago de tu nómina")}
          </p>
          <p className="type-small mt-0.5 text-muted-foreground">
            {p
              ? groupNames.length
                ? groupNames.join(", ")
                : t("Choose the pay groups to use.", "Elige los grupos de pago.")
              : t(
                  "Connect Gusto, ADP, Paychex and more through Finch, and the schedule fills in from your pay groups.",
                  "Conecta Gusto, ADP, Paychex y más por medio de Finch, y el calendario se llena con tus grupos de pago."
                )}
          </p>
          {p?.replacedCustom && (
            <p className="type-small text-muted-foreground">
              {t("They replaced your custom paydays.", "Reemplazaron tus días de pago personalizados.")}
            </p>
          )}
        </div>
      </div>
      {canManage && (
        <Button
          type="button"
          variant="outline"
          onClick={() => (p ? setPicking({ id: p.provider, name: p.providerName }) : setConnecting(true))}
        >
          {p ? t("Change pay groups", "Cambiar grupos de pago") : t("Get pay dates from payroll", "Traer días de pago")}
        </Button>
      )}

      <FinchConnect
        open={connecting}
        onClose={() => setConnecting(false)}
        onConnected={(provider) => {
          setConnecting(false)
          setPicking(provider)
        }}
      />

      <Dialog open={!!picking} onOpenChange={(o) => !o && setPicking(null)}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
          {picking && (
            <PickGroups
              provider={picking}
              onDone={(groups) => {
                if (p) refreshPayDates(setState, groups)
                else connectForPayDates(setState, picking, groups, by)
                setPicking(null)
                toast.add({
                  type: "success",
                  title: t("Payday schedule filled in from payroll", "Calendario de pago llenado desde la nómina"),
                })
              }}
              onCancel={() => setPicking(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function PickGroups({
  provider,
  onDone,
  onCancel,
}: {
  provider: Provider
  onDone: (groups: string[]) => void
  onCancel: () => void
}) {
  const t = useT()
  const state = usePrototype()
  const version = state.payroll?.version ?? 0
  const groups = payGroups()
  const [chosen, setChosen] = useState<string[]>(
    () => state.payroll?.groups.length ? state.payroll.groups : groups.filter((g) => hourlyIn(g, version) > 0).map((g) => g.id)
  )
  return (
    <>
      <DialogHeader>
        <DialogTitle className="type-row">{t("Which pay groups?", "¿Qué grupos de pago?")}</DialogTitle>
        <DialogDescription>
          {t(
            `Check-ins follow the pay dates of the groups you choose in ${provider.name}.`,
            `Los check-ins siguen los días de pago de los grupos que elijas en ${provider.name}.`
          )}
        </DialogDescription>
      </DialogHeader>
      <div className="-mt-2">
        <GroupList groups={groups} version={version} chosen={chosen} onChange={setChosen} />
        {chosen.length > 0 && <ScheduleNote groups={groups.filter((g) => chosen.includes(g.id))} />}
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onCancel}>
          {t("Cancel", "Cancelar")}
        </Button>
        <Button disabled={!chosen.length} onClick={() => onDone(chosen)}>
          {t("Use these pay dates", "Usar estos días de pago")}
        </Button>
      </DialogFooter>
    </>
  )
}

