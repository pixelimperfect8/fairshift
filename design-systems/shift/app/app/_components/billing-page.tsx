"use client"

// Billing and subscription management for an organization: current plan &
// metered usage overview, plan comparison with Monthly/Annual cadence, saved
// Stripe payment methods & billing details, and a ledger-style invoice history.
// Follows PRODUCT-RULES.md: sticky blue mesh band + pinned BandTabs, soft warm
// surfaces, collapsible invoice detail rows, EN/ES, dark mode and phone width.

import { useRef, useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Alert02Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  BankIcon,
  Building02Icon,
  Calendar03Icon,
  CheckmarkCircle02Icon,
  CreditCardIcon,
  DashboardSquare01Icon,
  Delete02Icon,
  Download01Icon,
  Invoice02Icon,
  LockIcon,
  PlusSignIcon,
  Shield01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { toast } from "@/components/ui/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

import { accessFor } from "../_lib/access"
import {
  billingOf,
  downloadInvoiceReceipt,
  estimateCents,
  formatMoney,
  methodLabel,
  paydaysPerCycleLabel,
  planById,
  PLANS,
  recommendedPlan,
  removePaymentMethod,
  setDefaultMethod,
  simulatePastDue,
  toggleCancelSubscription,
  updateBilling,
  type BillingCycle,
  type BillingState,
  type Invoice,
  type InvoiceStatus,
  type PlanId,
  type SubscriptionStatus,
} from "../_lib/billing"
import { formatDate, plural } from "../_lib/data"
import { useT } from "../_lib/i18n"
import { Link, useRouter } from "../_lib/nav"
import { usePrototype, type State } from "../_lib/store"
import { BandTabs, StickyBand, useCovered, type BandTab } from "./dashboard-shared"
import { PrototypeMark, PrototypeTip } from "./prototype-hint"

type Tab = "overview" | "plans" | "payment" | "invoices"

export function BillingPage() {
  const state = usePrototype()
  const access = accessFor(state)
  const billing = billingOf(state)
  const t = useT()
  const router = useRouter()
  const [tab, setTab] = useState<Tab>("overview")
  const [cancelDialog, setCancelDialog] = useState(false)
  const [enterpriseDialog, setEnterpriseDialog] = useState(false)
  const bandRef = useRef<HTMLDivElement>(null)
  const covered = useCovered(bandRef)

  const plan = planById(billing.planId)
  const workers = state.workers.length
  const estCents = estimateCents(
    billing.planId,
    billing.cycle,
    workers,
    state.profile.schedule,
    billing.discountPct
  )
  const failedInvoice = billing.invoices.find((i) => i.status === "failed" || i.status === "open")
  const orgName = state.profile.name || t("Your business", "Tu negocio")

  const primaryAction =
    access.canManageBilling && failedInvoice ? (
      <Button
        size="lg"
        className="bg-white text-primary hover:bg-white/90 max-sm:w-full"
        onClick={() => router.push(`/app/billing/pay?invoice=${failedInvoice.id}`)}
      >
        <HugeiconsIcon icon={CreditCardIcon} strokeWidth={2} data-icon="inline-start" />
        {t("Make a payment", "Hacer un pago")}
      </Button>
    ) : null

  const pinnedAction =
    access.canManageBilling && failedInvoice ? (
      <Button onClick={() => router.push(`/app/billing/pay?invoice=${failedInvoice.id}`)}>
        <HugeiconsIcon icon={CreditCardIcon} strokeWidth={2} data-icon="inline-start" />
        {t("Make a payment", "Hacer un pago")}
      </Button>
    ) : null

  const tabs: BandTab<Tab>[] = [
    {
      value: "overview",
      label: t("Overview", "Resumen"),
      icon: DashboardSquare01Icon,
    },
    {
      value: "plans",
      label: t("Plans", "Planes"),
      icon: Building02Icon,
      count: PLANS.length,
    },
    {
      value: "payment",
      label: t("Payment", "Pago"),
      icon: CreditCardIcon,
      count: billing.methods.length || undefined,
    },
    {
      value: "invoices",
      label: t("Invoices", "Facturas"),
      icon: Invoice02Icon,
      count: billing.invoices.length || undefined,
      tone: failedInvoice ? "warning" : undefined,
    },
  ]

  return (
    <>
      <StickyBand>
        <div className="fs-wrap py-12 sm:py-16">
          <p className="flex flex-wrap items-center gap-x-1.5 type-small text-muted-foreground">
            <Link
              href="/app"
              aria-label={t(`${orgName}, back to the dashboard`, `${orgName}, volver al panel`)}
              className="-ml-1 inline-flex items-center gap-1 rounded-sm px-1 transition-colors hover:text-foreground"
            >
              <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} aria-hidden className="size-3.5" />
              {orgName}
            </Link>
            <span aria-hidden>/</span>
            <span>{t("Billing and plan", "Facturación y plan")}</span>
          </p>
          <h1 className="type-heading mt-3 max-w-[44rem]">
            {t(plan.name[0], plan.name[1])}{" "}
            <span className="dim">
              {billing.status === "trialing"
                ? t("· 14-day trial.", "· prueba de 14 días.")
                : billing.status === "past_due"
                  ? t("· Payment needed.", "· Pago pendiente.")
                  : billing.cancelAtPeriodEnd
                    ? t("· Ends soon.", "· Termina pronto.")
                    : t("· Active.", "· Activo.")}
            </span>
          </h1>
          <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span>
              {t(
                plural(workers, "active worker", "active workers"),
                plural(workers, "trabajador activo", "trabajadores activos")
              )}
            </span>
            <span aria-hidden>·</span>
            <span>
              {billing.planId === "enterprise"
                ? t("Custom volume billing", "Facturación por volumen")
                : `${formatMoney(estCents)} / ${
                    billing.cycle === "annual" ? t("yr", "año") : t("mo", "mes")
                  }`}
            </span>
            <span aria-hidden>·</span>
            <span>
              {billing.status === "trialing" && billing.trialEndsOn
                ? t(
                    `Trial ends ${formatDate(billing.trialEndsOn)}`,
                    `La prueba termina el ${formatDate(billing.trialEndsOn)}`
                  )
                : t(
                    `Next bill ${formatDate(billing.currentPeriodEnd)}`,
                    `Próximo cobro ${formatDate(billing.currentPeriodEnd)}`
                  )}
            </span>
          </p>
          {primaryAction && (
            <div ref={bandRef} className="mt-8 w-fit max-sm:w-full">
              {primaryAction}
            </div>
          )}
        </div>
      </StickyBand>

      <BandTabs
        tabs={tabs}
        value={tab}
        onChange={setTab}
        label={t("Billing sections", "Secciones de facturación")}
        actions={pinnedAction}
        actionsVisible={covered}
      />

      <main className="fs-wrap grid grid-cols-[minmax(0,1fr)] gap-12 py-12 sm:py-16">
        {!access.canManageBilling && (
          <div className="mb-8 flex items-start gap-3 rounded-lg bg-[var(--paper-soft)] p-4 text-sm">
            <HugeiconsIcon icon={LockIcon} strokeWidth={1.75} aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <p className="text-muted-foreground">
              {t(
                "Only owners and office admins can change the plan or payment methods. You can still view the organization's subscription status.",
                "Solo los dueños y administradores pueden cambiar el plan o los métodos de pago. Aún puedes ver el estado de la suscripción."
              )}
            </p>
          </div>
        )}

        {tab === "overview" && (
          <OverviewTab
            state={state}
            billing={billing}
            estCents={estCents}
            canManage={access.canManageBilling}
            failedInvoice={failedInvoice}
            onSwitchTab={setTab}
            onAskCancel={() => setCancelDialog(true)}
            onResume={() => {
              toggleCancelSubscription()
              toast.add({
                type: "success",
                title: t("Subscription resumed", "Suscripción reanudada"),
                description: t(
                  "Your plan will continue automatically on your next billing date.",
                  "Tu plan continuará automáticamente en la próxima fecha de cobro."
                ),
              })
            }}
          />
        )}

        {tab === "plans" && (
          <PlansTab
            state={state}
            billing={billing}
            canManage={access.canManageBilling}
            onContactEnterprise={() => setEnterpriseDialog(true)}
          />
        )}

        {tab === "payment" && (
          <PaymentTab
            state={state}
            billing={billing}
            canManage={access.canManageBilling}
          />
        )}

        {tab === "invoices" && (
          <InvoicesTab
            state={state}
            billing={billing}
            canManage={access.canManageBilling}
          />
        )}
      </main>

      {/* Cancel confirmation dialog */}
      <Dialog open={cancelDialog} onOpenChange={setCancelDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Cancel subscription at period end?", "¿Cancelar suscripción al final del período?")}</DialogTitle>
            <DialogDescription>
              {t(
                `Check-ins stay active through ${formatDate(billing.currentPeriodEnd)}. Your dated record remains exportable and read-only afterward.`,
                `Los check-ins siguen activos hasta el ${formatDate(billing.currentPeriodEnd)}. Tu registro fechado seguirá disponible para exportar después.`
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelDialog(false)}>
              {t("Keep plan", "Mantener plan")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                toggleCancelSubscription()
                setCancelDialog(false)
                toast.add({
                  title: t("Cancellation scheduled", "Cancelación programada"),
                  description: t(
                    `Your plan ends on ${formatDate(billing.currentPeriodEnd)}. You can resume any time before then.`,
                    `Tu plan termina el ${formatDate(billing.currentPeriodEnd)}. Puedes reanudarlo antes de esa fecha.`
                  ),
                })
              }}
            >
              {t("Cancel at period end", "Cancelar al final del período")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Enterprise / volume dialog */}
      <Dialog open={enterpriseDialog} onOpenChange={setEnterpriseDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Large & public volume pricing", "Tarifa por volumen grande y público")}</DialogTitle>
            <DialogDescription>
              {t(
                "For 250+ workers, multi-site rollouts, or Net-30 ACH invoicing, we set up a custom Stripe invoice schedule for your organization.",
                "Para más de 250 trabajadores, varias sedes o facturación Net-30 por ACH, configuramos un calendario de facturas Stripe a medida."
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-sm">
            <div className="rounded-lg bg-[var(--paper-soft)] p-3.5">
              <p className="font-medium">{t("What's included", "Qué incluye")}</p>
              <ul className="mt-2 space-y-1.5 text-muted-foreground">
                <li>· {t("Volume per-worker rate below $2.83 / payday", "Tarifa por volumen menor a $2.83 / día de pago")}</li>
                <li>· {t("Annual or quarterly ACH / PO invoicing via Stripe", "Facturación anual o trimestral por ACH / OC vía Stripe")}</li>
                <li>· {t("Dedicated Spanish & English crew onboarding", "Implementación dedicada en español e inglés")}</li>
              </ul>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEnterpriseDialog(false)}>
              {t("Close", "Cerrar")}
            </Button>
            <Button
              onClick={() => {
                setEnterpriseDialog(false)
                toast.add({
                  type: "success",
                  title: t("Request noted", "Solicitud registrada"),
                  description: t(
                    "Reach us directly at hello@fairshift.io and we'll send a custom Stripe quote.",
                    "Escríbenos a hello@fairshift.io y te enviaremos una cotización Stripe a medida."
                  ),
                })
              }}
            >
              {t("Request volume quote", "Solicitar cotización")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

// ---- Overview tab --------------------------------------------------------------

function OverviewTab({
  state,
  billing,
  estCents,
  canManage,
  failedInvoice,
  onSwitchTab,
  onAskCancel,
  onResume,
}: {
  state: State
  billing: BillingState
  estCents: number
  canManage: boolean
  failedInvoice?: Invoice
  onSwitchTab: (tab: Tab) => void
  onAskCancel: () => void
  onResume: () => void
}) {
  const t = useT()
  const router = useRouter()
  const plan = planById(billing.planId)
  const workers = state.workers.length
  const defaultMethod = billing.methods.find((m) => m.isDefault)
  const paydayNote = paydaysPerCycleLabel(state.profile.schedule)

  return (
    <div className="space-y-8">
      {/* Past-due recovery banner */}
      {failedInvoice && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-amber-500/12 p-5 text-sm"
        >
          <div className="flex items-start gap-3">
            <HugeiconsIcon
              icon={Alert02Icon}
              strokeWidth={1.75}
              aria-hidden
              className="mt-0.5 size-5 shrink-0 text-amber-700 dark:text-amber-400"
            />
            <div>
              <p className="font-medium text-foreground">
                {t(
                  `Payment failed on invoice ${failedInvoice.number} (${formatMoney(failedInvoice.amountCents)})`,
                  `Falló el pago de la factura ${failedInvoice.number} (${formatMoney(failedInvoice.amountCents)})`
                )}
              </p>
              <p className="mt-1 text-muted-foreground">
                {t(
                  "Update your payment method or pay now so payday check-ins continue without interruption.",
                  "Actualiza tu método de pago o paga ahora para que los check-ins sigan sin interrupción."
                )}
              </p>
            </div>
          </div>
          {canManage && (
            <Button onClick={() => router.push(`/app/billing/pay?invoice=${failedInvoice.id}`)}>
              {t("Pay open invoice", "Pagar factura pendiente")}
            </Button>
          )}
        </div>
      )}

      {/* Cancel scheduled notice */}
      {billing.cancelAtPeriodEnd && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[var(--paper-soft)] p-5 text-sm">
          <div>
            <p className="font-medium">
              {t(
                `Subscription ends on ${formatDate(billing.currentPeriodEnd)}`,
                `La suscripción termina el ${formatDate(billing.currentPeriodEnd)}`
              )}
            </p>
            <p className="mt-1 text-muted-foreground">
              {t(
                "You won't be billed again unless you resume before that date.",
                "No se te volverá a cobrar a menos que reanudes antes de esa fecha."
              )}
            </p>
          </div>
          {canManage && (
            <Button variant="outline" onClick={onResume}>
              {t("Resume subscription", "Reanudar suscripción")}
            </Button>
          )}
        </div>
      )}

      {/* Summary grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Current membership card */}
        <section
          className="rounded-xl bg-[var(--paper)] p-6 lg:col-span-7"
          style={{ boxShadow: "var(--shadow-soft)" }}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t("Current membership", "Membresía actual")}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2.5">
                <h2 className="text-2xl font-semibold tracking-tight">
                  {t(plan.name[0], plan.name[1])}
                </h2>
                <StatusChip status={billing.status} cancelAtPeriodEnd={billing.cancelAtPeriodEnd} />
              </div>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {t(plan.range[0], plan.range[1])} ·{" "}
                {billing.cycle === "annual"
                  ? t("Billed annually (2 months free)", "Facturación anual (2 meses gratis)")
                  : t("Billed monthly via Stripe", "Facturación mensual vía Stripe")}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-2xl font-semibold tracking-tight tabular-nums">
                {billing.planId === "enterprise" ? t("Custom", "A medida") : formatMoney(estCents)}
              </p>
              <p className="text-xs text-muted-foreground">
                {billing.cycle === "annual" ? t("estimated / year", "estimado / año") : t("estimated / month", "estimado / mes")}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-4 border-t border-foreground/[0.08] pt-5 sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted-foreground">{t("Active roster", "Lista activa")}</p>
              <p className="mt-1 text-base font-medium tabular-nums">
                {t(plural(workers, "worker", "workers"), plural(workers, "trabajador", "trabajadores"))}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{t("Payday cadence", "Frecuencia de pago")}</p>
              <p className="mt-1 text-base font-medium">{t(paydayNote[0], paydayNote[1])}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">
                {billing.status === "trialing"
                  ? t("Trial ends", "Fin de prueba")
                  : t("Current cycle", "Ciclo actual")}
              </p>
              <p className="mt-1 text-base font-medium">
                {billing.status === "trialing" && billing.trialEndsOn
                  ? formatDate(billing.trialEndsOn)
                  : formatDate(billing.currentPeriodEnd)}
              </p>
            </div>
          </div>

          {billing.promoCode && billing.discountPct ? (
            <div className="mt-4 inline-flex items-center gap-2 rounded-md bg-[#4d7c0f]/10 px-2.5 py-1 text-xs font-medium text-[#4d7c0f]">
              <HugeiconsIcon icon={Tick02Icon} strokeWidth={2} aria-hidden className="size-3.5" />
              {t(
                `Promo ${billing.promoCode} active (${billing.discountPct}% off)`,
                `Código ${billing.promoCode} activo (${billing.discountPct}% de descuento)`
              )}
            </div>
          ) : null}

          {canManage && (
            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-foreground/[0.08] pt-5">
              <Button variant="outline" onClick={() => onSwitchTab("plans")}>
                {t("Compare & switch plans", "Comparar y cambiar plan")}
              </Button>
              {!billing.cancelAtPeriodEnd && billing.status !== "canceled" && (
                <Button
                  variant="ghost"
                  className="text-muted-foreground hover:text-destructive"
                  onClick={onAskCancel}
                >
                  {t("Cancel subscription", "Cancelar suscripción")}
                </Button>
              )}
            </div>
          )}
        </section>

        {/* Payment method & Stripe account card */}
        <section
          className="flex flex-col justify-between rounded-xl bg-[var(--paper)] p-6 lg:col-span-5"
          style={{ boxShadow: "var(--shadow-soft)" }}
        >
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("Payment method", "Método de pago")}
            </p>
            {defaultMethod ? (
              <div className="mt-4 flex items-center gap-3 rounded-lg bg-[var(--paper-soft)] p-3.5">
                <div className="grid size-10 shrink-0 place-items-center rounded-md bg-[var(--paper)] text-primary">
                  <HugeiconsIcon
                    icon={defaultMethod.kind === "card" ? CreditCardIcon : BankIcon}
                    strokeWidth={1.75}
                    aria-hidden
                    className="size-5"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{methodLabel(defaultMethod)}</p>
                  <p className="text-xs text-muted-foreground">
                    {defaultMethod.kind === "card"
                      ? t(
                          `Expires ${defaultMethod.expMonth}/${defaultMethod.expYear}`,
                          `Vence ${defaultMethod.expMonth}/${defaultMethod.expYear}`
                        )
                      : t("US bank account · ACH auto-pay", "Cuenta bancaria EE. UU. · ACH")}
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-lg bg-[var(--paper-soft)] p-4 text-sm text-muted-foreground">
                {t(
                  "No card or bank account on file yet. Add one before your trial ends to keep payday check-ins running.",
                  "Aún no hay tarjeta ni cuenta bancaria registrada. Agrega una antes de que termine la prueba."
                )}
              </div>
            )}

            <dl className="mt-5 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">{t("Billing email", "Correo de facturación")}</dt>
                <dd className="truncate font-medium">
                  {billing.billingEmail || state.profile.contactEmail || "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">{t("Stripe customer", "Cliente Stripe")}</dt>
                <dd className="font-mono text-xs text-muted-foreground">{billing.stripeCustomerId}</dd>
              </div>
            </dl>
          </div>

          {canManage && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-foreground/[0.08] pt-5">
              <Button
                variant="outline"
                onClick={() => onSwitchTab("payment")}
              >
                {t("Manage payment", "Administrar pago")}
              </Button>
              <PrototypeTip
                text={t(
                  "Prototype only: creates a failed invoice so you can preview the past-due recovery flow.",
                  "Solo en prototipo: crea una factura fallida para probar la recuperación de pago."
                )}
              >
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 text-xs text-muted-foreground"
                  onClick={() => {
                    simulatePastDue()
                    toast.add({
                      title: t("Simulated failed payment", "Pago fallido simulado"),
                      description: t(
                        "An open invoice was added so you can test the recovery checkout.",
                        "Se agregó una factura pendiente para probar el flujo de pago."
                      ),
                    })
                  }}
                >
                  <PrototypeMark />
                  {t("Simulate past due", "Simular pago fallido")}
                </Button>
              </PrototypeTip>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

// ---- Plans tab -----------------------------------------------------------------

function PlansTab({
  state,
  billing,
  canManage,
  onContactEnterprise,
}: {
  state: State
  billing: BillingState
  canManage: boolean
  onContactEnterprise: () => void
}) {
  const t = useT()
  const router = useRouter()
  const [cycle, setCycle] = useState<BillingCycle>(billing.cycle)
  const workers = state.workers.length
  const rec = recommendedPlan(workers)

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold tracking-tight">
          {t("Choose the plan that fits your crew", "Elige el plan para tu cuadrilla")}
        </h2>

        {/* Monthly / Annual switch */}
        <div
          role="group"
          aria-label={t("Billing cycle", "Ciclo de facturación")}
          className="inline-flex items-center rounded-lg bg-[var(--paper-2)] p-1 text-sm"
        >
          {(["monthly", "annual"] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cycle === c}
              onClick={() => setCycle(c)}
              className={cn(
                "rounded-md px-3.5 py-1.5 font-medium transition-colors",
                cycle === c
                  ? "bg-[var(--paper)] text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {c === "monthly" ? t("Monthly", "Mensual") : t("Annual · save 2 mo", "Anual · ahorra 2 meses")}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {PLANS.map((p) => {
          const isCurrent = billing.planId === p.id && billing.cycle === cycle
          const isRec = rec === p.id
          const est = estimateCents(p.id, cycle, workers, state.profile.schedule)
          return (
            <div
              key={p.id}
              className={cn(
                "flex flex-col justify-between rounded-xl bg-[var(--paper)] p-6 transition-shadow",
                isRec && "ring-2 ring-primary/80"
              )}
              style={{ boxShadow: "var(--shadow-soft)" }}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-semibold">{t(p.name[0], p.name[1])}</h3>
                  {isCurrent ? (
                    <span className="rounded-full bg-[#4d7c0f]/12 px-2.5 py-0.5 text-xs font-medium text-[#4d7c0f]">
                      {t("Current", "Actual")}
                    </span>
                  ) : isRec ? (
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                      {t("Recommended", "Recomendado")}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{t(p.range[0], p.range[1])}</p>

                <div className="mt-5 flex items-baseline gap-1.5">
                  <span className="text-3xl font-semibold tracking-tight tabular-nums">
                    {p.id === "small" && cycle === "annual"
                      ? "$490"
                      : t(p.priceLabel[0], p.priceLabel[1])}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {p.id === "small" && cycle === "annual"
                      ? t("per year, flat", "al año, tarifa fija")
                      : t(p.unitLabel[0], p.unitLabel[1])}
                  </span>
                </div>

                {p.id !== "enterprise" && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {t(
                      `Est. ${formatMoney(est)} / ${cycle === "annual" ? "year" : "month"} for your roster`,
                      `Est. ${formatMoney(est)} / ${cycle === "annual" ? "año" : "mes"} para tu lista`
                    )}
                  </p>
                )}

                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                  {t(p.summary[0], p.summary[1])}
                </p>

                <ul className="mt-5 space-y-2.5 border-t border-foreground/[0.08] pt-5 text-sm">
                  {p.features.map(([en, es]) => (
                    <li key={en} className="flex items-start gap-2">
                      <HugeiconsIcon
                        icon={Tick02Icon}
                        strokeWidth={2}
                        aria-hidden
                        className="mt-0.5 size-4 shrink-0 text-primary"
                      />
                      <span>{t(en, es)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 pt-2">
                {p.id === "enterprise" ? (
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={!canManage}
                    onClick={onContactEnterprise}
                  >
                    {t("Request volume invoice", "Solicitar factura por volumen")}
                  </Button>
                ) : isCurrent ? (
                  <Button variant="outline" className="w-full" disabled>
                    {t("Current plan", "Plan actual")}
                  </Button>
                ) : (
                  <Button
                    variant={isRec ? "default" : "outline"}
                    className="w-full"
                    disabled={!canManage}
                    onClick={() => router.push(`/app/billing/pay?plan=${p.id}&cycle=${cycle}`)}
                  >
                    {t("Continue to payment", "Continuar al pago")}
                    <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} aria-hidden className="size-4" />
                  </Button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ---- Payment tab ---------------------------------------------------------------

function PaymentTab({
  state,
  billing,
  canManage,
}: {
  state: State
  billing: BillingState
  canManage: boolean
}) {
  const t = useT()
  const router = useRouter()
  const [billingName, setBillingName] = useState(billing.billingName || state.profile.name || "")
  const [billingEmail, setBillingEmail] = useState(billing.billingEmail || state.profile.contactEmail || "")
  const [taxId, setTaxId] = useState(billing.taxId ?? "")

  const saveDetails = (e: React.FormEvent) => {
    e.preventDefault()
    updateBilling((b) => ({
      ...b,
      billingName: billingName.trim(),
      billingEmail: billingEmail.trim(),
      taxId: taxId.trim() || undefined,
    }))
    toast.add({
      type: "success",
      title: t("Billing details saved", "Datos de facturación guardados"),
      description: t(
        "Receipts and Stripe invoices will use these details.",
        "Los recibos y facturas de Stripe usarán estos datos."
      ),
    })
  }

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      {/* Saved Stripe methods */}
      <section className="space-y-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{t("Payment methods", "Métodos de pago")}</h2>
          {canManage && (
            <Button
              size="sm"
              onClick={() => router.push(`/app/billing/pay?plan=${billing.planId}&cycle=${billing.cycle}`)}
            >
              <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} aria-hidden className="size-4" />
              {t("Add method", "Agregar método")}
            </Button>
          )}
        </div>

        {billing.methods.length === 0 ? (
          <div className="rounded-xl bg-[var(--paper-soft)] p-6 text-sm text-muted-foreground">
            {t(
              "No card or ACH bank account saved yet.",
              "Aún no hay tarjeta ni cuenta bancaria ACH guardada."
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {billing.methods.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[var(--paper)] p-4"
                style={{ boxShadow: "var(--shadow-soft)" }}
              >
                <div className="flex items-center gap-3.5">
                  <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-[var(--paper-2)] text-primary">
                    <HugeiconsIcon
                      icon={m.kind === "card" ? CreditCardIcon : BankIcon}
                      strokeWidth={1.75}
                      aria-hidden
                      className="size-5"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{methodLabel(m)}</p>
                      {m.isDefault && (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[0.7rem] font-medium text-primary">
                          {t("Default", "Principal")}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {m.kind === "card"
                        ? `${m.holder} · ${t("Exp", "Vence")} ${m.expMonth}/${m.expYear}`
                        : `${m.holder} · ${t("US bank ACH", "Cuenta bancaria ACH")}`}
                    </p>
                  </div>
                </div>

                {canManage && (
                  <div className="flex items-center gap-2">
                    {!m.isDefault && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setDefaultMethod(m.id)
                          toast.add({
                            type: "success",
                            title: t("Default payment updated", "Método principal actualizado"),
                          })
                        }}
                      >
                        {t("Make default", "Hacer principal")}
                      </Button>
                    )}
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t("Remove payment method", "Quitar método de pago")}
                            onClick={() => {
                              removePaymentMethod(m.id)
                              toast.add({
                                title: t("Payment method removed", "Método de pago eliminado"),
                              })
                            }}
                          />
                        }
                      >
                        <HugeiconsIcon icon={Delete02Icon} strokeWidth={1.75} aria-hidden className="size-4 text-muted-foreground" />
                      </TooltipTrigger>
                      <TooltipContent>{t("Remove", "Eliminar")}</TooltipContent>
                    </Tooltip>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Billing details form */}
      <section
        className="rounded-xl bg-[var(--paper)] p-6 lg:col-span-5"
        style={{ boxShadow: "var(--shadow-soft)" }}
      >
        <h2 className="text-lg font-semibold">{t("Billing details", "Datos de facturación")}</h2>

        <form onSubmit={saveDetails} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="bill-name">{t("Legal business name", "Nombre legal del negocio")}</Label>
            <Input
              id="bill-name"
              value={billingName}
              onChange={(e) => setBillingName(e.target.value)}
              disabled={!canManage}
              placeholder="Lindero Verde Farms LLC"
              className="bg-field"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bill-email">{t("Receipt email", "Correo para recibos")}</Label>
            <Input
              id="bill-email"
              type="email"
              value={billingEmail}
              onChange={(e) => setBillingEmail(e.target.value)}
              disabled={!canManage}
              placeholder="ap@company.com"
              className="bg-field"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bill-tax">
              {t("Tax ID / EIN", "ID fiscal / EIN")}{" "}
              <span className="font-normal text-muted-foreground">({t("optional", "opcional")})</span>
            </Label>
            <Input
              id="bill-tax"
              value={taxId}
              onChange={(e) => setTaxId(e.target.value)}
              disabled={!canManage}
              placeholder="XX-XXXXXXX"
              className="bg-field"
            />
          </div>
          {canManage && (
            <Button type="submit" className="w-full sm:w-auto">
              {t("Save billing details", "Guardar datos")}
            </Button>
          )}
        </form>
      </section>
    </div>
  )
}

// ---- Invoices tab --------------------------------------------------------------

function InvoicesTab({
  state,
  billing,
  canManage,
}: {
  state: State
  billing: BillingState
  canManage: boolean
}) {
  const t = useT()
  const router = useRouter()
  const [openId, setOpenId] = useState<string | null>(billing.invoices[0]?.id ?? null)

  if (billing.invoices.length === 0) {
    return (
      <div className="rounded-xl bg-[var(--paper-soft)] p-8 text-center">
        <HugeiconsIcon icon={Invoice02Icon} strokeWidth={1.5} aria-hidden className="mx-auto size-8 text-muted-foreground" />
        <p className="mt-3 font-medium">{t("No invoices yet", "Aún no hay facturas")}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {t(
            "Your first invoice will appear here when your trial converts or when you complete checkout.",
            "Tu primera factura aparecerá aquí al terminar la prueba o completar el pago."
          )}
        </p>
      </div>
    )
  }

  return (
    <div className="min-w-0 rounded-xl border bg-background" style={{ overflowX: "clip" }}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("Invoice", "Factura")}</TableHead>
            <TableHead>{t("Date", "Fecha")}</TableHead>
            <TableHead className="max-md:hidden">{t("Period", "Período")}</TableHead>
            <TableHead className="text-right">{t("Amount", "Monto")}</TableHead>
            <TableHead>{t("Status", "Estado")}</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {billing.invoices.map((inv) => {
            const expanded = openId === inv.id
            const plan = planById(inv.planId)
            return (
              <InvoiceRow
                key={inv.id}
                inv={inv}
                planName={t(plan.name[0], plan.name[1])}
                expanded={expanded}
                canManage={canManage}
                orgName={state.profile.name}
                onToggle={() => setOpenId(expanded ? null : inv.id)}
                onPay={() => router.push(`/app/billing/pay?invoice=${inv.id}`)}
              />
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

function InvoiceRow({
  inv,
  planName,
  expanded,
  canManage,
  orgName,
  onToggle,
  onPay,
}: {
  inv: Invoice
  planName: string
  expanded: boolean
  canManage: boolean
  orgName: string
  onToggle: () => void
  onPay: () => void
}) {
  const t = useT()
  return (
    <>
      <TableRow className="cursor-pointer" onClick={onToggle}>
        <TableCell className="font-mono text-xs font-medium">{inv.number}</TableCell>
        <TableCell>{formatDate(inv.date)}</TableCell>
        <TableCell className="text-muted-foreground max-md:hidden">
          {formatDate(inv.periodStart)} – {formatDate(inv.periodEnd)}
        </TableCell>
        <TableCell className="text-right font-medium tabular-nums">
          {formatMoney(inv.amountCents)}
        </TableCell>
        <TableCell>
          <InvoiceChip status={inv.status} />
        </TableCell>
        <TableCell className="text-right">
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            strokeWidth={2}
            aria-hidden
            className={cn(
              "inline-block size-4 text-muted-foreground transition-transform duration-300",
              expanded && "rotate-180"
            )}
          />
        </TableCell>
      </TableRow>
      {expanded && (
        <TableRow className="bg-[var(--paper-soft)]/70 hover:bg-[var(--paper-soft)]/70">
          <TableCell colSpan={6} className="p-0 whitespace-normal">
            <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 text-sm">
              <div className="grid gap-x-8 gap-y-2 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-muted-foreground">{t("Plan", "Plan")}</p>
                  <p className="font-medium">{planName}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{t("Metered usage", "Uso medido")}</p>
                  <p className="font-medium">
                    {inv.workersBilled} {t("workers", "trabajadores")} · {inv.paydaysBilled}{" "}
                    {t("paydays", "pagos")}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{t("Payment method", "Método de pago")}</p>
                  <p className="font-medium">{inv.methodLabel}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {(inv.status === "failed" || inv.status === "open") && canManage && (
                  <Button size="sm" onClick={(e) => { e.stopPropagation(); onPay() }}>
                    {t("Pay now", "Pagar ahora")}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={(e) => {
                    e.stopPropagation()
                    downloadInvoiceReceipt(inv, orgName)
                  }}
                >
                  <HugeiconsIcon icon={Download01Icon} strokeWidth={1.75} aria-hidden className="size-4" />
                  {t("Receipt", "Recibo")}
                </Button>
              </div>
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  )
}

function StatusChip({
  status,
  cancelAtPeriodEnd,
}: {
  status: SubscriptionStatus
  cancelAtPeriodEnd: boolean
}) {
  const t = useT()
  if (cancelAtPeriodEnd) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300">
        {t("Cancels at period end", "Termina al fin del ciclo")}
      </span>
    )
  }
  const map: Record<SubscriptionStatus, { cls: string; label: [string, string] }> = {
    active: {
      cls: "bg-[#4d7c0f]/12 text-[#4d7c0f] dark:text-[#84cc16]",
      label: ["Active", "Activa"],
    },
    trialing: {
      cls: "bg-primary/10 text-primary",
      label: ["Free trial", "Prueba gratis"],
    },
    past_due: {
      cls: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
      label: ["Past due", "Pago vencido"],
    },
    canceled: {
      cls: "bg-foreground/10 text-muted-foreground",
      label: ["Canceled", "Cancelada"],
    },
  }
  const item = map[status]
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium", item.cls)}>
      {t(item.label[0], item.label[1])}
    </span>
  )
}

function InvoiceChip({ status }: { status: InvoiceStatus }) {
  const t = useT()
  const map: Record<InvoiceStatus, { cls: string; label: [string, string] }> = {
    paid: {
      cls: "bg-[#4d7c0f]/12 text-[#4d7c0f] dark:text-[#84cc16]",
      label: ["Paid", "Pagada"],
    },
    open: {
      cls: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
      label: ["Open", "Pendiente"],
    },
    failed: {
      cls: "bg-red-500/12 text-red-700 dark:text-red-400",
      label: ["Failed", "Fallida"],
    },
    void: {
      cls: "bg-foreground/10 text-muted-foreground",
      label: ["Void", "Anulada"],
    },
  }
  const item = map[status]
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", item.cls)}>
      {t(item.label[0], item.label[1])}
    </span>
  )
}
