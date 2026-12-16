"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { Link, SINGLE, useScreen } from "../_lib/nav"
import { useRouter } from "../_lib/nav"
import { cn } from "cn"
import { useTheme } from "next-themes"

import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"

import { workerIssue } from "../_lib/data"
import { setLang, useLang, useT } from "../_lib/i18n"
import { PeopleSearch } from "./people-search"
import { PrototypeMark, PrototypeTip } from "./prototype-hint"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowDown01Icon,
  CreditCardIcon,
  Location01Icon,
  MoreHorizontalIcon,
  PlusSignIcon,
  RefreshIcon,
  Store01Icon,
  UserMultiple02Icon,
  ViewIcon,
} from "@hugeicons/core-free-icons"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { AddBusinessDialog } from "./add-business"
import { ViewingAsBanner } from "./team-parts"
import { accessFor } from "../_lib/access"
import {
  activeMembers,
  displayName,
  roleName,
  samePerson,
  setViewingAs,
  teamOf,
  viewer,
} from "../_lib/team"
import {
  businessList,
  resetOrg,
  setLocationFilter,
  switchBusiness,
  useLocationFilter,
  useOrg,
  type BusinessEntry,
} from "../_lib/org"
import {
  resetState,
  useHydrated,
  usePrototype,
  type State,
} from "../_lib/store"

export function Shell({ children }: { children: React.ReactNode }) {
  // the staff console (/app/admin) brings its own header: it is not a customer view
  const path = usePathname()
  const screen = useScreen()
  const admin = SINGLE ? screen === "admin" : path?.startsWith("/app/admin")
  return admin ? <>{children}</> : <OwnerShell>{children}</OwnerShell>
}

