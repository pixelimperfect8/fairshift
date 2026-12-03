"use client"

// Small pieces the staff console shares: chips, a sparkline, a metric tile
// against its target, the "staff see counts only" rule, and the confirmation
// dialog every staff action goes through (a reason is required and logged).
import { useId, useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import { InformationCircleIcon, LockIcon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

import { useT } from "../_lib/i18n"
import {
  lastSend,
  minutes,
  num,
  statusName,
  type Account,
  type AccountStatus,
  type Staff,
} from "../_lib/admin-data"

export type Tone = "neutral" | "blue" | "success" | "warning" | "danger"

export function Chip({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 truncate rounded-[4px] px-1.5 py-0.5 text-xs whitespace-nowrap",
        tone === "neutral" && "bg-[var(--paper-2)] text-muted-foreground",
        tone === "blue" && "bg-primary/10 text-primary",
        tone === "success" && "bg-success/12 text-success",
        tone === "warning" && "bg-warning/14 text-warning",
        tone === "danger" && "bg-destructive/10 text-destructive",
        className
      )}
    >
      {children}
    </span>
  )
}

const statusTone: Record<AccountStatus, Tone> = { setup: "neutral", live: "success", pilot: "blue", paused: "warning" }

export function StatusChip({ status }: { status: AccountStatus }) {
  return <Chip tone={statusTone[status]}>{statusName(status)}</Chip>
}

/** The last send in a chip: sending now, late, failures to resend, on time. */
export function LastSendChip({ account }: { account: Account }) {
  const t = useT()
  const s = lastSend(account)
  switch (s.kind) {
    case "none":
      return <Chip>{t("No sends yet", "Sin envíos aún")}</Chip>
    case "paused":
      return <Chip tone="warning">{t("Paused", "En pausa")}</Chip>
    case "sending":
      return <Chip tone="blue">{t("Sending now", "Enviando")}</Chip>
    case "late":
      return <Chip tone="danger">{t(`Late, 99% at ${minutes(s.run.minutesTo99)}`, `Tarde, 99% a las ${minutes(s.run.minutesTo99)}`)}</Chip>
    case "failures":
      return <Chip tone="warning">{t(`${num(s.run.failed.carrier)} to resend`, `${num(s.run.failed.carrier)} por reenviar`)}</Chip>
    default:
      return <Chip tone="success">{t("On time", "A tiempo")}</Chip>
  }
}

/**
 * A minimal line over 8 points in the one blue, with the target as a dashed
 * hairline. Gaps (no data that week) break the line rather than invent a value.
 */
export function Sparkline({
  values,
  target,
  min,
  max,
  label,
  className,
}: {
  values: (number | null)[]
  target?: number
  min?: number
  max?: number
  label: string
  className?: string
}) {
  const W = 120
  const H = 32
  const real = values.filter((v): v is number => v !== null)
  const lo = min ?? Math.min(...real, target ?? Infinity)
  const hi = max ?? Math.max(...real, target ?? -Infinity)
  const span = hi - lo || 1
  const x = (i: number) => (i / (values.length - 1)) * (W - 4) + 2
  const y = (v: number) => H - 3 - ((v - lo) / span) * (H - 6)
  const segments: string[] = []
  let seg = ""
  values.forEach((v, i) => {
    if (v === null) {
      if (seg) segments.push(seg)
      seg = ""
      return
    }
    seg += `${seg ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`
  })
  if (seg) segments.push(seg)
  const lastI = values.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0).pop()
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className={cn("h-8 w-[120px] overflow-visible", className)}>
      {target !== undefined && target >= lo && target <= hi && (
        <line x1={0} x2={W} y1={y(target)} y2={y(target)} stroke="currentColor" strokeOpacity={0.28} strokeDasharray="2 3" strokeWidth={1} />
      )}
      {segments.map((d) => (
        <path key={d} d={d} fill="none" stroke="var(--primary)" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      ))}
      {lastI !== undefined && values[lastI] !== null && <circle cx={x(lastI)} cy={y(values[lastI]!)} r={2.25} fill="var(--primary)" />}
    </svg>
  )
}

