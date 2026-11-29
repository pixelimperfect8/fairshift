"use client"

import { Link } from "../_lib/nav"
import { useRouter } from "../_lib/nav"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"

import { workerIssue } from "../_lib/data"
import { setLang, useLang, useT } from "../_lib/i18n"
import { PeopleSearch } from "./people-search"
import { PrototypeMark, PrototypeTip } from "./prototype-hint"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowDown01Icon,
  MoreHorizontalIcon,
  RefreshIcon,
  Store01Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  resetState,
  useHydrated,
  usePrototype,
  type State,
} from "../_lib/store"

export function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const hydrated = useHydrated()
  const state = usePrototype()
  const { profile, profileSaved } = state
  const t = useT()

  return (
    <div className="fs-app flex flex-col">
      <header className="fs-band sticky top-0 z-40 border-b">
        <div className="fs-wrap flex h-16 items-center justify-between gap-4">
          <Link
            href="/app"
            className="text-[1.3rem] font-semibold tracking-[-0.04em]"
          >
            FairShift
          </Link>
          <div className="flex min-w-0 items-center gap-1 sm:gap-2">
            {hydrated && state.live && <PeopleSearch state={state} />}
            {hydrated && profileSaved && <BusinessMenu name={profile.name} />}
            <LanguageSwitch />
            <PrototypeTip
              text={t(
                "Start over is for this prototype only. It clears the sample data and won't be part of the final product.",
                "Empezar de nuevo es solo para este prototipo. Borra los datos de muestra y no estará en el producto final."
              )}
            >
              <Button
                variant="ghost"
                className="max-sm:size-9 max-sm:px-0"
                onClick={() => {
                  resetState()
                  router.push("/app")
                  toast.add({
                    title: t(
                      "Prototype cleared. You are back at the first visit.",
                      "Prototipo borrado. Volviste a la primera visita."
                    ),
                  })
                }}
              >
                <span className="max-sm:hidden">
                  <PrototypeMark />
                </span>
                {/* on a phone: a reset mark, with the label kept for screen readers */}
                <HugeiconsIcon icon={RefreshIcon} strokeWidth={2} aria-hidden className="size-4 sm:hidden" />
                <span className="max-sm:sr-only">
                  {t("Start over", "Empezar de nuevo")}
                </span>
              </Button>
            </PrototypeTip>
          </div>
        </div>
      </header>
      {/* nothing that depends on stored state paints until it has been read */}
      <div className={cn("flex-1", !hydrated && "invisible")}>{children}</div>
      <footer className="border-t">
        <p className="fs-wrap py-6 type-small text-muted-foreground">
          {t(
            "Prototype with sample data. Nothing here is sent to anyone, and what you enter stays in this browser.",
            "Prototipo con datos de muestra. Nada se envía a nadie, y lo que escribes se queda en este navegador."
          )}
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
      <ol className="grid grid-cols-3 gap-2 sm:gap-3">
        {steps.map((step, i) => {
          const filled = i <= currentIndex
          const isCurrent = i === currentIndex
          const canVisit = !isCurrent && i <= Math.max(reachable, currentIndex)
          const label = (
            <span
              className={cn(
                "block pt-3 type-label",
                isCurrent ? "text-foreground" : "text-muted-foreground",
                !isCurrent && "max-sm:sr-only"
              )}
            >
              {t(step.label, step.es)}
            </span>
          )
          return (
            <li key={step.key} aria-current={isCurrent ? "step" : undefined}>
              <span
                aria-hidden
                className={cn(
                  "block h-0.5",
                  filled ? "bg-foreground" : "bg-foreground/15"
                )}
              />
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

/** The frame every setup step shares: progress, a two-tone heading, then the step. */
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
  return (
    <>
      <div className="fs-band">
        <div className="fs-wrap pt-8 pb-10 sm:pt-10 sm:pb-12">
          <SetupProgress current={current} />
          <h1 className="mt-8 max-w-[44rem] type-step sm:mt-10">
            {bright} <span className="dim">{dim}</span>
          </h1>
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
function LanguageSwitch() {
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

// ---- the business menu ------------------------------------------------------------

/**
 * The business name in the header, as a menu: editing the roster and the
 * business profile live here rather than on the dashboard. On a phone the
 * name gives way to a "more" mark to save room.
 */
function BusinessMenu({ name }: { name: string }) {
  const t = useT()
  const router = useRouter()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            className="max-w-60 gap-1.5 border-foreground/[0.13] px-3 hover:border-foreground/20 max-sm:size-9 max-sm:px-0"
          />
        }
        aria-label={t(`${name}, business menu`, `${name}, menú del negocio`)}
      >
        <span className="truncate max-sm:sr-only">{name}</span>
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
      <DropdownMenuContent align="end" className="w-auto min-w-56">
        <DropdownMenuItem onClick={() => router.push("/app/setup/workers")}>
          <HugeiconsIcon icon={UserGroupIcon} strokeWidth={1.75} aria-hidden />
          {t("Edit roster", "Editar la lista")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/app/setup/business")}>
          <HugeiconsIcon icon={Store01Icon} strokeWidth={1.75} aria-hidden />
          {t("Edit business profile", "Editar el perfil del negocio")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
