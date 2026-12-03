"use client"

// Team and access: the people who can open this business's dashboard, their
// roles and alerts, invitations waiting, people no longer on the team, what
// each role can do, and a dated history of who changed what. Owners and admins
// manage it; anyone else sees their own access and sets their own alerts.
import { useEffect, useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Alert02Icon,
  Clock01Icon,
  MoreHorizontalIcon,
  Notification01Icon,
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
import { toast } from "@/components/ui/toast"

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

export function TeamPage() {
  const state = usePrototype()
  const access = accessFor(state)
  return access.canManageTeam ? <ManageTeam state={state} /> : <YourAccess state={state} />
}

// ---- owners and admins --------------------------------------------------------------

function ManageTeam({ state }: { state: State }) {
  const t = useT()
  const team = teamOf(state)
  const me = viewer(team)
  const people = activeMembers(team)
  const waiting = invitations(team)
  const former = formerMembers(team)
  const alone = people.length === 1 && waiting.length === 0
  const concernIds = buildRecordData(state).concerns.map((c) => c.id)

  // arriving from the dashboard's "Invite someone": the sheet starts open
  const [inviting, setInviting] = useState(inviteRequested)
  const [editing, setEditing] = useState<Member | null>(null)
  const [removing, setRemoving] = useState<Member | null>(null)
  const [previewing, setPreviewing] = useState<Member | null>(null)
  const [transferring, setTransferring] = useState(false)
  useEffect(() => clearInviteRequest(), [])

  // a manager left without locations, after a location was removed
  const stranded = team.members.filter(
    (m) => m.status !== "removed" && m.role === "manager" && !memberLocations(m, state.profile.locations)?.length
  )

  const actions = {
    edit: setEditing,
    remove: setRemoving,
    preview: setPreviewing,
    transfer: () => setTransferring(true),
  }

  return (
    <>
      <div className="fs-band-blue">
        <div className="fs-wrap py-12 sm:py-16">
          <p className="type-small text-muted-foreground">
            {state.profile.name} · {t("Team and access", "Equipo y acceso")}
          </p>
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
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button
              size="lg"
              className="bg-white text-primary hover:bg-white/90 max-sm:w-full"
              onClick={() => setInviting(true)}
            >
              <HugeiconsIcon icon={UserAdd01Icon} strokeWidth={2} data-icon="inline-start" />
              {t("Invite someone", "Invitar a alguien")}
            </Button>
            <Button
              size="lg"
              variant="ghost"
              className="max-sm:w-full"
              nativeButton={false}
              render={<Link href="/app" />}
            >
              {t("Back to dashboard", "Volver al panel")}
            </Button>
          </div>
        </div>
      </div>

      <main className="fs-wrap grid grid-cols-[minmax(0,1fr)] gap-14 py-12 sm:py-16">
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
            <EmptyContent>
              <Button variant="outline" onClick={() => setInviting(true)}>{t("Invite someone", "Invitar a alguien")}</Button>
            </EmptyContent>
          </Empty>
        )}

        <section aria-labelledby="team-people">
          <h2 id="team-people" className="type-row">
            {t("People", "Personas")}
          </h2>
          <ul className="mt-5 overflow-hidden rounded-xl bg-white shadow-[var(--shadow-soft)]">
            {people.map((m) => (
              <MemberRow key={m.id} member={m} me={me} state={state} actions={actions} />
            ))}
          </ul>
        </section>

        {waiting.length > 0 && (
          <section aria-labelledby="team-invites">
            <h2 id="team-invites" className="type-row">
              {t("Invitations", "Invitaciones")}
            </h2>
            <p className="mt-1 type-small text-muted-foreground">
              {t(
                "An invitation link works for 7 days. Resend it to start the 7 days again.",
                "Un enlace de invitación funciona 7 días. Reenvíalo para empezar los 7 días otra vez."
              )}
            </p>
            <ul className="mt-5 overflow-hidden rounded-xl bg-white shadow-[var(--shadow-soft)]">
              {waiting.map((m) => (
                <MemberRow key={m.id} member={m} me={me} state={state} actions={actions} />
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="team-routing" className="grid gap-5">
          <h2 id="team-routing" className="type-row">
            {t("Who hears what", "Quién recibe qué")}
          </h2>
          <TeamRouting state={state} />
        </section>

        <MessagesWeSend state={state} />

        <RolesTable />

        {former.length > 0 && (
          <section aria-labelledby="team-former">
            <h2 id="team-former" className="type-row">
              {t("No longer on the team", "Ya no están en el equipo")}
            </h2>
            <p className="mt-1 type-small text-muted-foreground">
              {t(
                "They can’t open the dashboard. Notes they wrote stay on the record under their name.",
                "No pueden abrir el panel. Las notas que escribieron se quedan en el registro con su nombre."
              )}
            </p>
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

        <History state={state} />
      </main>

      <InviteSheet open={inviting} onOpenChange={setInviting} state={state} />
      <AccessSheet
        member={editing}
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

type RowActions = {
  edit: (m: Member) => void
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

function MemberRow({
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
  const notifyLine = useNotifyLine()
  const places = memberLocations(m, state.profile.locations)
  const worker = linkedWorker(state.workers, m)
  const elsewhere = useElsewhere(m)
  const invited = m.status === "invited"
  const expired = isExpired(m)
  const you = m.id === me.id
  const blockRemove = removeBlock(team, me, m)
  const contact = [m.title, m.name.trim() && m.email, m.mobile && isPhone(m.mobile) ? formatPhone(m.mobile) : m.mobile]
    .filter(Boolean)
    .join(" · ")

  return (
    <li className="flex items-start gap-4 border-t px-5 py-4 first:border-t-0">
      <Initials name={displayName(m)} className={cn(invited && "border border-dashed border-foreground/25 bg-transparent")} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className="type-label">{displayName(m)}</span>
          {you && <Chip tone="you">{t("You", "Tú")}</Chip>}
          {m.id === team.primaryId && <Chip>{t("Main contact", "Contacto principal")}</Chip>}
        </p>
        {contact && <p className="mt-0.5 truncate type-small text-muted-foreground">{contact}</p>}
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Chip tone="role">{roleName(m.role)}</Chip>
          {places && (places.length ? places.map((l) => <Chip key={l.id}>{l.name}</Chip>) : <Chip tone="warning">{t("No locations", "Sin lugares")}</Chip>)}
          {invited &&
            (expired ? (
              <Chip tone="warning">
                {t(`Expired ${formatDate(inviteExpires(m), "short")}`, `Venció el ${formatDate(inviteExpires(m), "short")}`)}
              </Chip>
            ) : (
              <Chip>
                {t(
                  `Invited ${formatDate(m.invitedOn ?? "", "short")} by ${m.sentBy === "text" ? "text" : "email"} · until ${formatDate(inviteExpires(m), "short")}`,
                  `Invitado el ${formatDate(m.invitedOn ?? "", "short")} por ${m.sentBy === "text" ? "texto" : "correo"} · hasta el ${formatDate(inviteExpires(m), "short")}`
                )}
              </Chip>
            ))}
          {worker && <Chip>{t("Also on the worker roster", "También en la lista de trabajadores")}</Chip>}
          {elsewhere.map((e) => (
            <Chip key={e.business}>
              {t(`Also at ${e.business}, ${roleName(e.role).toLowerCase()}`, `También en ${e.business}, ${roleName(e.role).toLowerCase()}`)}
            </Chip>
          ))}
        </div>
        {!invited && (
          <p className="mt-2 flex items-start gap-1.5 type-small text-muted-foreground">
            <HugeiconsIcon icon={Notification01Icon} strokeWidth={1.75} aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            <span>{notifyLine(m, state.profile.locations)}</span>
          </p>
        )}
        {invited && expired && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                resendInvite(m.id)
                toast.add({ type: "success", title: t(`Invitation resent to ${displayName(m)}`, `Invitación reenviada a ${displayName(m)}`) })
              }}
            >
              {t("Resend invitation", "Reenviar invitación")}
            </Button>
          </div>
        )}
      </div>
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
    </li>
  )
}

// ---- what each role can do ------------------------------------------------------------

function RolesTable() {
  const t = useT()
  return (
    <section aria-labelledby="team-roles">
      <h2 id="team-roles" className="type-row">
        {t("What each role can do", "Lo que puede hacer cada rol")}
      </h2>
      <p className="mt-1 max-w-[40rem] type-small text-muted-foreground">
        {t(
          "Whatever the role, nobody sees a concern that names them, or their own check-in replies if they are also on the worker roster.",
          "Sea cual sea el rol, nadie ve una inquietud que lo mencione, ni sus propias respuestas si también está en la lista de trabajadores."
        )}
      </p>
      <div className="mt-5 overflow-x-auto rounded-xl bg-white shadow-[var(--shadow-soft)]">
        <table className="w-full min-w-[40rem] text-left type-small">
          <caption className="sr-only">{t("What each role can do", "Lo que puede hacer cada rol")}</caption>
          <thead>
            <tr className="border-b">
              <th scope="col" className="px-5 py-3 font-normal text-muted-foreground">
                <span className="sr-only">{t("Ability", "Permiso")}</span>
              </th>
              {ROLES.map((r) => (
                <th key={r} scope="col" className="px-3 py-3 type-label">
                  {roleName(r)}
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
      <ul className="mt-5 grid gap-x-10 gap-y-3 sm:grid-cols-2">
        {ROLES.map((r) => (
          <li key={r} className="border-t pt-3">
            <p className="type-label">{roleName(r)}</p>
            <p className="mt-0.5 type-small text-muted-foreground">{roleLine(r)}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

// ---- access history ---------------------------------------------------------------------

function History({ state }: { state: State }) {
  const t = useT()
  const team = teamOf(state)
  const [all, setAll] = useState(false)
  const events = [...(team.history ?? [])].reverse()
  if (!events.length) return null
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
  const shown = all ? events : events.slice(0, 6)
  return (
    <section aria-labelledby="team-history">
      <h2 id="team-history" className="type-row">
        {t("Access history", "Historial de acceso")}
      </h2>
      <p className="mt-1 type-small text-muted-foreground">
        {t("Every change to who can see what, dated. It can’t be edited.", "Cada cambio de quién puede ver qué, con fecha. No se puede editar.")}
      </p>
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
      {events.length > 6 && (
        <Button variant="outline" className="mt-4" onClick={() => setAll((a) => !a)}>
          {all ? t("Show fewer", "Mostrar menos") : t(`Show all ${events.length}`, `Mostrar las ${events.length}`)}
        </Button>
      )}
    </section>
  )
}

// ---- location managers and viewers -------------------------------------------------------

/** Anyone who can't manage the team sees their own access and sets their own alerts. */
function YourAccess({ state }: { state: State }) {
  const t = useT()
  const team = teamOf(state)
  const me = viewer(team)
  const places = memberLocations(me, state.profile.locations)
  const worker = linkedWorker(state.workers, me)
  const elsewhere = useElsewhere(me)
  const [notify, setDraft] = useState<Notify>(me.notify)
  const admins = activeMembers(team).filter((m) => m.role === "owner" || m.role === "admin")
  const locations = state.profile.locations.filter((l) => l.name)
  return (
    <>
      <div className="fs-band-blue">
        <div className="fs-wrap py-12 sm:py-16">
          <p className="type-small text-muted-foreground">
            {state.profile.name} · {t("Your access", "Tu acceso")}
          </p>
          <h1 className="mt-3 max-w-[52rem] type-heading">
            {t(`You’re ${me.role === "manager" ? "a location manager" : "a viewer"}.`, `Eres ${me.role === "manager" ? "encargado de lugar" : "observador"}.`)}{" "}
            <span className="dim">
              {places
                ? t(`You see ${places.map((l) => l.name).join(" and ") || "no locations yet"}.`, `Ves ${places.map((l) => l.name).join(" y ") || "ningún lugar aún"}.`)
                : t("You can read the record, not change it.", "Puedes leer el registro, no cambiarlo.")}
            </span>
          </h1>
          <Button size="lg" variant="ghost" className="mt-8 max-sm:w-full" nativeButton={false} render={<Link href="/app" />}>
            {t("Back to dashboard", "Volver al panel")}
          </Button>
        </div>
      </div>
      <main className="fs-wrap grid gap-x-16 gap-y-14 py-12 sm:py-16 lg:grid-cols-2">
        <section aria-labelledby="you-can" className="grid content-start gap-5">
          <h2 id="you-can" className="type-row">
            {t("What you can do", "Lo que puedes hacer")}
          </h2>
          <ul className="border-t">
            {ABILITIES.map((a) => {
              const v = can(me.role, a.key)
              return (
                <li key={a.key} className="flex items-baseline justify-between gap-4 border-b py-3 type-small">
                  <span>{t(a.en, a.es)}</span>
                  <span className={cn("shrink-0", v === false && "text-muted-foreground")}>
                    {v === true ? t("Yes", "Sí") : v === "theirs" ? t("Your locations", "Tus lugares") : t("No", "No")}
                  </span>
                </li>
              )
            })}
          </ul>
          {worker && <RosterNote name={worker.name} self />}
          <TeamRouting state={state} only={places ? places.map((l) => l.name) : null} />
          {admins.length > 0 && (
            <p className="type-small text-muted-foreground">
              {t(
                `To change your role or locations, ask ${admins.map(displayName).join(" or ")}.`,
                `Para cambiar tu rol o tus lugares, pídeselo a ${admins.map(displayName).join(" o ")}.`
              )}
            </p>
          )}
          {elsewhere.length > 0 && (
            <p className="type-small text-muted-foreground">
              {elsewhere
                .map((e) => t(`You’re also ${roleName(e.role).toLowerCase()} at ${e.business}.`, `También eres ${roleName(e.role).toLowerCase()} en ${e.business}.`))
                .join(" ")}
            </p>
          )}
        </section>
        <section aria-labelledby="you-alerts">
          <h2 id="you-alerts" className="sr-only">
            {t("Your notifications", "Tus avisos")}
          </h2>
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
      </main>
    </>
  )
}
