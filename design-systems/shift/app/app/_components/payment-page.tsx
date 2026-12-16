"use client"

// Dedicated Stripe payment & checkout screen (/app/billing/pay).
// Handles three real organization flows:
//   1. Starting or switching a FairShift membership (?plan=small|standard&cycle=monthly|annual)
//   2. Adding a Card or US Bank (ACH) payment method for automatic Stripe billing
//   3. Paying an open or failed invoice (?invoice=<id>)
//
// In production, replace the prototype card/ACH inputs with Stripe's
// <Elements stripe={stripePromise}><PaymentElement /></Elements> backed by a
// server-side SetupIntent / PaymentIntent using STRIPE_SECRET_KEY.

import { useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowLeft01Icon,
  BankIcon,
  CheckmarkCircle02Icon,
  CreditCardIcon,
  LockIcon,
  Shield01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { toast } from "@/components/ui/toast"

import { accessFor } from "../_lib/access"
import {
  billingOf,
  completeCheckout,
  detectCardBrand,
  estimateCents,
  formatMoney,
  paydaysPerCycleLabel,
  planById,
  PROMO_CODES,
  type BillingCycle,
  type PlanId,
} from "../_lib/billing"
import { formatDate, plural } from "../_lib/data"
import { useT } from "../_lib/i18n"
import { Link, useQuery, useRouter } from "../_lib/nav"
import { usePrototype } from "../_lib/store"
import { PrototypeMark, PrototypeTip } from "./prototype-hint"

function formatCardNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 16)
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ")
}

function formatExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4)
  if (digits.length <= 2) return digits
  return `${digits.slice(0, 2)}/${digits.slice(2)}`
}

