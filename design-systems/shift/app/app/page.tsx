"use client"

import { useEffect } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"

import { DashboardB } from "./_components/dashboard-b"
import { loadSampleDashboard } from "./_components/dashboard-shared"
import { nextStep, rosterReady, stepHref } from "./_components/shell"
import { plural } from "./_lib/data"
import { useT } from "./_lib/i18n"
import { Link, SINGLE, useScreen } from "./_lib/nav"
import { usePrototype, type State } from "./_lib/store"
import BusinessProfilePage from "./setup/business/page"
import ReviewPage from "./setup/review/page"
import WorkersPage from "./setup/workers/page"

export default function DashboardPage() {
  const state = usePrototype()
  const screen = useScreen()

  // the one-page build changes screen without a page load: start each at the top
  useEffect(() => {
    if (SINGLE) window.scrollTo({ top: 0, behavior: "instant" })
  }, [screen])

  if (SINGLE && screen === "business") return <BusinessProfilePage />
  if (SINGLE && screen === "workers") return <WorkersPage />
  if (SINGLE && screen === "review") return <ReviewPage />
  return state.live ? <DashboardB state={state} /> : <FirstVisit state={state} />
}

// ---- first visit -------------------------------------------------------------

const actionLabel = {
  business: ["Set up business profile", "Configurar el perfil del negocio"],
  workers: ["Add your workers", "Agregar a tus trabajadores"],
  review: ["Review and turn on", "Revisar y activar"],
} as const

const willAppear = [
  ["Your next payday", "The date the next check-in goes out, and how many people get it.", "Tu próximo día de pago", "La fecha en que sale el próximo check-in y cuántas personas lo reciben."],
  ["Who answered", "How many of your crew replied, by location.", "Quién respondió", "Cuántos de tu cuadrilla respondieron, por lugar."],
  ["Concerns, each with a next step", "What needs attention and what to do about it, in plain words.", "Inquietudes, cada una con un siguiente paso", "Lo que necesita atención y qué hacer, en palabras sencillas."],
  ["Your record", "A dated note of how each concern was addressed, and by whom.", "Tu registro", "Una nota con fecha de cómo se atendió cada inquietud, y por quién."],
]

function FirstVisit({ state }: { state: State }) {
  const { profile, profileSaved, workers } = state
  const t = useT()
  const step = nextStep(state)
  const people = t(plural(workers.length, "person", "people"), plural(workers.length, "persona", "personas"))
  const rosterStatus = !workers.length
    ? t("Not started", "Sin empezar")
    : rosterReady(state)
      ? people
      : t(`${people}, some need attention`, `${people}, algunas necesitan atención`)

  return (
    <>
      <div className="fs-band">
        <div className="fs-wrap py-12 sm:py-20">
          <h1 className="type-heading max-w-[48rem]">
            {t("No check-ins yet.", "Aún no hay check\u2011ins.")}{" "}
            <span className="dim">{t("Your first one goes out next payday.", "El primero sale el próximo día de pago.")}</span>
          </h1>
          <p className="type-lede mt-6 max-w-[36rem] text-muted-foreground">
            {t(
              "Two things to set up first: your business profile, then your roster. Plan on about 15 minutes.",
              "Primero, dos cosas: el perfil de tu negocio y luego tu lista de trabajadores. Calcula unos 15 minutos."
            )}
          </p>
          <Button
            size="lg"
            className="mt-8 max-sm:w-full"
            nativeButton={false}
            render={<Link href={stepHref(step)} />}
          >
            {t(actionLabel[step][0], actionLabel[step][1])}
          </Button>
          {/* prototype only: a way past setup for anyone reviewing the dashboard */}
          <div className="mt-6 flex flex-wrap items-center gap-x-1 gap-y-2">
            <span className="type-small text-muted-foreground">
              {t(
                "Reviewing the dashboard? Skip setup and see it with the sample farm:",
                "¿Revisando el panel? Sáltate la configuración y míralo con la granja de muestra:"
              )}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => loadSampleDashboard()}
            >
              {t("See the dashboard", "Ver el panel")}
            </Button>
          </div>
        </div>
      </div>

      <main className="fs-wrap grid gap-x-16 gap-y-14 py-12 sm:py-16 lg:grid-cols-2">
        <section aria-labelledby="setup-steps">
          <h2 id="setup-steps" className="type-row">
            {t("Setup", "Configuración")}
          </h2>
          <ul className="mt-5 border-t">
            <StepRow
              href="/app/setup/business"
              title={t("Business profile", "Perfil del negocio")}
              detail={t("Your locations, payday schedule and who hears about concerns.", "Tus lugares, el calendario de pago y quién recibe las inquietudes.")}
              status={profileSaved ? profile.name : t("Not started", "Sin empezar")}
            />
            <StepRow
              href={profileSaved ? "/app/setup/workers" : undefined}
              title={t("Roster", "Lista de trabajadores")}
              detail={t("Upload a spreadsheet or add people one at a time.", "Sube una hoja de cálculo o agrega a las personas una por una.")}
              status={rosterStatus}
            />
          </ul>
        </section>

        <section aria-labelledby="will-appear">
          <h2 id="will-appear" className="type-row">
            {t("What will appear here", "Lo que aparecerá aquí")}
          </h2>
          <dl className="mt-5 border-t">
            {willAppear.map(([title, detail, titleEs, detailEs]) => (
              <div key={title} className="border-b py-4">
                <dt className="type-label">{t(title, titleEs)}</dt>
                <dd className="type-small mt-0.5 text-muted-foreground">{t(detail, detailEs)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
    </>
  )
}

function StepRow({
  href,
  title,
  detail,
  status,
}: {
  href?: string
  title: string
  detail: string
  status: string
}) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="type-label block">{title}</span>
        <span className="type-small mt-0.5 block text-muted-foreground">{detail}</span>
      </span>
      <span className="type-small shrink-0 text-muted-foreground">{status}</span>
      {href && (
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          strokeWidth={2}
          className="size-4 shrink-0 text-muted-foreground"
          aria-hidden
        />
      )}
    </>
  )
  return (
    <li className="border-b">
      {href ? (
        <Link
          href={href}
          className="flex items-center gap-4 py-4 hover:bg-foreground/[0.03]"
        >
          {body}
        </Link>
      ) : (
        <div className="flex items-center gap-4 py-4">{body}</div>
      )}
    </li>
  )
}
