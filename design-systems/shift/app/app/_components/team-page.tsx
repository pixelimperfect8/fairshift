"use client"

// Team and access: the people who can open this business's dashboard, their
// roles and alerts, invitations waiting, people no longer on the team, what
// each role can do, and a dated history of who changed what. Owners and admins
// manage it; anyone else sees their own access and sets their own alerts.
// Like the dashboard, it is a band and a pinned tab bar, never one long page.
import { useEffect, useRef, useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Alert02Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  Clock01Icon,
  FilterHorizontalIcon,
  InformationCircleIcon,
  Mail01Icon,
  MoreHorizontalIcon,
  Notification01Icon,
  Search01Icon,
  Shield01Icon,
  SmartPhone01Icon,
  Tick02Icon,
  UserAdd01Icon,
  UserMultiple02Icon,
} from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { toast } from "@/components/ui/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

import { accessFor } from "../_lib/access"
import { formatDate, formatPhone, isPhone, plural } from "../_lib/data"
import { useT } from "../_lib/i18n"
import { buildRecordData } from "../_lib/ledger"
import { Link, useRouter } from "../_lib/nav"
import { useOrg } from "../_lib/org"
import { usePrototype, type State } from "../_lib/store"
import {
  ABILITIES,
  activeMembers,
  can,
  displayName,
  formerMembers,
  inviteExpires,
  invitations,
  isExpired,
  linkedWorker,
  memberLocations,
  notesBy,
  openInvitation,
  removeBlock,
  resendInvite,
  roleLine,
  roleName,
  ROLES,
  samePerson,
  setNotify,
  inviteRequested,
  clearInviteRequest,
  teamOf,
  viewer,
  type Member,
  type Notify,
  type Role,
  type TeamEvent,
} from "../_lib/team"
import {
  AccessSheet,
  AlertFields,
  Chip,
  Initials,
  InvitePreview,
  InviteSheet,
  RemoveDialog,
  RosterNote,
  TeamRouting,
  TransferDialog,
  useNotifyLine,
} from "./team-parts"
import { MessagesWeSend } from "./concern-messages"
import { Collapsible } from "./record"
import { BandTabs, StickyBand, useCovered, type BandTab } from "./dashboard-shared"

export function TeamPage() {
  const state = usePrototype()
  const access = accessFor(state)
  return access.canManageTeam ? <ManageTeam state={state} /> : <YourAccess state={state} />
}

/** The band's small line: the business, as a way back to the dashboard, then the page. */
function Eyebrow({ name, page }: { name: string; page: string }) {
  const t = useT()
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 type-small text-muted-foreground">
      <Link
        href="/app"
        aria-label={t(`${name}, back to the dashboard`, `${name}, volver al panel`)}
        className="-ml-1 inline-flex items-center gap-1 rounded-sm px-1 transition-colors hover:text-foreground"
      >
        <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} aria-hidden className="size-3.5" />
        {name}
      </Link>
      <span aria-hidden>·</span>
      <span>{page}</span>
    </p>
  )
}

// ---- owners and admins --------------------------------------------------------------

type TeamView = "people" | "invites" | "alerts" | "history"