/** Small bars over 8 weeks: counts, not rates. */
export function Bars({ values, label, className }: { values: number[]; label: string; className?: string }) {
  const W = 120
  const H = 32
  const hi = Math.max(1, ...values)
  const bw = W / values.length
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className={cn("h-8 w-[120px]", className)}>
      {values.map((v, i) => {
        const h = Math.max(v ? 2 : 1, (v / hi) * (H - 2))
        return (
          <rect
            key={i}
            x={i * bw + 1.5}
            y={H - h}
            width={bw - 3}
            height={h}
            rx={1}
            fill={v ? "var(--primary)" : "currentColor"}
            fillOpacity={v ? (i === values.length - 1 ? 1 : 0.55) : 0.15}
          />
        )
      })}
    </svg>
  )
}

/**
 * One health number: the value, its PRD target, met or at risk, and the last
 * 8 weeks under it. With no target it is just a count.
 */
export function Metric({
  label,
  value,
  detail,
  target,
  met,
  trend,
  info,
}: {
  /** how it is counted, in a tooltip by the label */
  info?: string
  label: string
  value: string
  detail?: string
  /** "Target 99%" */
  target?: string
  met?: boolean | null
  trend?: React.ReactNode
}) {
  const t = useT()
  return (
    <div className="flex min-w-0 flex-col gap-2 bg-white px-4 py-4">
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-start gap-1 type-small text-muted-foreground">
          {label}
          {info && <InfoTip text={info} label={t("How this is counted", "Cómo se cuenta")} />}
        </p>
        {target !== undefined &&
          (met === null || met === undefined ? (
            <Chip>{t("No data", "Sin datos")}</Chip>
          ) : met ? (
            <Chip tone="success">{t("Met", "Cumplido")}</Chip>
          ) : (
            <Chip tone="warning">{t("At risk", "En riesgo")}</Chip>
          ))}
      </div>
      <p className="text-[1.75rem] leading-none font-[450] tracking-[-0.03em] tabular-nums">{value}</p>
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <p className="type-small text-muted-foreground">
          {[target, detail].filter(Boolean).join(" · ")}
        </p>
        {trend && <div className="text-foreground">{trend}</div>}
      </div>
    </div>
  )
}

/** A section heading with an optional line under it and actions on the right. */
export function SectionHead({ id, title, note, children }: { id?: string; title: string; note?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 id={id} className="type-row">
          {title}
        </h2>
        {note && <p className="mt-1 max-w-[46rem] type-small text-muted-foreground">{note}</p>}
      </div>
      {children}
    </div>
  )
}

/** The privacy rule, said the same way everywhere it applies. */
export function CountsOnlyRule({ compact }: { compact?: boolean }) {
  const t = useT()
  return (
    <div className="flex items-start gap-3 rounded-xl bg-[var(--paper-2)] px-4 py-3">
      <HugeiconsIcon icon={LockIcon} strokeWidth={1.75} aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="type-small">
        <p className="font-medium">{t("Answers stay with the business. Staff see counts only.", "Las respuestas se quedan con el negocio. El personal solo ve cifras.")}</p>
        {!compact && (
          <p className="mt-1 text-muted-foreground">
            {t(
              "No one at FairShift, and no agent or partner firm, can read an employee's answers or a concern's words, or see who raised it. Here you see how many, how old and whether they were closed. If support ever needs more, an admin asks the owner, and the owner decides. Every request and answer is logged.",
              "Nadie en FairShift, ni agentes ni empresas socias, puede leer las respuestas de un empleado ni las palabras de una inquietud, ni ver quién la planteó. Aquí ves cuántas hay, su antigüedad y si se cerraron. Si soporte necesita más, un administrador se lo pide al dueño y el dueño decide. Cada solicitud y respuesta queda registrada."
            )}
          </p>
        )}
      </div>
    </div>
  )
}

/**
 * Every staff action goes through this: what will happen, who is doing it,
 * and a reason (required) that goes on the account's audit trail.
 */
