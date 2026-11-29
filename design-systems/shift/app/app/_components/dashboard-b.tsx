"use client"

import { useEffect, useRef, useState } from "react"

import { plural } from "../_lib/data"
import { useT } from "../_lib/i18n"
import { buildLedger } from "../_lib/ledger"
import type { State } from "../_lib/store"
import { AllClear, DashTabs, type DashView } from "./dashboard-shared"
import { EventLog } from "./event-log"
import {
  ConcernAccordion,
  ExportButton,
  LockLine,
  RoutingRule,
} from "./record"

/**
 * The set-up dashboard: what needs you first, as a list to work through with one concern
 * open at a time. Then the record as an event log: every check-in, reply,
 * concern and note, one dated, read-only row each, opened one at a time.
 */
/** the header's height, and how much of the band stays in view when pinned */
const HEADER = 64
const STRIP = 16

export function DashboardB({ state }: { state: State }) {
  const { profile, workers } = state
  const { entries, concerns, paydays, replies, since } =
    buildLedger(state)
  const t = useT()
  const open = concerns.filter((c) => !c.addressedOn)

  const [view, setView] = useState<DashView>("needs")

  // The band pins as you scroll: it slides up under the header until only its
  // bottom 16px of gradient shows, and the tabs pin just below that strip.
  const bandRef = useRef<HTMLDivElement>(null)
  const [bandTop, setBandTop] = useState<number | undefined>(undefined)
  useEffect(() => {
    const el = bandRef.current
    if (!el) return
    const measure = () => setBandTop(HEADER + STRIP - el.offsetHeight)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // The record's own Expand all / Export record buttons: once half of them has
  // slid under the pinned (opaque) tab bar, the bar shows its copy, so the swap
  // happens as they go under rather than after they have gone.
  const inlineRef = useRef<HTMLDivElement>(null)
  const [inlineHidden, setInlineHidden] = useState(false)
  useEffect(() => {
    if (view !== "records") return
    const el = inlineRef.current
    const bar = document.querySelector<HTMLElement>("[data-dash-tabs]")
    if (!el || !bar) return
    const line = HEADER + STRIP + bar.offsetHeight
    const io = new IntersectionObserver(
      ([entry]) =>
        setInlineHidden(
          entry.intersectionRatio < 0.5 &&
            entry.boundingClientRect.top < line
        ),
      { rootMargin: `-${line}px 0px 0px 0px`, threshold: [0, 0.5, 1] }
    )
    io.observe(el)
    return () => {
      io.disconnect()
      setInlineHidden(false)
    }
  }, [view])

  return (
    <>
      <div
        ref={bandRef}
        className="fs-band-blue sticky z-20"
        style={{ top: bandTop }}
      >
        <div className="fs-wrap py-12 sm:py-16">
          <p className="type-small text-muted-foreground">
            {profile.name} ·{" "}
            {t(
              `${plural(paydays.length, "payday", "paydays")} of check-ins`,
              `${plural(paydays.length, "día de pago", "días de pago")} con check-in`
            )}
          </p>
          <h1 className="mt-3 max-w-[52rem] type-heading">
            {open.length
              ? t(
                  `${open.length === 1 ? "One concern needs" : `${open.length} concerns need`} you.`,
                  `${open.length === 1 ? "Una inquietud te necesita" : `${open.length} inquietudes te necesitan`}.`
                )
              : t("Nothing needs you.", "Nada te necesita.")}{" "}
            <span className="dim">
              {open.length
                ? t(
                    "Here is what your crew wrote.",
                    "Esto es lo que escribió tu cuadrilla."
                  )
                : t(
                    `Every concern from ${paydays.length} paydays is addressed.`,
                    `Cada inquietud de ${paydays.length} días de pago está atendida.`
                  )}
            </span>
          </h1>
          <div className="mt-8">
            <ExportButton state={state} />
          </div>
        </div>
      </div>

      <DashTabs
        value={view}
        onChange={setView}
        openCount={open.length}
        top={HEADER + STRIP}
        actions={
          view === "records" ? <ExportButton state={state} /> : undefined
        }
        actionsVisible={view === "records" && inlineHidden}
      />

      {view === "needs" && (
        <section aria-label={t("Needs you", "Te necesita")}>
          <div className="fs-wrap py-12 sm:py-16">
            {open.length ? (
              <ConcernAccordion concerns={open} owner={profile.contactName} />
            ) : (
              <AllClear
                paydays={paydays.length}
                nextPayday={profile.nextPayday}
                workers={workers.length}
                onRecords={() => setView("records")}
              />
            )}
          </div>
        </section>
      )}

      {view === "records" && (
        <main className="fs-wrap py-12 sm:py-16">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="type-row">{t("Your record", "Tu registro")}</h2>
              <div className="mt-2 max-w-[40rem]">
                <LockLine
                  count={entries.length}
                  replies={replies}
                  since={since}
                />
              </div>
            </div>
            <div ref={inlineRef} className="flex shrink-0 gap-2">
              <ExportButton state={state} />
            </div>
          </div>

          <EventLog state={state} className="mt-8" />

          <RoutingRule
            owner={profile.contactName}
            className="mt-8 border-t pt-6"
          />
        </main>
      )}

    </>
  )
}
