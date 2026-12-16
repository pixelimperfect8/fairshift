"use client"

// Organization billing, subscription and Stripe payment state for the employer
// prototype. Each business in the org rail keeps its own billing record inside
// `State.billing`, persisted in localStorage alongside its roster and team.
//
// When wiring real Stripe in production:
//   - Create a Checkout Session or SetupIntent / PaymentIntent on the server
//     using STRIPE_SECRET_KEY, and mount <PaymentElement /> in payment-page.tsx
//     with NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY.
//   - Map `stripeCustomerId`, `planId`, and `invoices` directly from Stripe
//     webhooks (customer.subscription.*, invoice.paid, invoice.payment_failed).

import { todayISO } from "./data"
import { tr } from "./i18n"
import { newId, setState, type Schedule, type State } from "./store"

export type PlanId = "small" | "standard" | "enterprise"
export type BillingCycle = "monthly" | "annual"
export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled"

export type PaymentMethod =
  | {
      id: string
      kind: "card"
      brand: "Visa" | "Mastercard" | "Amex" | "Card"
      last4: string
      expMonth: string
      expYear: string
      holder: string
      isDefault: boolean
      addedOn: string
    }
  | {
      id: string
      kind: "ach"
      bankName: string
      last4: string
      accountType: "checking" | "savings"
      holder: string
      isDefault: boolean
      addedOn: string
    }

export type InvoiceStatus = "paid" | "open" | "failed" | "void"

export type Invoice = {
  id: string
  number: string
  date: string
  periodStart: string
  periodEnd: string
  planId: PlanId
  workersBilled: number
  paydaysBilled: number
  amountCents: number
  status: InvoiceStatus
  methodLabel: string
  stripeInvoiceId: string
}

export type BillingState = {
  planId: PlanId
  cycle: BillingCycle
  status: SubscriptionStatus
  trialEndsOn?: string
  currentPeriodStart: string
  currentPeriodEnd: string
  cancelAtPeriodEnd: boolean
  stripeCustomerId: string
  billingEmail: string
  billingName: string
  taxId?: string
  promoCode?: string
  discountPct?: number
  methods: PaymentMethod[]
  invoices: Invoice[]
}

export type PlanSpec = {
  id: PlanId
  name: [string, string]
  range: [string, string]
  priceLabel: [string, string]
  unitLabel: [string, string]
  summary: [string, string]
  features: [string, string][]
  stripePriceIdMonthly: string
  stripePriceIdAnnual: string
}

export const PLANS: PlanSpec[] = [
  {
    id: "small",
    name: ["Small crew", "Cuadrilla pequeña"],
    range: ["Under 20 active workers", "Menos de 20 trabajadores activos"],
    priceLabel: ["$49", "$49"],
    unitLabel: ["per month, flat", "al mes, tarifa fija"],
    summary: [
      "One predictable flat price for small teams, with unlimited locations.",
      "Un solo precio fijo para equipos pequeños, con lugares ilimitados.",
    ],
    features: [
      ["Up to 19 active workers", "Hasta 19 trabajadores activos"],
      ["Payday texts in English & Spanish", "Textos de día de pago en inglés y español"],
      ["Payday summary & concern alerts", "Resumen de pago y alertas de inquietudes"],
      ["Dated, exportable PDF & CSV record", "Registro fechado exportable en PDF y CSV"],
    ],
    stripePriceIdMonthly: "price_fairshift_small_monthly",
    stripePriceIdAnnual: "price_fairshift_small_annual",
  },
  {
    id: "standard",
    name: ["Standard", "Estándar"],
    range: ["20 to 249 active workers", "20 a 249 trabajadores activos"],
    priceLabel: ["$2.83", "$2.83"],
    unitLabel: ["per worker, per payday", "por trabajador, por día de pago"],
    summary: [
      "Metered automatically by active workers on your roster each pay period.",
      "Medido automáticamente según los trabajadores activos en cada período.",
    ],
    features: [
      ["20 to 249 active workers", "De 20 a 249 trabajadores activos"],
      ["Payroll sync (Finch) & CSV upload", "Conexión con nómina (Finch) y carga CSV"],
      ["Role-based team access & routing", "Acceso por rol y enrutamiento del equipo"],
      ["Card or ACH bank auto-pay via Stripe", "Pago automático con tarjeta o ACH vía Stripe"],
    ],
    stripePriceIdMonthly: "price_fairshift_standard_metered",
    stripePriceIdAnnual: "price_fairshift_standard_annual",
  },
  {
    id: "enterprise",
    name: ["Large & public", "Grande y público"],
    range: ["250+ workers or agencies", "250+ trabajadores o agencias"],
    priceLabel: ["Volume", "Volumen"],
    unitLabel: ["custom invoice or ACH", "factura o ACH a medida"],
    summary: [
      "For multi-site employers, labour associations and public agencies.",
      "Para empleadores con varias sedes, asociaciones y agencias públicas.",
    ],
    features: [
      ["250+ active workers, volume tiers", "250+ trabajadores activos con tarifa por volumen"],
      ["Net-30 invoicing & PO support", "Facturación Net-30 y órdenes de compra"],
      ["Dedicated rollout & Spanish onboarding", "Implementación dedicada y capacitación bilingüe"],
      ["Custom data retention & compliance review", "Retención de datos y revisión a medida"],
    ],
    stripePriceIdMonthly: "price_fairshift_enterprise_custom",
    stripePriceIdAnnual: "price_fairshift_enterprise_annual",
  },
]

