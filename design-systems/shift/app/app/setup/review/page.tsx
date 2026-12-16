"use client"

import { useEffect, useState } from "react"
import { MessagesDialog, TextThread } from "../../_components/consent-ui"
import { inviteText, msgLang } from "../../_lib/messages"
import { Link } from "../../_lib/nav"
import { useRouter } from "../../_lib/nav"

import { Bubble, BubbleContent, BubbleGroup } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"

import {
  nextStep,
  SetupFrame,
  StepActions,
  stepHref,
} from "../../_components/shell"
import {
  firstName,
  formatDate,
  industries,
  labelOf,
  languageLabel,
  paydayText,
  plural,
  schedules,
  upcomingCustomDates,
} from "../../_lib/data"
import { useT } from "../../_lib/i18n"
import { billingOf, estimateCents, formatMoney, methodLabel, planById } from "../../_lib/billing"
import { ASK, ROTATION, topicName, type Topic } from "../../_lib/questions"
import { setState, useHydrated, usePrototype } from "../../_lib/store"

// how often each question goes out, from questionsFor in questions.ts
const QUESTION_PLAN: { topic: Topic; en: string; es: string }[] = [
  { topic: "breaks", en: "Every payday", es: "Cada día de pago" },
  { topic: "pay", en: "Every other payday", es: "Cada dos días de pago" },
  ...ROTATION.map((topic) => ({ topic, en: "In rotation", es: "En rotación" })),
]

const countBy = (values: string[]) => {
  const counts = new Map<string, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1])
}

