"use client"

import { useEffect, useMemo, useRef, useState } from "react"

import { Button } from "@/components/ui/button"

import { plural } from "../_lib/data"
import { useT } from "../_lib/i18n"
import { buildLedger } from "../_lib/ledger"
import { useLocationFilter } from "../_lib/org"
import type { State, Worker } from "../_lib/store"
import { AllClear, DashTabs, type DashView } from "./dashboard-shared"
import { EventLog } from "./event-log"
import { StatementsTab } from "./statements"
import {
  AddPersonButton,
  CheckRows,
  MatchColumns,
  RosterDialogs,
  RosterList,
  UploadChoices,
  useImportLabel,
  useRosterUpload,
} from "./roster"
import {
  ConcernAccordion,
  ExportButton,
  LockLine,
} from "./record"
import { accessFor } from "../_lib/access"
import { activeMembers, displayName, joinNames, teamOf } from "../_lib/team"
import { InviteNudge, TeamRouting } from "./team-parts"
import { FinchConnect, PayrollChoice, PayrollImport, PayrollStatus, providerOf } from "./payroll-connect"
import type { Provider } from "../_lib/payroll"

/**
 * The set-up dashboard: what needs you first, as a list to work through with one concern
 * open at a time. Then the record as an event log: every check-in, reply,
 * concern and note, one dated, read-only row each, opened one at a time. Then
 * the roster, to keep up to date after setup.
 */
/** the header's height, and how much of the band stays in view when pinned */
const HEADER = 64
const STRIP = 16

