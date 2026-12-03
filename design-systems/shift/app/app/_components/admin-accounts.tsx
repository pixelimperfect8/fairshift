"use client"

// The staff console's accounts: a searchable, sortable list of every business,
// and one account in detail (profile, team, pay groups, send history, consent,
// concern counts, staff actions and the audit trail). Concerns show as dates
// and statuses only; answers and who raised them stay with the business.
import { useMemo, useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Download01Icon,
  LeftToRightListBulletIcon,
  LockIcon,
  MoreHorizontalIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  Search01Icon,
  SentIcon,
  Store01Icon,
} from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table"
import { toast } from "@/components/ui/toast"

import {
  ageDays,
  auditFor,
  CAN,
  closedAfter,
  closedInPeriod,
  deliveryCsv,
  failedTotal,
  formatStamp,
  logExport,
  minutes,
  nextPayday,
  num,
  openConcerns,
  optOutRate,
  ownerDecides,
  pauseSends,
  pct,
  reasonName,
  requestAccess,
  resendable,
  resendBatch,
  responseRate,
  resumeSends,
  scheduleName,
  seededRequests,
  slug,
  staffRoleName,
  statusName,
  TARGETS,
  teamRoleName,
  useAdminStore,
  useStaff,
  within2hRate,
  type Account,
  type AccountStatus,
  type AuditEntry,
  type Run,
  type StaffAction,
} from "../_lib/admin-data"
import { formatDate } from "../_lib/data"
import { useT } from "../_lib/i18n"
import { ActionDialog, AdminTable, Chip, ConsoleTab, CountsOnlyRule, InfoTip, LastSendChip, StatusChip, Th } from "./admin-parts"

// ---- the list -------------------------------------------------------------------------

type SortKey = "name" | "status" | "locations" | "workers" | "next" | "response" | "optout" | "concerns"
const STATUSES: AccountStatus[] = ["live", "pilot", "setup", "paused"]

