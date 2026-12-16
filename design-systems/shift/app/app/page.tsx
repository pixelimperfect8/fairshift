"use client"

import { useEffect } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Alert02Icon,
  ArrowRight01Icon,
  Calendar03Icon,
  LeftToRightListBulletIcon,
  Message01Icon,
  Store01Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { cn } from "cn"

import { Button } from "@/components/ui/button"

import { AdminConsole } from "./_components/admin-console"
import { BillingPage } from "./_components/billing-page"
import { CheckinPage } from "./_components/checkin-page"
import { ConsentPage } from "./_components/consent-page"
import { DashboardB } from "./_components/dashboard-b"
import { PaymentPage } from "./_components/payment-page"
import { PrivacyPage } from "./_components/privacy-page"
import { loadSampleDashboard } from "./_components/dashboard-shared"
import { nextStep, rosterReady, stepHref } from "./_components/shell"
import { plural } from "./_lib/data"
import { useT } from "./_lib/i18n"
import { businessList, removeBusiness, useOrg } from "./_lib/org"
import { Link, SINGLE, useScreen } from "./_lib/nav"
import { usePrototype, type State } from "./_lib/store"
import BusinessProfilePage from "./setup/business/page"
import { JoinPage } from "./_components/join-page"
import { TeamPage } from "./_components/team-page"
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
  if (SINGLE && screen === "team") return <TeamPage />
  if (SINGLE && screen === "billing") return <BillingPage />
  if (SINGLE && screen === "pay") return <PaymentPage />
  if (SINGLE && screen === "join") return <JoinPage />
  if (SINGLE && screen === "optin") return <ConsentPage />
  if (SINGLE && screen === "checkin") return <CheckinPage />
  if (SINGLE && screen === "privacy") return <PrivacyPage />
  if (SINGLE && screen === "admin") return <AdminConsole />
  return state.live ? <DashboardB state={state} /> : <FirstVisit state={state} />
}

// ---- first visit -------------------------------------------------------------

const actionLabel = {
  business: ["Set up business profile", "Configurar el perfil del negocio"],
  workers: ["Add your workers", "Agregar a tus trabajadores"],
  review: ["Review and turn on", "Revisar y activar"],
} as const

type Icon = typeof Store01Icon
const willAppearIcons: Icon[] = [Calendar03Icon, Message01Icon, Alert02Icon, LeftToRightListBulletIcon]
const willAppear = [
  ["Your next payday", "The date the next check-in goes out, and how many people get it.", "Tu próximo día de pago", "La fecha en que sale el próximo check-in y cuántas personas lo reciben."],
  ["Who answered", "How many of your crew replied, by location.", "Quién respondió", "Cuántos de tu cuadrilla respondieron, por lugar."],
  ["Concerns, each with a next step", "What needs attention and what to do about it, in plain words.", "Inquietudes, cada una con un siguiente paso", "Lo que necesita atención y qué hacer, en palabras sencillas."],
  ["Your record", "Every check-in, reply and note, dated and kept as it was. Nothing in it can be changed.", "Tu registro", "Cada check-in, respuesta y nota, con fecha y tal como quedó. Nada en él se puede cambiar."],
]