export const planById = (id: PlanId) => PLANS.find((p) => p.id === id) ?? PLANS[1]

export const recommendedPlan = (workerCount: number): PlanId => {
  if (workerCount >= 250) return "enterprise"
  if (workerCount >= 20) return "standard"
  return "small"
}

export const paydaysPerMonth = (schedule: Schedule | ""): number => {
  switch (schedule) {
    case "weekly":
      return 4.33
    case "biweekly":
      return 2.17
    case "semimonthly":
      return 2
    case "monthly":
      return 1
    default:
      return 2
  }
}

export const paydaysPerCycleLabel = (schedule: Schedule | ""): [string, string] => {
  switch (schedule) {
    case "weekly":
      return ["~4 paydays / mo", "~4 pagos / mes"]
    case "biweekly":
      return ["~2 paydays / mo", "~2 pagos / mes"]
    case "semimonthly":
      return ["2 paydays / mo", "2 pagos / mes"]
    case "monthly":
      return ["1 payday / mo", "1 pago / mes"]
    default:
      return ["2 paydays / mo", "2 pagos / mes"]
  }
}

/** Estimated charge in cents for the chosen plan and billing cycle. */
export function estimateCents(
  planId: PlanId,
  cycle: BillingCycle,
  workerCount: number,
  schedule: Schedule | "",
  discountPct = 0
): number {
  let monthly = 4900
  if (planId === "standard") {
    const count = Math.max(workerCount, 20)
    monthly = Math.round(count * 283 * paydaysPerMonth(schedule))
  } else if (planId === "enterprise") {
    const count = Math.max(workerCount, 250)
    monthly = Math.round(count * 210 * paydaysPerMonth(schedule))
  }
  const base = cycle === "annual" ? Math.round(monthly * 10) : monthly // 2 months free on annual
  if (discountPct > 0) return Math.max(0, Math.round(base * (1 - discountPct / 100)))
  return base
}

export function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100)
}

export function methodLabel(m: PaymentMethod): string {
  return m.kind === "card"
    ? `${m.brand} •••• ${m.last4}`
    : `${m.bankName} ACH •••• ${m.last4}`
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().slice(0, 10)
}