export function ActionDialog({
  open,
  onOpenChange,
  title,
  body,
  confirm,
  destructive,
  staff,
  onConfirm,
  children,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  body: React.ReactNode
  confirm: string
  destructive?: boolean
  staff: Staff
  onConfirm: (reason: string) => void
  /** extra fields above the reason */
  children?: React.ReactNode
}) {
  const t = useT()
  const id = useId()
  const [reason, setReason] = useState("")
  const [tried, setTried] = useState(false)
  const short = reason.trim().length < 10
  const close = (o: boolean) => {
    if (!o) {
      setReason("")
      setTried(false)
    }
    onOpenChange(o)
  }
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault()
            setTried(true)
            if (short) return
            onConfirm(reason.trim())
            close(false)
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription render={<div />}>{body}</DialogDescription>
          </DialogHeader>
          {children}
          <Field data-invalid={tried && short ? true : undefined}>
            <FieldLabel htmlFor={`${id}-reason`}>{t("Reason (required)", "Motivo (obligatorio)")}</FieldLabel>
            <Textarea
              id={`${id}-reason`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              aria-invalid={tried && short ? true : undefined}
              placeholder={t("What happened, and who asked. A ticket number helps.", "Qué pasó y quién lo pidió. Un número de ticket ayuda.")}
            />
            <FieldDescription className={cn(tried && short && "text-destructive")}>
              {tried && short
                ? t("Write at least 10 characters.", "Escribe al menos 10 caracteres.")
                : t(
                    `Logged with your name (${staff.name}) and the time. The log can't be edited.`,
                    `Se registra con tu nombre (${staff.name}) y la hora. El registro no se puede editar.`
                  )}
            </FieldDescription>
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => close(false)}>
              {t("Cancel", "Cancelar")}
            </Button>
            <Button type="submit" variant={destructive ? "destructive" : "default"}>
              {confirm}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/**
 * A table on a raised surface whose column heads pin under the console's
 * sticky header (--admin-top). Clip, not hidden, keeps the rounded corners
 * without breaking sticky; below lg the table scrolls sideways instead.
 */
export function AdminTable({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-xl bg-white shadow-[var(--shadow-soft)]", className)} style={{ overflow: "clip" }}>
      <div className="max-lg:overflow-x-auto">
        <table className="w-full text-sm">{children}</table>
      </div>
    </div>
  )
}

/** A column head that sticks, with a solid background and a hairline under it. */
export function Th({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      className={cn(
        "h-11 bg-white px-3 text-left align-middle font-medium whitespace-nowrap text-muted-foreground shadow-[inset_0_-1px_0_var(--border)] lg:sticky lg:top-[var(--admin-top,0px)] lg:z-10",
        className
      )}
      {...props}
    />
  )
}

/** An info mark that explains a number or a control in a tooltip. */
export function InfoTip({ text, label }: { text: string; label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            className="inline-grid size-5 shrink-0 place-items-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
          />
        }
      >
        <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={1.75} aria-hidden className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent className="max-w-72">{text}</TooltipContent>
    </Tooltip>
  )
}

/** A tab like the dashboard's: icon on a warm tile (blue when selected), label, count chip. */
export function ConsoleTab({
  value,
  icon,
  count,
  warn,
  children,
}: {
  value: string
  icon: typeof LockIcon
  count?: number
  warn?: boolean
  children: React.ReactNode
}) {
  return (
    <TabsTrigger value={value} className="group/tab after:bg-primary max-sm:px-1.5">
      <span
        aria-hidden
        className="grid size-6 shrink-0 place-items-center rounded-md bg-[var(--paper-2)] text-muted-foreground transition-colors group-aria-selected/tab:text-primary group-data-[active]/tab:text-primary max-sm:hidden"
      >
        <HugeiconsIcon icon={icon} strokeWidth={1.75} className="size-3.5" />
      </span>
      {children}
      {count !== undefined && (
        <span
          className={cn(
            "inline-flex min-w-5 items-center justify-center rounded-[4px] px-1 text-xs tabular-nums",
            warn ? "bg-warning/14 text-warning" : "bg-foreground/[0.06] text-muted-foreground"
          )}
        >
          {count}
        </span>
      )}
    </TabsTrigger>
  )
}