export function DashboardB({ state }: { state: State }) {
  const { profile, workers } = state
  const { entries, concerns, paydays, replies, since } =
    buildLedger(state)
  const t = useT()
  // what the person viewing may see and do, by their role on the team
  const access = accessFor(state)
  // the location chosen in the business menu narrows what needs you and the roster
  const chosen = useLocationFilter()
  const scope =
    profile.locations.some((l) => l.name === chosen) && access.seesLocation(chosen) ? chosen : ""
  const open = concerns.filter(
    (c) => !c.addressedOn && (!scope || c.where === scope) && access.seesConcern(c)
  )
  const crew = workers.filter((w) => (!scope || w.location === scope) && access.seesWorker(w))
  // the record, narrowed the same way: memoised on who is viewing, so it isn't rebuilt each render
  const allow = useMemo(() => {
    const a = accessFor(state)
    return {
      event: (e: { kind: string; where?: string; concern?: Parameters<typeof a.seesConcern>[0]; checkin?: Parameters<typeof a.seesCheckin>[0] }) =>
        (!e.concern || a.seesConcern(e.concern)) &&
        (!e.checkin || a.seesCheckin(e.checkin)) &&
        (e.kind === "check-in" || !e.where || a.seesLocation(e.where)),
      person: (name: string, location: string) =>
        a.seesLocation(location) && a.self?.name !== name,
    }
  }, [state])
  const team = teamOf(state)
  const handlers = activeMembers(team).filter((m) => m.role === "owner" || m.role === "admin")
  const readOnly = access.canAddress
    ? undefined
    : t(
        `As a viewer you can read this, but not mark it addressed. ${joinNames(handlers.map(displayName))} can.`,
        `Como observador puedes leer esto, pero no marcarla como atendida. ${joinNames(handlers.map(displayName))} sí puede${handlers.length > 1 ? "n" : ""}.`
      )

  const [view, setView] = useState<DashView>("needs")
  // the Roster tab: its list, or a step of uploading more; and the add/edit dialog,
  // which the pinned bar can open too
  const [rosterStep, setRosterStep] = useState<RosterStep>("list")
  const [editing, setEditing] = useState<Worker | "new" | null>(null)
  const [removing, setRemoving] = useState<Worker | null>(null)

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

  // The record's own Export record button, or the roster's Add a person / Upload
  // more: once half of them has slid under the pinned (opaque) tab bar, the bar
  // shows its copy, so the swap happens as they go under rather than after they
  // have gone.
  const inlineRef = useRef<HTMLDivElement>(null)
  const [inlineHidden, setInlineHidden] = useState(false)
  const barActions =
    view === "records" ? (
      access.canExport ? <ExportButton state={state} /> : undefined
    ) : view === "roster" && rosterStep === "list" && access.canEditRoster ? (
      <AddPersonButton onClick={() => setEditing("new")} />
    ) : undefined
  const tracked = barActions ? view : null
  useEffect(() => {
    if (!tracked) return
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
  }, [tracked])

  return (
    <>
      <div
        ref={bandRef}
        className="fs-band-blue sticky z-20"
        style={{ top: bandTop }}
      >
        <div className="fs-wrap py-12 sm:py-16">
          <p className="type-small text-muted-foreground">
            {profile.name}
            {scope && ` · ${scope}`} ·{" "}
            {t(
              `${plural(paydays.length, "payday", "paydays")} of check-ins`,
              `${plural(paydays.length, "día de pago", "días de pago")} con check-in`
            )}
          </p>
          <h1 className="mt-3 max-w-[52rem] type-heading">
            {open.length && !access.canAddress
              ? t(
                  `${open.length === 1 ? "One concern is" : `${open.length} concerns are`} open.`,
                  `${open.length === 1 ? "Hay una inquietud abierta" : `Hay ${open.length} inquietudes abiertas`}.`
                )
              : open.length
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
                : access.locations
                  ? t(
                      `Nothing is open at ${joinNames(access.locations)}.`,
                      `No hay nada abierto en ${joinNames(access.locations)}.`
                    )
                  : t(
                    `Every concern from ${paydays.length} paydays is addressed.`,
                    `Cada inquietud de ${paydays.length} días de pago está atendida.`
                  )}
            </span>
          </h1>
          {access.canExport && (
            <div className="mt-8">
              <ExportButton state={state} />
            </div>
          )}
        </div>
      </div>

      <DashTabs
        value={view}
        onChange={setView}
        openCount={open.length}
        workerCount={crew.length}
        top={HEADER + STRIP}
        actions={barActions}
        actionsVisible={Boolean(barActions) && inlineHidden}
      />

      {view === "needs" && (
        <section aria-label={t("Needs you", "Te necesita")}>
          <div className="fs-wrap py-12 sm:py-16">
            <InviteNudge state={state} />
            {open.length ? (
              <ConcernAccordion
                concerns={open}
                owner={profile.contactName}
                author={{ id: access.me.id, name: displayName(access.me) }}
                readOnly={readOnly}
              />
            ) : (
              <AllClear
                paydays={paydays.length}
                nextPayday={profile.nextPayday}
                workers={crew.length}
                onRecords={() => setView("records")}
                where={access.locations ? joinNames(access.locations) : undefined}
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
              {access.canExport && <ExportButton state={state} />}
            </div>
          </div>

          <EventLog state={state} className="mt-8" allow={allow} />

          <TeamRouting
            state={state}
            only={access.locations}
            link={access.canManageTeam}
            className="mt-8 border-t pt-6"
          />
        </main>
      )}

      {view === "roster" && (
        <RosterTab
          state={state}
          step={rosterStep}
          onStep={setRosterStep}
          onAdd={() => setEditing("new")}
          onEdit={setEditing}
          onRemove={setRemoving}
          actionsRef={inlineRef}
          only={scope}
          visible={access.seesWorker}
          readOnly={!access.canEditRoster}
        />
      )}

      {view === "statements" && <StatementsTab state={state} />}

      {/* outside the tab, so the pinned bar's Add a person opens them too */}
      <RosterDialogs
        editing={editing}
        onEditClose={() => setEditing(null)}
        removing={removing}
        onRemoveClose={() => setRemoving(null)}
      />
    </>
  )
}

// ---- the Roster tab -------------------------------------------------------------

type RosterStep = "list" | "upload" | "map" | "preview" | "payroll"

/**
 * The live roster, to keep up to date after setup: the same list, dialogs and
 * upload steps as setup, with the step's buttons inline under it rather than in
 * setup's bottom bar. Every change saves to the roster straight away.
 */
function RosterTab({
  state,
  step,
  onStep,
  onAdd,
  onEdit,
  onRemove,
  actionsRef,
  only,
  visible,
  readOnly,
}: {
  state: State
  /** who the person viewing may see on the roster */
  visible: (w: Worker) => boolean
  /** a role that can't change the roster sees it read only */
  readOnly: boolean
  /** a location to narrow the list to, or "" for everyone */
  only: string
  step: RosterStep
  onStep: (step: RosterStep) => void
  onAdd: () => void
  onEdit: (w: Worker) => void
  onRemove: (w: Worker) => void
  actionsRef: React.Ref<HTMLDivElement>
}) {
  const { workers, profile } = state
  const locations = profile.locations
  const t = useT()

  // each step starts at the top of the tab: if the page is scrolled past it,
  // bring the tab back up under the pinned bar
  const panelRef = useRef<HTMLElement>(null)
  const go = (next: RosterStep) => {
    onStep(next)
    const el = panelRef.current
    const bar = document.querySelector<HTMLElement>("[data-dash-tabs]")
    if (!el || !bar) return
    const y =
      el.getBoundingClientRect().top +
      window.scrollY -
      (HEADER + STRIP + bar.offsetHeight)
    if (window.scrollY > y) window.scrollTo({ top: y })
  }

  const upload = useRosterUpload({
    workers,
    locations,
    onOpened: () => go("map"),
    onImported: () => go("list"),
  })
  const importLabel = useImportLabel(upload.preview.length)
  // connecting payroll through Finch, then choosing who comes in (payroll-connect.tsx)
  const [connecting, setConnecting] = useState(false)
  const [provider, setProvider] = useState<Provider | null>(null)
  const payrollProvider = provider ?? providerOf(state)

  // a step that lost its file (the tab was left and come back to) starts over,
  // and an empty roster opens on the ways in, as setup does
  const shown =
    ((step === "map" || step === "preview") && !(upload.sheet && upload.mapping)) ||
    (step === "payroll" && !payrollProvider) ||
    (step === "list" && !workers.length) ||
    (readOnly && step !== "list")
      ? readOnly
        ? "list"
        : "upload"
      : step

  return (
    <section
      ref={panelRef}
      aria-label={t("Roster", "Trabajadores")}
      className="fs-wrap py-12 sm:py-16"
    >
      {shown === "list" && (
        <>
          {readOnly && (
            <p className="mb-6 type-small text-muted-foreground">
              {t(
                "You can see the roster but not change it. Owners and admins add and remove people, so no one is taken off the check-in by the person they might complain about.",
                "Puedes ver la lista pero no cambiarla. Los dueños y administradores agregan y quitan personas, para que nadie salga del check-in por decisión de la persona de quien podría quejarse."
              )}
            </p>
          )}
          <PayrollStatus onConnect={() => setConnecting(true)} onImport={() => go("payroll")} />
          <RosterList
            workers={workers.filter((w) => (!only || w.location === only) && visible(w))}
            locations={locations}
            {...(!readOnly && {
              onAdd,
              onUpload: () => go("upload"),
              onEdit,
              onRemove,
            })}
            actionsRef={actionsRef}
          />
        </>
      )}

      {shown === "upload" && (
        <div className="max-w-[44rem]">
          <UploadChoices
            upload={upload}
            onAddOne={onAdd}
            lead={<PayrollChoice onConnect={() => setConnecting(true)} onImport={() => go("payroll")} />}
          />
          {workers.length > 0 && (
            <StepButtons
              back={{
                label: t("Back to the roster", "Volver a la lista de trabajadores"),
                onClick: () => go("list"),
              }}
            />
          )}
        </div>
      )}

      {shown === "payroll" && payrollProvider && (
        <PayrollImport
          provider={payrollProvider}
          onDone={() => go("list")}
          onCancel={() => go(workers.length ? "list" : "upload")}
          onStep={() => go("payroll")}
          actions={(a) => <StepButtons back={a.back}>{a.next}</StepButtons>}
        />
      )}

      <FinchConnect
        open={connecting}
        onClose={() => setConnecting(false)}
        onConnected={(p) => {
          setProvider(p)
          setConnecting(false)
          go("payroll")
        }}
        onUploadInstead={() => go("upload")}
      />

      {shown === "map" && (
        <div className="max-w-[44rem]">
          <MatchColumns upload={upload} />
          <StepButtons
            back={{
              label: t("Choose a different file", "Elegir otro archivo"),
              onClick: () => {
                upload.clear()
                go("upload")
              },
            }}
          >
            <Button onClick={() => upload.tryPreview() && go("preview")}>
              {t("Preview rows", "Ver las filas")}
            </Button>
          </StepButtons>
        </div>
      )}

      {shown === "preview" && (
        <div>
          <CheckRows upload={upload} />
          <StepButtons
            back={{
              label: t("Change columns", "Cambiar columnas"),
              onClick: () => go("map"),
            }}
          >
            <Button onClick={upload.importRows}>{importLabel}</Button>
          </StepButtons>
        </div>
      )}
    </section>
  )
}

/** An upload step's Back and next buttons, in a ruled row under it. */
function StepButtons({
  back,
  children,
}: {
  back: { label: string; onClick: () => void }
  children?: React.ReactNode
}) {
  return (
    <div className="mt-8 flex items-center justify-between gap-3 border-t pt-6">
      <Button variant="ghost" className="-ml-3 px-3" onClick={back.onClick}>
        {back.label}
      </Button>
      {children}
    </div>
  )
}