function ManageTeam({ state }: { state: State }) {
  const t = useT()
  const team = teamOf(state)
  const me = viewer(team)
  const people = activeMembers(team)
  const waiting = invitations(team)
  const former = formerMembers(team)
  const alone = people.length === 1 && waiting.length === 0
  const concernIds = buildRecordData(state).concerns.map((c) => c.id)

  const [view, setView] = useState<TeamView>("people")
  // arriving from the dashboard's "Invite someone": the sheet starts open
  const [inviting, setInviting] = useState(inviteRequested)
  const [editing, setEditing] = useState<Member | null>(null)
  const [removing, setRemoving] = useState<Member | null>(null)
  const [previewing, setPreviewing] = useState<Member | null>(null)
  const [transferring, setTransferring] = useState(false)
  useEffect(() => clearInviteRequest(), [])

  // the band's one action joins the pinned tab bar once the band has covered it
  const inviteRef = useRef<HTMLDivElement>(null)
  const covered = useCovered(inviteRef)

  // a manager left without locations, after a location was removed
  const stranded = team.members.filter(
    (m) => m.status !== "removed" && m.role === "manager" && !memberLocations(m, state.profile.locations)?.length
  )

  const [editTab, setEditTab] = useState<"role" | "alerts">("role")
  const actions = {
    edit: (m: Member) => {
      setEditTab("role")
      setEditing(m)
    },
    alerts: (m: Member) => {
      setEditTab("alerts")
      setEditing(m)
    },
    remove: setRemoving,
    preview: setPreviewing,
    transfer: () => setTransferring(true),
  }

  const tabs: BandTab<TeamView>[] = [
    { value: "people", icon: UserMultiple02Icon, label: t("People", "Personas"), count: people.length },
    {
      value: "invites",
      icon: Mail01Icon,
      label: t("Invitations", "Invitaciones"),
      count: waiting.length || undefined,
      // an expired invitation waits on someone to resend it
      tone: waiting.some(isExpired) ? "warning" : "quiet",
    },
    {
      value: "alerts",
      icon: Notification01Icon,
      label: t("Alerts and messages", "Avisos y mensajes"),
      short: t("Alerts", "Avisos"),
    },
    { value: "history", icon: Clock01Icon, label: t("History", "Historial") },
  ]

  return (
    <>
      <StickyBand>
        <div className="fs-wrap py-12 sm:py-16">
          <Eyebrow name={state.profile.name} page={t("Team and access", "Equipo y acceso")} />
          <h1 className="mt-3 max-w-[52rem] type-heading">
            {alone
              ? t("Just you so far.", "Por ahora, solo tú.")
              : t(
                  `${plural(people.length, "person", "people")} can open this dashboard.`,
                  `${plural(people.length, "persona puede", "personas pueden")} abrir este panel.`
                )}{" "}
            <span className="dim">
              {alone
                ? t("Add the people who help you fix things.", "Agrega a quienes te ayudan a resolver.")
                : t("Each one sees what their role allows.", "Cada quien ve lo que su rol permite.")}
            </span>
          </h1>
          <div ref={inviteRef} className="mt-8 w-fit max-sm:w-full">
            <Button
              size="lg"
              className="bg-white text-primary hover:bg-white/90 max-sm:w-full"
              onClick={() => setInviting(true)}
            >
              <HugeiconsIcon icon={UserAdd01Icon} strokeWidth={2} data-icon="inline-start" />
              {t("Invite someone", "Invitar a alguien")}
            </Button>
          </div>
        </div>
      </StickyBand>

      <BandTabs
        value={view}
        onChange={setView}
        tabs={tabs}
        label={t("Team and access sections", "Secciones de equipo y acceso")}
        actions={
          <Button onClick={() => setInviting(true)}>
            <HugeiconsIcon icon={UserAdd01Icon} strokeWidth={2} data-icon="inline-start" />
            {t("Invite someone", "Invitar a alguien")}
          </Button>
        }
        actionsVisible={covered}
      />

      <main className="fs-wrap grid grid-cols-[minmax(0,1fr)] gap-12 py-12 sm:py-16">
        {view === "people" && (
          <>
            {stranded.length > 0 && (
              <div role="status" className="flex items-start gap-3 rounded-xl bg-warning/10 px-5 py-4">
                <HugeiconsIcon icon={Alert02Icon} strokeWidth={1.75} aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                <div className="grid gap-2 type-small">
                  {stranded.map((m) => (
                    <p key={m.id}>
                      {m.lostLocation
                        ? t(
                            `${displayName(m)} managed ${m.lostLocation}, which was removed. They see nothing until you give them a location or change their role.`,
                            `${displayName(m)} manejaba ${m.lostLocation}, que se quitó. No ve nada hasta que le des un lugar o cambies su rol.`
                          )
                        : t(
                            `${displayName(m)} has no locations, so they see nothing yet.`,
                            `${displayName(m)} no tiene lugares, así que aún no ve nada.`
                          )}{" "}
                      <button type="button" className="font-medium underline-offset-4 hover:underline" onClick={() => setEditing(m)}>
                        {t("Change access", "Cambiar acceso")}
                      </button>
                    </p>
                  ))}
                </div>
              </div>
            )}

            {alone && (
              <Empty className="rounded-xl bg-white py-12 shadow-[var(--shadow-soft)]">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <HugeiconsIcon icon={UserMultiple02Icon} strokeWidth={1.75} aria-hidden />
                  </EmptyMedia>
                  <EmptyTitle>{t("Only you can see concerns right now.", "Ahora solo tú ves las inquietudes.")}</EmptyTitle>
                  <EmptyDescription>
                    {t(
                      "That works for a small crew. As you grow, add an office manager as an admin so concerns don’t wait on you, a lead at each location who sees only their own, or HR as a viewer. You stay in charge: a concern that names a manager comes only to owners and admins.",
                      "Eso funciona con una cuadrilla pequeña. Al crecer, agrega a quien lleva la oficina como administrador para que nada espere por ti, un encargado en cada lugar que solo ve lo suyo, o a recursos humanos como observador. Tú sigues a cargo: una inquietud que menciona a un encargado llega solo a dueños y administradores."
                    )}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}

            <PeopleTable people={people} me={me} state={state} actions={actions} />

            <RolesTable />
          </>
        )}

        {view === "invites" &&
          (waiting.length > 0 ? (
            <InvitesTable invites={waiting} me={me} state={state} actions={actions} />
          ) : (
            <Empty className="py-16">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <HugeiconsIcon icon={Mail01Icon} strokeWidth={1.75} aria-hidden />
                </EmptyMedia>
                <EmptyTitle>{t("No invitations waiting.", "No hay invitaciones pendientes.")}</EmptyTitle>
                <EmptyDescription>
                  {t(
                    "When you invite someone, their invitation waits here until they join. A link works for 7 days.",
                    "Cuando invitas a alguien, su invitación espera aquí hasta que se une. Un enlace funciona 7 días."
                  )}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button variant="outline" onClick={() => setInviting(true)}>
                  {t("Invite someone", "Invitar a alguien")}
                </Button>
              </EmptyContent>
            </Empty>
          ))}

        {view === "alerts" && <MessagesWeSend state={state} />}

        {view === "history" && (
          <>
            <History state={state} />
            {former.length > 0 && (
              <section aria-labelledby="team-former">
                <h2 id="team-former" className="flex items-center gap-2 type-row">
                  {t("No longer on the team", "Ya no están en el equipo")}
                  <InfoTip
                    label={t(
                      "They can’t open the dashboard. Notes they wrote stay on the record under their name.",
                      "No pueden abrir el panel. Las notas que escribieron se quedan en el registro con su nombre."
                    )}
                  />
                </h2>
                <ul className="mt-5 border-t">
                  {former.map((m) => {
                    const n = notesBy(state, m.id, concernIds)
                    return (
                      <li key={m.id} className="flex items-center gap-4 border-b py-3">
                        <Initials name={displayName(m)} className="opacity-60" />
                        <div className="min-w-0 flex-1">
                          <p className="type-label">{displayName(m)}</p>
                          <p className="type-small text-muted-foreground">
                            {roleName(m.role)}
                            {m.removedOn && t(` · removed ${formatDate(m.removedOn, "short")}`, ` · se quitó el ${formatDate(m.removedOn, "short")}`)}
                            {n > 0 && t(` · ${plural(n, "note", "notes")} on the record`, ` · ${plural(n, "nota", "notas")} en el registro`)}
                          </p>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}
          </>
        )}
      </main>

      <InviteSheet open={inviting} onOpenChange={setInviting} state={state} />
      <AccessSheet
        member={editing}
        startTab={editTab}
        state={state}
        onClose={() => setEditing(null)}
        onRemove={(m) => {
          setEditing(null)
          setRemoving(m)
        }}
      />
      <RemoveDialog
        member={removing}
        notes={removing ? notesBy(state, removing.id, concernIds) : 0}
        state={state}
        onClose={() => setRemoving(null)}
      />
      <InvitePreview
        key={previewing?.id ?? "none"}
        open={!!previewing}
        onOpenChange={(o) => !o && setPreviewing(null)}
        state={state}
        member={previewing}
      />
      <TransferDialog open={transferring} onOpenChange={setTransferring} state={state} />
    </>
  )
}

/** An info mark whose tooltip holds a secondary line. */
function InfoTip({ label }: { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            className="grid size-6 place-items-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
          />
        }
      >
        <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={1.75} aria-hidden className="size-4" />
      </TooltipTrigger>
      <TooltipContent className="max-w-72">{label}</TooltipContent>
    </Tooltip>
  )
}

type RowActions = {
  edit: (m: Member) => void
  /** opens the same sheet on its Alerts tab */
  alerts: (m: Member) => void
  remove: (m: Member) => void
  preview: (m: Member) => void
  transfer: () => void
}

/** The same person on another business's team, across the rail. */
function useElsewhere(m: Member) {
  const org = useOrg()
  return org.businesses
    .filter((b) => b.id !== org.active && org.saved[b.id])
    .flatMap((b) => {
      const other = teamOf(org.saved[b.id])
      const match = activeMembers(other).find((x) => samePerson(x, m))
      return match ? [{ business: org.saved[b.id].profile.name || b.name, role: match.role }] : []
    })
}

/** A person's "…" menu: the same actions in the people table and the invitations list. */
function MemberMenu({
  member: m,
  me,
  state,
  actions,
}: {
  member: Member
  me: Member
  state: State
  actions: RowActions
}) {
  const t = useT()
  const router = useRouter()
  const team = teamOf(state)
  const invited = m.status === "invited"
  const you = m.id === me.id
  const blockRemove = removeBlock(team, me, m)
  return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon-sm" className="-mr-2 shrink-0" />}
          aria-label={t(`Actions for ${displayName(m)}`, `Acciones para ${displayName(m)}`)}
        >
          <HugeiconsIcon icon={MoreHorizontalIcon} strokeWidth={2} aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto min-w-60 max-w-80">
          {invited ? (
            <>
              <DropdownMenuItem onClick={() => actions.preview(m)}>{t("Preview invite", "Ver invitación")}</DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  openInvitation(m.id)
                  router.push("/app/join")
                }}
              >
                {t("Open the invitation link (prototype)", "Abrir el enlace de la invitación (prototipo)")}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  resendInvite(m.id)
                  toast.add({ type: "success", title: t(`Invitation resent to ${displayName(m)}`, `Invitación reenviada a ${displayName(m)}`) })
                }}
              >
                {t("Resend invitation", "Reenviar invitación")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => actions.edit(m)}>{t("Change role or locations", "Cambiar rol o lugares")}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => actions.remove(m)}>
                {t("Cancel invitation", "Cancelar invitación")}
              </DropdownMenuItem>
            </>
          ) : (
            <>
              <DropdownMenuItem onClick={() => actions.edit(m)}>
                {you ? t("Your role and alerts", "Tu rol y avisos") : t("Change access and alerts", "Cambiar acceso y avisos")}
              </DropdownMenuItem>
              {you && me.role === "owner" && (
                <DropdownMenuItem onClick={actions.transfer}>{t("Transfer ownership", "Transferir la propiedad")}</DropdownMenuItem>
              )}
              {!you && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" disabled={!!blockRemove} onClick={() => actions.remove(m)}>
                    <span className="flex flex-col">
                      <span>{t("Remove from team", "Quitar del equipo")}</span>
                      {blockRemove && <span className="text-xs whitespace-normal text-muted-foreground">{blockRemove}</span>}
                    </span>
                  </DropdownMenuItem>
                </>
              )}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
  )
}