export default function ReviewPage() {
  const router = useRouter()
  const hydrated = useHydrated()
  const state = usePrototype()
  const { profile, workers, live } = state
  const ready = nextStep(state) === "review"
  const t = useT()

  useEffect(() => {
    if (hydrated && !ready) router.replace(stepHref(nextStep(state)))
  }, [hydrated, ready, router, state])

  if (!ready) return null

  const payday = formatDate(profile.nextPayday)
  const custom = profile.schedule === "custom"
  const customDates = profile.customDates ?? []
  // the paydays after the next one, for a custom schedule
  const later = upcomingCustomDates(customDates).filter((d) => d !== profile.nextPayday)
  const SHOWN = 4
  const byLocation = countBy(workers.map((w) => w.location))
  const byLanguage = countBy(workers.map((w) => w.language))
  const billing = billingOf(state)
  const plan = planById(billing.planId)
  const estCents = estimateCents(billing.planId, billing.cycle, workers.length, profile.schedule, billing.discountPct)
  const defaultMethod = billing.methods.find((m) => m.isDefault)
  const nameFor = (language: string, fallback: string) =>
    firstName(workers.find((w) => w.language === language)?.name ?? "") || fallback

  const schedule = () => {
    setState((s) => ({ ...s, live: true }))
    toast.add({
      type: "success",
      title: live
        ? t("Changes saved", "Cambios guardados")
        : t("First check-in scheduled", "Primer check-in programado"),
      description: t(
        `${plural(workers.length, "invite goes", "invites go")} out now. Check-ins go to everyone who says yes, from ${payday}.`,
        `${plural(workers.length, "invitación sale", "invitaciones salen")} ahora. Los check-ins llegan a quienes digan que sí, desde el ${payday}.`
      ),
    })
    router.push("/app")
  }

  return (
    <SetupFrame
      current="review"
      bright={t("Review and turn on.", "Revisa y activa.")}
      dim={t(
        "Check the details, then schedule your first check-in.",
        "Revisa los datos y luego programa tu primer check-in."
      )}
    >
      <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-12">
          <Summary
            title={t("Business profile", "Perfil del negocio")}
            editLabel={t("Edit business profile", "Editar el perfil del negocio")}
            editHref="/app/setup/business"
          >
            <Row label={t("Business", "Negocio")} value={profile.name} />
            <Row label={t("Industry", "Industria")} value={labelOf(industries, profile.industry)} />
            <Row
              label={
                profile.locations.length === 1
                  ? t("Location", "Ubicación")
                  : t("Locations", "Ubicaciones")
              }
              value={profile.locations.map((l) => l.name).join(", ")}
            />
            <Row
              label={t("Payday schedule", "Calendario de pago")}
              value={
                custom
                  ? `${labelOf(schedules, profile.schedule)} · ${t(
                      plural(customDates.length, "date", "dates"),
                      plural(customDates.length, "fecha", "fechas")
                    )}`
                  : labelOf(schedules, profile.schedule)
              }
            />
            <Row label={t("Next payday", "Próximo día de pago")} value={payday} />
            {custom && later.length > 0 && (
              <Row
                label={t("Then", "Después")}
                value={
                  <>
                    {later.slice(0, SHOWN).map((d) => (
                      <span key={d} className="block">
                        {formatDate(d)}
                      </span>
                    ))}
                    {later.length > SHOWN && (
                      <span className="block text-muted-foreground">
                        {t(
                          `and ${plural(later.length - SHOWN, "more date", "more dates")}`,
                          `y ${plural(later.length - SHOWN, "fecha más", "fechas más")}`
                        )}
                      </span>
                    )}
                  </>
                }
              />
            )}
            <Row
              label={t("Concerns go to", "Las inquietudes van a")}
              value={
                <>
                  {profile.contactName}
                  <span className="block text-muted-foreground">
                    {profile.contactMobile} · {profile.contactEmail}
                  </span>
                </>
              }
            />
          </Summary>

          <Summary
            title={t("Roster", "Lista de trabajadores")}
            editLabel={t("Edit roster", "Editar la lista")}
            editHref="/app/setup/workers"
          >
            <Row
              label={t("On the roster", "En la lista")}
              value={t(
                plural(workers.length, "person", "people"),
                plural(workers.length, "persona", "personas")
              )}
            />
            <Row
              label={t("By location", "Por ubicación")}
              value={byLocation.map(([name, n]) => `${name}: ${n}`).join(", ")}
            />
            <Row
              label={t("By language", "Por idioma")}
              value={byLanguage.map(([name, n]) => `${languageLabel(name)}: ${n}`).join(", ")}
            />
          </Summary>

          <Summary
            title={t("Membership & billing", "Membresía y facturación")}
            editLabel={
              defaultMethod
                ? t("Manage billing", "Administrar facturación")
                : t("Add payment method", "Agregar método de pago")
            }
            editHref={defaultMethod ? "/app/billing" : `/app/billing/pay?plan=${billing.planId}&cycle=${billing.cycle}`}
          >
            <Row
              label={t("Plan", "Plan")}
              value={
                <>
                  {t(plan.name[0], plan.name[1])}{" "}
                  <span className="text-muted-foreground">
                    · {billing.planId === "enterprise" ? t("Custom volume", "Volumen a medida") : `${formatMoney(estCents)} / ${billing.cycle === "annual" ? t("yr", "año") : t("mo", "mes")}`}
                  </span>
                </>
              }
            />
            <Row
              label={t("Payment", "Pago")}
              value={
                defaultMethod
                  ? `${methodLabel(defaultMethod)} · ${t("via Stripe", "vía Stripe")}`
                  : t(
                      "14-day free trial — add a card or US bank (ACH) now or later via Stripe",
                      "Prueba gratis de 14 días — agrega tarjeta o cuenta ACH ahora o después vía Stripe"
                    )
              }
            />
          </Summary>
        </div>

        <section aria-labelledby="text-preview">
          <h2 id="text-preview" className="type-row">
            {t("The payday text", "El mensaje del día de pago")}
          </h2>
          <p className="type-small mt-2 text-muted-foreground">
            {t(
              `What your crew gets on ${payday}, each in their own language.`,
              `Lo que recibe tu cuadrilla el ${payday}, cada quien en su idioma.`
            )}
          </p>
          <Tabs defaultValue="en" className="mt-5 w-full">
            <TabsList>
              <TabsTrigger value="en">English</TabsTrigger>
              <TabsTrigger value="es">Español</TabsTrigger>
            </TabsList>
            {(["en", "es"] as const).map((lang) => (
              <TabsContent key={lang} value={lang}>
                <div className="mt-2 rounded-xl bg-[var(--paper-soft)] p-4 shadow-[var(--shadow-soft)]" lang={lang}>
                  <BubbleGroup>
                    {paydayText(
                      lang,
                      lang === "en" ? nameFor("English", "Dale") : nameFor("Spanish", "Rosa"),
                      profile.name
                    ).map((line) => (
                      <Bubble key={line} variant="muted" className="max-w-[92%]">
                        <BubbleContent>{line}</BubbleContent>
                      </Bubble>
                    ))}
                  </BubbleGroup>
                </div>
              </TabsContent>
            ))}
          </Tabs>
          <p className="type-small mt-4 text-muted-foreground">
            {t(
              "Three questions, about a minute. Answering is optional and separate from pay. Anyone can reply STOP to opt out.",
              "Tres preguntas, más o menos un minuto. Responder es opcional y no tiene que ver con el pago. Cualquiera puede responder STOP para dejar de recibir mensajes."
            )}
          </p>

          <h3 id="question-plan" className="type-label mt-10">
            {t("Which questions go out", "Qué preguntas se envían")}
          </h3>
          <p className="type-small mt-1 text-muted-foreground">
            {t(
              "Breaks every payday, pay every other payday, and the rest from the rotation, two at a time or one when pay is asked.",
              "Descansos cada día de pago, pago cada dos días de pago, y el resto de la rotación, dos a la vez o una cuando se pregunta por el pago."
            )}
          </p>
          <ul aria-labelledby="question-plan" className="mt-4 border-t">
            {QUESTION_PLAN.map(({ topic, en, es }) => (
              <li key={topic} className="border-b py-3">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="type-small">{topicName(topic)}</span>
                  <span className="type-small shrink-0 text-muted-foreground">{t(en, es)}</span>
                </div>
                <p className="type-small mt-0.5 text-muted-foreground">
                  {t(ASK[topic].en, ASK[topic].es)}
                </p>
              </li>
            ))}
          </ul>
          <InvitePreview />
        </section>
      </div>

      <StepActions
        back={{
          href: "/app/setup/workers",
          label: t("Back to roster", "Volver a la lista de trabajadores"),
        }}
      >
        <Button onClick={schedule}>
          {live
            ? t("Save and go to dashboard", "Guardar e ir al panel")
            : t("Schedule first check-in", "Programar el primer check-in")}
        </Button>
      </StepActions>
    </SetupFrame>
  )
}

