"use client"

// FairShift's internal staff console (PRD R11): every account, send health
// and opt-outs, for FairShift's own team, never for customers, agents or
// partner firms. It has its own shell, with an amber "Internal" band across the
// top so nobody mistakes it for a customer view. Staff see counts only: the
// rule is built into the data (_lib/admin-data.ts), not just the screens.
import { useEffect, useRef, useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Alert02Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ChartLineData01Icon,
  DashboardSquare01Icon,
  MessageBlockedIcon,
  SentIcon,
  Shield01Icon,
  Store01Icon,
  ViewIcon,
} from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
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
import { TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"

import {
  activeAccounts,
  current,
  deliverable,
  failedTotal,
  FAIL_REASONS,
  lastDone,
  minutes,
  num,
  optOutRate,
  overview,
  pct,
  reasonName,
  resetConsole,
  resendable,
  setStaff,
  STAFF,
  staffRoleName,
  TARGETS,
  useAccounts,
  useStaff,
  weeks,
  within2hRate,
  type Account,
  type Run,
} from "../_lib/admin-data"
import { addDaysISO, formatDate, plural, todayISO } from "../_lib/data"
import { useT } from "../_lib/i18n"
import { Link, SINGLE, useQuery } from "../_lib/nav"
import { useHydrated, usePrototype } from "../_lib/store"
import { AccountDetail, AccountsList, AccountTabs, type AccountTab } from "./admin-accounts"
import { AdminTable, Bars, Chip, ConsoleTab as Tab, CountsOnlyRule, Metric, SectionHead, Sparkline, StatusChip, Th } from "./admin-parts"
import { DarkModeToggle, LanguageSwitch } from "./shell"

type View = "overview" | "accounts" | "health" | "optouts" | "roles"
const VIEWS: View[] = ["overview", "accounts", "health", "optouts", "roles"]

/** The console's place (tab and account) rides in the address, so back works and a link can be shared. */
function useConsoleNav() {
  // read straight from the address; back and forward arrive as popstate
  const q = useQuery()
  const [, rerender] = useState(0)
  const v = q.get("v") as View | null
  const view: View = v && VIEWS.includes(v) ? v : "overview"
  const account = q.get("a")
  const go = (v: View, a: string | null = null) => {
    const query = new URLSearchParams()
    if (v !== "overview") query.set("v", v)
    if (a) query.set("a", a)
    const qs = query.toString()
    const url = SINGLE ? `#admin${qs ? `?${qs}` : ""}` : `${window.location.pathname}${qs ? `?${qs}` : ""}`
    window.history.pushState(null, "", url)
    // pushState fires no event: render again so the address is read afresh
    rerender((n) => n + 1)
    window.scrollTo({ top: 0, behavior: "instant" })
  }
  return { view, account, go }
}

export function AdminConsole() {
  const t = useT()
  const hydrated = useHydrated()
  const owner = usePrototype()
  const accounts = useAccounts(hydrated ? owner : null)
  const { view, account, go } = useConsoleNav()
  const open = account ? accounts.find((a) => a.id === account) : undefined
  const flagged = activeAccounts(accounts).filter((a) => (optOutRate(a)?.rate ?? 0) > TARGETS.optOut).length
  const behind = activeAccounts(accounts).filter((a) => {
    const r = lastDone(a)
    return r && (within2hRate([r]) ?? 1) < TARGETS.within2h
  }).length
  // each account opens on Sends
  const [tabFor, setTabFor] = useState<{ account: string | null; tab: AccountTab }>({ account: null, tab: "sends" })
  const accountTab = tabFor.account === account ? tabFor.tab : "sends"
  const setAccountTab = (tab: AccountTab) => setTabFor({ account, tab })
  // how tall the pinned block is, so column heads pin right under it
  const topRef = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState(0)
  useEffect(() => {
    const el = topRef.current
    if (!el) return
    const measure = () => setTop(el.offsetHeight)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <div className="fs-app flex flex-col" data-admin-console style={{ "--admin-top": `${top}px` } as React.CSSProperties}>
      {/* the band, the header and the tab bar pin together; tables' column heads pin under them */}
      <div ref={topRef} className="sticky top-0 z-30 bg-[var(--band)]">
        <InternalBand />
        <StaffHeader />
        <div className="border-b">
          <div className="admin-wrap flex min-w-0 items-center gap-2 pt-2">
            {open ? (
              <>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="-mt-2 shrink-0"
                  onClick={() => go("accounts")}
                  aria-label={t("Back to all accounts", "Volver a todas las cuentas")}
                >
                  <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} aria-hidden />
                </Button>
                <span className="-mt-2 max-w-56 shrink-0 truncate type-label max-md:hidden">{open.name}</span>
                <AccountTabs account={open} value={accountTab} onChange={setAccountTab} />
              </>
            ) : (
              <Tabs value={view} onValueChange={(v) => go(v as View)} className="min-w-0 max-sm:overflow-x-auto max-sm:[scrollbar-width:none]">
                <TabsList variant="line" aria-label={t("Console sections", "Secciones de la consola")}>
                  <Tab value="overview" icon={DashboardSquare01Icon}>{t("Overview", "Resumen")}</Tab>
                  <Tab value="accounts" icon={Store01Icon} count={accounts.length}>{t("Accounts", "Cuentas")}</Tab>
                  <Tab value="health" icon={SentIcon} count={behind || undefined} warn>{t("Send health", "Salud de envíos")}</Tab>
                  <Tab value="optouts" icon={MessageBlockedIcon} count={flagged || undefined} warn>{t("Opt-outs", "Bajas")}</Tab>
                  <Tab value="roles" icon={Shield01Icon}>{t("Staff roles", "Roles del personal")}</Tab>
                </TabsList>
              </Tabs>
            )}
          </div>
        </div>
      </div>
      <main className={cn("admin-wrap flex-1 py-8 sm:py-10", !hydrated && "invisible")}>
        {open ? (
          <AccountDetail key={open.id} account={open} tab={accountTab} onTab={setAccountTab} />
        ) : view === "accounts" ? (
          <AccountsList accounts={accounts} onOpen={(id) => go("accounts", id)} />
        ) : view === "health" ? (
          <SendHealth accounts={accounts} onOpen={(id) => go("accounts", id)} />
        ) : view === "optouts" ? (
          <OptOuts accounts={accounts} onOpen={(id) => go("accounts", id)} />
        ) : view === "roles" ? (
          <StaffRoles />
        ) : (
          <Overview accounts={accounts} onOpen={(id) => go("accounts", id)} go={go} />
        )}
      </main>
      <footer className="border-t">
        <p className="admin-wrap py-6 type-small text-muted-foreground">
          {t(
            "Prototype with sample data. Internal to FairShift. Staff actions are kept in this browser only.",
            "Prototipo con datos de muestra. Interno de FairShift. Las acciones del personal se guardan solo en este navegador."
          )}
        </p>
      </footer>
      {/* the console is wider than the owner pages: an ops screen, dense but readable */}
      <style>{`.admin-wrap{width:100%;max-width:84rem;margin-inline:auto;padding-inline:clamp(1rem,3vw,2rem)}`}</style>
    </div>
  )
}

// ---- the shell ------------------------------------------------------------------------

/** A thin amber band: this is internal, not a customer view. */
function InternalBand() {
  const t = useT()
  return (
    <div className="border-t-[3px] border-warning bg-warning/12 text-warning">
      <p className="admin-wrap flex items-center gap-2 py-1.5 text-xs font-medium">
        <HugeiconsIcon icon={Shield01Icon} strokeWidth={2} aria-hidden className="size-3.5 shrink-0" />
        <span>
          {t("Internal", "Interno")}
          <span className="font-normal"> · {t("FairShift staff only. Not a customer view.", "Solo personal de FairShift. No es una vista de clientes.")}</span>
        </span>
      </p>
    </div>
  )
}

function StaffHeader() {
  const t = useT()
  return (
    <header className="border-b bg-[var(--band)]">
      <div className="admin-wrap flex h-16 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="text-[1.3rem] font-semibold tracking-[-0.04em]">FairShift</span>
          <span className="truncate border-l pl-3 type-label text-muted-foreground max-sm:hidden">{t("FairShift staff", "Personal de FairShift")}</span>
        </div>
        <div className="flex min-w-0 items-center gap-1 sm:gap-2">
          <StaffSwitch />
          <LanguageSwitch />
          <DarkModeToggle />
          <Button
            variant="ghost"
            className="max-sm:size-9 max-sm:px-0"
            nativeButton={false}
            render={<Link href="/app" />}
            aria-label={t("Leave the console, back to the owner prototype", "Salir de la consola, volver al prototipo del dueño")}
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden />
            <span className="max-lg:hidden">{t("Owner prototype", "Prototipo del dueño")}</span>
          </Button>
        </div>
      </div>
    </header>
  )
}

/** "Viewing as staff: Jordan Price, Support", with a prototype switch between staff. */
function StaffSwitch() {
  const t = useT()
  const me = useStaff()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" className="min-w-0 gap-1.5 border-foreground/[0.13] px-3 max-sm:px-2" />}
        aria-label={t(`Viewing as staff: ${me.name}, ${staffRoleName(me.role)}. Change`, `Viendo como personal: ${me.name}, ${staffRoleName(me.role)}. Cambiar`)}
      >
        <HugeiconsIcon icon={ViewIcon} strokeWidth={1.75} aria-hidden className="size-4 opacity-60 max-sm:hidden" />
        <span className="min-w-0 truncate type-small">
          <span className="text-muted-foreground max-md:hidden">{t("Viewing as staff:", "Viendo como personal:")} </span>
          <span className="max-sm:hidden">{me.name}, </span>
          {staffRoleName(me.role)}
        </span>
        <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} aria-hidden className="size-4 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("Prototype: viewing as", "Prototipo: viendo como")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={me.id} onValueChange={(id) => setStaff(String(id))}>
            {STAFF.map((s) => (
              <DropdownMenuRadioItem key={s.id} value={s.id}>
                <span className="flex flex-col">
                  <span>{s.name}</span>
                  <span className="text-xs text-muted-foreground">{staffRoleName(s.role)}</span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => {
            resetConsole()
            toast.add({ title: t("Console sample restored", "Muestra de la consola restaurada") })
          }}
        >
          {t("Prototype: clear staff actions", "Prototipo: borrar acciones del personal")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// ---- overview ---------------------------------------------------------------------

function Overview({ accounts, onOpen, go }: { accounts: Account[]; onOpen: (id: string) => void; go: (v: View) => void }) {
  const t = useT()
  const o = overview(accounts)
  const w = weeks(accounts)
  const active = activeAccounts(accounts)
  const pilots = active.filter((a) => a.status === "pilot").length
  const met = (v: number | null, ok: (v: number) => boolean) => (v === null ? null : ok(v))
  const sparkLabel = (what: string) => t(`${what}, last 8 weeks`, `${what}, últimas 8 semanas`)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
      <div>
        <h1 className="type-step">
          {t("Health across all accounts.", "Salud de todas las cuentas.")}{" "}
          <span className="text-muted-foreground">
            {t(`Latest payday for each, as of ${formatDate(todayISO(), "short")}.`, `Último día de pago de cada una, al ${formatDate(todayISO(), "short")}.`)}
          </span>
        </h1>
      </div>

      <section aria-label={t("Health numbers", "Cifras de salud")}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-px overflow-hidden rounded-xl bg-border shadow-[var(--shadow-soft)] sm:grid-cols-2 lg:grid-cols-3">
          <Metric
            label={t("Businesses active", "Negocios activos")}
            info={t("Live or pilot accounts. Each counts its latest payday once.", "Cuentas activas o en piloto. Cada una cuenta su último día de pago una vez.")}
            value={num(o.businesses)}
            detail={t(
              `${pilots} pilot, ${o.businesses - pilots} live · ${o.settingUp} setting up, ${o.paused} paused`,
              `${pilots} piloto, ${o.businesses - pilots} activos · ${o.settingUp} en configuración, ${o.paused} en pausa`
            )}
          />
          <Metric label={t("Workers covered", "Trabajadores cubiertos")} value={num(o.workers)} detail={t("Opted in to texts", "Aceptaron los textos")} />
          <Metric
            label={t("Check-ins sent", "Check-ins enviados")}
            info={t("Texts in each active account's latest run, including runs still sending. Bars: by week, last 8 weeks.", "Textos del último envío de cada cuenta activa, incluidos los que siguen enviándose. Barras: por semana, últimas 8 semanas.")}
            value={num(o.sent)}
            detail={o.sending ? t(`${o.sending} runs sending now`, `${o.sending} envíos en curso`) : undefined}
            trend={<Bars values={w.map((x) => x.sent)} label={sparkLabel(t("Texts sent", "Textos enviados"))} />}
          />
          <Metric
            label={t("Delivered within 2 hours of payday", "Entregados en 2 horas del día de pago")}
            info={t("Of texts that could be delivered, the share that landed within 2 hours of the send starting. Invalid numbers, landlines and carrier opt-outs count as failures instead. The dashed line is the target.", "De los textos que se podían entregar, los que llegaron en 2 horas desde que empezó el envío. Números no válidos, fijos y bajas con el operador cuentan como fallas. La línea punteada es la meta.")}
            value={pct(o.within2h)}
            target={t("Target 99%", "Meta 99%")}
            met={met(o.within2h, (v) => v >= TARGETS.within2h)}
            trend={<Sparkline values={w.map((x) => x.within2h)} target={TARGETS.within2h} label={sparkLabel(t("Delivered within 2 hours", "Entregados en 2 horas"))} />}
          />
          <Metric
            label={t("Delivery failures", "Fallas de entrega")}
            value={num(o.failures)}
            detail={t(`${pct(o.failureRate)} of texts sent`, `${pct(o.failureRate)} de los textos enviados`)}
            trend={<Bars values={w.map((x) => x.failures)} label={sparkLabel(t("Delivery failures", "Fallas de entrega"))} />}
          />
          <Metric
            label={t("Response rate", "Tasa de respuesta")}
            value={pct(o.response, 0)}
            target={t("Target 60% or more", "Meta 60% o más")}
            met={met(o.response, (v) => v >= TARGETS.response)}
            trend={<Sparkline values={w.map((x) => x.response)} target={TARGETS.response} label={sparkLabel(t("Response rate", "Tasa de respuesta"))} />}
          />
          <Metric
            label={t("Opt-out rate this quarter", "Tasa de bajas este trimestre")}
            info={t("Opt-outs since the quarter began, out of everyone opted in at its start.", "Bajas desde que empezó el trimestre, entre quienes estaban inscritos al inicio.")}
            value={pct(o.optOut)}
            target={t("Target under 5%", "Meta menos de 5%")}
            detail={t(`${o.optOutCount} people`, `${o.optOutCount} personas`)}
            met={met(o.optOut, (v) => v < TARGETS.optOut)}
            trend={<Bars values={w.map((x) => x.optOuts)} label={sparkLabel(t("Opt-outs", "Bajas"))} />}
          />
          <Metric
            label={t("Owners who opened their last report", "Dueños que abrieron su último informe")}
            value={pct(o.reportOpened, 0)}
            target={t("Target 70% or more", "Meta 70% o más")}
            detail={t(`${o.reportOpenedCount} of ${o.reportCount}`, `${o.reportOpenedCount} de ${o.reportCount}`)}
            met={met(o.reportOpened, (v) => v >= TARGETS.reportOpened)}
            trend={<Sparkline values={w.map((x) => x.reportOpened)} target={TARGETS.reportOpened} min={0} max={1} label={sparkLabel(t("Reports opened", "Informes abiertos"))} />}
          />
          <Metric
            label={t("Concerns closed within one pay period", "Inquietudes cerradas en un periodo de pago")}
            info={t("Of concerns raised at least one pay period ago, the share the business closed within that pay period.", "De las inquietudes planteadas hace al menos un periodo de pago, las que el negocio cerró dentro de ese periodo.")}
            value={pct(o.closedInPeriod, 0)}
            target={t("Target 80% or more", "Meta 80% o más")}
            met={met(o.closedInPeriod, (v) => v >= TARGETS.closedInPeriod)}
            trend={<Sparkline values={w.map((x) => x.closedInPeriod)} target={TARGETS.closedInPeriod} min={0} max={1} label={sparkLabel(t("Concerns closed in time", "Inquietudes cerradas a tiempo"))} />}
          />
        </div>
      </section>

      <NeedsAttention accounts={accounts} onOpen={onOpen} go={go} />
    </div>
  )
}

/** One row per account with something to look at, most urgent first. */
function NeedsAttention({ accounts, onOpen, go }: { accounts: Account[]; onOpen: (id: string) => void; go: (v: View) => void }) {
  const t = useT()
  const today = todayISO()
  const items: { account: Account; tone: "danger" | "warning" | "neutral"; text: string }[] = []
  for (const a of accounts) {
    const run = lastDone(a)
    const active = a.status === "live" || a.status === "pilot"
    if (active && run && (within2hRate([run]) ?? 1) < TARGETS.within2h)
      items.push({ account: a, tone: "danger", text: t(`Missed the 2-hour target on ${formatDate(run.payday, "short")}: ${pct(within2hRate([run]))} in time`, `No cumplió la meta de 2 horas el ${formatDate(run.payday, "short")}: ${pct(within2hRate([run]))} a tiempo`) })
    const q = optOutRate(a)
    if (active && q && q.rate > TARGETS.optOut)
      items.push({ account: a, tone: "danger", text: t(`Opt-outs at ${pct(q.rate)} this quarter, above 5%`, `Bajas en ${pct(q.rate)} este trimestre, más de 5%`) })
    if (active && run && resendable(run) > 0)
      items.push({ account: a, tone: "warning", text: t(`${plural(resendable(run), "carrier-blocked text", "carrier-blocked texts")} from ${formatDate(run.payday, "short")} can be resent`, `${plural(resendable(run), "texto bloqueado", "textos bloqueados")} del ${formatDate(run.payday, "short")} se ${resendable(run) === 1 ? "puede" : "pueden"} reenviar`) })
    if (a.pilotUntil && a.pilotUntil >= today && a.pilotUntil <= addDaysISO(today, 45))
      items.push({ account: a, tone: "neutral", text: t(`Free pilot ends ${formatDate(a.pilotUntil, "short")}`, `El piloto gratis termina el ${formatDate(a.pilotUntil, "short")}`) })
    if (a.carrier === "pending")
      items.push({ account: a, tone: "neutral", text: t("Carrier registration pending. No texts until it is registered.", "Registro con el operador pendiente. No hay textos hasta que se registre.") })
    if (a.status === "paused")
      items.push({ account: a, tone: "warning", text: t(`Sends paused since ${formatDate(a.pausedSince ?? today, "short")}`, `Envíos en pausa desde el ${formatDate(a.pausedSince ?? today, "short")}`) })
  }
  const order = { danger: 0, warning: 1, neutral: 2 }
  items.sort((x, y) => order[x.tone] - order[y.tone])
  return (
    <section aria-labelledby="needs-attention">
      <SectionHead id="needs-attention" title={t("Needs attention", "Requiere atención")}>
        <Button variant="ghost" size="sm" onClick={() => go("accounts")}>
          {t("All accounts", "Todas las cuentas")}
          <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} data-icon="inline-end" aria-hidden />
        </Button>
      </SectionHead>
      <ul className="mt-4 overflow-hidden rounded-xl bg-white shadow-[var(--shadow-soft)]">
        {items.map((it, i) => (
          <li key={i} className="border-t first:border-t-0">
            <button
              type="button"
              onClick={() => onOpen(it.account.id)}
              className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-foreground/[0.03]"
            >
              <span
                aria-hidden
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  it.tone === "danger" ? "bg-destructive" : it.tone === "warning" ? "bg-warning" : "bg-foreground/25"
                )}
              />
              <span className="w-56 shrink-0 truncate type-label max-md:w-40 max-sm:hidden">{it.account.name}</span>
              <span className="min-w-0 flex-1 type-small text-muted-foreground">
                <span className="block type-label text-foreground sm:hidden">{it.account.name}</span>
                {it.text}
              </span>
              <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

// ---- send health --------------------------------------------------------------------

function SendHealth({ accounts, onOpen }: { accounts: Account[]; onOpen: (id: string) => void }) {
  const t = useT()
  const today = todayISO()
  const weekAgo = addDaysISO(today, -6)
  const active = activeAccounts(accounts)
  const now = active.flatMap((a) => {
    const r = current(a) ?? (a.runs[0]?.payday === today ? a.runs[0] : undefined)
    return r ? [{ a, r }] : []
  })
  const recent = active
    .flatMap((a) => a.runs.filter((r) => r.payday >= weekAgo).map((r) => ({ a, r })))
    .sort((x, y) => (x.r.payday < y.r.payday ? 1 : -1))
  const sum = (f: (r: Run) => number, list = recent) => list.reduce((n, x) => n + f(x.r), 0)
  const stage = {
    delivered: sum((r) => r.delivered, now),
    sending: sum((r) => r.sending, now),
    queued: sum((r) => r.queued, now),
    failed: sum(failedTotal, now),
  }
  const stageTotal = stage.delivered + stage.sending + stage.queued + stage.failed
  const behind = recent.filter((x) => x.r.state === "done" && (within2hRate([x.r]) ?? 1) < TARGETS.within2h)
  const reasons = FAIL_REASONS.map((k) => ({ k, n: sum((r) => r.failed[k]) }))
  const maxReason = Math.max(1, ...reasons.map((r) => r.n))

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
      <h1 className="type-step">
        {t("Send health.", "Salud de envíos.")}{" "}
        <span className="text-muted-foreground">{t("Today's run, and every run in the last 7 days.", "El envío de hoy y cada envío de los últimos 7 días.")}</span>
      </h1>

      <section aria-labelledby="run-today" className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <SectionHead
          id="run-today"
          title={t("Today's run", "El envío de hoy")}
          note={t(
            "Texts go out at 9:00 AM local time; the 2-hour mark is 11:00 AM.",
            "Los textos salen a las 9:00 a. m. hora local; la marca de 2 horas es a las 11:00 a. m."
          )}
        />
        <div className="rounded-xl bg-white p-4 shadow-[var(--shadow-soft)] sm:p-5">
          <div className="flex h-3 overflow-hidden rounded-[4px] bg-[var(--paper-2)]" role="img" aria-label={t("Today's texts by stage", "Textos de hoy por etapa")}>
            <span className="bg-primary" style={{ width: `${(stage.delivered / (stageTotal || 1)) * 100}%` }} />
            <span className="bg-primary/45" style={{ width: `${(stage.sending / (stageTotal || 1)) * 100}%` }} />
            <span className="bg-foreground/15" style={{ width: `${(stage.queued / (stageTotal || 1)) * 100}%` }} />
            <span className="bg-destructive/70" style={{ width: `${(stage.failed / (stageTotal || 1)) * 100}%` }} />
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
            <Stat swatch="bg-foreground/15" label={t("Queued", "En cola")} value={stage.queued} />
            <Stat swatch="bg-primary/45" label={t("Sending", "Enviando")} value={stage.sending} />
            <Stat swatch="bg-primary" label={t("Delivered", "Entregados")} value={stage.delivered} />
            <Stat swatch="bg-destructive/70" label={t("Failed", "Fallidos")} value={stage.failed} />
            <Stat label={t("Retries", "Reintentos")} value={sum((r) => r.retries, now)} />
            <Stat label={t("Quiet-hours holds", "Retenidos por horario")} value={sum((r) => r.quietHolds, now)} />
          </dl>
          <ul className="mt-5 border-t">
            {now.map(({ a, r }) => {
              const share = deliverable(r) ? r.delivered / deliverable(r) : 0
              return (
                <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b py-3 sm:grid-cols-[14rem_minmax(0,1fr)_auto]">
                  <button type="button" onClick={() => onOpen(a.id)} className="truncate text-left type-label hover:underline">
                    {a.name}
                  </button>
                  <div className="order-last col-span-2 flex items-center gap-3 sm:order-none sm:col-span-1">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--paper-2)]">
                      <span className="block h-full bg-primary" style={{ width: `${share * 100}%` }} />
                    </span>
                    <span className="w-44 shrink-0 text-right type-small text-muted-foreground tabular-nums">
                      {t(`${num(r.delivered)} of ${num(deliverable(r))} delivered`, `${num(r.delivered)} de ${num(deliverable(r))} entregados`)}
                    </span>
                  </div>
                  {r.state === "sending" ? <Chip tone="blue">{t("Sending", "Enviando")}</Chip> : <Chip tone="success">{t("Done", "Listo")}</Chip>}
                </li>
              )
            })}
          </ul>
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-2">
        <section aria-labelledby="fail-reasons" className="grid grid-cols-[minmax(0,1fr)] content-start gap-4">
          <SectionHead id="fail-reasons" title={t("Failures by reason", "Fallas por motivo")} note={t("Last 7 days, all accounts.", "Últimos 7 días, todas las cuentas.")} />
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-xl bg-white p-4 shadow-[var(--shadow-soft)] sm:p-5">
            {reasons.map(({ k, n }) => (
              <li key={k} className="grid grid-cols-[10rem_minmax(0,1fr)_3rem] items-center gap-3 type-small max-sm:grid-cols-[8rem_minmax(0,1fr)_2.5rem]">
                <span>{reasonName(k)}</span>
                <span className="h-2 overflow-hidden rounded-[3px] bg-[var(--paper-2)]">
                  <span className="block h-full bg-primary" style={{ width: `${(n / maxReason) * 100}%` }} />
                </span>
                <span className="text-right tabular-nums">{num(n)}</span>
              </li>
            ))}
            <li className="mt-1 flex flex-wrap gap-x-6 gap-y-1 border-t pt-3 type-small text-muted-foreground">
              <span>{t(`Retries: ${num(sum((r) => r.retries))}`, `Reintentos: ${num(sum((r) => r.retries))}`)}</span>
              <span>{t(`Quiet-hours holds: ${num(sum((r) => r.quietHolds))}`, `Retenidos por horario: ${num(sum((r) => r.quietHolds))}`)}</span>
            </li>
          </ul>
          <p className="type-small text-muted-foreground">
            {t(
              "Carrier-blocked texts can be resent from the account. Invalid numbers and landlines need a new number from the business; opt-outs are never retried.",
              "Los textos bloqueados por el operador se pueden reenviar desde la cuenta. Los números no válidos y fijos necesitan un número nuevo del negocio; las bajas nunca se reintentan."
            )}
          </p>
        </section>

        <section aria-labelledby="behind" className="grid grid-cols-[minmax(0,1fr)] content-start gap-4">
          <SectionHead id="behind" title={t("Behind the 2-hour target", "Atrasados en la meta de 2 horas")} note={t("Runs in the last 7 days under 99% delivered in time.", "Envíos de los últimos 7 días con menos de 99% entregado a tiempo.")} />
          {behind.length ? (
            <ul className="overflow-hidden rounded-xl bg-white shadow-[var(--shadow-soft)]">
              {behind.map(({ a, r }) => (
                <li key={r.id} className="border-t first:border-t-0">
                  <button type="button" onClick={() => onOpen(a.id)} className="group flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-foreground/[0.03]">
                    <HugeiconsIcon icon={Alert02Icon} strokeWidth={1.75} aria-hidden className="size-4 shrink-0 text-destructive" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate type-label">{a.name}</span>
                      <span className="block type-small text-muted-foreground">
                        {t(
                          `${formatDate(r.payday, "short")} · ${pct(within2hRate([r]))} in 2 hours · 99% reached at ${minutes(r.minutesTo99)}`,
                          `${formatDate(r.payday, "short")} · ${pct(within2hRate([r]))} en 2 horas · 99% a las ${minutes(r.minutesTo99)}`
                        )}
                      </span>
                    </span>
                    <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl bg-white px-4 py-6 type-small text-muted-foreground shadow-[var(--shadow-soft)]">
              {t("Every run this week landed within 2 hours.", "Cada envío de esta semana llegó en 2 horas.")}
            </p>
          )}
        </section>
      </div>

      <section aria-labelledby="recent-runs" className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <SectionHead id="recent-runs" title={t("Runs, last 7 days", "Envíos, últimos 7 días")} />
        <div>
          <AdminTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <Th>{t("Account", "Cuenta")}</Th>
                <Th>{t("Payday", "Día de pago")}</Th>
                <Th className="text-right">{t("Sent", "Enviados")}</Th>
                <Th className="text-right">{t("Delivered", "Entregados")}</Th>
                <Th className="text-right">{t("Failed", "Fallidos")}</Th>
                <Th className="text-right">{t("In 2 hours", "En 2 horas")}</Th>
                <Th className="text-right">{t("99% at", "99% a las")}</Th>
                <Th>{t("State", "Estado")}</Th>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recent.map(({ a, r }) => {
                const rate = within2hRate([r])
                return (
                  <TableRow key={r.id} className="cursor-pointer" onClick={() => onOpen(a.id)}>
                    <TableCell className="max-w-64 truncate font-medium">{a.name}</TableCell>
                    <TableCell>{formatDate(r.payday, "short")}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(r.sent)}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(r.delivered)}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(failedTotal(r))}</TableCell>
                    <TableCell className={cn("text-right tabular-nums", r.state === "done" && rate !== null && rate < TARGETS.within2h && "text-destructive")}>
                      {r.state === "done" ? pct(rate) : "–"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.state === "done" ? minutes(r.minutesTo99) : "–"}</TableCell>
                    <TableCell>{r.state === "sending" ? <Chip tone="blue">{t("Sending", "Enviando")}</Chip> : <Chip>{t("Done", "Listo")}</Chip>}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </AdminTable>
        </div>
      </section>
    </div>
  )
}

function Stat({ label, value, swatch }: { label: string; value: number; swatch?: string }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 type-small text-muted-foreground">
        {swatch && <span aria-hidden className={cn("size-2 rounded-[2px]", swatch)} />}
        {label}
      </dt>
      <dd className="mt-0.5 text-[1.25rem] tracking-[-0.02em] tabular-nums">{num(value)}</dd>
    </div>
  )
}

// ---- opt-outs ------------------------------------------------------------------------

function OptOuts({ accounts, onOpen }: { accounts: Account[]; onOpen: (id: string) => void }) {
  const t = useT()
  const o = overview(accounts)
  const w = weeks(accounts)
  const rows = accounts
    .filter((a) => a.runs.length)
    .map((a) => ({ a, q: optOutRate(a) }))
    .sort((x, y) => (y.q?.rate ?? -1) - (x.q?.rate ?? -1))
  const flagged = rows.filter((x) => (x.q?.rate ?? 0) > TARGETS.optOut)
  const maxWeek = Math.max(1, ...w.map((x) => x.optOuts))

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <h1 className="type-step">
          {t(`Opt-outs this quarter: ${pct(o.optOut)}.`, `Bajas este trimestre: ${pct(o.optOut)}.`)}{" "}
          <span className="text-muted-foreground">
            {flagged.length
              ? t(`${plural(flagged.length, "account", "accounts")} above 5%.`, `${plural(flagged.length, "cuenta", "cuentas")} por encima de 5%.`)
              : t("Every account under 5%.", "Todas las cuentas por debajo de 5%.")}
          </span>
        </h1>
        <p className="max-w-[46rem] type-small text-muted-foreground">
          {t(
            "Rising opt-outs can mean the check-in feels like surveillance. Above 5% in a quarter, call the owner: look at the questions, the timing and how the crew heard about it. Counts only; no worker is named here.",
            "Si suben las bajas, el check-in puede sentirse como vigilancia. Por encima de 5% en un trimestre, llama al dueño: revisen las preguntas, el horario y cómo se enteró el equipo. Solo cifras; aquí no se nombra a ningún trabajador."
          )}
        </p>
      </div>

      <section aria-labelledby="optout-weeks" className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <SectionHead id="optout-weeks" title={t("Opt-outs by week", "Bajas por semana")} note={t("All accounts, last 8 weeks.", "Todas las cuentas, últimas 8 semanas.")} />
        <div className="rounded-xl bg-white p-4 shadow-[var(--shadow-soft)] sm:p-5">
          <ol className="flex h-40 items-end gap-2 sm:gap-4" aria-label={t("Opt-outs by week", "Bajas por semana")}>
            {w.map((x, i) => (
              <li key={x.start} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                <span className="type-small tabular-nums">{x.optOuts}</span>
                <span
                  className={cn("w-full max-w-12 rounded-t-[3px]", i === w.length - 1 ? "bg-primary" : "bg-primary/55")}
                  style={{ height: `${Math.max(2, (x.optOuts / maxWeek) * 100)}%` }}
                />
                <span className="truncate text-xs text-muted-foreground">{formatDate(x.start, "short")}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="optout-accounts" className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <SectionHead id="optout-accounts" title={t("By account", "Por cuenta")} />
        <div>
          <AdminTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <Th>{t("Account", "Cuenta")}</Th>
                <Th>{t("Status", "Estado")}</Th>
                <Th className="text-right">{t("Opted in", "Inscritos")}</Th>
                <Th className="text-right">{t("Opt-outs this quarter", "Bajas este trimestre")}</Th>
                <Th className="text-right">{t("Rate", "Tasa")}</Th>
                <Th>{t("Per payday, oldest first", "Por día de pago, del más antiguo")}</Th>
                <Th />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ a, q }) => {
                const over = (q?.rate ?? 0) > TARGETS.optOut
                return (
                  <TableRow key={a.id} className="cursor-pointer" onClick={() => onOpen(a.id)}>
                    <TableCell className="max-w-64 truncate font-medium">{a.name}</TableCell>
                    <TableCell><StatusChip status={a.status} /></TableCell>
                    <TableCell className="text-right tabular-nums">{num(a.consent.optedIn)}</TableCell>
                    <TableCell className="text-right tabular-nums">{q ? num(q.count) : "–"}</TableCell>
                    <TableCell className={cn("text-right tabular-nums", over && "text-destructive")}>{q ? pct(q.rate) : "–"}</TableCell>
                    <TableCell>
                      <Bars values={[...a.runs].reverse().map((r) => r.optOuts)} label={t(`Opt-outs per payday, ${a.name}`, `Bajas por día de pago, ${a.name}`)} />
                    </TableCell>
                    <TableCell>{over && <Chip tone="danger">{t("Above 5%", "Más de 5%")}</Chip>}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </AdminTable>
        </div>
      </section>
    </div>
  )
}

// ---- staff roles ------------------------------------------------------------------------

function StaffRoles() {
  const t = useT()
  const me = useStaff()
  const rows: { what: string; support: boolean; admin: boolean }[] = [
    { what: t("See every account, send health and opt-outs (counts)", "Ver cada cuenta, salud de envíos y bajas (cifras)"), support: true, admin: true },
    { what: t("Resend a failed batch", "Reenviar un lote fallido"), support: true, admin: true },
    { what: t("Export a delivery statement (counts only)", "Exportar un informe de entregas (solo cifras)"), support: true, admin: true },
    { what: t("Pause and resume an account's sends", "Pausar y reanudar los envíos de una cuenta"), support: false, admin: true },
    { what: t("Ask an owner for access to answers", "Pedir al dueño acceso a las respuestas"), support: false, admin: true },
    { what: t("Read answers or concern text, or see who raised a concern", "Leer respuestas o el texto de inquietudes, o ver quién la planteó"), support: false, admin: false },
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
      <h1 className="type-step">
        {t("Staff roles.", "Roles del personal.")}{" "}
        <span className="text-muted-foreground">{t("Who can do what in this console.", "Quién puede hacer qué en esta consola.")}</span>
      </h1>
      <CountsOnlyRule />
      <section aria-labelledby="roles-table" className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <SectionHead
          id="roles-table"
          title={t("What each role can do", "Lo que puede hacer cada rol")}
          note={t("Every action needs a reason and is logged on the account with the staff member's name and the time.", "Cada acción necesita un motivo y queda registrada en la cuenta con el nombre y la hora.")}
        />
        <div>
          <AdminTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <Th />
                <Th className="w-32 text-center">{t("Support", "Soporte")}</Th>
                <Th className="w-32 text-center">{t("Admin", "Administrador")}</Th>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.what} className="hover:bg-transparent">
                  <TableCell className="whitespace-normal">{r.what}</TableCell>
                  <TableCell className="text-center">{r.support ? t("Yes", "Sí") : <span className="text-muted-foreground">{t("No", "No")}</span>}</TableCell>
                  <TableCell className="text-center">
                    {r.admin ? t("Yes", "Sí") : <span className="text-muted-foreground">{r.support || r.admin ? t("No", "No") : t("No one", "Nadie")}</span>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </AdminTable>
        </div>
      </section>
      <section aria-labelledby="staff-list" className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <SectionHead id="staff-list" title={t("FairShift staff", "Personal de FairShift")} note={t("In the prototype, switch who you are from the menu in the header.", "En el prototipo, cambia quién eres desde el menú del encabezado.")} />
        <ul className="overflow-hidden rounded-xl bg-white shadow-[var(--shadow-soft)]">
          {STAFF.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 border-t px-4 py-3 first:border-t-0">
              <span className="min-w-0 flex-1">
                <span className="type-label">{s.name}</span>
                <span className="block type-small text-muted-foreground">{s.email}</span>
              </span>
              {s.id === me.id && <Chip tone="blue">{t("You", "Tú")}</Chip>}
              <Chip>{staffRoleName(s.role)}</Chip>
            </li>
          ))}
        </ul>
        <p className="flex items-start gap-2 type-small text-muted-foreground">
          <HugeiconsIcon icon={ChartLineData01Icon} strokeWidth={1.75} aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t(
            "Insurance agents and partner firms never get a login here. What they see, if anything, is a separate view of counts for the businesses they referred.",
            "Los agentes de seguros y empresas socias nunca tienen acceso aquí. Lo que vean, si acaso, es una vista aparte con cifras de los negocios que refirieron."
          )}
        </p>
      </section>
    </div>
  )
}