function OwnerShell({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const hydrated = useHydrated()
  const state = usePrototype()
  const { profile, profileSaved } = state
  const t = useT()
  const org = useOrg()
  const access = accessFor(state)
  // the rail lists only the businesses the person viewing belongs to
  const me = viewer(teamOf(state))
  const businesses = businessList(org, state).filter(
    (b) =>
      b.id === org.active ||
      !org.saved[b.id] ||
      activeMembers(teamOf(org.saved[b.id])).some((m) => samePerson(m, me))
  )
  const [adding, setAdding] = useState(false)
  const searchAllow = useMemo(
    () => ({
      person: (w: { name: string; location: string }) =>
        access.seesWorker(w) && access.self?.name !== w.name,
      concern: access.seesConcern,
      checkin: access.seesCheckin,
    }),
    [access]
  )
  // more than one business: a Slack-style rail of businesses down the left
  const multi = hydrated && businesses.length > 1

  return (
    <div
      className={cn("fs-app flex flex-col", multi && "sm:pl-[72px]")}
      data-rail={multi || undefined}
    >
      {multi && (
        <BusinessRail
          businesses={businesses}
          active={org.active}
          state={state}
          onAdd={access.canAddBusiness ? () => setAdding(true) : undefined}
        />
      )}
      {hydrated && (
        <AddBusinessDialog open={adding} onOpenChange={setAdding} state={state} />
      )}
      <header className="fs-band sticky top-0 z-40 border-b">
        <div className="fs-wrap flex h-16 items-center justify-between gap-4">
          <Link
            href="/app"
            className="text-[1.3rem] font-semibold tracking-[-0.04em]"
          >
            FairShift
          </Link>
          <div className="flex min-w-0 items-center gap-1 sm:gap-2">
            {hydrated && state.live && <PeopleSearch state={state} allow={searchAllow} />}
            {hydrated && profileSaved && (
              <BusinessMenu
                name={profile.name}
                locations={profile.locations.map((l) => l.name).filter(Boolean)}
                businesses={businesses}
                active={org.active}
                state={state}
                onAdd={() => setAdding(true)}
              />
            )}
            <LanguageSwitch />
            <DarkModeToggle />
            <PrototypeTip
              text={t(
                "Start over is for this prototype only. It clears the sample data and won't be part of the final product.",
                "Empezar de nuevo es solo para este prototipo. Borra los datos de muestra y no estará en el producto final."
              )}
            >
              <Button
                variant="ghost"
                // with the rail taking 72px, it folds to its mark below md so
                // the business menu keeps room for the name and its scope
                className={cn(
                  "max-sm:size-9 max-sm:px-0",
                  multi && "max-md:size-11 max-md:px-0 max-sm:size-9"
                )}
                onClick={() => {
                  resetState()
                  resetOrg()
                  router.push("/app")
                  toast.add({
                    title: t(
                      "Prototype cleared. You are back at the first visit.",
                      "Prototipo borrado. Volviste a la primera visita."
                    ),
                  })
                }}
              >
                <span className={cn("max-sm:hidden", multi && "max-md:hidden")}>
                  <PrototypeMark />
                </span>
                {/* on a phone: a reset mark, with the label kept for screen readers */}
                <HugeiconsIcon
                  icon={RefreshIcon}
                  strokeWidth={2}
                  aria-hidden
                  className={cn("size-4 sm:hidden", multi && "sm:max-md:block")}
                />
                <span className={cn("max-sm:sr-only", multi && "max-md:sr-only")}>
                  {t("Start over", "Empezar de nuevo")}
                </span>
              </Button>
            </PrototypeTip>
          </div>
        </div>
      </header>
      {hydrated && profileSaved && <ViewingAsBanner state={state} />}
      {/* nothing that depends on stored state paints until it has been read */}
      <div className={cn("flex-1", !hydrated && "invisible")}>{children}</div>
      <footer className="border-t">
        <p className="fs-wrap py-6 type-small text-muted-foreground">
          {t(
            "Prototype with sample data. Nothing here is sent to anyone, and what you enter stays in this browser.",
            "Prototipo con datos de muestra. Nada se envía a nadie, y lo que escribes se queda en este navegador."
          )}{" "}
          <Link href="/app/privacy?for=owner" className="text-foreground underline-offset-4 hover:underline">
            {t("Privacy notice", "Aviso de privacidad")}
          </Link>
          {/* prototype only: the internal console for FairShift's own team */}
          <span aria-hidden> · </span>
          <Link href="/app/admin" className="text-foreground underline-offset-4 hover:underline">
            {t("FairShift staff console (prototype)", "Consola del personal de FairShift (prototipo)")}
          </Link>
        </p>
      </footer>
    </div>
  )
}

// ---- setup progress ----------------------------------------------------------

export type StepKey = "business" | "workers" | "review"

const steps: { key: StepKey; label: string; es: string; href: string }[] = [
  {
    key: "business",
    label: "Business profile",
    es: "Perfil del negocio",
    href: "/app/setup/business",
  },
  {
    key: "workers",
    label: "Add workers",
    es: "Agregar trabajadores",
    href: "/app/setup/workers",
  },
  {
    key: "review",
    label: "Review and turn on",
    es: "Revisar y activar",
    href: "/app/setup/review",
  },
]

export function rosterReady(s: State) {
  return (
    s.workers.length > 0 &&
    s.workers.every((w) => !workerIssue(w, s.workers, s.profile.locations))
  )
}

/** The first step that still needs something. */
export function nextStep(s: State): StepKey {
  if (!s.profileSaved) return "business"
  if (!rosterReady(s)) return "workers"
  return "review"
}

export const stepHref = (key: StepKey) => steps.find((s) => s.key === key)!.href

/**
 * The design system's progress marks: hairlines that fill from the left, set
 * directly above the text they belong to. Earlier steps are links, so going
 * back is one tap and nothing entered is lost.
 */
function SetupProgress({ current }: { current: StepKey }) {
  const state = usePrototype()
  const t = useT()
  const currentIndex = steps.findIndex((s) => s.key === current)
  const reachable = steps.findIndex((s) => s.key === nextStep(state))

  return (
    <nav aria-label={t("Setup progress", "Progreso de la configuración")}>
      <ol className="grid grid-cols-3 items-end gap-2 sm:gap-3">
        {steps.map((step, i) => {
          const filled = i <= currentIndex
          const isCurrent = i === currentIndex
          const canVisit = !isCurrent && i <= Math.max(reachable, currentIndex)
          const label = (
            <span
              className={cn(
                "block pb-3 type-label",
                isCurrent ? "text-foreground" : "text-muted-foreground",
                !isCurrent && "max-sm:sr-only"
              )}
            >
              {t(step.label, step.es)}
            </span>
          )
          return (
            <li key={step.key} aria-current={isCurrent ? "step" : undefined}>
              {canVisit ? (
                <Link
                  href={step.href}
                  className="block rounded-sm hover:[&>span]:text-foreground"
                >
                  {label}
                </Link>
              ) : (
                label
              )}
              <span
                aria-hidden
                className={cn(
                  "block h-0.5",
                  filled ? "bg-primary" : "bg-foreground/10"
                )}
              />
            </li>
          )
        })}
      </ol>
      <p className="pt-3 type-small text-muted-foreground sm:hidden">
        {t(
          `Step ${currentIndex + 1} of ${steps.length}`,
          `Paso ${currentIndex + 1} de ${steps.length}`
        )}
      </p>
    </nav>
  )
}

/** the header's height, and how much of the band stays in view when pinned */
const HEADER = 64
const STRIP = 16

/**
 * The frame every setup step shares, laid out like the dashboard: the two-tone
 * heading on the blue band, which slides up under the header until 16px of its
 * gradient is left, then the progress pinned just below it, then the step.
 */
export function SetupFrame({
  current,
  bright,
  dim,
  children,
}: {
  current: StepKey
  bright: string
  dim: string
  children: React.ReactNode
}) {
  const bandRef = useRef<HTMLDivElement>(null)
  const [bandTop, setBandTop] = useState<number | undefined>(undefined)
  useEffect(() => {
    const el = bandRef.current
    if (!el) return
    const measure = () => setBandTop(HEADER + STRIP - el.offsetHeight)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <>
      <div
        ref={bandRef}
        className="fs-band-blue sticky z-20"
        style={{ top: bandTop }}
      >
        <div className="fs-wrap py-10 sm:py-14">
          <h1 className="max-w-[44rem] type-step">
            {bright} <span className="dim">{dim}</span>
          </h1>
        </div>
      </div>
      <div
        data-setup-progress
        className="sticky z-30 bg-[var(--band)]"
        style={{ top: HEADER + STRIP }}
      >
        <div className="fs-wrap pt-4 pb-3">
          <SetupProgress current={current} />
        </div>
      </div>
      <main className="fs-wrap py-10 sm:py-14">{children}</main>
    </>
  )
}

/**
 * Back on the left, the one blue action on the right, in a bar fixed to the
 * bottom of the screen so the next step is always in reach. A spacer holds its
 * place in the page; prototype.css keeps the page footer clear of it.
 */
export function StepActions({
  back,
  children,
  note,
}: {
  back?: { label: string; href?: string; onClick?: () => void }
  children?: React.ReactNode
  note?: React.ReactNode
}) {
  const t = useT()
  const backLabel = back && (
    <>
      <span className="sm:hidden">{t("Back", "Atrás")}</span>
      <span className="max-sm:hidden">{back.label}</span>
    </>
  )
  return (
    <>
      <div aria-hidden className="h-10" />
      <div
        data-step-actions
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-background"
      >
        <div className="fs-wrap py-3">
          {note && <div className="mb-3">{note}</div>}
          <div className="flex items-center justify-between gap-3">
            {back?.href ? (
              <Button
                variant="ghost"
                className="max-sm:-ml-3 max-sm:px-3"
                aria-label={back.label}
                nativeButton={false}
                render={<Link href={back.href} />}
              >
                {backLabel}
              </Button>
            ) : back ? (
              <Button
                type="button"
                variant="ghost"
                className="max-sm:-ml-3 max-sm:px-3"
                aria-label={back.label}
                onClick={back.onClick}
              >
                {backLabel}
              </Button>
            ) : (
              <span />
            )}
            {children}
          </div>
        </div>
      </div>
    </>
  )
}

// ---- language ----------------------------------------------------------------

/**
 * English or Spanish for the whole prototype: two squared segments in the
 * header. It changes every screen, the dates and the record; what a worker
 * wrote always stays as they sent it, with the translation underneath.
 */
export function LanguageSwitch() {
  const lang = useLang()
  const options = [
    { value: "en", label: "EN", name: "English" },
    { value: "es", label: "ES", name: "Español" },
  ] as const
  return (
    <div
      role="radiogroup"
      aria-label={lang === "es" ? "Idioma" : "Language"}
      className="flex h-11 items-stretch rounded-lg bg-foreground/[0.06] p-0.5 max-sm:h-9"
    >
      {options.map((o) => {
        const on = lang === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.name}
            lang={o.value}
            onClick={() => setLang(o.value)}
            className={cn(
              "min-w-10 rounded-md px-2.5 type-small font-medium transition-colors",
              on
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

// ---- dark mode -------------------------------------------------------------------

/**
 * Light or dark for the whole prototype: a moon in light mode, a sun in dark.
 * The theme is only known in the browser, so until then a same-size space holds
 * its place and the header doesn't shift. (The "d" key toggles it too.)
 */
export function DarkModeToggle() {
  const t = useT()
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useHydrated()
  const dark = mounted && resolvedTheme === "dark"
  const label = t("Dark mode", "Modo oscuro")
  if (!mounted)
    return <span aria-hidden className="size-11 shrink-0 max-sm:size-9" />
  return (
    <Button
      variant="ghost"
      size="icon"
      type="button"
      aria-pressed={dark}
      aria-label={label}
      title={label}
      onClick={() => setTheme(dark ? "light" : "dark")}
      className="border-foreground/[0.13] hover:border-foreground/20 max-sm:size-9"
    >
      {dark ? (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width={24}
          height={24}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden
          className="size-4"
        >
          <circle cx={12} cy={12} r={4.25} stroke="currentColor" strokeWidth={1.75} />
          <path
            d="M12 2.5V4M12 20V21.5M4.93 4.93L5.99 5.99M18.01 18.01L19.07 19.07M2.5 12H4M20 12H21.5M4.93 19.07L5.99 18.01M18.01 5.99L19.07 4.93"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width={24}
          height={24}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden
          className="size-4"
        >
          <path
            d="M21.5 14.0784C20.3003 14.7189 18.9301 15.0821 17.4751 15.0821C12.7491 15.0821 8.91792 11.2509 8.91792 6.52485C8.91792 5.06986 9.28105 3.69968 9.92163 2.5C5.66765 3.49698 2.5 7.31513 2.5 11.8731C2.5 17.1899 6.8101 21.5 12.1269 21.5C16.6849 21.5 20.503 18.3324 21.5 14.0784Z"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </Button>
  )
}

// ---- the business menu ------------------------------------------------------------

/**
 * The business name in the header, as a menu: editing the roster and the
 * business profile live here rather than on the dashboard. On a phone the
 * name gives way to a "more" mark to save room.
 */
/**
 * The business name in the header opens what the owner is looking at: all
 * locations or one of them (the dashboard narrows to it), then the business
 * profile. With several businesses, a phone lists them here too, since the
 * rail only shows on wider screens.
 */
function BusinessMenu({
  name,
  locations,
  businesses,
  active,
  state,
  onAdd,
}: {
  name: string
  locations: string[]
  businesses: BusinessEntry[]
  active: string
  state: State
  onAdd: () => void
}) {
  const t = useT()
  const router = useRouter()
  const access = accessFor(state)
  const team = teamOf(state)
  const me = viewer(team)
  const people = activeMembers(team)
  // a location manager only ever chooses among their own locations
  const mine = access.locations ? locations.filter((l) => access.locations!.includes(l)) : locations
  const location = useLocationFilter()
  const scope = location && mine.includes(location) ? location : ""
  // the trigger always says what is on screen: the business and its scope
  const scopeLabel =
    scope ||
    (access.locations
      ? mine.length === 1
        ? mine[0]
        : t("All your locations", "Todos tus lugares")
      : t("All locations", "Todos los lugares"))
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            className="max-w-80 min-w-0 shrink gap-1.5 border-foreground/[0.13] px-3 hover:border-foreground/20 max-sm:size-9 max-sm:px-0"
          />
        }
        aria-label={t(
          `${name}, ${scopeLabel}, business menu`,
          `${name}, ${scopeLabel}, menú del negocio`
        )}
      >
        {/* the trigger names the scope only; the business shows in the band
            above and, with several, in the rail */}
        <HugeiconsIcon
          icon={scope ? Location01Icon : Store01Icon}
          strokeWidth={1.75}
          aria-hidden
          className="size-4 opacity-60 max-sm:hidden"
        />
        <span className="min-w-0 truncate max-sm:sr-only">{scopeLabel}</span>
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          strokeWidth={2}
          aria-hidden
          className="size-4 opacity-60 max-sm:hidden"
        />
        <HugeiconsIcon
          icon={MoreHorizontalIcon}
          strokeWidth={2}
          aria-hidden
          className="size-5 sm:hidden"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-64">
        {businesses.length > 1 && (
          <DropdownMenuGroup className="sm:hidden">
            <DropdownMenuLabel>{t("Business", "Negocio")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={active}
              onValueChange={(id) => switchBusiness(String(id), state)}
            >
              {businesses.map((b) => (
                <DropdownMenuRadioItem key={b.id} value={b.id}>
                  <HugeiconsIcon icon={Store01Icon} strokeWidth={1.75} aria-hidden />
                  {b.name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
          </DropdownMenuGroup>
        )}
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("Show", "Mostrar")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={scope || "all"}
            onValueChange={(v) => setLocationFilter(v === "all" ? "" : String(v))}
          >
            <DropdownMenuRadioItem value="all">
              <HugeiconsIcon icon={Store01Icon} strokeWidth={1.75} aria-hidden />
              {access.locations ? t("All your locations", "Todos tus lugares") : t("All locations", "Todos los lugares")}
            </DropdownMenuRadioItem>
            {(mine.length > 1 || !access.locations ? mine : []).map((l) => (
              <DropdownMenuRadioItem key={l} value={l}>
                <HugeiconsIcon icon={Location01Icon} strokeWidth={1.75} aria-hidden />
                {l}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {access.canEditProfile && (
          <DropdownMenuItem onClick={() => router.push("/app/setup/business")}>
            <HugeiconsIcon icon={Store01Icon} strokeWidth={1.75} aria-hidden />
            {t("Edit business profile", "Editar el perfil del negocio")}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => router.push("/app/team")}>
          <HugeiconsIcon icon={UserMultiple02Icon} strokeWidth={1.75} aria-hidden />
          {access.canManageTeam
            ? t("Team and access", "Equipo y acceso")
            : t("Your access and alerts", "Tu acceso y avisos")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/app/billing")}>
          <HugeiconsIcon icon={CreditCardIcon} strokeWidth={1.75} aria-hidden />
          {t("Billing and plan", "Facturación y plan")}
        </DropdownMenuItem>
        {access.canAddBusiness && (
          <DropdownMenuItem onClick={onAdd}>
            <HugeiconsIcon icon={PlusSignIcon} strokeWidth={1.75} aria-hidden />
            {t("Add a business", "Agregar un negocio")}
          </DropdownMenuItem>
        )}
        {people.length > 1 && (
          // prototype only: see the dashboard as each person on the team sees it
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel className="flex items-center gap-1.5">
                <HugeiconsIcon icon={ViewIcon} strokeWidth={1.75} aria-hidden className="size-3.5" />
                {t("Prototype: viewing as", "Prototipo: viendo como")}
              </DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={me.id}
                onValueChange={(id) => {
                  setViewingAs(id === team.primaryId ? undefined : String(id))
                  setLocationFilter("")
                }}
              >
                {people.map((m) => (
                  <DropdownMenuRadioItem key={m.id} value={m.id}>
                    <span className="flex flex-col">
                      <span>{displayName(m)}</span>
                      <span className="text-xs text-muted-foreground">{roleName(m.role)}</span>
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Two letters for a business tile: the first letters of its first two words. */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?"

/**
 * Like a workspace switcher: one tile per business down the left edge, the one
 * on screen marked with a blue tile and a bar beside it. Hover or focus a tile
 * for its name. Only shown on wider screens and when there is more than one.
 */
function BusinessRail({
  businesses,
  active,
  state,
  onAdd,
}: {
  businesses: BusinessEntry[]
  active: string
  state: State
  /** left out for someone who can't add a business */
  onAdd?: () => void
}) {
  const t = useT()
  return (
    <nav
      aria-label={t("Your businesses", "Tus negocios")}
      className="fixed inset-y-0 left-0 z-50 hidden w-[72px] flex-col items-center gap-2 border-r bg-[var(--band)] py-3 sm:flex"
    >
      {businesses.map((b) => {
        const on = b.id === active
        return (
          <Tooltip key={b.id}>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  aria-current={on ? "page" : undefined}
                  aria-label={b.live ? b.name : t(`${b.name}, setting up`, `${b.name}, en configuración`)}
                  onClick={() => switchBusiness(b.id, state)}
                  className={cn(
                    "relative grid size-11 place-items-center rounded-xl text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                    // a business still in setup is a dashed outline until it goes live
                    !b.live
                      ? cn(
                          "border border-dashed",
                          on
                            ? "border-primary bg-primary/[0.08] text-primary"
                            : "border-foreground/25 text-foreground/60 hover:bg-foreground/[0.05]"
                        )
                      : on
                        ? "bg-primary text-primary-foreground"
                        : "bg-[var(--paper-2)] text-foreground/70 hover:bg-foreground/[0.1] hover:text-foreground"
                  )}
                />
              }
            >
              {on && (
                <span
                  aria-hidden
                  className="absolute top-1/2 -left-[14px] h-6 w-1 -translate-y-1/2 rounded-r-full bg-primary"
                />
              )}
              {initials(b.name)}
            </TooltipTrigger>
            <TooltipContent side="right">
              {b.live ? b.name : t(`${b.name} · setting up`, `${b.name} · en configuración`)}
            </TooltipContent>
          </Tooltip>
        )
      })}
      {onAdd && (
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              aria-label={t("Add a business", "Agregar un negocio")}
              onClick={onAdd}
              className="mt-1 grid size-11 place-items-center rounded-xl border border-dashed border-foreground/20 text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            />
          }
        >
          <HugeiconsIcon icon={PlusSignIcon} strokeWidth={1.75} aria-hidden className="size-5" />
        </TooltipTrigger>
        <TooltipContent side="right">{t("Add a business", "Agregar un negocio")}</TooltipContent>
      </Tooltip>
      )}
    </nav>
  )
}