function FirstVisit({ state }: { state: State }) {
  const { profile, profileSaved, workers } = state
  const t = useT()
  const step = nextStep(state)
  // a later business still in setup offers a way back out instead of the sample
  const org = useOrg()
  const settingUp = businessList(org, state).length > 1 && !state.live
  const people = t(plural(workers.length, "person", "people"), plural(workers.length, "persona", "personas"))
  const rosterTone: Tone = !workers.length ? "todo" : rosterReady(state) ? "done" : "attention"
  const rosterStatus = !workers.length
    ? t("Not started", "Sin empezar")
    : rosterReady(state)
      ? people
      : t(`${people}, some need attention`, `${people}, algunas necesitan atención`)

  return (
    <>
      {/* the same living blue band the dashboard opens on */}
      <div className="fs-band-blue">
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
            // white on the blue band, so the one action stands out from the mesh
            className="mt-8 bg-white text-primary hover:bg-white/90 max-sm:w-full"
            nativeButton={false}
            render={<Link href={stepHref(step)} />}
          >
            {t(actionLabel[step][0], actionLabel[step][1])}
          </Button>
          {settingUp ? (
            <Button
              variant="ghost"
              size="sm"
              className="mt-6 text-[var(--muted-foreground)] hover:text-foreground"
              onClick={() => removeBusiness(org.active)}
            >
              {t("Remove this business", "Quitar este negocio")}
            </Button>
          ) : (
            <>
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
              </>
          )}
        </div>
      </div>

      <main className="fs-wrap grid gap-x-16 gap-y-14 py-12 sm:py-16 lg:grid-cols-2">
        <section aria-labelledby="setup-steps">
          <h2 id="setup-steps" className="type-row">
            {t("Get started", "Para empezar")}
          </h2>
          <ul className="mt-5 overflow-hidden rounded-xl bg-white shadow-[var(--shadow-soft)]">
            <StepRow
              href="/app/setup/business"
              title={t("Business profile", "Perfil del negocio")}
              detail={t("Your locations, payday schedule and who hears about concerns.", "Tus lugares, el calendario de pago y quién recibe las inquietudes.")}
              status={profileSaved ? profile.name : t("Not started", "Sin empezar")}
              tone={profileSaved ? "done" : "todo"}
              icon={Store01Icon}
            />
            <StepRow
              href={profileSaved ? "/app/setup/workers" : undefined}
              title={t("Roster", "Lista de trabajadores")}
              detail={t("Upload a spreadsheet or add people one at a time.", "Sube una hoja de cálculo o agrega a las personas una por una.")}
              status={rosterStatus}
              tone={rosterTone}
              icon={UserGroupIcon}
            />
          </ul>
        </section>

        <section aria-labelledby="will-appear">
          <h2 id="will-appear" className="type-row">
            {t("What will appear here", "Lo que aparecerá aquí")}
          </h2>
          <dl className="mt-5 overflow-hidden rounded-xl bg-white shadow-[var(--shadow-soft)]">
            {willAppear.map(([title, detail, titleEs, detailEs], i) => (
              <div key={title} className="flex gap-4 border-t px-5 py-4 first:border-t-0">
                <IconTile icon={willAppearIcons[i]} />
                <div className="min-w-0">
                  <dt className="type-label">{t(title, titleEs)}</dt>
                  <dd className="type-small mt-0.5 text-muted-foreground">{t(detail, detailEs)}</dd>
                </div>
              </div>
            ))}
          </dl>
        </section>
      </main>
    </>
  )
}

type Tone = "todo" | "done" | "attention"

/** A small rounded tile in the message-bubble grey, as on the dashboard tabs. */
function IconTile({ icon }: { icon: Icon }) {
  return (
    <span
      aria-hidden
      className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--paper-2)] text-muted-foreground"
    >
      <HugeiconsIcon icon={icon} strokeWidth={1.75} className="size-4" />
    </span>
  )
}

function StepRow({
  href,
  title,
  detail,
  status,
  tone,
  icon,
}: {
  href?: string
  title: string
  detail: string
  status: string
  tone: Tone
  icon: Icon
}) {
  const chip = cn(
    "max-w-40 truncate rounded-[4px] px-1.5 py-0.5 text-xs",
    tone === "done" && "bg-success/12 text-success",
    tone === "attention" && "bg-warning/14 text-warning",
    tone === "todo" && "bg-[var(--paper-2)] text-muted-foreground"
  )
  const body = (
    <>
      <IconTile icon={icon} />
      <span className="min-w-0 flex-1">
        <span className="type-label block">{title}</span>
        <span className="type-small mt-0.5 block text-muted-foreground">{detail}</span>
        {/* on a phone the status sits under the text, so the text keeps its width */}
        <span className={cn(chip, "mt-2 inline-block sm:hidden")}>{status}</span>
      </span>
      <span className={cn(chip, "shrink-0 max-sm:hidden")}>{status}</span>
      {/* a step that can't be opened yet keeps its chevron, faded */}
      <HugeiconsIcon
        icon={ArrowRight01Icon}
        strokeWidth={2}
        className={
          href
            ? "size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
            : "size-4 shrink-0 text-muted-foreground opacity-50"
        }
        aria-hidden
      />
    </>
  )
  return (
    <li className="border-t first:border-t-0">
      {href ? (
        <Link
          href={href}
          className="group flex items-start gap-4 px-5 py-4 transition-colors hover:bg-foreground/[0.03] sm:items-center"
        >
          {body}
        </Link>
      ) : (
        <div
          aria-disabled
          className="flex items-start gap-4 px-5 py-4 sm:items-center"
        >
          {body}
        </div>
      )}
    </li>
  )
}