export function AccountsList({ accounts, onOpen }: { accounts: Account[]; onOpen: (id: string) => void }) {
  const t = useT()
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState<AccountStatus | "all">("all")
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "name", dir: 1 })

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const value = (a: Account): string | number => {
      switch (sort.key) {
        case "name":
          return a.name.toLowerCase()
        case "status":
          return STATUSES.indexOf(a.status)
        case "locations":
          return a.locations.length
        case "workers":
          return a.workers
        case "next":
          return nextPayday(a) || "9999"
        case "response":
          return responseRate(a.runs) ?? -1
        case "optout":
          return optOutRate(a)?.rate ?? -1
        case "concerns":
          return openConcerns(a).length
      }
    }
    return accounts
      .filter((a) => status === "all" || a.status === status)
      .filter(
        (a) =>
          !q ||
          [a.name, a.city, a.source.kind === "agent" ? `${a.source.agent} ${a.source.agency}` : ""].join(" ").toLowerCase().includes(q)
      )
      .sort((x, y) => {
        const a = value(x)
        const b = value(y)
        return (a < b ? -1 : a > b ? 1 : 0) * sort.dir
      })
  }, [accounts, query, status, sort])

  const head = (key: SortKey, label: string, right?: boolean) => {
    const on = sort.key === key
    return (
      <Th className={cn(right && "text-right")} aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
        <button
          type="button"
          onClick={() => setSort({ key, dir: on ? (sort.dir === 1 ? -1 : 1) : key === "name" || key === "next" ? 1 : -1 })}
          className={cn("inline-flex items-center gap-1 hover:text-foreground", on ? "text-foreground" : "text-muted-foreground")}
        >
          {label}
          <HugeiconsIcon
            icon={on && sort.dir === -1 ? ArrowDown01Icon : ArrowUp01Icon}
            strokeWidth={2}
            aria-hidden
            className={cn("size-3.5", !on && "opacity-0")}
          />
        </button>
      </Th>
    )
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <h1 className="type-step">
        {t("Accounts.", "Cuentas.")}{" "}
        <span className="text-muted-foreground">{t(`${accounts.length} businesses on FairShift.`, `${accounts.length} negocios en FairShift.`)}</span>
      </h1>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 basis-64">
          <HugeiconsIcon icon={Search01Icon} strokeWidth={1.75} aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search by business, city or agent", "Buscar por negocio, ciudad o agente")}
            aria-label={t("Search accounts", "Buscar cuentas")}
            className="pl-10"
          />
        </div>
        <div role="radiogroup" aria-label={t("Filter by status", "Filtrar por estado")} className="flex h-11 max-w-full shrink-0 items-stretch overflow-x-auto rounded-lg bg-foreground/[0.06] p-0.5">
          {(["all", ...STATUSES] as const).map((s) => {
            const n = s === "all" ? accounts.length : accounts.filter((a) => a.status === s).length
            const on = status === s
            return (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setStatus(s)}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-3 type-small font-medium whitespace-nowrap transition-colors",
                  on ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {s === "all" ? t("All", "Todas") : statusName(s)}
                <span className="text-xs text-muted-foreground tabular-nums">{n}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div>
        <AdminTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {head("name", t("Business", "Negocio"))}
              {head("status", t("Status", "Estado"))}
              {head("locations", t("Locations", "Lugares"), true)}
              {head("workers", t("Workers", "Trabajadores"), true)}
              <Th className="text-muted-foreground">{t("Pay schedule", "Calendario de pago")}</Th>
              {head("next", t("Next payday", "Próximo pago"))}
              {head("response", t("Response", "Respuesta"), true)}
              {head("optout", t("Opt-outs (quarter)", "Bajas (trimestre)"), true)}
              <Th className="text-muted-foreground">{t("Last send", "Último envío")}</Th>
              {head("concerns", t("Open concerns", "Inquietudes abiertas"), true)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((a) => {
              const resp = responseRate(a.runs)
              const q = optOutRate(a)
              const open = openConcerns(a).length
              return (
                <TableRow key={a.id} className="cursor-pointer" onClick={() => onOpen(a.id)}>
                  <TableCell className="max-w-72">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onOpen(a.id)
                      }}
                      className="block max-w-full truncate text-left font-medium hover:underline"
                    >
                      {a.name}
                    </button>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="truncate">{a.city}</span>
                      {a.source.kind === "agent" && <Chip className="py-0">{t("Via agent", "Por agente")}</Chip>}
                      {a.fromPrototype && <Chip tone="blue" className="py-0">{t("Prototype", "Prototipo")}</Chip>}
                    </span>
                  </TableCell>
                  <TableCell><StatusChip status={a.status} /></TableCell>
                  <TableCell className="text-right tabular-nums">{a.locations.length}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(a.workers)}</TableCell>
                  <TableCell>{a.payGroups.length > 1 ? t(`${a.payGroups.length} pay groups`, `${a.payGroups.length} grupos de pago`) : scheduleName(a.payGroups[0].schedule)}</TableCell>
                  <TableCell>{a.status === "paused" ? <span className="text-muted-foreground">{t("On hold", "En espera")}</span> : formatDate(nextPayday(a), "short")}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", resp !== null && resp < TARGETS.response && "text-warning")}>{pct(resp, 0)}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", q && q.rate > TARGETS.optOut && "text-destructive")}>{q ? pct(q.rate) : "–"}</TableCell>
                  <TableCell><LastSendChip account={a} /></TableCell>
                  <TableCell className="text-right tabular-nums">{open || <span className="text-muted-foreground">0</span>}</TableCell>
                </TableRow>
              )
            })}
            {!rows.length && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={10} className="py-10 text-center text-muted-foreground">
                  {t("No accounts match.", "Ninguna cuenta coincide.")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </AdminTable>
      </div>
    </div>
  )
}

// ---- one account ------------------------------------------------------------------------

export type AccountTab = "sends" | "concerns" | "profile" | "audit"

/** The account's sections, shown in the console's pinned tab bar while it is open. */
export function AccountTabs({ account: a, value, onChange }: { account: Account; value: AccountTab; onChange: (v: AccountTab) => void }) {
  const t = useT()
  const store = useAdminStore()
  const open = openConcerns(a).length
  return (
    <Tabs value={value} onValueChange={(v) => onChange(v as AccountTab)} className="min-w-0 max-sm:overflow-x-auto max-sm:[scrollbar-width:none]">
      <TabsList variant="line" aria-label={t(`${a.name} sections`, `Secciones de ${a.name}`)}>
        <ConsoleTab value="sends" icon={SentIcon}>{t("Sends", "Envíos")}</ConsoleTab>
        <ConsoleTab value="concerns" icon={LockIcon} count={open || undefined} warn>{t("Concerns", "Inquietudes")}</ConsoleTab>
        <ConsoleTab value="profile" icon={Store01Icon}>{t("Profile and team", "Perfil y equipo")}</ConsoleTab>
        <ConsoleTab value="audit" icon={LeftToRightListBulletIcon} count={auditFor(a.id, store.log).length}>{t("Audit trail", "Auditoría")}</ConsoleTab>
      </TabsList>
    </Tabs>
  )
}

type Dialog = "pause" | "resume" | "resend" | "export" | "request" | null

type Action = { key: Exclude<Dialog, null>; label: string; icon: typeof PauseIcon; note?: string }