/**
 * Before any check-in, each person gets an invite and says yes or no. The
 * invite as their phone shows it, and the pages its links open, for the first
 * person on the roster.
 */
function InvitePreview() {
  const t = useT()
  const state = usePrototype()
  const [open, setOpen] = useState(false)
  const worker = state.workers[0]
  if (!worker) return null
  const lang = msgLang(worker.language)
  return (
    <div className="mt-10 border-t pt-8">
      <h2 className="type-row">{t("First, an invite", "Primero, una invitación")}</h2>
      <p className="type-small mt-2 text-muted-foreground">
        {t(
          "When you turn check-ins on, each person gets this by text (and email, if you added one). Check-ins only go to people who say yes.",
          "Al activar los check-ins, cada persona recibe esto por mensaje de texto (y por correo, si lo agregaste). Los check-ins solo llegan a quienes dicen que sí."
        )}
      </p>
      <TextThread
        className="mt-5"
        lang={lang}
        lines={inviteText(lang, worker, state.profile.name).map((text) => ({ from: "fairshift", text }))}
      />
      <div className="mt-4 flex flex-col gap-2">
        <Button variant="outline" onClick={() => setOpen(true)}>
          {t(`Everything ${firstName(worker.name)} gets`, `Todo lo que recibe ${firstName(worker.name)}`)}
        </Button>
        <Button variant="outline" nativeButton={false} render={<Link href={`/app/optin?w=${worker.id}`} />}>
          {t("Preview the consent page", "Ver la página de consentimiento")}
        </Button>
        <Button variant="outline" nativeButton={false} render={<Link href={`/app/checkin?w=${worker.id}`} />}>
          {t("Preview the check-in page", "Ver la página del check-in")}
        </Button>
      </div>
      <MessagesDialog open={open} onOpenChange={setOpen} worker={worker} state={state} />
    </div>
  )
}

function Summary({
  title,
  editLabel,
  editHref,
  children,
}: {
  title: string
  editLabel: string
  editHref: string
  children: React.ReactNode
}) {
  const t = useT()
  return (
    <section>
      <div className="flex items-center justify-between gap-4">
        <h2 className="type-row">{title}</h2>
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href={editHref} />}
          aria-label={editLabel}
        >
          {t("Edit", "Editar")}
        </Button>
      </div>
      <dl className="mt-4 border-t">{children}</dl>
    </section>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-0.5 border-b py-3.5 sm:grid-cols-[11rem_minmax(0,1fr)]">
      <dt className="type-small text-muted-foreground">{label}</dt>
      <dd className="type-small break-words">{value}</dd>
    </div>
  )
}