// ---- what each role can do ------------------------------------------------------------

/**
 * Reference, so it starts closed under the people: a chevron opens the table.
 * Each role's one-line summary is the tooltip on its column heading.
 */
function RolesTable() {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <section aria-labelledby="team-roles">
      <h2 id="team-roles">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="team-roles-body"
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center justify-between gap-4 rounded-md text-left type-row"
        >
          {t("What each role can do", "Lo que puede hacer cada rol")}
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            strokeWidth={2}
            aria-hidden
            className={cn(
              "size-5 shrink-0 text-muted-foreground transition-transform duration-[350ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
              open && "rotate-180"
            )}
          />
        </button>
      </h2>
      <Collapsible open={open} id="team-roles-body">
        <p className="mt-2 max-w-[40rem] type-small text-muted-foreground">
          {t(
            "Whatever the role, nobody sees a concern that names them, or their own check-in replies if they are also on the worker roster.",
            "Sea cual sea el rol, nadie ve una inquietud que lo mencione, ni sus propias respuestas si también está en la lista de trabajadores."
          )}
        </p>
        <div className="mt-5 mb-2 overflow-x-auto rounded-xl bg-white shadow-[var(--shadow-soft)]">
          <table className="w-full min-w-[40rem] text-left type-small">
            <caption className="sr-only">{t("What each role can do", "Lo que puede hacer cada rol")}</caption>
            <thead>
              <tr className="border-b">
                <th scope="col" className="px-5 py-3 font-normal text-muted-foreground">
                  <span className="sr-only">{t("Ability", "Permiso")}</span>
                </th>
                {ROLES.map((r) => (
                  <th key={r} scope="col" className="px-3 py-3 type-label">
                    <span className="inline-flex items-center gap-1">
                      {roleName(r)}
                      <InfoTip label={roleLine(r)} />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ABILITIES.map((a) => (
                <tr key={a.key} className="border-b last:border-b-0">
                  <th scope="row" className="px-5 py-3 font-normal">
                    {t(a.en, a.es)}
                  </th>
                  {ROLES.map((r) => {
                    const v = can(r, a.key)
                    return (
                      <td key={r} className="px-3 py-3">
                        {v === true ? (
                          <>
                            <HugeiconsIcon icon={Tick02Icon} strokeWidth={2} aria-hidden className="size-4 text-foreground" />
                            <span className="sr-only">{t("Yes", "Sí")}</span>
                          </>
                        ) : v === "theirs" ? (
                          <span>{t("Their locations", "Sus lugares")}</span>
                        ) : (
                          <span className="text-muted-foreground">{t("No", "No")}</span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Collapsible>
    </section>
  )
}

// ---- access history ---------------------------------------------------------------------

function History({ state }: { state: State }) {
  const t = useT()
  const team = teamOf(state)
  const [all, setAll] = useState(false)
  const events = [...(team.history ?? [])].reverse()
  const name = (id: string) => {
    const m = team.members.find((x) => x.id === id)
    return m ? displayName(m) : t("someone", "alguien")
  }
  const line = (e: TeamEvent) => {
    const role = e.detail && (ROLES as string[]).includes(e.detail) ? roleName(e.detail as Role).toLowerCase() : ""
    switch (e.kind) {
      case "invited":
        return t(`${name(e.by)} invited ${name(e.who)} as ${role}.`, `${name(e.by)} invitó a ${name(e.who)} como ${role}.`)
      case "resent":
        return t(`${name(e.by)} resent the invitation to ${name(e.who)}.`, `${name(e.by)} reenvió la invitación a ${name(e.who)}.`)
      case "cancelled":
        return t(`${name(e.by)} cancelled the invitation to ${e.detail ?? t("someone", "alguien")}.`, `${name(e.by)} canceló la invitación a ${e.detail ?? "alguien"}.`)
      case "joined":
        return t(`${name(e.who)} joined.`, `${name(e.who)} se unió.`)
      case "role":
        return t(`${name(e.by)} made ${name(e.who)} ${role}.`, `${name(e.by)} hizo a ${name(e.who)} ${role}.`)
      case "locations":
        return t(`${name(e.by)} changed the locations ${name(e.who)} manages.`, `${name(e.by)} cambió los lugares que maneja ${name(e.who)}.`)
      case "removed":
        return t(`${name(e.by)} removed ${name(e.who)}.`, `${name(e.by)} quitó a ${name(e.who)}.`)
      case "transferred":
        return t(`${name(e.by)} transferred ownership to ${name(e.who)}.`, `${name(e.by)} transfirió la propiedad a ${name(e.who)}.`)
      case "location-removed":
        return t(`${e.detail} was removed; managers there lost it.`, `Se quitó ${e.detail}; sus encargados lo perdieron.`)
    }
  }
  const shown = all ? events : events.slice(0, 8)
  return (
    <section aria-labelledby="team-history">
      <h2 id="team-history" className="flex items-center gap-2 type-row">
        {t("Access history", "Historial de acceso")}
        <InfoTip label={t("Every change to who can see what, dated. It can’t be edited.", "Cada cambio de quién puede ver qué, con fecha. No se puede editar.")} />
      </h2>
      {events.length ? (
        <ul className="mt-5 border-t">
          {shown.map((e, i) => (
            <li key={i} className="flex items-baseline gap-4 border-b py-3 type-small">
              <span className="flex w-20 shrink-0 items-center gap-1.5 text-muted-foreground tabular-nums">
                <HugeiconsIcon icon={Clock01Icon} strokeWidth={1.75} aria-hidden className="size-3.5 self-center" />
                {formatDate(e.on, "short")}
              </span>
              <span>{line(e)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 type-small text-muted-foreground">
          {t("No changes yet.", "Aún no hay cambios.")}
        </p>
      )}
      {events.length > 8 && (
        <Button variant="outline" className="mt-4" onClick={() => setAll((a) => !a)}>
          {all ? t("Show fewer", "Mostrar menos") : t(`Show all ${events.length}`, `Mostrar las ${events.length}`)}
        </Button>
      )}
    </section>
  )
}

// ---- location managers and viewers -------------------------------------------------------

type YourView = "alerts" | "access"

/**
 * Anyone who can't manage the team sees their own access and sets their own
 * alerts: two tabs, their alerts first since that is the one thing they change.
 */
function YourAccess({ state }: { state: State }) {
  const t = useT()
  const team = teamOf(state)
  const me = viewer(team)
  const places = memberLocations(me, state.profile.locations)
  const worker = linkedWorker(state.workers, me)
  const elsewhere = useElsewhere(me)
  const [view, setView] = useState<YourView>("alerts")
  const [notify, setDraft] = useState<Notify>(me.notify)
  const admins = activeMembers(team).filter((m) => m.role === "owner" || m.role === "admin")
  const locations = state.profile.locations.filter((l) => l.name)
  const tabs: BandTab<YourView>[] = [
    { value: "alerts", icon: Notification01Icon, label: t("Your alerts", "Tus avisos") },
    { value: "access", icon: Shield01Icon, label: t("What you can do", "Lo que puedes hacer") },
  ]
  return (
    <>
      <StickyBand>
        <div className="fs-wrap py-12 sm:py-16">
          <Eyebrow name={state.profile.name} page={t("Your access", "Tu acceso")} />
          <h1 className="mt-3 max-w-[52rem] type-heading">
            {t(`You’re ${me.role === "manager" ? "a location manager" : "a viewer"}.`, `Eres ${me.role === "manager" ? "encargado de lugar" : "observador"}.`)}{" "}
            <span className="dim">
              {places
                ? t(`You see ${places.map((l) => l.name).join(" and ") || "no locations yet"}.`, `Ves ${places.map((l) => l.name).join(" y ") || "ningún lugar aún"}.`)
                : t("You can read the record, not change it.", "Puedes leer el registro, no cambiarlo.")}
            </span>
          </h1>
        </div>
      </StickyBand>
      <BandTabs
        value={view}
        onChange={setView}
        tabs={tabs}
        label={t("Your access sections", "Secciones de tu acceso")}
      />
      <main className="fs-wrap py-12 sm:py-16">
        {view === "alerts" && (
          <section aria-label={t("Your alerts", "Tus avisos")} className="max-w-[40rem]">
            <form
              className="grid gap-6 rounded-xl bg-white p-5 shadow-[var(--shadow-soft)] sm:p-6"
              onSubmit={(e) => {
                e.preventDefault()
                setNotify(me.id, notify)
                toast.add({ type: "success", title: t("Your notifications are saved", "Tus avisos están guardados") })
              }}
            >
              <AlertFields
                idPrefix="me"
                role={me.role}
                notify={notify}
                onChange={setDraft}
                locations={locations}
                managerLocations={me.locationIds}
                hasMobile={isPhone(me.mobile)}
                hasEmail={!!me.email}
              />
              <div className="flex justify-end border-t pt-5">
                <Button type="submit">{t("Save", "Guardar")}</Button>
              </div>
            </form>
          </section>
        )}
        {view === "access" && (
          <section aria-label={t("What you can do", "Lo que puedes hacer")} className="grid max-w-[40rem] content-start gap-8">
            <ul className="border-t">
              {ABILITIES.map((a) => {
                const v = can(me.role, a.key)
                return (
                  <li key={a.key} className="flex items-baseline justify-between gap-4 border-b py-3 type-small">
                    <span>{t(a.en, a.es)}</span>
                    <span className={cn("flex shrink-0 items-center gap-1.5", v === false && "text-muted-foreground")}>
                      {v === true && <HugeiconsIcon icon={Tick02Icon} strokeWidth={2} aria-hidden className="size-4 self-center" />}
                      {v === true ? t("Yes", "Sí") : v === "theirs" ? t("Your locations", "Tus lugares") : t("No", "No")}
                    </span>
                  </li>
                )
              })}
            </ul>
            {worker && <RosterNote name={worker.name} self />}
            <TeamRouting state={state} only={places ? places.map((l) => l.name) : null} />
            {(admins.length > 0 || elsewhere.length > 0) && (
              <div className="grid gap-2 type-small text-muted-foreground">
                {admins.length > 0 && (
                  <p>
                    {t(
                      `To change your role or locations, ask ${admins.map(displayName).join(" or ")}.`,
                      `Para cambiar tu rol o tus lugares, pídeselo a ${admins.map(displayName).join(" o ")}.`
                    )}
                  </p>
                )}
                {elsewhere.length > 0 && (
                  <p>
                    {elsewhere
                      .map((e) => t(`You’re also ${roleName(e.role).toLowerCase()} at ${e.business}.`, `También eres ${roleName(e.role).toLowerCase()} en ${e.business}.`))
                      .join(" ")}
                  </p>
                )}
              </div>
            )}
          </section>
        )}
      </main>
    </>
  )
}

// ---- the people table -------------------------------------------------------------------

/** Copies text, with a fallback for pages (like the shared copy) where the clipboard API is blocked. */
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const area = document.createElement("textarea")
      area.value = text
      area.style.position = "fixed"
      area.style.opacity = "0"
      document.body.appendChild(area)
      area.select()
      const ok = document.execCommand("copy")
      area.remove()
      return ok
    } catch {
      return false
    }
  }
}

/** An email or phone as an icon: the value shows on hover, a click copies it. */
function ContactIcon({ kind, value, name }: { kind: "email" | "phone"; value: string; name: string }) {
  const t = useT()
  const label = kind === "email" ? t("Email", "Correo") : t("Mobile", "Celular")
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={t(`Copy ${name}'s ${label.toLowerCase()}: ${value}`, `Copiar ${label.toLowerCase()} de ${name}: ${value}`)}
            className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            onClick={async () => {
              const ok = await copyText(value)
              toast.add(
                ok
                  ? { type: "success", title: t(`${label} copied`, `${label} copiado`), description: value }
                  : { title: t("Couldn't copy", "No se pudo copiar"), description: value }
              )
            }}
          />
        }
      >
        <HugeiconsIcon icon={kind === "email" ? Mail01Icon : SmartPhone01Icon} strokeWidth={1.75} aria-hidden className="size-4" />
      </TooltipTrigger>
      <TooltipContent>
        <span className="tabular-nums">{value}</span>
        <span className="ml-2 opacity-60">{t("Click to copy", "Clic para copiar")}</span>
      </TooltipContent>
    </Tooltip>
  )
}

const ALL_ROLES = "all"

function PeopleTable({
  people,
  me,
  state,
  actions,
}: {
  people: Member[]
  me: Member
  state: State
  actions: RowActions
}) {
  const t = useT()
  const notifyLine = useNotifyLine()
  const [query, setQuery] = useState("")
  const [role, setRole] = useState<Role | typeof ALL_ROLES>(ALL_ROLES)

  const q = query.trim().toLowerCase()
  const phone = (m: Member) => (m.mobile && isPhone(m.mobile) ? formatPhone(m.mobile) : m.mobile)
  const places = (m: Member) => {
    const list = memberLocations(m, state.profile.locations)
    if (list === null) return t("All locations", "Todos los lugares")
    return list.length ? list.map((l) => l.name).join(", ") : t("No locations", "Sin lugares")
  }
  const shown = people.filter(
    (m) =>
      (role === ALL_ROLES || m.role === role) &&
      (!q ||
        [displayName(m), m.title, m.email, m.mobile, phone(m), roleName(m.role), places(m)]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q)))
  )
  const counts = (r: Role) => people.filter((m) => m.role === r).length
  const roleOptions = [
    { value: ALL_ROLES, label: t("All roles", "Todos los roles"), n: people.length },
    ...ROLES.filter((r) => counts(r) > 0).map((r) => ({ value: r, label: roleName(r), n: counts(r) })),
  ]
  const chosen = roleOptions.find((o) => o.value === role)

  return (
    <section aria-label={t("People", "Personas")}>
      <div className="flex flex-wrap items-center gap-2">
        <InputGroup className="max-w-sm flex-1 basis-64">
          <InputGroupInput
            type="search"
            aria-label={t("Search the team", "Buscar en el equipo")}
            placeholder={t("Search by name, title, email or number", "Busca por nombre, puesto, correo o número")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <InputGroupAddon>
            <HugeiconsIcon icon={Search01Icon} strokeWidth={2} />
          </InputGroupAddon>
        </InputGroup>
        <Select value={role} onValueChange={(v) => v != null && setRole(v as Role | typeof ALL_ROLES)}>
          <SelectTrigger
            aria-label={t("Show people by role", "Mostrar personas por rol")}
            className={cn("w-auto min-w-40", role !== ALL_ROLES && "bg-primary/10 text-primary")}
          >
            <HugeiconsIcon icon={FilterHorizontalIcon} strokeWidth={2} className="size-4 opacity-70" />
            <span data-slot="select-value" className="flex flex-1 items-center gap-1.5 truncate text-left">
              {chosen?.label}
              <span className="tabular-nums opacity-60">{chosen?.n}</span>
            </span>
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false} align="start" className="w-auto min-w-(--anchor-width)">
            {roleOptions.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                <span className="flex w-full items-center justify-between gap-6">
                  {o.label}
                  <span className="tabular-nums text-muted-foreground">{o.n}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="mt-6">
        {shown.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Name", "Nombre")}</TableHead>
                <TableHead className="max-md:hidden">{t("Title", "Puesto")}</TableHead>
                <TableHead>{t("Role", "Rol")}</TableHead>
                <TableHead className="max-lg:hidden">{t("Locations", "Lugares")}</TableHead>
                <TableHead>{t("Contact", "Contacto")}</TableHead>
                <TableHead>{t("Alerts", "Avisos")}</TableHead>
                <TableHead className="text-right">{t("Actions", "Acciones")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((m) => {
                const alerts = notifyLine(m, state.profile.locations)
                return (
                  <TableRow key={m.id}>
                    <TableCell>
                      <span className="flex items-center gap-3">
                        <Initials name={displayName(m)} />
                        <span className="font-medium">{displayName(m)}</span>
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground max-md:hidden">{m.title || "—"}</TableCell>
                    <TableCell>
                      <Chip tone="role">{roleName(m.role)}</Chip>
                    </TableCell>
                    <TableCell className="max-lg:hidden">{places(m)}</TableCell>
                    <TableCell className="py-1">
                      <span className="flex items-center gap-0.5">
                        {m.email && <ContactIcon kind="email" value={m.email} name={displayName(m)} />}
                        {m.mobile && <ContactIcon kind="phone" value={phone(m)} name={displayName(m)} />}
                      </span>
                    </TableCell>
                    <TableCell className="py-1">
                      {alerts ? (
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <button
                                type="button"
                                aria-label={t(`Alerts: ${alerts}. Change alerts`, `Avisos: ${alerts}. Cambiar avisos`)}
                                onClick={() => actions.alerts(m)}
                                className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                              />
                            }
                          >
                            <HugeiconsIcon icon={Notification01Icon} strokeWidth={1.75} aria-hidden className="size-4" />
                          </TooltipTrigger>
                          <TooltipContent className="max-w-72">
                            {alerts}
                            <span className="mt-1 block opacity-60">{t("Click to change", "Clic para cambiar")}</span>
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="py-1 text-right">
                      <MemberMenu member={m} me={me} state={state} actions={actions} />
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        ) : (
          <div className="border-y py-10">
            <p className="type-body">{t("No one matches.", "Nadie coincide.")}</p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => {
                setQuery("")
                setRole(ALL_ROLES)
              }}
            >
              {t("Show everyone", "Ver a todos")}
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}

// ---- the invitations table --------------------------------------------------------------

function InvitesTable({
  invites,
  me,
  state,
  actions,
}: {
  invites: Member[]
  me: Member
  state: State
  actions: RowActions
}) {
  const t = useT()
  const phone = (m: Member) => (m.mobile && isPhone(m.mobile) ? formatPhone(m.mobile) : m.mobile)
  const places = (m: Member) => {
    const list = memberLocations(m, state.profile.locations)
    if (list === null) return t("All locations", "Todos los lugares")
    return list.length ? list.map((l) => l.name).join(", ") : t("No locations", "Sin lugares")
  }
  const resend = (m: Member) => {
    resendInvite(m.id)
    toast.add({ type: "success", title: t(`Invitation resent to ${displayName(m)}`, `Invitación reenviada a ${displayName(m)}`) })
  }

  return (
    <section aria-label={t("Invitations", "Invitaciones")}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("Name", "Nombre")}</TableHead>
            <TableHead>{t("Role", "Rol")}</TableHead>
            <TableHead className="max-xl:hidden">{t("Locations", "Lugares")}</TableHead>
            <TableHead className="max-md:hidden">{t("Sent", "Enviada")}</TableHead>
            <TableHead>
              <span className="inline-flex items-center gap-1">
                {t("Link", "Enlace")}
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        aria-label={t("About invitation links", "Sobre los enlaces de invitación")}
                        className="grid size-5 place-items-center rounded-full text-muted-foreground hover:text-foreground"
                      />
                    }
                  >
                    <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={1.75} aria-hidden className="size-3.5" />
                  </TooltipTrigger>
                  <TooltipContent className="max-w-64">
                    {t(
                      "An invitation link works for 7 days. Resend it to start the 7 days again.",
                      "Un enlace de invitación funciona 7 días. Reenvíalo para empezar los 7 días otra vez."
                    )}
                  </TooltipContent>
                </Tooltip>
              </span>
            </TableHead>
            <TableHead>{t("Contact", "Contacto")}</TableHead>
            <TableHead className="text-right">{t("Actions", "Acciones")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invites.map((m) => {
            const expired = isExpired(m)
            return (
              <TableRow key={m.id}>
                <TableCell>
                  <span className="flex items-center gap-3">
                    <Initials name={displayName(m)} className="border border-dashed border-foreground/25 bg-transparent" />
                    <span className="font-medium">{displayName(m)}</span>
                  </span>
                </TableCell>
                <TableCell>
                  <Chip tone="role">{roleName(m.role)}</Chip>
                </TableCell>
                <TableCell className="max-xl:hidden">{places(m)}</TableCell>
                <TableCell className="text-muted-foreground max-md:hidden">
                  {t(
                    `${formatDate(m.invitedOn ?? "", "short")} by ${m.sentBy === "text" ? "text" : "email"}`,
                    `${formatDate(m.invitedOn ?? "", "short")} por ${m.sentBy === "text" ? "texto" : "correo"}`
                  )}
                </TableCell>
                <TableCell className="py-1">
                  <span className="flex items-center gap-2">
                    <Chip tone={expired ? "warning" : "neutral"}>
                      {expired
                        ? t(`Expired ${formatDate(inviteExpires(m), "short")}`, `Venció el ${formatDate(inviteExpires(m), "short")}`)
                        : t(`Until ${formatDate(inviteExpires(m), "short")}`, `Hasta el ${formatDate(inviteExpires(m), "short")}`)}
                    </Chip>
                    {expired && (
                      <Button size="sm" variant="outline" onClick={() => resend(m)}>
                        {t("Resend", "Reenviar")}
                      </Button>
                    )}
                  </span>
                </TableCell>
                <TableCell className="py-1">
                  <span className="flex items-center gap-0.5">
                    {m.email && <ContactIcon kind="email" value={m.email} name={displayName(m)} />}
                    {m.mobile && <ContactIcon kind="phone" value={phone(m)} name={displayName(m)} />}
                  </span>
                </TableCell>
                <TableCell className="py-1 text-right">
                  <MemberMenu member={m} me={me} state={state} actions={actions} />
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </section>
  )
}
