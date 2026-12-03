"use client"

// Pieces of the set-up dashboard: dates, the shortcut past setup, the
// Needs you / All records / Roster tabs, and the all-clear state.
import { useEffect, useRef, useState } from "react"
import { cn } from "cn"

import {
  formatDate,
  guessMapping,
  parseCsv,
  rowsToWorkers,
  sampleCsv,
  sampleFileName,
  sampleProfile,
  todayISO,
  workerIssue,
} from "../_lib/data"
import { tr, useT } from "../_lib/i18n"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  CheckmarkCircle02Icon,
  File01Icon,
  InboxIcon,
  LeftToRightListBulletIcon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { newId, setState } from "../_lib/store"
import { sampleRemoved } from "../_lib/consent"
import { sampleTeam } from "../_lib/team"

// ---- dates --------------------------------------------------------------------

const toDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d)
}

/** Whole days from one date to a later one. */
export const daysBetween = (from: string, to: string) =>
  Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000)

export const daysUntil = (iso: string) => daysBetween(todayISO(), iso)

export const inDays = (n: number) =>
  n <= 0
    ? tr("today", "hoy")
    : n === 1
      ? tr("tomorrow", "mañana")
      : tr(`in ${n} days`, `en ${n} días`)

// ---- a shortcut past setup ----------------------------------------------------

/**
 * Loads the sample farm and its roster (leaving out the rows the sample file
 * gets wrong on purpose) and turns the check-in on, so a reviewer can go
 * straight to the dashboard without walking through setup.
 */
export function loadSampleDashboard() {
  const profile = sampleProfile()
  const sheet = { fileName: sampleFileName, ...parseCsv(sampleCsv) }
  const all = rowsToWorkers(
    sheet,
    guessMapping(sheet.headers),
    profile.locations,
    newId
  )
  const workers = all.filter((w) => !workerIssue(w, all, profile.locations))
  setState(() => ({
    profile,
    profileSaved: true,
    workers,
    live: true,
    sampleAddressed: false,
    addressed: {},
    team: sampleTeam(),
    // one person taken off the roster a few paydays back (his past is in consent.ts)
    removed: [{ ...sampleRemoved, id: newId(), removedOn: "", removedAt: "11:30 AM", removedBy: profile.contactName }],
  }))
  window.scrollTo({ top: 0, behavior: "instant" })
}

// ---- the sticky band and its tab bar ---------------------------------------------

/** the header's height, and how much of the band stays in view when pinned */
export const HEADER = 64
export const STRIP = 16

/**
 * The blue mesh band at the top of a screen with tabs. It pins as you scroll:
 * it slides up under the header until only its bottom 16px of gradient shows,
 * and the tab bar pins just below that strip (the dashboard, setup, Team and
 * access all work this way).
 */
export function StickyBand({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState<number | undefined>(undefined)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setTop(HEADER + STRIP - el.offsetHeight)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={ref} className="fs-band-blue sticky z-20" style={{ top }}>
      {children}
    </div>
  )
}

/**
 * True once an action in the band (its one primary button) has slid fully
 * under the header, so the pinned tab bar can show its copy and the two never
 * show at once.
 */
export function useCovered(ref: React.RefObject<HTMLElement | null>, enabled = true) {
  const [covered, setCovered] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || !enabled) return
    const io = new IntersectionObserver(
      ([entry]) => setCovered(!entry.isIntersecting && entry.boundingClientRect.top < HEADER),
      { rootMargin: `-${HEADER}px 0px 0px 0px`, threshold: 0 }
    )
    io.observe(el)
    return () => {
      io.disconnect()
      setCovered(false)
    }
  }, [ref, enabled])
  return covered
}

export type BandTab<V extends string> = {
  value: V
  icon: typeof InboxIcon
  label: string
  /** a shorter label for a phone */
  short?: string
  /** a count chip, set close to the label; left out when undefined */
  count?: number
  /** amber for things waiting on someone, quiet otherwise */
  tone?: "warning" | "quiet"
}