function monthBounds(offsetMonths: number): { start: string; end: string; number: string } {
  const now = new Date()
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offsetMonths, 1))
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offsetMonths + 1, 0))
  const ym = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}`
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
    number: `FS-${ym}`,
  }
}

/** Default billing state derived from the business when none has been saved yet. */
export function defaultBilling(state: State): BillingState {
  const today = todayISO()
  const count = state.workers.length
  const planId = recommendedPlan(count)
  const cur = monthBounds(0)
  const customerId = `cus_${(state.profile.name || "org")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 8) || "fairshift"}01`

  if (!state.live) {
    return {
      planId,
      cycle: "monthly",
      status: "trialing",
      trialEndsOn: addDays(today, 14),
      currentPeriodStart: today,
      currentPeriodEnd: addDays(today, 14),
      cancelAtPeriodEnd: false,
      stripeCustomerId: customerId,
      billingEmail: state.profile.contactEmail || "",
      billingName: state.profile.name || "",
      methods: [],
      invoices: [],
    }
  }

  // Sample live business: active subscription with a saved Visa and 3 past invoices
  const defaultCard: PaymentMethod = {
    id: "pm_visa_4242",
    kind: "card",
    brand: "Visa",
    last4: "4242",
    expMonth: "09",
    expYear: "2029",
    holder: state.profile.contactName || "Account Owner",
    isDefault: true,
    addedOn: monthBounds(-3).start,
  }
  const perMonth = estimateCents(planId, "monthly", count, state.profile.schedule)
  const paydays = Math.max(1, Math.round(paydaysPerMonth(state.profile.schedule)))
  const invoices: Invoice[] = [-1, -2, -3].map((offset, idx) => {
    const b = monthBounds(offset)
    return {
      id: `inv_${idx + 1}`,
      number: b.number,
      date: b.start,
      periodStart: b.start,
      periodEnd: b.end,
      planId,
      workersBilled: Math.max(count - idx, 1),
      paydaysBilled: paydays,
      amountCents: perMonth,
      status: "paid",
      methodLabel: methodLabel(defaultCard),
      stripeInvoiceId: `in_${b.number.replace(/[^A-Za-z0-9]/g, "").toLowerCase()}`,
    }
  })

  return {
    planId,
    cycle: "monthly",
    status: "active",
    currentPeriodStart: cur.start,
    currentPeriodEnd: cur.end,
    cancelAtPeriodEnd: false,
    stripeCustomerId: customerId,
    billingEmail: state.profile.contactEmail || "",
    billingName: state.profile.name || "",
    methods: [defaultCard],
    invoices,
  }
}

export function billingOf(state: State): BillingState {
  return state.billing ?? defaultBilling(state)
}

export function updateBilling(fn: (b: BillingState, state: State) => BillingState) {
  setState((s) => ({
    ...s,
    billing: fn(billingOf(s), s),
  }))
}

export function detectCardBrand(digits: string): "Visa" | "Mastercard" | "Amex" | "Card" {
  if (/^4/.test(digits)) return "Visa"
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard"
  if (/^3[47]/.test(digits)) return "Amex"
  return "Card"
}

export const PROMO_CODES: Record<string, { pct: number; label: [string, string] }> = {
  FIRST30: { pct: 30, label: ["30% off first 3 months", "30% de descuento los primeros 3 meses"] },
  FARM20: { pct: 20, label: ["20% partner discount", "20% de descuento de socio"] },
}

export function completeCheckout(args: {
  planId: PlanId
  cycle: BillingCycle
  method: Omit<PaymentMethod, "id" | "isDefault" | "addedOn"> & { id?: string }
  billingEmail: string
  billingName: string
  taxId?: string
  promoCode?: string
  discountPct?: number
  amountCents: number
  payInvoiceId?: string
}) {
  const today = todayISO()
  const cur = monthBounds(0)
  updateBilling((b, s) => {
    const newMethod: PaymentMethod = {
      ...args.method,
      id: args.method.id ?? `pm_${newId()}`,
      isDefault: true,
      addedOn: today,
    } as PaymentMethod

    const existing = b.methods.map((m) => ({ ...m, isDefault: false }))
    const alreadyExists = existing.some((m) => m.id === newMethod.id)
    const methods = alreadyExists
      ? existing.map((m) => (m.id === newMethod.id ? { ...m, isDefault: true } : m))
      : [newMethod, ...existing]

    let invoices = b.invoices
    if (args.payInvoiceId) {
      invoices = b.invoices.map((inv) =>
        inv.id === args.payInvoiceId
          ? { ...inv, status: "paid", date: today, methodLabel: methodLabel(newMethod) }
          : inv
      )
    } else if (args.amountCents > 0) {
      const nextNum = `${cur.number}-${String(b.invoices.length + 1).padStart(2, "0")}`
      const paidInvoice: Invoice = {
        id: `inv_${newId()}`,
        number: nextNum,
        date: today,
        periodStart: today,
        periodEnd: args.cycle === "annual" ? addDays(today, 365) : addDays(today, 30),
        planId: args.planId,
        workersBilled: Math.max(s.workers.length, 1),
        paydaysBilled: Math.max(1, Math.round(paydaysPerMonth(s.profile.schedule))),
        amountCents: args.amountCents,
        status: "paid",
        methodLabel: methodLabel(newMethod),
        stripeInvoiceId: `in_${newId()}`,
      }
      invoices = [paidInvoice, ...b.invoices]
    }

    return {
      ...b,
      planId: args.planId,
      cycle: args.cycle,
      status: "active",
      cancelAtPeriodEnd: false,
      currentPeriodStart: today,
      currentPeriodEnd: args.cycle === "annual" ? addDays(today, 365) : addDays(today, 30),
      billingEmail: args.billingEmail || b.billingEmail,
      billingName: args.billingName || b.billingName,
      taxId: args.taxId ?? b.taxId,
      promoCode: args.promoCode ?? b.promoCode,
      discountPct: args.discountPct ?? b.discountPct,
      methods,
      invoices,
    }
  })
}

export function setDefaultMethod(id: string) {
  updateBilling((b) => ({
    ...b,
    methods: b.methods.map((m) => ({ ...m, isDefault: m.id === id })),
  }))
}

export function removePaymentMethod(id: string) {
  updateBilling((b) => {
    const rest = b.methods.filter((m) => m.id !== id)
    if (rest.length && !rest.some((m) => m.isDefault)) rest[0] = { ...rest[0], isDefault: true }
    return { ...b, methods: rest }
  })
}

export function toggleCancelSubscription() {
  updateBilling((b) => ({
    ...b,
    cancelAtPeriodEnd: !b.cancelAtPeriodEnd,
  }))
}

export function simulatePastDue() {
  const today = todayISO()
  const cur = monthBounds(0)
  updateBilling((b, s) => {
    const amountCents = estimateCents(b.planId, b.cycle, s.workers.length, s.profile.schedule, b.discountPct)
    const def = b.methods.find((m) => m.isDefault)
    const openInv: Invoice = {
      id: `inv_due_${newId()}`,
      number: `${cur.number}-DUE`,
      date: today,
      periodStart: cur.start,
      periodEnd: cur.end,
      planId: b.planId,
      workersBilled: Math.max(s.workers.length, 1),
      paydaysBilled: Math.max(1, Math.round(paydaysPerMonth(s.profile.schedule))),
      amountCents,
      status: "failed",
      methodLabel: def ? methodLabel(def) : tr("No payment method", "Sin método de pago"),
      stripeInvoiceId: `in_due_${newId()}`,
    }
    return {
      ...b,
      status: "past_due",
      invoices: [openInv, ...b.invoices],
    }
  })
}

export function downloadInvoiceReceipt(inv: Invoice, orgName: string) {
  const plan = planById(inv.planId)
  const lines = [
    "FairShift — Billing Receipt",
    `Invoice: ${inv.number} (${inv.stripeInvoiceId})`,
    `Organization: ${orgName || "FairShift Organization"}`,
    `Date: ${inv.date}`,
    `Period: ${inv.periodStart} to ${inv.periodEnd}`,
    `Plan: ${plan.name[0]}`,
    `Active workers billed: ${inv.workersBilled} (${inv.paydaysBilled} paydays)`,
    `Payment method: ${inv.methodLabel}`,
    `Status: ${inv.status.toUpperCase()}`,
    `Total: ${formatMoney(inv.amountCents)}`,
  ]
  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `${inv.number.toLowerCase()}-receipt.txt`
  a.click()
  URL.revokeObjectURL(url)
}