export function AccountDetail({ account: a, tab }: { account: Account; tab: AccountTab; onTab: (v: AccountTab) => void }) {
  const t = useT()
  const staff = useStaff()
  const store = useAdminStore()
  const [dialog, setDialog] = useState<Dialog>(null)
  const can = (x: StaffAction) => CAN[x].includes(staff.role)
  const toResend = a.runs.find((r) => resendable(r) > 0)
  const done = a.runs.filter((r) => r.state === "done")
  const owner = a.team.find((m) => m.role === "owner")?.name ?? t("the owner", "el dueño")
  const [requestPayday, setRequestPayday] = useState(done[0]?.payday ?? "")
  const adminOnly = t("Admins only", "Solo administradores")

  // every staff action, with why it can't be used right now (role or account)
  const resend: Action = {
    key: "resend",
    label: toResend ? t(`Resend ${resendable(toResend)} failed texts`, `Reenviar ${resendable(toResend)} textos fallidos`) : t("Resend failed batch", "Reenviar lote fallido"),
    icon: RefreshIcon,
    note: !can("resend") ? adminOnly : !toResend ? t("Nothing to resend", "Nada que reenviar") : undefined,
  }
  const exportAction: Action = {
    key: "export",
    label: t("Export delivery statement", "Exportar informe de entregas"),
    icon: Download01Icon,
    note: !can("export") ? adminOnly : !a.runs.length ? t("No sends yet", "Sin envíos aún") : undefined,
  }
  const pauseOrResume: Action =
    a.status === "paused"
      ? { key: "resume", label: t("Resume sends", "Reanudar envíos"), icon: PlayIcon, note: !can("resume") ? adminOnly : undefined }
      : {
          key: "pause",
          label: t("Pause sends", "Pausar envíos"),
          icon: PauseIcon,
          note: !can("pause") ? adminOnly : a.status === "setup" ? t("Nothing sending yet", "Aún no hay envíos") : undefined,
        }
  // one primary action: what this account most likely needs
  const primary = a.status === "paused" ? pauseOrResume : toResend ? resend : exportAction
  const more = [resend, exportAction, pauseOrResume].filter((x) => x.key !== primary.key)

  const exportCsv = (reason: string) => {
    const file = `fairshift-${slug(a.name)}-delivery.csv`
    const blob = new Blob([deliveryCsv(a)], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = file
    link.click()
    URL.revokeObjectURL(url)
    logExport(a.id, staff, reason, file)
    toast.add({ type: "success", title: t("Delivery statement downloaded and logged", "Informe de entregas descargado y registrado") })
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <h1 className="type-step">{a.name}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <StatusChip status={a.status} />
              {a.pilotUntil && <Chip tone="blue">{t(`Free pilot through ${formatDate(a.pilotUntil, "short")}`, `Piloto gratis hasta el ${formatDate(a.pilotUntil, "short")}`)}</Chip>}
              {a.union && <Chip>{t("Unionised", "Sindicalizado")}</Chip>}
              {a.source.kind === "agent" && <Chip>{t(`Via ${a.source.agent}, ${a.source.agency}`, `Por ${a.source.agent}, ${a.source.agency}`)}</Chip>}
              {a.fromPrototype && <Chip tone="blue">{t("From the owner prototype", "Del prototipo del dueño")}</Chip>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Tooltip>
              <TooltipTrigger
                render={
                  // disabled buttons don't take hover, so the tooltip sits on a wrapper
                  <span className="inline-flex" tabIndex={primary.note ? 0 : -1} />
                }
              >
                <Button disabled={!!primary.note} onClick={() => setDialog(primary.key)}>
                  <HugeiconsIcon icon={primary.icon} strokeWidth={1.75} data-icon="inline-start" aria-hidden />
                  {primary.label}
                </Button>
              </TooltipTrigger>
              {primary.note && <TooltipContent>{primary.note}</TooltipContent>}
            </Tooltip>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="outline" size="icon" />}
                aria-label={t("More actions", "Más acciones")}
              >
                <HugeiconsIcon icon={MoreHorizontalIcon} strokeWidth={2} aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto min-w-64">
                {more.map((x) => (
                  <DropdownMenuItem key={x.key} disabled={!!x.note} onClick={() => setDialog(x.key)}>
                    <HugeiconsIcon icon={x.icon} strokeWidth={1.75} aria-hidden />
                    <span className="flex flex-col">
                      <span>{x.label}</span>
                      {x.note && <span className="text-xs text-muted-foreground">{x.note}</span>}
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {a.status === "paused" && (
          <p role="status" className="rounded-xl bg-warning/10 px-4 py-3 type-small text-warning">
            {t(
              `Sends paused since ${formatDate(a.pausedSince ?? "", "short")}. No check-ins go out until someone resumes them.`,
              `Envíos en pausa desde el ${formatDate(a.pausedSince ?? "", "short")}. No sale ningún check-in hasta que alguien los reanude.`
            )}
          </p>
        )}
      </div>

      {tab === "sends" && <SendsTab account={a} resent={store.resent} />}
      {tab === "concerns" && (
        <ConcernsTab account={a} owner={owner} canRequest={can("request")} adminOnly={adminOnly} onRequest={() => setDialog("request")} />
      )}
      {tab === "profile" && <ProfileTab account={a} />}
      {tab === "audit" && <AuditTab account={a} />}

      <ActionDialog
        open={dialog === "pause"}
        onOpenChange={(o) => !o && setDialog(null)}
        staff={staff}
        destructive
        title={t(`Pause sends for ${a.name}?`, `¿Pausar los envíos de ${a.name}?`)}
        body={t(
          `No check-ins go out until someone resumes them. The next payday is ${formatDate(nextPayday(a), "short")}: ${num(a.consent.optedIn)} people won't get a text. ${owner} is told by email.`,
          `No sale ningún check-in hasta que alguien los reanude. El próximo pago es el ${formatDate(nextPayday(a), "short")}: ${num(a.consent.optedIn)} personas no recibirán texto. Se avisa a ${owner} por correo.`
        )}
        confirm={t("Pause sends", "Pausar envíos")}
        onConfirm={(reason) => {
          pauseSends(a.id, staff, reason)
          toast.add({ title: t(`Sends paused for ${a.name}`, `Envíos en pausa para ${a.name}`) })
        }}
      />
      <ActionDialog
        open={dialog === "resume"}
        onOpenChange={(o) => !o && setDialog(null)}
        staff={staff}
        title={t(`Resume sends for ${a.name}?`, `¿Reanudar los envíos de ${a.name}?`)}
        body={t(
          `Check-ins start again with the next payday, ${formatDate(nextPayday(a), "short")}. Paydays missed while paused are not sent late. ${owner} is told by email.`,
          `Los check-ins vuelven con el próximo pago, el ${formatDate(nextPayday(a), "short")}. Los pagos perdidos durante la pausa no se envían tarde. Se avisa a ${owner} por correo.`
        )}
        confirm={t("Resume sends", "Reanudar envíos")}
        onConfirm={(reason) => {
          resumeSends(a.id, staff, reason)
          toast.add({ type: "success", title: t(`Sends resumed for ${a.name}`, `Envíos reanudados para ${a.name}`) })
        }}
      />
      {toResend && (
        <ActionDialog
          open={dialog === "resend"}
          onOpenChange={(o) => !o && setDialog(null)}
          staff={staff}
          title={t(`Resend ${resendable(toResend)} failed texts?`, `¿Reenviar ${resendable(toResend)} textos fallidos?`)}
          body={t(
            `The carrier-blocked texts from ${formatDate(toResend.payday, "short")} go out again now. Invalid numbers (${toResend.failed.invalid}) and landlines (${toResend.failed.landline}) are skipped: they need a new number from the business. People who opted out are never texted.`,
            `Los textos bloqueados del ${formatDate(toResend.payday, "short")} se envían otra vez ahora. Los números no válidos (${toResend.failed.invalid}) y fijos (${toResend.failed.landline}) se omiten: necesitan un número nuevo del negocio. Nunca se envía a quien se dio de baja.`
          )}
          confirm={t("Resend", "Reenviar")}
          onConfirm={(reason) => {
            const r = resendBatch(toResend, a.id, staff, reason)
            toast.add({ type: "success", title: t(`${r.count} resent, ${r.delivered} delivered`, `${r.count} reenviados, ${r.delivered} entregados`) })
          }}
        />
      )}
      <ActionDialog
        open={dialog === "export"}
        onOpenChange={(o) => !o && setDialog(null)}
        staff={staff}
        title={t("Export the delivery statement?", "¿Exportar el informe de entregas?")}
        body={t(
          "A CSV with one row per payday: texts sent, delivered, in 2 hours, failures by reason, replies, opt-outs and concern counts. No answers, no concern text and no worker names. The business's full statements stay with the business.",
          "Un CSV con una fila por día de pago: textos enviados, entregados, en 2 horas, fallas por motivo, respuestas, bajas y número de inquietudes. Sin respuestas, sin texto de inquietudes y sin nombres de trabajadores. Los informes completos se quedan con el negocio."
        )}
        confirm={t("Download CSV", "Descargar CSV")}
        onConfirm={exportCsv}
      />
      <ActionDialog
        open={dialog === "request"}
        onOpenChange={(o) => !o && setDialog(null)}
        staff={staff}
        title={t(`Ask ${owner} for access?`, `¿Pedir acceso a ${owner}?`)}
        body={t(
          `${owner} gets the request with your name and reason, and decides. Until they approve, you see counts only. If they approve, access is read only, for one payday, for 24 hours.`,
          `${owner} recibe la solicitud con tu nombre y motivo, y decide. Hasta que apruebe, solo ves cifras. Si aprueba, el acceso es de solo lectura, para un día de pago, por 24 horas.`
        )}
        confirm={t("Send request", "Enviar solicitud")}
        onConfirm={(reason) => {
          requestAccess(a.id, requestPayday || done[0]?.payday || "", staff, reason)
          toast.add({ title: t(`Request sent to ${owner}`, `Solicitud enviada a ${owner}`) })
        }}
      >
        <Field>
          <FieldLabel htmlFor="request-payday">{t("Payday", "Día de pago")}</FieldLabel>
          <Select
            items={done.map((r) => ({ value: r.payday, label: formatDate(r.payday, "long") }))}
            value={requestPayday || null}
            onValueChange={(v) => setRequestPayday((v as string) ?? "")}
          >
            <SelectTrigger id="request-payday" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {done.map((r) => (
                  <SelectItem key={r.id} value={r.payday}>
                    {formatDate(r.payday, "long")}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
      </ActionDialog>
    </div>
  )
}

function SendsTab({ account: a, resent }: { account: Account; resent: Record<string, { count: number; delivered: number }> }) {
  const t = useT()
  const done = a.runs.filter((r) => r.state === "done")
  const q = optOutRate(a)
  if (!a.runs.length)
    return (
      <p className="rounded-xl bg-white px-4 py-6 type-small text-muted-foreground shadow-[var(--shadow-soft)]">
        {t(
          `No sends yet. The first goes out ${formatDate(nextPayday(a), "short")}, once carrier registration is done.`,
          `Aún no hay envíos. El primero sale el ${formatDate(nextPayday(a), "short")}, cuando termine el registro con el operador.`
        )}
      </p>
    )
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-border shadow-[var(--shadow-soft)] sm:grid-cols-4">
        <Num label={t("Response, last 8", "Respuesta, últimos 8")} value={pct(responseRate(done), 0)} bad={(responseRate(done) ?? 1) < TARGETS.response} />
        <Num label={t("Delivered in 2 hours", "Entregados en 2 horas")} value={pct(within2hRate(done))} bad={(within2hRate(done) ?? 1) < TARGETS.within2h} />
        <Num label={t("Opt-outs this quarter", "Bajas este trimestre")} value={q ? pct(q.rate) : "–"} bad={(q?.rate ?? 0) > TARGETS.optOut} />
        <Num label={t("Concerns closed in a pay period", "Inquietudes cerradas en un periodo")} value={pct(closedInPeriod(a.concerns), 0)} bad={(closedInPeriod(a.concerns) ?? 1) < TARGETS.closedInPeriod} />
      </div>
      <AdminTable>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <Th>{t("Payday", "Día de pago")}</Th>
            <Th className="text-right">{t("Sent", "Enviados")}</Th>
            <Th className="text-right">{t("Delivered", "Entregados")}</Th>
            <Th>{t("Failed", "Fallidos")}</Th>
            <Th className="text-right">{t("Replies", "Respuestas")}</Th>
            <Th className="text-right">{t("Opt-outs", "Bajas")}</Th>
            <Th>
              <span className="inline-flex items-center gap-1">
                {t("Timing", "Tiempo")}
                <InfoTip
                  label={t("About timing", "Sobre el tiempo")}
                  text={t(
                    "Target: 99% of deliverable texts within 2 hours of the send starting. The second line is when 99% had landed.",
                    "Meta: 99% de los textos entregables en 2 horas desde que empieza el envío. La segunda línea es cuándo llegó el 99%."
                  )}
                />
              </span>
            </Th>
          </TableRow>
        </TableHeader>
        <TableBody>
          {a.runs.map((r) => (
            <RunRow key={r.id} run={r} account={a} resent={resent[r.id]} />
          ))}
        </TableBody>
      </AdminTable>
    </div>
  )
}

function ConcernsTab({
  account: a,
  owner,
  canRequest,
  adminOnly,
  onRequest,
}: {
  account: Account
  owner: string
  canRequest: boolean
  adminOnly: string
  onRequest: () => void
}) {
  const t = useT()
  const store = useAdminStore()
  const open = openConcerns(a)
  const done = a.runs.filter((r) => r.state === "done")
  const requests = [...seededRequests(), ...store.requests].filter((r) => r.account === a.id).sort((x, y) => (x.at < y.at ? 1 : -1))
  const waiting = requests.find((r) => r.status === "waiting")
  const requestNote = !canRequest ? adminOnly : !done.length ? t("No paydays yet", "Aún no hay pagos") : waiting ? t("A request is waiting", "Hay una solicitud pendiente") : undefined
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <CountsOnlyRule />
      <div className="flex flex-wrap gap-x-8 gap-y-2 type-small">
        <span>{t(`Open: ${open.length}`, `Abiertas: ${open.length}`)}</span>
        <span>{t(`Closed: ${a.concerns.length - open.length}`, `Cerradas: ${a.concerns.length - open.length}`)}</span>
        <span className="text-muted-foreground">{t("Last 8 paydays", "Últimos 8 días de pago")}</span>
      </div>
      {a.concerns.length > 0 && (
        <AdminTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <Th>{t("Raised", "Planteada")}</Th>
              <Th>{t("From payday", "Del día de pago")}</Th>
              <Th>{t("Status", "Estado")}</Th>
              <Th className="text-right">{t("Age or time to close", "Antigüedad o tiempo para cerrar")}</Th>
              <Th className="w-full">
                <span className="inline-flex items-center gap-1">
                  <HugeiconsIcon icon={LockIcon} strokeWidth={1.75} aria-hidden className="size-3.5" />
                  {t("Words and who raised it", "Palabras y quién la planteó")}
                </span>
              </Th>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...a.concerns]
              .sort((x, y) => Number(!!x.closed) - Number(!!y.closed) || (x.raised < y.raised ? 1 : -1))
              .map((c) => {
                const after = closedAfter(c)
                const late = after !== null ? after > c.periodDays : ageDays(c) > c.periodDays
                return (
                  <TableRow key={c.id} className="hover:bg-transparent">
                    <TableCell>{formatDate(c.raised, "short")}</TableCell>
                    <TableCell>{formatDate(c.payday, "short")}</TableCell>
                    <TableCell>
                      {c.closed ? (
                        <Chip tone={late ? "warning" : "success"}>{late ? t("Closed late", "Cerrada tarde") : t("Closed in time", "Cerrada a tiempo")}</Chip>
                      ) : (
                        <Chip tone={late ? "danger" : "warning"}>{late ? t("Open, overdue", "Abierta, atrasada") : t("Open", "Abierta")}</Chip>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {after !== null ? t(`${after} days to close`, `${after} días para cerrar`) : t(`${ageDays(c)} days open`, `${ageDays(c)} días abierta`)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{t("With the business", "Con el negocio")}</TableCell>
                  </TableRow>
                )
              })}
          </TableBody>
        </AdminTable>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-xl bg-white p-4 shadow-[var(--shadow-soft)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-72">
            <p className="type-label">{t("Need to see answers for support?", "¿Hace falta ver respuestas para dar soporte?")}</p>
            <p className="type-small text-muted-foreground">
              {t(
                `Ask ${owner}. Access is for one payday, read only, for 24 hours, and every view is logged.`,
                `Pídeselo a ${owner}. El acceso es para un día de pago, solo lectura, por 24 horas, y cada vista queda registrada.`
              )}
            </p>
          </div>
          <div className="flex flex-col items-start gap-1">
            <Button variant="outline" disabled={!!requestNote} onClick={onRequest}>
              <HugeiconsIcon icon={LockIcon} strokeWidth={1.75} data-icon="inline-start" aria-hidden />
              {t("Request access", "Pedir acceso")}
            </Button>
            {requestNote && <span className="px-1 text-xs text-muted-foreground">{requestNote}</span>}
          </div>
        </div>
        {requests.length > 0 && (
          <ul className="border-t">
            {requests.map((r) => (
              <li key={r.id} className="grid grid-cols-[minmax(0,1fr)] gap-2 border-b py-3 last:border-b-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2 type-small">
                  <Chip tone={r.status === "approved" ? "success" : r.status === "declined" ? "neutral" : "warning"}>
                    {r.status === "approved" ? t("Approved", "Aprobada") : r.status === "declined" ? t("Declined", "Rechazada") : t("Waiting for the owner", "Esperando al dueño")}
                  </Chip>
                  <span>
                    {t(`Payday ${formatDate(r.payday, "short")} · asked by ${r.by}, ${formatStamp(r.at)}`, `Pago del ${formatDate(r.payday, "short")} · pedida por ${r.by}, ${formatStamp(r.at)}`)}
                    {r.decidedBy && ` · ${r.decidedBy}, ${formatStamp(r.decidedAt!)}`}
                  </span>
                </div>
                {r.status === "waiting" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <InfoTip
                        label={t("About this control", "Sobre este control")}
                        text={t(
                          "Prototype only. In the product the owner answers from their own dashboard, not here.",
                          "Solo en el prototipo. En el producto el dueño responde desde su propio panel, no aquí."
                        )}
                      />
                      {t("Prototype, as the owner:", "Prototipo, como el dueño:")}
                    </span>
                    <Button size="xs" variant="outline" onClick={() => ownerDecides(r.id, true, owner)}>{t("Approve", "Aprobar")}</Button>
                    <Button size="xs" variant="ghost" onClick={() => ownerDecides(r.id, false, owner)}>{t("Decline", "Rechazar")}</Button>
                  </div>
                )}
                {r.status === "approved" && (
                  <p className="type-small text-muted-foreground">
                    {t(
                      "In the product this opens that payday's record, read only, for 24 hours, with every view logged. The prototype shows no answers here.",
                      "En el producto esto abre el registro de ese día de pago, solo lectura, por 24 horas, con cada vista registrada. El prototipo no muestra respuestas aquí."
                    )}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function ProfileTab({ account: a }: { account: Account }) {
  const t = useT()
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
      <SideBlock title={t("Profile", "Perfil")}>
        <Facts
          rows={[
            [t("Industry", "Sector"), t(a.industry[0], a.industry[1])],
            [t("City", "Ciudad"), a.city],
            [t("On FairShift since", "En FairShift desde"), formatDate(a.joined, "short")],
            [t("Signed up", "Alta"), a.source.kind === "agent" ? t(`Through ${a.source.agency}`, `Por ${a.source.agency}`) : t("Directly", "Directa")],
            [t("Carrier registration", "Registro con el operador"), a.carrier === "registered" ? t("Registered", "Registrado") : t("Pending", "Pendiente")],
          ]}
        />
      </SideBlock>
      <SideBlock title={t("Pay groups", "Grupos de pago")}>
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
          {a.payGroups.map((g) => (
            <li key={g.name[0]} className="type-small">
              <p className="type-label">{t(g.name[0], g.name[1])}</p>
              <p className="text-muted-foreground">
                {t(
                  `${scheduleName(g.schedule)} · ${num(g.workers)} workers · next ${formatDate(g.nextPayday, "short")}`,
                  `${scheduleName(g.schedule)} · ${num(g.workers)} trabajadores · próximo ${formatDate(g.nextPayday, "short")}`
                )}
              </p>
            </li>
          ))}
        </ul>
      </SideBlock>
      <SideBlock title={t("Consent", "Consentimiento")}>
        <Facts
          rows={[
            [t("Opted in", "Aceptaron"), num(a.consent.optedIn)],
            [t("Invited, no answer yet", "Invitados, sin respuesta"), num(a.consent.invited)],
            [t("Declined", "Rechazaron"), num(a.consent.declined)],
            [t("Opted out", "Se dieron de baja"), num(a.consent.optedOut)],
            [t("Number failed", "Número fallido"), num(a.consent.badNumber)],
          ]}
        />
      </SideBlock>
      <SideBlock title={t(`Locations (${a.locations.length})`, `Lugares (${a.locations.length})`)}>
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-1 type-small">
          {a.locations.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </SideBlock>
      <SideBlock title={t("Team", "Equipo")}>
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
          {a.team.map((m) => (
            <li key={m.email || m.name} className="flex items-start justify-between gap-2 type-small">
              <span className="min-w-0">
                <span className="block type-label">{m.name}</span>
                <span className="block truncate text-muted-foreground">{m.email}</span>
              </span>
              <Chip>{teamRoleName(m.role)}</Chip>
            </li>
          ))}
        </ul>
      </SideBlock>
    </div>
  )
}

function AuditTab({ account: a }: { account: Account }) {
  const t = useT()
  const store = useAdminStore()
  const trail = auditFor(a.id, store.log)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <p className="type-small text-muted-foreground">
        {t("Append only: entries can't be edited or removed.", "Solo se agrega: las entradas no se editan ni se borran.")}
      </p>
      {trail.length ? (
        <ol className="overflow-hidden rounded-xl bg-white shadow-[var(--shadow-soft)]">
          {trail.map((e) => (
            <AuditRow key={e.id} entry={e} />
          ))}
        </ol>
      ) : (
        <p className="rounded-xl bg-white px-4 py-6 type-small text-muted-foreground shadow-[var(--shadow-soft)]">
          {t("No staff actions on this account yet.", "Aún no hay acciones del personal en esta cuenta.")}
        </p>
      )}
    </div>
  )
}


function RunRow({ run: r, account: a, resent }: { run: Run; account: Account; resent?: { count: number; delivered: number } }) {
  const t = useT()
  const rate = within2hRate([r])
  const late = r.state === "done" && rate !== null && rate < TARGETS.within2h
  const reasons = (["invalid", "carrier", "landline", "optedOut"] as const).filter((k) => r.failed[k] > 0)
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell>
        <span className="block">{formatDate(r.payday, "short")}</span>
        {a.payGroups.length > 1 && <span className="block text-xs text-muted-foreground">{t(a.payGroups[r.group].name[0], a.payGroups[r.group].name[1])}</span>}
      </TableCell>
      <TableCell className="text-right tabular-nums">{num(r.sent)}</TableCell>
      <TableCell className="text-right tabular-nums">{num(r.delivered)}</TableCell>
      <TableCell className="whitespace-normal">
        <span className="tabular-nums">{num(failedTotal(r))}</span>
        {reasons.length > 0 && (
          <span className="block text-xs text-muted-foreground">{reasons.map((k) => `${reasonName(k)} ${r.failed[k]}`).join(", ")}</span>
        )}
        {resent && (
          <span className="block text-xs text-success">
            {t(`Resent ${resent.count}, ${resent.delivered} delivered`, `Reenviados ${resent.count}, ${resent.delivered} entregados`)}
          </span>
        )}
      </TableCell>
      <TableCell className="text-right tabular-nums">{num(r.replies)}</TableCell>
      <TableCell className="text-right tabular-nums">{num(r.optOuts)}</TableCell>
      <TableCell>
        {r.state === "sending" ? (
          <Chip tone="blue">{t("Sending now", "Enviando")}</Chip>
        ) : (
          <span className="flex flex-col items-start gap-0.5">
            <Chip tone={late ? "danger" : "success"}>{t(`${pct(rate)} in 2 hours`, `${pct(rate)} en 2 horas`)}</Chip>
            <span className="text-xs text-muted-foreground">{t(`99% at ${minutes(r.minutesTo99)}`, `99% a las ${minutes(r.minutesTo99)}`)}</span>
          </span>
        )}
      </TableCell>
    </TableRow>
  )
}

function AuditRow({ entry: e }: { entry: AuditEntry }) {
  const t = useT()
  const [payday, count, delivered] = (e.detail ?? "").split("|")
  const what: Record<AuditEntry["kind"], string> = {
    pause: t("Paused sends", "Pausó los envíos"),
    resume: t("Resumed sends", "Reanudó los envíos"),
    resend: t(
      `Resent failed batch from ${formatDate(payday, "short")}: ${count} resent, ${delivered} delivered`,
      `Reenvió el lote fallido del ${formatDate(payday, "short")}: ${count} reenviados, ${delivered} entregados`
    ),
    export: t(`Exported delivery statement (${e.detail})`, `Exportó el informe de entregas (${e.detail})`),
    request: t(`Asked the owner for access, payday ${formatDate(e.detail ?? "", "short")}`, `Pidió acceso al dueño, pago del ${formatDate(e.detail ?? "", "short")}`),
    approved: t(`Approved access, payday ${formatDate(e.detail ?? "", "short")}`, `Aprobó el acceso, pago del ${formatDate(e.detail ?? "", "short")}`),
    declined: t(`Declined access, payday ${formatDate(e.detail ?? "", "short")}`, `Rechazó el acceso, pago del ${formatDate(e.detail ?? "", "short")}`),
    viewed: t("Viewed answers", "Vio respuestas"),
  }
  return (
    <li className="grid grid-cols-[minmax(0,1fr)] gap-1 border-t px-4 py-3 first:border-t-0 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4">
      <time dateTime={e.at} className="type-small text-muted-foreground tabular-nums">
        {formatStamp(e.at)}
      </time>
      <div className="min-w-0 type-small">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium">{e.staff}</span>
          <Chip>{e.role === "owner" ? t("Business owner", "Dueño del negocio") : staffRoleName(e.role)}</Chip>
          <span>{what[e.kind]}</span>
        </p>
        {e.reason && <p className="mt-1 text-muted-foreground">{t(`Reason: ${e.reason}`, `Motivo: ${e.reason}`)}</p>}
      </div>
    </li>
  )
}

function Num({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return (
    <div className="bg-white px-4 py-3">
      <p className="type-small text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-[1.35rem] tracking-[-0.02em] tabular-nums", bad && "text-warning")}>{value}</p>
    </div>
  )
}

function SideBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-3 border-t pt-4">
      <h2 className="type-label">{title}</h2>
      {children}
    </section>
  )
}

function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[minmax(0,1fr)] gap-1.5 type-small">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="text-right tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  )
}