/**
 * Line tabs under the band, full width on the band's tone, pinned under the
 * header (or under the band's strip). Each tab has its icon in a small tinted
 * tile, its label and a count; the selected one is underlined in blue. On a
 * phone the bar scrolls sideways. The band's primary action joins the far
 * right of the bar once it is pinned.
 */
export function BandTabs<V extends string>({
  value,
  onChange,
  tabs,
  label,
  top = HEADER + STRIP,
  actions,
  actionsVisible,
}: {
  value: V
  onChange: (v: V) => void
  tabs: BandTab<V>[]
  /** what the tab list is, for screen readers */
  label: string
  /** where it pins, in px from the top of the window (the header is 64px tall) */
  top?: number
  /** shown at the far right of the bar, only while it is pinned */
  actions?: React.ReactNode
  /** set to decide when the actions show; otherwise they show while the bar is pinned */
  actionsVisible?: boolean
}) {
  // a marker just above the bar: once it scrolls past the pin line, the bar is stuck
  const sentinel = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver(
      ([entry]) =>
        setStuck(!entry.isIntersecting && entry.boundingClientRect.top < top),
      { rootMargin: `-${top}px 0px 0px 0px`, threshold: 0 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [top])

  // switching tabs while the bar is pinned starts the new tab at its top,
  // with the bar still pinned, rather than somewhere down a different page
  const change = (v: V) => {
    onChange(v)
    const el = sentinel.current
    if (!el) return
    const y = el.getBoundingClientRect().top + window.scrollY - top + 1
    if (window.scrollY > y) window.scrollTo({ top: y })
  }

  const show = actionsVisible ?? stuck
  return (
    <>
      <div ref={sentinel} aria-hidden className="-mb-px h-px" />
      <div
        data-dash-tabs
        className="sticky z-30 bg-[var(--band)]"
        style={{ top }}
      >
        <div className="fs-wrap flex items-center justify-between gap-4 pt-3">
          {/* more tabs than a phone holds: there they scroll sideways, never wrap */}
          <Tabs
            value={value}
            onValueChange={(v) => change(v as V)}
            className="min-w-0 max-sm:overflow-x-auto max-sm:[scrollbar-width:none]"
          >
            <TabsList variant="line" aria-label={label}>
              {tabs.map((tab) => (
                <TabsTrigger key={tab.value} value={tab.value} className={tabClass}>
                  <TabIcon icon={tab.icon} />
                  {tab.short ? (
                    <>
                      <span className="sm:hidden">{tab.short}</span>
                      <span className="max-sm:hidden">{tab.label}</span>
                    </>
                  ) : (
                    tab.label
                  )}
                  {tab.count !== undefined && <CountChip count={tab.count} tone={tab.tone} />}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {actions && (
            // always in place, so it can animate both ways: it rises in and
            // fades up when shown, and drops away when hidden. Left out on a
            // phone, where the tabs take the whole bar
            <div
              inert={!show}
              aria-hidden={!show}
              className={cn(
                "-mt-3 flex shrink-0 items-center gap-2 self-stretch max-sm:hidden transition-[opacity,translate] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
                show
                  ? "translate-y-0 opacity-100"
                  : "pointer-events-none translate-y-3 opacity-0"
              )}
            >
              {actions}
            </div>
          )}
        </div>
      </div>
    </>
  )
}

/** a tab's count, set close to its label: amber when something waits, quiet otherwise */
export function CountChip({ count, tone = "quiet" }: { count: number; tone?: "warning" | "quiet" }) {
  return (
    <span
      className={cn(
        "inline-flex min-w-5 items-center justify-center rounded-[4px] px-1 text-xs tabular-nums",
        tone === "warning"
          ? "bg-warning/14 text-warning"
          : "bg-foreground/[0.06] text-muted-foreground"
      )}
    >
      {count}
    </span>
  )
}

// ---- the views of the set-up dashboard ------------------------------------------

export type DashView = "needs" | "records" | "roster" | "statements"

/**
 * "Needs you", "All records", "Roster" and "Statements", as line tabs under
 * the top band, so what to act on, the full history and who gets the check-in
 * are never one long page.
 */
export function DashTabs({
  value,
  onChange,
  openCount,
  workerCount,
  top = HEADER,
  actions,
  actionsVisible,
}: {
  value: DashView
  onChange: (v: DashView) => void
  openCount: number
  /** how many people are on the roster, shown quietly on its tab; leave out for no Roster tab */
  workerCount?: number
  /** where it pins, in px from the top of the window (the header is 64px tall) */
  top?: number
  /** shown at the far right of the bar, only while it is pinned */
  actions?: React.ReactNode
  /** set to decide when the actions show; otherwise they show while the bar is pinned */
  actionsVisible?: boolean
}) {
  const t = useT()
  const tabs: BandTab<DashView>[] = [
    {
      value: "needs",
      icon: InboxIcon,
      label: t("Needs you", "Te necesita"),
      count: openCount > 0 ? openCount : undefined,
      tone: "warning",
    },
    {
      value: "records",
      icon: LeftToRightListBulletIcon,
      label: t("All records", "Todos los registros"),
      // shorter on a phone, so the tabs fit
      short: t("Records", "Registros"),
    },
    ...(workerCount !== undefined
      ? [{ value: "roster" as const, icon: UserGroupIcon, label: t("Roster", "Trabajadores"), count: workerCount }]
      : []),
    { value: "statements", icon: File01Icon, label: t("Statements", "Informes") },
  ]
  return (
    <BandTabs
      value={value}
      onChange={onChange}
      tabs={tabs}
      label={t("Dashboard sections", "Secciones del panel")}
      top={top}
      actions={actions}
      actionsVisible={actionsVisible}
    />
  )
}

/** each tab: blue underline when selected, a little narrower on a phone */
export const tabClass = "group/tab after:bg-primary max-sm:px-1.5"

/**
 * A tab's icon, on a small tile in the same warm grey as the message bubbles.
 * Left out on a phone, where the tabs only fit by their words.
 */
export function TabIcon({ icon }: { icon: typeof InboxIcon }) {
  return (
    <span
      aria-hidden
      className="grid size-6 shrink-0 place-items-center rounded-md max-sm:hidden bg-[var(--paper-2)] text-muted-foreground transition-colors group-data-[active]/tab:text-primary group-aria-selected/tab:text-primary"
    >
      <HugeiconsIcon icon={icon} strokeWidth={1.75} className="size-3.5" />
    </span>
  )
}

// ---- when nothing is open ---------------------------------------------------------

/**
 * The Needs you tab once every concern is addressed: a clear "nothing needs
 * you" with when the next check-in goes out, and a way to the record.
 */
export function AllClear({
  paydays,
  nextPayday,
  workers,
  onRecords,
  where,
}: {
  paydays: number
  nextPayday: string
  workers: number
  onRecords: () => void
  /** for someone who sees only some locations: their names, so it doesn't claim the whole business is clear */
  where?: string
}) {
  const t = useT()
  return (
    <Empty className="py-16 sm:py-24">
      <EmptyHeader>
        {/* a fresh lime-to-mint tile and a clean green check */}
        <EmptyMedia
          variant="icon"
          className="bg-[linear-gradient(135deg,rgb(190_242_100/0.26),rgb(74_222_128/0.2))] text-[#16a34a]"
        >
          <HugeiconsIcon
            icon={CheckmarkCircle02Icon}
            strokeWidth={2}
            aria-hidden
          />
        </EmptyMedia>
        <EmptyTitle>
          {t("Nothing needs your attention.", "Nada necesita tu atención.")}
        </EmptyTitle>
        <EmptyDescription>
          {where ? t(
            `Nothing is open at ${where}. The next check-in goes out ${formatDate(nextPayday)} to ${workers} workers.`,
            `No hay nada abierto en ${where}. El próximo check-in sale el ${formatDate(nextPayday)} a ${workers} trabajadores.`
          ) : t(
            `Every concern from ${paydays} paydays is addressed. The next check-in goes out ${formatDate(nextPayday)} to ${workers} workers.`,
            `Cada inquietud de ${paydays} días de pago está atendida. El próximo check-in sale el ${formatDate(nextPayday)} a ${workers} trabajadores.`
          )}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" onClick={onRecords}>
          {t("See all records", "Ver todos los registros")}
        </Button>
      </EmptyContent>
    </Empty>
  )
}