export function PaymentPage() {
  const state = usePrototype()
  const access = accessFor(state)
  const billing = billingOf(state)
  const query = useQuery()
  const router = useRouter()
  const t = useT()

  const invoiceId = query.get("invoice") || undefined
  const targetInvoice = invoiceId ? billing.invoices.find((i) => i.id === invoiceId) : undefined

  const qPlan = query.get("plan")
  const initialPlan: PlanId =
    targetInvoice?.planId ??
    (qPlan === "small" || qPlan === "standard" ? qPlan : billing.planId === "enterprise" ? "standard" : billing.planId)
  const qCycle = query.get("cycle")
  const initialCycle: BillingCycle =
    qCycle === "annual" || qCycle === "monthly" ? qCycle : billing.cycle

  const [planId, setPlanId] = useState<PlanId>(initialPlan)
  const [cycle, setCycle] = useState<BillingCycle>(initialCycle)
  const [payKind, setPayKind] = useState<"card" | "ach">("card")

  // Card fields
  const [cardNumber, setCardNumber] = useState("")
  const [expiry, setExpiry] = useState("")
  const [cvc, setCvc] = useState("")
  const [zip, setZip] = useState("")
  const [holder, setHolder] = useState(state.profile.contactName || "")

  // ACH fields
  const [bankName, setBankName] = useState("Chase Business")
  const [routing, setRouting] = useState("")
  const [account, setAccount] = useState("")
  const [accountType, setAccountType] = useState<"checking" | "savings">("checking")

  // Billing contact & promo
  const [billingName, setBillingName] = useState(billing.billingName || state.profile.name || "")
  const [billingEmail, setBillingEmail] = useState(billing.billingEmail || state.profile.contactEmail || "")
  const [promoInput, setPromoInput] = useState(billing.promoCode ?? "")
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; pct: number } | null>(
    billing.promoCode && billing.discountPct
      ? { code: billing.promoCode, pct: billing.discountPct }
      : null
  )
  const [promoErr, setPromoErr] = useState<string | null>(null)
  const [formErr, setFormErr] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)
  const [receipt, setReceipt] = useState<{
    amountCents: number
    methodText: string
    planName: string
  } | null>(null)

  const workers = state.workers.length
  const plan = planById(planId)
  const subtotalCents = targetInvoice
    ? targetInvoice.amountCents
    : estimateCents(planId, cycle, workers, state.profile.schedule, 0)
  const totalCents = targetInvoice
    ? targetInvoice.amountCents
    : estimateCents(planId, cycle, workers, state.profile.schedule, appliedPromo?.pct ?? 0)
  const discountCents = Math.max(0, subtotalCents - totalCents)
  const cardDigits = cardNumber.replace(/\D/g, "")
  const brand = detectCardBrand(cardDigits)
  const paydayNote = paydaysPerCycleLabel(state.profile.schedule)

  const fillTestCard = () => {
    setPayKind("card")
    setCardNumber("4242 4242 4242 4242")
    setExpiry("09/29")
    setCvc("424")
    setZip("93901")
    if (!holder) setHolder(state.profile.contactName || "Rosa Morales")
    if (!billingName) setBillingName(state.profile.name || "Lindero Verde Farms LLC")
    if (!billingEmail) setBillingEmail(state.profile.contactEmail || "rosa@linderoverde.example")
    setFormErr(null)
  }

  const applyPromo = () => {
    const code = promoInput.trim().toUpperCase()
    const match = PROMO_CODES[code]
    if (!code) {
      setAppliedPromo(null)
      setPromoErr(null)
      return
    }
    if (!match) {
      setPromoErr(t("Code not recognized. Try FIRST30.", "Código no válido. Prueba FIRST30."))
      return
    }
    setAppliedPromo({ code, pct: match.pct })
    setPromoErr(null)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setFormErr(null)

    if (!billingName.trim() || !billingEmail.trim()) {
      setFormErr(t("Enter a business name and receipt email.", "Ingresa el nombre del negocio y un correo para recibos."))
      return
    }

    if (payKind === "card") {
      if (cardDigits.length < 15 || expiry.length < 5 || cvc.length < 3) {
        setFormErr(t("Enter a valid card number, expiry (MM/YY) and CVC.", "Ingresa un número de tarjeta, vencimiento (MM/AA) y CVC válidos."))
        return
      }
    } else {
      if (routing.replace(/\D/g, "").length !== 9 || account.replace(/\D/g, "").length < 4) {
        setFormErr(t("Enter a 9-digit routing number and bank account number.", "Ingresa un número de ruta de 9 dígitos y un número de cuenta."))
        return
      }
    }

    setProcessing(true)
    window.setTimeout(() => {
      const method =
        payKind === "card"
          ? {
              kind: "card" as const,
              brand,
              last4: cardDigits.slice(-4),
              expMonth: expiry.slice(0, 2),
              expYear: `20${expiry.slice(3, 5)}`,
              holder: holder.trim() || billingName.trim(),
            }
          : {
              kind: "ach" as const,
              bankName: bankName.trim() || "US Bank",
              last4: account.replace(/\D/g, "").slice(-4),
              accountType,
              holder: holder.trim() || billingName.trim(),
            }

      completeCheckout({
        planId,
        cycle,
        method,
        billingEmail: billingEmail.trim(),
        billingName: billingName.trim(),
        promoCode: appliedPromo?.code,
        discountPct: appliedPromo?.pct,
        amountCents: totalCents,
        payInvoiceId: targetInvoice?.id,
      })

      setProcessing(false)
      setReceipt({
        amountCents: totalCents,
        methodText:
          method.kind === "card"
            ? `${method.brand} •••• ${method.last4}`
            : `${method.bankName} ACH •••• ${method.last4}`,
        planName: t(plan.name[0], plan.name[1]),
      })
      toast.add({
        type: "success",
        title: targetInvoice
          ? t("Invoice paid", "Factura pagada")
          : t("Membership active", "Membresía activa"),
        description: t(
          `${formatMoney(totalCents)} confirmed via Stripe.`,
          `${formatMoney(totalCents)} confirmados vía Stripe.`
        ),
      })
    }, 650)
  }

  if (!access.canManageBilling) {
    return (
      <div className="fs-wrap py-16">
        <div className="mx-auto max-w-lg rounded-xl bg-[var(--paper-soft)] p-8 text-center">
          <HugeiconsIcon icon={LockIcon} strokeWidth={1.75} aria-hidden className="mx-auto size-7 text-muted-foreground" />
          <h1 className="mt-4 text-xl font-semibold">
            {t("Owner or admin access required", "Se requiere acceso de dueño o administrador")}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t(
              "Only account owners and office admins can complete Stripe checkout or update payment methods.",
              "Solo los dueños y administradores pueden completar el pago con Stripe o cambiar métodos de pago."
            )}
          </p>
          <Button className="mt-6" onClick={() => router.push("/app/billing")}>
            {t("Back to billing", "Volver a facturación")}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Compact top band */}
      <div className="fs-band-blue">
        <div className="fs-wrap py-8 sm:py-10">
          <p className="flex flex-wrap items-center gap-x-1.5 type-small text-muted-foreground">
            <Link
              href="/app/billing"
              className="-ml-1 inline-flex items-center gap-1 rounded-sm px-1 transition-colors hover:text-foreground"
            >
              <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} aria-hidden className="size-3.5" />
              {t("Billing and plan", "Facturación y plan")}
            </Link>
            <span aria-hidden>/</span>
            <span>{t("Checkout", "Pago")}</span>
          </p>
          <h1 className="type-heading mt-3">
            {targetInvoice
              ? t(`Pay invoice ${targetInvoice.number}.`, `Pagar factura ${targetInvoice.number}.`)
              : t("Set up organization billing.", "Configura la facturación.")}{" "}
            <span className="dim">
              {t("Powered by Stripe.", "Procesado por Stripe.")}
            </span>
          </h1>
        </div>
      </div>

      <div className="fs-wrap py-10">
        {receipt ? (
          <div
            className="mx-auto max-w-xl rounded-xl bg-[var(--paper)] p-8"
            style={{ boxShadow: "var(--shadow-soft)" }}
          >
            <div className="grid size-12 place-items-center rounded-full bg-[#4d7c0f]/12 text-[#4d7c0f]">
              <HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={1.75} aria-hidden className="size-6" />
            </div>
            <h2 className="mt-5 text-2xl font-semibold tracking-tight">
              {targetInvoice
                ? t("Payment received — account is current", "Pago recibido — cuenta al corriente")
                : t("Your FairShift membership is active", "Tu membresía de FairShift está activa")}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {t(
                `A receipt has been sent to ${billingEmail}. Payday check-ins and automatic billing are ready.`,
                `Enviamos un recibo a ${billingEmail}. Los check-ins y la facturación automática están listos.`
              )}
            </p>
            <dl className="mt-6 space-y-2.5 border-y border-foreground/[0.08] py-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{t("Plan", "Plan")}</dt>
                <dd className="font-medium">{receipt.planName}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{t("Payment method", "Método de pago")}</dt>
                <dd className="font-medium">{receipt.methodText}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{t("Amount paid", "Monto pagado")}</dt>
                <dd className="font-semibold tabular-nums">{formatMoney(receipt.amountCents)}</dd>
              </div>
            </dl>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button onClick={() => router.push("/app/billing")}>
                {t("View billing & invoices", "Ver facturación y facturas")}
              </Button>
              <Button variant="outline" onClick={() => router.push("/app")}>
                {t("Back to dashboard", "Volver al panel")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
            {/* Left column: order summary */}
            <aside
              className="rounded-xl bg-[var(--paper-soft)] p-6 lg:col-span-5"
            >
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {targetInvoice
                  ? t("Invoice summary", "Resumen de factura")
                  : t("Membership summary", "Resumen de membresía")}
              </p>

              {!targetInvoice && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>{t("Plan", "Plan")}</Label>
                    <Select value={planId} onValueChange={(v) => setPlanId(v as PlanId)}>
                      <SelectTrigger className="bg-field">
                        {t(plan.name[0], plan.name[1])}
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="small">{t("Small crew ($49/mo)", "Cuadrilla pequeña ($49/mes)")}</SelectItem>
                        <SelectItem value="standard">{t("Standard ($2.83/worker)", "Estándar ($2.83/trabajador)")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>{t("Cycle", "Ciclo")}</Label>
                    <Select value={cycle} onValueChange={(v) => setCycle(v as BillingCycle)}>
                      <SelectTrigger className="bg-field">
                        {cycle === "annual" ? t("Annual (save 2 mo)", "Anual (ahorra 2 m)") : t("Monthly", "Mensual")}
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="monthly">{t("Monthly", "Mensual")}</SelectItem>
                        <SelectItem value="annual">{t("Annual (2 months free)", "Anual (2 meses gratis)")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              <dl className="mt-6 space-y-3 border-t border-foreground/[0.08] pt-5 text-sm">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">{t("Organization", "Organización")}</dt>
                  <dd className="font-medium">{state.profile.name || t("Your business", "Tu negocio")}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">{t("Active roster", "Lista activa")}</dt>
                  <dd className="font-medium tabular-nums">
                    {t(plural(workers, "worker", "workers"), plural(workers, "trabajador", "trabajadores"))} ·{" "}
                    {t(paydayNote[0], paydayNote[1])}
                  </dd>
                </div>
                {targetInvoice && (
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-muted-foreground">{t("Billing period", "Período")}</dt>
                    <dd className="font-medium">
                      {formatDate(targetInvoice.periodStart)} – {formatDate(targetInvoice.periodEnd)}
                    </dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">{t("Subtotal", "Subtotal")}</dt>
                  <dd className="font-medium tabular-nums">{formatMoney(subtotalCents)}</dd>
                </div>
                {discountCents > 0 && appliedPromo && (
                  <div className="flex items-baseline justify-between gap-4 text-[#4d7c0f]">
                    <dt>{t(`Promo (${appliedPromo.code})`, `Código (${appliedPromo.code})`)}</dt>
                    <dd className="font-medium tabular-nums">−{formatMoney(discountCents)}</dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-4 border-t border-foreground/[0.08] pt-3 text-base">
                  <dt className="font-semibold">{t("Due today", "Total hoy")}</dt>
                  <dd className="text-xl font-semibold tabular-nums">{formatMoney(totalCents)}</dd>
                </div>
              </dl>

              {/* Promo code */}
              {!targetInvoice && (
                <div className="mt-5 border-t border-foreground/[0.08] pt-5">
                  <Label htmlFor="promo-code" className="text-xs text-muted-foreground">
                    {t("Promo code (try FIRST30)", "Código promocional (prueba FIRST30)")}
                  </Label>
                  <div className="mt-1.5 flex gap-2">
                    <Input
                      id="promo-code"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder="FIRST30"
                      className="bg-field uppercase"
                    />
                    <Button type="button" variant="outline" onClick={applyPromo}>
                      {t("Apply", "Aplicar")}
                    </Button>
                  </div>
                  {promoErr && <p className="mt-1.5 text-xs text-destructive">{promoErr}</p>}
                  {appliedPromo && (
                    <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#4d7c0f]">
                      <HugeiconsIcon icon={Tick02Icon} strokeWidth={2} aria-hidden className="size-3.5" />
                      {t(
                        `${appliedPromo.pct}% discount applied`,
                        `${appliedPromo.pct}% de descuento aplicado`
                      )}
                    </p>
                  )}
                </div>
              )}

              <div className="mt-6 flex items-start gap-2.5 text-xs text-muted-foreground">
                <HugeiconsIcon icon={Shield01Icon} strokeWidth={1.75} aria-hidden className="mt-0.5 size-4 shrink-0" />
                <p>
                  {t(
                    "Cancel any time. Metered Standard plans automatically adjust up or down with your active roster before each monthly Stripe invoice.",
                    "Cancela cuando quieras. El plan Estándar se ajusta automáticamente según tu lista activa antes de cada factura mensual de Stripe."
                  )}
                </p>
              </div>
            </aside>

            {/* Right column: Stripe Payment Element */}
            <section
              className="rounded-xl bg-[var(--paper)] p-6 sm:p-7 lg:col-span-7"
              style={{ boxShadow: "var(--shadow-soft)" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">
                  {t("Payment details", "Detalles de pago")}
                </h2>
                <PrototypeTip
                  text={t(
                    "Prototype only: fills Stripe's 4242 test card so you can walk through checkout.",
                    "Solo en prototipo: llena la tarjeta de prueba 4242 de Stripe para probar el pago."
                  )}
                >
                  <Button type="button" variant="ghost" size="sm" onClick={fillTestCard} className="gap-1.5 text-xs">
                    <PrototypeMark />
                    {t("Fill test card", "Llenar tarjeta de prueba")}
                  </Button>
                </PrototypeTip>
              </div>

              {/* Card vs US Bank ACH switcher */}
              <div
                role="tablist"
                aria-label={t("Payment method type", "Tipo de método de pago")}
                className="mt-5 grid grid-cols-2 gap-2.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={payKind === "card"}
                  onClick={() => { setPayKind("card"); setFormErr(null) }}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg p-3 text-left text-sm font-medium transition-colors",
                    payKind === "card"
                      ? "bg-primary/10 text-primary ring-1 ring-primary"
                      : "bg-[var(--paper-soft)] text-muted-foreground hover:text-foreground"
                  )}
                >
                  <HugeiconsIcon icon={CreditCardIcon} strokeWidth={1.75} aria-hidden className="size-4 shrink-0" />
                  <span>{t("Credit or debit card", "Tarjeta de crédito o débito")}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={payKind === "ach"}
                  onClick={() => { setPayKind("ach"); setFormErr(null) }}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg p-3 text-left text-sm font-medium transition-colors",
                    payKind === "ach"
                      ? "bg-primary/10 text-primary ring-1 ring-primary"
                      : "bg-[var(--paper-soft)] text-muted-foreground hover:text-foreground"
                  )}
                >
                  <HugeiconsIcon icon={BankIcon} strokeWidth={1.75} aria-hidden className="size-4 shrink-0" />
                  <span>{t("US Bank (ACH)", "Banco EE. UU. (ACH)")}</span>
                </button>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="pay-org">{t("Organization / billing name", "Nombre de organización")}</Label>
                    <Input
                      id="pay-org"
                      value={billingName}
                      onChange={(e) => setBillingName(e.target.value)}
                      placeholder="Lindero Verde Farms LLC"
                      className="bg-field"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pay-email">{t("Receipt email", "Correo para recibos")}</Label>
                    <Input
                      id="pay-email"
                      type="email"
                      value={billingEmail}
                      onChange={(e) => setBillingEmail(e.target.value)}
                      placeholder="billing@company.com"
                      className="bg-field"
                    />
                  </div>
                </div>

                {payKind === "card" ? (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="card-num">{t("Card number", "Número de tarjeta")}</Label>
                        {cardDigits.length >= 4 && (
                          <span className="text-xs font-medium text-primary">{brand}</span>
                        )}
                      </div>
                      <Input
                        id="card-num"
                        inputMode="numeric"
                        autoComplete="cc-number"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                        placeholder="4242 4242 4242 4242"
                        className="bg-field font-mono"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="card-exp">{t("Expiry", "Vencimiento")}</Label>
                        <Input
                          id="card-exp"
                          inputMode="numeric"
                          autoComplete="cc-exp"
                          value={expiry}
                          onChange={(e) => setExpiry(formatExpiry(e.target.value))}
                          placeholder="MM/YY"
                          className="bg-field font-mono"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="card-cvc">CVC</Label>
                        <Input
                          id="card-cvc"
                          inputMode="numeric"
                          autoComplete="cc-csc"
                          value={cvc}
                          onChange={(e) => setCvc(e.target.value.replace(/\D/g, "").slice(0, 4))}
                          placeholder="424"
                          className="bg-field font-mono"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="card-zip">{t("ZIP", "C.P.")}</Label>
                        <Input
                          id="card-zip"
                          inputMode="numeric"
                          autoComplete="postal-code"
                          value={zip}
                          onChange={(e) => setZip(e.target.value.slice(0, 10))}
                          placeholder="93901"
                          className="bg-field"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="card-holder">{t("Name on card", "Nombre en la tarjeta")}</Label>
                      <Input
                        id="card-holder"
                        autoComplete="cc-name"
                        value={holder}
                        onChange={(e) => setHolder(e.target.value)}
                        placeholder="Rosa Morales"
                        className="bg-field"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="ach-bank">{t("Bank name", "Nombre del banco")}</Label>
                        <Input
                          id="ach-bank"
                          value={bankName}
                          onChange={(e) => setBankName(e.target.value)}
                          placeholder="Chase Business"
                          className="bg-field"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("Account type", "Tipo de cuenta")}</Label>
                        <Select
                          value={accountType}
                          onValueChange={(v) => setAccountType(v as "checking" | "savings")}
                        >
                          <SelectTrigger className="bg-field">
                            {accountType === "checking" ? t("Business checking", "Cuenta corriente") : t("Savings", "Ahorros")}
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="checking">{t("Business checking", "Cuenta corriente")}</SelectItem>
                            <SelectItem value="savings">{t("Savings", "Ahorros")}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="ach-routing">{t("Routing number (9 digits)", "Número de ruta (9 dígitos)")}</Label>
                        <Input
                          id="ach-routing"
                          inputMode="numeric"
                          value={routing}
                          onChange={(e) => setRouting(e.target.value.replace(/\D/g, "").slice(0, 9))}
                          placeholder="110000000"
                          className="bg-field font-mono"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="ach-account">{t("Account number", "Número de cuenta")}</Label>
                        <Input
                          id="ach-account"
                          inputMode="numeric"
                          value={account}
                          onChange={(e) => setAccount(e.target.value.replace(/\D/g, "").slice(0, 17))}
                          placeholder="000123456789"
                          className="bg-field font-mono"
                        />
                      </div>
                    </div>

                    <p className="rounded-lg bg-[var(--paper-soft)] p-3 text-xs leading-relaxed text-muted-foreground">
                      {t(
                        "By continuing, you authorize FairShift via Stripe to debit the bank account above for your recurring subscription and metered payday invoices.",
                        "Al continuar, autorizas a FairShift vía Stripe a debitar la cuenta bancaria anterior para tu suscripción y facturas mensuales."
                      )}
                    </p>
                  </div>
                )}

                {formErr && (
                  <p role="alert" className="rounded-lg bg-red-500/10 px-3.5 py-2.5 text-sm font-medium text-red-700 dark:text-red-400">
                    {formErr}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                  <Button type="submit" disabled={processing} className="w-full sm:w-auto">
                    <HugeiconsIcon icon={LockIcon} strokeWidth={1.75} aria-hidden className="size-4" />
                    {processing
                      ? t("Confirming with Stripe...", "Confirmando con Stripe...")
                      : targetInvoice
                        ? t(`Pay ${formatMoney(totalCents)}`, `Pagar ${formatMoney(totalCents)}`)
                        : t(`Pay ${formatMoney(totalCents)} & activate`, `Pagar ${formatMoney(totalCents)} y activar`)}
                  </Button>
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <HugeiconsIcon icon={LockIcon} strokeWidth={1.75} aria-hidden className="size-3.5" />
                    {t(
                      "Secured by Stripe · Ready for live Stripe keys",
                      "Protegido por Stripe · Listo para claves en vivo"
                    )}
                  </span>
                </div>
              </form>
            </section>
          </div>
        )}
      </div>
    </>
  )
}
